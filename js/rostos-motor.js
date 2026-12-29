// Reconhecimento de rosto no próprio computador (01/12/2026): acha os rostos de uma foto e tira a "impressão" de cada um.
// Modelos abertos e gratuitos do OpenCV Zoo: YuNet (acha o rosto, licença MIT) e SFace (compara rostos, Apache 2.0),
// rodando com o ONNX Runtime Web (MIT). As fotos não saem do computador e não há custo por foto.
// Mesmas contas do OpenCV (FaceDetectorYN e FaceRecognizerSF), para dar o mesmo resultado.
const ORT_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
let base = { ort: ORT_URL, modelos: new URL("../modelos/", import.meta.url).href };
export function configurar(o) {
  base = Object.assign({}, base, o);
}
let pronto = null;
export function carregar() {
  if (pronto) return pronto;
  pronto = (async () => {
    const ort = await import(base.ort + "ort.wasm.min.mjs");
    ort.env.wasm.wasmPaths = base.ort;
    ort.env.logLevel = "error";
    // várias linhas de execução só quando o navegador deixa (página isolada); senão uma só
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    const opt = { executionProviders: ["wasm"] };
    const [det, rec] = await Promise.all([
      ort.InferenceSession.create(base.modelos + "face_detection_yunet_2023mar_dyn.onnx", opt),
      ort.InferenceSession.create(base.modelos + "face_recognition_sface_2021dec.onnx", opt)
    ]);
    return { ort, det, rec };
  })();
  pronto.catch(() => (pronto = null));
  return pronto;
}

// imagem (canvas) → BGR 0-255, CHW, com a borda completada até múltiplo de 32
function blobBGR(ctx, w, h, pw, ph) {
  const px = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(3 * pw * ph);
  const plano = pw * ph;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        o = y * pw + x;
      out[o] = px[i + 2];
      out[plano + o] = px[i + 1];
      out[2 * plano + o] = px[i];
    }
  return out;
}
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
function iou(a, b) {
  const x1 = Math.max(a.x, b.x),
    y1 = Math.max(a.y, b.y),
    x2 = Math.min(a.x + a.w, b.x + b.w),
    y2 = Math.min(a.y + a.h, b.y + b.h);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / (a.w * a.h + b.w * b.h - i || 1);
}

// acha os rostos (caixa, 5 pontos e nota) num canvas
export async function acharRostos(canvas, { minNota = 0.7 } = {}) {
  const { ort, det } = await carregar();
  const w = canvas.width,
    h = canvas.height;
  const pw = Math.ceil(w / 32) * 32,
    ph = Math.ceil(h / 32) * 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const t = new ort.Tensor("float32", blobBGR(ctx, w, h, pw, ph), [1, 3, ph, pw]);
  const r = await det.run({ [det.inputNames[0]]: t });
  const caixas = [];
  for (const s of [8, 16, 32]) {
    const cls = r["cls_" + s].data,
      obj = r["obj_" + s].data,
      bb = r["bbox_" + s].data,
      kp = r["kps_" + s].data;
    const cols = pw / s,
      rows = ph / s;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const nota = Math.sqrt(clamp01(cls[i]) * clamp01(obj[i]));
        if (nota < minNota) continue;
        const cx = (x + bb[i * 4]) * s,
          cy = (y + bb[i * 4 + 1]) * s,
          bw = Math.exp(bb[i * 4 + 2]) * s,
          bh = Math.exp(bb[i * 4 + 3]) * s;
        const pts = [];
        for (let n = 0; n < 5; n++) pts.push([(kp[i * 10 + 2 * n] + x) * s, (kp[i * 10 + 2 * n + 1] + y) * s]);
        caixas.push({ x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh, pts, nota });
      }
  }
  caixas.sort((a, b) => b.nota - a.nota);
  const fica = [];
  for (const c of caixas) if (!fica.some(f => iou(f, c) > 0.3)) fica.push(c);
  return fica;
}

// pontos de referência do rosto alinhado 112x112 (os mesmos do OpenCV/ArcFace)
const REF = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041]
];
// transformação de semelhança (escala, rotação, deslocamento) dos 5 pontos para a referência (Umeyama)
function semelhanca(src) {
  const n = 5;
  let mx = 0,
    my = 0,
    rx = 0,
    ry = 0;
  for (let i = 0; i < n; i++) {
    mx += src[i][0];
    my += src[i][1];
    rx += REF[i][0];
    ry += REF[i][1];
  }
  mx /= n;
  my /= n;
  rx /= n;
  ry /= n;
  let a = 0,
    b = 0,
    v = 0;
  for (let i = 0; i < n; i++) {
    const sx = src[i][0] - mx,
      sy = src[i][1] - my,
      dx = REF[i][0] - rx,
      dy = REF[i][1] - ry;
    a += sx * dx + sy * dy;
    b += sx * dy - sy * dx;
    v += sx * sx + sy * sy;
  }
  a /= v;
  b /= v;
  // [a -b tx; b a ty]
  return { a, b, tx: rx - (a * mx - b * my), ty: ry - (b * mx + a * my) };
}

// a "impressão" do rosto (128 números, já normalizada): duas pessoas iguais dão produto alto
export async function impressao(canvas, rosto) {
  const { ort, rec } = await carregar();
  const m = semelhanca(rosto.pts);
  const c = document.createElement("canvas");
  c.width = c.height = 112;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(m.a, m.b, -m.b, m.a, m.tx, m.ty);
  ctx.drawImage(canvas, 0, 0);
  const px = ctx.getImageData(0, 0, 112, 112).data;
  const d = new Float32Array(3 * 112 * 112),
    pl = 112 * 112;
  for (let i = 0; i < pl; i++) {
    d[i] = px[i * 4]; // RGB (o OpenCV troca BGR→RGB para o SFace)
    d[pl + i] = px[i * 4 + 1];
    d[2 * pl + i] = px[i * 4 + 2];
  }
  const r = await rec.run({ [rec.inputNames[0]]: new ort.Tensor("float32", d, [1, 3, 112, 112]) });
  const v = r[rec.outputNames[0]].data;
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, x => x / n);
}
export const parecido = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

// abre um arquivo de imagem num canvas, com o lado maior em até `lado` pixels (a foto original não muda)
export async function abrirImagem(file, lado = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d", { willReadFrequently: true }).drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close && bmp.close();
  return c;
}

// Foto da turma: os rostos são pequenos. Lê esses numa cópia com o dobro do tamanho, para saber quem está nela.
const GENTE = 5;
async function rostosDeLonge(file, c, todos, minLado) {
  const l = todos.filter(r => Math.min(r.w, r.h) < minLado && Math.min(r.w, r.h) >= minLado / 2);
  if (!l.length) return [];
  const grande = await abrirImagem(file, 3200);
  const s = grande.width / c.width;
  const out = [];
  for (const r of l) {
    const emb = await impressao(grande, { pts: r.pts.map(([x, y]) => [x * s, y * s]) });
    out.push({ emb, box: { x: r.x, y: r.y, w: r.w, h: r.h } });
  }
  return out;
}

// todos os rostos de uma foto, com a impressão de cada um (só os rostos com pelo menos `minLado` pixels)
export async function rostosDaFoto(file, { minLado = 56 } = {}) {
  const c = await abrirImagem(file);
  const todos = await acharRostos(c);
  const rs = todos.filter(r => Math.min(r.w, r.h) >= minLado);
  for (const r of rs) {
    r.emb = await impressao(c, r);
    r.box = { x: r.x, y: r.y, w: r.w, h: r.h }; // (23/12/2026) quem separa e confere lê a caixa por aqui
  }
  return { canvas: c, rostos: rs, longe: todos.length >= GENTE ? await rostosDeLonge(file, c, todos, minLado) : [] };
}
