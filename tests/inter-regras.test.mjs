import test from "node:test";
import assert from "node:assert/strict";
import {
  opcoesParcelas,
  refParcelas,
  dividirValor,
  cpfValido,
  parcelaParaEmitir,
  cobrancaAtual,
  corpoCobranca,
  faltaParaEmitir,
  textoPagarInter,
  formaInter,
  registrarParcelas,
  cobrancaJaPaga,
  vencsDaCobranca
} from "../js/inter-regras.js";
import { numeroDa, vencsAoMudar } from "../js/regras.js";
import { patchParcela, parcelasPagas } from "../js/pagamentos-site.js";

const base = { nome: "MARIA DA SILVA", cpf: "529.982.247-25", valor: 300, parcelas: 3, primeiroVenc: "2026-12-10", status: "ativo" };

test("CPF: valida os dígitos", () => {
  assert.equal(cpfValido("529.982.247-25"), true);
  assert.equal(cpfValido("111.111.111-11"), false);
  assert.equal(cpfValido("12345678900"), false);
  assert.deepEqual(faltaParaEmitir({ nome: "A" }), ["CPF"]);
  assert.deepEqual(faltaParaEmitir({ nome: "A", cpf: "123" }), ["CPF inválido"]);
});

test("gera a próxima parcela só dentro da janela de 10 dias", () => {
  assert.equal(parcelaParaEmitir(base, "2026-11-20"), null);
  const p = parcelaParaEmitir(base, "2026-12-01");
  assert.deepEqual(p, {
    n: 1,
    num: 1,
    venc: "2026-12-10",
    vencOriginal: "2026-12-10",
    valor: 100,
    principal: 100,
    multa: 0,
    juros: 0,
    diasAtraso: 0
  });
  // já gerada e em aberto: não gera de novo
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { cobInter: { n: 1, situacao: "A_RECEBER" } }), "2026-12-01"), null);
  // "Gerar agora" fora da janela
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { cobInter: { pedido: true } }), "2026-11-01").n, 1);
});

test("parcela atrasada vence hoje + 3 (o Inter não aceita data passada) e já leva multa/juros", () => {
  const p = parcelaParaEmitir(base, "2026-12-20");
  assert.equal(p.venc, "2026-12-23");
  assert.equal(p.vencOriginal, "2026-12-10");
  // 10 dias de atraso: multa 2% (2,00) + juros 1%/mês pro rata (10/30 → 0,33) = 102,33
  assert.equal(p.principal, 100);
  assert.equal(p.multa, 2);
  assert.equal(p.juros, 0.33);
  assert.equal(p.valor, 102.33);
  assert.equal(p.diasAtraso, 10);
});

test("não gera para quitado, desistente ou sem valor", () => {
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { status: "desistiu" }), "2026-12-05"), null);
  const pagos = [{ valor: 100 }, { valor: 100 }, { valor: 100 }];
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { pagamentos: pagos }), "2026-12-05"), null);
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { valor: 0 }), "2026-12-05"), null);
});

test("cobrança atual só vale para a parcela devida e em aberto", () => {
  const c = { n: 1, situacao: "A_RECEBER", pix: "000201...", linha: "0779..." };
  assert.equal(cobrancaAtual(Object.assign({}, base, { cobInter: c })), c);
  assert.equal(cobrancaAtual(Object.assign({}, base, { cobInter: Object.assign({}, c, { situacao: "RECEBIDO" }) })), null);
  assert.equal(cobrancaAtual(Object.assign({}, base, { pagamentos: [{ valor: 100 }], cobInter: c })), null);
});

test("corpo da cobrança: CPF só dígitos e, sem endereço do aluno, o endereço e o CEP do colégio", () => {
  const inst = { endereco: { cep: "26553-090", rua: "Rua São João", numero: "10", bairro: "Centro", cidade: "Mesquita" } };
  const c = corpoCobranca(base, inst, { n: 1, venc: "2026-12-10", valor: 100 }, "Z7abc");
  assert.equal(c.pagador.cpfCnpj, "52998224725");
  assert.equal(c.pagador.endereco, "Rua Sao Joao");
  assert.equal(c.pagador.cidade, "Mesquita");
  assert.equal(c.pagador.cep, "26553090");
  // colégio sem CEP: não gera (nunca usa o CEP do estúdio)
  assert.deepEqual(faltaParaEmitir(base, { endereco: { rua: "Rua X" } }), ["CEP (do aluno ou do colégio)"]);
  assert.deepEqual(faltaParaEmitir(base, inst), []);
  // o aluno passou o CEP: vale o dele, mesmo sem a rua
  const al = Object.assign({}, base, { endereco: { cep: "26510000" } });
  assert.deepEqual(faltaParaEmitir(al, { endereco: { rua: "Rua X" } }), []);
  assert.equal(corpoCobranca(al, inst, { n: 1, venc: "2026-12-10", valor: 100 }, "Z7abc").pagador.cep, "26510000");
  assert.equal(c.valorNominal, 100);
  assert.deepEqual(c.formasRecebimento, ["BOLETO", "PIX"]);
});

test("texto e forma do pagamento", () => {
  // (03/12/2026) vai só o link da página de pagamento, nunca o código solto (colado do WhatsApp vinha com https://)
  const linha = "07790001161234567890123456789012345678901234567";
  const t = textoPagarInter({ pix: "PIX CODE", linha, codigo: "abc", valor: 3, venc: "2026-12-06" }, { nome: "maria da silva" });
  assert.match(t, /abrir o boleto/);
  const u = new URL(t.match(/https:\S+/)[0]);
  assert.equal(u.origin + u.pathname, "https://z7studio.com.br/previas-api/pague.php");
  assert.equal(u.searchParams.get("t"), "boleto");
  assert.equal(u.searchParams.get("p"), "PIX CODE");
  assert.equal(u.searchParams.get("l"), linha);
  assert.equal(u.searchParams.get("v"), "300");
  assert.equal(u.searchParams.get("n"), "Maria");
  assert.doesNotMatch(t, /PIX CODE/);
  const sp = textoPagarInter({ pix: "PIXCODE", linha }, { boleto: false });
  assert.match(sp, /pagar por Pix/);
  assert.equal(new URL(sp.match(/https:\S+/)[0]).searchParams.get("l"), null);
  assert.equal(formaInter("PIX"), "Pix");
  assert.equal(formaInter("BOLETO"), "Boleto");
});

test("cartão da parcela: registra uma vez e pede para cancelar o boleto do Inter", () => {
  const f = Object.assign({}, base, { cobInter: { n: 1, situacao: "A_RECEBER" } });
  const p = { transaction_nsu: "abc", valor: 10000, forma: "credit_card" };
  const patch = patchParcela(f, p, "2026-12-05");
  assert.equal(patch.pagas, 1);
  assert.equal(patch.pagamentos[0].forma, "Cartão");
  assert.equal(patch["cobInter.cancelar"], true);
  assert.equal(patchParcela(Object.assign({}, f, { pagamentos: patch.pagamentos }), p, "2026-12-05"), null);
});

test("cartão de várias parcelas de uma vez (pagamento adiantado): registra todas, em ordem", () => {
  const f = { valor: 410, parcelas: 10, primeiroVenc: "2027-03-05", status: "ativo", cobInter: { n: 1, situacao: "A_RECEBER" } };
  const paga = (aluno, valor) => patchParcela(aluno, { transaction_nsu: "t" + valor, valor, forma: "credit_card" }, "2026-12-22");
  const tres = paga(Object.assign({ linkParcelaRef: { n: 1, q: 3, valor: 123 } }, f), 12300);
  assert.equal(tres.pagas, 3);
  assert.deepEqual(
    tres.pagamentos.map(x => x.valor),
    [41, 41, 41]
  );
  assert.equal(tres.proxVenc, "2027-06-05");
  assert.equal(tres["cobInter.cancelar"], true);
  // valor negociado e juros do cartão pagos pelo cliente
  assert.equal(paga(Object.assign({ linkParcelaRef: { n: 1, q: 5, valor: 164 } }, f), 16400).pagas, 5);
  assert.equal(paga(Object.assign({ linkParcelaRef: { n: 1, q: 3, valor: 123 } }, f), 13500).pagas, 3);
  // link antigo de 1 parcela pago depois de criar outro de 3; e link de 2 sem a anotação
  assert.equal(paga(Object.assign({ linkParcelaRef: { n: 1, q: 3, valor: 123 } }, f), 4100).pagas, 1);
  assert.equal(paga(f, 8200).pagas, 2);
});

test("de quais parcelas é o pagamento: atrasadas, meses e divisão do valor negociado", () => {
  // 10 x R$ 41, 1º vencimento 05/06, pagou 2: em 03/12 venceram 6 (jun a nov) → 4 atrasadas (3, 4, 5 e 6)
  const f = { valor: 410, parcelas: 10, primeiroVenc: "2026-06-05", pagamentos: [{ valor: 41 }, { valor: 41 }], status: "ativo" };
  const { atras, ops } = opcoesParcelas(f, "2026-12-03");
  assert.equal(atras, 4);
  assert.equal(ops.length, 8);
  assert.deepEqual([ops[3].q, ops[3].de, ops[3].ate, ops[3].valor, ops[3].meses], [4, 3, 6, 164, "ago a nov/2026"]);
  assert.equal(ops[0].meses, "ago/2026");
  assert.equal(ops[7].meses, "ago/2026 a mar/2027");
  assert.equal(refParcelas(f, 3, 6), "Parcelas 3 a 6 de 10 · ago a nov/2026");
  assert.equal(refParcelas(f, 3, 3), "Parcela 3 de 10 · ago/2026");
  assert.deepEqual(dividirValor(f, 3, 4, 164), [41, 41, 41, 41]);
  assert.deepEqual(dividirValor(f, 3, 3, 100), [33.33, 33.33, 33.34]);
  // o link leva a referência
  const t = textoPagarInter({ pix: "P", valor: 164 }, { ref: refParcelas(f, 3, 6) });
  assert.equal(new URL(t.match(/https:\S+/)[0]).searchParams.get("r"), "Parcelas 3 a 6 de 10 · ago a nov/2026");
});

test("pagou fora de ordem (Cora: nov e dez pagos, jul a out em aberto)", async () => {
  const { esperadas, proxVenc } = await import("../js/regras.js");
  const f = {
    valor: 328,
    parcelas: 8,
    primeiroVenc: "2026-07-05",
    status: "ativo",
    pagamentos: [{ valor: 41 }, { valor: 41 }],
    vencs: ["2026-11-05", "2026-12-05", "2026-07-05", "2026-08-05", "2026-09-05", "2026-10-05", "2027-01-05", "2027-02-05"]
  };
  assert.equal(esperadas(f, "2026-12-03") - 2, 4);
  assert.equal(proxVenc(f), "2026-07-05");
  assert.equal(refParcelas(f, 3, 6), "Parcelas 1 a 4 de 8 · jul a out/2026"); // o número do carnê
  const { atras } = opcoesParcelas(f, "2026-12-03");
  assert.equal(atras, 4);
});

test("um mês específico, fora da ordem: paga junho e continua devendo março (22/12/2026)", () => {
  const f = {
    valor: 410,
    parcelas: 10,
    primeiroVenc: "2026-11-05",
    status: "ativo",
    pagamentos: [1, 2, 3, 4].map(() => ({ data: "2026-12-10", valor: 41 })),
    lembretes: [{ parcela: 5, etapa: "d-3" }],
    cobInter: { n: 5, situacao: "A_RECEBER" }
  };
  const { ops, soltas } = opcoesParcelas(f, "2026-12-22");
  assert.equal(ops.length, 6);
  assert.deepEqual(
    soltas.map(x => x.nums + " " + x.meses),
    ["6 abr/2027", "7 mai/2027", "8 jun/2027", "9 jul/2027", "10 ago/2027"]
  );
  const jun = soltas[2];
  assert.equal(refParcelas(jun.f, jun.de, jun.ate), "Parcela 8 de 10 · jun/2027");
  const pago = { data: "2026-12-22", por: "x" };
  const r = registrarParcelas(f, { vs: jun.vs, valor: 41, pago });
  assert.equal(r.nums, "8");
  assert.equal(r.patch.pagas, 5);
  assert.equal(r.patch.proxVenc, "2027-03-05");
  // a cobrança e o lembrete de março continuam sendo de março
  assert.equal(r.patch["cobInter.cancelar"], undefined);
  assert.equal(r.patch["cobInter.n"], 6);
  assert.equal(r.patch.lembretes[0].parcela, 6);
  const g = Object.assign({}, f, r.patch, { cobInter: { n: 6, situacao: "A_RECEBER" } });
  assert.equal(numeroDa(g, 6), 5);
  // Pix antigo de março (só com a posição 5) não é dado como pago; o de junho, sim; e junho não paga duas vezes
  assert.equal(cobrancaJaPaga(g, { n: 5 }), false);
  assert.equal(cobrancaJaPaga(g, { n: 5, vs: jun.vs }), true);
  assert.equal(registrarParcelas(g, { vs: jun.vs, pago }).ja, true);
  assert.equal(registrarParcelas(g, { vs: vencsDaCobranca(g, { n: 5 }), pago }).nums, "5");
  // as próximas pulam a que já foi paga
  const o4 = opcoesParcelas(g, "2026-12-22").ops[3];
  assert.equal(refParcelas(g, o4.de, o4.ate), "Parcelas 5, 6, 7 e 9 de 10 · mar/2027, abr/2027, mai/2027 e jul/2027");
  assert.equal(registrarParcelas(g, { q: 1, pago }).patch["cobInter.cancelar"], true);
  // cartão do mês fora da ordem
  const c = Object.assign({}, f, { linkParcelaRef: { n: 5, q: 1, valor: 41, vs: jun.vs } });
  const pc = patchParcela(c, { transaction_nsu: "k", valor: 4100 }, "2026-12-22");
  assert.equal(pc.vencs[4], "2027-06-05");
  assert.equal(parcelasPagas(c, pc), "a parcela 8");
  // mudou o 1º vencimento: a paga continua sendo a 8ª
  assert.equal(vencsAoMudar(g, "2026-11-10", 10)[4], "2027-06-10");
  assert.equal(vencsAoMudar(g, "2026-11-05", 7), null);
});
