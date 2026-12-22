// (22/12/2026) uma leitura só para várias telas, e a leitura das vendas guardada até alguém gravar
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerUmaVez, lerColegios, acompanhar, desligarParadas, abertosPR, avisarGravacao, gravacoes } from "../js/leitura-unica.js";
import { fontesDoResumo, conferidosNaLeitura } from "../js/resumo-gerar.js";
import { diaDoLimite } from "../js/leituras-dia.js";

const espera = (ms = 5) => new Promise(r => setTimeout(r, ms));
const documento = (id, d) => ({ id, data: () => d });
function banco(email, dados = {}) {
  const b = { ouvidas: 0, desligadas: 0, lidas: [], erro: null, avisar: null };
  const FS = {
    collection: (_, n) => n,
    where: (...a) => a,
    limit: n => ["limit", n],
    query: (n, ...f) => ({ n, f }),
    onSnapshot(q, o, ok, falhou) {
      b.ouvidas++;
      assert.equal(o.includeMetadataChanges, true);
      b.avisar = (docs, fromCache, mudou = docs) => ok({ docs, docChanges: () => mudou, metadata: { fromCache } });
      b.falhar = falhou;
      if (b.auto !== false) setTimeout(() => b.avisar(dados[q.n || q] || [], false));
      return () => b.desligadas++;
    },
    getDocs: async q => {
      b.lidas.push(q.n);
      return { docs: dados[q.n] || [] };
    }
  };
  b.C = { FS, db: {}, email, isAdmin: true, pode: () => true, P: { versaoDados: 99 }, carteira: n => ({ n, f: [] }) };
  return b;
}

test("duas telas pedem os colégios: o banco lê uma vez, e cada uma recebe a sua cópia", async () => {
  const b = banco("a@z", { instituicoes: [documento("c1", { nome: "Alfa" })] });
  const [x, y] = await Promise.all([lerColegios(b.C), lerColegios(b.C)]);
  assert.deepEqual(x, [{ id: "c1", nome: "Alfa" }]);
  x[0].nome = "mudei";
  assert.equal(y[0].nome, "Alfa");
  await lerColegios(b.C);
  assert.equal(b.ouvidas, 1);
});
test("a cópia do aparelho não basta: espera o servidor; sem uso, desliga e lê de novo depois", async () => {
  const b = banco("b@z");
  b.auto = false;
  let veio = null;
  const p = lerUmaVez(b.C, "k", () => "q").then(d => (veio = d));
  b.avisar([documento("velho", {})], true);
  await espera();
  assert.equal(veio, null);
  b.avisar([documento("novo", {})], false);
  await p;
  assert.equal(veio[0].id, "novo");
  desligarParadas(Date.now() + 19 * 60000);
  assert.equal(b.desligadas, 0);
  desligarParadas(Date.now() + 21 * 60000);
  assert.equal(b.desligadas, 1);
});
test("quem acompanha recebe as mudanças, não o aviso de 'conferido'; e segura a lista ligada", async () => {
  const b = banco("c@z");
  b.auto = false;
  let n = 0;
  const parar = acompanhar(b.C, "k", () => "q", () => n++);
  b.avisar([documento("1", {})], true);
  b.avisar([documento("1", {})], false, []);
  assert.equal(n, 1);
  b.avisar([documento("1", {}), documento("2", {})], false);
  assert.equal(n, 2);
  desligarParadas(Date.now() + 99 * 60000);
  assert.equal(b.desligadas, 0);
  parar();
  desligarParadas(Date.now() + 99 * 60000);
  assert.equal(b.desligadas, 1);
});
test("sem acesso: avisa o erro e tenta de novo na próxima", async () => {
  const b = banco("d@z");
  b.auto = false;
  const p = lerUmaVez(b.C, "k", () => "q");
  b.falhar(new Error("permission-denied"));
  await assert.rejects(p);
  lerUmaVez(b.C, "k", () => "q").catch(() => {});
  assert.equal(b.ouvidas, 2);
  b.falhar(new Error("fim"));
});
test("alunos em andamento: a equipe lê só os dela; só Linha de Frente, só o ano atual", () => {
  const b = banco("e@z");
  const equipe = Object.assign({}, b.C, { isAdmin: false, pode: m => m === "lf" });
  const filtros = c => JSON.stringify(abertosPR(c)[1]().f);
  assert.ok(!filtros(b.C).includes("respEmail"));
  assert.ok(filtros(equipe).includes('"respEmail","==","e@z"') && filtros(equipe).includes('"ano","==",' + new Date().getFullYear()));
});
test("vendas: a mesma leitura serve às telas, até gravar; a conferida entra sem ler de novo", async () => {
  const b = banco("f@z", { repasse: [documento("r1", { etapa: "PAGO", pagoEm: "2026-12-01", conferido: false })] });
  const f1 = await fontesDoResumo(b.C);
  const n = b.lidas.length;
  assert.equal(await fontesDoResumo(b.C), f1);
  avisarGravacao("atividades"); // não entra nas contas
  assert.equal(await fontesDoResumo(b.C), f1);
  const antes = gravacoes();
  avisarGravacao("repasse/r1");
  await conferidosNaLeitura([{ ref: { path: "repasse/r1" }, patch: { conferido: true } }], antes);
  const f2 = await fontesDoResumo(b.C);
  assert.equal(f2.prs[0].conferido, true);
  assert.equal(b.lidas.length, n);
  avisarGravacao("repasse/r1");
  await fontesDoResumo(b.C);
  assert.equal(b.lidas.length, 2 * n);
  await fontesDoResumo(b.C, true);
  assert.equal(b.lidas.length, 3 * n);
});
test("o dia do limite vira à meia-noite da Califórnia", () => {
  assert.equal(diaDoLimite(new Date("2026-12-23T07:30:00Z")), "2026-12-22");
  assert.equal(diaDoLimite(new Date("2026-12-23T08:30:00Z")), "2026-12-23");
});
