import { test } from "node:test";
import assert from "node:assert/strict";
import { docId, faltando, slug } from "../js/repasse-dados.js";

test("identificador estável (reimportar não duplica) e o que falta para entrar na fila", () => {
  const d = { ano: 2025, escola: "Colégio Alfa", codigo: "12", nome: "Lia Souza" };
  assert.equal(docId(d, 0), docId({ ...d }, 99));
  assert.equal(slug("Colégio Alfa"), "colegio-alfa");
  assert.deepEqual(faltando({ escola: "X", ano: 2025, nome: "Lia", contatos: [] }), ["responsável", "telefone"]);
  assert.deepEqual(faltando({ escola: "X", ano: 2025, nome: "Lia", contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "1" }] }), []);
});

test("situação e endereço do cartão do PR", async () => {
  const { situacaoTxt, enderecoTxt } = await import("../js/repasse-dados.js");
  assert.equal(situacaoTxt({ etapa: "CONTATADO", followup: "2026-10-20" }, "late"), "Atrasado desde 20/10");
  assert.equal(situacaoTxt({ etapa: "SEPARADO" }, "none"), "Sem data de contato");
  assert.equal(situacaoTxt({ etapa: "PAGO", pagoEm: "2026-10-01" }, "none"), "Pago em 01/10 · ⚠️ falta combinar entrega ou retirada");
  assert.equal(
    situacaoTxt({ etapa: "PAGO", pagoEm: "2026-10-01", entregaTipo: "Entrega em casa", entregaData: "2026-10-05" }, "none"),
    "Pago em 01/10 · entrega em casa em 05/10 · ⚠️ endereço não confirmado"
  );
  assert.equal(situacaoTxt({ etapa: "NA FILA" }, "none"), "Ainda na fila");
  const end = { rua: "RUA DA PAZ", numero: "10", bairro: "CENTRO", cidade: "NILÓPOLIS" };
  assert.equal(enderecoTxt({ etapa: "PAGO", entregaTipo: "Entrega em casa", endereco: end }), "Rua da Paz, 10 · Centro · Nilópolis");
  assert.equal(enderecoTxt({ etapa: "PAGO", entregaTipo: "Retirada no estúdio", endereco: end }), "");
});

test("histórico da planilha no cartão: status (CAÍDO), observação/motivo, vendedor e pagamento; ignora '-'", async () => {
  const { historicoPlanilha } = await import("../js/repasse-dados.js");
  const d = { statusOrig: "CAIDO", obs: "mãe desempregada · Motivo: sem dinheiro", vendedor: "ROBERTO" };
  assert.equal(historicoPlanilha(d), "Status: CAIDO · mãe desempregada · Motivo: sem dinheiro · Vendedor: ROBERTO");
  assert.equal(historicoPlanilha({ statusOrig: "-", obs: "" }), "");
});

test("prazo de entrega: pagamento + 20 dias, verde · amarelo (3 dias) · vermelho (no dia e atrasado)", async () => {
  const { prazoEntrega } = await import("../js/repasse-dados.js");
  const p = h => prazoEntrega({ etapa: "PAGO", pagoEm: "2026-11-10" }, h);
  assert.equal(p("2026-11-10").fim, "2026-11-30");
  assert.equal(p("2026-11-26").cor, "verde");
  assert.equal(p("2026-11-27").cor, "amarelo");
  assert.match(p("2026-11-29").texto, /falta 1 dia$/);
  assert.equal(p("2026-11-30").cor, "vermelho");
  assert.match(p("2026-12-02").texto, /atrasada 2 dias \(prazo era 30\/11\)/);
  // virada de mês e de ano
  assert.equal(prazoEntrega({ etapa: "PAGO", pagoEm: "2026-12-20" }, "2026-12-20").fim, "2027-01-09");
  // só para quem pagou e ainda não recebeu
  assert.equal(prazoEntrega({ etapa: "ENTREGUE", pagoEm: "2026-11-10" }, "2026-11-12"), null);
  assert.equal(prazoEntrega({ etapa: "PAGO" }, "2026-11-12"), null);
});

test("motivo de Caído por preço (oferecer o Paspatur antes)", async () => {
  const { motivoPreco } = await import("../js/repasse-dados.js");
  ["Achou caro", "ACHOU CARO DEMAIS", "sem condições agora", "o preço não cabe", "está sem dinheiro", "caríssimo"].forEach(m =>
    assert.equal(motivoPreco(m), true, m)
  );
  ["Já comprou com outra empresa", "Carolina não quer", "não responde mais", ""].forEach(m => assert.equal(motivoPreco(m), false, m));
});

test("situação do cartão nas etapas da equipe (28/11/2026)", async () => {
  const { situacaoTxt } = await import("../js/repasse-dados.js");
  assert.equal(situacaoTxt({ etapa: "INTERESSADO", fase: "negociando", objecaoAtual: "Achou caro" }, "none"), "Objeção: Achou caro");
  assert.match(
    situacaoTxt(
      { etapa: "INTERESSADO", fase: "interessados", previsto: { kit: "Kit PR", valor: 297, forma: "Pix", data: "2026-12-02" } },
      "later"
    ),
    /Pagar em 02\/12: Kit PR · R\$ 297,00 · Pix/
  );
  assert.match(situacaoTxt({ etapa: "INTERESSADO", fase: "retorno", followup: "2026-11-01" }, "late"), /Passou da data: 01\/11/);
  assert.equal(situacaoTxt({ etapa: "CONTATADO", ultimo: { em: "2020-01-01T00:00:00Z" } }, "none"), "⚠️ Sem resposta há 3 dias ou mais");
});
