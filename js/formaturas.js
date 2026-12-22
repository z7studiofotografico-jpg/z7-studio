// Card Formaturas: tudo dos colégios fechados, separado do PR.
//  - Cobranças: parcelas vencidas e do mês, de todas as turmas, numa lista só
//  - 🎓 Adesão (Kit 01) e 📘 Kits 02 a 05: resumo por colégio
//  - 📸 Depois das fotos: quem ainda não comprou, com a mensagem e a prévia para vender
//  - 📋 Kits e preços: tabela do contrato (antecipado) e preço depois das fotos
//  - Turmas: colégios fechados, com acesso à lista de formandos
// Quem não é administrador vê só as turmas dos colégios que fechou.
import { openTurma, atrasado, oferecerKit, abrirPrevia } from "./turma.js";
import { kitsPadrao, candidatosPosFoto, ehRepasse, anoDaTurma } from "./contrato.js";
import {
  ativo,
  brl,
  somar,
  recebido as recebidoDe,
  emAberto,
  pagasDe,
  nParcelas,
  quitado,
  vencDa,
  valorParcela,
  ehKit01,
  fimDoMes
} from "./regras.js";
import { el, title, avisoErro, sheet, botoes, clicavel } from "./ui.js";
import { editorPrecos } from "./precos.js";
import * as Ev from "./eventos.js";
import * as U from "./util.js";
import { botaoRelatorio } from "./relatorio.js";
import { siglaDe, contatoRel } from "./aluno-id.js";
import { pintarSeletor } from "./numeros-tela.js";
// (25/11/2026) a situação do aluno no relatório, a mesma do relatório para o diretor
const SIT_REL = { desistiu: "Desistiu", reprovou: "Reprovou", semkit: "Não comprou" };
const situacaoRel = f =>
  SIT_REL[f.status] || (quitado(f) ? "Quitado" : !pagasDe(f) ? "Não fez o 1º pagamento" : atrasado(f) ? "Atrasado" : "Em dia");
import { renderFechados } from "./formaturas-fechados.js";
import { linhaGenerica } from "./lista-compacta.js";
import { renderCobrancas as renderCobrancasVA, renderAlunosVA, colegioEscolhido } from "./va-cobrancas.js";
// Cobranças: só os lembretes de hoje da régua (3 dias antes, no dia, 3 e 10 dias depois) ou todas
let soHoje = true;
// Leitura sob demanda: ao abrir, só as parcelas que vencem até o fim do mês (campo proxVenc);
// a lista completa de formandos só é lida quando alguém abre as abas Adesão, Kits ou Turmas.
let C,
  FS,
  db,
  unsubs = [],
  forms = [],
  cobr = [],
  insts = [],
  aba = "todos",
  tudoCarregado = false,
  carregando = false,
  ofertas = [], // formandos só das turmas com fotos prontas (para o aviso), sem ler a coleção inteira
  erroFn = () => {};
const $ = id => document.getElementById(id);
const moeda = brl;

export function init(ctx) {
  C = ctx;
  FS = ctx.FS;
  db = ctx.db;
  Ev.init(ctx);
}
let prMod = null; // o motor do PR, usado nas abas Linha de Frente e Repasse
export function hide() {
  unsubs.forEach(u => u());
  unsubs = [];
  if (prMod) prMod.parar();
}

// Formaturas (Etapa 5): três abas. Linha de Frente e Repasse usam o mesmo fluxo de trabalho do PR, numa lista
// própria (formaturaAlunos); a Venda Antecipada é a venda antes das fotos (boleto), com o painel de cobrança.
let parte = "lf";
try {
  parte = localStorage.getItem("z7fmparte") || "lf";
} catch (_) {}
// Instituições → "Ver alunos" da Formatura: abre na Linha de Frente/Repasse (a Busca vê os dois), não na Venda Antecipada
export function irParte(k) {
  if (parte !== "va") return;
  parte = k;
  try {
    localStorage.setItem("z7fmparte", k);
  } catch (_) {}
}
export function show() {
  const v = $("viewFormaturas");
  v.innerHTML = "";
  hide();
  const head = el("div", "vhead");
  head.append(el("h2", null, "Formaturas"));
  const hb = el("div", "agact");
  hb.append(
    U.mkBtn("+ Aluno", "btn-primary btn-sm", () =>
      parte === "va"
        ? novoFormando()
        : import("./cadastro-aluno.js").then(m => m.abrirCadastroAluno(C, { modulo: "formatura" })).catch(e => C.handleErr(e))
    ),
    // (12/11/2026: o "Prévia e fotos" do topo saiu, como no PR: a prévia é feita na janela de cada aluno)
    U.mkBtn("📋 Kits e preços", "btn-sm", () => openKits()),
    U.mkBtn("💲 Preços mínimos", "btn-sm", () => Ev.openPrecos()),
    botaoRelatorio(
      () => (parte === "va" ? relatorioFormaturas() : import("./repasse.js").then(m => m.relatorioPR())),
      () => C.me
    )
  );
  if (C.isAdmin)
    hb.append(
      U.mkBtn("🔎 Conferir fotos", "btn-sm", () =>
        import("./conferir-fotos.js").then(m => m.abrirConferirFotos(C, "formaturaAlunos")).catch(e => C.handleErr(e))
      ),
      U.mkBtn("✏️ Mensagens", "btn-sm", () =>
        import("./formatura-mensagens.js").then(m => m.editarMensagensFormatura(C)).catch(e => C.handleErr(e))
      ),
      U.mkBtn("🔁 Virada", "btn-sm", () => import("./formatura-virada.js").then(m => m.abrirVirada(C)).catch(e => C.handleErr(e)))
    );
  head.append(hb);
  v.append(head);
  const aviso = el("div", "notice");
  aviso.hidden = true;
  v.append(aviso);
  if (C.isAdmin) import("./formatura-virada.js").then(m => m.avisoVirada(C, aviso)).catch(() => {});
  // abas: Linha de Frente {ano} · Repasse · Venda Antecipada (os anos acompanham as viradas feitas à mão)
  const segs = el("div", "segs segs3");
  segs.setAttribute("role", "tablist");
  const corpo = el("div");
  v.append(segs, corpo);
  const lfAno = new Date().getFullYear();
  [
    ["lf", "Linha de Frente " + lfAno, "turma de " + lfAno + " até a virada"],
    ["rep", "Repasse", "turmas até " + (lfAno - 1) + ", já viradas"],
    ["va", "Venda Antecipada", "antes das fotos · boleto e cobranças"]
  ].forEach(([k, t, sub]) => {
    const b = el("button", "seg");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(parte === k));
    b.append(el("b", null, t), el("small", null, sub));
    b.onclick = () => {
      if (parte === k) return;
      parte = k;
      try {
        localStorage.setItem("z7fmparte", k);
      } catch (_) {}
      show();
    };
    segs.append(b);
  });
  if (parte === "va") return mostrarVA(corpo);
  // Linha de Frente / Repasse: o mesmo motor do PR, na lista da formatura
  if (!C.pode("formaturas")) return corpo.append(el("div", "empty", "Sem acesso à Formatura."));
  import("./repasse.js")
    .then(m => {
      prMod = m;
      m.init(C);
      m.mostrarEm(corpo, parte);
    })
    .catch(e => C.handleErr(e));
}
// "🆘 Ajuda de vendas" no aluno da Venda Antecipada (sem telefone no texto para o Claude)
const ajuda = f =>
  U.mkBtn("🆘 Ajuda de vendas", "", () =>
    import("./ajuda-vendas.js").then(m => m.abrirAjuda(C, { card: "va", aluno: f.nome, colegio: f.instNome })).catch(e => C.handleErr(e))
  );
// Venda Antecipada: os contratos (kits e parcelas), com o painel de cobrança
function mostrarVA(v) {
  // qual WhatsApp usar nas cobranças: o da empresa (admin) ou os da própria pessoa (equipe)
  const nUse = el("p", "lnum");
  v.append(nUse);
  pintarSeletor(nUse, C, "cobranca");
  const sub = el("div", "chips");
  sub.id = "fmTurmas";
  sub.setAttribute("role", "tablist");
  escolheuTurmas = false;
  [
    ["lf", "Turmas deste ano"],
    ["rep", "Turmas anteriores"]
  ].forEach(([kk, t]) => {
    const b = el("button", "chip", t);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(seg === kk));
    b.dataset.seg = kk;
    b.onclick = () => {
      escolheuTurmas = true;
      seg = kk;
      try {
        localStorage.setItem("z7fmseg", kk);
      } catch (_) {}
      sub.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
      render();
    };
    sub.append(b);
  });
  v.append(sub);
  const k = el("div", "kpis");
  k.id = "fmKpis";
  v.append(k);
  const chips = el("div", "chips");
  chips.id = "fmChips";
  v.append(chips);
  const corpo = el("div");
  corpo.id = "fmCorpo";
  corpo.append(el("div", "empty", "Carregando…"));
  v.append(corpo);
  forms = [];
  cobr = [];
  insts = [];
  tudoCarregado = false;
  // (26/11/2026) abre em "Todos" (antes abria em Cobranças)
  aba = "todos";
  const erro = e => {
    avisoErro(e, "carregar as formaturas");
    if (e.code === "permission-denied") {
      corpo.innerHTML = "";
      corpo.append(el("div", "empty", "Cole as regras novas do Firebase para usar o card Formaturas."));
    }
  };
  const mapa = s => s.docs.map(d => Object.assign({ id: d.id }, d.data()));
  if (C.isAdmin)
    unsubs.push(
      FS.onSnapshot(
        FS.query(
          FS.collection(db, "formandos"),
          FS.where("proxVenc", ">", ""),
          FS.where("proxVenc", "<=", fimDoMes(U.todayStr())),
          FS.limit(3000)
        ),
        s => {
          cobr = mapa(s);
          render();
        },
        erro
      )
    );
  else
    unsubs.push(
      FS.onSnapshot(
        C.carteira("formandos"),
        s => {
          forms = mapa(s);
          cobr = forms.filter(f => f.proxVenc && f.proxVenc <= fimDoMes(U.todayStr()));
          tudoCarregado = true;
          render();
        },
        erro
      )
    );
  unsubs.push(
    FS.onSnapshot(
      C.carteira("instituicoes", FS.where("etapa", "==", "FECHADO"), FS.limit(500)),
      s => {
        insts = mapa(s).filter(i => i.etapa === "FECHADO");
        // (22/12/2026) janeiro: sem nenhuma turma do ano novo, abre nas anteriores (as parcelas delas continuam)
        if (!escolheuTurmas && seg === "lf" && insts.length && !minhasInsts().length) seg = "rep";
        // turma com fotos prontas: lê só os formandos dessas turmas, para o aviso de quem pode receber a oferta
        carregarOfertas();
        render();
      },
      erro
    )
  );
  erroFn = erro;
  carregarTudo();
}
// Formandos das turmas com fotos prontas (Linha de Frente), em grupos de 30 turmas por consulta
async function carregarOfertas() {
  if (!C.isAdmin) return; // a equipe já tem os próprios formandos (carteira)
  const ids = insts.filter(i => (i.contratoTurma || {}).fotosProntasEm && !ehRepasse(i, U.todayStr())).map(i => i.id);
  if (!ids.length) {
    ofertas = [];
    return;
  }
  try {
    const grupos = [];
    for (let i = 0; i < ids.length; i += 30) grupos.push(ids.slice(i, i + 30));
    const snaps = await Promise.all(grupos.map(g => FS.getDocs(FS.query(FS.collection(db, "formandos"), FS.where("instId", "in", g)))));
    ofertas = snaps.flatMap(sn => sn.docs.map(d => Object.assign({ id: d.id }, d.data())));
    render();
  } catch (e) {
    avisoErro(e, "ver quem pode receber a oferta");
  }
}
// Abas que precisam de todos os formandos: lê uma vez (sem ficar escutando a coleção inteira)
// e lê de novo quando alguém fecha uma turma, que é onde os formandos mudam.
async function carregarTudo(forcar) {
  if (!C.isAdmin || carregando || (tudoCarregado && !forcar)) return;
  carregando = true;
  try {
    const s = await FS.getDocs(FS.query(FS.collection(db, "formandos"), FS.limit(5000)));
    forms = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
    tudoCarregado = true;
    render();
  } catch (e) {
    erroFn(e);
  } finally {
    carregando = false;
  }
}
// Abre a turma com os kits do tipo de colégio e, ao fechar, atualiza os números
// (a sigla do ID dos alunos considera os outros colégios: iniciais repetidas usam o último nome inteiro)
const abrirTurma = (i, novo, extra) =>
  openTurma(
    C,
    i,
    Ev.produtos(i.tipo).filter(x => !x.formatura),
    () => carregarTudo(true),
    {
      novo: !!novo,
      sigla: siglaDe(
        i.nome,
        insts.filter(x => x.id !== i.id).map(x => x.sigla || siglaDe(x.nome))
      ),
      ...extra
    }
  );
// editar um aluno direto do card: abre a turma dele já no formulário de editar
const editarFormando = f => {
  const i = insts.find(x => x.id === f.instId);
  if (i) abrirTurma(i, false, { editarCodigo: f.codigo, editarId: f.id });
  else U.toast("Abra a turma do colégio para editar este aluno.");
};

// ➕ Cadastrar aluno → Venda antecipada: abre a turma do colégio já no cadastro do aluno (kit e parcelas)
export function abrirVendaAntecipada(ctx, inst, dados) {
  if (!C) init(ctx);
  if (!inst || inst.etapa !== "FECHADO")
    return U.toast("Venda antecipada: o colégio precisa estar fechado (com a tabela de kits) em Instituições.");
  openTurma(
    C,
    inst,
    Ev.produtos(inst.tipo).filter(x => !x.formatura),
    () => (insts.length ? carregarTudo(true) : null),
    {
      novo: true,
      dados,
      sigla: inst.sigla || siglaDe(inst.nome, [])
    }
  );
}
// Venda Antecipada: turmas deste ano ou turmas de anos anteriores (oferecer kit a quem ficou só com o Kit 01)
let seg = (() => {
  try {
    return localStorage.getItem("z7fmseg") || "lf";
  } catch (_) {
    return "lf";
  }
})();
let escolheuTurmas = false; // a pessoa tocou em "Turmas deste ano" ou "Turmas anteriores" nesta visita
const noSeg = i => (seg === "rep") === ehRepasse(i, U.todayStr());
// (22/12/2026) quantos atrasados há em cada grupo de turmas: na virada do ano, as cobranças das turmas do ano que
// acabou passam para "Turmas anteriores" e não podem ficar escondidas
function pintarTurmas() {
  const anteriores = new Set(insts.filter(i => ehRepasse(i, U.todayStr())).map(i => i.id));
  const atr = cobr.filter(f => ativo(f) && (C.isAdmin || f.respEmail === C.email) && atrasado(f));
  document.querySelectorAll("#fmTurmas button").forEach(b => {
    const n = atr.filter(f => anteriores.has(f.instId) === (b.dataset.seg === "rep")).length;
    b.setAttribute("aria-selected", String(seg === b.dataset.seg));
    const velho = b.querySelector(".n");
    if (velho) velho.remove();
    if (n) b.append(" ", el("span", "n", `⚠️ ${n} atrasado${n > 1 ? "s" : ""}`));
  });
}
// "+ Aluno" direto no card: escolhe a turma e já abre o cadastro
function novoFormando() {
  const lista = (C.isAdmin ? insts : insts.filter(i => C.ehMeu(i)))
    .slice()
    .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
  if (!lista.length) return U.toast("Nenhum colégio fechado ainda. Feche o colégio em Instituições para criar a turma.");
  if (lista.length === 1) return abrirTurma(lista[0], true);
  sheet("Incluir aluno", (p, close) => {
    const s0 = el("select");
    lista.forEach(i => {
      const o = el("option", null, title(i.nome) + (ehRepasse(i, U.todayStr()) ? ` (Repasse ${anoDaTurma(i)})` : ""));
      o.value = i.id;
      s0.append(o);
    });
    const f = el("div", "field");
    const l = el("label", null, "Turma (colégio)");
    s0.id = "fmNovoTurma";
    l.htmlFor = s0.id;
    f.append(l, s0);
    p.append(f);
    p.append(botoes(close, "Continuar"));
    p.addEventListener("submit", ev => {
      ev.preventDefault();
      close();
      abrirTurma(
        lista.find(i => i.id === s0.value),
        true
      );
    });
  });
}
// Só as turmas que a pessoa pode ver, do bloco escolhido
function minhasInsts() {
  return (C.isAdmin ? insts : insts.filter(i => C.ehMeu(i))).filter(noSeg);
}
function meusForms(lista) {
  const ids = new Set(minhasInsts().map(i => i.id)),
    todas = new Set(insts.map(i => i.id));
  return (lista || forms).filter(
    f => ativo(f) && (C.isAdmin || f.respEmail === C.email) && (ids.has(f.instId) || (seg === "lf" && !todas.has(f.instId)))
  );
}

function render() {
  const k = $("fmKpis"),
    chips = $("fmChips"),
    corpo = $("fmCorpo");
  if (!k) return;
  pintarTurmas();
  const fs = meusForms(),
    cf = meusForms(cobr);
  const col = fs.filter(ehKit01),
    alb = fs.filter(f => !ehKit01(f));
  const atr = cf.filter(atrasado),
    aVencer = cf.filter(f => !atrasado(f));
  const doMes = somar(cf.map(f => valorParcela(f, pagasDe(f) + 1)));
  k.innerHTML = "";
  const kp = [
    ["Parcelas atrasadas", String(atr.length)],
    ["Vencem até o fim do mês", String(aVencer.length)],
    ["Para receber neste mês", moeda(doMes)]
  ];
  if (tudoCarregado)
    kp.push(["🎓 Adesão a receber", moeda(somar(col.map(emAberto)))], ["📘 Kits a receber", moeda(somar(alb.map(emAberto)))]);
  const destino = ["cobrancas", "cobrancas", "cobrancas", "adesao", "album"];
  kp.forEach(([t, v], i) => {
    const c = el("div", "kpi" + (i === 0 && atr.length ? " late" : ""));
    c.append(el("small", null, t), el("b", null, v));
    // o número leva para a lista dele
    clicavel(c, () => {
      aba = destino[i];
      render();
    });
    k.append(c);
  });
  const cob = cobrancas(cf);
  chips.innerHTML = "";
  [
    // (23/11/2026) todos os alunos do colégio, numa lista só, em primeiro
    ["todos", "👥 Todos", tudoCarregado ? fs.length : ""],
    // (26/11/2026) Todos → Em dia → Cobranças (os em atraso)
    ["emdia", "✅ Em dia", tudoCarregado ? fs.filter(f => !atrasado(f)).length : ""],
    ["cobrancas", "Cobranças", cob.length],
    ["adesao", "🎓 Adesão (Kit 01)", tudoCarregado ? col.length : ""],
    ["album", "📘 Kits 02 a 05", tudoCarregado ? alb.length : ""],
    [
      "posfoto",
      seg === "rep" ? "🔁 Oferecer no repasse" : "📸 Depois das fotos",
      tudoCarregado || (seg === "lf" && ofertas.length) ? semKit().length : ""
    ],
    ["turmas", "🏫 Colégios fechados", minhasInsts().length]
  ].forEach(([kk, t, n]) => {
    const b = el("button", "chip", t);
    b.type = "button";
    b.setAttribute("aria-pressed", String(aba === kk));
    if (n !== "") b.append(el("span", "n", String(n)));
    b.onclick = () => {
      aba = kk;
      if (kk !== "cobrancas") carregarTudo();
      render();
    };
    chips.append(b);
  });
  corpo.innerHTML = "";
  if (aba !== "cobrancas" && !tudoCarregado) {
    corpo.append(el("div", "empty", "Carregando…"));
    return;
  }
  if (aba === "cobrancas") renderCobrancas(corpo, cob);
  else if (aba === "turmas") renderTurmas(corpo);
  else if (aba === "posfoto") renderPosFoto(corpo);
  else renderContrato(corpo, aba);
  if (aba !== "posfoto" && seg === "lf") avisoOferta(corpo);
}

// Parcelas atrasadas e as que vencem até o fim do mês
function cobrancas(fs) {
  const fim = fimDoMes(U.todayStr());
  return fs
    .filter(f => !quitado(f) && !f.aDefinir && f.primeiroVenc && vencDa(f, pagasDe(f) + 1) <= fim)
    .map(f => ({ f, venc: vencDa(f, pagasDe(f) + 1) }))
    .sort((a, b) => a.venc.localeCompare(b.venc) || (a.f.nome || "").localeCompare(b.f.nome || ""));
}
function renderCobrancas(corpo, cob) {
  renderCobrancasVA(corpo, cob, { C, soHoje, mudarHoje: v => ((soHoje = v), render()), insts, abrirTurma, editar: editarFormando, ajuda });
}

function resumoInst(i, lst) {
  return {
    n: lst.length,
    vend: somar(lst.map(f => f.valor)),
    rec: somar(lst.map(recebidoDe)),
    aberto: somar(lst.map(emAberto)),
    atr: lst.filter(atrasado).length
  };
}
// Adesão (Kit 01) e Kits 02 a 05: uma linha por aluno, com busca e colégio (o mesmo desenho das Cobranças)
function renderContrato(corpo, tipo) {
  const adesao = tipo === "adesao",
    emdia = tipo === "emdia",
    todos = tipo === "todos" || emdia;
  corpo.append(
    el(
      "p",
      "hint",
      emdia
        ? "Alunos em dia: sem parcela atrasada (inclui quem já quitou). Os atrasados estão em Cobranças."
        : todos
          ? "Todos os alunos dos colégios, com o kit (adesão ou kits 02 a 05) e as parcelas de cada um."
          : adesao
            ? "Kit 01 (beca + canudo) é a adesão da formatura. A comissão é sobre cada parcela paga (taxa em Ajustes)."
            : "Kits 02 a 05 do contrato (e outros kits). Preços em “📋 Kits e preços”."
    )
  );
  const ids = new Set(minhasInsts().map(i => i.id));
  const fs = meusForms().filter(
    f => ids.has(f.instId) && ativo(f) && (!emdia || !atrasado(f)) && (todos || (adesao ? ehKit01(f) : !ehKit01(f)))
  );
  renderAlunosVA(corpo, fs, { C, insts, abrirTurma, editar: editarFormando, ajuda }, tipo);
}
function renderTurmas(corpo) {
  const lst = minhasInsts();
  if (!lst.length) {
    const e = el("div", "empty");
    e.append(
      el("strong", null, "Nenhum colégio fechado ainda"),
      el("span", null, "Quando uma instituição vira FECHADO, a turma aparece aqui.")
    );
    corpo.append(e);
    return;
  }
  // lista compacta dos colégios fechados; tocar abre a janela (Resumo · Alunos · Datas)
  renderFechados(corpo, {
    C,
    insts: lst,
    formsDe: i => meusForms().filter(f => f.instId === i.id),
    resumo: resumoInst,
    card: cartaoTurma,
    abrirTurma
  });
}
// cartão da turma (Resumo da janela do colégio fechado)
function cartaoTurma(i, fs) {
  const r = resumoInst(i, fs);
  const e = el("article", "card" + (r.atr ? " late" : ""));
  const top = el("div", "card-top");
  top.append(el("h3", "name", title(i.nome)), el("span", "stage", `${r.n} aluno${r.n !== 1 ? "s" : ""}`));
  e.append(top);
  const meta = el("div", "meta");
  [
    `🎓 ${fs.filter(ehKit01).length} adesão`,
    `📘 ${fs.filter(f => !ehKit01(f)).length} kits`,
    C.nomeDe(i) ? "👤 " + U.first(C.nomeDe(i)) : "",
    i.fechadoEm ? "Fechado em " + U.fmtDate(i.fechadoEm) : ""
  ]
    .filter(Boolean)
    .forEach(t => meta.append(el("span", "tag", t)));
  e.append(meta);
  e.append(el("div", "fu" + (r.atr ? " late" : ""), `Vendido ${moeda(r.vend)} · recebido ${moeda(r.rec)} · em aberto ${moeda(r.aberto)}`));
  // datas da formatura e do dia de fotos (antes ficavam no cartão da instituição)
  ["fotos", ...Ev.KINDS_FORMATURA].forEach(kk => {
    const l = Ev.linhaEvento(i, kk);
    if (l) e.append(l);
  });
  const act = el("div", "actions");
  act.append(
    U.mkBtn("👥 Alunos e parcelas", "btn-primary", () => abrirTurma(i)),
    U.mkBtn("🎓 Formatura", "", () => Ev.openEvento(i, "formatura")),
    U.mkBtn("📸 Dia de fotos", "", () => Ev.openEvento(i, "fotos"))
  );
  // mais de uma formatura no colégio (outra turma, dia ou local)
  const outra = Ev.formaturasDe(i).length ? Ev.proxFormatura(i) : null;
  if (outra) act.append(U.mkBtn("🎓 + Outra formatura", "", () => Ev.openEvento(i, outra)));
  e.append(act);
  return e;
}

// ---------- venda depois das fotos ----------
// Quem tem só o Kit 01, nas turmas com as fotos prontas (o Adriano ou a Luciana marcam em "📅 Contrato da turma")
// No Repasse: quem ficou só com o Kit 01 nas turmas de anos anteriores (não precisa marcar fotos prontas)
function semKit() {
  const out = [];
  insts.filter(noSeg).forEach(i => {
    if (seg === "lf" && !(i.contratoTurma || {}).fotosProntasEm) return;
    // admin sem a lista completa carregada usa só as turmas com oferta (Linha de Frente)
    const fonte = C.isAdmin && !tudoCarregado ? ofertas : forms;
    const daTurma = fonte.filter(f => f.instId === i.id && (C.isAdmin || f.respEmail === C.email));
    candidatosPosFoto(daTurma).forEach(f => out.push(f));
  });
  return out;
}
// Aviso no topo: "Pode oferecer para N alunos do Colégio X"
function avisoOferta(corpo) {
  if (C.isAdmin ? !tudoCarregado && !ofertas.length : !tudoCarregado) return;
  const porInst = {};
  semKit().forEach(f => {
    porInst[f.instId] = (porInst[f.instId] || 0) + 1;
  });
  Object.entries(porInst).forEach(([id, n]) => {
    const i = insts.find(x => x.id === id) || {};
    const b = el("div", "wait");
    b.append(
      document.createTextNode(`📸 Fotos prontas: pode oferecer os kits para ${n} aluno${n > 1 ? "s" : ""} do ${title(i.nome || "")}. `)
    );
    b.append(
      U.mkBtn("Ver quem", "btn-sm", () => {
        aba = "posfoto";
        render();
      })
    );
    corpo.prepend(b);
  });
}
function renderPosFoto(corpo) {
  corpo.append(
    el(
      "p",
      "hint",
      seg === "rep"
        ? "Repasse: quem ficou só com o Kit 01 nas turmas de anos anteriores. Mande a prévia e os kits no preço de repasse. Quando comprar, toque em “Abrir turma” → 🛒 Comprou kit."
        : "Quem tem só o Kit 01, nas turmas com as fotos prontas: mande a prévia e os kits no preço depois das fotos. Quando comprar, toque em “Abrir turma” → 🛒 Comprou kit."
    )
  );
  const lst = semKit().sort((a, b) => (a.instNome || "").localeCompare(b.instNome || "") || (a.nome || "").localeCompare(b.nome || ""));
  if (!lst.length) {
    const e = el("div", "empty");
    e.append(
      el("strong", null, "Ninguém para oferecer agora"),
      el(
        "span",
        null,
        seg === "rep"
          ? "Aqui aparecem os alunos de turmas de anos anteriores que ficaram só com o Kit 01."
          : "Quando as fotos de uma turma ficarem prontas, marque em Turmas → Alunos → 📅 Contrato da turma → 📸 Fotos prontas."
      )
    );
    corpo.append(e);
    return;
  }
  // uma linha por aluno (o desenho de todas as listas); tocar abre o cartão com os botões
  const g = el("div", "lc-lista");
  lst.forEach(f => {
    const inst = insts.find(i => i.id === f.instId) || { id: f.instId, nome: f.instNome };
    const pr = (inst.contratoTurma || {}).fotosProntasEm;
    const selo = seg === "rep" ? "REPASSE " + anoDaTurma(inst) : pr ? "FOTOS PRONTAS" : "OFERECER";
    g.append(
      linhaGenerica({
        id: "pos-" + f.id,
        cor: "amarelo",
        idAluno: f.codigo,
        titulo: title(f.nome),
        sub: [title(f.instNome), f.sala || f.serie, (f.kit || "Kit 01").split(" · ")[0]].filter(Boolean).join(" · "),
        passo: pr ? "fotos prontas em " + U.fmtDate(pr) : "",
        selo,
        card: () => cartaoPos(f, inst)
      })
    );
  });
  corpo.append(g);
}
function cartaoPos(f, inst) {
  {
    const e = el("article", "card today");
    const meta = el("div", "meta");
    [title(f.instNome), f.kit || "Kit 01", f.serie, f.tel].filter(Boolean).forEach(t => meta.append(el("span", "tag", t)));
    e.append(meta);
    const act = el("div", "actions");
    if (f.tel) act.append(U.mkBtn("💬 Oferecer kit", "btn-primary", () => oferecerKit(C, inst, f)));
    act.append(U.mkBtn("🖼️ Prévia", "", () => abrirPrevia(C, inst, f)));
    if (insts.find(i => i.id === f.instId)) act.append(U.mkBtn("Abrir turma", "", () => abrirTurma(inst)));
    e.append(act);
    return e;
  }
}

// ---------- tabela de kits (contrato) ----------
// Três preços por kit (editor em js/precos.js, o mesmo da tabela da turma)
function openKits() {
  const kits = kitsPadrao(C.P);
  sheet("Kits e preços (tabela padrão)", (p, close) => {
    p.append(
      el(
        "p",
        "hint",
        "Tabela padrão para todas as turmas (cada turma pode ter a sua em Alunos → 📋 Kits desta turma). Antecipado = preço do contrato, até o dia da formatura. Depois das fotos = valor a mais para quem tem só o Kit 01. Repasse = preço para quem ficou só com o Kit 01 em turmas de anos anteriores. Deixe em branco o que não é oferecido."
      )
    );
    const ed = editorPrecos(p, kits, { bloqueado: !C.isAdmin });
    const a = botoes(close, "Salvar tabela");
    if (!C.isAdmin) a.ok.hidden = true;
    p.append(a);
    p.addEventListener("submit", async ev => {
      ev.preventDefault();
      if (!C.isAdmin) return;
      const nova = ed.ler();
      try {
        await FS.setDoc(FS.doc(db, "config", "app"), { kitsFormatura: nova }, { merge: true });
        C.P.kitsFormatura = nova;
        close();
        U.toast("Tabela de kits salva");
      } catch (e) {
        C.handleErr(e);
      }
    });
  });
}

const becaDe = f =>
  String(f.beca || "")
    .trim()
    .toUpperCase();
const ORDEM_BECA = ["PP", "P", "M", "G", "GG", "XG", "XGG", "EXG", "EXGG"];
const ordemBeca = t => {
  const i = ORDEM_BECA.indexOf(String(t).replace(/\d+$/, ""));
  return i < 0 ? 99 : i;
};
// Relatório para reunião: números das turmas do bloco escolhido e as cobranças em atraso
async function relatorioFormaturas() {
  await carregarTudo();
  // (26/11/2026) com um colégio escolhido na lista, o relatório sai só dele (para levar ao diretor)
  const col = colegioEscolhido();
  const doCol = f => !col || (f.instNome || "?") === col;
  const fs = meusForms().filter(doCol),
    cf = meusForms(cobr).filter(doCol);
  const turmas = minhasInsts().filter(i => !col || i.nome === col || fs.some(f => f.instId === i.id));
  const tot = resumoInst(null, fs);
  const linhas = turmas
    .map(i => [
      i,
      resumoInst(
        i,
        fs.filter(f => f.instId === i.id)
      )
    ])
    .sort((a, b) => b[1].vend - a[1].vend)
    .map(([i, r]) => [title(i.nome), r.n, moeda(r.vend), moeda(r.rec), moeda(r.aberto), r.atr || ""]);
  const atr = cobrancas(cf).filter(({ f }) => atrasado(f));
  return {
    titulo: col ? "Formatura · " + title(col) : "Formaturas",
    subtitulo: seg === "rep" ? "Repasse (turmas de anos anteriores)" : "Linha de Frente (turmas deste ano)",
    secoes: [
      {
        titulo: "Resumo",
        kpis: [
          ["Turmas", turmas.length],
          ["Alunos com kit", tot.n],
          ["Vendido", moeda(tot.vend)],
          ["Recebido", moeda(tot.rec)],
          ["A receber", moeda(tot.aberto)],
          ["Parcelas atrasadas", atr.length]
        ]
      },
      {
        titulo: "Por turma",
        tabela: { cols: ["Colégio", "Kits", "Vendido", "Recebido", "Em aberto", "Atrasados"], linhas },
        vazio: "Nenhuma turma neste bloco."
      },
      // (23/11/2026) relatório completo: kits vendidos por tipo e todos os alunos (o que sai se escolhe na hora)
      {
        titulo: "Kits vendidos",
        tabela: {
          cols: ["Kit", "Alunos", "Vendido", "Recebido", "Em aberto"],
          linhas: Object.entries(
            fs.reduce((m, f) => {
              const k = f.kit || (ehKit01(f) ? "Kit 01" : "Kit");
              (m[k] = m[k] || []).push(f);
              return m;
            }, {})
          )
            .sort((a, b) => a[0].localeCompare(b[0], "pt-BR", { numeric: true }))
            .map(([k, l]) => [
              k,
              l.length,
              moeda(somar(l.map(f => f.valor))),
              moeda(somar(l.map(recebidoDe))),
              moeda(somar(l.map(emAberto)))
            ])
        },
        vazio: "Nenhum kit vendido."
      },
      // (26/11/2026) o tamanho da beca de cada aluno (na frente do ID): para separar e vestir no dia
      {
        titulo: "Becas por tamanho",
        tabela: {
          cols: ["Tamanho", "Alunos"],
          linhas: Object.entries(
            fs.reduce((m, f) => {
              const t = becaDe(f) || "Sem tamanho";
              m[t] = (m[t] || 0) + 1;
              return m;
            }, {})
          ).sort((a, b) => ordemBeca(a[0]) - ordemBeca(b[0]) || a[0].localeCompare(b[0]))
        },
        vazio: "Nenhum aluno."
      },
      {
        titulo: "Todos os alunos",
        tabela: {
          cols: ["Beca", "ID", "Aluno", "Colégio", "Turma", "WhatsApp", "Kit", "Valor", "Pago", "Em aberto", "Parcelas", "Situação"],
          linhas: fs
            .slice()
            .sort((a, b) => String(a.codigo || "~").localeCompare(String(b.codigo || "~"), "pt-BR", { numeric: true }))
            .map(f => [
              becaDe(f),
              f.codigo || "",
              title(f.nome),
              title(f.instNome),
              f.turma || [f.serie, f.sala].filter(Boolean).join(" "),
              contatoRel(f.tel, f.email),
              String(f.kit || (ehKit01(f) ? "Kit 01" : "Kit")).split(" · ")[0],
              moeda(f.valor),
              moeda(recebidoDe(f)),
              moeda(emAberto(f)),
              `${pagasDe(f)}/${nParcelas(f)}`,
              situacaoRel(f)
            ])
        },
        vazio: "Nenhum aluno."
      },
      // (26/11/2026) a mesma sequência das abas: Todos → Em dia → Cobranças em atraso
      {
        titulo: "Alunos em dia",
        tabela: {
          cols: ["Beca", "ID", "Aluno", "Colégio", "Turma", "WhatsApp", "Kit", "Pago", "Parcelas", "Situação"],
          linhas: fs
            .filter(f => !atrasado(f))
            .sort((a, b) => String(a.codigo || "~").localeCompare(String(b.codigo || "~"), "pt-BR", { numeric: true }))
            .map(f => [
              becaDe(f),
              f.codigo || "",
              title(f.nome),
              title(f.instNome),
              f.turma || [f.serie, f.sala].filter(Boolean).join(" "),
              contatoRel(f.tel, f.email),
              String(f.kit || (ehKit01(f) ? "Kit 01" : "Kit")).split(" · ")[0],
              moeda(recebidoDe(f)),
              `${pagasDe(f)}/${nParcelas(f)}`,
              situacaoRel(f)
            ])
        },
        vazio: "Nenhum aluno em dia."
      },
      {
        titulo: "Cobranças em atraso",
        tabela: {
          cols: ["Beca", "ID", "Aluno", "Colégio", "WhatsApp", "Kit", "Parcela", "Valor", "Venceu"],
          linhas: atr.map(({ f, venc }) => [
            becaDe(f),
            f.codigo || "",
            title(f.nome),
            title(f.instNome),
            contatoRel(f.tel, f.email),
            f.kit || (ehKit01(f) ? "Kit 01" : "Kit"),
            `${pagasDe(f) + 1}/${nParcelas(f)}`,
            moeda(valorParcela(f, pagasDe(f) + 1)),
            U.fmtDate(venc)
          ])
        },
        vazio: "Nenhuma parcela atrasada. 🎉"
      }
    ]
  };
}
