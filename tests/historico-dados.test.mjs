import test from "node:test";
import assert from "node:assert/strict";
import { limparNome, chaveColegio, colegiosNosAnos, destaques } from "../js/historico-dados.js";

test("histórico: nome limpo, tipo (PR ou formatura), turma e mesmo colégio em anos diferentes", () => {
  assert.deepEqual(limparNome("FORMATURA - C. E. JOAO PAULO II - 2025"), { nome: "C. E. JOAO PAULO II", tipo: "formatura", turma: 2025 });
  assert.deepEqual(limparNome("COLEGIO ESTADUAL JOAO PAULO II (FORMATURA)"), {
    nome: "COLEGIO ESTADUAL JOAO PAULO II",
    tipo: "formatura",
    turma: null
  });
  assert.deepEqual(limparNome("PR - CIEP 384 GONÇALVES DIAS (ARARUAMA) 2023"), {
    nome: "CIEP 384 GONÇALVES DIAS (ARARUAMA)",
    tipo: "pr",
    turma: 2023
  });
  assert.equal(chaveColegio("C.E JOÃO CARDOSO (NILOPOLIS)"), chaveColegio("E. E. JOÃO CARDOSO"));
  assert.equal(chaveColegio("CIEP225 - MARIO QUINTANA (CAMPO GRANDE)"), "CIEP 225");
  assert.notEqual(chaveColegio("C.E SANTO ANTONIO"), chaveColegio("C. E SANTO ANTONIO DE PADUA"));
});
test("histórico: o mesmo colégio em vários anos e os destaques", () => {
  const ano = (a, cs) => ({
    ano: a,
    colegios: cs.map(([nome, alunos, vendas]) => ({ nome, tipo: "pr", chave: chaveColegio(nome), alunos, vendas, total: vendas * 35000 }))
  });
  const h21 = ano(2021, [
    ["E.E. NUTA BARTLET JAMES", 44, 17],
    ["C.E SANTO ANTONIO", 50, 10]
  ]);
  const h22 = ano(2022, [
    ["C. E NUTA BARLET JAMES", 44, 17],
    ["C.E SANTO ANTONIO", 54, 13],
    ["C. E SANTO ANTONIO DE PADUA", 26, 8]
  ]);
  const rep = colegiosNosAnos([h21, h22]);
  const nuta = rep.find(x => /NUTA/.test(x.nome));
  assert.ok(nuta && nuta.anos[2021] && nuta.anos[2022], "erro de digitação no nome não separa o colégio");
  const santo = rep.find(x => x.nome === "C.E SANTO ANTONIO");
  assert.ok(santo && santo.anos[2022].alunos === 54, "Santo Antônio e Santo Antônio de Pádua continuam separados");
  const d = destaques(h22, h21);
  assert.match(d.join(" "), /Melhor conversão/);
  assert.match(d.join(" "), /em relação a 2021/);
});
