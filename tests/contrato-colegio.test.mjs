import { test } from "node:test";
import assert from "node:assert/strict";
const R = await import("../js/contrato-colegio-regras.js");

test("pacote: lê a coluna PACOTE da planilha em qualquer ordem e grafia", () => {
  assert.deepEqual(R.lerPacote("CERTIFICADO + CANUDO"), ["certificado", "canudo"]);
  assert.deepEqual(R.lerPacote("canudo, paspatur e certificado"), ["paspatur", "certificado", "canudo"]);
  assert.deepEqual(R.lerPacote("BECA + PASPATUR + CERTIFICADO + CANUDO"), ["beca", "paspatur", "certificado", "canudo"]);
  assert.deepEqual(R.lerPacote("Paspatú/Certificados"), ["paspatur", "certificado"]);
  assert.deepEqual(R.lerPacote(""), []);
  assert.deepEqual(R.lerPacote("foto extra"), []);
});

test("pacote: célula vazia usa o pacote padrão do contrato", () => {
  const c = { pacotePadrao: ["paspatur", "certificado", "canudo"] };
  assert.deepEqual(R.pacoteDoAluno({ pacote: [] }, c), { itens: ["paspatur", "certificado", "canudo"], padrao: true, qtd: {} });
  assert.deepEqual(R.pacoteDoAluno({ pacote: ["canudo", "certificado"] }, c), { itens: ["certificado", "canudo"], padrao: false, qtd: {} });
  // quantidade (17/11/2026): 2 PR no pacote padrão; na soma dos avulsos, preço × quantidade
  const c2 = { pacotePadrao: ["canudo", "pr1510"], pacotePadraoQtd: { pr1510: 2 }, precos: { canudo: 10, pr1510: 15 } };
  assert.deepEqual(R.pacoteDoAluno({}, c2).qtd, { pr1510: 2 });
  assert.equal(R.precoAluno({}, c2), 40);
  assert.equal(R.precoAluno({ pacote: ["pr1510"], pacoteQtd: { pr1510: 3 } }, c2), 45);
  assert.equal(R.textoPacote(["canudo", "pr1510"], { pr1510: 2 }), "Canudo + 2× PR 15x10 cm");
});

test("pagamento: onde o dinheiro está", () => {
  assert.equal(R.ondeEsta({ recebidoPor: "estudio" }), "caixa");
  assert.equal(R.ondeEsta({ recebidoPor: "colegio" }), "colegio");
  assert.equal(R.ondeEsta({ recebidoPor: "colegio", repassadoEm: "2026-11-05" }), "caixa");
  assert.equal(R.ondeEsta({ recebidoPor: "representante" }), "representante");
  assert.equal(R.ondeEsta({ recebidoPor: "representante", repasseAvisadoEm: "2026-11-05" }), "avisado");
  assert.equal(R.ondeEsta({ recebidoPor: "representante", repassadoEm: "2026-11-06" }), "caixa");
  assert.equal(R.textoOnde({ recebidoPor: "colegio" }, { contato: { cargo: "Diretor(a)" } }), "Com o diretor");
  assert.equal(R.textoOnde({ recebidoPor: "colegio" }, { contato: { cargo: "Coordenador(a)" } }), "Com o coordenador");
});

test("resumo: falta repassar separado por colégio e representante; comissão só do caixa conferido", () => {
  const pags = [
    { alunoId: "a", valor: 80, recebidoPor: "estudio", forma: "Link", conferido: true },
    { alunoId: "b", valor: 120, recebidoPor: "colegio", forma: "Dinheiro" },
    { alunoId: "c", valor: 150, recebidoPor: "estudio", forma: "Boleto" },
    { alunoId: "d", valor: 120, recebidoPor: "colegio", forma: "Dinheiro", repassadoEm: "2026-11-05", conferido: true },
    { alunoId: "e", valor: 50, recebidoPor: "representante", forma: "Dinheiro", repasseAvisadoEm: "2026-11-07" }
  ];
  const r = R.resumoDinheiro(pags, { quemPaga: "alunos", valor: 150 }, [1, 2, 3, 4, 5], {});
  assert.equal(r.recebido, 520);
  assert.equal(r.caixa, 350);
  assert.equal(r.comColegio, 120);
  assert.equal(r.comRep, 50);
  assert.equal(r.combinado, 750);
  assert.equal(r.falta, 230);
  assert.equal(r.aConferir, 1);
  // Link 14% de 80 = 11,20 + Dinheiro 15% de 120 = 18 → 29,20 (tabela padrão do Álbum de formatura, venda posterior)
  assert.equal(r.comissao, 29.2);
  assert.deepEqual(R.pagoPorAluno(pags).a, 80);
});

test("resumo: quando o colégio paga, o combinado é o total", () => {
  const r = R.resumoDinheiro([], { quemPaga: "colegio", valor: 3000 }, [1, 2], {});
  assert.equal(r.combinado, 3000);
  assert.equal(r.falta, 3000);
});

test("produção: totais por item e quem precisa de foto", () => {
  const c = { pacotePadrao: ["paspatur", "certificado", "canudo"] };
  const al = [
    { nome: "João Lucas", serie: "3001", pacote: ["certificado", "canudo"] },
    { nome: "Miguel Augusto", serie: "3001", pacote: ["paspatur", "certificado", "canudo"] },
    { nome: "Ana Beatriz", serie: "3002", pacote: ["beca", "paspatur", "certificado", "canudo"] },
    { nome: "Pedro Henrique", serie: "3002" }
  ];
  const p = R.producao(al, c);
  assert.deepEqual(p.totais, {
    beca: 1,
    pelerine: 0,
    paspatur: 3,
    certificado: 4,
    canudo: 4,
    quadro3040: 0,
    pr1510: 0,
    foto2115: 0,
    foto1510: 0
  });
  assert.deepEqual(R.lerPacote("Paspatur + Quadro 30x40 + Foto 21x15"), ["paspatur", "quadro3040", "foto2115"]);
  assert.deepEqual(
    p.precisamFoto.map(l => l.aluno.nome),
    ["Miguel Augusto", "Ana Beatriz", "Pedro Henrique"]
  );
});

test("permissões: só o admin ou quem fechou; o representante não confirma o próprio repasse", () => {
  const c = { respEmail: "rep@x.com" };
  assert.equal(R.podeEditar({ isAdmin: false, email: "rep@x.com" }, c), true);
  assert.equal(R.podeEditar({ isAdmin: false, email: "outro@x.com" }, c), false);
  assert.equal(R.podeEditar({ isAdmin: true, email: "adm@x.com" }, c), true);
  assert.equal(R.repPodeMexer({ recebidoPor: "representante", repassadoEm: "2026-11-05" }), false);
  assert.equal(R.repPodeMexer({ recebidoPor: "colegio", repassadoEm: "2026-11-05" }), true);
  assert.equal(R.repPodeMexer({ recebidoPor: "estudio", conferido: true }), false);
});

test("dashboard: pagamento no caixa entra como venda; comissão só do conferido, para quem fechou", async () => {
  const { resumir } = await import("../js/calc.js");
  const r = resumir(
    {
      contratos: [
        {
          respEmail: "ana@x.com",
          pagamentos: [
            { valor: 100, data: "2026-11-02", recebidoPor: "estudio", forma: "Pix", conferido: true },
            { valor: 50, data: "2026-11-03", recebidoPor: "colegio", forma: "Dinheiro", repassadoEm: "2026-11-05", conferido: false },
            { valor: 70, data: "2026-11-03", recebidoPor: "representante", forma: "Dinheiro" }
          ]
        }
      ]
    },
    "2026-11-08"
  );
  const m = r.meses["2026-11"];
  assert.equal(m.produto["Contrato do colégio"].v, 15000);
  assert.equal(m.pessoas["ana@x.com"].vend, 15000);
  assert.deepEqual(m.pessoas["ana@x.com"].com, { "aluguel|Pix": 10000 });
  assert.equal(r.aConferirContrato, 1);
});
test("dashboard: a porcentagem do contrato vale primeiro e a comissão já paga fica separada (28/11/2026)", async () => {
  const { resumir, periodo, comissaoDe } = await import("../js/calc.js");
  const { taxa } = await import("../js/regras.js");
  const r = resumir(
    {
      contratos: [
        {
          respEmail: "rob@x.com",
          comissaoPct: 20,
          pagamentos: [
            { valor: 600, data: "2026-11-01", recebidoPor: "estudio", conferido: true, comissaoPagaEm: "2026-11-02" },
            { valor: 400, data: "2026-11-10", recebidoPor: "estudio", conferido: true }
          ]
        }
      ]
    },
    "2026-11-20"
  );
  const p = periodo(r, ["2026-11"]).pessoas["rob@x.com"];
  assert.deepEqual(p.com, { "pct|20": 100000 });
  assert.equal(comissaoDe(p, (l, f) => taxa({}, l, f)).total, 20000);
  assert.equal(comissaoDe({ com: p.comPaga }, (l, f) => taxa({}, l, f)).total, 12000);
});

test("comissão item por item: o pagamento se divide pelos preços dos itens do pacote", () => {
  const c = { precos: { paspatur: 100, certificado: 30, canudo: 20 }, pacotePadrao: ["paspatur", "certificado", "canudo"] };
  const joao = { pacote: ["certificado", "canudo"] };
  assert.equal(R.precoAluno(joao, c), 50);
  assert.equal(R.precoAluno({}, c), 150);
  assert.deepEqual(R.itensDoPagamento(joao, c), { certificado: 30, canudo: 20 });
  assert.deepEqual(R.itensDoPagamento(null, c, [joao, {}]), { paspatur: 100, certificado: 60, canudo: 40 });
  const P = { comissao: { contrato: { paspatur: 20, certificado: 10, canudo: 5 } } };
  // 75 de 150: paspatur 50 (20% = 10) + certificado 15 (10% = 1,50) + canudo 10 (5% = 0,50) = 12,00
  const p = { valor: 75, itens: { paspatur: 100, certificado: 30, canudo: 20 } };
  assert.deepEqual(R.baseItens(p), { paspatur: 5000, certificado: 1500, canudo: 1000 });
  assert.equal(R.comissaoPagamento(p, P), 1200);
  const r = R.resumoDinheiro([Object.assign({ recebidoPor: "estudio", conferido: true }, p)], c, [joao, {}], P);
  assert.equal(r.combinado, 200);
  assert.equal(r.comissao, 12);
});

test("dashboard: comissão do contrato item por item, com a taxa de cada item", async () => {
  const { resumir, comissaoDe } = await import("../js/calc.js");
  const { taxa } = await import("../js/regras.js");
  const r = resumir(
    {
      contratos: [
        {
          respEmail: "ana@x.com",
          pagamentos: [
            {
              valor: 75,
              data: "2026-11-02",
              recebidoPor: "estudio",
              conferido: true,
              itens: { paspatur: 100, certificado: 30, canudo: 20 }
            }
          ]
        }
      ]
    },
    "2026-11-08"
  );
  const pes = r.meses["2026-11"].pessoas["ana@x.com"];
  const P = { comissao: { contrato: { paspatur: 20, certificado: 10, canudo: 5 } } };
  assert.equal(comissaoDe(pes, (l, f) => taxa(P, l, f)).total, 1200);
});

test("kits do colégio: preço fechado por turma, planilha com Kit 1/Kit 2, comissão de 20% do total", () => {
  const c = {
    precos: { canudo: 10, certificado: 10, foto2115: 10, paspatur: 130 },
    comissaoPct: 20,
    kits: [
      { nome: "Kit 1", serie: "5º ano", itens: ["pelerine", "canudo", "certificado", "foto2115"], valor: 95 },
      { nome: "Kit 1", serie: "9º ano", itens: ["beca", "canudo", "certificado", "foto2115"], valor: 100 },
      { nome: "Kit 2", serie: "9º ano", itens: ["beca", "canudo", "certificado", "foto2115", "paspatur"], valor: 230 }
    ]
  };
  assert.deepEqual(R.lerPacote("Pelerine + Canudo"), ["pelerine", "canudo"]);
  assert.deepEqual(R.lerPacote("Beca pelerine azul"), ["pelerine"]);
  assert.equal(R.precoAluno({ serie: "5º ano", pacote: ["pelerine", "canudo", "certificado", "foto2115"] }, c), 95);
  assert.equal(R.precoAluno({ serie: "9° ANO", pacote: ["beca", "canudo", "certificado", "foto2115", "paspatur"] }, c), 230);
  // fora de kit: a soma dos itens
  assert.equal(R.precoAluno({ serie: "9º ano", pacote: ["canudo", "certificado"] }, c), 20);
  assert.deepEqual(R.kitDaPlanilha("KIT 1", "9º ano", c).itens, ["beca", "canudo", "certificado", "foto2115"]);
  assert.equal(R.kitDaPlanilha("Kit 1", "5º ano", c).valor, 95);
  assert.equal(R.kitDaPlanilha("Kit 2", "5º ano", c), null);
  assert.equal(R.comissaoPagamento({ valor: 230, itens: { paspatur: 130 } }, {}, c), 4600);
});

// (23/11/2026) valor do kit combinado: o kit inteiro tem um preço; o que se vende depois soma
import { valorDoPacote as vdp, temPreco as tp } from "../js/contrato-colegio-regras.js";
test("valor do kit: o padrão vale o combinado e o item vendido depois soma", () => {
  const c = { valorKit: 225, pacotePadrao: ["beca", "certificado", "canudo"], precos: { paspatur: 80 } };
  assert.equal(tp(c), true);
  assert.equal(vdp(["beca", "certificado", "canudo"], "", c), 225);
  assert.equal(vdp(["beca", "certificado", "canudo", "paspatur"], "", c), 305);
  assert.equal(vdp(["paspatur"], "", c), 80);
});

test("comissão (24/11/2026): fechado pelo dono não tem comissão; 'Paguei a comissão' tira do a pagar", () => {
  const c = { quemPaga: "alunos", comissaoPct: 10, respEmail: "rep@x.com" };
  const pags = [
    { valor: 100, recebidoPor: "estudio", conferido: true, comissaoPagaEm: "2026-11-24" },
    { valor: 200, recebidoPor: "estudio", conferido: true, tipo: "antecipacao" },
    { valor: 50, recebidoPor: "estudio", conferido: false }
  ];
  const r = R.resumoDinheiro(pags, c, [], {}, em => em === "dono@x.com");
  assert.equal(r.recebido, 350);
  assert.equal(r.comissao, 30);
  assert.equal(r.comissaoAPagar, 20);
  assert.equal(r.semComissao, false);
  const d = R.resumoDinheiro(pags, Object.assign({}, c, { respEmail: "dono@x.com" }), [], {}, em => em === "dono@x.com");
  assert.equal(d.comissao, 0);
  assert.equal(d.comissaoAPagar, 0);
  assert.equal(d.semComissao, true);
});
test("comissão da Formatura: boleto da venda antecipada (20%) separado do boleto da venda posterior (9,5%) (29/11/2026)", async () => {
  const { formaForm } = await import("../js/calc.js");
  const { taxa } = await import("../js/regras.js");
  assert.equal(formaForm({ formaPag: "Boleto" }), "Boleto antecipada");
  assert.equal(formaForm({ formaPag: "Boleto", venda: "pos" }), "Boleto");
  assert.equal(formaForm({ formaPag: "Pix", venda: "pos" }), "Pix");
  assert.equal(taxa({}, "form", "Boleto antecipada"), 20);
  assert.equal(taxa({}, "form", "Boleto"), 9.5);
});
test("comissão da Formatura: venda antecipada é 20% em qualquer forma e Link 18%; posterior mantém 15%/14% (09/12/2026)", async () => {
  const { formaForm } = await import("../js/calc.js");
  const { taxa } = await import("../js/regras.js");
  // antecipada (sem f.venda = antecipada): toda forma vira "<forma> antecipada"
  assert.equal(formaForm({ formaPag: "Pix" }), "Pix antecipada");
  assert.equal(formaForm({ formaPag: "Cartão" }), "Cartão antecipada");
  assert.equal(formaForm({ formaPag: "Link" }), "Link antecipada");
  assert.equal(formaForm({ formaPag: "Dinheiro" }), "Dinheiro antecipada");
  // repasse usa a forma simples, como a posterior
  assert.equal(formaForm({ formaPag: "Pix", venda: "rep" }), "Pix");
  // taxas da antecipada: tudo 20%, Link 18%
  assert.equal(taxa({}, "form", "Pix antecipada"), 20);
  assert.equal(taxa({}, "form", "Cartão antecipada"), 20);
  assert.equal(taxa({}, "form", "Dinheiro antecipada"), 20);
  assert.equal(taxa({}, "form", "Link antecipada"), 18);
  // taxas da venda posterior (depois das fotos)
  assert.equal(taxa({}, "form", "Pix"), 15);
  assert.equal(taxa({}, "form", "Cartão"), 15);
  assert.equal(taxa({}, "form", "Link"), 14);
  // venda posterior no Cartão/Link: até R$500 usa a taxa da antecipada (20%/18%); acima, a do pós (15%/14%)
  assert.equal(formaForm({ formaPag: "Cartão", venda: "pos", valor: 400 }), "Cartão antecipada");
  assert.equal(formaForm({ formaPag: "Cartão", venda: "pos", valor: 500 }), "Cartão antecipada");
  assert.equal(formaForm({ formaPag: "Cartão", venda: "pos", valor: 900 }), "Cartão");
  assert.equal(formaForm({ formaPag: "Link", venda: "pos", valor: 300 }), "Link antecipada");
  assert.equal(formaForm({ formaPag: "Link", venda: "pos", valor: 900 }), "Link");
  // Pix/Boleto do pós não têm a faixa de R$500
  assert.equal(formaForm({ formaPag: "Pix", venda: "pos", valor: 100 }), "Pix");
  assert.equal(formaForm({ formaPag: "Boleto", venda: "pos", valor: 100 }), "Boleto");
});
