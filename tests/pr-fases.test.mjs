import test from "node:test";
import assert from "node:assert/strict";
import { faseDe, atrasadoFase, contarFases, patchFase, vizinhas, previsaoOk, faseInicial } from "../js/pr-fases.js";

const H = "2026-11-28";
test("etapa da equipe: o valor gravado continua; INTERESSADO sem fase fica em Negociando", () => {
  assert.equal(faseDe({ etapa: "SEPARADO" }), "trabalhar");
  assert.equal(faseDe({ etapa: "INCOMPLETO" }), "trabalhar");
  assert.equal(faseDe({ etapa: "CONTATADO" }), "aguardando");
  assert.equal(faseDe({ etapa: "INTERESSADO" }), "negociando");
  assert.equal(faseDe({ etapa: "INTERESSADO", fase: "retorno" }), "retorno");
  assert.equal(faseDe({ etapa: "INTERESSADO", fase: "interessados" }), "interessados");
  assert.equal(faseDe({ etapa: "PAGO" }), null);
  assert.equal(faseDe({ etapa: "CAÍDO" }), null);
});
test("bolinha: retorno vencido e 3 dias aguardando resposta", () => {
  assert.equal(atrasadoFase({ etapa: "INTERESSADO", fase: "retorno", followup: "2026-11-27" }, H), true);
  assert.equal(atrasadoFase({ etapa: "INTERESSADO", fase: "retorno", followup: H }, H), false);
  assert.equal(atrasadoFase({ etapa: "CONTATADO", ultimo: { em: "2026-11-25T10:00:00Z" } }, H), true);
  assert.equal(atrasadoFase({ etapa: "CONTATADO", ultimo: { em: "2026-11-26T10:00:00Z" } }, H), false);
  assert.equal(atrasadoFase({ etapa: "INTERESSADO", followup: "2026-11-01" }, H), false);
  const c = contarFases(
    [
      { etapa: "SEPARADO" },
      { etapa: "INTERESSADO", fase: "retorno", followup: "2026-11-01" },
      { etapa: "INTERESSADO", fase: "retorno", followup: "2026-12-01" },
      { etapa: "PAGO" }
    ],
    H
  );
  assert.deepEqual(c.retorno, { n: 2, atr: 1 });
  assert.equal(c.trabalhar.n, 1);
});
test("passar de etapa: o que grava (e Provável venda pede tudo)", () => {
  assert.deepEqual(patchFase({ etapa: "SEPARADO" }, "aguardando", {}, H), { etapa: "CONTATADO", fase: null, aguardandoDesde: H });
  assert.equal(patchFase({ etapa: "CONTATADO" }, "retorno").fase, "retorno");
  // depois da prévia: continua INTERESSADO (a próxima mensagem é a da prévia), só a fase muda
  assert.deepEqual(patchFase({ etapa: "INTERESSADO", fase: "negociando" }, "aguardando", {}, H), {
    etapa: "INTERESSADO",
    fase: "aguardando",
    aguardandoDesde: H
  });
  assert.equal(faseDe({ etapa: "INTERESSADO", fase: "aguardando" }), "aguardando");
  assert.equal(patchFase({ etapa: "INTERESSADO", previsto: { kit: "x" } }, "negociando").previsto, null);
  assert.deepEqual(vizinhas("trabalhar"), [null, "negociando"]);
  assert.deepEqual(vizinhas("negociando"), ["trabalhar", "aguardando"]);
  assert.deepEqual(vizinhas("interessados"), ["retorno", null]);
  assert.equal(previsaoOk({ kit: "Kit PR", valor: 350, forma: "Pix", data: "2026-12-01" }), true);
  assert.equal(previsaoOk({ kit: "Kit PR", valor: 0, forma: "Pix", data: "2026-12-01" }), false);
  assert.equal(previsaoOk({ kit: "", valor: 350, forma: "Pix", data: "2026-12-01" }), false);
});
test("reorganização dos que já estavam em Provável venda", () => {
  assert.equal(faseInicial({ objecoes: ["Achou caro", "Não responde"] }), "aguardando");
  assert.equal(faseInicial({ objecoes: ["Sem dinheiro agora"] }), "retorno");
  assert.equal(faseInicial({ retorno: { data: "2026-12-01" } }), "retorno");
  assert.equal(faseInicial({ objecoes: ["Achou caro"] }), "negociando");
  assert.equal(faseInicial({}), "negociando");
});
