// 👀 (23/12/2026) O olhar do robô do Lightroom: acha rostos, corpos e as linhas do fundo, e mede a luz da pele.
// Tudo roda neste computador (MediaPipe, do Google, gratuito). Nenhuma foto sai daqui.
import { tracos, lerParede, lerFundo } from "./lr-linhas.js";

const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/";
const MODELOS = new URL("../modelos/", import.meta.url).href;
export const OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93,
  234, 127, 162, 21, 54, 103, 67, 109
];
// olhos e boca não são pele
export const FORA = [
  [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
  [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382],
  [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
];

let pronto = null;
export function ligarOlhar(base = {}) {
  pronto ||= (async () => {
    const mp = base.mp || MP;
    const { FilesetResolver, FaceLandmarker, PoseLandmarker } = await import(mp + "vision_bundle.mjs");
    const fs = await FilesetResolver.forVisionTasks(mp + "wasm");
    const m = n => ({ modelAssetPath: (base.modelos || MODELOS) + n, delegate: "CPU" });
    const [rosto, corpo] = await Promise.all([
      FaceLandmarker.createFromOptions(fs, { baseOptions: m("face_landmarker.task"), numFaces: 10, minFaceDetectionConfidence: 0.4 }),
      PoseLandmarker.createFromOptions(fs, { baseOptions: m("pose_landmarker_full.task"), numPoses: 8, minPoseDetectionConfidence: 0.4 })
    ]);
    return { rosto, corpo };
  })().catch(e => {
    pronto = null;
    throw e;
  });
  return pronto;
}

export function tela(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext("2d", { willReadFrequently: true })];
}
export function recorte(f, x, y, w, h, W = w, H = h) {
  const [c, g] = tela(W, H);
  g.imageSmoothingQuality = "high";
  g.drawImage(f, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

export function acharRostos(m, f, W, H) {
  const L = Math.min(W, H);
  const areas = [[0, 0, W, H]];
  for (let i = 0; i < 3; i++) {
    const d = Math.round(((Math.max(W, H) - L) * i) / 2);
    areas.push(H > W ? [0, d, L, L] : [d, 0, L, L]);
  }
  const k = Math.round(L * 0.6);
  if (W > H) for (let i = 0; i < 5; i++) areas.push([Math.round(((W - k) * i) / 4), Math.round(H * 0.1), k, k]);
  const r = [];
  for (const [x, y, w, h] of areas) {
    for (const p of m.rosto.detect(recorte(f, x, y, w, h)).faceLandmarks) {
      const q = p.map(a => ({ x: a.x * w + x, y: a.y * h + y }));
      const ys = q.map(a => a.y);
      const xs = q.map(a => a.x);
      const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const n = { h: d - c, cx: (a + b) / 2, cy: (c + d) / 2 };
      if (r.some(g => Math.hypot(n.cx - g.cx, n.cy - g.cy) <= 0.6 * Math.max(n.h, g.h))) continue;
      const e = { x: (q[33].x + q[133].x) / 2, y: (q[33].y + q[133].y) / 2 };
      const o = { x: (q[362].x + q[263].x) / 2, y: (q[362].y + q[263].y) / 2 };
      r.push({ ...n, olho: Math.atan2(o.y - e.y, o.x - e.x) * 57.29578 });
    }
  }
  return r;
}

// Quem está de lado às vezes só aparece quando o robô olha uma parte da foto deitada de cada vez (_MG_4331).
function acharCorpos(m, f, W, H) {
  const areas = [[0, 0, W, H]];
  if (W > H) for (let i = 0; i < 3; i++) areas.push([Math.round(((W - H) * i) / 2), 0, H, H]);
  const r = [];
  for (const [x, y, w, h] of areas)
    for (const p of m.corpo.detect(w === W ? f : recorte(f, x, y, w, h)).landmarks) {
      const b = p.map(q => ({ x: q.x * w + x, y: q.y * h + y, v: q.visibility }));
      const meio = c => [(c[11].x + c[12].x + c[23].x + c[24].x) / 4, (c[11].y + c[12].y + c[23].y + c[24].y) / 4];
      const alto = c => Math.abs((c[23].y + c[24].y - c[11].y - c[12].y) / 2);
      const [a, t] = [meio(b), alto(b)];
      const mesmo = c => {
        const q = meio(c);
        return Math.hypot(q[0] - a[0], q[1] - a[1]) < 0.5 * Math.max(t, alto(c));
      };
      if (!r.some(mesmo)) r.push(b);
    }
  return r;
}

const linear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const TAB = Float64Array.from({ length: 256 }, (_, i) => linear(i / 255));
const curva = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export function lab(r, g, b) {
  const [R, G, B] = [TAB[r], TAB[g], TAB[b]];
  const x = curva((0.412453 * R + 0.35758 * G + 0.180423 * B) / 0.950456);
  const y = curva(0.212671 * R + 0.71516 * G + 0.072169 * B);
  const z = curva((0.019334 * R + 0.119193 * G + 0.950227 * B) / 1.088754);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// claridade (L), parte mais clara (p95) e força da cor (croma) da pele de cada rosto
function medirPele(m, f, W, H, rostos) {
  const r = [];
  for (const q of rostos) {
    const k = Math.round(q.h * 1.1);
    const x = Math.max(0, Math.round(q.cx - k));
    const y = Math.max(0, Math.round(q.cy - k));
    const w = Math.min(2 * k, W - x);
    const h = Math.min(2 * k, H - y);
    if (w < 8 || h < 8) continue;
    const z = Math.max(1, 500 / h);
    const c = recorte(f, x, y, w, h, w * z, h * z);
    const alt = p => Math.max(...p.map(a => a.y)) - Math.min(...p.map(a => a.y));
    const p = m.rosto.detect(c).faceLandmarks.sort((a, b) => alt(b) - alt(a))[0];
    if (!p) continue;
    const [mc, mg] = tela(c.width, c.height);
    const forma = l => {
      mg.beginPath();
      l.forEach((i, n) => mg[n ? "lineTo" : "moveTo"](p[i].x * mc.width, p[i].y * mc.height));
      mg.closePath();
    };
    mg.lineWidth = 4;
    mg.fillStyle = "#fff";
    mg.strokeStyle = "#000";
    forma(OVAL);
    mg.fill();
    mg.stroke();
    mg.fillStyle = "#000";
    FORA.forEach(l => {
      forma(l);
      mg.fill();
      mg.stroke();
    });
    const masc = mg.getImageData(0, 0, mc.width, mc.height).data;
    const foto = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const Ls = [];
    const as = [];
    const bs = [];
    for (let i = 0; i < masc.length; i += 4) {
      if (masc[i] < 250) continue;
      const v = lab(foto[i], foto[i + 1], foto[i + 2]);
      Ls.push(v[0]);
      as.push(v[1]);
      bs.push(v[2]);
    }
    if (!Ls.length) continue;
    const em = (l, t) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * t))];
    // u, v e alto: onde está o rosto e a altura dele, em partes da foto (0 a 1)
    r.push({
      h: q.h,
      u: q.cx / W,
      v: q.cy / H,
      alto: q.h / H,
      L: em(Ls, 0.5),
      p95: em(Ls, 0.95),
      croma: Math.hypot(em(as, 0.5), em(bs, 0.5))
    });
  }
  return r.sort((a, b) => b.h - a.h);
}

// foto: Blob ou imagem já aberta. Devolve o que a conta (lr-conta.js) precisa.
export async function olharFoto(blob, base) {
  const m = await ligarOlhar(base);
  const f = await createImageBitmap(blob);
  try {
    const z = Math.min(1, 1200 / Math.max(f.width, f.height));
    const c = recorte(f, 0, 0, f.width, f.height, f.width * z, f.height * z);
    const [W, H] = [c.width, c.height];
    const d = c.getContext("2d").getImageData(0, 0, W, H).data;
    const cinza = new Uint8Array(W * H);
    for (let i = 0, j = 0; i < cinza.length; i++, j += 4) cinza[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    // luz da foto inteira, para achar a que saiu sem flash
    const tons = new Uint32Array(256);
    for (const v of cinza) tons[v]++;
    let p95 = 255;
    for (let resto = cinza.length * 0.05; p95 > 0 && (resto -= tons[p95]) > 0; ) p95--;
    const luz = { media: tons.reduce((s, n, v) => s + n * v, 0) / cinza.length, p95 };
    const t = tracos(cinza, W, H, H * 0.025);
    const rostos = acharRostos(m, c, W, H);
    const corpos = rostos.length ? acharCorpos(m, c, W, H) : [];
    const zf = f.width / W;
    const pele = medirPele(
      m,
      f,
      f.width,
      f.height,
      rostos.map(q => ({ h: q.h * zf, cx: q.cx * zf, cy: q.cy * zf }))
    );
    return { W, H, rostos, corpos, parede: lerParede(t, W, H), fundo: lerFundo(t, W, H), pele, luz };
  } finally {
    f.close();
  }
}
