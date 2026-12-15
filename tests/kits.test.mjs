// (15/12/2026) PR e Paspatur numa venda só: a tabela dos 3 kits, os textos do link e o kit do aluno
import { test } from "node:test";
import assert from "node:assert/strict";
import { KITS, kitDe, tabelaKits, precosDoKit, camposLinkKits, parcelaTxt, textosDoKit } from "../js/kits.js";
import { dadosLink } from "../js/link-previa.js";
import { patchPago } from "../js/pagamentos-site.js";

test("os 3 kits, do mais completo ao mais barato (o Kit Completo em primeiro)", () => {
  assert.deepEqual(KITS, ["completo", "pr", "paspatur"]);
});

test("os itens: sem a cor da moldura; o Paspatur sem as fotos digitais (R$ 7 cada) e com as 12 fotos", async () => {
  const { ITENS_KIT } = await import("../js/kits.js");
  assert.ok(!JSON.stringify(ITENS_KIT).includes("preta"));
  assert.ok(!ITENS_KIT.paspatur.includes("As fotos digitais"));
  assert.ok(ITENS_KIT.paspatur.some(x => /R\$ 7 cada/.test(x)));
  assert.ok(ITENS_KIT.paspatur.some(x => /1 de 21x29, 2 de 10x15, 3 de 5x7 e 6 de 3x4/.test(x)));
});

test("valores padrão: Pix, cartão com a taxa do link e parcelas", () => {
  const t = tabelaKits({});
  assert.deepEqual(t.paspatur, { pix: 155, cartao: 174, parcelas: 2, freteGratis: false });
  assert.deepEqual(t.pr, { pix: 270, cartao: 299.7, parcelas: 3, freteGratis: true });
  assert.deepEqual(t.completo, { pix: 360, cartao: 399.9, parcelas: 3, freteGratis: true });
  assert.equal(parcelaTxt({}, "paspatur"), "2x de R$ 87,00");
  assert.equal(parcelaTxt({}, "pr"), "3x de R$ 99,90");
  assert.equal(parcelaTxt({}, "completo"), "3x de R$ 133,30");
});

test("Ajustes por cima do padrão; campo em branco (0) usa o padrão", () => {
  const P = { kits: { pr: { pix: 250, cartao: 0, parcelas: 0, freteGratis: false } } };
  const t = tabelaKits(P);
  assert.equal(t.pr.pix, 250);
  assert.equal(t.pr.cartao, 299.7);
  assert.equal(t.pr.parcelas, 3);
  assert.equal(t.pr.freteGratis, false);
  assert.equal(t.completo.pix, 360);
});

test("o kit do aluno: vazio é Kit PR; os antigos vendidos como Paspatur continuam Paspatur", () => {
  assert.equal(kitDe({}), "pr");
  assert.equal(kitDe({ vendaComo: null }), "pr");
  assert.equal(kitDe({ vendaComo: "paspatur" }), "paspatur");
  assert.equal(kitDe({ vendaComo: "completo" }), "completo");
  assert.equal(kitDe({ vendaComo: "outra" }), "pr");
});

test("os campos de preço que o app já lia seguem o kit (Linha de Frente e Repasse iguais, sem última oferta)", () => {
  const p = precosDoKit({}, "completo");
  assert.equal(p.lfPix, 360);
  assert.equal(p.kitPromo, 360);
  assert.equal(p.lfCartao, 399.9);
  assert.equal(p.kitCartao, 399.9);
  assert.equal(p.lfParcelas, 3);
  assert.equal(p.kitFinal, 0);
});

test("o link do PR leva as 3 opções no formato que a página e o pagar.php leem", () => {
  const c = camposLinkKits({});
  assert.equal(c.kit, "kits");
  assert.equal(c.precoPas, "R$ 155,00");
  assert.equal(c.cartaoPR, "R$ 299,70 no cartão · até 3x sem juros");
  assert.equal(c.precoComp, "R$ 360,00");
  assert.equal(c.frete, "completo,pr");
  assert.equal(c.preco, c.precoPR);
  assert.equal(textosDoKit({}, "paspatur").cartao, "R$ 174,00 no cartão · até 2x sem juros");
  // tamanhos que as regras do banco conferem
  for (const k of ["precoPas", "precoPR", "precoComp"]) assert.ok(c[k].length <= 40);
  for (const k of ["cartaoPas", "cartaoPR", "cartaoComp"]) assert.ok(c[k].length <= 90);
});

test("dadosLink: PR com as 3 opções e o kit escolhido em destaque; Formatura, um kit só", () => {
  const it = { nome: "MARIA DA SILVA SANTOS", escola: "CIEP 336", vendaComo: "paspatur", turma: "3001" };
  const r = { fotos: [{ id: "a" }] };
  const pr = dadosLink(it, r, "", "Roberto", new Date("2026-12-15T12:00:00Z"), "", {});
  assert.equal(pr.kit, "kits");
  assert.equal(pr.destaque, "paspatur");
  assert.equal(pr.precoPR, "R$ 270,00");
  assert.equal(pr.nome, "Maria Santos");
  const f = dadosLink({ nome: "Ana", escola: "X" }, r, "R$ 100,00", "Roberto", new Date(), "");
  assert.equal(f.kit, "pr");
  assert.equal(f.precoPR, undefined);
});

test("pago pelo site: o kit que a família escolheu fica marcado no aluno", () => {
  const base = { valor: 36000, forma: "pix", transaction_nsu: "t1", order_nsu: "abc-1", em: "x" };
  assert.equal(patchPago(Object.assign({ kit: "completo" }, base)).vendaComo, "completo");
  assert.equal(patchPago(Object.assign({ kit: "pr" }, base)).vendaComo, null);
  assert.ok(!("vendaComo" in patchPago(base))); // link antigo: não mexe no kit
  assert.equal(patchPago(base).valor, 360);
});
