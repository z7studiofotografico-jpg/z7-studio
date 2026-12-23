// 📏 (23/12/2026) As linhas em pé do fundo (parede, portas, colunas), para o robô do Lightroom saber se a câmera
// estava torta ou apontada para baixo. Só contas: recebe a foto em cinza e devolve os traços quase verticais.

const LIMIAR = 14; // força mínima do contraste para valer como traço
const GRAU = 57.29578;

// pontos de borda quase vertical, com a posição fina (fração de pixel)
function bordas(g, W, y) {
  const pts = [];
  const a = (y - 1) * W;
  const b = y * W;
  const c = (y + 1) * W;
  let antes = 0;
  let agora = 0;
  const gx = x => g[a + x + 1] - g[a + x - 1] + 2 * (g[b + x + 1] - g[b + x - 1]) + g[c + x + 1] - g[c + x - 1];
  agora = gx(1);
  for (let x = 2; x < W - 2; x++) {
    const depois = gx(x);
    const m = Math.abs(agora);
    const p = x - 1;
    if (m > LIMIAR && m >= Math.abs(antes) && m > Math.abs(depois) && p > 1) {
      const gy = g[c + p - 1] + 2 * g[c + p] + g[c + p + 1] - g[a + p - 1] - 2 * g[a + p] - g[a + p + 1];
      if (Math.abs(gy) < m * 0.45) {
        const e = Math.abs(antes);
        const d = Math.abs(depois);
        const q = e - 2 * m + d;
        pts.push({ x: p + (q ? (0.5 * (e - d)) / q : 0), s: agora > 0 ? 1 : -1 });
      }
    }
    antes = agora;
    agora = depois;
  }
  return pts;
}

function reta(p, i, j) {
  const n = j - i;
  let sy = 0;
  let sx = 0;
  for (let k = i; k < j; k++) {
    sy += p[k].y;
    sx += p[k].x;
  }
  const my = sy / n;
  const mx = sx / n;
  let syy = 0;
  let sxy = 0;
  for (let k = i; k < j; k++) {
    syy += (p[k].y - my) ** 2;
    sxy += (p[k].y - my) * (p[k].x - mx);
  }
  const incl = syy ? sxy / syy : 0;
  let pior = 0;
  let onde = i;
  for (let k = i; k < j; k++) {
    const r = Math.abs(p[k].x - mx - incl * (p[k].y - my));
    if (r > pior) {
      pior = r;
      onde = k;
    }
  }
  return { incl, mx, my, pior, onde };
}

function quebrar(p, i, j, minimo, saida) {
  if (p[j - 1].y - p[i].y < minimo) return;
  const r = reta(p, i, j);
  if (r.pior > 1) {
    const m = Math.min(Math.max(r.onde, i + 2), j - 2);
    if (m <= i + 1 || m >= j - 1) return;
    quebrar(p, i, m, minimo, saida);
    quebrar(p, m, j, minimo, saida);
    return;
  }
  saida.push({ x: r.mx, y: r.my, n: (p[j - 1].y - p[i].y) * Math.hypot(1, r.incl), a: -Math.atan(r.incl) * GRAU });
}

// g: cinza (W×H). Devolve [{x, y, n (tamanho), a (graus; + = topo tombado para a direita)}]
export function tracos(g, W, H, minimo) {
  let vivos = [];
  const prontos = [];
  const fechar = v => v.p.length > 3 && v.p[v.p.length - 1].y - v.p[0].y >= minimo && prontos.push(v.p);
  for (let y = 1; y < H - 1; y++) {
    const pts = bordas(g, W, y);
    const proximos = [];
    let k = 0;
    vivos.sort((q, r) => q.x - r.x);
    for (const v of vivos) {
      while (k < pts.length && pts[k].x < v.x - 1.3) k++;
      let melhor = null;
      for (let i = k; i < pts.length && pts[i].x <= v.x + 1.3; i++) {
        const t = pts[i];
        if (t.usado || t.s !== v.s) continue;
        if (!melhor || Math.abs(t.x - v.x) < Math.abs(melhor.x - v.x)) melhor = t;
      }
      if (melhor) {
        melhor.usado = true;
        v.p.push({ x: melhor.x, y });
        v.x = melhor.x;
        v.falta = 0;
        proximos.push(v);
      } else if (++v.falta > 2) fechar(v);
      else proximos.push(v);
    }
    for (const t of pts) if (!t.usado) proximos.push({ x: t.x, s: t.s, falta: 0, p: [{ x: t.x, y }] });
    vivos = proximos;
  }
  vivos.forEach(fechar);
  const saida = [];
  prontos.forEach(p => quebrar(p, 0, p.length, minimo, saida));
  return saida;
}

// ajusta ângulo = giro + abertura × posição, sem se deixar levar pelos traços que não são da parede
function ajustar(t, W, comAbertura) {
  let w = t.map(q => q.n);
  let giro = 0;
  let abre = 0;
  for (let v = 0; v < 30; v++) {
    let s = 0;
    let sx = 0;
    let sxx = 0;
    let sa = 0;
    let sxa = 0;
    t.forEach((q, i) => {
      const x = q.x / W - 0.5;
      s += w[i];
      sx += w[i] * x;
      sxx += w[i] * x * x;
      sa += w[i] * q.a;
      sxa += w[i] * x * q.a;
    });
    const det = s * sxx - sx * sx;
    if (comAbertura && det > 1e-9) {
      abre = (s * sxa - sx * sa) / det;
      giro = (sa - abre * sx) / s;
    } else {
      abre = 0;
      giro = sa / s;
    }
    w = t.map(q => q.n / Math.max(Math.abs(q.a - giro - abre * (q.x / W - 0.5)), 0.25));
  }
  const tot = t.reduce((q, r) => q + r.n, 0);
  const bons = t.reduce((q, r) => q + (Math.abs(r.a - giro - abre * (r.x / W - 0.5)) < 0.9 ? r.n : 0), 0);
  return { giro, abre, certeza: bons / tot, apoio: tot };
}

// parede de estúdio: null quando não dá para confiar
export function lerParede(todos, W, H) {
  const t = todos.filter(q => Math.abs(q.a) < 9 && q.n > H * 0.06);
  const soma = f => t.reduce((q, r) => q + (f(r.x / W - 0.5) ? r.n : 0), 0);
  if (soma(() => true) < H * 3.5) return null;
  const xs = t.map(q => q.x / W);
  const largo =
    Math.max(...xs) - Math.min(...xs) > 0.45 && soma(x => x < -0.12) > H * 0.4 && soma(x => x > 0.12) > H * 0.4 && soma(() => true) > H * 8;
  const r = ajustar(t, W, largo);
  // muito traço = parede de estúdio: basta metade concordar; pouco traço precisa de mais certeza
  const basta = soma(() => true) > H * 12 ? 0.5 : 0.65;
  if (largo && r.certeza > basta) return r;
  const reto = largo ? ajustar(t, W, false) : r; // sem certeza da abertura, só o giro
  return reto.certeza > 0.58 ? reto : null;
}

// fundo de auditório ou palco: traços curtos, só na metade de cima
export function lerFundo(todos, W, H) {
  const t = todos.filter(q => Math.abs(q.a) < 8 && q.n > H * 0.025 && q.y < H * 0.5);
  if (t.reduce((q, r) => q + r.n, 0) < H * 0.5) return null;
  const r = ajustar(t, W, true);
  return { ...r, apoio: r.apoio / H };
}
