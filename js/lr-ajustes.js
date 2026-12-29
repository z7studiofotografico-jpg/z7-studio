// 🎚️ Os ajustes da janela "Consertar a foto" (28/12/2026): os botões de cada aba, as palavras que a pessoa pode escrever e a
// conta do corte. Só números, sem tela.
import { CAMPOS_CORTE, SEM_CORTE } from "./lr-conta.js";

const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const red = v => Math.round(v * 1e6) / 1e6;
const num = v => Number(v) || 0;

// [qual, nome, botão da esquerda (-1), botão da direita (+1), quanto cada toque para a direita soma]
export const ABAS = {
  Luz: [
    ["foto", "Foto", "Escurecer", "Clarear", { Exposure2012: 0.15 }],
    ["contraste", "Contraste", "Menos", "Mais", { Contrast2012: 8 }],
    ["branco", "Branco estourado", "Recuperar", "Soltar", { Highlights2012: 12, Whites2012: 5 }],
    ["sombras", "Sombras", "Escurecer", "Clarear", { Shadows2012: 12 }],
    ["preto", "Preto", "Mais fundo", "Mais leve", { Blacks2012: 8 }],
    ["nevoa", "Névoa", "Tirar", "Pôr", { Dehaze: -8 }]
  ],
  Cor: [
    ["temperatura", "Temperatura", "Mais fria", "Mais quente", { IncrementalTemperature: 4 }],
    ["tom", "Tom", "Mais verde", "Mais rosa", { IncrementalTint: 4 }],
    ["cor", "Cor", "Menos", "Mais", { Vibrance: 8 }],
    ["laranja", "Laranja", "Menos", "Mais", { SaturationAdjustmentOrange: 5 }],
    ["vermelho", "Vermelho", "Menos", "Mais", { SaturationAdjustmentRed: 6 }],
    ["amarelo", "Amarelo", "Menos", "Mais", { SaturationAdjustmentYellow: 8 }]
  ],
  Rosto: [
    ["luzRosto", "Luz do rosto", "Escurecer", "Clarear", { RostoLuz: 0.05 }],
    ["pele", "Pele", "Mais lisa", "Mais natural", { RostoTextura: 0.15 }],
    ["peleLaranja", "Pele laranja", "Menos", "Mais", { SaturationAdjustmentOrange: 3, IncrementalTemperature: 1 }],
    ["espinha", "Espinha e mancha", "Tirar"]
  ],
  Corte: [
    ["formato", "Formato", "Em pé", "Deitada"],
    ["girar", "Girar", "↺", "↻"],
    ["altura", "Altura", "Subir", "Descer"],
    ["lado", "Lado", "Esquerda", "Direita"],
    ["distancia", "Distância", "Aproximar", "Afastar"],
    ["linhas", "Linhas do fundo", "Endireitar"],
    ["semCorte", "Corte", "Tirar o corte"]
  ],
  Detalhe: [
    ["nitidez", "Nitidez", "Menos", "Mais", { Sharpness: 10 }],
    ["granulado", "Granulado", "Tirar", "Voltar", { LuminanceSmoothing: -12, ColorNoiseReduction: -10 }],
    ["textura", "Textura", "Menos", "Mais", { Texture: 8 }]
  ]
};
const POR = Object.fromEntries(
  Object.values(ABAS)
    .flat()
    .map(x => [x[0], x])
);
export const abaDe = qual => Object.keys(ABAS).find(a => ABAS[a].some(x => x[0] === qual));
export const camposDe = qual => Object.keys(POR[qual][4] || {});

const FAIXA = {
  Exposure2012: [-4, 4],
  RostoLuz: [-0.5, 0.5],
  RostoTextura: [-1, 1],
  Sharpness: [0, 150],
  LuminanceSmoothing: [0, 100],
  ColorNoiseReduction: [0, 100]
};
// base: como a foto está (campo → valor); toques: qual → quantos (negativo = botão da esquerda)
export function valores(base, toques, mais = {}) {
  const soma = {};
  const por = (c, v) => (soma[c] = (soma[c] || 0) + v);
  for (const [q, n] of Object.entries(toques)) for (const [c, passo] of Object.entries(POR[q][4] || {})) por(c, n * passo);
  for (const [c, v] of Object.entries(mais)) por(c, v);
  const r = {};
  for (const [c, v] of Object.entries(soma)) {
    if (base[c] === undefined) continue; // o Lightroom não tem este ajuste nesta foto
    const x = lim(base[c] + v, ...(FAIXA[c] || [-100, 100]));
    r[c] = /^Exposure|^Rosto/.test(c) ? Math.round(x * 1000) / 1000 : Math.round(x) + 0;
  }
  return r;
}

// ---------- corte ----------
// c: { CropLeft, CropTop, CropRight, CropBottom, CropAngle }, como o Lightroom guarda: dois cantos do corte já girado, no
// arquivo ANTES de virar a foto em pé. W e H: tamanho desse arquivo. folga: borda que a perspectiva deixa vazia.
function meioELados(c, W, H) {
  const r = -c.CropAngle / 57.29578;
  const dx = (c.CropRight - c.CropLeft) * W;
  const dy = (c.CropBottom - c.CropTop) * H;
  return {
    x: ((c.CropLeft + c.CropRight) / 2) * W,
    y: ((c.CropTop + c.CropBottom) / 2) * H,
    w: dx * Math.cos(r) - dy * Math.sin(r),
    h: dx * Math.sin(r) + dy * Math.cos(r)
  };
}
// ponto da foto como a pessoa vê (0 a 1) → distância do meio do corte, em pontos, no arquivo antes de virar a foto
function lugarNoCorte({ u, v }, m, orientation) {
  const [a, b] = orientation === "DA" ? [1 - v, u] : orientation === "BC" ? [v, 1 - u] : [u, v];
  return { X: (a - 0.5) * m.w, Y: (b - 0.5) * m.h };
}
// monta de novo o corte, menor ou mais para dentro se sair da foto
function montar({ x, y, w, h }, ang, W, H, folga = 0) {
  const r = -ang / 57.29578;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const larg = (Math.abs(w * c) + Math.abs(h * s)) / W;
  const alt = (Math.abs(w * s) + Math.abs(h * c)) / H;
  const cabe = 1 - 2 * folga;
  const e = Math.min(1, cabe / larg, cabe / alt);
  const px = lim(x / W, folga + (larg * e) / 2, 1 - folga - (larg * e) / 2);
  const py = lim(y / H, folga + (alt * e) / 2, 1 - folga - (alt * e) / 2);
  const dx = ((w * c + h * s) * e) / W / 2;
  const dy = ((-w * s + h * c) * e) / H / 2;
  return {
    HasCrop: true,
    CropLeft: red(px - dx),
    CropTop: red(py - dy),
    CropRight: red(px + dx),
    CropBottom: red(py + dy),
    CropAngle: red(ang)
  };
}
// girar: graus; dx e dy: para onde a PESSOA anda na tela (parte da foto); zoom: menor que 1 aproxima
export function mudarCorte(c, foto, { girar = 0, dx = 0, dy = 0, zoom = 1 }) {
  const { W, H, orientation, folga = 0 } = foto;
  const m = meioELados(c, W, H);
  const faz = q => montar(q, lim(c.CropAngle + girar, -45, 45), W, H, folga);
  // a pessoa para a direita = o corte para a esquerda; na foto em pé os lados trocam
  const [ax, ay] = orientation === "DA" ? [dy, -dx] : orientation === "BC" ? [-dy, dx] : [-dx, -dy];
  const anda = q => faz({ ...q, x: q.x + ax * W, y: q.y + ay * H });
  const novo = anda({ ...m, w: m.w * zoom, h: m.h * zoom });
  // sem espaço para andar: aproxima um pouco e anda
  const parou = (dx || dy) && Math.hypot(novo.CropLeft - c.CropLeft, novo.CropTop - c.CropTop) < 0.002;
  return parou ? anda({ ...m, w: m.w * 0.94, h: m.h * 0.94 }) : novo;
}
// a foto toda, já reta: o maior corte que cabe com o giro de agora
export const corteInteiro = (c, { W, H, folga = 0 }) => montar({ x: W / 2, y: H / 2, w: W, h: H }, c.CropAngle, W, H, folga);
const viradaNoArquivo = o => o === "DA" || o === "BC";
// moldura { u, v, l, a }: canto, largura e altura de 0 a 1, na foto do corte c como a pessoa vê → o corte novo
export function cortarNaMoldura(c, foto, { u, v, l, a }) {
  const { W, H, orientation, folga = 0 } = foto;
  const m = meioELados(c, W, H);
  const { X, Y } = lugarNoCorte({ u: u + l / 2, v: v + a / 2 }, m, orientation);
  const r = -c.CropAngle / 57.29578;
  const [w, h] = viradaNoArquivo(orientation) ? [a, l] : [l, a];
  return montar(
    { x: m.x + X * Math.cos(r) + Y * Math.sin(r), y: m.y - X * Math.sin(r) + Y * Math.cos(r), w: w * m.w, h: h * m.h },
    c.CropAngle,
    W,
    H,
    folga
  );
}
// o contrário: onde o corte de agora aparece na foto do corte c (os dois com o mesmo giro)
export function molduraDoCorte(agora, c, { W, H, orientation }) {
  const [m, n] = [meioELados(c, W, H), meioELados(agora, W, H)];
  const r = -c.CropAngle / 57.29578;
  const [dx, dy] = [n.x - m.x, n.y - m.y];
  const [a, b] = [(dx * Math.cos(r) - dy * Math.sin(r)) / m.w + 0.5, (dx * Math.sin(r) + dy * Math.cos(r)) / m.h + 0.5];
  const [x, y] = orientation === "DA" ? [b, 1 - a] : orientation === "BC" ? [1 - b, a] : [a, b];
  const [l, h] = viradaNoArquivo(orientation) ? [n.h / m.h, n.w / m.w] : [n.w / m.w, n.h / m.h];
  return { u: x - l / 2, v: y - h / 2, l, a: h };
}
// tamanho da foto do corte c, em pontos, como a pessoa vê
export function pontosDoCorte(c, { W, H, orientation }) {
  const m = meioELados(c, W, H);
  return viradaNoArquivo(orientation) ? [m.h, m.w] : [m.w, m.h];
}
// o maior tamanho de papel (cm) que o corte aguenta com 200 pontos por polegada; "" quando nem 10x15 dá
export function papelDoCorte(largura, altura) {
  const [maior, menor] = [Math.max(largura, altura), Math.min(largura, altura)].map(x => x / 78.74);
  const cabe = [
    [20, 30],
    [15, 20],
    [13, 18],
    [10, 15]
  ].find(([a, b]) => menor >= a * 0.98 && maior >= b * 0.98);
  return cabe ? cabe.join("x") : "";
}
export const PASSO_CORTE = {
  girar: n => ({ girar: -0.5 * n }), // no Lightroom, ângulo positivo vira para a esquerda
  altura: n => ({ dy: 0.02 * n }),
  lado: n => ({ dx: 0.02 * n }),
  distancia: n => ({ zoom: n < 0 ? 0.95 : 1 / 0.95 })
};

// ---------- as palavras ----------
const limpo = t =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const MENOS = /\b(menos|tir|remov|diminu|reduz|baix)/;
// [palavra, qual, para que lado vai o "mais"]; a primeira que combinar vale
const PALAVRAS = [
  [/espinha|mancha|cravo|acne/, "espinha", 0],
  [/(tir|sem)\w* (o )?corte|foto inteira/, "semCorte", 0],
  [/linha|fundo torto|parede/, "linhas", 0],
  [/\b(em|de) pe\b|vertical/, "formato", -1, 1],
  [/deitad|horizontal/, "formato", 1, 1],
  [/pele.*(lis|suav)|lisa/, "pele", -1, 1],
  [/pele.*natural|natural/, "pele", 1, 1],
  [/(rosto|cara|pele).*(escur|estour)|escur\w* (o |a )?(rosto|cara|pele)/, "luzRosto", -1],
  [/(rosto|cara|pele).*(clar|luz|branc)|(clar\w*|luz) (o |a |do |da )?(rosto|cara|pele)/, "luzRosto", 1],
  [/pele.*laranja|laranja.*pele/, "peleLaranja", 1],
  [/estourad|estouro/, "branco", -1, 1],
  [/sombra.*escur|escur.*sombra/, "sombras", -1],
  [/sombra/, "sombras", 1],
  [/contraste/, "contraste", 1],
  [/nevoa|neblina/, "nevoa", 1],
  [/laranja/, "laranja", 1],
  [/vermelh/, "vermelho", 1],
  [/amarel/, "amarelo", 1],
  [/quente/, "temperatura", 1],
  [/fri[ao]|azul/, "temperatura", -1],
  [/verde/, "tom", -1],
  [/rosa|magenta/, "tom", 1],
  [/granulad|ruido|grao/, "granulado", 1],
  [/nitid/, "nitidez", 1],
  [/textura/, "textura", 1],
  [/preto/, "preto", -1],
  [/(gir|vir|rod)\w*.*esquerda/, "girar", -1],
  [/(gir|vir|rod)\w*.*direita/, "girar", 1],
  [/aproxim|mais perto|zoom/, "distancia", -1],
  [/afast|longe|abr\w+ (o )?corte/, "distancia", 1],
  [/sub(ir|a|e)\b|para cima/, "altura", -1],
  [/desc|para baixo/, "altura", 1],
  [/esquerda/, "lado", -1],
  [/direita/, "lado", 1],
  [/escur/, "foto", -1],
  [/clar|branc|luz|ilumin/, "foto", 1],
  [/\bcor(es)?\b|colorid|viv[ao]/, "cor", 1]
];
// "mais branco, menos laranja, muito mais escuro" → [["foto", 1], ["laranja", -1], ["foto", -2]]
export function entender(texto) {
  const partes = limpo(texto)
    .replace(/(?<!muito |bem |pouco )\b(muito |bem |pouco |um pouco )?(mais|menos|tir[ae]r?)\b/g, "|$&")
    .split(/\||[,;.\n]|\b e \b|\bmas\b/)
    .map(x => x.trim())
    .filter(Boolean);
  const r = [];
  let antes = ""; // "rosto mais escuro": a primeira parte diz de quem se fala
  for (const parte of partes) {
    const p = `${antes} ${parte}`.trim();
    const achou = PALAVRAS.find(([re]) => re.test(p));
    antes = achou ? "" : p;
    if (!achou) continue;
    const [, qual, lado, fixo] = achou;
    const forca = /\bmuito|\bbem /.test(p) ? 2 : 1;
    // "está laranja" é queixa: o conserto é para o outro lado
    const contra = MENOS.test(p) || (/\b(esta|ta|ficou)\b/.test(p) && !/\bmais\b/.test(p));
    r.push([qual, lado * forca * (!fixo && contra ? -1 : 1) + 0]);
  }
  return r;
}

// ---------- a foto no arquivo ----------
// linha do Lightroom → tamanho do arquivo antes de virar a foto em pé, e a borda vazia que a perspectiva deixa
export function fotoDe(x) {
  const [a, b] = [Number(x.largura), Number(x.altura)];
  const emPe = x.orientation === "DA" || x.orientation === "BC";
  const pv = Number(x.PerspectiveVertical) || 0;
  const ph = Number(x.PerspectiveHorizontal) || 0;
  return {
    W: emPe ? Math.max(a, b) : a,
    H: emPe ? Math.min(a, b) : b,
    orientation: x.orientation,
    lente: Number(x.focal) ? Math.min(1, 30.9 / Number(x.focal)) : 1,
    folga: 0.002 * Math.max(Math.abs(pv), Math.abs(ph))
  };
}
// p da perspectiva, como o lr-conta usa, a partir do que está no Lightroom
const perspectivaDe = ({ orientation, pv = 0, ph = 0, lente = 1 }) =>
  ((orientation === "DA" ? ph : orientation === "BC" ? -ph : -pv) * lente) / 100;

// ponto tocado na foto cortada (u e v de 0 a 1, na tela) → lugar no arquivo (0 a 1), antes de corte, giro e perspectiva
export function noArquivo({ u, v, raio = RAIO_ESPINHA }, c, foto) {
  const { W, H, orientation } = foto;
  const m = meioELados(c, W, H);
  const r = -c.CropAngle / 57.29578;
  const { X, Y } = lugarNoCorte({ u, v }, m, orientation);
  let x = m.x + X * Math.cos(r) + Y * Math.sin(r);
  let y = m.y - X * Math.sin(r) + Y * Math.cos(r);
  const p = perspectivaDe(foto);
  if (p) {
    // a perspectiva é medida na foto como a pessoa vê
    const L = Math.max(W, H);
    const emX = orientation === "DA" ? -(x - W / 2) : orientation === "BC" ? x - W / 2 : y - H / 2;
    const z = 1 - (p * emX) / L;
    x = (x - W / 2) / z + W / 2;
    y = (y - H / 2) / z + H / 2;
  }
  return { x: red(lim(x / W, 0, 1)), y: red(lim(y / H, 0, 1)), raio: red((raio * Math.max(m.w, m.h)) / Math.max(W, H)) };
}

// onde está cada rosto principal, para o Lightroom mudar só a luz e a pele dele: "x,y,raio x,raio y;..." no arquivo.
// pele: do lr-olhar; linha: a foto na lista do Lightroom, com o corte que a imagem olhada tinha; minimo: só os rostos mais claros que isso
export function rostosNoArquivo(pele, linha, minimo = 0) {
  const g = pele.filter(q => q.alto && q.h > 0.68 * pele[0].h);
  const claros = g.filter(q => q.L > minimo);
  const foto = { ...fotoDe(linha), pv: num(linha.PerspectiveVertical), ph: num(linha.PerspectiveHorizontal) };
  const c = Object.fromEntries(CAMPOS_CORTE.map(k => [k, Number.isFinite(Number(linha[k])) ? Number(linha[k]) : SEM_CORTE[k]]));
  const m = meioELados(c, foto.W, foto.H);
  const deitada = foto.orientation !== "DA" && foto.orientation !== "BC";
  return (claros.length ? claros : g)
    .map(q => {
      const { x, y } = noArquivo(q, c, foto);
      const alto = q.alto * (deitada ? m.h : m.w); // altura do rosto em pontos do arquivo
      const [ry, rx] = [0.75 * alto, 0.62 * alto];
      return [x, y, ...(deitada ? [rx / foto.W, ry / foto.H] : [ry / foto.W, rx / foto.H])].map(red).join(",");
    })
    .join(";");
}

// de onde copiar a pele para tapar uma espinha: o pedaço ao lado mais parecido com a pele em volta dela.
// img: { data, width, height } da foto mostrada; p: o lugar tocado (0 a 1); outros: as espinhas, para não copiar uma delas
export const RAIO_ESPINHA = 0.008;
export function peleParecida(img, p, outros = []) {
  const { data, width: w, height: h } = img;
  const r = Math.max(2, (p.raio || RAIO_ESPINHA) * Math.max(w, h));
  const [px, py] = [p.u * w, p.v * h];
  const media = (x, y, de, ate) => {
    const v = [];
    for (let a = 0; a < 16; a++)
      for (let t = 0; t < 3; t++) {
        const k = r * (de + ((ate - de) * t) / 2);
        const [i, j] = [Math.round(x + k * Math.cos(a * 0.3927)), Math.round(y + k * Math.sin(a * 0.3927))];
        if (i < 0 || j < 0 || i >= w || j >= h) return null;
        const o = (j * w + i) * 4;
        v.push([data[o], data[o + 1], data[o + 2]]);
      }
    const m = [0, 1, 2].map(k => v.reduce((s, q) => s + q[k], 0) / v.length);
    return { m, varia: v.reduce((s, q) => s + Math.hypot(...q.map((x, k) => x - m[k])), 0) / v.length };
  };
  const volta = media(px, py, 1.1, 1.5);
  let melhor = null;
  for (const k of [2.3, 3.2, 4.2])
    for (let a = 0; volta && a < 24; a++) {
      const [x, y] = [px + r * k * Math.cos(a * 0.2618), py + r * k * Math.sin(a * 0.2618)];
      if (outros.some(q => q !== p && Math.hypot(q.u * w - x, q.v * h - y) < 2 * r)) continue;
      const c = media(x, y, 0.1, 1.1);
      if (!c) continue;
      const nota = Math.hypot(...c.m.map((v, i) => v - volta.m[i])) + 1.5 * c.varia + k;
      if (!melhor || nota < melhor.nota) melhor = { nota, u: x / w, v: y / h };
    }
  return melhor ? { u: melhor.u, v: melhor.v } : { u: p.u + ((p.u < 0.5 ? 1 : -1) * r * 2.5) / w, v: p.v };
}

// o que ainda está torto no fundo da foto como ela está agora; null quando não há linha segura
export function endireitar(visto, c, foto) {
  const l = visto.parede || (visto.fundo && visto.fundo.certeza >= 0.5 ? visto.fundo : null);
  if (!l) return null;
  const novo = mudarCorte(c, foto, { girar: lim(l.giro, -8, 8) });
  const abre = lim(l.abre || 0, -7, 7);
  if (Math.abs(abre) <= 0.6 || !visto.parede) return novo;
  const [Wv, Hv] = foto.orientation === "AB" ? [foto.W, foto.H] : [foto.H, foto.W];
  const v = ((-abre / 57.29578) * Math.max(Wv, Hv) * 100) / Wv / (foto.lente || 1);
  return foto.orientation === "AB"
    ? { ...novo, PerspectiveVertical: Math.round((foto.pv || 0) - v) }
    : { ...novo, PerspectiveHorizontal: Math.round((foto.ph || 0) + (foto.orientation === "DA" ? v : -v)) };
}
