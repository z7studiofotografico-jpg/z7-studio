// 🧮 (23/12/2026) A conta do robô do Lightroom: cor, corte e pessoas retas. Só números, sem tela (dá para testar).
// O jeito foi aprovado pelo Adriano em 23/12/2026 com a formatura de 949 fotos:
//   - rosto sem estourar, pele sem borracha, menos laranja, menos nitidez e contraste;
//   - pessoa reta e no centro, sem cortar capelo, mãos, pés nem quem está na ponta;
//   - turma inteira, capelo no ar e palco: só nivela pelo fundo e guarda todo mundo.
const GRAU = 57.29578;
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const meio = l => {
  const s = [...l].sort((a, b) => a - b);
  const n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0;
};

// ---------- cor ----------
// rostos: [{h, L, p95, croma}] do maior para o menor; exp e hl: como a foto está no Lightroom.
// aprendido: a média do que a pessoa muda depois do robô (ver aprender()).
// o que a pele das pessoas principais diz: a luz que o rosto pede (crua, sem limite), quanto falta de luz e a força do laranja
export function medidas(rostos) {
  const g = rostos.length ? rostos.filter(f => f.h > 0.68 * rostos[0].h) : [];
  if (!g.length) return null;
  // grupo de 3 ou mais: o segundo rosto mais claro manda, para um rosto só não escurecer todos
  const o = q => g.map(f => f[q]).sort((a, b) => b - a)[g.length > 2 ? 1 : 0];
  const luz = lim(Math.min(0.25 - (o("L") - 68) / 70, 0.25 - (o("p95") - 85) / 55), 0.02, 0.14);
  const claridade = L => L - 70 * (0.25 - luz); // como o rosto fica depois de mudar a luz dele
  const croma = meio(g.map(f => f.croma));
  const falta = (58 - claridade(meio(g.map(f => f.L)))) / 38;
  // como o rosto fica no fim: a foto só ganha a luz que ajusteCor soma
  const ganha = 38 * lim(falta, 0, 0.3);
  return { falta, claro: o("L") + ganha, escuro: meio(g.map(f => f.L)) + ganha, croma };
}

export function ajusteCor(rostos, exp, hl, aprendido = {}) {
  const m = medidas(rostos);
  const e = m ? exp + lim(m.falta, 0, 0.3) : exp;
  const k = m ? lim((m.croma - 25) / 12, 0, 1) : 1 / 6;
  const am = m ? -8 * k : -3;
  const r = {
    Exposure2012: e,
    Highlights2012: hl,
    // a luz do rosto só entra no conserto de quem saiu claro (lr-erros.js), com o lugar do rosto que o app achou
    RostoLuz: 0,
    RostoTextura: 0,
    Contrast2012: 0,
    Clarity2012: 0,
    Texture: 0,
    Dehaze: 0,
    Sharpness: 20,
    LuminanceSmoothing: 5,
    Vibrance: 4,
    IncrementalTemperature: -6 - 6 * k,
    SaturationAdjustmentOrange: -5 - 7 * k,
    SaturationAdjustmentYellow: am
  };
  for (const [c, v] of Object.entries(aprendido)) if (c in r) r[c] += v;
  for (const c of Object.keys(r)) r[c] = /Exposure|RostoLuz/.test(c) ? Math.round(r[c] * 1000) / 1000 : Math.round(r[c]) + 0;
  return r;
}

// Campos que ele pode aprender, com o menor passo que conta como mudança e o máximo que ele muda sozinho.
export const APRENDE = {
  Exposure2012: [0.03, 0.6],
  Highlights2012: [2, 40],
  Contrast2012: [2, 25],
  Clarity2012: [2, 20],
  Texture: [2, 20],
  Vibrance: [2, 20],
  IncrementalTemperature: [1, 20],
  SaturationAdjustmentOrange: [1, 20],
  Sharpness: [2, 40]
};
// O que ele aprende com a janela "Consertar a foto", que também mexe nestes
export const APRENDE_JANELA = {
  ...APRENDE,
  Shadows2012: [4, 40],
  Whites2012: [3, 30],
  Blacks2012: [4, 30],
  RostoLuz: [0.02, 0.12]
};
// Do corte ele aprende a altura e quanto fechar: centralizar e endireitar mudam de foto para foto.
export const APRENDE_CORTE = { CorteY: [0.01, 0.12], CorteFecha: [0.02, 0.12] };
const CORTE = { CropLeft: 0.004, CropTop: 0.004, CropRight: 0.004, CropBottom: 0.004, CropAngle: 0.1 };
export const CAMPOS_CORTE = Object.keys(CORTE);

// a altura do meio do corte na foto como a pessoa vê (0 = em cima, 1 = embaixo); o Lightroom guarda antes do giro
export function alturaDoCorte(f, orientacao) {
  if (!("CropLeft" in f)) return undefined;
  if (orientacao === "AB") return (f.CropTop + f.CropBottom) / 2;
  const x = (f.CropLeft + f.CropRight) / 2;
  return orientacao === "DA" ? 1 - x : orientacao === "BC" ? x : undefined;
}

// quanto a pessoa fechou o corte (0.06 = 6% menor; negativo = abriu). Em pé virou deitada: não é isso, então undefined
export function quantoFechou(antes, agora) {
  if (!("CropLeft" in antes) || !("CropLeft" in agora)) return undefined;
  const [a, b] = [antes, agora].map(f => [f.CropRight - f.CropLeft, f.CropBottom - f.CropTop]);
  if (![...a, ...b].every(v => v > 0) || Math.abs((b[0] / b[1] / a[0]) * a[1] - 1) > 0.12) return undefined;
  return Math.round((1 - Math.sqrt((b[0] * b[1]) / (a[0] * a[1]))) * 1000) / 1000;
}

// o que a pessoa corrigiu à mão entre um estado da foto e outro (campo → valor)
export function oQueMudou(antes, agora) {
  const mudou = (c, passo) => c in antes && c in agora && Math.abs(agora[c] - antes[c]) >= passo;
  return {
    cor: Object.entries(APRENDE).some(([c, [passo]]) => mudou(c, passo)),
    corte: Object.entries(CORTE).some(([c, passo]) => mudou(c, passo)),
    manchas: (agora.manchas || 0) !== (antes.manchas || 0)
  };
}

// pares: [{feito, agora}] (campo → valor). Só entra o que mudou em pelo menos 3 fotos, sempre para o mesmo lado.
// Cor e corte são contas separadas: quem só acertou o corte não opina na cor.
export function aprender(pares, antes = {}, campos = APRENDE) {
  const novo = { ...antes };
  const mudou = [];
  const corrigidas = pares.filter(p =>
    Object.entries(campos).some(([c, [passo]]) => c in p.feito && c in p.agora && Math.abs(p.agora[c] - p.feito[c]) >= passo)
  );
  if (corrigidas.length < 3) return { fotos: corrigidas.length, novo, mudou };
  for (const [c, [passo, max]] of Object.entries(campos)) {
    const d = corrigidas.filter(p => c in p.feito && c in p.agora).map(p => p.agora[c] - p.feito[c]);
    const m = meio(d);
    const mesmoLado = d.filter(x => Math.sign(x) === Math.sign(m) && Math.abs(x) >= passo).length;
    if (Math.abs(m) < passo || mesmoLado < 3) continue;
    novo[c] = Math.round(lim((antes[c] || 0) + m, -max, max) * 1000) / 1000;
    mudou.push(c);
  }
  return { fotos: corrigidas.length, novo, mudou };
}

// ---------- corte e alinhamento ----------
// endireitar a câmera inclinada: a mesma conta do painel Transformar do Lightroom
function perspectiva(p, W, H) {
  const m = Math.max(W, H);
  const ir = (x, y, q) => {
    const X = (x - W / 2) / m;
    const Y = (y - H / 2) / m;
    const z = 1 + q * Y;
    return [(X / z) * m + W / 2, (Y / z) * m + H / 2];
  };
  return { ir: (x, y) => ir(x, y, p), volta: (x, y) => ir(x, y, -p) };
}

function moldura(W, H, ang, p) {
  const r = -ang / GRAU;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const { volta } = perspectiva(p, W, H);
  const rot = (x, y) => [(x - W / 2) * c - (y - H / 2) * s + W / 2, (x - W / 2) * s + (y - H / 2) * c + H / 2];
  const des = (x, y) => [(x - W / 2) * c + (y - H / 2) * s + W / 2, -(x - W / 2) * s + (y - H / 2) * c + H / 2];
  const dentro = (x, y, f) => x >= -f && x <= W + f && y >= -f && y <= H + f;
  const ponto = (x, y) => {
    const q = des(x, y);
    if (!dentro(q[0], q[1], 0.01)) return false;
    if (!p) return true;
    const u = volta(q[0], q[1]);
    return dentro(u[0], u[1], 0.5);
  };
  const cabe = (l, t, w, h) => ponto(l, t) && ponto(l + w, t) && ponto(l, t + h) && ponto(l + w, t + h);
  const un = (x, y) => {
    const q = des(x, y);
    return [q[0] / W, q[1] / H];
  };
  const cantos = (l, t, w, h) => [un(l, t), un(l + w, t), un(l + w, t + h), un(l, t + h)];
  return { rot, cabe, cantos };
}
const passos = (max, n) => Array.from({ length: n }, (_, i) => (max * i) / (n - 1));

export function soNivel(fundo, W, H) {
  if (!fundo || fundo.certeza < 0.5) return { motivo: "sem rosto" };
  let k = fundo.certeza >= 0.7 && fundo.apoio > 2 ? fundo.abre : 0;
  k = lim(k * (Math.abs(k) > 5.5 ? 0.6 : 0.9), -5, 5);
  const p = Math.abs(k) > 0.6 ? ((-k / GRAU) * Math.max(W, H)) / W : 0;
  const g = lim(fundo.giro, -5, 5);
  const ang = Math.abs(g) < 0.25 ? 0 : g;
  const m = moldura(W, H, ang, p);
  for (let e = 1; e > 0.75; e -= 0.005) {
    const w = W * e;
    const h = H * e;
    let melhor = null;
    for (const l of passos(W - w, 21))
      for (const t of passos(H - h, 21)) {
        if (!m.cabe(l, t, w, h)) continue;
        const n = Math.abs(l + w / 2 - W / 2) / W + (W > H ? -t / H : Math.abs(t + h / 2 - H / 2) / H);
        if (!melhor || n < melhor[0]) melhor = [n, l, t];
      }
    if (melhor) return { ang, p, fonte: "fundo", escala: e, cantos: m.cantos(melhor[1], melhor[2], w, h) };
  }
  return { motivo: "nao coube" };
}

// rostos: [{h,cx,cy,olho}], corpos: [[{x,y,v}×33]] em pixels da foto como está; parede e fundo: de lr-linhas.js
// desce e fecha: quanto a pessoa costuma baixar e fechar o corte (aprendido.CorteY e CorteFecha)
export function corte({ W, H, rostos, corpos = [], parede, fundo }, desce = 0, parte = 1, giroMax = 6, fecha = 0) {
  let p = 0;
  if (parede && parte && Math.abs(parede.abre) > 0.6) p = ((-lim(parede.abre, -7, 7) / GRAU) * parte * Math.max(W, H)) / W;
  const { ir } = perspectiva(p, W, H);
  const F = rostos.map(f => {
    const [cx, cy] = ir(f.cx, f.cy);
    return { ...f, cx, cy, h: ir(f.cx, f.cy + f.h / 2)[1] - ir(f.cx, f.cy - f.h / 2)[1] };
  });
  if (!F.length) return soNivel(fundo, W, H);
  const C = corpos.map(b => b.map(q => ({ v: q.v, x: ir(q.x, q.y)[0], y: ir(q.x, q.y)[1] })));
  // quem importa: rosto grande e perto do centro; os outros só se forem do mesmo tamanho
  const peso = f => f.h * (1 - 0.5 * Math.abs(f.cx / W - 0.5));
  const pr = F.reduce((a, b) => (peso(b) > peso(a) ? b : a));
  const S = F.filter(f => f.h > 0.68 * pr.h);
  const donos = S.map(f => {
    const d = C.map(b => [Math.hypot(b[0].x - f.cx, b[0].y - f.cy), b]).sort((a, b) => a[0] - b[0])[0];
    return d && d[0] < f.h * 0.7 ? d[1] : null;
  });
  let ang = parede ? parede.giro : null;
  if (ang === null) {
    ang = 0;
    const b = S.length === 1 && donos[0];
    if (b && Math.min(b[11].v, b[12].v, b[23].v, b[24].v) > 0.5) {
      const dx = (b[11].x + b[12].x) / 2 - (b[23].x + b[24].x) / 2;
      const dy = (b[23].y + b[24].y) / 2 - (b[11].y + b[12].y) / 2;
      const t = (Math.atan2(dx, dy) * GRAU + S[0].olho) / 2;
      if (Math.abs(t) < 8) ang = t * 0.5; // sentado ou de lado o corpo engana: corrige só a metade
    }
  }
  if (Math.abs(ang) < 0.25) ang = 0;
  const torta = Math.abs(ang) - 6; // passou do que ele endireita sozinho
  ang = lim(ang, -giroMax, giroMax);
  const m = moldura(W, H, ang, p);
  const hm = meio(S.map(f => f.h));
  let x0 = W;
  let x1 = 0;
  let y0 = H;
  let topo = H; // o alto da cabeça que aparece na foto
  let yq = 0;
  let pe = 0;
  const lado = (a, b) => {
    x0 = Math.min(x0, a);
    x1 = Math.max(x1, b);
  };
  const cabeca = b => {
    const [x, y] = m.rot(b[0].x, b[0].y);
    y0 = Math.min(y0, y - 1.5 * hm);
    topo = Math.min(topo, Math.max(0, y - 1.2 * hm));
    return [x, y];
  };
  const xs = S.map((f, i) => {
    const [cx, cy] = m.rot(f.cx, f.cy);
    lado(cx - 1.15 * f.h, cx + 1.15 * f.h);
    y0 = Math.min(y0, cy - 1.5 * f.h); // capelo
    topo = Math.min(topo, Math.max(0, cy - f.h));
    yq = Math.max(yq, cy + 2.2 * f.h);
    const b = donos[i];
    if (b) {
      for (const k of [11, 12, 13, 14, 15, 16, 19, 20]) {
        if (b[k].v <= 0.6) continue;
        const [x, y] = m.rot(b[k].x, b[k].y);
        lado(x - 0.3 * f.h, x + 0.3 * f.h);
        yq = Math.max(yq, y + 0.35 * f.h);
        // mão levantada (diploma, tchau) também não pode sair pelo alto
        if (k > 14 && y < cy) [y0, topo] = [Math.min(y0, y - 0.5 * f.h), Math.min(topo, Math.max(0, y - 0.4 * f.h))];
      }
      // pé que aparece na foto não pode ser cortado
      for (const k of [29, 30, 31, 32]) if (b[k].v > 0.6 && b[k].y < H * 0.997) pe = Math.max(pe, m.rot(b[k].x, b[k].y)[1] + 0.5 * f.h);
    }
    return cx;
  });
  // foto deitada: ninguém do tamanho dos principais pode sumir, mesmo de costas ou abraçado
  if (W > H)
    for (const b of C) {
      if (Math.min(b[11].v, b[12].v) <= 0.5 || Math.hypot(b[11].x - b[12].x, b[11].y - b[12].y) <= 0.8 * hm) continue;
      cabeca(b);
      for (const k of [29, 30, 31, 32]) if (b[k].v > 0.6 && b[k].y < H * 0.997) pe = Math.max(pe, m.rot(b[k].x, b[k].y)[1] + 0.5 * hm);
      for (const k of [0, 11, 12, 13, 14]) {
        if (b[k].v <= 0.4) continue;
        const [x] = m.rot(b[k].x, b[k].y);
        lado(x - 0.5 * hm, x + 0.5 * hm);
      }
    }
  // agachado ou de lado: os ombros quase se juntam e o rosto de perfil nem sempre é achado, mas a pessoa é grande na foto
  if (W > H)
    for (const b of C) {
      if (Math.min(b[11].v, b[12].v, b[23].v, b[24].v) <= 0.5) continue;
      const tronco = Math.hypot((b[11].x + b[12].x - b[23].x - b[24].x) / 2, (b[11].y + b[12].y - b[23].y - b[24].y) / 2);
      if (Math.hypot(b[11].x - b[12].x, b[11].y - b[12].y) > 0.8 * hm || tronco < 1.6 * hm) continue;
      const folga = 0.35 * tronco; // as costas passam do osso
      for (const k of [0, 11, 12, 13, 14, 23, 24, 25, 26]) {
        if (b[k].v <= 0.6) continue;
        const [x] = m.rot(b[k].x, b[k].y);
        lado(x - folga, x + folga);
      }
      for (const k of [27, 28, 29, 30, 31, 32]) {
        if (b[k].v <= 0.6 || b[k].y >= H * 0.997) continue;
        const [x, y] = m.rot(b[k].x, b[k].y);
        lado(x - 0.3 * hm, x + 0.3 * hm);
        pe = Math.max(pe, y + 0.5 * hm);
      }
      const [x] = cabeca(b);
      if (!xs.some(q => Math.abs(q - x) < hm)) xs.push(x);
    }
  // para fechar mais o corte, até o rosto pequeno do fundo conta: [esquerda, direita, alto]
  const todos = F.map(f => {
    const [x, y] = m.rot(f.cx, f.cy);
    return [x - 1.15 * f.h, x + 1.15 * f.h, y - 1.5 * f.h];
  });
  const alvo = (Math.min(...xs) + Math.max(...xs)) / 2;
  x0 = Math.max(0, x0);
  x1 = Math.min(W, x1);
  yq = Math.min(H, yq);
  pe = Math.min(H, pe);
  const minimo = (W > H ? (F.length >= 6 ? 0.94 : 0.88) : 0.74) - (p ? 0.06 : 0);
  let melhor = null;
  for (let i = 0; 1 - i / 100 > minimo - 0.001; i++) {
    const e = 1 - i / 100;
    const w = W * e;
    const h = H * e;
    for (const l of i ? passos(W - w, 41) : [0])
      for (const t of i ? passos(H - h, 25) : [0]) {
        let n = (2.2 * Math.abs(l + w / 2 - alvo)) / W + 0.8 * (1 - e); // centro no rosto, sem perder foto à toa
        n += (6 * (Math.max(0, l - x0) + Math.max(0, x1 - l - w))) / W; // não cortar braços
        n += (9 * Math.max(0, t - y0) + 5 * Math.max(0, yq - t - h) + 12 * Math.max(0, pe - t - h)) / H; // capelo, mãos, pés
        if (y0 > 0) n += (0.5 * Math.abs(y0 - t - 0.45 * hm)) / H; // respiro acima da cabeça
        if ((!melhor || n < melhor.n) && m.cabe(l, t, w, h)) melhor = { n, l, t, w, h };
      }
  }
  if (!melhor) return soNivel(fundo, W, H);
  let { l, t, w, h } = melhor;
  // o jeito aprendido: desce (ou sobe) até onde a foto permite, sem cortar capelo, mãos nem pés
  for (let f = 1; desce && f > 0; f -= 0.1) {
    const y = t + desce * H * f;
    if ((desce > 0 ? y > y0 : y + h < Math.max(yq, pe)) || !m.cabe(l, y, w, h)) continue;
    t = y;
    break;
  }
  // o outro jeito aprendido: fecha até onde ninguém é cortado, sem sair do corte que já cabia
  if (fecha > 0) {
    const [a, b] = [Math.max(l, Math.min(x0, ...todos.map(q => q[0]))), Math.min(l + w, Math.max(x1, ...todos.map(q => q[1])))];
    const [c, d] = [Math.max(t, Math.min(y0, ...todos.map(q => q[2]))), Math.min(t + h, Math.max(yq, pe))];
    const k = Math.min(1, Math.max(1 - fecha, (b - a) / w, (d - c) / h));
    const [nw, nh] = [w * k, h * k];
    l = lim(alvo - nw / 2, Math.max(l, b - nw), Math.min(l + w - nw, a));
    t = lim(t + (h - nh) / 2, Math.max(t, d - nh), Math.min(t + h - nh, c));
    [w, h] = [nw, nh];
  }
  // endireitar tudo cortaria pé ou alguém da ponta: endireita só uma parte
  if (p && parte > 0.3 && (pe - t - h > 0.5 || t > topo + 0.5 || Math.max(l - x0, x1 - l - w) > 0.02 * W))
    return corte({ W, H, rostos, corpos, parede, fundo }, desce, parte - 0.25, giroMax, fecha);
  // cabeça encostada no alto da foto: vale mais ela inteira do que a parede reta (_MG_4382)
  if (t > topo + 0.5 && (p || ang))
    return corte({ W, H, rostos, corpos, parede, fundo }, desce, p ? Math.max(0, parte - 0.25) : 0, p ? giroMax : 0, fecha);
  // quanto do corpo de alguém ficou de fora (parte da foto)
  const corta = Math.max((l - x0) / W, (x1 - l - w) / W, (pe - t - h) / H, (t - topo) / H, 0);
  return { ang, p, fonte: parede ? "parede" : "corpo", escala: w / W, cantos: m.cantos(l, t, w, h), corta, torta };
}

// O Lightroom guarda corte e perspectiva no arquivo ANTES do giro da foto (orientation); a lente acima de 31 mm diminui o efeito.
// foto inteira, sem corte nem giro: a conta olha a foto toda, mesmo que alguém já tenha cortado antes
export const SEM_CORTE = {
  CropConstrainToWarp: 0,
  PerspectiveVertical: 0,
  PerspectiveHorizontal: 0,
  CropLeft: 0,
  CropTop: 0,
  CropRight: 1,
  CropBottom: 1,
  CropAngle: 0
};
export function geometria(d, orientacao, focal) {
  if (!d || d.motivo) return null;
  const [a, b, c, e] = d.cantos;
  const v = (100 * d.p) / (focal ? Math.min(1, 30.9 / focal) : 1);
  let p = a;
  let q = c;
  let pv = -v;
  let ph = 0;
  if (orientacao === "DA") {
    p = [1 - e[1], e[0]];
    q = [1 - b[1], b[0]];
    pv = 0;
    ph = v;
  } else if (orientacao === "BC") {
    p = [b[1], 1 - b[0]];
    q = [e[1], 1 - e[0]];
    pv = 0;
    ph = -v;
  } else if (orientacao !== "AB") return null;
  const z = x => Math.round(lim(x, 0, 1) * 1e6) / 1e6;
  return {
    CropConstrainToWarp: 0,
    PerspectiveVertical: Math.round(pv) + 0,
    PerspectiveHorizontal: Math.round(ph) + 0,
    HasCrop: true,
    CropLeft: z(p[0]),
    CropTop: z(p[1]),
    CropRight: z(q[0]),
    CropBottom: z(q[1]),
    CropAngle: Math.round(d.ang * 1e4) / 1e4
  };
}

export const linhaPedido = (uuid, ...ajustes) =>
  [
    uuid,
    ...ajustes
      .filter(Boolean)
      .flatMap(o => Object.entries(o))
      .map(([c, v]) => `${c}=${v}`)
  ].join("\t");
