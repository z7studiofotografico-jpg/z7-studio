// Atividades da equipe (10/11/2026): o que a equipe faz no PR, Paspatur, Formatura e Instituições fica anotado na
// coleção "atividades". O admin vê um número vermelho no botão com o nome dele (topo do app); ao tocar, o resumo do
// dia por pessoa e a lista. "Marcar como visto" zera o número (guardado no aparelho).
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { horas, telasDoDia, tempoPorPessoa } from "./tempo-uso.js";

const COR_TIPO = { caido: "ativ-caido", venda: "ativ-venda", interessado: "ativ-provavel" };
export const NOMES_LISTA = { pr: "PR", paspatur: "Paspatur", formatura: "Formatura", inst: "Instituições" };
const RESUMO = [
  ["hoje", "para hoje", "para hoje"],
  ["caido", "caído", "caídos"],
  ["negociando", "negociando", "negociando"],
  ["retorno", "retorno marcado", "retornos marcados"],
  ["interessado", "provável venda", "prováveis vendas"],
  ["venda", "venda", "vendas"],
  ["visita", "visita", "visitas"]
];

// Gravação de um aluno do PR/Paspatur/Formatura → atividade (ou null). it = como estava; patch = o que mudou.
export function atividadeDoPatch(it, patch, hoje) {
  if (!it || !patch) return null;
  const quem = [title1(it.nome) || "um aluno", it.escola ? `(${title1(it.escola)})` : ""].filter(Boolean).join(" ");
  if (patch.etapa && patch.etapa !== it.etapa) {
    if (patch.etapa === "CAÍDO") return { tipo: "caido", texto: `passou ${quem} para caídos` };
    if (patch.etapa === "PAGO") return { tipo: "venda", texto: `vendeu para ${quem}` };
  }
  // (28/11/2026) etapas da equipe: Negociando · Retorno marcado · Provável venda (campo "fase")
  const fase = patch.etapa === "INTERESSADO" ? patch.fase || "negociando" : null;
  if (fase && fase !== "aguardando" && (patch.etapa !== it.etapa || fase !== (it.fase || "negociando"))) {
    if (fase === "interessados") return { tipo: "interessado", texto: `marcou ${quem} como provável venda` };
    if (fase === "retorno")
      return {
        tipo: "retorno",
        texto: `marcou retorno de ${quem}` + (patch.followup ? ` para ${patch.followup.slice(8, 10)}/${patch.followup.slice(5, 7)}` : "")
      };
    return { tipo: "negociando", texto: `passou ${quem} para negociando` + (patch.objecaoAtual ? ` (${patch.objecaoAtual})` : "") };
  }
  if (patch.followup && patch.followup === hoje && !(it.followup && it.followup <= hoje))
    return { tipo: "hoje", texto: `colocou ${quem} para hoje` };
  return null;
}
function title1(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/(^|\s)\S/g, c => c.toUpperCase())
    .trim();
}

// Só a equipe gera atividade (o admin, e o admin "vendo como" alguém, não)
export function registrarAtividade(C, a) {
  if (!a || !C || C.isAdmin || C.verComo || !C.email) return;
  const d = {
    tipo: String(a.tipo || "").slice(0, 20),
    texto: String(a.texto || "").slice(0, 200),
    n: Math.max(1, Math.min(999, Number(a.n) || 1)),
    lista: String(a.lista || "").slice(0, 20),
    por: String(C.me || "").slice(0, 80),
    email: C.email,
    dia: U.todayStr(),
    em: new Date().toISOString()
  };
  C.FS.addDoc(C.FS.collection(C.db, "atividades"), d).catch(e => console.warn("[Z7] atividade", e));
}

// Resumo do dia por pessoa: [{ por, email, partes: "12 para hoje · 3 caídos", total }]
export function resumoPorPessoa(lista) {
  const m = new Map();
  lista.forEach(a => {
    if (a.tipo === "tempo") return; // tempo de trabalho: aparece em separado
    const k = a.email || a.por;
    const x = m.get(k) || { por: a.por || a.email, email: a.email, conta: {}, total: 0 };
    x.conta[a.tipo] = (x.conta[a.tipo] || 0) + (Number(a.n) || 1);
    x.total += Number(a.n) || 1;
    m.set(k, x);
  });
  return [...m.values()]
    .map(x => ({
      por: x.por,
      email: x.email,
      total: x.total,
      partes: RESUMO.filter(([t]) => x.conta[t])
        .map(([t, um, varios]) => `${x.conta[t]} ${x.conta[t] === 1 ? um : varios}`)
        .join(" · ")
    }))
    .sort((a, b) => b.total - a.total);
}

const VISTO = "z7ativVisto";
const lerVisto = () => {
  try {
    return localStorage.getItem(VISTO) || "";
  } catch (_) {
    return "";
  }
};

// ⏱️ Tempo de trabalho (22/12/2026): uma linha por pessoa da equipe, com o tempo de hoje e o botão da semana
function quadroTempo(C, p, semana) {
  const pessoas = tempoPorPessoa(semana);
  (C.vendedoresEmails || []).forEach(em => {
    if (!pessoas.some(x => x.email === em)) pessoas.push({ por: (C.usuarios[em] || {}).nome || em, email: em, dias: {} });
  });
  if (!pessoas.length) return;
  const hoje = U.todayStr();
  const minHoje = x => (x.dias[hoje] || { min: 0 }).min;
  p.append(el("h3", null, "⏱️ Tempo de trabalho"));
  pessoas
    .sort((a, b) => minHoje(b) - minHoje(a) || a.por.localeCompare(b.por, "pt-BR"))
    .forEach(x => {
      const d = x.dias[hoje];
      const l = el("div", "ativ-tempo" + (d ? " on" : ""));
      const t = el("div");
      t.append(el("b", null, `${U.first(x.por)} · hoje ${d && d.min ? horas(d.min) : d ? "sem tempo contado" : "sem uso"}`));
      if (d) {
        t.append(el("small", null, `Começou às ${d.ini} · último uso às ${d.fim}`));
        const telas = telasDoDia(d);
        if (telas.length) t.append(el("small", null, telas.map(([n, m]) => `${n} ${horas(m)}`).join(" · ")));
      } else {
        const ult = Object.keys(x.dias).sort().pop();
        t.append(el("small", null, ult ? `Última vez: ${U.fmtDate(ult)} às ${x.dias[ult].fim}` : "Nenhum uso anotado nos últimos 7 dias"));
      }
      l.append(
        t,
        U.mkBtn("Ver a semana", "", () => verSemana(x))
      );
      p.append(l);
    });
}
function verSemana(x) {
  sheet(
    `Semana de ${U.first(x.por)}`,
    (p, close) => {
      const total = Object.values(x.dias).reduce((s, d) => s + d.min, 0);
      p.append(el("p", "hint", `Últimos 7 dias · total ${horas(total)}`));
      const tb = el("table", "ativ-semana");
      const linha = (tag, cels) => {
        const tr = el("tr");
        cels.forEach(c => tr.append(el(tag, null, c)));
        tb.append(tr);
      };
      linha("th", ["Dia", "Tempo", "Das · até", "Onde", "Ações"]);
      for (let i = 0; i < 7; i++) {
        const dia = U.addDays(-i),
          d = x.dias[dia];
        const sem = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][new Date(dia + "T12:00").getDay()];
        linha("td", [
          `${sem} ${U.fmtDate(dia)}`,
          !d ? "sem uso" : d.min ? horas(d.min) : "não contado",
          d ? `${d.ini} · ${d.fim}` : "-",
          d
            ? telasDoDia(d)
                .map(([n]) => n)
                .join(", ") || "-"
            : "-",
          String(d ? d.acoes : 0)
        ]);
      }
      p.append(
        tb,
        el(
          "p",
          "notice",
          "Conta só o tempo com o app aberto na tela e a pessoa mexendo. Parou 5 minutos, para de contar. Conversa no WhatsApp, ligação e visita na rua não entram."
        ),
        el(
          "p",
          "hint",
          "“Não contado” quer dizer que a pessoa usou o app, mas o tempo não foi medido (dias antes de 22/12/2026 ou uso bem curto)."
        )
      );
      const a = el("div", "actions");
      a.append(U.mkBtn("Fechar", "", close));
      p.append(a);
    },
    { div: true }
  );
}

// Botão do admin no topo (btn = o "👤 Adriano"). Liga/desliga sozinho conforme quem está usando (atualizar()).
export function painelAtividades(C, btn) {
  let unsub = null,
    unsubPend = null,
    novas = [],
    pend = [], // datas de colégio esperando confirmação (marcadas pela equipe)
    ligadoPara = "";
  const badge = el("span", "ativ-badge");
  badge.hidden = true;
  const pintar = () => {
    const n = novas.length + pend.length;
    badge.textContent = n > 99 ? "99+" : String(n);
    badge.hidden = !n;
    const nome = (btn.firstChild && btn.firstChild.nodeType === 3 ? btn.firstChild.textContent : "").trim();
    btn.setAttribute(
      "aria-label",
      n ? `${nome} · ${pend.length ? pend.length + " datas para confirmar · " : ""}${novas.length} atividades novas da equipe` : nome
    );
  };
  const ligar = () => {
    if (unsub) unsub();
    // últimos 7 dias, a partir do que já foi visto
    const semana = new Date(Date.now() - 7 * 864e5).toISOString();
    const desde = [lerVisto(), semana].sort().pop();
    unsub = C.FS.onSnapshot(
      C.FS.query(C.FS.collection(C.db, "atividades"), C.FS.where("em", ">", desde), C.FS.orderBy("em", "desc"), C.FS.limit(300)),
      s => {
        novas = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(a => a.email !== C.email);
        pintar();
      },
      e => console.warn("[Z7] atividades", e)
    );
    // as datas que a equipe marcou nos colégios e esperam a confirmação (Luciana ou Adriano)
    if (unsubPend) unsubPend();
    unsubPend = C.FS.onSnapshot(
      C.FS.query(C.FS.collection(C.db, "agenda"), C.FS.where("status", "==", "pendente"), C.FS.limit(100)),
      s => {
        pend = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => x.instId);
        pintar();
      },
      e => console.warn("[Z7] datas para confirmar", e)
    );
  };
  const abrir = async () => {
    if (!C.isAdmin) return;
    // os últimos 7 dias: hoje inteiro (mesmo o que já foi visto) para o resumo, e o tempo de trabalho de cada dia
    let semana = [];
    try {
      const s = await C.FS.getDocs(
        C.FS.query(
          C.FS.collection(C.db, "atividades"),
          C.FS.where("dia", ">=", U.addDays(-6)),
          C.FS.orderBy("dia", "desc"),
          C.FS.limit(2000)
        )
      );
      semana = s.docs.map(d => d.data()).filter(a => a.email !== C.email);
    } catch (e) {
      console.warn("[Z7] atividades da semana", e);
    }
    const doDia = semana.filter(a => a.dia === U.todayStr());
    // datas para confirmar: o mesmo cartão do Agendamento (aprovar ou recusar)
    let cartoes = [];
    if (pend.length && C.aprovador) {
      try {
        const est = await import("./agenda-estado.js");
        if (!est.C) est.iniciar(C);
        const { cardPedido } = await import("./agenda-colegios.js");
        const grupos = new Map();
        pend.forEach(x => grupos.set(x.grupo || x.id, [...(grupos.get(x.grupo || x.id) || []), x]));
        cartoes = [...grupos.values()].map(gr => cardPedido(gr.sort((a, b) => (a.data || "").localeCompare(b.data || ""))));
      } catch (e) {
        console.warn("[Z7] datas para confirmar", e);
      }
    }
    sheet(
      "Atividades da equipe",
      (p, close) => {
        if (cartoes.length) {
          p.append(el("h3", null, `📅 Datas para confirmar (${pend.length})`));
          const g = el("div", "grid");
          cartoes.forEach(c => {
            // aprovar ou recusar: fecha a janela (o número do botão atualiza sozinho)
            c.querySelectorAll(".actions button").forEach(b => b.addEventListener("click", () => setTimeout(close, 50)));
            g.append(c);
          });
          p.append(g);
        }
        quadroTempo(C, p, semana);
        const res = resumoPorPessoa(doDia);
        p.append(el("h3", null, "Hoje"));
        if (!res.length) p.append(el("p", "hint", "Ninguém da equipe registrou atividade hoje."));
        res.forEach(r => {
          const l = el("div", "ativ-pessoa");
          l.append(el("b", null, U.first(r.por)), el("small", null, r.partes || `${r.total} atividade${r.total > 1 ? "s" : ""}`));
          p.append(l);
        });
        p.append(el("h3", null, novas.length ? `Novas (${novas.length})` : "Novas"));
        if (!novas.length) p.append(el("p", "hint", "Nada novo desde a última vez que você marcou como visto."));
        const ul = el("ul", "ativ-lista");
        novas.slice(0, 150).forEach(a => {
          const hora = new Date(a.em);
          const hh = (a.dia === U.todayStr() ? "" : U.fmtDate(a.dia) + " ") + (isNaN(hora) ? "" : hora.toTimeString().slice(0, 5));
          // (26/11/2026) cores para bater o olho: caído vermelho, venda verde, provável venda azul
          ul.append(
            el(
              "li",
              COR_TIPO[a.tipo] || null,
              `${hh} · ${U.first(a.por)} ${a.texto}${a.lista ? ` (${NOMES_LISTA[a.lista] || a.lista})` : ""}`
            )
          );
        });
        if (novas.length) p.append(ul);
        const ok = U.mkBtn("✓ Marcar como visto", "btn-primary", () => {
          try {
            localStorage.setItem(VISTO, new Date().toISOString());
          } catch (_) {}
          novas = [];
          pintar();
          ligar();
          close();
        });
        ok.disabled = !novas.length;
        const acts = el("div", "actions");
        acts.append(U.mkBtn("Fechar", "", close), ok);
        p.append(acts);
      },
      { div: true }
    );
  };
  return {
    // chamado a cada mudança de perfil (login, "ver como")
    atualizar() {
      const quem = C.isAdmin ? C.email : "";
      if (quem === ligadoPara) return;
      ligadoPara = quem;
      if (unsub) unsub();
      if (unsubPend) unsubPend();
      unsub = unsubPend = null;
      novas = [];
      pend = [];
      if (quem) {
        btn.classList.add("ativ-btn");
        btn.setAttribute("role", "button");
        btn.tabIndex = 0;
        btn.onclick = abrir;
        btn.onkeydown = ev => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            abrir();
          }
        };
        if (badge.parentNode !== btn) btn.append(badge);
        ligar();
      } else {
        btn.classList.remove("ativ-btn");
        btn.removeAttribute("role");
        btn.removeAttribute("tabindex");
        btn.onclick = null;
        btn.onkeydown = null;
        badge.remove();
      }
      pintar();
    },
    // o texto do botão foi trocado (renderMe): põe o número de volta
    repor() {
      if (ligadoPara && badge.parentNode !== btn) btn.append(badge);
      pintar();
    },
    parar() {
      if (unsub) unsub();
      if (unsubPend) unsubPend();
      unsub = unsubPend = null;
      pend = [];
      ligadoPara = "";
    }
  };
}
