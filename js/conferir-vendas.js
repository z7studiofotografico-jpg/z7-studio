// Conferir vendas direto do card de Comissões (09/12/2026): o aviso "⏳ N vendas a conferir" abre esta lista,
// com "✔ Conferir" em cada venda e "✔ Conferir todas". Ao conferir, a comissão daquela venda passa a contar
// na hora (o chamador recalcula). Assim o botão leva para conferir, e a comissão fica igual aos recebimentos.
import { el, title, sheet } from "./ui.js";
import * as U from "./util.js";
import { lerFontes } from "./fontes-resumo.js";
import { ondeEsta } from "./contrato-colegio-regras.js";

const nome = title; // apelido curto

// carrega as vendas a conferir (PR = repasse; Contrato = pagamentos no caixa ainda não conferidos)
async function carregar(C, tipo) {
  const { FS, db } = C;
  if (tipo === "pr") {
    const s = await FS.getDocs(FS.query(FS.collection(db, "repasse"), FS.where("conferido", "==", false), FS.limit(300)));
    return s.docs
      .map(d => Object.assign({ id: d.id }, d.data()))
      .filter(r => r.etapa === "PAGO" || r.etapa === "ENTREGUE")
      .map(r => ({
        id: r.id,
        ref: FS.doc(db, "repasse", r.id),
        patch: { conferido: true, conferidoPor: C.email || "", conferidoEm: U.todayStr() },
        titulo: nome(r.nome) || "(sem nome)",
        sub: [r.escola && nome(r.escola), r.valor != null && U.money(r.valor), r.formaPag, r.comprovante].filter(Boolean).join(" · ")
      }));
  }
  // contrato do colégio: os mesmos dados do Dashboard (contratos dos últimos 2 anos e seus pagamentos) + nomes dos colégios
  const ler = async (c, filtros) =>
    (await FS.getDocs(FS.query(FS.collection(db, c), ...filtros.map(([a, o, vv]) => FS.where(a, o, vv))))).docs.map(d =>
      Object.assign({ id: d.id }, d.data())
    );
  const fontes = await lerFontes(ler, U.todayStr(), Number((C.P || {}).versaoDados) || 0);
  const nomeInst = {};
  (fontes.insts || []).forEach(i => (nomeInst[i.id] = i.nome));
  const out = [];
  (fontes.contratos || []).forEach(c =>
    (c.pagamentos || []).forEach(pg => {
      if (ondeEsta(pg) !== "caixa" || pg.conferido) return;
      out.push({
        id: `${c.id}_${pg.id}`,
        ref: FS.doc(db, "contratosColegio", c.id, "pagamentos", pg.id),
        patch: { conferido: true },
        titulo: nome(nomeInst[c.instId] || c.instId || "Colégio") + (c.ano ? " · " + c.ano : ""),
        sub: [pg.alunoNome && nome(pg.alunoNome), pg.valor != null && U.money(pg.valor), pg.forma].filter(Boolean).join(" · ")
      });
    })
  );
  return out;
}

export function abrirConferir(C, tipo, aoConferir) {
  const rotulo = tipo === "pr" ? "vendas do PR" : "pagamentos do contrato do colégio";
  let mudou = false;
  sheet(
    "Conferir " + rotulo,
    async (p, close) => {
      p.append(el("p", "hint", "Carregando…"));
      let itens;
      try {
        itens = await carregar(C, tipo);
      } catch (e) {
        C.handleErr(e);
        p.innerHTML = "";
        p.append(
          el("h2", null, "Conferir " + rotulo),
          el("p", "hint", "Não deu para carregar agora. Verifique a internet e tente de novo.")
        );
        const a = el("div", "actions");
        a.append(U.mkBtn("Fechar", "", close));
        p.append(a);
        return;
      }
      const render = () => {
        p.innerHTML = "";
        p.append(el("h2", null, "Conferir " + rotulo));
        if (!itens.length) {
          p.append(el("p", "hint", mudou ? "Tudo conferido ✓ A comissão já entra." : "Nada a conferir aqui ✓"));
          const a = el("div", "actions");
          a.append(U.mkBtn("Fechar", "btn-ok", close));
          p.append(a);
          return;
        }
        p.append(
          el("p", "hint", `Confira só o que você já recebeu. Ao conferir, a venda passa a contar na comissão. ${itens.length} a conferir.`)
        );
        const conferir = async alvos => {
          try {
            for (const it of alvos) await C.FS.updateDoc(it.ref, it.patch);
            itens = itens.filter(x => !alvos.includes(x));
            mudou = true;
            U.toast(alvos.length > 1 ? `${alvos.length} vendas conferidas ✅` : "Venda conferida ✅");
            render();
          } catch (e) {
            C.handleErr(e);
          }
        };
        const topo = el("div", "actions");
        topo.append(U.mkBtn(`✔ Conferir todas (${itens.length})`, "btn-ok", () => conferir(itens.slice())));
        p.append(topo);
        const lista = el("div", "comhist");
        itens.forEach(it => {
          const r = el("div", "vdrow");
          r.append(el("span", null, it.sub ? `${it.titulo} — ${it.sub}` : it.titulo));
          r.append(U.mkBtn("✔ Conferir", "btn-sm btn-ok", () => conferir([it])));
          lista.append(r);
        });
        p.append(lista);
        const baixo = el("div", "actions");
        baixo.append(U.mkBtn("Fechar", "", close));
        p.append(baixo);
      };
      render();
    },
    { div: true, wide: true, onClose: () => mudou && aoConferir && aoConferir() }
  );
}
