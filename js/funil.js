// Funil de vendas: leads do WhatsApp, mensagens prontas, follow-ups e venda.
// Antes ficava dentro do index.html; agora é um módulo como os outros.
import { buscarDoServidor } from "./funil-busca.js";
import { avisoErro, emPartes, norm, clicavel, emBlocos } from "./ui.js";
import { linhaGenerica } from "./lista-compacta.js";
import { campoReais, centavos, reais } from "./regras.js";
import { nextStep } from "./funil-mensagens.js";
import * as U from "./util.js";
import { botaoRelatorio, contar } from "./relatorio.js";
import { contatoRel } from "./aluno-id.js";
import { pintarSeletor } from "./numeros-tela.js";
import { darCodigoEnsaio, precisaCodigo } from "./ensaio-id.js";
import { registrarLote } from "./confirmar.js";
let C,
  leads = [],
  filter = "ABERTOS",
  editing = null;
const $ = id => document.getElementById(id);
// atalhos para as funções do app (vêm do index.html)
const money = v => U.money(v),
  num = v => U.num(v),
  digits = t => U.digits(t),
  first = n => U.first(n),
  todayStr = () => U.todayStr(),
  addDays = n => U.addDays(n),
  fmtDate = s => U.fmtDate(s),
  hhmm = i => U.hhmm(i),
  ds = d => U.ds(d),
  toast = m => U.toast(m),
  handleErr = e => C.handleErr(e),
  mkBtn = (a, b, c) => U.mkBtn(a, b, c),
  team = () => C.team();
let db;
const { updateDoc, addDoc, deleteDoc, doc, collection, onSnapshot } = {
  updateDoc: (...a) => C.FS.updateDoc(...a),
  addDoc: (...a) => C.FS.addDoc(...a),
  deleteDoc: (...a) => C.FS.deleteDoc(...a),
  doc: (...a) => C.FS.doc(...a),
  collection: (...a) => C.FS.collection(...a),
  onSnapshot: (...a) => C.FS.onSnapshot(...a)
};
// e-mail de quem tem esse nome na Equipe (o responsável fica guardado pelo e-mail, que não muda)
const emailDe = nome => {
  const e = Object.entries(C.usuarios || {}).find(([, u]) => u.nome === nome);
  return e ? e[0] : "";
};
export const getLeads = () => leads;
export function init(ctx) {
  C = ctx;
  db = ctx.db;
  fill($("fServ"), SERVS);
  fill($("fOrig"), ORIGS);
  fill($("fEtapa"), STAGES);
  ligar();
}
function fill(sel, arr) {
  sel.innerHTML = "";
  arr.forEach(v => {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = v;
    sel.appendChild(o);
  });
}
// Lista de responsáveis no formulário
function renderResp() {
  const sel = $("fResp"),
    cur = sel.value;
  sel.innerHTML = "";
  const o0 = document.createElement("option");
  o0.value = "";
  o0.textContent = "Ninguém";
  sel.appendChild(o0);
  const names = team();
  if (cur && !names.includes(cur)) names.push(cur);
  names.forEach(n => {
    const o = document.createElement("option");
    o.value = n;
    o.textContent = n;
    sel.appendChild(o);
  });
  sel.value = cur;
}
// Para a tela inicial: quantos contatos para hoje e atrasados
export function contagem() {
  const st = leads.map(status);
  return {
    late: st.filter(s => s === "late").length,
    today: st.filter(s => s === "today").length,
    abertos: leads.filter(l => OPEN.includes(l.etapa)).length
  };
}
export function parar() {
  if (unsubLeads) {
    unsubLeads();
    unsubLeads = null;
  }
  leads = [];
}
export function fecharForm() {
  closeForm();
}

const STAGES = ["NOVO LEAD", "QUALIFICADO", "PROPOSTA ENVIADA", "FOLLOW-UP", "FECHADO", "PERDIDO"];
const OPEN = ["NOVO LEAD", "QUALIFICADO", "PROPOSTA ENVIADA", "FOLLOW-UP"];
const SERVS = ["Formatura individual (estúdio)", "Formatura individual (externo)", "Turma", "Corporativo", "Retrato", "Outro"];
const ORIGS = ["Meta Ads", "Instagram", "WhatsApp", "Site", "Indicação", "Google", "Ex-cliente", "Instituição/Coordenação", "Outro"];

function status(l) {
  if (l.etapa === "FECHADO") return "won";
  if (!OPEN.includes(l.etapa) || !l.followup) return "none";
  const t = todayStr();
  return l.followup < t ? "late" : l.followup === t ? "today" : "later";
}
function lockInfo(l) {
  const a = l.atendendo;
  if (!a || !a.por || !a.desde) return null;
  const mins = (Date.now() - Date.parse(a.desde)) / 60000;
  if (!(mins >= 0 && mins <= 30)) return null;
  return { por: a.por, desde: a.desde, mine: a.por === C.me };
}

// ---------- gravação ----------
async function save(id, patch, msg) {
  try {
    patch.atualizadoEm = new Date().toISOString();
    await updateDoc(doc(db, "leads", id), patch);
    toast(msg || "Salvo");
  } catch (e) {
    handleErr(e);
  }
}
function claim(l) {
  if (!C.me) return;
  const li = lockInfo(l);
  if (li && li.mine) return;
  save(l.id, { atendendo: { por: C.me, desde: new Date().toISOString() } }, "O outro aparelho vai ver: " + C.me + " está respondendo");
}

function renderChips() {
  const c = $("chips");
  c.innerHTML = "";
  const counts = {
    ABERTOS: leads.filter(l => OPEN.includes(l.etapa)).length,
    TODOS: leads.length,
    MEUS: leads.filter(l => C.ehMeu(l) && OPEN.includes(l.etapa)).length
  };
  STAGES.forEach(s => (counts[s] = leads.filter(l => l.etapa === s).length));
  ["ABERTOS", "MEUS", ...STAGES, "TODOS"].forEach(k => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.setAttribute("aria-pressed", String(filter === k));
    b.textContent =
      k === "ABERTOS" ? "Em aberto" : k === "TODOS" ? "Todos" : k === "MEUS" ? "Só os meus" : k.charAt(0) + k.slice(1).toLowerCase();
    const n = document.createElement("span");
    n.className = "n";
    n.textContent = counts[k];
    b.appendChild(n);
    b.onclick = () => {
      filter = k;
      render();
    };
    c.appendChild(b);
  });
}
let statsLigados = false;
function renderStats() {
  // os números do topo levam para a lista deles (uma vez só)
  if (!statsLigados && $("sLate")) {
    statsLigados = true;
    [
      ["sLate", "ABERTOS"],
      ["sToday", "ABERTOS"],
      ["sOpen", "ABERTOS"],
      ["sWon", "FECHADO"]
    ].forEach(([id, k]) =>
      clicavel($(id).closest(".stat"), () => {
        filter = k;
        render();
      })
    );
  }
  const st = leads.map(status);
  const late = st.filter(s => s === "late").length,
    today = st.filter(s => s === "today").length;
  $("sLate").textContent = late;
  $("sToday").textContent = today;
  $("sOpen").textContent = leads.filter(l => OPEN.includes(l.etapa)).length;
  const ym = todayStr().slice(0, 7);
  // igual ao Dashboard: em centavos e sem as vendas da equipe que ainda estão "a conferir"
  const doMes = leads.filter(l => l.etapa === "FECHADO" && (l.fechadoEm || "").slice(0, 7) === ym),
    aConferir = doMes.filter(l => l.conferido === false).length;
  $("sWon").textContent = money(reais(doMes.filter(l => l.conferido !== false).reduce((a, l) => a + centavos(l.valor), 0)));
  $("sWon").title = aConferir ? `Mais ${aConferir} venda${aConferir > 1 ? "s" : ""} a conferir` : "";
  try {
    if ("setAppBadge" in navigator) {
      late + today ? navigator.setAppBadge(late + today) : navigator.clearAppBadge();
    }
  } catch (_) {}
}

// texto do próximo contato (no cartão e na linha da lista)
function textoFu(l, s) {
  if (OPEN.includes(l.etapa))
    return l.followup
      ? s === "late"
        ? "Atrasado desde " + fmtDate(l.followup)
        : s === "today"
          ? "Contato para hoje"
          : "Próximo contato: " + fmtDate(l.followup)
      : "Sem data de contato";
  return l.etapa === "FECHADO"
    ? "Fechado" + (l.fechadoEm ? " em " + fmtDate(l.fechadoEm) : "") + (l.conferido === false ? " · ⏳ a conferir" : "")
    : "Encerrado";
}
// uma linha por lead, no mesmo desenho da lista do PR; tocar abre o cartão completo embaixo
function linha(l) {
  const s = status(l);
  const cor = s === "won" ? "verde" : s === "late" ? "vermelho" : s === "today" ? "amarelo" : OPEN.includes(l.etapa) ? "cinza" : "fim";
  return linhaGenerica({
    id: l.id,
    cor,
    titulo: l.nome || "Sem nome",
    tags: [l.codigoEnsaio, l.automatico === "whatsapp" ? "📲 Auto" : ""].filter(Boolean),
    sub: [l.servico, l.origem, l.telefone, C.nomeDe(l) ? "👤 " + first(C.nomeDe(l)) : "", l.valor ? money(l.valor) : ""]
      .filter(Boolean)
      .join(" · "),
    passo: textoFu(l, s),
    passoCls: s === "late" || s === "today" ? s : "",
    selo: l.etapa,
    card: () => card(l)
  });
}
function card(l) {
  const s = status(l);
  const el = document.createElement("article");
  el.className = "card " + (["late", "today", "won"].includes(s) ? s : "");
  const top = document.createElement("div");
  top.className = "card-top";
  const h = document.createElement("h3");
  h.className = "name";
  h.textContent = l.nome || "Sem nome";
  const sg = document.createElement("span");
  sg.className = "stage";
  sg.textContent = l.etapa;
  top.append(h, sg);
  el.appendChild(top);

  const meta = document.createElement("div");
  meta.className = "meta";
  [
    [l.codigoEnsaio ? "🆔 " + l.codigoEnsaio : "", "id"],
    [C.nomeDe(l) ? "👤 " + first(C.nomeDe(l)) : "", ""],
    [l.servico, "svc"],
    [l.origem, ""],
    [l.valor ? money(l.valor) : "", ""],
    [l.tentativas ? l.tentativas + "º follow-up feito" : "", ""]
  ].forEach(([v, c]) => {
    if (v) {
      const t = document.createElement("span");
      t.className = "tag " + c;
      t.textContent = v;
      meta.appendChild(t);
    }
  });
  el.appendChild(meta);
  if (l.telefone) {
    const p = document.createElement("div");
    p.className = "phone";
    p.textContent = l.telefone;
    el.appendChild(p);
  }

  const fu = document.createElement("div");
  fu.className = "fu " + (s === "late" ? "late" : s === "today" ? "today" : l.followup ? "" : "none");
  fu.textContent = textoFu(l, s);
  el.appendChild(fu);
  if (l.notas) {
    const n = document.createElement("p");
    n.className = "notes";
    n.textContent = l.notas;
    el.appendChild(n);
  }
  if (l.ultimo && l.ultimo.em) {
    const u = document.createElement("div");
    u.className = "last";
    u.textContent =
      "Último contato: " + (first(l.ultimo.por) || "—") + " · " + fmtDate(ds(new Date(l.ultimo.em))) + " às " + hhmm(l.ultimo.em);
    el.appendChild(u);
  }

  const li = lockInfo(l);
  if (li) {
    const lk = document.createElement("div");
    lk.className = "lock " + (li.mine ? "mine" : "other");
    const t = document.createElement("span");
    t.textContent = li.mine
      ? "✋ Você está respondendo (desde " + hhmm(li.desde) + ")"
      : "⚠️ " + first(li.por) + " está respondendo desde " + hhmm(li.desde);
    lk.appendChild(t);
    if (li.mine) lk.appendChild(mkBtn("Liberar", "", () => save(l.id, { atendendo: null }, "Cartão liberado")));
    else
      lk.appendChild(
        mkBtn("Assumir mesmo assim", "", () => {
          if (!C.me) return;
          save(l.id, { atendendo: { por: C.me, desde: new Date().toISOString() } }, "Agora você está respondendo");
        })
      );
    el.appendChild(lk);
  }
  const blocked = li && !li.mine;

  const ns = nextStep(C, l);
  if (ns) {
    const box = document.createElement("div");
    box.className = "next";
    const sm = document.createElement("small");
    sm.textContent = "Próximo passo: " + ns.title;
    const msg = document.createElement("p");
    msg.textContent = ns.msg;
    if (blocked) {
      const w = document.createElement("p");
      w.className = "wait";
      w.textContent = "Espere " + first(li.por) + " terminar, ou toque em “Assumir mesmo assim”.";
      box.append(sm, msg, w);
    } else {
      const row = document.createElement("div");
      row.className = "row";
      const d = digits(l.telefone);
      if (d) {
        const a = document.createElement("a");
        a.className = "btn btn-sm btn-primary";
        a.href = "https://wa.me/" + d + "?text=" + encodeURIComponent(ns.msg);
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Abrir no WhatsApp";
        a.addEventListener("click", () => claim(l));
        row.appendChild(a);
      }
      row.appendChild(
        mkBtn("Copiar texto", "", async () => {
          claim(l);
          try {
            await navigator.clipboard.writeText(ns.msg);
            toast("Texto copiado");
          } catch (_) {
            const r = document.createRange();
            r.selectNodeContents(msg);
            const sel = getSelection();
            sel.removeAllRanges();
            sel.addRange(r);
            toast("Texto selecionado, copie com o dedo");
          }
        })
      );
      // (25/11/2026) o sinal é pelo link deste cliente (Pix ou cartão): quando ele paga, o lead fecha sozinho
      if (C.P.sinal && d && ["QUALIFICADO", "PROPOSTA ENVIADA", "FOLLOW-UP"].includes(l.etapa)) {
        // (03/12/2026) 💠 Pix · 📄 Boleto do sinal pelo Banco Inter, na hora; 💳 Cartão pelo link da InfinitePay
        const alvoSinal = () => ({
          col: "leads",
          id: l.id,
          nome: l.nome,
          tel: d,
          valor: C.P.sinal,
          desc: "Sinal do ensaio - " + (l.nome || ""),
          oque: "do sinal do ensaio",
          cpf: l.cpf,
          endereco: l.endereco,
          salvar: patch => save(l.id, patch, "Dados do pagamento anotados")
        });
        [
          ["💠 Pix", "pix"],
          ["📄 Boleto", "boleto"]
        ].forEach(([t, tipo]) => {
          const x = mkBtn(t, "btn-pagar", async () => {
            try {
              const { cobrarInter } = await import("./inter-cobrar.js");
              await cobrarInter(C, alvoSinal(), tipo);
            } catch (e) {
              handleErr(e);
            }
          });
          x.dataset.pagar = tipo;
          row.appendChild(x);
        });
        const b = mkBtn(`💳 Cartão (${money(C.P.sinal)})`, "btn-pagar", async () => {
          b.disabled = true;
          try {
            const { mandarLinkSinal } = await import("./sinal-link.js");
            await mandarLinkSinal(C, l, { tel: d, valor: C.P.sinal, salvar: (patch, msg) => save(l.id, patch, msg) });
          } catch (e) {
            handleErr(e);
          } finally {
            b.disabled = false;
          }
        });
        b.title = "Cria o link deste cliente: quando ele pagar, o lead vira Fechado sozinho";
        b.dataset.pagar = "cartao";
        row.appendChild(b);
      }
      if (ns.then)
        row.appendChild(
          mkBtn("Enviei ✓", "btn-ok", () => {
            const p = {
              etapa: ns.then.etapa,
              followup: ns.then.days < 0 ? "" : addDays(ns.then.days),
              atendendo: null,
              ultimo: { por: C.me || "—", em: new Date().toISOString() }
            };
            if (ns.then.count) p.tentativas = (l.tentativas || 0) + 1;
            if (!l.resp && C.me) {
              p.resp = C.me;
              p.respEmail = C.email || "";
            }
            save(l.id, p, p.etapa === "PERDIDO" ? "Lead encerrado" : "Próximo contato em " + fmtDate(p.followup));
          })
        );
      box.append(sm, msg, row);
    }
    el.appendChild(box);
  }

  const act = document.createElement("div");
  act.className = "actions";
  if (OPEN.includes(l.etapa) && !li) act.appendChild(mkBtn("✋ Estou respondendo", "", () => claim(l)));
  if (OPEN.includes(l.etapa)) {
    // (25/11/2026) venda registrada à mão só pelo Adriano e pela Luciana (dinheiro no estúdio); o resto fecha sozinho
    if (C.isAdmin) act.appendChild(mkBtn("Fechou", "btn-ok", () => openForm(l, { etapa: "FECHADO" })));
    act.appendChild(mkBtn("Remarcar +1d", "", () => save(l.id, { followup: addDays(1) }, "Remarcado para " + fmtDate(addDays(1)))));
    act.appendChild(mkBtn("Perdido", "", () => save(l.id, { etapa: "PERDIDO", followup: "", atendendo: null }, "Lead encerrado")));
  } else if (l.etapa === "PERDIDO") {
    act.appendChild(mkBtn("Reabrir", "", () => save(l.id, { etapa: "FOLLOW-UP", followup: todayStr(), tentativas: 0 }, "Lead reaberto")));
  }
  if (C.isAdmin && l.etapa === "FECHADO" && l.conferido === false)
    act.appendChild(mkBtn("✔ Conferir venda", "btn-ok", () => save(l.id, { conferido: true }, "Venda conferida: já conta no Dashboard")));
  if (C.isAdmin && l.etapa !== "PERDIDO") act.appendChild(mkBtn("📅 Marcar ensaio", "", () => marcarEnsaio(l)));
  act.appendChild(mkBtn("Editar", "", () => openForm(l)));
  act.appendChild(
    mkBtn("🆘 Ajuda de vendas", "", () =>
      import("./ajuda-vendas.js").then(m => m.abrirAjuda(C, { card: "funil", aluno: l.nome, contato: l.nome })).catch(e => C.handleErr(e))
    )
  );
  el.appendChild(act);
  return el;
}

// Abre a agenda já com o cliente do Funil preenchido
async function marcarEnsaio(l) {
  try {
    await C.abrirEnsaio({
      cliente: l.nome || "",
      tel: l.telefone || "",
      email: l.email || "",
      servico: l.servico || "",
      leadId: l.id,
      codigo: l.codigoEnsaio || "",
      valor: l.valor || "",
      sinalPago: l.etapa === "FECHADO"
    });
  } catch (e) {
    avisoErro(e, "abrir a agenda", toast);
  }
}
// Busca pelo nome no servidor, para achar também leads fechados ou perdidos há mais de 60 dias
const antigos = new Map();
let ultimaBusca = "",
  timerBusca = null;
function buscarNoServidor(q) {
  const nq = norm(q);
  // a equipe já tem todos os seus leads carregados: a busca no servidor (leads antigos de todos) é só do admin
  if (!C.isAdmin || nq.length < 3 || nq === ultimaBusca) return;
  clearTimeout(timerBusca);
  timerBusca = setTimeout(async () => {
    ultimaBusca = nq;
    try {
      const { query, where, limit, getDocs } = C.FS;
      const porPrefixo = p =>
        getDocs(query(collection(db, "leads"), where("nomeBusca", ">=", p), where("nomeBusca", "<=", p + "\uf8ff"), limit(20)));
      // at\u00e9 a atualiza\u00e7\u00e3o de dados v7 rodar, os leads antigos t\u00eam o nomeBusca em min\u00fasculas: procura dos dois jeitos
      const legado = (Number((C.P || {}).versaoDados) || 0) < 7;
      const res = await Promise.all([porPrefixo(nq), ...(legado ? [porPrefixo(nq.toLowerCase())] : [])]);
      let novos = 0;
      res
        .flatMap(s => s.docs)
        .forEach(d => {
          if (!antigos.has(d.id)) novos++;
          antigos.set(d.id, Object.assign({ id: d.id }, d.data()));
        });
      if (novos) render();
    } catch (e) {
      avisoErro(e, "buscar leads antigos");
    }
  }, 400);
}
export function render() {
  if (!$("list")) return;
  // qual WhatsApp usar: o da empresa (admin) ou os da própria pessoa (equipe)
  if (C) pintarSeletor($("funilNum"), C, "funil");
  renderChips();
  renderStats();
  const q = $("q").value.trim().toLowerCase();
  buscarNoServidor(q);
  // na busca entram também os leads antigos achados no servidor (a lista só carrega abertos + últimos 60 dias)
  const base = q ? leads.concat([...antigos.values()].filter(a => !leads.some(l => l.id === a.id))) : leads;
  // com busca, procura em todas as etapas (quem digita um nome quer achar a pessoa, esteja onde estiver)
  let arr = base.filter(l =>
    q || filter === "TODOS"
      ? true
      : filter === "ABERTOS"
        ? OPEN.includes(l.etapa)
        : filter === "MEUS"
          ? C.ehMeu(l) && OPEN.includes(l.etapa)
          : l.etapa === filter
  );
  if (q)
    arr = arr.filter(l => norm([l.codigoEnsaio, l.nome, l.telefone, l.notas, l.servico, l.origem, l.resp].join(" ")).includes(norm(q)));
  const rank = { late: 0, today: 1, later: 2, none: 3, won: 4 };
  arr.sort(
    (a, b) =>
      rank[status(a)] - rank[status(b)] ||
      ((a.followup || "9") < (b.followup || "9") ? -1 : (a.followup || "9") > (b.followup || "9") ? 1 : 0) ||
      ((b.criadoEm || "") > (a.criadoEm || "") ? 1 : -1)
  );
  const list = $("list");
  list.innerHTML = "";
  list.classList.add("lc-lista");
  if (!arr.length) {
    const e = document.createElement("div");
    e.className = "empty";
    e.style.gridColumn = "1/-1";
    const s = document.createElement("strong");
    s.textContent = leads.length ? "Nada nesta etapa" : "Nenhum lead ainda";
    const p = document.createElement("span");
    p.textContent = leads.length
      ? "Troque o filtro acima ou cadastre um contato novo."
      : "Toque em “+ Novo lead” quando alguém chamar no WhatsApp pedindo orçamento.";
    e.append(s, p);
    list.appendChild(e);
    return;
  }
  emPartes(list, arr, linha);
  garantirIds();
}
// Venda fechada sem ID (ficou sem internet na hora): dá o ID assim que der (admin, ou quem é o responsável)
const tentados = new Set();
let dandoIds = false;
async function garantirIds() {
  if (dandoIds || C.verComo) return;
  const falta = leads.filter(l => precisaCodigo(l) && !tentados.has(l.id) && (C.isAdmin || l.respEmail === C.email));
  if (!falta.length) return;
  dandoIds = true;
  try {
    for (const l of falta) {
      tentados.add(l.id);
      await darCodigoEnsaio(C.FS, db, l.id, leads);
    }
  } finally {
    dandoIds = false;
  }
}

// ---------- formulário de lead ----------
function openForm(l, preset) {
  editing = l || null;
  preset = preset || {};
  $("formTitle").textContent = preset.etapa === "FECHADO" ? "Registrar venda" : l ? "Editar lead" : "Novo lead";
  $("fNome").value = l?.nome || "";
  $("fTel").value = l?.telefone || "";
  $("fValor").value = campoReais(l?.valor ? String(l.valor).replace(".", ",") : "");
  $("fServ").value = l?.servico || SERVS[0];
  $("fOrig").value = l?.origem || "WhatsApp";
  $("fEtapa").value = preset.etapa || l?.etapa || "NOVO LEAD";
  $("fFu").value = l ? l.followup || "" : todayStr();
  $("fNotas").value = l?.notas || "";
  renderResp();
  $("fResp").value = l ? l.resp || "" : C.me || "";
  // a equipe não apaga lead, não troca o responsável de lead de outra pessoa e não mexe no valor de venda fechada
  const fechado = !!l && l.etapa === "FECHADO",
    deOutro = !!l && !!l.respEmail && l.respEmail !== C.email;
  $("fResp").disabled = !C.isAdmin && deOutro;
  ["fValor", "fEtapa"].forEach(id => {
    $(id).disabled = !C.isAdmin && fechado;
  });
  // lead novo da equipe não nasce como venda: primeiro salva, depois "Fechou"
  [...$("fEtapa").options].forEach(o => {
    if (o.value === "FECHADO") o.disabled = !C.isAdmin;
  });
  $("btnDel").hidden = !l || !C.isAdmin;
  $("confirmDel").hidden = true;
  $("sheet").hidden = false;
  setTimeout(() => (preset.etapa === "FECHADO" ? $("fValor") : $("fNome")).focus(), 30);
}
function closeForm() {
  $("sheet").hidden = true;
  editing = null;
}

// O funil só é carregado para quem tem permissão.
// Para não ler o histórico inteiro: os leads em aberto + os mexidos nos últimos 60 dias.
let unsubLeads = null;
let buscarLeads = null;
export const DIAS_HISTORICO = 60;

export function syncLeads() {
  const ok = C.pode("funil");
  if (ok && !unsubLeads) {
    const { query, where, limit } = C.FS,
      c = collection(db, "leads"),
      partes = { abertos: [], recentes: [] };
    const juntar = () => {
      const m = new Map();
      [...partes.abertos, ...partes.recentes].forEach(l => m.set(l.id, l));
      leads = [...m.values()];
      render();
      C.aoMudarLeads();
    };
    // (15/12/2026) o banco grátis estourou o limite de leituras: o Funil não fica mais escutando o servidor.
    // A tela escuta só a cópia do aparelho (não custa nada e mostra na hora o que a pessoa mexe) e busca no servidor
    // 3 vezes por dia (8h, 12h e 16h) ou no "🔄 Atualizar". O Adriano pediu: "3 vezes ao dia tá bom".
    const consultas = [];
    const ouvir = (nome, q) => (
      consultas.push(q),
      onSnapshot(
        q,
        { source: "cache" },
        snap => {
          partes[nome] = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
          juntar();
        },
        err => {
          if (err.code !== "permission-denied") U.showNotice("A conexão caiu. Feche e abra o app de novo.");
        }
      )
    );
    const desde = new Date(Date.now() - DIAS_HISTORICO * 864e5).toISOString();
    // a equipe vê só os leads livres (para assumir) e os seus; os dos outros, não
    const us = C.isAdmin
      ? [
          ouvir("abertos", query(c, where("etapa", "in", OPEN), limit(2000))),
          ouvir("recentes", query(c, where("atualizadoEm", ">=", desde), limit(2000)))
        ]
      : [
          ouvir("abertos", query(c, where("respEmail", "==", ""), where("etapa", "in", OPEN), limit(2000))),
          ouvir("recentes", query(c, where("respEmail", "==", C.email), limit(2000)))
        ];
    buscarLeads = forcar => buscarDoServidor(C, consultas, forcar);
    buscarLeads(false);
    const t = setInterval(() => buscarLeads(false), 15 * 60000);
    unsubLeads = () => {
      clearInterval(t);
      buscarLeads = null;
      us.forEach(u => u());
    };
  }
  if (!ok && unsubLeads) {
    unsubLeads();
    unsubLeads = null;
    leads = [];
    render();
  }
}

function ligar() {
  $("btnNew").onclick = () => openForm(null);
  // a janela do lead no padrão do ➕ Cadastrar aluno: blocos numerados
  if (!$("form").classList.contains("cad"))
    emBlocos($("form"), [
      [1, 3, "Contato"],
      [3, 5, "Serviço e valor"],
      [5, 8, "Próximo contato"],
      [8, 9, "Notas"]
    ]);
  // relatório para imprimir (os leads que esta pessoa vê)
  if (!$("btnRelFunil")) {
    const b = botaoRelatorio(relatorioFunil, () => C.me);
    b.id = "btnRelFunil";
    const at = document.createElement("button");
    at.type = "button";
    at.className = "btn btn-sm";
    at.id = "btnAtualizarFunil";
    at.textContent = "🔄 Atualizar";
    at.title = "Busca os leads novos agora (sozinho, o Funil busca às 8h, 12h e 16h)";
    at.onclick = () => (buscarLeads ? buscarLeads(true) : null);
    $("btnNew").before(at, b);
  }
  $("btnCancel").onclick = closeForm;
  $("sheet").addEventListener("click", e => {
    if (e.target === $("sheet")) closeForm();
  });
  document.querySelectorAll("[data-add]").forEach(
    b =>
      (b.onclick = () => {
        const n = +b.dataset.add;
        $("fFu").value = n < 0 ? "" : addDays(n);
      })
  );
  $("btnDel").onclick = () => {
    $("confirmDel").hidden = false;
  };
  $("delNo").onclick = () => {
    $("confirmDel").hidden = true;
  };
  $("delYes").onclick = async () => {
    if (!editing) return;
    try {
      await deleteDoc(doc(db, "leads", editing.id));
      await registrarLote(C, "leads", [{ id: editing.id }], `Lead ${editing.nome || ""} (${editing.etapa || ""})`);
      toast("Lead apagado");
      closeForm();
    } catch (e) {
      handleErr(e);
    }
  };
  $("q").addEventListener("input", render);
  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    const nome = $("fNome").value.trim();
    if (!nome) {
      $("fNome").focus();
      return;
    }
    const etapa = $("fEtapa").value;
    const body = {
      nome,
      telefone: $("fTel").value.trim(),
      valor: num($("fValor").value),
      servico: $("fServ").value,
      origem: $("fOrig").value,
      etapa,
      followup: OPEN.includes(etapa) ? $("fFu").value : "",
      notas: $("fNotas").value.trim(),
      resp: $("fResp").value,
      respEmail: emailDe($("fResp").value),
      nomeBusca: norm(nome),
      atualizadoEm: new Date().toISOString()
    };
    $("btnSave").disabled = true;
    let idSalvo = "";
    const antes = editing;
    try {
      if (editing) {
        if (etapa === "FECHADO") {
          if (editing.etapa !== "FECHADO" || C.isAdmin) body.fechadoEm = editing.fechadoEm || todayStr();
          // venda fechada pela equipe entra "a conferir" (só conta no Dashboard depois que o admin confere)
          if (editing.etapa !== "FECHADO") body.conferido = !!C.isAdmin;
          body.atendendo = null;
        }
        await updateDoc(doc(db, "leads", editing.id), body);
        idSalvo = editing.id;
      } else {
        body.criadoEm = new Date().toISOString();
        body.tentativas = 0;
        if (etapa === "FECHADO") {
          if (!C.isAdmin) {
            toast("Salve o lead primeiro e depois toque em “Fechou” no card dele.");
            return;
          }
          body.fechadoEm = todayStr();
          body.conferido = true;
        }
        idSalvo = (await addDoc(collection(db, "leads"), body)).id;
      }
      closeForm();
      // venda fechada de ensaio ganha o ID (001-EST-26); sem internet, o app dá o ID depois
      const cod =
        etapa === "FECHADO" && precisaCodigo(Object.assign({}, antes, body)) ? await darCodigoEnsaio(C.FS, db, idSalvo, leads) : "";
      toast(etapa === "FECHADO" ? "Venda registrada 🎉" + (cod ? " · ID " + cod : "") : "Lead salvo");
    } catch (err) {
      handleErr(err);
    } finally {
      $("btnSave").disabled = false;
    }
  });
}

// ---------- relatório para imprimir ----------
function relatorioFunil() {
  const hoje = todayStr(),
    ym = hoje.slice(0, 7);
  const abertos = leads
    .filter(l => OPEN.includes(l.etapa))
    .sort((a, b) => String(a.followup || "9").localeCompare(String(b.followup || "9")));
  const st = abertos.map(status);
  const fechados = leads.filter(l => l.etapa === "FECHADO" && (l.fechadoEm || "").slice(0, 7) === ym);
  const conferidos = fechados.filter(l => l.conferido !== false);
  const soma = lst => money(reais(lst.reduce((a, l) => a + centavos(l.valor), 0)));
  const dataBR = d => (d ? U.fmtDiaMes(d) + "/" + d.slice(0, 4) : "");
  return {
    titulo: "Funil de vendas",
    subtitulo: C.isAdmin ? "Todos os leads" : "Leads livres e os seus",
    secoes: [
      {
        titulo: "Resumo",
        kpis: [
          ["Em aberto", abertos.length],
          ["Atrasados", st.filter(x => x === "late").length],
          ["Para hoje", st.filter(x => x === "today").length],
          ["Fechado no mês (conferido)", soma(conferidos)],
          ["Vendas no mês", fechados.length]
        ]
      },
      { titulo: "Leads por etapa", tabela: { cols: ["Etapa", "Leads"], linhas: contar(leads, l => l.etapa) } },
      { titulo: "Leads por origem", tabela: { cols: ["Origem", "Leads"], linhas: contar(leads, l => l.origem) } },
      {
        titulo: "Leads em aberto",
        tabela: {
          cols: ["Nome", "Telefone", "Etapa", "Próximo contato", "Responsável", "Serviço", "Origem", "Valor"],
          linhas: abertos.map(l => [
            l.nome,
            contatoRel(l.telefone, l.email),
            l.etapa,
            l.followup ? dataBR(l.followup) + (status(l) === "late" ? " (atrasado)" : "") : "sem data",
            C.nomeDe(l) || "—",
            l.servico || "",
            l.origem || "",
            l.valor ? money(l.valor) : ""
          ])
        },
        vazio: "Nenhum lead em aberto."
      },
      {
        titulo: "Vendas fechadas no mês",
        tabela: {
          cols: ["ID", "Cliente", "Telefone", "Data", "Valor", "Responsável", "Situação"],
          linhas: fechados.map(l => [
            l.codigoEnsaio || "—",
            l.nome,
            contatoRel(l.telefone, l.email),
            dataBR(l.fechadoEm),
            money(l.valor || 0),
            C.nomeDe(l) || "—",
            l.conferido === false ? "a conferir" : "conferida"
          ])
        },
        vazio: "Nenhuma venda fechada neste mês."
      }
    ]
  };
}
