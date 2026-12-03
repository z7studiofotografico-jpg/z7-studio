// Card Aluguel de becas: para os nossos eventos e para outros eventos.
// Coleção "becas": { cliente, tel, tipoEvento ("nosso" | "outro"), evento, dataEvento, retirada, retiradaHora, devolucao,
//   qtd (total de becas), becasQtd: { pelerineAzul, infAzul, infPreta, tradPreta, americana }, faixasQtd: { azul, branca, ... }, capelosQtd: { capelo }, tamanhosQtd: { tradPreta: { M: 7, G: 5 }, ... } (por tipo de beca), tamanhos (texto, ex.: "Beca tradicional preta: 7 M, 5 G"; o jabor já vai com a beca), valor, caucao, pago, formaPag, status, obs }
// Status: reservado → retirado → devolvido (ou cancelado). Retirada e devolução aparecem no Agendamento.
import { el, emBlocos, title, field, inp, inpReais, sheet, botoes, wa as abrirWa, avisoErro, gradeQtd, clicavel } from "./ui.js";
import { ENDERECO, ESTUDIO } from "./mensagens.js";
import { lerReais, centavos, reais, brl } from "./regras.js";
import * as U from "./util.js";
import { botaoRelatorio } from "./relatorio.js";
import { contratoAvulso } from "./contrato-imprimir.js";
import { linhaGenerica } from "./lista-compacta.js";
import { linkMedidas } from "./medidas-link.js";
import { botaoVoltar, ligarDatas } from "./becas-ajustes.js";
import { ouvirMedidas, medidasDo, blocoMedidas } from "./medidas-recebidas.js";
import { abrirJanela } from "./janela.js";
import { contatoRel } from "./aluno-id.js";
import { BECAS, TAMANHOS, FAIXAS, CAPELOS, nomeFaixa, nomeCapelo, abrirEstoqueBecas } from "./becas-estoque.js";
import { ouvirUso, espelhar, acertarBecas, usoNoDia } from "./becas-uso.js";
export { BECAS, TAMANHOS, FAIXAS, CAPELOS };
let C,
  FS,
  db,
  col,
  unsubs = [],
  lista = [],
  aba = "proximas";
const $ = id => document.getElementById(id);
const n0 = v => Number(v) || 0;
const ITENS = [
  ["capelo", "Capelo"],
  ["jabor", "Jabor"]
]; // só para aluguéis antigos
// Tipos de beca, tamanhos, faixas (cor + espessura) e capelos: em becas-estoque.js (o mesmo para avulsos e alunos)
// Tamanhos por tipo de beca: { tipo: { tamanho: n } } (ignora o formato antigo, que não separava o tipo)
const porTipo = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v && typeof v === "object"));
const textoTam = t =>
  BECAS.filter(([k]) => somaObj(t[k] || {}))
    .map(
      ([k, nm]) =>
        `${nm}: ${TAMANHOS.filter(([z]) => n0(t[k][z]))
          .map(([z]) => `${t[k][z]} ${z}`)
          .join(", ")}`
    )
    .join("; ");
const estoque = () => C.P.estoque || {};
const somaObj = o => Object.values(o || {}).reduce((a, v) => a + n0(v), 0);
const totBecas = x => (x.becasQtd ? somaObj(x.becasQtd) : n0(x.qtd));
const FORMAS = ["Pix", "Cartão", "Link", "Dinheiro", "Boleto"];
const ativo = b => b.status !== "devolvido" && b.status !== "cancelado";
export const atrasada = (b, hoje) => b.status === "retirado" && b.devolucao && b.devolucao < hoje;

export function init(ctx) {
  C = ctx;
  FS = ctx.FS;
  db = ctx.db;
  col = FS.collection(db, "becas");
}
export function hide() {
  unsubs.forEach(u => u());
  unsubs = [];
}

let parte = "alunos"; // "alunos" (dos colégios, Etapa 3) ou "avulsos" (aluguéis para outros eventos)
export function show() {
  const v = $("viewBecas");
  v.innerHTML = "";
  hide();
  // as duas partes do card: alunos dos colégios e aluguéis avulsos
  const segs = el("div", "segs");
  [
    ["alunos", "🎓 Alunos dos colégios", "ligados à instituição, ano e série"],
    ["avulsos", "👘 Aluguéis avulsos", "outros eventos, por quantidade"]
  ].forEach(([k, t, sub]) => {
    const b = el("button", "seg");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(parte === k));
    b.append(el("b", null, t), el("small", null, sub));
    b.onclick = () => {
      if (parte === k) return;
      parte = k;
      show();
    };
    segs.append(b);
  });
  v.append(segs);
  // estoque geral (11/11/2026): a cópia só com os números de todos os aluguéis que seguram beca (becasUso), porque
  // cada pessoa da equipe só lê os seus aluguéis. O admin acerta a cópia e os donos uma vez por dia.
  unsubs.push(
    ouvirUso(
      C,
      u => {
        avulsosUso = u.avulsos;
        if (parte === "avulsos") render();
      },
      e => avisoErro(e, "contar as becas em uso")
    )
  );
  acertarBecas(C, U.todayStr()).catch(e => console.warn("[Z7] acerto das becas", e));
  if (parte === "alunos") {
    import("./aluguel-alunos.js").then(m => m.mostrarAlunos(C, v, { abrirEstoque: openEstoque, unsubs })).catch(e => C.handleErr(e));
    return;
  }
  const head = el("div", "vhead");
  head.append(el("h2", null, "Aluguel de becas"));
  const hb = el("div", "agact");
  hb.append(
    U.mkBtn("📦 Estoque", "btn-sm", () => openEstoque()),
    U.mkBtn("+ Aluguel", "btn-primary btn-sm", () => form()),
    botaoRelatorio(relatorioBecas, () => C.me)
  );
  head.append(hb);
  v.append(head);
  v.append(el("p", "hint", "Para os nossos eventos e para outros eventos. A retirada e a devolução aparecem no Agendamento."));
  const k = el("div", "kpis");
  k.id = "bcKpis";
  v.append(k);
  const chips = el("div", "chips");
  chips.id = "bcChips";
  v.append(chips);
  const corpo = el("div", "grid lc-lista");
  corpo.id = "bcLista";
  corpo.append(el("div", "empty", "Carregando…"));
  v.append(corpo);
  lista = [];
  let a = [],
    b = [];
  const junta = () => {
    const m = new Map();
    [...a, ...b].forEach(x => m.set(x.id, x));
    lista = [...m.values()];
    render();
  };
  const erro = e => {
    avisoErro(e, "carregar os aluguéis");
    if (e.code === "permission-denied") {
      corpo.innerHTML = "";
      corpo.append(el("div", "empty", "Cole as regras novas do Firebase para usar o Aluguel de becas."));
    }
  };
  // Aluguéis recentes e futuros + os que ainda estão fora do estúdio (mesmo antigos)
  const desde = U.addDays(-60);
  if (!C.isAdmin) {
    // a equipe: só os seus (e os sem dono); o filtro de datas é feito aqui
    unsubs.push(
      FS.onSnapshot(
        C.carteira("becas"),
        s => {
          a = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => (x.devolucao || "") >= desde || x.status === "retirado");
          junta();
        },
        erro
      )
    );
    return;
  }
  unsubs.push(ouvirMedidas(C, () => render()));
  unsubs.push(
    FS.onSnapshot(
      FS.query(col, FS.where("devolucao", ">=", desde), FS.orderBy("devolucao"), FS.limit(800)),
      s => {
        a = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
        junta();
      },
      erro
    )
  );
  unsubs.push(
    FS.onSnapshot(
      FS.query(col, FS.where("status", "==", "retirado"), FS.limit(300)),
      s => {
        b = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
        junta();
      },
      erro
    )
  );
}

// (19/11/2026) becas dos colégios fora hoje: agendamentos entre a entrega e a devolução
const foraColegios = (hoje = U.todayStr()) =>
  avulsosUso
    .filter(x => x.tipo === "evento" && x.retirada <= hoje && (!x.devolucao || x.devolucao >= hoje))
    .reduce((s, x) => s + totBecas(x), 0);
// (23/11/2026) Quantas becas estão comprometidas NUM DIA: as becas valem por dia (no dia seguinte voltam ao estoque),
// então só contam os agendamentos dos colégios e os avulsos daquele dia. A devolução não trava outro aluguel.
let avulsosUso = []; // avulsos e agendamentos dos colégios (da cópia do estoque, de todos)
function emUso(dia, ignora) {
  const { lista: _l, ...u } = usoNoDia(avulsosUso, dia, { ignora });
  return u;
}
function render() {
  const k = $("bcKpis"),
    chips = $("bcChips"),
    corpo = $("bcLista");
  if (!k) return;
  const hoje = U.todayStr(),
    em7 = U.addDays(7);
  const fora = lista.filter(x => x.status === "retirado"),
    atr = lista.filter(x => atrasada(x, hoje));
  const prox = lista.filter(x => x.status === "reservado"),
    aRec = reais(lista.filter(ativo).reduce((s, x) => s + centavos(falta(x)), 0));
  k.innerHTML = "";
  const est = somaObj(estoque().becas);
  [
    ["Becas fora agora", `${fora.reduce((s, x) => s + totBecas(x), 0) + foraColegios()}${est ? " de " + est : ""}`],
    ["Retiradas em 7 dias", String(prox.filter(x => x.retirada <= em7).length)],
    ["Devoluções atrasadas", String(atr.length)],
    ["A receber", brl(aRec)]
  ].forEach(([t, v], i) => {
    const c = el("div", "kpi" + (i === 2 && atr.length ? " late" : ""));
    c.append(el("small", null, t), el("b", null, v));
    clicavel(c, () => {
      aba = ["fora", "proximas", "atrasadas", "proximas"][i];
      render();
    });
    k.append(c);
  });
  const abas = [
    ["proximas", "Reservados", prox.length],
    ["fora", "Fora do estúdio", fora.length],
    ["atrasadas", "Atrasados", atr.length],
    ["devolvidas", "Devolvidos", lista.filter(x => x.status === "devolvido").length],
    ["todas", "Todos", lista.length]
  ];
  chips.innerHTML = "";
  abas.forEach(([kk, t, n]) => {
    const b = el("button", "chip", t);
    b.type = "button";
    b.setAttribute("aria-pressed", String(aba === kk));
    b.append(el("span", "n", String(n)));
    b.onclick = () => {
      aba = kk;
      render();
    };
    chips.append(b);
  });
  let arr =
    aba === "proximas"
      ? prox
      : aba === "fora"
        ? fora
        : aba === "atrasadas"
          ? atr
          : aba === "devolvidas"
            ? lista.filter(x => x.status === "devolvido")
            : lista;
  arr = arr
    .slice()
    .sort((a, b) =>
      aba === "devolvidas"
        ? (b.devolucao || "").localeCompare(a.devolucao || "")
        : ((aba === "fora" || aba === "atrasadas" ? a.devolucao : a.retirada) || "").localeCompare(
            (aba === "fora" || aba === "atrasadas" ? b.devolucao : b.retirada) || ""
          )
    );
  corpo.innerHTML = "";
  if (!arr.length) {
    const e = el("div", "empty");
    e.append(
      el("strong", null, aba === "atrasadas" ? "Nenhuma devolução atrasada ✓" : "Nada por aqui"),
      el("span", null, "Toque em “+ Aluguel” para registrar um aluguel de becas.")
    );
    corpo.append(e);
    return;
  }
  arr.forEach(x => corpo.append(linha(x)));
}
// (24/11/2026) o mesmo desenho das outras listas: uma linha por aluguel; tocar abre a janela com o cartão completo
function seloDe(x, at) {
  if (x.status === "cancelado") return "CANCELADO";
  if (x.status === "devolvido") return "DEVOLVIDO";
  if (at) return "ATRASADO";
  return x.status === "retirado" ? "FORA DO ESTÚDIO" : "RESERVADO";
}
function passoDe(x, hoje, at) {
  if (at) return "⚠️ Devolução atrasada desde " + U.fmtDate(x.devolucao);
  if (x.status === "retirado") return x.devolucao ? "Devolver até " + U.fmtDate(x.devolucao) : "";
  if (x.status === "reservado")
    return x.retirada ? `Retirada ${x.retirada === hoje ? "hoje" : U.fmtDate(x.retirada)} ${x.retiradaHora || ""}`.trim() : "";
  return x.status === "devolvido" && x.devolvidoEm ? "Devolvida em " + U.fmtDate(x.devolvidoEm) : "";
}
function linha(x) {
  const hoje = U.todayStr(),
    at = atrasada(x, hoje),
    pend = n0(x.valor) ? falta(x) : 0;
  return linhaGenerica({
    id: x.id,
    cor: at ? "vermelho" : { devolvido: "verde", cancelado: "fim", retirado: "azul" }[x.status] || "cinza",
    titulo: title(x.cliente || ""),
    sub: [
      `👘 ${totBecas(x)} beca${totBecas(x) !== 1 ? "s" : ""}`,
      ...BECAS.filter(([k]) => n0((x.becasQtd || {})[k])).map(([, t]) => t.replace("Beca ", "")),
      x.evento || (x.tipoEvento === "nosso" ? "Nosso evento" : "Outro evento"),
      x.dataEvento ? "evento " + U.fmtDate(x.dataEvento) : "",
      pend ? "falta " + brl(pend) : n0(x.valor) ? "pago ✓" : "",
      medidasDo(x).length ? `📏 ${medidasDo(x).length} medida${medidasDo(x).length > 1 ? "s" : ""}` : ""
    ]
      .filter(Boolean)
      .join(" · "),
    passo: passoDe(x, hoje, at),
    passoCls: at ? "late" : x.status === "reservado" && x.retirada && x.retirada <= U.addDays(1) ? "today" : "",
    selo: seloDe(x, at),
    card: () => card(x),
    abrir: () =>
      abrirJanela({
        C,
        colecao: "becas",
        item: x,
        topo: y => ({
          titulo: title(y.cliente || ""),
          sub: passoDe(y, U.todayStr(), atrasada(y, hoje)),
          selo: seloDe(y, atrasada(y, hoje))
        }),
        abas: [["resumo", "Resumo", (box, y) => box.append(card(y))]]
      })
  });
}
function card(x) {
  const hoje = U.todayStr(),
    at = atrasada(x, hoje);
  const st = seloDe(x, at);
  const e = el(
    "article",
    "card " + (at ? "late" : x.status === "devolvido" ? "won" : x.status === "reservado" && x.retirada <= U.addDays(1) ? "today" : "")
  );
  const top = el("div", "card-top");
  top.append(el("h3", "name", title(x.cliente)), el("span", "stage", st));
  e.append(top);
  const meta = el("div", "meta");
  [
    `👘 ${totBecas(x)} beca${totBecas(x) !== 1 ? "s" : ""}`,
    x.tipoEvento === "nosso" ? "Nosso evento" : "Outro evento",
    x.evento,
    ...BECAS.filter(([k]) => n0((x.becasQtd || {})[k])).map(([k, t]) => `${t.replace("Beca ", "")}: ${x.becasQtd[k]}`),
    ...Object.keys(x.faixasQtd || {})
      .filter(k => n0(x.faixasQtd[k]))
      .map(k => `Faixa ${nomeFaixa(k).toLowerCase()}: ${x.faixasQtd[k]}`),
    ...Object.keys(x.capelosQtd || {})
      .filter(k => n0(x.capelosQtd[k]))
      .map(k => `${nomeCapelo(k)}: ${x.capelosQtd[k]}`),
    x.capelosQtd
      ? ""
      : ITENS.filter(([kk]) => x.itens && x.itens[kk])
          .map(([, t]) => t)
          .join(" + "),
    x.corFaixa ? "Faixa " + x.corFaixa : "",
    x.valor ? brl(x.valor) : ""
  ]
    .filter(Boolean)
    .forEach((t, i) => meta.append(el("span", "tag" + (i === 0 ? " svc" : ""), t)));
  e.append(meta);
  const datas = [
    x.retirada && `Retirada ${U.fmtDate(x.retirada)}${x.retiradaHora ? " " + x.retiradaHora : ""}`,
    x.dataEvento && `Evento ${U.fmtDate(x.dataEvento)}`,
    x.devolucao && `Devolução ${U.fmtDate(x.devolucao)}`
  ]
    .filter(Boolean)
    .join(" · ");
  e.append(el("div", "fu " + (at ? "late" : ""), at ? `Devolução atrasada desde ${U.fmtDate(x.devolucao)} · ${datas}` : datas));
  const pend = falta(x);
  const notas = [
    x.tamanhos && "Tamanhos: " + x.tamanhos,
    x.caucao ? `Caução: ${brl(x.caucao)}` : "",
    n0(x.valor) ? (pend ? `Falta receber ${brl(pend)}` : "Pago ✓") + (x.formaPag ? ` (${x.formaPag})` : "") : "",
    x.faltou && "⚠️ Faltou na devolução: " + x.faltou,
    x.obs
  ]
    .filter(Boolean)
    .join("\n");
  if (notas) e.append(el("p", "notes", notas));
  const bm = blocoMedidas(x, salvar);
  if (bm) e.append(bm);
  const act = el("div", "actions");
  // (03/12/2026) falta receber: 💠 Pix · 📄 Boleto (Inter, na hora) · 💳 Cartão, com baixa automática
  if (pend > 0 && x.status !== "cancelado")
    import("./becas-pagar.js").then(
      m => act.prepend(...m.botoesPagarBecas(C, x, pend, salvar, wa)),
      e => console.warn("[Z7] pagamento", e)
    );
  act.append(
    U.mkBtn("🆘 Ajuda de vendas", "", () =>
      import("./ajuda-vendas.js")
        .then(m => m.abrirAjuda(C, { card: "aluguel", contato: x.cliente, precoModulo: x.valor ? brl(x.valor) : "" }))
        .catch(e => C.handleErr(e))
    )
  );
  act.append(
    U.mkBtn("🖨️ Gerar contrato", "", () => contratoAvulso(C, x)),
    U.mkBtn("📏 Link das medidas", "", () => linkMedidas(x))
  );
  if (x.status === "reservado") {
    if (C.isAdmin)
      act.append(
        U.mkBtn("📦 Retirou", "btn-ok", () => salvar(x, { status: "retirado", retiradoEm: U.todayStr() }, "Marcado como retirado"))
      );
    if (x.tel)
      act.append(
        U.mkBtn("📲 Lembrar retirada", "", () =>
          wa(
            x,
            `Oi, ${U.first(title(x.cliente))}! Aqui é do ${ESTUDIO.nome} 📸 Passando para lembrar da retirada ${totBecas(x) > 1 ? "das " + totBecas(x) + " becas" : "da beca"} ${x.retirada === hoje ? "hoje" : "dia " + U.fmtDate(x.retirada)}${x.retiradaHora ? " às " + x.retiradaHora : ""}, aqui no estúdio: ${ENDERECO}.${pend ? ` Fica faltando ${brl(pend)}.` : ""} Até lá! 😊`
          )
        )
      );
  }
  if (x.status === "retirado") {
    if (C.isAdmin) act.append(U.mkBtn("↩️ Devolveu", "btn-ok", () => devolver(x)));
    if (x.tel)
      act.append(
        U.mkBtn(at ? "💬 Cobrar devolução" : "📲 Lembrar devolução", at ? "btn-primary" : "", () =>
          wa(
            x,
            at
              ? `Oi, ${U.first(title(x.cliente))}! Aqui é do ${ESTUDIO.nome} 📸 A devolução ${totBecas(x) > 1 ? "das becas" : "da beca"} era dia ${U.fmtDate(x.devolucao)}. Consegue trazer hoje no estúdio? Endereço: ${ENDERECO}. Obrigado! 😊`
              : `Oi, ${U.first(title(x.cliente))}! Aqui é do ${ESTUDIO.nome} 📸 Só lembrando que a devolução ${totBecas(x) > 1 ? "das becas" : "da beca"} é dia ${U.fmtDate(x.devolucao)}, aqui no estúdio: ${ENDERECO}. Obrigado! 😊`
          )
        )
      );
  }
  // (19/11/2026) depois da reserva, só a Luciana e o Adriano mudam o aluguel (retirada, devolução, valores)
  if (C.isAdmin) act.append(...[botaoVoltar(x, salvar), U.mkBtn("Editar", "", () => form(x))].filter(Boolean));
  e.append(act);
  return e;
}
const wa = (x, msg) => abrirWa(x.tel, msg, U.toast);
// quanto falta receber, em reais (conta em centavos)
const falta = x => reais(Math.max(0, centavos(x.valor) - centavos(x.pago)));

async function salvar(x, patch, msg) {
  if (!C.isAdmin) return U.toast("Depois da reserva, só a Luciana e o Adriano mudam a beca.");
  try {
    await FS.updateDoc(FS.doc(db, "becas", x.id), Object.assign(patch, { atualizadoEm: new Date().toISOString() }));
    espelhar(C, "avulso", x.id, Object.assign({}, x, patch));
    U.toast(msg);
  } catch (e) {
    C.handleErr(e);
  }
}

function devolver(x) {
  sheet("Devolução · " + title(x.cliente), (p, close) => {
    p.append(
      el(
        "p",
        "hint",
        `${totBecas(x)} beca${totBecas(x) !== 1 ? "s" : ""} · ${[
          ...BECAS.filter(([k]) => n0((x.becasQtd || {})[k])).map(([k, t]) => `${x.becasQtd[k]} ${t.toLowerCase()}`),
          ...Object.keys(x.faixasQtd || {})
            .filter(k => n0(x.faixasQtd[k]))
            .map(k => `${x.faixasQtd[k]} faixa ${nomeFaixa(k).toLowerCase()}`),
          ...Object.keys(x.capelosQtd || {})
            .filter(k => n0(x.capelosQtd[k]))
            .map(k => `${x.capelosQtd[k]} ${nomeCapelo(k).toLowerCase()}`)
        ].join(", ")}`
      )
    );
    const tudoL = el("label", "chk");
    const tudo = el("input");
    tudo.type = "checkbox";
    tudo.checked = true;
    tudoL.append(tudo, document.createTextNode(" Devolveu tudo, em bom estado"));
    p.append(tudoL);
    const falt = inp("", "ex.: 1 capelo, faixa manchada");
    const fb = field("O que faltou ou voltou com problema", falt);
    fb.hidden = true;
    p.append(fb);
    tudo.onchange = () => {
      fb.hidden = tudo.checked;
    };
    const pend = falta(x);
    const pg = el("label", "chk");
    const pgC = el("input");
    pgC.type = "checkbox";
    pg.append(pgC, document.createTextNode(` Recebeu o que faltava (${brl(pend)})`));
    if (pend) p.append(pg);
    p.append(botoes(close, "Confirmar devolução"));
    p.addEventListener("submit", ev => {
      ev.preventDefault();
      close();
      const patch = { status: "devolvido", devolvidoEm: U.todayStr(), faltou: tudo.checked ? "" : falt.value.trim() || "a conferir" };
      if (pgC.checked) patch.pago = lerReais(x.valor);
      salvar(x, patch, tudo.checked ? "Devolvido ✅" : "Devolvido com pendência");
    });
  });
}
// Estoque: becas, tamanhos (com "menos longa"), faixas e capelos; ao lado, o que está separado no dia escolhido
// (23/11/2026: por dia; hoje, se não escolher). motivo = o aviso de quem chegou aqui por falta de estoque.
export function openEstoque(dia, motivo) {
  const d = dia || U.todayStr();
  abrirEstoqueBecas(C, emUso(d), render, { dia: d, motivo, trocarDia: nd => openEstoque(nd, motivo) });
}
export function form(x, pre) {
  pre = pre || {};
  sheet(x ? "Editar aluguel" : "Novo aluguel de becas", (p, close) => {
    const cli = inp(x ? x.cliente : pre.cliente || "", "nome de quem aluga");
    cli.required = true;
    const tel = inp(x ? x.tel : "", "(21) 9…", 30);
    tel.inputMode = "tel";
    const r1 = el("div", "row2");
    r1.append(field("Cliente", cli), field("WhatsApp", tel));
    p.append(r1);
    const tipo = el("select");
    [
      ["outro", "Outro evento"],
      ["nosso", "Nosso evento (Z7)"]
    ].forEach(([v, t]) => {
      const o = el("option", null, t);
      o.value = v;
      tipo.append(o);
    });
    tipo.value = x ? x.tipoEvento || "outro" : pre.tipoEvento || "outro";
    const ev = inp(x ? x.evento : pre.evento || "", "ex.: Colação Colégio Alfa, Igreja X");
    const dl = el("datalist");
    dl.id = "bcEv" + Date.now();
    ev.setAttribute("list", dl.id);
    if (C.pode("colegios"))
      FS.getDocs(C.carteira("instituicoes", FS.where("etapa", "==", "FECHADO"), FS.limit(300)))
        .then(s =>
          s.docs
            .filter(d => d.data().etapa === "FECHADO")
            .forEach(d => {
              const o = el("option");
              o.value = title(d.data().nome);
              dl.append(o);
            })
        )
        .catch(e => avisoErro(e, "listar os colégios"));
    const r2 = el("div", "row2");
    r2.append(field("Tipo", tipo), field("Evento / local", ev));
    p.append(r2, dl);
    const dEv = el("input");
    dEv.type = "date";
    dEv.value = x ? x.dataEvento || "" : pre.dataEvento || "";
    const ret = el("input");
    ret.type = "date";
    ret.required = true;
    ret.value = x ? x.retirada || "" : pre.retirada || "";
    const retH = el("input");
    retH.type = "time";
    retH.step = 900;
    retH.value = x ? x.retiradaHora || "" : "";
    const dev = el("input");
    dev.type = "date";
    dev.required = true;
    dev.value = x ? x.devolucao || "" : "";
    const r3 = el("div", "row2");
    r3.append(field("Data do evento", dEv), field("Horário da retirada", retH));
    const r4 = el("div", "row2");
    r4.append(field("Retirada", ret), field("Devolução", dev));
    p.append(
      r3,
      ligarDatas(dEv, ret, dev, x, () => checa()),
      r4
    );
    // Quantidade por tipo de beca e por cor de faixa
    const grade = (titulo, tipos, atual, sufixo) => {
      const f = el("div", "field");
      f.append(el("label", null, titulo));
      const g = gradeQtd(tipos, atual, { rotulo: (k, t) => t + sufixo, aoMudar: () => checa() });
      f.append(g.box);
      p.append(f);
      return g.ins;
    };
    const mGrade = p.children.length;
    const qB = grade("Becas", BECAS, x ? x.becasQtd || (x.qtd ? { tradPreta: x.qtd } : {}) : pre.becasQtd, "");
    const qF = grade("Faixas", FAIXAS, x ? x.faixasQtd : pre.faixasQtd, " (faixa)");
    const qC = grade(
      "Capelos",
      CAPELOS,
      x ? x.capelosQtd || (x.itens && x.itens.capelo ? { capelo: totBecas(x) } : {}) : pre.capelosQtd,
      " (quantidade)"
    );
    p.append(el("p", "hint", "O jabor já vai com a beca. Capelo tem estoque próprio e pode ser alugado sozinho."));
    const valObj = ins => Object.fromEntries(ins.map(([k, q]) => [k, n0(q.value)]).filter(([, v]) => v));
    // Tamanhos: para cada tipo de beca escolhido, quantas de cada tamanho
    const atualT = porTipo(x ? x.tamanhosQtd : pre.tamanhosQtd);
    const blocoT = el("div");
    p.append(blocoT);
    const qT = BECAS.map(([tp, nm]) => {
      const f = el("div", "field");
      const lb = el("label");
      f.append(lb);
      const g = gradeQtd(TAMANHOS, atualT[tp], { rotulo: z => `${z} (${nm.toLowerCase()})`, aoMudar: () => checa() });
      f.append(g.box);
      const ins = g.ins;
      const total = qB.find(([k]) => k === tp)[1];
      const atualiza = () => {
        const b = n0(total.value),
          t = ins.reduce((a, [, q]) => a + n0(q.value), 0);
        f.hidden = !b && !t;
        lb.textContent = `Tamanhos · ${nm}: ${t} de ${b}${t === b && b ? " ✅" : t > b ? " ⚠️ passou" : ""}`;
      };
      [...ins.map(([, q]) => q), total].forEach(q => q.addEventListener("input", atualiza));
      atualiza();
      blocoT.append(f);
      return [tp, nm, ins];
    });
    if (x && x.tamanhos && !Object.keys(atualT).length) p.append(el("p", "hint", "Anotado antes: " + x.tamanhos));
    const val = inpReais(x ? x.valor : ""),
      pago = inpReais(x ? x.pago : ""),
      cau = inpReais(x ? x.caucao : "");
    // depois de registrado, só o admin muda valor e caução (o "já pago" a equipe só aumenta)
    if (x && !C.isAdmin) {
      val.disabled = true;
      cau.disabled = true;
    }
    const mValores = p.children.length;
    // (17/11/2026) entrada → falta pagar (conta sozinha) → valor total. A caução (depósito de garantia, que
    // volta na devolução) saiu da tela: quem já tinha continua vendo no cartão.
    const faltaPg = el("input");
    faltaPg.disabled = true;
    faltaPg.setAttribute("aria-label", "Falta pagar");
    const contaFalta = () => {
      const f = Math.max(0, lerReais(val.value) - lerReais(pago.value));
      faltaPg.value = lerReais(val.value) ? brl(f) : "";
    };
    [val, pago].forEach(i => i.addEventListener("input", contaFalta));
    contaFalta();
    const r6 = el("div", "row3");
    r6.append(field("Valor de entrada", pago), field("Falta pagar", faltaPg), field("Valor total", val));
    p.append(r6);
    const fp = el("select");
    [["", "forma de pagamento"], ...FORMAS.map(f => [f, f])].forEach(([v, t]) => {
      const o = el("option", null, t);
      o.value = v;
      fp.append(o);
    });
    fp.value = x ? x.formaPag || "" : "";
    p.append(field("Pagamento", fp));
    const obs = el("textarea");
    obs.rows = 2;
    obs.maxLength = 600;
    obs.value = x ? x.obs || "" : "";
    p.append(field("Observação", obs));
    const info = el("p", "notes");
    info.hidden = true;
    p.append(info);
    const err = el("p", "err");
    err.hidden = true;
    p.append(err);
    // Confere o estoque de cada tipo no período
    function faltas() {
      const dia = dEv.value || ret.value; // (23/11/2026) vale o dia do evento
      if (!dia) return [];
      const u = emUso(dia, x && x.id),
        E = estoque(),
        out = [];
      qB.forEach(([k, q]) => {
        const pede = n0(q.value);
        if (!pede) return;
        const tem = n0((E.becas || {})[k]),
          livre = tem - n0(u.becas[k]);
        if (pede > livre)
          out.push(
            `${BECAS.find(b => b[0] === k)[1]}: pediu ${pede}, livres ${Math.max(0, livre)}${tem ? "" : " (sem estoque cadastrado)"}`
          );
      });
      qF.forEach(([k, q]) => {
        const pede = n0(q.value);
        if (!pede) return;
        const tem = n0((E.faixas || {})[k]),
          livre = tem - n0(u.faixas[k]);
        if (pede > livre)
          out.push(
            `Faixa ${nomeFaixa(k).toLowerCase()}: pediu ${pede}, livres ${Math.max(0, livre)}${tem ? "" : " (sem estoque cadastrado)"}`
          );
      });
      qC.forEach(([k, q]) => {
        const pede = n0(q.value);
        if (!pede) return;
        const tem = n0((E.capelos || {})[k]),
          livre = tem - n0(u.capelos[k]);
        if (pede > livre)
          out.push(`${nomeCapelo(k)}: pediu ${pede}, livres ${Math.max(0, livre)}${tem ? "" : " (sem estoque cadastrado)"}`);
      });
      // tamanho só é conferido se o estoque de tamanhos foi preenchido
      const ET = porTipo(E.tamanhos);
      qT.forEach(([tp, nm, ins]) => {
        if (!somaObj(ET[tp] || {})) return;
        ins.forEach(([z, q]) => {
          const pede = n0(q.value);
          if (!pede) return;
          const livre = n0(ET[tp][z]) - n0((u.tamanhos[tp] || {})[z]);
          if (pede > livre) out.push(`${nm} ${z}: pediu ${pede}, livres ${Math.max(0, livre)}`);
        });
      });
      return out;
    }
    function checa() {
      if (!err || !info) return;
      err.hidden = true;
      p._ok = false;
      if (!(dEv.value || ret.value)) {
        info.hidden = true;
        return;
      }
      const f = faltas();
      info.textContent = f.length ? "⚠️ Falta no estoque nesse dia:\n" + f.join("\n") : "Estoque OK para esse dia ✅";
      info.hidden = false;
    }
    [ret, dev, dEv].forEach(i => i.addEventListener("change", checa));
    if (x) checa();
    // blocos numerados, no padrão do Cadastrar aluno (11/11/2026)
    {
      const ix = e => [...p.children].indexOf(e);
      emBlocos(p, [
        [ix(r1), ix(r3), "Cliente e evento"],
        [ix(r3), mGrade, "Datas", "retirada, evento e devolução"],
        [mGrade, mValores, "Becas, faixas e capelos", "quantidade e tamanhos"],
        [mValores, p.children.length, "Valores e pagamento"]
      ]);
    }
    const a = botoes(close, x ? "Salvar" : "Registrar aluguel");
    if (x && x.status !== "cancelado") {
      const cb = el("button", "btn btn-danger", "Cancelar aluguel");
      cb.type = "button";
      a.prepend(cb);
      cb.onclick = () => {
        if (!p._can) {
          p._can = true;
          cb.textContent = "Toque de novo";
          return;
        }
        close();
        salvar(x, { status: "cancelado" }, "Aluguel cancelado");
      };
    }
    p.append(a);
    p.addEventListener("submit", async ev2 => {
      ev2.preventDefault();
      if (x && !C.isAdmin && lerReais(pago.value) < (Number(x.pago) || 0)) {
        err.textContent = "O valor já pago não pode diminuir. Peça para um administrador corrigir.";
        err.hidden = false;
        return;
      }
      if (dev.value < ret.value) {
        err.textContent = "A devolução precisa ser depois da retirada.";
        err.hidden = false;
        return;
      }
      const becasQtd = valObj(qB),
        faixasQtd = valObj(qF),
        capelosQtd = valObj(qC),
        q = somaObj(becasQtd);
      if (!q && !somaObj(faixasQtd) && !somaObj(capelosQtd)) {
        err.textContent = "Coloque a quantidade de becas, faixas ou capelos.";
        err.hidden = false;
        return;
      }
      const tamanhosQtd = Object.fromEntries(qT.map(([tp, , ins]) => [tp, valObj(ins)]).filter(([, o]) => Object.keys(o).length));
      const passou = qT.find(([tp]) => somaObj(tamanhosQtd[tp] || {}) > n0(becasQtd[tp]));
      if (passou) {
        err.textContent = `${passou[1]}: os tamanhos somam ${somaObj(tamanhosQtd[passou[0]])}, mas são ${n0(becasQtd[passou[0]])}.`;
        err.hidden = false;
        return;
      }
      const nt = Object.keys(tamanhosQtd).length;
      const f = faltas();
      if (f.length && !p._ok) {
        p._ok = true;
        a.ok.textContent = "Registrar mesmo assim";
        err.textContent = "Não tem o suficiente no estoque: " + f.join("; ") + ". Toque de novo para registrar mesmo assim.";
        err.hidden = false;
        return;
      }
      const body = {
        cliente: cli.value.trim(),
        tel: tel.value.trim(),
        tipoEvento: tipo.value,
        evento: ev.value.trim(),
        dataEvento: dEv.value,
        retirada: ret.value,
        retiradaHora: retH.value,
        devolucao: dev.value,
        qtd: q,
        becasQtd,
        faixasQtd,
        capelosQtd,
        tamanhosQtd,
        tamanhos: nt ? textoTam(tamanhosQtd) : (x && x.tamanhos) || "",
        valor: lerReais(val.value),
        pago: lerReais(pago.value),
        caucao: lerReais(cau.value),
        formaPag: fp.value,
        obs: obs.value.trim(),
        atualizadoEm: new Date().toISOString()
      };
      try {
        if (x) {
          await FS.updateDoc(FS.doc(db, "becas", x.id), body);
          espelhar(C, "avulso", x.id, Object.assign({}, x, body));
        } else {
          const novo = Object.assign(body, {
            status: "reservado",
            criadoEm: new Date().toISOString(),
            por: C.me || "",
            porEmail: C.email || "",
            respEmail: C.email || "" // o aluguel fica com quem registrou (cada um vê os seus)
          });
          const ref = await FS.addDoc(col, novo);
          espelhar(C, "avulso", ref.id, novo);
        }
        close();
        U.toast(x ? "Aluguel salvo" : `Aluguel registrado: retirada ${U.fmtDate(ret.value)}`);
      } catch (e) {
        C.handleErr(e);
      }
    });
    setTimeout(() => cli.focus(), 30);
  });
}
// Relatório para reunião: o que está fora, atrasado e reservado, com o que falta receber
function relatorioBecas() {
  const hoje = U.todayStr();
  const fora = lista.filter(x => x.status === "retirado"),
    atr = lista.filter(x => atrasada(x, hoje)),
    prox = lista.filter(x => x.status === "reservado");
  const est = somaObj(estoque().becas);
  const aRec = reais(lista.filter(ativo).reduce((s, x) => s + centavos(falta(x)), 0));
  const cols = ["Cliente", "Telefone", "Evento", "Becas", "Retirada", "Devolução", "Falta receber"];
  const linha = x => [
    title(x.cliente),
    contatoRel(x.tel, x.email),
    [x.evento, x.dataEvento && U.fmtDate(x.dataEvento)].filter(Boolean).join(" · "),
    totBecas(x),
    x.retirada ? U.fmtDate(x.retirada) + (x.retiradaHora ? " " + x.retiradaHora : "") : "",
    x.devolucao ? U.fmtDate(x.devolucao) : "",
    centavos(falta(x)) ? brl(falta(x)) : "—"
  ];
  const ord = (arr, k) => arr.slice().sort((a, b) => (a[k] || "").localeCompare(b[k] || ""));
  return {
    titulo: "Aluguel de becas",
    secoes: [
      {
        titulo: "Resumo",
        kpis: [
          ["Becas fora agora", `${fora.reduce((s, x) => s + totBecas(x), 0) + foraColegios()}${est ? " de " + est : ""}`],
          ["Reservas", prox.length],
          ["Devoluções atrasadas", atr.length],
          ["A receber", brl(aRec)]
        ]
      },
      { titulo: "Devoluções atrasadas", tabela: { cols, linhas: ord(atr, "devolucao").map(linha) }, vazio: "Nenhuma devolução atrasada." },
      { titulo: "Fora do estúdio", tabela: { cols, linhas: ord(fora, "devolucao").map(linha) }, vazio: "Nenhuma beca fora agora." },
      { titulo: "Reservados", tabela: { cols, linhas: ord(prox, "retirada").map(linha) }, vazio: "Nenhuma reserva." }
    ]
  };
}
