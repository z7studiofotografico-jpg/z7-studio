// Nome do aluno igual em todo lugar (22/12/2026, pedido do Adriano): trocou o nome no cadastro, troca também no
// contato "Aluno" (telefone dele), nos outros cadastros da mesma pessoa (mesmo ID e mesmo nome antigo no PR, na
// Formatura, no aluguel de becas e na venda antecipada) e no link da prévia.
import * as U from "./util.js";

const COLECOES = ["repasse", "formaturaAlunos", "alugueis", "formandos"];
// o contato "Formando" é o próprio aluno: o nome dele é sempre o do cadastro
export const contatosComNome = (contatos, nome) =>
  (contatos || []).map(c => (c && c.tipo === "Formando" ? Object.assign({}, c, { nome }) : c));
export const nomeContato = (it, c) => (c && c.tipo === "Formando" ? it.nome : (c && c.nome) || "");

// antes = o aluno como estava; col = a lista onde o nome foi trocado. Devolve quantos outros cadastros mudaram
export async function espalharNome(C, col, antes, nome) {
  if (!nome || U.chave(nome) === U.chave(antes.nome || "")) return 0;
  const { FS, db } = C;
  let n = 0;
  if (antes.codigo)
    for (const c of COLECOES)
      try {
        const filtros = [FS.where("codigo", "==", antes.codigo)];
        if (!C.isAdmin) filtros.push(FS.where("respEmail", "==", C.email));
        const s = await FS.getDocs(FS.query(FS.collection(db, c), ...filtros));
        for (const d of s.docs) {
          const x = d.data();
          if ((c === col && d.id === antes.id) || U.chave(x.nome || "") !== U.chave(antes.nome || "")) continue;
          const patch = { nome, atualizadoEm: new Date().toISOString() };
          if ("nomeBusca" in x) patch.nomeBusca = U.chave(nome);
          if (x.contatos) patch.contatos = contatosComNome(x.contatos, nome);
          await FS.updateDoc(FS.doc(db, c, d.id), patch);
          n++;
        }
      } catch (e) {
        console.warn("[Z7] nome do aluno em", c, e); // sem acesso a essa lista: segue com as outras
      }
  if (antes.linkPrevia)
    try {
      const { nomeCurto, COLECAO } = await import("./link-previa.js");
      await FS.updateDoc(FS.doc(db, COLECAO, antes.linkPrevia), { nome: nomeCurto(nome).slice(0, 80) });
    } catch (e) {
      console.warn("[Z7] nome no link da prévia", e);
    }
  return n;
}
