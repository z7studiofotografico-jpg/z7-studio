// 🖼️ (23/12/2026) O quadro da turma da tela "Artes para imprimir": todas as fotos numa arte só, para imprimir.
// Sai em A4, no espaço do kit (21 x 14,8), em A3 e nos quadros grandes (30x40 até 60x90) que vão para o colégio.
// As fotos se ajeitam sozinhas: quantas fileiras couberem com a foto no maior tamanho possível.
import { pintaCena, cobreadoDe } from "./diploma-cenas.js";
import { cv, g, s, imgs, mix, escr, troca, oLogo, traco, porCaixas } from "./diploma-arte.js";

// tamanho → [largura, altura] em cm, deitado
export const TAMANHOS = {
  A4: [29.7, 21],
  A5: [21, 14.8],
  A3: [42, 29.7],
  "30x40": [40, 30],
  "40x50": [50, 40],
  "40x60": [60, 40],
  "50x60": [60, 50],
  "50x70": [70, 50],
  "60x80": [80, 60],
  "60x90": [90, 60]
};
export const ehGrande = t => t === "A3" || /^\d+x\d+$/.test(t);
const LADO = 3508; // lado maior do desenho, em unidades (as mesmas das outras artes)

// n fotos na área w × h (alto = altura ÷ largura da foto, com a faixa do nome embaixo): as fileiras com a foto maior.
// As primeiras fileiras ficam com as fotos que sobram, e todas ficam centralizadas.
export function fileiras(n, w, h, vao = 0.09, nome = 0, alto = 1.5) {
  let melhor = null;
  for (let r = 1; r <= n; r++) {
    const col = Math.ceil(n / r);
    const l = Math.min(w / (col + (col - 1) * vao), h / (r * (alto + nome) + (r - 1) * vao));
    if (!melhor || l > melhor.l) melhor = { l, r };
  }
  if (!melhor) return { l: 0, linhas: [] };
  const base = Math.floor(n / melhor.r),
    sobra = n % melhor.r;
  return { l: melhor.l, linhas: Array.from({ length: melhor.r }, (_, i) => base + (i < sobra ? 1 : 0)) };
}

let K = 1; // escala da saída (a sombra não acompanha a escala do desenho sozinha)
const sombra = (cor, b, y = 0) => {
  g.shadowColor = cor;
  g.shadowBlur = b * K;
  g.shadowOffsetY = y * K;
};
function ouro(x0, y0, x1, y1) {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  ["#7a5212", "#fff0b8", s.ouro, "#fff6d2", "#8a5c10"].forEach((c, i) => q.addColorStop(i / 4, mix(s.ouro, c, i % 2 ? 0.7 : 0.35)));
  return q;
}
// letras que só existem num peso (forçar o negrito deforma o desenho da letra)
const PESO = { "Great Vibes": 400, "DM Serif Display": 400, "Abril Fatface": 400, "Saira Stencil One": 400, "Poiret One": 400, Jost: 500 };
const fonte = (f, z) => (g.font = `${PESO[f] || 700} ${z}px "${f}",sans-serif`);
// o letreiro no estilo do modelo (s.tit), diminuindo até caber; devolve o tamanho usado
function letreiro(t, x, y, f, tam, max, alinha = "center") {
  t = troca(t || "");
  if (!t) return 0;
  let z = tam;
  fonte(f, z);
  while (z > 20 && g.measureText(t).width > max) fonte(f, (z -= 2));
  const metal = cores => {
    const q = g.createLinearGradient(0, y - z * 0.8, 0, y + z * 0.1);
    cores.forEach((c, i) => q.addColorStop(i / (cores.length - 1), c));
    return q;
  };
  const grande = z > 70,
    e = s.tit === "prata" && f === "Great Vibes" ? "ouro" : s.tit; // a letra cursiva é fina demais para a prata
  g.save();
  g.textAlign = alinha;
  g.textBaseline = "alphabetic";
  g.lineJoin = "round";
  g.fillStyle = e === "cor" || e === "contorno" || e === "entalhe" || e === "relevo" ? s.letra : "#ffffff";
  if (e === "ouro") {
    sombra("#000c", z * 0.16, z * 0.05);
    g.lineWidth = z * 0.05;
    g.strokeStyle = "#3a2606";
    g.strokeText(t, x, y);
    g.shadowColor = "transparent";
    g.fillStyle = grande ? ouro(0, y - z * 0.8, 0, y + z * 0.1) : mix(s.ouro, "#fff0c4", 0.6);
  } else if (e === "prata" && grande) {
    // prata por dentro e fio dourado em volta (o letreiro do quadro do Roberto Lyra)
    sombra("#000d", z * 0.22, z * 0.05);
    g.lineWidth = z * (z < 130 ? 0.06 : 0.1);
    g.strokeStyle = metal(["#fff3c4", s.ouro, "#8a5c10", "#ffe9a8"]);
    g.strokeText(t, x, y);
    g.shadowColor = "transparent";
    g.fillStyle = metal(["#ffffff", "#c9d1de", "#5e6a80", "#f5f7fb", "#aab4c4"]);
  } else if (e === "contorno") {
    g.lineWidth = z * 0.16;
    g.strokeStyle = "#ffffff";
    g.strokeText(t, x, y);
  } else if (e === "cobre") {
    sombra("#000b", z * 0.12, z * 0.05);
    if (grande) {
      const q = g.createLinearGradient(0, y - z * 0.8, 0, y + z * 0.1);
      cobreadoDe(q);
      g.fillStyle = q;
    } else g.fillStyle = "#f3d3bb";
  } else if (e === "entalhe" && grande) {
    // letra cavada: a borda de baixo pega luz e a de cima fica na sombra
    g.fillStyle = "#ffdfb075";
    g.fillText(t, x + z * 0.022, y + z * 0.03);
    g.fillStyle = "#140a03";
    g.fillText(t, x - z * 0.012, y - z * 0.016);
    g.fillStyle = "#2b1407";
  } else if (e === "entalhe") g.fillStyle = "#1a0a02";
  else if (e === "relevo" && grande) {
    const c = mix("#eceae6", s.cor, 0.07);
    for (const [cor, d] of [
      ["#ffffff", -1],
      [mix(c, "#000000", 0.62), 1]
    ]) {
      g.shadowColor = cor;
      g.shadowBlur = z * 0.07 * K;
      g.shadowOffsetX = g.shadowOffsetY = d * z * 0.045 * K;
      g.fillStyle = mix(c, s.cor, 0.72);
      g.fillText(t, x, y);
    }
    g.shadowColor = "transparent";
  } else if (e === "branco" || e === "prata") sombra("#000a", z * 0.14, z * 0.05);
  g.fillText(t, x, y);
  g.restore();
  return z;
}
// numa linha só; se o nome for comprido demais para isso, em duas, com a última na mesma altura
function umaOuDuas(t, x, y, f, tam, max) {
  t = troca(t || "");
  fonte(f, tam);
  const p = t.split(/\s+/);
  if (p.length < 3 || g.measureText(t).width * 0.62 <= max) return letreiro(t, x, y, f, tam, max, "left");
  // o corte que deixa as duas linhas mais parecidas
  const corte = p
    .slice(1)
    .map((_, i) => [p.slice(0, i + 1).join(" "), p.slice(i + 1).join(" ")])
    .map(l => ({ l, w: Math.max(...l.map(q => g.measureText(q).width)) }))
    .sort((a, b) => a.w - b.w)[0];
  const z = Math.min(tam * 0.62, (tam * max) / corte.w);
  letreiro(corte.l[0], x, y - z * 1.1, f, z, max * 1.02, "left");
  letreiro(corte.l[1], x, y, f, z, max * 1.02, "left");
}
// o nome do colégio em até 4 linhas, para a coluna; devolve onde terminou
function emLinhas(t, x, y, f, tam, max, linhas = 4) {
  const p = troca(t || "")
    .split(/\s+/)
    .filter(Boolean);
  if (!p.length) return y;
  for (let z = tam; ; z -= 4) {
    fonte(f, z);
    const l = [];
    for (const w of p) {
      const u = l.length ? l[l.length - 1] + " " + w : w;
      if (l.length && g.measureText(u).width <= max) l[l.length - 1] = u;
      else l.push(w);
    }
    if (z > 40 && (l.length > linhas || l.some(k => g.measureText(k).width > max))) continue;
    l.forEach((k, i) => letreiro(k, x, y + z * (0.8 + i * 1.08), f, z, max * 1.02, "left"));
    return y + z * (0.8 + (l.length - 1) * 1.08);
  }
}
function cobre(i, x, y, w, h, alto = 0.3) {
  const e = Math.max(w / i.width, h / i.height),
    a = w / e,
    b = h / e;
  g.drawImage(i, (i.width - a) / 2, (i.height - b) * alto, a, b, x, y, w, h);
}
function fundo(W, H, foto, A) {
  if (!foto) return pintaCena(s.cena, W, H, A);
  cobre(foto, 0, 0, W, H, 0.5);
  if (!s.escuro) return;
  g.fillStyle = "#00000059";
  g.fillRect(0, 0, W, H);
}
function bandeira(x, y, h) {
  const w = h / 0.7;
  g.fillStyle = "#009739";
  g.fillRect(x, y, w, h);
  g.fillStyle = "#fedd00";
  g.beginPath();
  g.moveTo(x + w * 0.085, y + h / 2);
  g.lineTo(x + w / 2, y + h * 0.12);
  g.lineTo(x + w * 0.915, y + h / 2);
  g.lineTo(x + w / 2, y + h * 0.88);
  g.fill();
  g.save();
  g.fillStyle = "#012169";
  g.beginPath();
  g.arc(x + w / 2, y + h / 2, h * 0.25, 0, 7);
  g.fill();
  g.clip();
  g.strokeStyle = "#ffffff";
  g.lineWidth = h * 0.045;
  g.beginPath();
  g.arc(x + w / 2 - h * 0.14, y + h * 1.06, h * 0.56, 0, 7);
  g.stroke();
  g.restore();
  return w;
}
// o contorno da foto: retângulo, cantos redondos, arco em cima ou círculo; f = folga (a moldura é a mesma forma, maior)
function contorno(x, y, w, h, f = 0) {
  const p = new Path2D(),
    m = s.mold;
  if (m === "circulo") p.arc(x + w / 2, y + h / 2, w / 2 + f, 0, 7);
  else {
    const r = m === "arco" ? [w / 2 + f, w / 2 + f, 0, 0] : m === "redonda" || m === "cores" ? w * 0.08 + f : 0;
    p.roundRect(x - f, y - f, w + 2 * f, h + 2 * f, r);
  }
  return p;
}
// b = quanto a moldura passa da foto (em relação à largura)
const BORDA = {
  ouro: 0.035,
  canaleta: 0.055,
  branca: 0.035,
  fina: 0.016,
  redonda: 0.045,
  papel: 0.05,
  metal: 0.04,
  gesso: 0.05,
  cor: 0.03,
  circulo: 0.035,
  nicho: 0.02,
  nada: 0,
  arco: 0
};
function moldura(x, y, w, h) {
  const m = s.mold,
    b = w * (BORDA[m] || 0);
  if (!b) return;
  g.save();
  if (m === "gesso") {
    for (const [c, d] of [
      ["#ffffff", -8],
      ["#4a463f90", 12]
    ]) {
      sombra(c, 18, d);
      g.shadowOffsetX = d * K;
      g.fillStyle = "#f3f1ed";
      g.fill(contorno(x, y, w, h, b));
    }
    return g.restore();
  }
  if (m === "papel") sombra("#00000080", 40, 20);
  else if (m === "nicho") sombra("#ffe2b470", 3, 7);
  else sombra("#0009", 22, 8);
  g.fillStyle =
    m === "ouro" || m === "circulo"
      ? ouro(x, y, x + w, y + h)
      : { fina: s.ouro, cor: s.cor, nicho: "#24120a", canaleta: "#3b2416", metal: "#141516" }[m] || "#ffffff";
  g.fill(contorno(x, y, w, h, b));
  g.restore();
  if (m === "branca" || m === "canaleta" || m === "metal") {
    const e = m === "branca" ? b : b * 0.22;
    if (m === "metal") cobreadoDe((g.strokeStyle = g.createLinearGradient(x, y, x + w, y + h)));
    else g.strokeStyle = m === "branca" ? s.ouro : ouro(x, y, x + w, y + h);
    g.lineWidth = Math.max(3, w * (m === "branca" ? 0.012 : 0.018));
    g.stroke(contorno(x, y, w, h, e));
  }
}
// no nicho, a madeira faz sombra por cima da foto
function dentroDoNicho(x, y, w, h) {
  g.save();
  g.clip(contorno(x, y, w, h));
  sombra("#000000d0", w * 0.09, w * 0.035);
  g.strokeStyle = "#24120a";
  g.lineWidth = w * 0.05;
  g.stroke(contorno(x, y, w, h, w * 0.03));
  g.restore();
}
// onde fica cada coisa, conforme o desenho do modelo (s.lay):
// topo = nome centralizado no alto · esq = nome à esquerda e ano à direita · lado = coluna com o nome · base = nome embaixo
function lugares(W, H, u, pe) {
  const lay = pe && s.lay === "lado" ? "esq" : s.lay || "topo",
    b = (s.borda || 0) * u,
    mg = 150 * u + b;
  const area = {
    topo: [mg, 350 * u + b, W - 2 * mg, H - 720 * u - 2 * b],
    esq: [mg, 470 * u, W - 2 * mg, H - 760 * u],
    lado: [W * 0.27 + 110 * u, 130 * u, W * 0.73 - 240 * u, H - 260 * u],
    base: [mg, 140 * u, W - 2 * mg, H - 860 * u]
  }[lay];
  return { lay, b, mg, x: area[0], y: area[1], w: area[2], h: area[3], col: lay === "lado" ? W * 0.27 : 0 };
}
// fotos = [{ img, nome }], fundoFoto = a imagem de fundo que a pessoa colocou (ou null)
export function desenhaTurma(fotos, fundoFoto, tam, fim, px = 0) {
  const [a, b] = TAMANHOS[tam] || TAMANHOS.A4,
    pe = s.pe && ehGrande(tam);
  const W = pe ? Math.round((LADO * b) / a) : LADO,
    H = pe ? LADO : Math.round((LADO * b) / a);
  K = px ? px / LADO : 1;
  cv.width = Math.round(W * K);
  cv.height = Math.round(H * K);
  g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  g.imageSmoothingQuality = "high";
  const u = Math.min(W, H) / 2480, // as letras acompanham o tamanho da folha
    A = lugares(W, H, u, pe);
  fundo(W, H, fundoFoto, A);
  // as fotos
  const ex = !fotos.length && !fim ? 24 : 0,
    n = fotos.length || ex,
    nomeH = s.nomes ? (["redonda", "papel", "canaleta", "gesso"].includes(s.mold) ? 0.26 : 0.2) : 0,
    vao = s.vao || 0.11,
    prop = s.mold === "circulo" ? 1 : 1.5;
  const { l, linhas } = fileiras(n, A.w, A.h, vao, nomeH, prop);
  const w = Math.min(l, W * 0.24),
    h = w * prop,
    ph = h + w * nomeH,
    alto = linhas.length * ph + (linhas.length - 1) * w * vao,
    col = Math.max(...linhas, 0),
    cabe = A.lay !== "topo" && Math.ceil(n / Math.max(col, 1)) <= linhas.length;
  // fora do "topo", as colunas ficam em prumo, a última fileira leva o que sobrar e a grade vai de margem a margem
  const passo = cabe && col > 1 ? Math.min((A.w - w) / (col - 1), w * 1.5) : w * (1 + vao),
    largura = (col - 1) * passo + w,
    x0 = A.x + (A.w - largura) / 2;
  let y = A.y + (A.h - alto) / 2,
    i = 0;
  for (const m of linhas) {
    const c = cabe ? Math.min(col, n - i) : m;
    let x = cabe ? x0 : x0 + (largura - ((c - 1) * passo + w)) / 2;
    for (let j = 0; j < c; j++, i++) {
      moldura(x, y, w, h);
      g.save();
      g.clip(contorno(x, y, w, h));
      if (fotos[i]) cobre(fotos[i].img, x, y, w, h, prop === 1 ? 0.12 : 0.3);
      else boneco(x, y, w, h);
      g.restore();
      if (s.mold === "nicho") dentroDoNicho(x, y, w, h);
      if (s.nomes && fotos[i]) nomeEmbaixo(fotos[i].nome, x + w / 2, y + h + w * (nomeH - 0.045), w);
      x += passo;
    }
    y += ph + w * vao;
  }
  if (ex) traco([A.x + A.w / 2 - 700, H / 2 - 90, 1400, 180], "Escolha as fotos da turma, uma por aluno");
  textos(W, H, u, A);
  // o aviso na lateral, de baixo para cima
  if (s.corpo) {
    g.save();
    g.translate(W - 50 * u - A.b, H / 2);
    g.rotate(-Math.PI / 2);
    escr(s.corpo.replace(/\n/g, " "), 0, 0, s.fTxt, 36 * u, claro(), { i: 1, m: H * 0.8 });
    g.restore();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  porCaixas(null, null);
}
// no lugar da foto que ainda não foi colocada
function boneco(x, y, w, h) {
  g.fillStyle = mix(s.cor, "#ffffff", 0.72);
  g.fillRect(x, y, w, h);
  g.fillStyle = mix(s.cor, "#ffffff", 0.35);
  g.beginPath();
  g.arc(x + w / 2, y + h * 0.4, w * 0.17, 0, 7);
  g.fill();
  g.beginPath();
  g.ellipse(x + w / 2, y + h * 1.02, w * 0.38, h * 0.42, 0, 0, 7);
  g.fill();
}
const claro = () => (s.escuro ? "#f7f1e4" : s.tit === "entalhe" ? "#1a0a02" : s.letra);
// nome e último sobrenome; se ainda não couber, a letra diminui
export function nomeCurto(n) {
  const p = String(n || "")
    .trim()
    .split(/\s+/);
  return p.length > 2 ? p[0] + " " + p[p.length - 1] : p.join(" ");
}
function nomeEmbaixo(n, x, y, w) {
  let z = w * 0.115;
  const t = nomeCurto(n);
  g.save();
  g.textAlign = "center";
  g.fillStyle = claro();
  if (s.escuro) sombra("#000", 8, 2);
  const fo = () => (g.font = `700 ${z}px "${s.fTxt}",sans-serif`);
  fo();
  while (z > w * 0.06 && g.measureText(t).width > w * 1.04) {
    z *= 0.96;
    fo();
  }
  g.fillText(t, x, y);
  g.restore();
}
// os dados do estúdio saem todos com um clique (s.empresa)
const contatos = () => (s.empresa ? [s.ass1, s.ass2, s.data].filter(Boolean) : []);
// o logo da Z7, a bandeira e o logo do colégio ou emblema do município, em fila; alinha = 0 esquerda, 0.5 meio, 1 direita
function emblemas(x, y, h, alinha, u) {
  const v = h * 0.36,
    z7 = s.empresa && imgs._z7,
    lg = s.logo ? oLogo() : null;
  const cx = lg ? Math.min((h * lg.width) / lg.height, h * 3.4) * (s.lt / 100) : 0;
  const larg = (z7 ? h + v : 0) + (h * 0.84) / 0.7 + (cx ? v + cx + h * 0.27 : 0);
  x -= larg * alinha;
  if (z7) {
    g.save();
    g.beginPath();
    g.arc(x + h / 2, y + h / 2, h / 2, 0, 7);
    g.clip();
    g.drawImage(z7, x, y, h, h);
    g.restore();
    x += h + v;
  }
  x += bandeira(x, y + h * 0.08, h * 0.84) + v;
  if (!lg) return;
  const lh = (cx * lg.height) / lg.width;
  x += h * 0.13;
  // no fundo escuro o emblema vai numa plaquinha branca, para as letras aparecerem
  const placa = s.escuro || s.tit === "claro" || ["madeira", "concreto", "pincel"].includes(s.cena);
  if (placa) {
    g.fillStyle = "#fffffff2";
    g.beginPath();
    g.roundRect(x - h * 0.13, y + h / 2 - lh / 2 - h * 0.09, cx + h * 0.27, lh + h * 0.18, 18 * u);
    g.fill();
  }
  if (!placa) g.globalCompositeOperation = "multiply"; // no fundo claro, o quadrado branco do arquivo some
  g.drawImage(lg, x, y + h / 2 - lh / 2, cx, lh);
  g.globalCompositeOperation = "source-over";
}
function textos(W, H, u, A) {
  const k = s.tTxt / 100,
    kt = s.tTit / 100,
    { mg, b } = A,
    ano = String(s.ano),
    c = contatos(),
    T = "Montserrat";
  // os contatos numa linha só, da direita para a esquerda
  const emFila = (x, y, max) => {
    const z = 44 * u * k;
    [...c].reverse().forEach(t => {
      letreiro(t, x, y, T, z, max, "right");
      fonte(T, z);
      x -= g.measureText(t).width + 62 * u;
    });
  };
  if (A.lay === "topo") {
    letreiro(s.titulo, W / 2, 235 * u + b, s.fTit, 190 * u * kt, W - 2 * mg - (s.recuo || 0) * u);
    if (s.abre) letreiro(s.abre, W / 2, 312 * u + b, s.fTxt, 58 * u * k, W - 2 * mg);
    const y = H - 205 * u - b;
    letreiro(s.sub, mg, y + 10 * u, s.fNome, 130 * u * k, W * 0.27, "left");
    letreiro(ano, mg, y + 130 * u, s.fTit, 118 * u * k, W * 0.27, "left");
    emblemas(W / 2, H - 270 * u - b, 150 * u, 0.5, u);
    c.forEach((t, i) =>
      letreiro(t, W - mg, H - (235 - (3 - c.length) * 34) * u - b + i * 68 * u, T, (t === s.data ? 58 : 46) * u * k, W * 0.27, "right")
    );
  } else if (A.lay === "esq") {
    umaOuDuas(s.titulo, mg, 262 * u, s.fTit, 178 * u * kt, W - 2 * mg - 520 * u);
    letreiro(ano, W - mg, 262 * u, s.fTit, 178 * u * kt, 460 * u, "right");
    letreiro(s.sub, mg, 352 * u, s.fTxt, 62 * u * k, W * 0.45, "left");
    if (s.abre) letreiro(s.abre, W - mg, 352 * u, s.fTxt, 62 * u * k, W * 0.4, "right");
    emblemas(mg, H - 208 * u, 128 * u, 0, u);
    emFila(W - mg, H - 128 * u, W * 0.3);
  } else if (A.lay === "lado") {
    const x = 105 * u,
      max = A.col - 2 * x;
    letreiro(ano, x - 8 * u, 400 * u, s.fTit, 330 * u * kt, max, "left");
    const fim = emLinhas(s.titulo, x, 520 * u, s.fTit, 168 * u * kt, max);
    letreiro(s.sub, x, fim + 120 * u, s.fTxt, 66 * u * k, max, "left");
    if (s.abre) letreiro(s.abre, x, fim + 200 * u, s.fTxt, 58 * u * k, max, "left");
    c.forEach((t, i) => letreiro(t, x, H - 130 * u - (c.length - 1 - i) * 66 * u, T, 46 * u * k, max, "left"));
    emblemas(x, H - (c.length ? 272 + c.length * 66 : 250) * u, 124 * u, 0, u);
  } else {
    const xr = s.recuo ? s.recuo * u : mg;
    letreiro(ano, W - mg, H - 262 * u, s.fTit, 520 * u * kt, W * 0.42, "right");
    umaOuDuas(s.titulo, xr, H - 440 * u, s.fTit, 176 * u * kt, W - mg - xr - 1300 * u);
    letreiro([s.sub, s.abre].filter(Boolean).join(", "), xr, H - 334 * u, s.fTxt, 68 * u * k, W * 0.42, "left");
    emblemas(xr, H - 232 * u, 128 * u, 0, u);
    emFila(W - mg, H - 142 * u, W * 0.3);
  }
}
