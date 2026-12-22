import { test } from "node:test";
import assert from "node:assert/strict";
import { contatosComNome, nomeContato, espalharNome } from "../js/nome-aluno.js";

test("o contato do aluno tem sempre o nome do cadastro", () => {
  const it = { nome: "Nome Novo" };
  assert.equal(nomeContato(it, { tipo: "Formando", nome: "Nome Antigo" }), "Nome Novo");
  assert.equal(nomeContato(it, { tipo: "Mãe", nome: "Mae Exemplo" }), "Mae Exemplo");
  assert.deepEqual(
    contatosComNome(
      [
        { tipo: "Formando", nome: "Nome Antigo", tel: "1" },
        { tipo: "Pai", nome: "Pai Exemplo" }
      ],
      "Nome Novo"
    ).map(c => c.nome),
    ["Nome Novo", "Pai Exemplo"]
  );
});

test("trocar o nome muda os outros cadastros do mesmo aluno, e só dele", async () => {
  const base = {
    "repasse/a": { nome: "Ana Lima", nomeBusca: "ANA LIMA", codigo: "26X-01" },
    "alugueis/b": { nome: "ANA LIMA", nomeBusca: "ANA LIMA", codigo: "26X-01", contatos: [{ tipo: "Formando", nome: "Ana Lima" }] },
    "formandos/c": { nome: "Bruno Reis", codigo: "26X-01" }, // mesmo ID, outra pessoa: não mexe
    "previasSite/lk": { nome: "Ana Lima" }
  };
  const FS = {
    collection: (_d, c) => c,
    where: (k, _o, v) => [k, v],
    query: (c, ...w) => ({ c, w }),
    doc: (_d, c, id) => c + "/" + id,
    getDocs: async q => ({
      docs: Object.entries(base)
        .filter(([k, x]) => k.startsWith(q.c + "/") && q.w.every(([f, v]) => x[f] === v))
        .map(([k, x]) => ({ id: k.split("/")[1], data: () => x }))
    }),
    updateDoc: async (k, p) => Object.assign(base[k], p)
  };
  const antes = { id: "a", linkPrevia: "lk", ...base["repasse/a"] };
  assert.equal(await espalharNome({ FS, db: {}, isAdmin: true }, "repasse", antes, "Anita Souza"), 1);
  assert.equal(base["alugueis/b"].nomeBusca, "ANITA SOUZA");
  assert.equal(base["alugueis/b"].contatos[0].nome, "Anita Souza");
  assert.equal(base["formandos/c"].nome, "Bruno Reis");
  assert.equal(base["previasSite/lk"].nome, "Anita Souza");
  assert.equal(await espalharNome({ FS, db: {}, isAdmin: true }, "repasse", antes, "ana lima"), 0);
});
