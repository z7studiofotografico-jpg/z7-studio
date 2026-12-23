// 🎓 (23/12/2026) O desenho do diploma, do certificado e do calendário (usado por diploma-tela.js).
import { BASE, ehCal, ehTurma } from "./diploma-modelos.js";
export const cv = document.getElementById("c");
export const g = cv.getContext("2d");
// o que está na tela agora: os ajustes (s), a foto do aluno e os logos; diploma-tela.js troca por aqui
export let s = { ...BASE.particular },
  aluno = null,
  logoP = null;
export const embl = {},
  imgs = {};
export const porAjustes = v => (s = v);
export const porAluno = v => (aluno = v);
let calend = () => {}; // o desenho dos calendários (diploma-calendario.js), que diploma-tela.js liga aqui
export const porCalendario = f => (calend = f);
let turma = () => {}; // o quadro da turma (diploma-turma.js), ligado do mesmo jeito
export const porTurma = f => (turma = f);
export const porLogo = v => (logoP = v);
export const mix = (a, b, t) =>
  "#" +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, "0")
    )
    .join("");
export const troca = t => {
  const c = s.colegio.trim(),
    n = c || "Nome do colégio";
  return t
    .replace(/\[O colégio\]/g, () => (/^(escola|e\.? ?m\b|creche|unidade|associa)/i.test(c) ? "A " : "O ") + n)
    .replace(/\[COLÉGIO\]/g, () => n.toUpperCase())
    .replace(/\[colégio\]/g, () => n)
    .replace(/\[série\]/g, () => s.serie || "___ ano");
};
const O1 = new Path2D("M0 0H1085C1010 170 880 245 700 238C540 232 400 190 325 305C255 420 330 540 310 690C292 830 150 900 0 958Z"),
  O2 = new Path2D("M0 0H975C880 160 720 205 560 192C420 178 300 175 245 290C195 410 265 540 240 650C205 780 110 815 0 868Z"),
  O3 = new Path2D("M910 0C800 120 650 150 480 125C330 115 200 220 208 370C228 520 200 660 0 758");
export function onda() {
  const a = g.createLinearGradient(0, 0, 900, 700);
  a.addColorStop(0, mix(s.cor, "#000000", 0.12));
  a.addColorStop(1, mix(s.cor, "#ffffff", 0.14));
  g.fillStyle = mix(s.cor, "#000000", s.modelo == "publico" ? 0.08 : 0.42);
  g.fill(O1);
  if (s.modelo == "publico") {
    g.strokeStyle = s.ouro;
    g.lineWidth = 7;
    g.stroke(O1);
  }
  g.save();
  g.shadowColor = "#0007";
  g.shadowBlur = 40;
  g.shadowOffsetX = 8;
  g.shadowOffsetY = 10;
  g.fillStyle = a;
  g.fill(O2);
  g.restore();
  g.strokeStyle = s.detalhe;
  g.lineWidth = 5;
  g.stroke(O3);
  if (s.modelo != "publico") {
    g.fillStyle = "#ffffffb0";
    for (let y = -6; y <= 6; y++)
      for (let x = 0; x < 8; x++) {
        g.beginPath();
        g.arc(210 - Math.abs(y) * 20 + x * -20 + 45, 170 + y * 20, 2 + (8 - x) * 0.7, 0, 7);
        if (210 - Math.abs(y) * 20 - x * 20 + 45 > 40) g.fill();
      }
  }
}
function finas() {
  g.strokeStyle = mix(s.ouro, s.fundo, 0.5);
  g.lineWidth = 5;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.moveTo(2620 + i * 46, 0);
    g.bezierCurveTo(3080 + i * 12, 90, 2960 + i * 26, 330, 3050 + i * 24, 560);
    g.bezierCurveTo(3140 + i * 20, 790 - i * 34, 3300, 1060 - i * 62, 3520, 1150 - i * 92);
    g.stroke();
  }
}
export function escr(t, x, y, f, tam, c, o = {}) {
  if (!t) return y;
  t = troca(t);
  g.fillStyle = c;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  let z = tam;
  const L = t.split("\n"),
    fo = () => {
      g.font = `${o.i ? "italic " : ""}${o.p || 400} ${z}px "${f}",serif`;
      g.letterSpacing = (o.e || 0) * z + "px";
    };
  fo();
  while (z > 20 && Math.max(...L.map(l => g.measureText(l).width)) > (o.m || 2300)) {
    z -= 2;
    fo();
  }
  L.forEach((l, i) => g.fillText(l, x + ((o.e || 0) * z) / 2, y + i * z * 1.4));
  g.letterSpacing = "0px";
  return y + (L.length - 1) * z * 1.4;
}
export function risco(x0, x1, y, c, w, d) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.setLineDash(d || []);
  g.beginPath();
  g.moveTo(x0, y);
  g.lineTo(x1, y);
  g.stroke();
  g.setLineDash([]);
}
export function divisor(x, y, w) {
  g.fillStyle = s.ouro;
  risco(x - w, x - 50, y, s.ouro, 4);
  risco(x + 50, x + w, y, s.ouro, 4);
  g.save();
  g.translate(x, y);
  g.rotate(Math.PI / 4);
  g.fillRect(-17, -17, 34, 34);
  g.restore();
}
function selo(x, y, r) {
  const c = mix(s.ouro, "#fff3a0", 0.75),
    e = mix(s.ouro, "#8a5c10", 0.35),
    m = mix(s.ouro, "#ffe88a", 0.5);
  for (const k of [-1, 1]) {
    g.save();
    g.translate(x, y);
    g.rotate(k * -0.38);
    g.fillStyle = k < 0 ? m : s.ouro;
    g.beginPath();
    g.moveTo(-r * 0.3, r * 0.5);
    g.lineTo(r * 0.3, r * 0.5);
    g.lineTo(r * 0.3, r * 1.65);
    g.lineTo(0, r * 1.4);
    g.lineTo(-r * 0.3, r * 1.65);
    g.fill();
    g.restore();
  }
  g.beginPath();
  for (let i = 0; i <= 360; i++) {
    const a = (i * Math.PI) / 180,
      q = r * (1 + (s.selo == "solar" ? 0.045 * Math.cos(a * 22) : 0));
    g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
  }
  g.fillStyle = m;
  g.fill();
  g.strokeStyle = e;
  g.lineWidth = 4;
  g.stroke();
  const q = r * 0.76;
  let gr;
  if (s.selo == "solar") {
    gr = g.createConicGradient(0.4, x, y);
    for (let i = 0; i <= 12; i++) gr.addColorStop(i / 12, i % 2 ? c : e);
  } else {
    gr = g.createLinearGradient(x - q, y - q, x + q, y + q);
    gr.addColorStop(0, c);
    gr.addColorStop(1, s.ouro);
  }
  g.beginPath();
  g.arc(x, y, q, 0, 7);
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = c;
  g.lineWidth = 8;
  g.stroke();
  if (s.selo == "estrela") {
    g.fillStyle = "#fff6dc";
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        z = i % 2 ? r * 0.17 : r * 0.4;
      g.lineTo(x + z * Math.cos(a), y + z * Math.sin(a));
    }
    g.fill();
  }
}
export let cxA = null,
  cxL = null;
// as caixas do aluno e do logo na tela (para arrastar)
export const porCaixas = (a, l) => {
  cxA = a;
  cxL = l;
};
export const oLogo = () =>
  s.logo == "escola" ? embl["#" + s.colegio.trim()] || logoP : s.logo == "cidade" ? embl[s.cidade] || imgs[s.cidade] : imgs[s.logo];
export function traco(b, t) {
  g.save();
  g.setLineDash([26, 18]);
  g.lineWidth = 6;
  g.strokeStyle = "#8a8f8c";
  g.strokeRect(...b);
  g.setLineDash([]);
  escr(t, b[0] + b[2] / 2, b[1] + b[3] / 2, "Montserrat", 46, "#6b706d", { m: b[2] - 30 });
  g.restore();
}
function cantos() {
  if (s.estilo == "ondas") onda();
  else if (s.estilo == "classico") {
    g.strokeStyle = s.ouro;
    g.lineWidth = 10;
    for (const [d, w] of [
      [150, 10],
      [176, 3]
    ]) {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(d, 1240);
      g.lineTo(d, d + 230);
      g.quadraticCurveTo(d + 230, d + 230, d + 230, d);
      g.lineTo(1754, d);
      g.moveTo(1754, 2480 - d);
      g.lineTo(d + 230, 2480 - d);
      g.quadraticCurveTo(d + 230, 2250 - d, d, 2250 - d);
      g.lineTo(d, 1240);
      g.stroke();
    }
    g.fillStyle = s.cor;
    g.beginPath();
    g.rect(0, 0, 1754, 2480);
    g.moveTo(70, 70);
    g.lineTo(70, 2410);
    g.lineTo(1754, 2410);
    g.lineTo(1754, 70);
    g.fill("evenodd");
    for (const y of [245, 2235]) {
      g.save();
      g.translate(245, y);
      for (let i = 0; i < 16; i++) {
        g.rotate(Math.PI / 8);
        g.beginPath();
        g.ellipse(48, 0, 46, 13, 0, 0, 7);
        g.strokeStyle = s.ouro;
        g.lineWidth = 4;
        g.stroke();
      }
      g.fillStyle = s.cor;
      g.beginPath();
      g.arc(0, 0, 20, 0, 7);
      g.fill();
      g.restore();
    }
  } else {
    const t = (c, ...p) => {
      g.fillStyle = c;
      g.beginPath();
      p.forEach(q => g.lineTo(...q));
      g.fill();
    };
    t(mix(s.cor, "#ffffff", 0.72), [0, 0], [1180, 0], [0, 1180]);
    t(s.ouro, [0, 0], [1000, 0], [0, 1000]);
    t(s.cor, [0, 0], [965, 0], [0, 965]);
    t(mix(s.cor, "#000000", 0.35), [0, 0], [560, 0], [0, 560]);
    t(s.detalhe, [620, 0], [650, 0], [0, 650], [0, 620]);
    t(s.ouro, [0, 2480], [0, 2320], [160, 2480]);
    g.fillStyle = s.ouro;
    g.fillRect(1180, 60, 574, 6);
    g.fillRect(60, 1180, 6, 1130);
  }
}
export function pinta(fim) {
  if (s.nomes || ehTurma(s.modelo)) return desenha(fim);
  // sem o nome do aluno na arte (o nome continua guardado)
  const n = s.nome;
  s.nome = "";
  desenha(fim);
  s.nome = n;
}
function desenha(fim) {
  if (ehTurma(s.modelo)) return turma(fim);
  if (cv.width !== 3508 || cv.height !== 2480) Object.assign(cv, { width: 3508, height: 2480 });
  if (ehCal(s.modelo)) return calend(fim);
  const P = s.modelo != "particular",
    X = P ? 1954 : 1754,
    X2 = P ? 1954 : 1800,
    k = s.tTxt / 100;
  g.fillStyle = s.fundo;
  g.fillRect(0, 0, 3508, 2480);
  if (s.linhas) {
    finas();
    g.save();
    g.translate(3508, 2480);
    g.rotate(Math.PI);
    finas();
    g.restore();
  }
  if (s.moldura) {
    g.strokeStyle = s.ouro;
    g.lineWidth = 6;
    g.strokeRect(120, 120, 3268, 2240);
    g.lineWidth = 2;
    g.strokeRect(152, 152, 3204, 2176);
  }
  if (s.ondas) {
    cantos();
    g.save();
    g.translate(3508, 2480);
    g.rotate(Math.PI);
    cantos();
    g.restore();
  }
  const lg = oLogo();
  cxL = null;
  if (s.logo) {
    const w0 = P ? 1010 : 370,
      h0 = P ? 215 : 320;
    if (lg) {
      const e = (Math.min(w0 / lg.width, h0 / lg.height) * s.lt) / 100,
        w = lg.width * e,
        h = lg.height * e;
      cxL = [s.lx - w / 2, s.ly - h / 2, w, h];
      g.drawImage(lg, ...cxL);
    } else if (!fim) {
      cxL = [s.lx - w0 / 2, s.ly - h0 / 2, w0, h0];
      traco(cxL, s.logo == "cidade" ? "Envie o emblema: " + (s.cidade || "cidade") : "Logo da escola");
    }
  }
  if (P) {
    escr(s.escola, X, 522, s.fTxt, 52 * k, s.letra, { p: 700, e: 0.14, m: 1700 });
    escr(s.titulo, X, 783, s.fTit, (190 * s.tTit) / 100, s.letra, { p: 700, e: 0.08, m: 1900 });
    escr(s.sub, X, 897, s.fTit, 76 * k, s.ouro, { e: 0.24 });
    divisor(X, 980, 514);
    escr(s.abre, X, 1132, s.fTxt, 50 * k, "#222c38", { m: 1900 });
    if (s.nome) escr(s.nome, X, 1355, s.fNome, 150, s.letra, { m: 1560 });
    risco(1140, 2768, 1416, s.ouro, 5);
    escr(s.corpo, X, 1552, s.fTxt, 50 * k, "#222c38", { m: 1830 });
    escr(s.data, X, 1806, s.fTxt, 44 * k, "#222c38", { i: 1 });
    const a = s.ass2
      ? [
          [1640, 2140],
          [2260, 2760]
        ]
      : [[1760, 2560]];
    a.forEach(([p, q], i) => {
      risco(p, q, 2170, s.letra, 4);
      escr(i ? s.ass2 : s.ass1, (p + q) / 2, 2242, s.fTxt, 46 * k, "#222c38", { e: 0.08 });
    });
    if (s.selo) selo(1400, 2065, 125);
  } else {
    escr(s.escola, X, 190, s.fTxt, 54 * k, s.letra, { p: 700, e: 0.1, m: 1450 });
    escr(s.titulo, X, 482, s.fTit, (245 * s.tTit) / 100, s.letra, { p: 700, e: 0.05, m: 1500 });
    escr(s.sub, X, 638, s.fTxt, 72 * k, s.letra, { e: 0.07 });
    escr(s.abre, X, 736, s.fTxt, 72 * k, s.letra, { e: 0.07, m: 2150 });
    if (s.nome) {
      escr(s.nome, X2, 1105, s.fNome, 170, s.letra, { m: 1580 });
      risco(1005, 2595, 1172, s.ouro, 6);
    } else risco(1005, 2595, 1155, s.ouro, 11, [232, 39]);
    divisor(X2, 1270, 690);
    const y = escr(s.corpo, X2, 1408, s.fTxt, 72 * k, s.letra, { e: 0.07, m: 1900 });
    escr(s.data, X2, y + 130, s.fTxt, 56 * k, s.letra, { i: 1 });
    risco(942, 1540, 2144, s.ouro, 6, [30, 12]);
    escr(s.ass1, 1241, 2215, s.fTxt, 52 * k, s.letra, { e: 0.05 });
    if (s.ass2) {
      risco(1946, 2546, 2144, s.ouro, 6, [30, 12]);
      escr(s.ass2, 2246, 2215, s.fTxt, 52 * k, s.letra, { e: 0.05 });
    }
    if (s.selo) selo(1753, 2004, 200);
  }
  const h = ((P ? 1210 : 1400) * s.at) / 100;
  cxA = null;
  if (aluno) {
    const w = (h * aluno.width) / aluno.height;
    cxA = [s.ax - w / 2, s.ay - h, w, h];
    g.drawImage(aluno, ...cxA);
  } else if (!fim) {
    const w = h * 0.5;
    cxA = [s.ax - w / 2, s.ay - h, w, h];
    traco(cxA, "PNG do aluno");
  }
}
