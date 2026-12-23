// 🖼️ (23/12/2026) O quadro da turma da tela "Artes para imprimir": todas as fotos numa arte só, para imprimir.
// Sai em A4, no espaço do kit (21 x 14,8), em A3 e nos quadros grandes (30x40 até 60x90) que vão para o colégio.
// As fotos se ajeitam sozinhas: quantas fileiras couberem com a foto no maior tamanho possível.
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

// n fotos na área w × h (foto de pé, 2 × 3, com a faixa do nome embaixo): as fileiras com a foto maior.
// As primeiras fileiras ficam com as fotos que sobram, e todas ficam centralizadas.
export function fileiras(n, w, h, vao = 0.09, nome = 0) {
  let melhor = null;
  for (let r = 1; r <= n; r++) {
    const col = Math.ceil(n / r);
    const l = Math.min(w / (col + (col - 1) * vao), h / (r * (1.5 + nome) + (r - 1) * vao));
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
// letra dourada (fundo escuro) ou na cor do colégio (fundo claro), diminuindo até caber
function letreiro(t, x, y, f, tam, max, alinha = "center") {
  t = troca(t || "");
  if (!t) return;
  let z = tam;
  const fo = () => (g.font = `700 ${z}px "${f}",serif`);
  fo();
  while (z > 20 && g.measureText(t).width > max) {
    z -= 2;
    fo();
  }
  g.save();
  g.textAlign = alinha;
  g.textBaseline = "alphabetic";
  g.lineJoin = "round";
  if (s.modelo === "turmaNoite") {
    sombra("#000c", z * 0.16, z * 0.05);
    g.lineWidth = z * 0.05;
    g.strokeStyle = "#3a2606";
    g.strokeText(t, x, y);
    g.shadowColor = "transparent";
    g.fillStyle = ouro(0, y - z * 0.8, 0, y + z * 0.1);
  } else if (s.modelo === "turmaInfantil") {
    g.lineWidth = z * 0.16;
    g.strokeStyle = "#ffffff";
    g.strokeText(t, x, y);
    g.fillStyle = s.letra;
  } else g.fillStyle = s.letra;
  g.fillText(t, x, y);
  g.restore();
}
function cobre(i, x, y, w, h, alto = 0.3) {
  const e = Math.max(w / i.width, h / i.height),
    a = w / e,
    b = h / e;
  g.drawImage(i, (i.width - a) / 2, (i.height - b) * alto, a, b, x, y, w, h);
}
function fundo(W, H, foto) {
  g.fillStyle = s.fundo;
  g.fillRect(0, 0, W, H);
  if (foto) {
    cobre(foto, 0, 0, W, H, 0.5);
    if (s.modelo === "turmaNoite") {
      g.fillStyle = "#00000059";
      g.fillRect(0, 0, W, H);
    }
    return;
  }
  let z = 11;
  const sorte = () => (z = (z * 16807) % 2147483647) / 2147483647;
  if (s.modelo === "turmaNoite") {
    const q = g.createRadialGradient(W / 2, H * 0.3, 50, W / 2, H * 0.45, W * 0.75);
    q.addColorStop(0, mix(s.cor, "#ffffff", 0.12));
    q.addColorStop(0.55, mix(s.cor, "#000000", 0.5));
    q.addColorStop(1, mix(s.cor, "#000000", 0.86));
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
    // cortinas dos lados
    for (const lado of [0, 1]) {
      g.save();
      if (lado) {
        g.translate(W, 0);
        g.scale(-1, 1);
      }
      for (let i = 0; i < 7; i++) {
        const x = i * W * 0.021,
          c = g.createLinearGradient(x, 0, x + W * 0.024, 0);
        c.addColorStop(0, mix(s.cor, "#000000", 0.75));
        c.addColorStop(0.5, mix(s.cor, "#ffffff", 0.1));
        c.addColorStop(1, mix(s.cor, "#000000", 0.75));
        g.globalAlpha = 0.75 - i * 0.09;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + W * 0.024, 0);
        g.quadraticCurveTo(x + W * 0.02, H * 0.6, x + W * 0.012 - i * 9, H);
        g.lineTo(x - W * 0.012 - i * 9, H);
        g.quadraticCurveTo(x - 6, H * 0.6, x, 0);
        g.fill();
      }
      g.restore();
    }
    // brilhos dourados
    for (let i = 0; i < 190; i++) {
      const x = sorte() * W,
        y = Math.pow(sorte(), 1.6) * H,
        r = 3 + Math.pow(sorte(), 3) * 46;
      g.globalAlpha = r > 20 ? 0.12 : 0.5 * sorte() + 0.12;
      g.fillStyle = mix(s.ouro, "#fff3c0", sorte());
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    return;
  }
  if (s.modelo === "turmaInfantil") {
    const q = g.createLinearGradient(0, 0, 0, H);
    q.addColorStop(0, mix(s.cor, "#ffffff", 0.45));
    q.addColorStop(1, s.fundo);
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = ["#e2574c", "#f7b52c", "#5aa83a", "#2b8fd0", "#ffffff"][i % 5];
      g.globalAlpha = 0.55;
      g.beginPath();
      g.arc(sorte() * W, sorte() * H, 8 + sorte() * 22, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    return;
  }
  // claro: faixas na cor do colégio em cima e embaixo
  const f = H * 0.022;
  g.fillStyle = s.cor;
  g.fillRect(0, 0, W, f);
  g.fillRect(0, H - f, W, f);
  g.fillStyle = s.ouro;
  g.fillRect(0, f + 8, W, 7);
  g.fillRect(0, H - f - 15, W, 7);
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
function moldura(x, y, w, h, i) {
  const b = w * 0.035;
  g.save();
  sombra("#0009", 22, 8);
  g.fillStyle =
    s.modelo === "turmaInfantil"
      ? ["#e2574c", "#f08a24", "#5aa83a", "#2b8fd0", "#7a4fc0"][i % 5]
      : s.modelo === "turmaClaro"
        ? "#ffffff"
        : ouro(x, y, x + w, y + h);
  if (s.modelo === "turmaInfantil") {
    g.beginPath();
    g.roundRect(x - b * 1.4, y - b * 1.4, w + b * 2.8, h + b * 2.8, w * 0.1);
    g.fill();
  } else g.fillRect(x - b, y - b, w + 2 * b, h + 2 * b);
  g.restore();
  if (s.modelo === "turmaClaro") {
    g.strokeStyle = s.ouro;
    g.lineWidth = Math.max(3, w * 0.012);
    g.strokeRect(x - b, y - b, w + 2 * b, h + 2 * b);
  }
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
  fundo(W, H, fundoFoto);
  const u = Math.min(W, H) / 2480, // as letras acompanham o tamanho da folha
    mg = 150 * u,
    topo = 350 * u,
    pePag = 330 * u,
    k = s.tTxt / 100;
  letreiro(s.titulo, W / 2, 235 * u, s.fTit, (190 * u * s.tTit) / 100, W - 2 * mg);
  if (s.abre) letreiro(s.abre, W / 2, 312 * u, s.fTxt, 58 * u * k, W - 2 * mg);
  // as fotos
  const ex = !fotos.length && !fim ? 24 : 0,
    n = fotos.length || ex,
    nomeH = s.nomes ? (s.modelo === "turmaInfantil" ? 0.26 : 0.2) : 0,
    vao = 0.11;
  const aw = W - 2 * mg,
    ah = H - topo - pePag - 40 * u;
  const { l, linhas } = fileiras(n, aw, ah, vao, nomeH);
  const w = Math.min(l, W * 0.24),
    h = w * 1.5,
    ph = h + w * nomeH,
    alto = linhas.length * ph + (linhas.length - 1) * w * vao;
  let y = topo + (ah - alto) / 2,
    i = 0;
  for (const c of linhas) {
    let x = (W - (c * w + (c - 1) * w * vao)) / 2;
    for (let j = 0; j < c; j++, i++) {
      moldura(x, y, w, h, i);
      if (fotos[i]) cobre(fotos[i].img, x, y, w, h);
      else {
        g.fillStyle = mix(s.cor, "#ffffff", 0.7);
        g.fillRect(x, y, w, h);
      }
      if (s.nomes && fotos[i]) nomeEmbaixo(fotos[i].nome, x + w / 2, y + h + w * (nomeH - 0.045), w);
      x += w * (1 + vao);
    }
    y += ph + w * vao;
  }
  if (ex) {
    porCaixas(null, null);
    traco([W / 2 - 700, H / 2 - 90, 1400, 180], "Escolha as fotos da turma, uma por aluno");
  }
  rodape(W, H, u, mg, k);
  // o aviso na lateral, de baixo para cima
  if (s.corpo) {
    g.save();
    g.translate(W - 50 * u, H / 2);
    g.rotate(-Math.PI / 2);
    escr(s.corpo.replace(/\n/g, " "), 0, 0, s.fTxt, 36 * u, claro(), { i: 1, m: H * 0.8 });
    g.restore();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  porCaixas(null, null);
}
const claro = () => (s.modelo === "turmaNoite" ? "#f6ead0" : s.letra);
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
  if (s.modelo === "turmaNoite") sombra("#000", 8, 2);
  const fo = () => (g.font = `700 ${z}px "${s.fTxt}",sans-serif`);
  fo();
  while (z > w * 0.06 && g.measureText(t).width > w * 1.04) {
    z *= 0.96;
    fo();
  }
  g.fillText(t, x, y);
  g.restore();
}
function rodape(W, H, u, mg, k) {
  const y = H - (s.modelo === "turmaClaro" ? 235 : 205) * u;
  letreiro(s.sub, mg, y + 10 * u, s.fNome, 130 * u * k, W * 0.27, "left");
  letreiro(String(s.ano), mg, y + 130 * u, s.fTit, 118 * u * k, W * 0.27, "left");
  // no meio: o logo da Z7, a bandeira e o logo do colégio ou emblema do município
  const h = 150 * u,
    v = 60 * u,
    z7 = imgs._z7,
    lg = s.logo ? oLogo() : null;
  const cx = lg ? Math.min((h * 1.0 * lg.width) / lg.height, 520 * u) * (s.lt / 100) : 0;
  const larg = (z7 ? h + v : 0) + h / 0.7 + (cx ? v + cx + 40 * u : 0);
  let x = W / 2 - larg / 2;
  const y0 = H - 270 * u;
  if (z7) {
    g.save();
    g.beginPath();
    g.arc(x + h / 2, y0 + h / 2, h / 2, 0, 7);
    g.clip();
    g.drawImage(z7, x, y0, h, h);
    g.restore();
    x += h + v;
  }
  x += bandeira(x, y0 + h * 0.08, h * 0.84) + v;
  if (lg) {
    const lh = (cx * lg.height) / lg.width;
    // no fundo escuro o emblema vai numa plaquinha branca, para as letras aparecerem
    if (s.modelo === "turmaNoite") {
      g.fillStyle = "#fffffff2";
      g.beginPath();
      g.roundRect(x - 20 * u, y0 + h / 2 - lh / 2 - 14 * u, cx + 40 * u, lh + 28 * u, 18 * u);
      g.fill();
    }
    g.drawImage(lg, x, y0 + h / 2 - lh / 2, cx, lh);
  }
  [s.ass1, s.ass2, s.data].forEach((t, i) =>
    letreiro(t, W - mg, H - 235 * u + i * 68 * u, "Montserrat", (i === 2 ? 58 : 46) * u * k, W * 0.27, "right")
  );
}
