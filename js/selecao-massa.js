// Excluir em massa nas listas (08/12/2026): a barra de seleção e a exclusão em lote, reutilizáveis.
// A linha de cada aluno vira uma caixa de marcar (linhaGenerica com o.selecao); aqui ficam a barra e o excluir.
import { el, title } from "./ui.js";
import { confirmar } from "./confirmar.js";

// Desenha a barra da seleção dentro de `box`. Devolve atualizar() para refazer só a contagem ao marcar/desmarcar.
// o = { sel:Set, idsVisiveis:[id], onExcluir(), onMarcarTodos(todos), onSair() }
export function barraSelecao(box, o) {
  box.hidden = false;
  box.innerHTML = "";
  const conta = el("span", "sel-conta");
  const bExcluir = el("button", "btn btn-sm btn-danger");
  bExcluir.type = "button";
  bExcluir.onclick = o.onExcluir;
  const atualizar = () => {
    const n = o.sel.size;
    conta.textContent = n ? `${n} selecionado${n === 1 ? "" : "s"}` : "Toque nos alunos para marcar";
    bExcluir.textContent = `🗑️ Excluir selecionados (${n})`;
    bExcluir.disabled = !n;
  };
  const bTodos = el("button", "btn btn-sm");
  bTodos.type = "button";
  bTodos.textContent = `Marcar todos (${o.idsVisiveis.length})`;
  bTodos.onclick = () => o.onMarcarTodos(o.idsVisiveis.length > 0 && o.idsVisiveis.every(id => o.sel.has(id)));
  const bSair = el("button", "btn btn-sm");
  bSair.type = "button";
  bSair.textContent = "Sair da seleção";
  bSair.onclick = o.onSair;
  const acao = el("div", "actions");
  acao.append(bTodos, bExcluir, bSair);
  box.append(conta, acao);
  atualizar();
  return atualizar;
}

// Exclui em lote os documentos marcados, com confirmação. itens = [{ id, nome }]; col = coleção do Firestore.
// Devolve true quando excluiu, false quando a pessoa cancelou. Erros sobem para quem chamou tratar.
export async function excluirEmMassa(C, col, itens) {
  const lista = itens.filter(x => x && x.id);
  if (!lista.length) return false;
  const nomes = lista.map(x => title(x.nome || "")).filter(Boolean);
  const amostra = nomes.slice(0, 6).join(", ") + (nomes.length > 6 ? `… (+${nomes.length - 6})` : "");
  const ok = await confirmar(
    `Excluir ${lista.length} aluno${lista.length === 1 ? "" : "s"}?`,
    `Vai excluir de vez: ${amostra || lista.length + " itens"}. Isso não dá para desfazer.`,
    { sim: `Sim, excluir ${lista.length}`, nao: "Cancelar", perigo: true }
  );
  if (!ok) return false;
  const { FS, db } = C;
  for (let i = 0; i < lista.length; i += 400) {
    const b = FS.writeBatch(db);
    lista.slice(i, i + 400).forEach(x => b.delete(FS.doc(db, col, x.id)));
    await b.commit();
  }
  return true;
}
