// 🔧 Padronizar os nomes dos colégios pelo cadastro de Instituições (08/12/2026; desde 16/12/2026 fica no
// 🤖 Cadastro automático, depois que o Painel do colégio saiu). Corrige de uma vez os nomes bagunçados (com prévia) e,
// para os que o cadastro não reconhece, o 🔀 junta com o nome certo à mão.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { META_DE, abrirJuntar, renomearGrupo } from "./juntar-colegio.js";
import { propostasPadrao } from "./colegio-nome.js";

const ROTULO = { repasse: "PR", formaturaAlunos: "Formatura", paspatur: "Paspatur" };

export function abrirPadronizarColegios(C) {
  abrirPadronizar();
  // monta os "grupos" (um por colégio|ano) a partir da lista guardada na meta, para o juntar/corrigir
  function gruposDoMeta(m) {
    const ea = (m && m.escolasAno) || {};
    return Object.keys(ea)
      .filter(k => ea[k])
      .map(k => {
        const i = k.lastIndexOf("|");
        const escola = k.slice(0, i),
          ano = Number(k.slice(i + 1)) || "";
        return { valor: k, nome: escola, rotulo: (ano ? ano + " · " : "") + escola, nomes: [escola], ano, n: Number(ea[k]) || 0 };
      });
  }
  async function corrigirNome(c) {
    try {
      const m = (await C.FS.getDoc(C.FS.doc(C.db, "config", META_DE[c.colNome]))).data() || {};
      const grupos = gruposDoMeta(m);
      const de = grupos.find(g => g.valor === c.escola + "|" + c.ano);
      if (!de) return U.toast("Não achei este colégio na lista.");
      abrirJuntar(C, { grupos, de, colNome: c.colNome, metaNome: META_DE[c.colNome], aoTerminar: () => {} });
    } catch (e) {
      C.handleErr(e);
    }
  }

  // 🔧 Padronizar em lote: usa o nome oficial do cadastro de Instituições e corrige todos de uma vez (com prévia)
  async function abrirPadronizar() {
    sheet("🔧 Padronizar nomes pelo cadastro", async (p, close) => {
      p.append(el("p", "hint", "Lendo o cadastro de Instituições e comparando com os nomes dos colégios…"));
      const corpoP = el("div");
      p.append(corpoP);
      let insts, trocar, semMatch;
      try {
        insts = (await C.FS.getDocs(C.FS.query(C.FS.collection(C.db, "instituicoes"), C.FS.limit(3000)))).docs.map(d => d.data());
        trocar = [];
        semMatch = [];
        for (const colNome of Object.keys(META_DE)) {
          const m = (await C.FS.getDoc(C.FS.doc(C.db, "config", META_DE[colNome]))).data() || {};
          const r = propostasPadrao(m.escolasAno || {}, insts);
          r.trocar.forEach(t => trocar.push({ ...t, colNome, metaNome: META_DE[colNome] }));
          r.semMatch.forEach(s => semMatch.push({ ...s, colNome }));
        }
      } catch (e) {
        corpoP.textContent = "Não consegui ler o cadastro agora.";
        return C.handleErr(e);
      }
      p.firstChild.remove();
      corpoP.textContent = "";
      if (!trocar.length) corpoP.append(el("p", "hint", "Tudo que casa com o cadastro já está no padrão. 👍"));
      if (trocar.length) {
        corpoP.append(el("h4", "rec-grupo", `Vão ser corrigidos (${trocar.length})`));
        trocar.forEach(t => {
          const linha = el("div", "rec-linha");
          linha.append(
            el("span", "rec-nome", `${t.ano ? t.ano + " · " : ""}${t.escola} → ${t.certo}`),
            el("span", "painel-selo", `${ROTULO[t.colNome] || t.colNome} · ${t.n}`)
          );
          corpoP.append(linha);
        });
        const prog = el("p", "hint");
        const bAplicar = U.mkBtn(`✅ Aplicar tudo (${trocar.length})`, "btn-primary", async () => {
          bAplicar.disabled = true;
          let ok = 0;
          for (const t of trocar) {
            prog.textContent = `Corrigindo ${ok + 1} de ${trocar.length}: ${t.escola}…`;
            try {
              await renomearGrupo(C, {
                colNome: t.colNome,
                metaNome: t.metaNome,
                escola: t.escola,
                ano: Number(t.ano) || t.ano,
                nomeCerto: t.certo
              });
              ok++;
            } catch (e) {
              C.handleErr(e);
            }
          }
          prog.textContent = `Pronto! ${ok} de ${trocar.length} corrigidos.`;
          U.toast(`${ok} colégio(s) padronizado(s) ✅`);
        });
        corpoP.append(bAplicar, prog);
      }
      if (semMatch.length) {
        corpoP.append(el("h4", "rec-grupo falta", `Sem correspondência no cadastro (${semMatch.length})`));
        corpoP.append(
          el(
            "p",
            "hint",
            "O cadastro não reconhece estes nomes (ex.: “M”, “G”). Corrija pelo 🔀 na lista, ou cadastre o colégio em Instituições."
          )
        );
        semMatch.forEach(s => {
          const linha = el("div", "rec-linha");
          const bFix = U.mkBtn("🔀", "btn-sm painel-fix", () => corrigirNome(s));
          bFix.title = "Corrigir o nome do colégio (juntar com o nome certo)";
          linha.append(
            el("span", "rec-nome", `${s.ano ? s.ano + " · " : ""}${s.escola}`),
            el("span", "painel-selo", `${ROTULO[s.colNome] || s.colNome} · ${s.n}`),
            bFix
          );
          corpoP.append(linha);
        });
      }
      const rodape = el("div", "actions");
      rodape.append(
        U.mkBtn("Fechar e atualizar", "", () => {
          close();
        })
      );
      corpoP.append(rodape);
    });
  }
}
