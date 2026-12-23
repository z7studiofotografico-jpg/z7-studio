// 🖨️ Medidas da impressão (23/12/2026), sem tela: todos os tamanhos combinados com o Adriano para a impressora A3 e
// para o rolo de 61 cm, a folha do Kit Paspatur e o encaixe das fotos (menos papel). Tudo em milímetros.
// Os modelos vieram dos PSDs dele (MODELOS DE IMPRESSAO Z7) e das folhas do Kit Paspatur que ele já imprime.
export const A3 = { w: 420, h: 297 };
export const ROLO = 610;
const ROLO_MAX = 1500;

// fileiras = como o modelo dele arruma a folha cheia: [quantas, largura, altura] de cada fileira
export const TAMANHOS = [
  { id: "39x29", nome: "Quadro 30×40", obs: "sai 39×29", w: 290, h: 390, fileiras: [[1, 390, 290]] },
  { id: "a4", nome: "A4", obs: "21×29,7", beira: true, w: 210, h: 297, fileiras: [[2, 210, 297]] },
  { id: "29x21", nome: "21×29", obs: "paspatur", beira: true, w: 210, h: 290, fileiras: [[2, 210, 290]] },
  { id: "20x30", nome: "20×30", w: 200, h: 300, fileiras: [[1, 300, 200]] },
  { id: "15x20", nome: "15×20", w: 150, h: 200, fileiras: [[2, 150, 200]] },
  { id: "21x15", nome: "15×21", obs: "paspatur", w: 148.5, h: 210, fileiras: Array(2).fill([2, 210, 148.5]) },
  { id: "13x18", nome: "13×18", w: 130, h: 180, fileiras: Array(2).fill([2, 180, 130]) },
  {
    id: "10x15",
    nome: "10×15",
    w: 100,
    h: 150,
    fileiras: [
      [4, 100, 150],
      [2, 150, 100]
    ]
  },
  // folha 13 dele, medida em 23/12/2026: tira branca de 25,3 mm à esquerda, 8 fotos encostadas na direita
  {
    id: "porta10x15",
    nome: "Porta-retrato 10×15",
    obs: "sai 9,8×14,8",
    w: 98.66,
    h: 148,
    esquerda: 25.34,
    fileiras: Array(2).fill([4, 98.66, 148])
  },
  { id: "7x10", nome: "7×10", w: 70, h: 100, fileiras: Array(4).fill([4, 100, 70]) },
  { id: "5x7", nome: "5×7", w: 50, h: 70, fileiras: Array(4).fill([8, 50, 70]) },
  { id: "3x4", nome: "3×4", w: 30, h: 40, fileiras: Array(7).fill([13, 30, 40]) },
  ...[
    [30, 30],
    [30, 40],
    [30, 45],
    [40, 50],
    [40, 60],
    [50, 60],
    [50, 70],
    [60, 80],
    [60, 90],
    [60, 120],
    [60, 150]
  ].map(([a, b]) => ({ id: `rolo${a}x${b}`, nome: `${a}×${b}`, w: a * 10, h: b * 10, rolo: true }))
];
export const tamanho = id => TAMANHOS.find(t => t.id === id) || null;
export const cabeNaFolha = t => t.fileiras.reduce((s, f) => s + f[0], 0);

// o modelo cheio, centralizado na folha
function modelo(t) {
  const alt = t.fileiras.reduce((s, f) => s + f[2], 0);
  let y = (A3.h - alt) / 2;
  const v = [];
  t.fileiras.forEach(([n, w, h]) => {
    const x = t.esquerda ?? (A3.w - n * w) / 2;
    for (let i = 0; i < n; i++) v.push({ x: x + i * w, y, w, h });
    y += h;
  });
  return v;
}

// Folha do Kit Paspatur: 1 foto A4, 2 de 10×15, 3 de 5×7, 7 de 3×4 e o nome embaixo. No lugar das duas 10×15 pode ir
// um calendário ou um diploma (A5). "peca" = as fotos que mudam juntas.
export function folhaKit(comArte) {
  const v = [{ peca: "a4", x: 206.4, y: 0, w: 210, h: 297 }];
  if (comArte) v.push({ peca: "arte", x: 45.2, y: 3.4, w: 148, h: 210 });
  else v.push({ peca: "f1", x: 53.1, y: 7, w: 152, h: 102 }, { peca: "f2", x: 53.1, y: 110.6, w: 152, h: 102 });
  [44.8, 98.5, 152.2].forEach(x => v.push({ peca: "f57", x, y: 215.3, w: 52.9, h: 70.8 }));
  [3.4, 44.4, 85, 126, 166.9, 207.7, 248.4].forEach(y => v.push({ peca: "f34", x: 13.1, y, w: 30, h: 40 }));
  return { ...A3, vagas: v, nome: { x: 127, y: 291, larg: 78 } };
}

// ---------- encaixe ----------
const dentro = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
// põe uma foto no melhor espaço livre; giros = [[largura, altura]…]; ordem "canto" (A3) ou "alto" (rolo)
function por(livres, giros, ordem) {
  let m = null;
  livres.forEach(l =>
    giros.forEach(([w, h]) => {
      if (w > l.w + 0.01 || h > l.h + 0.01) return;
      const n = ordem === "alto" ? [l.y + h, l.x] : [Math.min(l.w - w, l.h - h), Math.max(l.w - w, l.h - h)];
      if (!m || n[0] < m.n[0] - 0.01 || (Math.abs(n[0] - m.n[0]) < 0.01 && n[1] < m.n[1])) m = { n, x: l.x, y: l.y, w, h };
    })
  );
  if (!m) return null;
  const v = { x: m.x, y: m.y, w: m.w, h: m.h };
  const novos = [];
  livres.forEach(l => {
    if (v.x >= l.x + l.w || v.x + v.w <= l.x || v.y >= l.y + l.h || v.y + v.h <= l.y) return novos.push(l);
    if (v.x > l.x) novos.push({ ...l, w: v.x - l.x });
    if (v.x + v.w < l.x + l.w) novos.push({ ...l, x: v.x + v.w, w: l.x + l.w - v.x - v.w });
    if (v.y > l.y) novos.push({ ...l, h: v.y - l.y });
    if (v.y + v.h < l.y + l.h) novos.push({ ...l, y: v.y + v.h, h: l.y + l.h - v.y - v.h });
  });
  const bons = novos.filter(a => a.w > 20 && a.h > 20);
  livres.splice(0, livres.length, ...bons.filter((a, i) => !bons.some((b, j) => i !== j && dentro(a, b) && (!dentro(b, a) || j < i))));
  return v;
}
const giros = t =>
  t.w === t.h
    ? [[t.w, t.h]]
    : [
        [t.w, t.h],
        [t.h, t.w]
      ];
// margem de 3 mm da impressora e a faixa de baixo para o nome
const AREA = { x: 3, y: 3, w: 414, h: 282 };

function sobrasMisturadas(pecas) {
  const folhas = [];
  pecas
    .slice()
    .sort((a, b) => b.t.w * b.t.h - a.t.w * a.t.h)
    .forEach(p => {
      const { t, peca } = p;
      // A4 e 21×29 vão em pé, na metade da folha; o resto da folha continua livre
      if (t.beira) {
        const y = (A3.h - t.h) / 2,
          meia = folhas.find(f => f.meia);
        if (meia) {
          meia.vagas.push({ peca, x: 210, y, w: 210, h: t.h });
          return Object.assign(meia, { meia: false, livres: [] });
        }
        return folhas.push({ ...A3, meia: true, vagas: [{ peca, x: 0, y, w: 210, h: t.h }], livres: [{ x: 210, y: 3, w: 207, h: 282 }] });
      }
      for (const f of folhas) {
        const v = por(f.livres, giros(t), "canto");
        if (v) {
          f.meia = false;
          return f.vagas.push({ peca, ...v });
        }
      }
      const f = { ...A3, vagas: [], livres: [{ ...AREA }] };
      const v = por(f.livres, giros(t), "canto");
      // o quadro 30×40 usa a folha toda
      if (!v) f.livres = [];
      f.vagas.push({ peca, ...(v || modelo(t)[0]) });
      folhas.push(f);
    });
  return folhas.map(f => ({ w: f.w, h: f.h, vagas: comBorda(f.vagas) }));
}
// folha só de um tamanho que tem borda própria (porta-retrato): fica no lugar do modelo, com a mesma borda branca
function comBorda(vagas) {
  const t = tamanho(vagas[0].peca.split("#")[0]);
  if (t.esquerda === undefined || vagas.length > cabeNaFolha(t) || vagas.some(v => !v.peca.startsWith(`${t.id}#`))) return vagas;
  return modelo(t)
    .slice(0, vagas.length)
    .map((v, i) => ({ peca: vagas[i].peca, ...v }));
}
function sobrasPorModelo(pecas) {
  const m = new Map();
  pecas.forEach(p => (m.get(p.t.id) || m.set(p.t.id, []).get(p.t.id)).push(p));
  return [...m.values()].map(l => ({
    ...A3,
    vagas: modelo(l[0].t)
      .slice(0, l.length)
      .map((v, i) => ({ peca: l[i].peca, ...v }))
  }));
}
function rolo(pecas, jeito) {
  const folhas = [];
  pecas
    .slice()
    .sort((a, b) => b.t.h * b.t.w - a.t.h * a.t.w)
    .forEach(p => {
      const g = giros(p.t).filter(([w]) => w <= 600);
      const usa = jeito === "pe" ? g.slice(0, 1) : jeito === "deitada" ? g.slice(-1) : g;
      for (const f of folhas) {
        const v = por(f.livres, usa, "alto");
        if (v) return f.vagas.push({ peca: p.peca, ...v });
      }
      const f = { vagas: [], livres: [{ x: 5, y: 0, w: 600, h: ROLO_MAX }] };
      f.vagas.push({ peca: p.peca, ...por(f.livres, usa, "alto") });
      folhas.push(f);
    });
  return folhas.map(f => ({ w: ROLO, h: Math.max(...f.vagas.map(v => v.y + v.h)) + 12, vagas: f.vagas, rolo: true }));
}

// qtds = { "10x15": 6, "rolo30x40": 1 } → as folhas, com a posição de cada foto. "peca" = "10x15#0", "10x15#1"…
export function encaixar(qtds) {
  const cheias = [],
    sobras = [],
    noRolo = [];
  TAMANHOS.forEach(t => {
    const n = Math.max(0, Math.floor(Number(qtds[t.id]) || 0));
    const l = Array.from({ length: n }, (_, i) => ({ t, peca: `${t.id}#${i}` }));
    if (t.rolo) return noRolo.push(...l);
    const cabe = cabeNaFolha(t),
      vagas = modelo(t);
    while (l.length >= cabe) cheias.push({ ...A3, vagas: l.splice(0, cabe).map((p, i) => ({ peca: p.peca, ...vagas[i] })) });
    sobras.push(...l);
  });
  const mist = sobrasMisturadas(sobras),
    mod = sobrasPorModelo(sobras);
  const rolos = noRolo.length
    ? ["livre", "pe", "deitada"]
        .map(j => rolo(noRolo, j))
        .sort((a, b) => a.reduce((s, f) => s + f.h, 0) - b.reduce((s, f) => s + f.h, 0))[0]
    : [];
  return [...cheias, ...(mod.length < mist.length ? mod : mist), ...rolos].map(f => ({ ...f, nome: lugarDoNome(f) }));
}
// onde cabe o nome: embaixo, ou de lado na margem da direita ou da esquerda; folha toda ocupada fica sem (o nome vai no arquivo)
export function lugarDoNome(f) {
  const baixo = Math.max(...f.vagas.map(v => v.y + v.h)),
    direita = Math.max(...f.vagas.map(v => v.x + v.w)),
    esquerda = Math.min(...f.vagas.map(v => v.x));
  if (f.h - baixo >= 7) return { x: f.w / 2, y: (baixo + f.h) / 2, larg: 110 };
  if (f.w - direita >= 7) return { x: (direita + f.w) / 2, y: f.h / 2, larg: 110, deLado: true };
  if (esquerda >= 7) return { x: esquerda / 2, y: f.h / 2, larg: 110, deLado: true };
  return null;
}
