// 🔎 Espinhas (29/12/2026, pedido do Adriano): o robô procura sozinho, a pessoa tira ou põe marca, e ele aprende o gosto dela.
// Procura na foto do tamanho real, só na pele do rosto: um pontinho mais vermelho ou mais escuro que a pele em toda a volta.
import { ligarOlhar, acharRostos, recorte, tela, lab, OVAL, FORA } from "./lr-olhar.js";

const ALTO = 700; // altura do rosto olhado, em pontos: maior que isso só demora mais
const TAMANHOS = [0.007, 0.0105, 0.015]; // raio do pontinho, em partes da altura do rosto
// sobrancelhas, nariz por baixo e canto dos olhos também enganam
const ENGANA = [
  [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  [98, 97, 2, 326, 327, 278, 344, 1, 115, 48]
];
// quanto cada coisa pesa antes de ele aprender: [começo, vermelho, escuro, tamanho, vizinhos]
// vizinhos: barba, ruga e óculos dão muitos pontinhos juntos; espinha costuma estar só
export const GOSTO = [-4.2, 0.95, 0.5, -0.8, -0.7];
const MEMORIA = 300;
export const RAIO_NO_ROSTO = 0.02; // a marca posta à mão

const certeza = (w, x) => 1 / (1 + Math.exp(-(w[0] + w[1] * x[0] + w[2] * x[1] + w[3] * x[2] + w[4] * x[3])));

// o gosto da pessoa: parte do GOSTO e anda na direção do que ela tirou (1) e deixou (0). exemplos: [[vermelho, escuro, tamanho, vizinhos, 1 ou 0]] (puro)
export function aprenderGosto(exemplos = []) {
  const w = [...GOSTO];
  if (!exemplos.length) return w;
  for (let v = 0; v < 400; v++) {
    const g = w.map((x, i) => (x - GOSTO[i]) * (i ? 6 : 1.5)); // sem exemplo que mande, fica como era
    for (const l of exemplos) {
      const erro = certeza(w, l) - l[4];
      [1, ...l.slice(0, 4)].forEach((x, i) => (g[i] += erro * x));
    }
    g.forEach((x, i) => (w[i] -= (0.5 * x) / (exemplos.length * 12 + 12)));
  }
  return w;
}
export const guardarExemplos = (velhos, novos) => [...(velhos || []), ...novos].slice(-MEMORIA);

// soma de quadrados: a média de um pedaço sai na hora
function somas(v, w, h) {
  const s = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, l = 0; x < w; x++) {
      l += v[y * w + x];
      s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + l;
    }
  return (x, y, r) => {
    const [a, b, c, d] = [Math.max(0, x - r), Math.max(0, y - r), Math.min(w, x + r + 1), Math.min(h, y + r + 1)];
    return (s[d * (w + 1) + c] - s[b * (w + 1) + c] - s[d * (w + 1) + a] + s[b * (w + 1) + a]) / ((c - a) * (d - b));
  };
}
const VOLTA = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]);

// o ponto (x, y) comparado com a pele em volta: [vermelho, escuro]. Vale o lado que menos difere: fio, ruga e beirada não passam
function medir(L, A, x, y, r) {
  const m = Math.max(1, Math.round(r * 0.6));
  const [l, a] = [L(x, y, m), A(x, y, m)];
  const v = VOLTA.map(([c, s]) => {
    const [i, j] = [Math.round(x + 2.3 * r * c), Math.round(y + 2.3 * r * s)];
    return [a - A(i, j, m), L(i, j, m) - l];
  });
  const lado = k => v.map(q => q[k]).sort((p, q) => p - q);
  const [ve, es] = [lado(0), lado(1)];
  // a pele em volta tem que ser parecida entre si
  const igual = es[10] - es[1] + ve[10] - ve[1];
  return { x: [ve[1], es[1]], igual };
}

// olha um pedaço de foto com a pele marcada (masc: 1 = pele). Devolve [{ x, y, r, medida }] (puro)
export function pontinhos({ data, width: w, height: h }, masc, alto) {
  const [l, a] = [new Float32Array(w * h), new Float32Array(w * h)];
  for (let i = 0, j = 0; i < l.length; i++, j += 4) [l[i], a[i]] = lab(data[j], data[j + 1], data[j + 2]);
  const [L, A] = [somas(l, w, h), somas(a, w, h)];
  const todos = [];
  TAMANHOS.forEach((t, k) => {
    const r = Math.max(1.6, t * alto);
    const passo = Math.max(1, Math.round(r / 3));
    const longe = Math.ceil(2.9 * r);
    for (let y = longe; y < h - longe; y += passo)
      for (let x = longe; x < w - longe; x += passo) {
        if (!masc[y * w + x]) continue;
        const { x: v, igual } = medir(L, A, x, y, r);
        const forca = v[0] + 0.5 * v[1];
        if (v[0] < 0.6 || v[1] < -1 || forca < 1.6 || igual > 9 + forca) continue;
        if (VOLTA.some(([c, s]) => !masc[Math.round(y + 2.3 * r * s) * w + Math.round(x + 2.3 * r * c)])) continue;
        // muito escuro não é mais espinha: é pinta, barba ou fio
        todos.push({ x, y, r, forca, medida: [v[0], Math.min(6, v[1]), k] });
      }
  });
  todos.sort((p, q) => q.forca - p.forca);
  const fica = [];
  for (const p of todos) if (!fica.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 2.2 * Math.max(p.r, q.r))) fica.push(p);
  for (const p of fica) {
    const perto = fica.filter(q => q !== p && Math.hypot(p.x - q.x, p.y - q.y) < 0.1 * alto && q.forca > 0.4 * p.forca);
    p.medida[3] = Math.min(5, perto.length);
  }
  return fica;
}

function pele(p, c) {
  const [m, g] = tela(c.width, c.height);
  const alto = (p[152].y - p[10].y) * c.height;
  const forma = l => {
    g.beginPath();
    l.forEach((i, n) => g[n ? "lineTo" : "moveTo"](p[i].x * m.width, p[i].y * m.height));
    g.closePath();
  };
  g.fillStyle = "#fff";
  g.strokeStyle = "#000";
  g.lineJoin = "round";
  forma(OVAL);
  g.fill();
  g.lineWidth = Math.abs(alto) * 0.05;
  g.stroke();
  g.fillStyle = "#000";
  g.lineWidth = Math.abs(alto) * 0.045;
  [...FORA, ...ENGANA].forEach(l => {
    forma(l);
    g.fill();
    g.stroke();
  });
  const d = g.getImageData(0, 0, m.width, m.height).data;
  return Uint8Array.from({ length: m.width * m.height }, (_, i) => (d[i * 4] > 250 ? 1 : 0));
}

// foto: Blob no tamanho real. Devolve { rostos: [{ u, v }], pontos: [{ u, v, raio, medida, certeza }] } em partes da foto (0 a 1)
export async function acharEspinhas(blob, gosto = GOSTO, aoOlhar = () => {}, base) {
  const m = await ligarOlhar(base);
  const f = await createImageBitmap(blob);
  try {
    const [W, H] = [f.width, f.height];
    const z = Math.min(1, 1200 / Math.max(W, H));
    const p = recorte(f, 0, 0, W, H, W * z, H * z);
    const rostos = acharRostos(m, p, p.width, p.height).sort((a, b) => b.h - a.h);
    const pontos = [];
    for (const [n, q] of rostos.entries()) {
      aoOlhar(n + 1, rostos.length);
      await new Promise(r => setTimeout(r)); // deixa a barra andar
      const [cx, cy, alto] = [q.cx / z, q.cy / z, q.h / z];
      if (alto < 160) continue; // longe demais: a espinha não aparece na foto
      const k = alto * 0.75;
      const [x, y] = [Math.max(0, cx - k), Math.max(0, cy - k)];
      const [w, h] = [Math.min(W, cx + k) - x, Math.min(H, cy + k) - y];
      const e = Math.min(1, ALTO / alto);
      const c = recorte(f, x, y, w, h, w * e, h * e);
      const l = m.rosto.detect(c).faceLandmarks;
      const meio = r => Math.hypot(r[1].x - 0.5, r[1].y - 0.5);
      const r = l.sort((a, b) => meio(a) - meio(b))[0];
      if (!r) continue;
      const img = c.getContext("2d").getImageData(0, 0, c.width, c.height);
      for (const t of pontinhos(img, pele(r, c), alto * e))
        pontos.push({
          u: (x + t.x / e) / W,
          v: (y + t.y / e) / H,
          raio: (t.r * 1.9) / e / Math.max(W, H),
          medida: t.medida.map(v => Math.round(v * 100) / 100),
          certeza: certeza(gosto, t.medida)
        });
    }
    return { rostos: rostos.map(q => ({ u: q.cx / p.width, v: q.cy / p.height, alto: q.h / p.height })), pontos };
  } finally {
    f.close();
  }
}
