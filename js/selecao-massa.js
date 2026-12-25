// Excluir em massa nas listas (08/12/2026): modo seleção reutilizável + exclusão em lote com proteção.
// A linha de cada aluno vira uma caixa de marcar (linhaGenerica com o.selecao). Quem já tem pagamento, cobrança ou
// produto no estoque é protegido: fica de fora da exclusão (use o ✏️ Editar para mudar, ou apague um por um).
import { el, title } from "./ui.js";
import * as U from "./util.js";
import { confirmar, registrarLote } from "./confirmar.js";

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

// Exclui em lote os itens marcados, com confirmação e proteção. itens = objetos com { id, nome, ... }; col = coleção.
// o.protegido(item) = true para quem não pode ser apagado em massa (pagamento, cobrança, beca fora). Mostra o toast
// do resultado e devolve true quando apagou algo (para o chamador sair do modo seleção).
export async function excluirEmMassa(C, col, itens, o = {}) {
  const lista = itens.filter(x => x && x.id);
  if (!lista.length) return false;
  const protegido = o.protegido || (() => false);
  const presos = lista.filter(protegido);
  const vai = lista.filter(x => !protegido(x));
  if (!vai.length) {
    U.toast("Todos os selecionados têm pagamento, cobrança ou produto no estoque — apague um por um, se precisar.");
    return false;
  }
  const nomes = vai.map(x => title(x.nome || "")).filter(Boolean);
  const amostra = nomes.slice(0, 6).join(", ") + (nomes.length > 6 ? `… (+${nomes.length - 6})` : "");
  const avisoPresos = presos.length ? `\n${presos.length} com pagamento/cobrança/produto ficam de fora (não dá para apagar em massa).` : "";
  const ok = await confirmar(
    `Excluir ${vai.length} aluno${vai.length === 1 ? "" : "s"}?`,
    `Vai excluir de vez: ${amostra || vai.length + " itens"}. Isso não dá para desfazer.${avisoPresos}`,
    { sim: `Sim, excluir ${vai.length}`, nao: "Cancelar", perigo: true }
  );
  if (!ok) return false;
  const { FS, db } = C;
  const registrar = quais => registrarLote(C, col, quais, `${quais.length} aluno${quais.length === 1 ? "" : "s"} excluídos em lote`);
  // (22/12/2026) PR e Formatura: apaga como o 🗑️ do cartão, com as fotos da prévia, o link e os telefones do índice
  if (o.apagar) {
    let n = 0;
    try {
      for (const x of vai) {
        await o.apagar(x);
        n++;
        if (n < vai.length) U.toast(`Excluindo… ${n} de ${vai.length}`);
      }
    } catch (e) {
      console.warn("[Z7] exclusão em lote", e);
      await registrar(vai.slice(0, n));
      U.toast(`Parou em ${n} de ${vai.length}. Confira a internet e exclua os que faltam.`);
      return n > 0;
    }
  } else
    for (let i = 0; i < vai.length; i += 400) {
      const b = FS.writeBatch(db);
      vai.slice(i, i + 400).forEach(x => b.delete(FS.doc(db, col, x.id)));
      await b.commit();
    }
  await registrar(vai);
  U.toast(
    `${vai.length} excluído${vai.length === 1 ? "" : "s"}` +
      (presos.length ? ` · ${presos.length} protegido${presos.length === 1 ? "" : "s"} ficaram` : "")
  );
  return true;
}

// Gerenciador do modo seleção de uma lista. Guarda o estado e entrega as peças prontas, para a tela usar pouquíssimas
// linhas: botao() liga/desliga; paraLinha() vira o o.selecao da linhaGenerica; barra() desenha a barra no fim do desenho.
// C = contexto; o = { col, box, protegido, apagar(item) }. redesenhar = função que redesenha a lista da tela.
export function montarSelecao(C, o) {
  const sel = new Set();
  let modo = false,
    atualizar = null;
  return {
    get ativo() {
      return modo;
    },
    botao(redesenhar) {
      return U.mkBtn("🗑️ Excluir alunos em lote", "", () => {
        modo = !modo;
        sel.clear();
        redesenhar();
      });
    },
    paraLinha() {
      if (!modo) return null;
      return {
        ativo: true,
        marcado: id => sel.has(id),
        alternar: id => {
          sel.has(id) ? sel.delete(id) : sel.add(id);
          if (atualizar) atualizar();
        }
      };
    },
    barra(itens, redesenhar) {
      if (!o.box) return;
      if (!modo || !C.isAdmin) {
        o.box.hidden = true;
        o.box.innerHTML = "";
        atualizar = null;
        return;
      }
      const porId = new Map(itens.map(i => [i.id, i]));
      atualizar = barraSelecao(o.box, {
        sel,
        idsVisiveis: itens.map(i => i.id),
        onMarcarTodos: todos => {
          itens.forEach(i => (todos ? sel.delete(i.id) : sel.add(i.id)));
          redesenhar();
        },
        onSair: () => {
          modo = false;
          sel.clear();
          redesenhar();
        },
        onExcluir: async () => {
          const marcados = [...sel].map(id => porId.get(id)).filter(Boolean);
          const col = typeof o.col === "function" ? o.col() : o.col;
          try {
            if (await excluirEmMassa(C, col, marcados, { protegido: o.protegido, apagar: o.apagar })) {
              modo = false;
              sel.clear();
              redesenhar();
            }
          } catch (e) {
            C.handleErr(e);
          }
        }
      });
    }
  };
}
