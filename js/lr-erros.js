// 🔎 O erro que o robô acha em cada foto e o conserto que ele propõe (28/12/2026, pedido do Adriano). Só números, sem tela.
// Ele também aprende com as respostas: depois de 3 iguais, conserta sozinho (ou deixa como está) e para de perguntar.
import { medidas, corte, geometria, APRENDE_JANELA, APRENDE_CORTE, SEM_CORTE } from "./lr-conta.js";
import { num } from "./lr-fotos.js";

const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const red = v => Math.round(v * 1e6) / 1e6;
// texto: o que aparece embaixo da foto; fiz: o que a janela de conserto diz; aba e botão que já abrem marcados
export const ERROS = {
  cortada: { texto: "Alguém cortado na foto", fiz: "Já abri mais o corte.", aba: "Corte", marca: { distancia: 1 } },
  torta: { texto: "Foto torta", fiz: "Já endireitei.", aba: "Corte", marca: {} },
  claro: { texto: "Rosto claro demais", fiz: "Já escureci o rosto.", aba: "Rosto", marca: { luzRosto: -1 } },
  escura: { texto: "Foto escura", fiz: "Já clareei a foto.", aba: "Luz", marca: { foto: 1 } },
  laranja: { texto: "Pele laranja demais", fiz: "Já tirei um pouco do laranja.", aba: "Rosto", marca: { peleLaranja: -1 } }
};
// conferidos em 90 fotos já editadas (28/12/2026): até 76 o rosto claro é bonito; pele morena bem exposta fica entre 42 e 50
export const LIMITE = { corta: 0.03, claro: 76, escuro: 42, croma: 43, cromaPronta: 36 };

// pouco de cada vez: escurecer demais só o rosto o deixa diferente do colo e dos braços (visto em 13 fotos, 28/12/2026)
const menosLuz = L => ({ RostoLuz: -red(lim((L - 66) / 180, 0.03, 0.12)) });

// turma inteira ou capelo no ar: sem rosto para medir, vale a luz da foto toda. As duas escuras da escola tinham média 48; as boas, acima de 100
const fotoEscura = ({ pele, luz }) =>
  !pele.length && luz && luz.media < 70 && luz.p95 < 150
    ? [["escura", { Exposure2012: red(lim(Math.log2((200 / Math.max(luz.p95, 60)) ** 2.2), 0.3, 1.2)) }]]
    : [];

export const diferenca = (de, para) => Object.fromEntries(Object.keys(para).map(c => [c, red(num(para[c]) - num(de[c]))]));
export const somar = (a, b) => {
  const r = { ...a };
  for (const [c, v] of Object.entries(b || {})) if (typeof v === "number") r[c] = red(num(r[c]) + v);
  return r;
};

// visto: do lr-olhar; feito: o que o robô ia gravar. Devolve [[qual erro, conserto]] (conserto: campo → quanto somar)
export function acharErros(foto, visto, feito, op) {
  const r = [];
  if (op.reto && visto.rostos.length) {
    const c = corte(visto);
    if (c.corta > LIMITE.corta) r.push(["cortada", diferenca(feito, SEM_CORTE)]);
    else if (c.torta > 0) {
      const g = geometria(corte(visto, 0, 1, 12), foto.orientation, num(foto.focal));
      if (g) delete g.HasCrop;
      if (g) r.push(["torta", diferenca(feito, g)]);
    }
  }
  if (op.rosto) r.push(...fotoEscura(visto));
  const m = medidas(visto.pele);
  if (m && op.rosto) {
    if (m.claro > LIMITE.claro) r.push(["claro", menosLuz(m.claro)]);
    else if (m.escuro < LIMITE.escuro) r.push(["escura", { Exposure2012: red(lim((58 - m.escuro) / 38, 0.1, 0.8)) }]);
  }
  if (m && op.pele && m.croma > LIMITE.croma)
    r.push(["laranja", { SaturationAdjustmentOrange: -Math.round(lim((m.croma - 37) / 2, 3, 10)), IncrementalTemperature: -2 }]);
  return r;
}

// A foto que já está pronta (editada antes de o robô saber apontar erro): olha como ela ficou, sem editar de novo.
export function acharErrosPronta(visto) {
  const r = fotoEscura(visto);
  const g = visto.pele.filter(f => f.h > 0.68 * visto.pele[0].h);
  if (!g.length) return r;
  const maior = q => g.map(f => f[q]).sort((a, b) => b - a)[g.length > 2 ? 1 : 0];
  const L = meio(g.map(f => f.L));
  const croma = meio(g.map(f => f.croma));
  if (maior("L") > LIMITE.claro) r.push(["claro", menosLuz(maior("L"))]);
  else if (L < LIMITE.escuro) r.push(["escura", { Exposure2012: red(lim((58 - L) / 38, 0.1, 0.8)) }]);
  if (croma > LIMITE.cromaPronta)
    r.push([
      "laranja",
      { SaturationAdjustmentOrange: -Math.round(lim((croma - LIMITE.cromaPronta) / 2 + 3, 3, 10)), IncrementalTemperature: -2 }
    ]);
  return r;
}

// ---------- o que ele aprende com cada resposta ----------
// guardado: { erro: [as últimas respostas] }; resposta: { extra: o que a pessoa mudou além do conserto } ou { nao: true } (deixou como era)
const VEZES = 3;
const perto = c => (APRENDE_JANELA[c] ? APRENDE_JANELA[c][0] : /^Rosto/.test(c) ? 0.02 : /^Crop/.test(c) ? 0.004 : 1);
const meio = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

export const guardarResposta = (guardado, erro, resposta) => ({ ...guardado, [erro]: [...(guardado[erro] || []), resposta].slice(-VEZES) });

// null: ainda pergunta. { nao: true }: deixa a foto como está. { extra }: conserta sozinho, somando o jeito da pessoa
export function oQueSabe(respostas) {
  const l = (respostas || []).slice(-VEZES);
  if (l.length < VEZES) return null;
  if (l.every(x => x.nao)) return { nao: true };
  if (l.some(x => x.nao)) return null;
  const extra = {};
  for (const c of new Set(l.flatMap(x => Object.keys(x.extra)))) {
    const v = l.map(x => x.extra[c] || 0);
    if (v.every(x => Math.abs(x) < perto(c))) continue;
    // cada um para um lado, ou corte (que muda de foto para foto): ainda não dá para fazer sozinho
    if (/^Crop|^Persp/.test(c) || !v.every(x => Math.abs(x) >= perto(c) && Math.sign(x) === Math.sign(v[0]))) return null;
    extra[c] = red(meio(v));
  }
  return { extra };
}

// separa o que ele já sabe resolver do que ainda precisa da pessoa.
// conserto: tudo o que somar; erros: os que ele mostra; sabia: os que resolveu sozinho
export function decidir(achados, guardado) {
  const r = { conserto: {}, erros: [], sabia: [] };
  for (const [erro, conserto] of achados) {
    const sabe = oQueSabe(guardado[erro]);
    if (!sabe) r.erros.push(erro);
    else if (sabe.nao) continue;
    else r.sabia.push(erro);
    r.conserto = somar(somar(r.conserto, conserto), sabe && sabe.extra);
  }
  return r;
}

// foto sem erro que a pessoa mudou mesmo assim: 3 vezes para o mesmo lado vira o jeito dele em todas as próximas.
// Cada ajuste conta por si: mexer também no corte, ou em um ajuste para lados diferentes, não apaga o que ficou igual nas três.
export function jeitoNovo(respostas, ajustes) {
  const l = (respostas || []).slice(-VEZES);
  if (l.length < VEZES || l.some(x => x.nao)) return null;
  const novo = { ...ajustes };
  for (const [c, [passo, max]] of Object.entries(APRENDE_JANELA)) {
    const v = l.map(x => num(x.extra[c]));
    if (v.every(x => Math.abs(x) >= passo && Math.sign(x) === Math.sign(v[0])))
      novo[c] = Math.round(lim(num(novo[c]) + meio(v), -max, max) * 1000) / 1000;
  }
  return Object.keys(novo).some(c => novo[c] !== (ajustes || {})[c]) ? novo : null;
}

// O corte: as últimas 3 fotos em que a pessoa mexeu nele, fechando (ou abrindo) em todas.
export function jeitoDoCorte(ultimas, ajustes) {
  const [passo, max] = APRENDE_CORTE.CorteFecha;
  const l = (ultimas || []).slice(-VEZES);
  if (l.length < VEZES || !l.every(x => Math.abs(x) >= passo && Math.sign(x) === Math.sign(l[0]))) return null;
  const novo = Math.round(lim(num((ajustes || {}).CorteFecha) + meio(l), 0, max) * 1000) / 1000;
  return novo === num((ajustes || {}).CorteFecha) ? null : { ...ajustes, CorteFecha: novo };
}

// Foto editada antes de ele aprender: a pessoa repete nela o que ele já aprendeu. Só conta o que passar disso.
// tinha: o que ele sabia ao editar a foto; sabe: o que ele sabe hoje
export function semRepetir(extra, tinha, sabe) {
  const r = { ...extra };
  for (const c of Object.keys(r)) {
    const ja = num((sabe || {})[c]) - num((tinha || {})[c]);
    if (!ja || Math.sign(ja) !== Math.sign(r[c])) continue;
    r[c] = red(Math.abs(r[c]) > Math.abs(ja) ? r[c] - ja : 0);
  }
  return r;
}
