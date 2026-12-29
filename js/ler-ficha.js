// Ler a ficha na mão do aluno (29/12/2026): acha a ficha pela escrita dela, em pé ou deitada, e lê o nome impresso.
// Antes o app só procurava um papel branco em pé: a ficha deitada passava batida e roupa branca virava "ficha".
// Tesseract (Apache 2.0), gratuito, no próprio computador: a foto não sai dele.
const CDN = "https://cdn.jsdelivr.net/npm/";
let base = {
  js: CDN + "tesseract.js@5.1.1/dist/",
  nucleo: CDN + "tesseract.js-core@5.1.1",
  lingua: CDN + "@tesseract.js-data/por@1.0.0/4.0.0"
};
export function configurar(o) {
  base = { ...base, ...o };
}
let pronto = null;
export function ligarLeitura() {
  pronto ||= (async () => {
    const m = await import(base.js + "tesseract.esm.min.js");
    const w = await (m.createWorker || m.default.createWorker)("por", 1, {
      workerPath: base.js + "worker.min.js",
      corePath: base.nucleo,
      langPath: base.lingua,
      errorHandler: e => console.warn("[Z7] ler a ficha", e)
    });
    await w.setParameters({ tessedit_pageseg_mode: "11" }); // palavras soltas, em qualquer lugar
    return w;
  })();
  pronto.catch(() => (pronto = null));
  return pronto;
}
export async function desligarLeitura() {
  const p = pronto;
  pronto = null;
  const w = p && (await p.catch(() => null));
  if (w) await w.terminate();
}

const area = r => r.box.w * r.box.h;
// quem segura a ficha está sozinho na foto (alguém pequeno lá atrás não conta) (puro)
export function sozinho(rostos) {
  const l = [...rostos].sort((a, b) => area(b) - area(a));
  return l[0] && (!l[1] || l[1].box.w < l[0].box.w * 0.6) ? l[0] : null;
}
// e perto, para a ficha dar para ler (puro)
export function podeSerFicha(rostos, largura, altura) {
  const lado = Math.max(largura, altura);
  const r = sozinho(rostos);
  if (r) return r.box.w > lado * 0.06 ? r : null;
  // bem de perto, o outro "rosto" pode ser um desenho do cenário
  const maior = [...rostos].sort((a, b) => area(b) - area(a))[0];
  return maior && maior.box.w > lado * 0.11 ? maior : null;
}

const ROTULO =
  /^(resp|w?hats|zap|app$|e-?m|mail|telefone|celular|endere|nascimento|data|turma|aluno|aluna|ficha|bairro|cidade|m[aã]e|pai|cpf|cep|nome)/i;
// "HA DASSA": o leitor às vezes corta um nome no meio; sem espaço entre os pedaços, é uma palavra só
const juntarPedacos = (linha, limpo) =>
  linha.reduce((t, p, i) => {
    const a = linha[i - 1];
    const cola = !a || p.bbox.x0 - a.bbox.x1 < (a.bbox.y1 - a.bbox.y0) * 0.22;
    return t + (cola ? "" : " ") + limpo(p);
  }, "");
// palavras = [{ text, confidence, bbox }] → { rotulos, nome }: o nome é a linha de letra grande, em cima dos rótulos (puro)
export function lerPalavras(palavras) {
  const alt = p => p.bbox.y1 - p.bbox.y0;
  const limpo = p => p.text.replace(/[^\p{L}-]/gu, "").replace(/^-+|-+$/g, "");
  const boas = palavras.filter(p => p.confidence >= 75 && limpo(p).length > 1);
  const rotulos = boas.filter(p => limpo(p).length > 2 && ROTULO.test(limpo(p)));
  if (!rotulos.length) {
    // com a ficha torta às vezes só o nome dá para ler: fica guardado para o caso de outro ângulo mostrar os rótulos
    const n = boas.filter(p => p.confidence >= 90 && limpo(p).length > 2 && limpo(p) === limpo(p).toUpperCase());
    return { rotulos: 0, nome: "", talvez: n.map(limpo).join(" ") };
  }
  const altRotulo = rotulos.map(alt).sort((a, b) => a - b)[rotulos.length >> 1];
  const topo = Math.min(...rotulos.map(p => p.bbox.y0));
  const grandes = boas.filter(
    p => alt(p) > altRotulo * 1.5 && p.bbox.y0 < topo && !rotulos.includes(p) && limpo(p) === limpo(p).toUpperCase()
  );
  if (!grandes.length || !grandes.some(p => limpo(p).length > 2)) return { rotulos: rotulos.length, nome: "" };
  // só a linha do nome, da esquerda para a direita
  const meio = p => (p.bbox.y0 + p.bbox.y1) / 2;
  const maior = grandes.reduce((a, b) => (limpo(b).length > limpo(a).length ? b : a));
  const linha = grandes.filter(p => Math.abs(meio(p) - meio(maior)) < alt(maior)).sort((a, b) => a.bbox.x0 - b.bbox.x0);
  return { rotulos: rotulos.length, nome: juntarPedacos(linha, limpo) };
}

// Quanto o papel está torto na mão. d = pixels RGBA de uma miniatura w × h do pedaço embaixo do queixo →
// { claro: a parte branca da miniatura, graus: quanto girar para endireitar, ou null se não deu para ver o papel } (puro)
export function inclinacao(d, w, h) {
  let b = new Uint8Array(w * h);
  let claro = 0;
  for (let i = 0; i < w * h; i++) {
    const mn = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    if (mn > 165 && Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - mn < 38) claro += b[i] = 1;
  }
  // fecha os buracos das letras: engorda e emagrece
  const passar = v => {
    const o = new Uint8Array(w * h).fill(1 - v);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (b[i] === v || b[i - 1] === v || b[i + 1] === v || b[i - w] === v || b[i + w] === v) o[i] = v;
      }
    b = o;
  };
  [1, 1, 0, 0].forEach(passar);
  let melhor = null;
  const visto = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!b[s] || visto[s]) continue;
    const pilha = [s];
    const pts = [];
    visto[s] = 1;
    while (pilha.length) {
      const q = pilha.pop();
      pts.push(q);
      for (const v of [q % w ? q - 1 : -1, (q + 1) % w ? q + 1 : -1, q - w, q + w])
        if (v >= 0 && v < w * h && b[v] && !visto[v]) {
          visto[v] = 1;
          pilha.push(v);
        }
    }
    if (pts.length < w * h * 0.04) continue;
    for (let g = -30; g <= 30; g += 2) {
      const c = Math.cos((g * Math.PI) / 180),
        n = Math.sin((g * Math.PI) / 180);
      let a0 = 1e9,
        a1 = -1e9,
        b0 = 1e9,
        b1 = -1e9;
      for (const q of pts) {
        const x = q % w,
          y = (q / w) | 0;
        const u = x * c + y * n,
          v = y * c - x * n;
        if (u < a0) a0 = u;
        if (u > a1) a1 = u;
        if (v < b0) b0 = v;
        if (v > b1) b1 = v;
      }
      const cheio = pts.length / ((a1 - a0 + 1) * (b1 - b0 + 1));
      if (cheio > 0.62 && (!melhor || cheio * pts.length > melhor.nota)) melhor = { nota: cheio * pts.length, graus: -g || 0 };
    }
  }
  return { claro: claro / (w * h), graus: melhor ? melhor.graus : null };
}

// tira do desenho em preto e branco o que é grande demais para ser letra (dedo, roupa, borda do papel) e os pinguinhos (puro)
export function soLetras(b, w, h, maior = 130) {
  const visto = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!b[s] || visto[s]) continue;
    const pts = [s];
    visto[s] = 1;
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    for (let k = 0; k < pts.length; k++) {
      const q = pts[k];
      const x = q % w,
        y = (q / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const v of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w])
        if (v >= 0 && v < w * h && b[v] && !visto[v]) {
          visto[v] = 1;
          pts.push(v);
        }
    }
    if (pts.length < 10 || x1 - x0 > maior || y1 - y0 > maior) for (const q of pts) b[q] = 0;
  }
}

// o pedaço da foto embaixo do queixo, em tamanho bom para ler e só em preto e branco: cada ponto é comparado com a
// claridade em volta dele, e a letra fina aparece mesmo em papel claro ou na sombra
const LADO = 1600;
function pedaco(bmp, rosto, escala) {
  const b = rosto.box;
  const w = b.w * escala;
  const cx = (b.x + b.w / 2) * escala;
  const y = (b.y + b.h) * escala - w * 0.1;
  const x0 = Math.max(0, cx - 1.3 * w);
  const lw = Math.min(bmp.width, cx + 1.3 * w) - x0;
  const lh = Math.min(bmp.height, y + 2.6 * w) - y;
  if (lh < w * 0.5) return null;
  const c = document.createElement("canvas");
  const L = (c.width = LADO);
  const A = (c.height = Math.round((lh * LADO) / lw));
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(bmp, x0, y, lw, lh, 0, 0, L, A);
  const m = document.createElement("canvas");
  m.width = 200;
  m.height = Math.round((A * 200) / L);
  const mx = m.getContext("2d", { willReadFrequently: true });
  mx.imageSmoothingQuality = "high";
  mx.drawImage(c, 0, 0, m.width, m.height);
  const papel = inclinacao(mx.getImageData(0, 0, m.width, m.height).data, m.width, m.height);
  if (papel.claro < 0.05) return null; // nada branco embaixo do rosto
  const im = x.getImageData(0, 0, L, A);
  const cinza = new Uint8Array(L * A);
  const soma = new Float64Array((L + 1) * (A + 1));
  for (let j = 0; j < A; j++)
    for (let i = 0, linha = 0; i < L; i++) {
      const p = (j * L + i) * 4;
      linha += cinza[j * L + i] = im.data[p] * 0.3 + im.data[p + 1] * 0.59 + im.data[p + 2] * 0.11;
      soma[(j + 1) * (L + 1) + i + 1] = soma[j * (L + 1) + i + 1] + linha;
    }
  const R = 40;
  const preto = new Uint8Array(L * A);
  for (let j = 0; j < A; j++)
    for (let i = 0; i < L; i++) {
      const a = Math.max(0, i - R),
        d = Math.min(L, i + R + 1),
        t = Math.max(0, j - R),
        f = Math.min(A, j + R + 1);
      const volta = (soma[f * (L + 1) + d] - soma[t * (L + 1) + d] - soma[f * (L + 1) + a] + soma[t * (L + 1) + a]) / ((d - a) * (f - t));
      preto[j * L + i] = volta - cinza[j * L + i] > 28 ? 1 : 0;
    }
  soLetras(preto, L, A);
  for (let i = 0; i < L * A; i++) im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = preto[i] ? 0 : 255;
  x.putImageData(im, 0, 0);
  return { c, graus: papel.graus };
}
function girar(c, graus) {
  if (!graus) return c;
  const a = (graus * Math.PI) / 180;
  const cos = Math.cos(a),
    sen = Math.abs(Math.sin(a));
  const o = document.createElement("canvas");
  o.width = Math.ceil(c.width * cos + c.height * sen);
  o.height = Math.ceil(c.height * cos + c.width * sen);
  const x = o.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, o.width, o.height);
  x.translate(o.width / 2, o.height / 2);
  x.rotate(a);
  x.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

// file = a foto; rosto = o de quem segura, medido numa cópia com `largura` pixels → { ficha, nome }
export async function lerFicha(file, rosto, largura) {
  const w = await ligarLeitura();
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  let ped;
  try {
    ped = pedaco(bmp, rosto, bmp.width / largura);
  } finally {
    bmp.close();
  }
  if (!ped) return { ficha: false, nome: "" };
  // a ficha costuma vir torta na mão: lê em vários ângulos e fica com o nome mais completo
  let rotulos = 0;
  let nome = "";
  let talvez = "";
  const g0 = ped.graus || 0;
  const angulos = [g0, g0 - 6, g0 + 6, ...[0, -8, 8, -16, 16].filter(g => Math.abs(g - g0) > 7)];
  for (const [n, g] of angulos.entries()) {
    // depois de três leituras: já sabe o que é, ou não tem escrita nenhuma
    if (n > 2 && ((rotulos > 1 && (nome || talvez)) || (!rotulos && !talvez))) break;
    const { data } = await w.recognize(girar(ped.c, g));
    const r = lerPalavras(data.words || []);
    rotulos = Math.max(rotulos, r.rotulos);
    if (r.nome.length > nome.length) nome = r.nome;
    if ((r.talvez || "").length > talvez.length) talvez = r.talvez;
    if (r.rotulos > 2 && r.nome) break;
  }
  // um rótulo só pode ser a letra da parede: precisa de dois, ou de um com o nome em cima
  const ficha = rotulos > 1 || !!nome;
  return { ficha, nome: nome || (ficha ? talvez : "") };
}
