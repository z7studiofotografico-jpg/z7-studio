// Entrega das fotos pelo site · o app em dia com o site (15/12/2026).
// Quando o admin abre a Agenda (Entregas), o app pergunta ao site UMA vez (no máximo a cada 10 minutos) o que mudou
// nas entregas: o que o cliente escolheu, comprou e baixou. Para cada entrega que mudou, guarda o relatório no aluno
// (ensaio, PR ou Formatura) e, se o cliente baixou tudo ou disse "Recebi", marca como entregue sozinho. Depois avisa
// o site que já guardou (assim não grava de novo). Quase nenhuma leitura do banco: só o aluno de cada entrega que mudou.
// Também traz quem lembrar hoje: ainda não baixou e as fotos saem do site em até 3 dias.
import { el, comId, wa } from "./ui.js";
import * as U from "./util.js";
import { api, relatorioEnxuto, msgLembrete, dataBR } from "./entrega-site.js";
import { buscarCodigos, codigoDaEntrega } from "./entrega-codigos.js";

const COLECOES = ["ensaios", "repasse", "formaturaAlunos", "formandos"];
const ESPERA = 10 * 60 * 1000;
let ultima = 0;
let lembrarCache = [];

// o que muda no aluno quando o site diz que a entrega mudou (puro, para os testes)
export function patchDoSite(col, doc, h, hoje) {
  const atual = (doc && doc.entregaSite) || null;
  const rel = relatorioEnxuto(h);
  const p = {};
  if (atual && atual.codigo === h.codigo) {
    if (h.apagadaEm) {
      p.entregaSite = null;
      p.entregaSiteAntes = { codigo: h.codigo, relatorio: rel, em: String(h.apagadaEm).slice(0, 10) };
    } else {
      p["entregaSite.relatorio"] = rel;
      p["entregaSite.expira"] = h.expira;
    }
  } else if (h.apagadaEm && (!doc.entregaSiteAntes || doc.entregaSiteAntes.codigo === h.codigo))
    p.entregaSiteAntes = { codigo: h.codigo, relatorio: rel, em: String(h.apagadaEm).slice(0, 10) };
  if (h.recebidoEm || h.baixouTudoEm) {
    if (col === "ensaios" && !(doc.entrega && doc.entrega.etapa === "Entregue")) p.entrega = { etapa: "Entregue", em: hoje, por: "site" };
    if ((col === "repasse" || col === "formaturaAlunos") && doc.etapa === "PAGO")
      Object.assign(p, { etapa: "ENTREGUE", entregueEm: hoje, followup: U.addDays(2) });
    if (col === "formandos" && !doc.entregueEm) Object.assign(p, { entregueEm: hoje, atualizadoEm: new Date().toISOString() });
  }
  // "Já entregue" marcado à mão na Central: só a etapa do ensaio (a venda do kit pode ter impressão por fazer)
  else if (col === "ensaios") {
    const et = doc.entrega || {};
    if (h.entregueEm && et.etapa !== "Entregue") p.entrega = { etapa: "Entregue", em: hoje, por: "Central" };
    if (!h.entregueEm && et.etapa === "Entregue" && et.por === "Central") p.entrega = { etapa: "Pronto", em: hoje, por: "Central" };
  }
  return p;
}

export async function sincronizarEntregas(C, FS, db, forcar) {
  if (!C.isAdmin) return lembrarCache;
  if (!forcar && Date.now() - ultima < ESPERA) return lembrarCache;
  ultima = Date.now();
  let r;
  try {
    r = await api(C, { acao: "lista" });
  } catch (_) {
    return lembrarCache;
  }
  lembrarCache = r.lembrar || [];
  await buscarCodigos(C, FS, db, lembrarCache);
  for (const h of r.mudou || []) {
    const [col, id] = String(h.ref || "").split("/");
    try {
      if (COLECOES.includes(col) && id) {
        const ref = FS.doc(db, col, id);
        const s = await FS.getDoc(ref);
        if (s.exists()) {
          const p = patchDoSite(col, s.data(), h, U.todayStr());
          if (Object.keys(p).length) await FS.updateDoc(ref, p);
        }
      }
      await api(C, { acao: "visto", codigo: h.codigo, versao: h.versao });
    } catch (e) {
      console.warn("entrega do site", h.codigo, e);
    }
  }
  return lembrarCache;
}

// os cards de "Lembrar hoje" (só o admin): mensagem pronta no WhatsApp; depois de lembrar, some até amanhã
export function cardsLembrar(lista) {
  const hoje = U.todayStr();
  const chave = c => "z7lembrei:" + c;
  const ja = c => {
    try {
      return localStorage.getItem(chave(c)) === hoje;
    } catch (_) {
      return false;
    }
  };
  const itens = (lista || []).filter(x => !ja(x.codigo));
  if (!itens.length) return null;
  const g = el("div", "grid");
  itens.forEach(x => {
    const e = el("article", "card today");
    const top = el("div", "card-top");
    top.append(el("h3", "name", "⏰ " + comId({ nome: x.cliente, codigo: codigoDaEntrega(x) })), el("span", "stage", "LEMBRAR"));
    e.append(top);
    const falta = Math.round((new Date(x.expira + "T12:00") - new Date(hoje + "T12:00")) / 864e5);
    e.append(
      el(
        "div",
        "fu late",
        `As fotos ${x.tipo || ""} saem do site ${falta <= 0 ? "hoje" : falta === 1 ? "amanhã" : "em " + falta + " dias"} (${dataBR(x.expira)}) e ainda não baixou${x.acessos ? "" : " · nem abriu o link"}`
      )
    );
    const act = el("div", "actions");
    act.append(
      U.mkBtn("📲 Lembrar no WhatsApp", "btn-primary", () => {
        if (wa(x.tel, msgLembrete({ nome: x.cliente, codigo: x.codigo, expira: x.expira }), U.toast)) {
          try {
            localStorage.setItem(chave(x.codigo), hoje);
          } catch (_) {}
          e.remove();
        }
      })
    );
    e.append(act);
    g.append(e);
  });
  const box = el("div");
  box.append(el("h3", "grp", `Lembrar hoje: fotos saindo do site (${itens.length})`), g);
  return box;
}
