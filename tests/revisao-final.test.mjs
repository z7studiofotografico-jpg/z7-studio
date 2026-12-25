// Defeitos achados na revisão final (24/12/2026): cada teste falhava antes do conserto.
import { test } from "node:test";
import assert from "node:assert/strict";
globalThis.document = globalThis.document || { createElement: () => ({}) };
const { pagoDeNovo, diaDoPagamento, patchPagoInter } = await import("../js/inter-regras.js");
const { patchPago } = await import("../js/pagamentos-site.js");
const { coletarRecebimentos } = await import("../js/pagamentos-coleta.js");
const { avisoDoErro } = await import("../js/erros.js");

test("pagou duas vezes: avisa no segundo pagamento, e não quando é o mesmo visto de novo", () => {
  const pago = patchPago({ valor: 35000, forma: "pix", transaction_nsu: "t1", recibo: "https://recibo/1" }, "2026-12-24");
  assert.equal(pagoDeNovo("repasse", pago, "t1"), false);
  assert.equal(pagoDeNovo("repasse", pago, "t2"), true);
  assert.equal(pagoDeNovo("repasse", { etapa: "NA FILA" }, "t2"), false);
  const inter = patchPagoInter("repasse", {}, { forma: "Pix", valor: 350, ref: "z7abc", data: "2026-12-24" });
  assert.equal(pagoDeNovo("repasse", inter, "z7abc"), false);
  assert.equal(pagoDeNovo("repasse", inter, "z7def"), true);
  assert.equal(pagoDeNovo("leads", { sinalPago: { transacao: "a" } }, "b"), true);
  assert.equal(pagoDeNovo("leads", { sinalPago: { transacao: "a" } }, "a"), false);
  const quit = { valor: 100, parcelas: 1, pagamentos: [{ valor: 100, transacao: "a" }] };
  assert.equal(pagoDeNovo("formandos", quit, "a"), false);
  assert.equal(pagoDeNovo("formandos", quit, "b"), true);
});

test("becas: o mesmo pagamento lido duas vezes não soma duas vezes", () => {
  const pg = { forma: "Pix", valor: 40, ref: "x1", data: "2026-12-24" };
  const um = Object.assign({ valor: 100 }, patchPagoInter("becas", { valor: 100 }, pg));
  assert.equal(um.pago, 40);
  assert.equal(patchPagoInter("becas", um, pg), null);
  const dois = Object.assign({}, um, patchPagoInter("becas", um, { ...pg, valor: 60, ref: "x2" }));
  assert.equal(dois.pago, 100);
  assert.equal(pagoDeNovo("becas", dois, "x2"), false);
  assert.equal(pagoDeNovo("becas", dois, "x3"), true);
});

test("Pix depois das 21h fica no dia de Brasília, não no dia seguinte", () => {
  assert.equal(diaDoPagamento("2026-12-25T01:30:00.000Z", "2026-12-24"), "2026-12-24");
  assert.equal(diaDoPagamento("2026-12-24T15:00:00Z", "2026-12-25"), "2026-12-24");
  assert.equal(diaDoPagamento("2026-12-24", "x"), "2026-12-24");
  assert.equal(diaDoPagamento("", "2026-12-24"), "2026-12-24");
});

test("Recebimentos: ensaio em que a pessoa faltou não entra como dinheiro recebido", () => {
  const e = { cliente: "Ana Teste", data: "2026-12-01", valor: 200, formaPag: "Pix" };
  assert.equal(coletarRecebimentos({ ens: [e] }, "2026-12-24").length, 1);
  assert.equal(coletarRecebimentos({ ens: [{ ...e, status: "faltou" }] }, "2026-12-24").length, 0);
});

test("a mensagem de erro diz a verdade: internet, permissão, aviso do app ou defeito registrado", () => {
  assert.match(avisoDoErro({ code: "unavailable" }).texto, /Sem internet/);
  assert.match(avisoDoErro({ code: "permission-denied" }).texto, /permissão/);
  assert.equal(avisoDoErro(new Error("O Inter não gerou o Pix agora.")).texto, "O Inter não gerou o Pix agora.");
  const d = avisoDoErro(new TypeError("Cannot read properties of undefined"));
  assert.equal(d.defeito, true);
  assert.match(d.texto, /erro no app, não é a internet/);
  assert.equal(avisoDoErro({ code: "ver-como" }).texto, "");
});

test("preço digitado com ponto (teclado do celular): 10.50 é dez e cinquenta, não mil e cinquenta", async () => {
  const { lerReais } = await import("../js/regras.js");
  assert.equal(lerReais("10.50"), 10.5);
  assert.equal(lerReais("10,50"), 10.5);
  assert.equal(lerReais("1.350,50"), 1350.5);
  assert.equal(lerReais("1.350"), 1350);
  const fs = await import("node:fs");
  for (const f of ["entrega-regras", "entrega-site", "precos-colegio", "contrato-kits", "kits-ajustes"]) {
    const s = fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), "utf8");
    assert.match(s, /lerReais\(|= lerReais/, f);
  }
});

test("lembrete de ensaio externo não manda a pessoa para o endereço do estúdio", async () => {
  // sem "document", as telas não ligam os relógios delas (o teste não terminaria)
  const doc = globalThis.document;
  delete globalThis.document;
  const { msgLembrete } = await import("../js/agenda-ensaios.js");
  globalThis.document = doc;
  const x = { cliente: "Ana Teste", data: "2027-01-10", hora: "10:00" };
  assert.match(msgLembrete(x), /aqui no estúdio/);
  assert.doesNotMatch(msgLembrete({ ...x, local: "externo" }), /aqui no estúdio/);
});
