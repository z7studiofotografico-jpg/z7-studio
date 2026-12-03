import test from "node:test";
import assert from "node:assert/strict";
import {
  opcoesJuntar,
  cpfValido,
  parcelaParaEmitir,
  cobrancaAtual,
  corpoCobranca,
  faltaParaEmitir,
  textoPagarInter,
  formaInter
} from "../js/inter-regras.js";
import { patchParcela } from "../js/pagamentos-site.js";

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
  assert.deepEqual(p, { n: 1, venc: "2026-12-10", vencOriginal: "2026-12-10", valor: 100 });
  // já gerada e em aberto: não gera de novo
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { cobInter: { n: 1, situacao: "A_RECEBER" } }), "2026-12-01"), null);
  // "Gerar agora" fora da janela
  assert.equal(parcelaParaEmitir(Object.assign({}, base, { cobInter: { pedido: true } }), "2026-11-01").n, 1);
});

test("parcela atrasada vence hoje + 3 (o Inter não aceita data passada)", () => {
  const p = parcelaParaEmitir(base, "2026-12-20");
  assert.equal(p.venc, "2026-12-23");
  assert.equal(p.vencOriginal, "2026-12-10");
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

test("parcelas atrasadas: escolhe quantas juntar (a mais antiga primeiro), até todas + a do mês", () => {
  // 10 x R$ 41, 1º vencimento 05/06, pagou 2: em 03/12 venceram 6 (jun a nov) → 4 atrasadas (3, 4, 5 e 6)
  const f = { valor: 410, parcelas: 10, primeiroVenc: "2026-06-05", pagamentos: [{ valor: 41 }, { valor: 41 }], status: "ativo" };
  const o = opcoesJuntar(f, "2026-12-03");
  assert.deepEqual(
    o.map(x => [x.q, x.de, x.ate, x.valor, x.comProxima]),
    [
      [1, 3, 3, 41, false],
      [2, 3, 4, 82, false],
      [3, 3, 5, 123, false],
      [4, 3, 6, 164, false],
      [5, 3, 7, 205, true]
    ]
  );
  // só 1 atrasada: não pergunta (vai a parcela de sempre)
  assert.deepEqual(opcoesJuntar(Object.assign({}, f, { pagamentos: new Array(5).fill({ valor: 41 }) }), "2026-12-03"), []);
});
