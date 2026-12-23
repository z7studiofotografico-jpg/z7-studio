// 📅 (23/12/2026) Os calendários da tela "Diploma e calendário": 5 desenhos com os mesmos meses e feriados.
import { g, s, aluno, imgs, mix, escr, risco, divisor, traco, onda, oLogo, porCaixas } from "./diploma-arte.js";
const MES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
function feriados(a) {
  const b = a % 19,
    c = (a / 100) | 0,
    d = a % 100,
    e = (19 * b + c - (c >> 2) - (((c - (((c + 8) / 25) | 0) + 1) / 3) | 0) + 15) % 30,
    f = (32 + 2 * (c % 4) + 2 * (d >> 2) - e - (d % 4)) % 7,
    h = ((b + 11 * e + 22 * f) / 451) | 0,
    n = e + f - 7 * h + 114,
    P = [((n / 31) | 0) - 1, (n % 31) + 1],
    o = {},
    p = (m, d, t) => (o[m] ??= []).push([d, t]),
    mv = (k, t) => {
      const q = new Date(a, P[0], P[1] + k);
      p(q.getMonth(), q.getDate(), t);
    };
  p(0, 1, "Confraternização Universal");
  mv(-48, "Carnaval");
  mv(-47, "Carnaval");
  mv(-46, "Quarta-feira de Cinzas");
  mv(-2, "Sexta-feira Santa");
  mv(0, "Páscoa");
  p(3, 21, "Tiradentes");
  p(4, 1, "Dia do Trabalho");
  mv(60, "Corpus Christi");
  p(8, 7, "Independência do Brasil");
  p(9, 12, "Nossa Senhora Aparecida");
  p(10, 2, "Finados");
  p(10, 15, "Proclamação da República");
  p(10, 20, "Consciência Negra");
  p(11, 25, "Natal");
  for (const m in o) o[m].sort((x, y) => x[0] - y[0]);
  return o;
}
function ouroG(x0, y0, x1, y1) {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  ["#8a5c10", "#fff3a0", s.ouro, "#fff3a0", "#8a5c10"].forEach((c, i) =>
    q.addColorStop(i / 4, i % 2 ? mix(s.ouro, c, 0.65) : mix(s.ouro, c, 0.3))
  );
  return q;
}
const FUNDO_MES = [
  "#e2574c",
  "#f08a24",
  "#d9a404",
  "#5aa83a",
  "#1f9d8a",
  "#2b8fd0",
  "#3f63c9",
  "#7a4fc0",
  "#b0449f",
  "#d8447a",
  "#b8602a",
  "#2f7d4f"
];
// um mês: x, y do canto, z = tamanho (1 = 386 de largura) e o jeito do nome ("faixa", "nome", "cartao" ou "cores")
function mes(m, x, y, z, jeito, fe) {
  const A = s.ano,
    dn = mix(s.ouro, "#8a5c10", 0.3),
    cor = jeito == "cores" ? FUNDO_MES[m] : s.cor;
  g.save();
  g.translate(x, y);
  g.scale(z, z);
  if (jeito == "cartao" || jeito == "cores") {
    g.fillStyle = "#ffffffe6";
    g.strokeStyle = mix(cor, "#ffffff", 0.55);
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(-20, -14, 426, 546, 26);
    g.fill();
    g.stroke();
  }
  if (jeito == "nome") {
    escr(MES[m], 193, 52, s.fTit, 50, s.cor, { p: 700, e: 0.06, m: 370 });
    risco(0, 386, 74, s.ouro, 5);
  } else {
    g.fillStyle = cor;
    g.beginPath();
    g.roundRect(0, 0, 386, 68, jeito == "cores" ? 34 : 14);
    g.fill();
    if (jeito == "faixa") risco(0, 386, 76, s.ouro, 4);
    escr(MES[m], 193, 50, jeito == "faixa" ? "Cinzel" : s.fTit, 46, "#ffffff", { p: 700, m: 350 });
  }
  const cx = d => 18 + d * 58;
  [..."DSTQQSS"].forEach((d, i) => escr(d, cx(i), 135, s.fTxt, 30, i ? "#4a4c55" : dn, { p: 700 }));
  const p = new Date(A, m, 1).getDay(),
    N = new Date(A, m + 1, 0).getDate(),
    fs = fe[m] || [];
  for (let d = 1; d <= N; d++) {
    const c = (p + d - 1) % 7,
      Y = 187 + (((p + d - 1) / 7) | 0) * 51,
      f = fs.some(q => q[0] == d);
    if (f) {
      g.fillStyle = s.detalhe;
      g.beginPath();
      g.arc(cx(c), Y - 12, 25, 0, 7);
      g.fill();
      g.strokeStyle = s.letra;
      g.lineWidth = 2;
      g.stroke();
    }
    escr("" + d, cx(c), Y, s.fTxt, 33, f || c ? s.letra : dn, { p: f ? 700 : 400 });
  }
  const nt = [];
  fs.forEach(([d, t]) => {
    const u = nt[nt.length - 1];
    if (u && u[1] == t) u[0] += " e " + d;
    else nt.push(["" + d, t]);
  });
  // (o mês de 6 semanas usa a linha das notas: elas descem um pouco)
  const y0 = 482 - (nt.length > 2 ? 14 : 0);
  g.font = `400 25px "${s.fTxt}"`;
  g.fillStyle = "#3a3c48";
  g.textAlign = "left";
  nt.forEach((q, i) => g.fillText(q[0] + " · " + q[1], -4, y0 + i * (nt.length > 2 ? 24 : 31), 400));
  g.restore();
}
function meses(x0, y0, px, py, col, z, jeito, de = 0, ate = 12) {
  const fe = feriados(s.ano);
  for (let m = de; m < ate; m++) mes(m, x0 + ((m - de) % col) * px, y0 + (((m - de) / col) | 0) * py, z, jeito, fe);
}
// o aluno dentro da janela da foto [x, y, largura, altura]; forma = desenho da janela (Path2D)
let caixaA = null;
function noQuadro(F, forma, fim, tam) {
  g.save();
  g.clip(forma);
  if (aluno) {
    let w, h;
    if (aluno.op) {
      const e = (Math.max(F[2] / aluno.width, F[3] / aluno.height) * s.at) / 100;
      w = aluno.width * e;
      h = aluno.height * e;
      caixaA = [s.ax - w / 2, s.ay - F[3] / 2 - h / 2, w, h];
    } else {
      const e = (Math.min(tam[1] / aluno.height, tam[0] / aluno.width) * s.at) / 100;
      w = aluno.width * e;
      h = aluno.height * e;
      caixaA = [s.ax - w / 2, s.ay - h, w, h];
    }
    g.drawImage(aluno, ...caixaA);
  } else if (!fim) {
    caixaA = [s.ax - 360, s.ay - tam[1] * 0.96, 720, tam[1] * 0.94];
    traco(caixaA, "PNG do aluno");
  }
  g.restore();
}
function poeLogo(fim, w0 = 560, h0 = 170) {
  if (!s.logo) return null;
  const lg = oLogo();
  if (lg) {
    const e = (Math.min(w0 / lg.width, h0 / lg.height) * s.lt) / 100,
      w = lg.width * e,
      h = lg.height * e,
      c = [s.lx - w / 2, s.ly - h / 2, w, h];
    g.globalCompositeOperation = "multiply";
    g.drawImage(lg, ...c);
    g.globalCompositeOperation = "source-over";
    return c;
  }
  if (fim) return null;
  const c = [s.lx - w0 / 2, s.ly - h0 / 2, w0, h0];
  traco(c, s.logo == "cidade" ? "Envie o emblema: " + (s.cidade || "cidade") : "Logo da escola");
  return c;
}
// o nome do colégio: sem logo na impressão, ele ocupa o lugar do logo, um pouco maior
function nomeColegio(x, y, tam, max, e, logo, fim) {
  const so = !logo && (fim || !s.logo),
    z = (tam * (so ? 1.4 : 1) * s.tTxt) / 100;
  escr(s.escola, x, so ? s.ly + z * 0.35 : y, s.fTxt, z, s.letra, { p: 700, e, m: max });
}
function anoGrande(x, y, tam, cor, contorno) {
  const f = `700 ${(tam * s.tTit) / 100}px "${s.fTit}",serif`;
  if (contorno) {
    g.save();
    g.font = f;
    g.textAlign = "center";
    g.lineJoin = "round";
    g.shadowColor = "#0006";
    g.shadowBlur = 14;
    g.shadowOffsetY = 8;
    g.lineWidth = tam * 0.08;
    g.strokeStyle = contorno == "ouro" ? ouroG(x - tam * 1.2, y - tam * 0.8, x + tam * 1.2, y) : contorno;
    g.strokeText(s.ano, x, y);
    g.restore();
  }
  g.font = f;
  g.textAlign = "center";
  g.fillStyle = cor;
  g.fillText(s.ano, x, y);
}
function site(x, y) {
  const zi = imgs._z7;
  if (zi && s.data) g.drawImage(zi, x - 440, y - 67, 96, 98);
  escr(s.data, x, y, "Cinzel", 44, s.letra, { p: 700, m: 800 });
}
const caixa = (x, y, w, h, r = 0) => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
};
function fundoFoto(x, y, r) {
  const q = g.createRadialGradient(x, y, 100, x, y + 200, r);
  q.addColorStop(0, mix(s.cor, mix(s.cor, "#ffffff", 0.6), 0.75));
  q.addColorStop(1, mix(s.cor, "#000000", 0.35));
  return q;
}
function base() {
  g.fillStyle = s.fundo;
  g.fillRect(0, 0, 3508, 2480);
}
function moldura() {
  if (!s.moldura) return;
  g.strokeStyle = s.cor;
  g.lineWidth = 26;
  g.strokeRect(58, 58, 3392, 2364);
  g.strokeStyle = ouroG(0, 0, 3508, 2480);
  g.lineWidth = 7;
  g.strokeRect(90, 90, 3328, 2300);
}
function classico(fim) {
  let z = 7;
  const sorte = () => (z = (z * 16807) % 2147483647) / 2147483647;
  base();
  const lz = g.createRadialGradient(2500, 1100, 200, 2000, 1200, 2300);
  lz.addColorStop(0, "#ffffffb0");
  lz.addColorStop(1, "#ffffff00");
  g.fillStyle = lz;
  g.fillRect(0, 0, 3508, 2480);
  if (s.ondas)
    for (const [cx, cy] of [
      [0, 0],
      [3508, 0],
      [3508, 2480],
      [0, 2480]
    ])
      for (let i = 0; i < 150; i++) {
        const a = sorte() * 7,
          q = Math.pow(sorte(), 2.2) * 620,
          t = (1 - q / 660) * 42 * sorte() + 3;
        g.globalAlpha = 0.45 + 0.5 * sorte();
        g.fillStyle = mix(s.ouro, "#fff3a0", sorte() * 0.7);
        g.beginPath();
        g.arc(cx + Math.cos(a) * q, cy + Math.sin(a) * q, t, 0, 7);
        g.fill();
      }
  g.globalAlpha = 1;
  moldura();
  g.save();
  g.shadowColor = "#0008";
  g.shadowBlur = 50;
  g.shadowOffsetX = 16;
  g.shadowOffsetY = 20;
  g.fillStyle = ouroG(150, 212, 1578, 2272);
  g.fillRect(150, 212, 1428, 2060);
  g.restore();
  g.fillStyle = "#fff";
  g.fillRect(172, 234, 1384, 2016);
  const F = [204, 266, 1320, 1952];
  g.fillStyle = fundoFoto(864, 900, 1400);
  g.fillRect(...F);
  noQuadro(F, caixa(...F), fim, [1240, 1830]);
  const l = poeLogo(fim);
  nomeColegio(1955, 395, 30, 660, 0.08, l, fim);
  anoGrande(2780, 385, 330, s.cor, "ouro");
  divisor(2780, 455, 400);
  meses(1690, 525, 424, 580, 4, 1, "faixa");
  site(2590, 2352);
  if (s.nome) escr(s.nome, 864, 2345, s.fNome, 86, s.letra, { m: 1300 });
  return l;
}
// foto em arco à direita, ondas nos cantos e os meses só com o nome colorido
function ondas(fim) {
  base();
  if (s.ondas) {
    g.save();
    g.scale(0.62, 0.62);
    onda();
    g.restore();
    g.save();
    g.translate(3508, 2480);
    g.rotate(Math.PI);
    onda();
    g.restore();
  }
  moldura();
  const F = [2360, 230, 940, 1960],
    arco = caixa(...F, [470, 470, 30, 30]);
  g.save();
  g.shadowColor = "#0007";
  g.shadowBlur = 46;
  g.shadowOffsetY = 16;
  g.fillStyle = ouroG(2330, 200, 3330, 2220);
  g.fill(caixa(2334, 204, 992, 2012, [496, 496, 54, 54]));
  g.restore();
  g.fillStyle = "#fff";
  g.fill(caixa(2346, 216, 968, 1988, [484, 484, 42, 42]));
  g.fillStyle = fundoFoto(2830, 800, 1500);
  g.fill(arco);
  noQuadro(F, arco, fim, [900, 1700]);
  anoGrande(1090, 400, 330, s.cor);
  risco(760, 1420, 488, s.ouro, 6);
  const l = poeLogo(fim, 620, 190);
  nomeColegio(1880, 440, 32, 720, 0.08, l, fim);
  meses(210, 560, 520, 612, 4, 1.09, "nome");
  g.fillStyle = "#ffffffe8";
  g.fill(caixa(2360, 2282, 940, 110, 55));
  site(2880, 2352);
  if (s.nome) {
    g.fillStyle = "#fffffff2";
    g.fill(caixa(2420, 2090, 820, 124, 62));
    escr(s.nome, 2830, 2176, s.fNome, 88, s.letra, { m: 760 });
  }
  return l;
}
// painel inclinado, com o aluno em pé por cima do ano
function moderno(fim) {
  base();
  const painel = new Path2D("M0 0H1420L1130 2480H0Z"),
    q = g.createLinearGradient(0, 0, 1200, 2480);
  q.addColorStop(0, mix(s.cor, "#ffffff", 0.16));
  q.addColorStop(1, mix(s.cor, "#000000", 0.42));
  if (s.ondas) {
    g.fillStyle = mix(s.cor, "#ffffff", 0.72);
    g.fill(new Path2D("M1420 0H1530L1240 2480H1130Z"));
    g.fillStyle = s.ouro;
    g.fill(new Path2D("M1420 0H1452L1162 2480H1130Z"));
  }
  g.fillStyle = q;
  g.fill(painel);
  g.save();
  g.clip(painel);
  g.globalAlpha = 0.16;
  g.strokeStyle = "#ffffff";
  g.lineWidth = 6;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.arc(620, 1200, 260 + i * 110, 0, 7);
    g.stroke();
  }
  g.restore();
  anoGrande(640, 520, 470, "#ffffff");
  noQuadro([0, 0, 1420, 2480], painel, fim, [1150, 1880]);
  if (s.nome) {
    g.fillStyle = "#ffffffee";
    g.fill(caixa(90, 2290, 960, 130, 65));
    escr(s.nome, 570, 2380, s.fNome, 92, s.letra, { m: 880 });
  }
  const l = poeLogo(fim, 760, 220);
  escr(s.escola, 2900, 262, s.fTxt, (42 * s.tTxt) / 100, s.letra, { p: 700, e: 0.08, m: 1000 });
  risco(2440, 3370, 318, s.ouro, 6);
  meses(1590, 452, 468, 622, 4, 1.06, "cartao");
  site(2560, 2388);
  return l;
}
// o aluno no meio, com seis meses de cada lado
function central(fim) {
  base();
  const lz = g.createRadialGradient(1754, 1300, 200, 1754, 1300, 1900);
  lz.addColorStop(0, "#ffffff");
  lz.addColorStop(1, "#ffffff00");
  g.fillStyle = lz;
  g.fillRect(0, 0, 3508, 2480);
  if (s.ondas) {
    g.fillStyle = s.cor;
    g.fill(new Path2D("M0 0H3508V190C2700 190 2300 330 1754 330C1208 330 808 190 0 190Z"));
    g.strokeStyle = s.ouro;
    g.lineWidth = 12;
    g.stroke(new Path2D("M0 212C808 212 1208 352 1754 352C2300 352 2700 212 3508 212"));
  }
  moldura();
  anoGrande(1754, 270, 270, s.ondas ? "#ffffff" : s.cor);
  const F = [1244, 660, 1020, 1560],
    forma = caixa(...F, [510, 510, 36, 36]);
  g.save();
  g.shadowColor = "#0006";
  g.shadowBlur = 46;
  g.shadowOffsetY = 14;
  g.fillStyle = ouroG(1210, 630, 2300, 2250);
  g.fill(caixa(1216, 632, 1076, 1616, [538, 538, 60, 60]));
  g.restore();
  g.fillStyle = "#fff";
  g.fill(caixa(1230, 646, 1048, 1588, [524, 524, 48, 48]));
  g.fillStyle = fundoFoto(1754, 1100, 1300);
  g.fill(forma);
  noQuadro(F, forma, fim, [980, 1440]);
  const l = poeLogo(fim, 760, 170);
  nomeColegio(1754, 606, 32, 980, 0.08, l, fim);
  meses(170, 420, 520, 650, 2, 1.14, "faixa", 0, 6);
  meses(2378, 420, 520, 650, 2, 1.14, "faixa", 6, 12);
  if (s.nome) escr(s.nome, 1754, 2325, s.fNome, 88, s.letra, { m: 1000 });
  site(1800, s.nome ? 2425 : 2370);
  return l;
}
// para os pequenos: cada mês de uma cor, estrelas e nuvens
function infantil(fim) {
  const ceu = g.createLinearGradient(0, 0, 0, 2480);
  ceu.addColorStop(0, mix(s.cor, "#ffffff", 0.62));
  ceu.addColorStop(1, s.fundo);
  g.fillStyle = ceu;
  g.fillRect(0, 0, 3508, 2480);
  if (s.ondas) {
    g.fillStyle = "#ffffffd0";
    for (const [x, y, z] of [
      [180, 190, 1.1],
      [1500, 150, 0.8],
      [3300, 180, 1.2],
      [90, 2350, 1.4],
      [1480, 2400, 1],
      [3420, 2400, 1.3]
    ]) {
      g.beginPath();
      for (const [a, b, r] of [
        [-120, 20, 70],
        [-40, -30, 95],
        [60, -10, 85],
        [140, 30, 60]
      ]) {
        g.moveTo(x + a * z + r * z, y + b * z);
        g.arc(x + a * z, y + b * z, r * z, 0, 7);
      }
      g.fill();
    }
    let k = 0;
    for (const [x, y, r] of [
      [470, 110, 42],
      [1130, 95, 34],
      [1610, 480, 30],
      [90, 900, 34],
      [1600, 1500, 34],
      [80, 1700, 28],
      [3440, 900, 26],
      [2000, 90, 30]
    ]) {
      g.fillStyle = [s.detalhe, "#ff8fb1", "#ffffff"][k++ % 3];
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5,
          t = i % 2 ? r * 0.45 : r;
        g.lineTo(x + t * Math.cos(a), y + t * Math.sin(a));
      }
      g.fill();
    }
  }
  const F = [230, 330, 1250, 1830];
  g.save();
  g.shadowColor = "#0005";
  g.shadowBlur = 40;
  g.shadowOffsetY = 14;
  g.fillStyle = "#fff";
  g.fill(caixa(170, 270, 1370, 1950, 150));
  g.restore();
  ["#e2574c", "#f7b52c", "#5aa83a", "#2b8fd0"].forEach((c, i) => {
    g.strokeStyle = c;
    g.lineWidth = 13;
    g.stroke(caixa(177 + i * 13, 277 + i * 13, 1356 - i * 26, 1936 - i * 26, 144 - i * 13));
  });
  g.fillStyle = fundoFoto(855, 900, 1500);
  g.fill(caixa(...F, 90));
  noQuadro(F, caixa(...F, 90), fim, [1180, 1700]);
  if (s.nome) {
    g.fillStyle = "#fff";
    g.fill(caixa(300, 2150, 1110, 140, 70));
    g.strokeStyle = "#f7b52c";
    g.lineWidth = 10;
    g.stroke(caixa(300, 2150, 1110, 140, 70));
    escr(s.nome, 855, 2245, s.fNome, 84, s.letra, { m: 1000 });
  }
  const l = poeLogo(fim, 600, 210);
  nomeColegio(2060, 425, 34, 760, 0.04, l, fim);
  const a = String(s.ano);
  g.font = `700 ${(330 * s.tTit) / 100}px "${s.fTit}",sans-serif`;
  g.textAlign = "center";
  g.lineJoin = "round";
  [...a].forEach((n, i) => {
    const x = 2620 + i * 205,
      y = 385 + (i % 2 ? 14 : -10);
    g.lineWidth = 34;
    g.strokeStyle = "#fff";
    g.strokeText(n, x, y);
    g.fillStyle = i == 1 ? s.detalhe : i == 2 ? "#e2574c" : i == 3 ? "#5aa83a" : s.cor;
    g.fillText(n, x, y);
  });
  meses(1652, 530, 455, 594, 4, 1.02, "cores");
  site(2560, 2380);
  return l;
}
const DESENHO = { calendario: classico, calOndas: ondas, calModerno: moderno, calCentral: central, calInfantil: infantil };
export function calend(fim) {
  caixaA = null;
  const l = DESENHO[s.modelo](fim);
  porCaixas(caixaA, l);
}
