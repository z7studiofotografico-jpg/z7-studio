// ➕ Aluno novo, dentro de "Conferir as pastas" (23/12/2026; antes era o botão "Incluir o aluno que faltou"): as fotos de
// um aluno foram parar na pasta de outro. Aqui ele é cadastrado e ganha a pasta dele; as fotos são movidas pela tela.
import { el, sheet, field, title } from "./ui.js";
import * as U from "./util.js";
import { CAMPOS } from "./fichas.js";
import { COLECAO, nomePasta } from "./fichas-separar.js";
import { dadosDoColegio, ehOMesmo, gravarAluno } from "./nomear-alunos.js";
import { escolhaDoColegio } from "./separar-alunos.js";

// de que colégio é esta pasta: o app lembra, se foi ele que separou
async function colegioDaPasta(C, origem) {
  try {
    const { FS, db } = C;
    const s = await FS.getDocs(FS.query(FS.collection(db, COLECAO), FS.where("origem", "==", origem), FS.limit(400)));
    const x = s.docs[0] && s.docs[0].data();
    // duas pastas com o mesmo nome ("JPG") em colégios ou anos diferentes: a pessoa escolhe o colégio
    if (!x || s.docs.some(d => ["escola", "ano", "colNome"].some(k => d.data()[k] !== x[k]))) return null;
    const { lerColegios } = await import("./leitura-unica.js");
    const inst = (await lerColegios(C)).find(i => U.chave(i.nome || "") === U.chave(x.escola));
    return { escola: x.escola, ano: x.ano, colNome: x.colNome, instId: (inst && inst.id) || "" };
  } catch (_) {
    return null;
  }
}

// cadastra e cria a pasta em `dir` → { nome da pasta, h } ou null (desistiu)
export function alunoNovo(C, dir) {
  return new Promise(res => {
    let saida = null;
    sheet(
      "➕ Aluno novo",
      async (p, close) => {
        const g0 = await colegioDaPasta(C, dir.name);
        let esc = null;
        if (g0) p.append(el("p", "hint", `${title(g0.escola)} · ${g0.ano || ""}`));
        else {
          try {
            esc = await escolhaDoColegio(C);
          } catch (e) {
            C.handleErr(e);
            return close();
          }
          p.append(esc.box);
        }
        const ins = Object.fromEntries(CAMPOS.map(([k]) => [k, el("input")]));
        const ROT = Object.fromEntries(CAMPOS);
        const c = el("div", "ficha-campos");
        [
          ["nome", 6],
          ["turma", 3],
          ["numero", 3],
          ["mae", 3],
          ["celMae", 3]
        ].forEach(([k, l]) => {
          const d = field(k === "nome" ? "Nome do aluno" : ROT[k], ins[k]);
          d.classList.add("fc-" + l);
          c.append(d);
        });
        const ok = U.mkBtn("Cadastrar e criar a pasta", "btn-primary", async () => {
          const lido = Object.fromEntries(Object.entries(ins).map(([k, i]) => [k, i.value.trim()]));
          if (!lido.nome) return U.toast("Digite o nome do aluno.");
          const e = esc && esc.ler();
          if (esc && !e) return;
          const g = g0 || { escola: e.inst.nome, instId: e.inst.id, ano: e.ano, colNome: e.destino };
          ok.disabled = true;
          try {
            const D = await dadosDoColegio(C, g);
            const f = { ...g, id: "novo-" + Date.now().toString(36), pasta: "", fotos: [] };
            const quem = await ehOMesmo(D, f, lido);
            if (!quem) return;
            const extra = D.alu && D.alu.camposAluguel(quem.achado, D.contrato).ler();
            const r = await gravarAluno(C, D, g, { f, lido, extra, achado: quem.achado });
            const al = quem.achado || D.existentes[D.existentes.length - 1];
            const nome = al.fotosPasta || nomePasta(r.codigo, al.nome);
            const h = await dir.getDirectoryHandle(nome, { create: true });
            await C.FS.updateDoc(C.FS.doc(C.db, g.colNome, al.id), { fotosPasta: nome, atualizadoEm: new Date().toISOString() });
            U.toast(`✅ ${r.codigo} · ${title(al.nome)}: pasta criada.`);
            saida = { nome, h };
            close();
          } catch (e2) {
            C.handleErr(e2);
          } finally {
            ok.disabled = false;
          }
        });
        const a = el("div", "actions");
        a.append(ok, U.mkBtn("Cancelar", "", close));
        p.append(c, a);
        ins.nome.focus();
      },
      { div: true, fixa: true, onClose: () => res(saida) }
    );
  });
}
