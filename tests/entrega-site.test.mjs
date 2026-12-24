// Entrega das fotos pelo site (15/12/2026): contas e mensagem que não dependem da tela
import { test } from "node:test";
import assert from "node:assert/strict";
import { escala, msgEntrega, tamanho, ehFoto, dataBR, linkFotos, guardado } from "../js/entrega-site.js";

test("as cópias nunca cortam a foto e não aumentam foto pequena", () => {
  assert.deepEqual(escala(4000, 6000, 1600), [1067, 1600]);
  assert.deepEqual(escala(6000, 4000, 600), [600, 400]);
  assert.deepEqual(escala(800, 500, 1600), [800, 500]);
});

test("a mensagem leva o link, a senha e a validade", () => {
  const m = msgEntrega({ nome: "MARIA DA SILVA", deQue: "do ensaio", codigo: "abcdefgh2345", senha: "0427", expira: "2027-01-14" });
  assert.match(m, /^Oi, Maria! Suas fotos do ensaio estão prontas/);
  assert.ok(m.includes(linkFotos("abcdefgh2345")));
  assert.ok(m.includes("Senha: 0427"));
  assert.ok(m.includes("até 14/01/2027"));
});

test("tamanho, data e tipos de foto", () => {
  assert.equal(tamanho(412e6), "412 MB");
  assert.equal(tamanho(1.25e9), "1,3 GB");
  assert.equal(dataBR("2027-01-14"), "14/01/2027");
  assert.ok(ehFoto({ type: "image/jpeg", name: "a.jpg" }));
  assert.ok(ehFoto({ type: "", name: "B.JPEG" }));
  assert.ok(!ehFoto({ type: "image/heic", name: "c.heic" }));
});

test("no aluno fica só o resumo (a equipe manda o link sem perguntar ao site)", () => {
  const g = guardado({ codigo: "x", senha: "1", expira: "2027-01-01", fotos: [{}, {}], bytes: 9, passe: "segredo" }, { me: "Adriano" });
  assert.equal(g.fotos, 2);
  assert.equal(g.por, "Adriano");
  assert.ok(!("passe" in g));
});

import { regrasDe, textoRegras, regrasParaSite, tipoPorKit, precisaMarca } from "../js/entrega-regras.js";
import { patchDoSite } from "../js/entrega-sync.js";
import { etapaDoEnsaio } from "../js/entrega-regras.js";
import { resumoRelatorio, relatorioEnxuto } from "../js/entrega-site.js";

test("regras padrão do Adriano: ensaio R$ 10 a mais, PR/Completo/Formatura grátis, Paspatur R$ 7, 15 e 3 dias", () => {
  assert.deepEqual(regrasDe({}, "ensaio"), { incluidas: 30, preco: 10, dias: 15, depois: 3 });
  assert.equal(regrasDe({}, "pr").incluidas, -1);
  assert.equal(regrasDe({}, "completo").incluidas, -1);
  assert.deepEqual([regrasDe({}, "paspatur").incluidas, regrasDe({}, "paspatur").preco], [0, 7]);
  assert.equal(regrasDe({}, "formatura").incluidas, -1);
  // o que está nos Ajustes vale por cima
  assert.deepEqual(regrasDe({ entregaSite: { ensaio: { incluidas: 25, preco: 12, dias: 10, depois: 2 } } }, "ensaio"), {
    incluidas: 25,
    preco: 12,
    dias: 10,
    depois: 2
  });
  assert.deepEqual(regrasParaSite({ incluidas: 25, preco: 10, dias: 15, depois: 3 }), { incluidas: 25, preco: 1000, dias: 15, depois: 3 });
  assert.equal(tipoPorKit("paspatur"), "paspatur");
  assert.equal(tipoPorKit("completo"), "completo");
  assert.equal(tipoPorKit(""), "pr");
  assert.ok(precisaMarca({ incluidas: 0 }) && !precisaMarca({ incluidas: -1 }));
  assert.match(textoRegras(regrasDe({}, "ensaio")), /30 incluídas · R\$ 10 cada a mais · 15 dias no site · 3 dias depois de baixar/);
});

test("o site diz que baixou: guarda o relatório e marca entregue (ensaio, PR pago e formatura)", () => {
  const h = {
    codigo: "abc",
    expira: "2026-12-18",
    escolhidas: ["A.jpg", "B.jpg"],
    compras: [{ fotos: ["C.jpg"], valor: 1000, forma: "pix", em: "2026-12-15" }],
    baixadas: [{ nome: "A.jpg" }, { nome: "B.jpg" }, { nome: "C.jpg" }],
    baixouTudoEm: "2026-12-15T10:00:00-03:00",
    recebidoEm: "",
    apagadaEm: "",
    acessos: 2
  };
  const p = patchDoSite("ensaios", { entregaSite: { codigo: "abc" }, entrega: { etapa: "Pronto" } }, h, "2026-12-15");
  assert.equal(p.entrega.etapa, "Entregue");
  assert.deepEqual(p["entregaSite.relatorio"].escolhidas, ["A.jpg", "B.jpg"]);
  assert.equal(p["entregaSite.relatorio"].compras[0].valor, 10);
  assert.equal(patchDoSite("repasse", { entregaSite: { codigo: "abc" }, etapa: "PAGO" }, h, "2026-12-15").etapa, "ENTREGUE");
  assert.equal(patchDoSite("formandos", { entregaSite: { codigo: "abc" } }, h, "2026-12-15").entregueEm, "2026-12-15");
  // apagada: sai do aluno, o relatório fica em "entregaSiteAntes"
  const ap = patchDoSite(
    "ensaios",
    { entregaSite: { codigo: "abc" }, entrega: { etapa: "Entregue" } },
    Object.assign({}, h, { apagadaEm: "2026-12-18T03:00" }),
    "2026-12-18"
  );
  assert.equal(ap.entregaSite, null);
  assert.deepEqual(ap.entregaSiteAntes.relatorio.baixadas, ["A.jpg", "B.jpg", "C.jpg"]);
  assert.match(
    resumoRelatorio(relatorioEnxuto(h)),
    /^Escolheu 2 · comprou 1 a mais \(R\$ 10,00\) · baixou 3 · baixou tudo em 15\/12\/2026/
  );
});

import { itemEnsaio, itemPR, itemFormando, itemAvulsa } from "../js/entregas-central.js";
import { separarSite, contarPeriodo } from "../js/entregas-contas.js";
import { conferirRegras } from "../js/entrega-regras.js";

test("Central: cada aluno explica de onde são as fotos e o que comprou", () => {
  const e = itemEnsaio({ id: "e1", cliente: "MARIA", data: "2026-12-10", tipo: "Formatura individual", entrega: { etapa: "Pronto" } }, {});
  assert.equal(e.id, "ensaios/e1");
  assert.match(e.sub, /^📸 Formatura individual · feito em 10\/12\/2026/);
  assert.match(e.origem[0][1], /^Formatura individual, feito em 10\/12\/2026/);
  const p = itemPR(
    {
      id: "r1",
      nome: "ANA",
      escola: "COLEGIO ALFA",
      turma: "901",
      codigo: "26ALF-3",
      vendaComo: "paspatur",
      pagoEm: "2026-12-12",
      formaPag: "Pix",
      valor: 155
    },
    "repasse"
  );
  assert.equal(p.tipo, "paspatur");
  assert.match(p.passo, /Comprou Paspatur · pago em 12\/12\/2026 no Pix/);
  assert.match(p.origem[1][1], /não inclui as digitais/);
  assert.equal(itemPR({ id: "r2", vendaComo: "completo" }, "repasse").tipo, "completo");
  assert.equal(itemPR({ id: "f1", kit: "Kit 03" }, "formaturaAlunos").tipo, "formatura");
  const f = itemFormando({ id: "x", nome: "B", instNome: "CIEP 433", kit: "Kit 02", parcelas: 2, pagamentos: [{}, {}] });
  assert.match(f.passo, /2\/2 parcelas pagas \(quitado\)/);
  const a = itemAvulsa({ id: "r3", nome: "C", escola: "BETA", caidoMotivo: "Achou caro" }, "repasse", {});
  assert.equal(a.tipo, "avulsa");
  assert.equal(a.deQue, "do ensaio");
  assert.match(a.passo, /Achou caro · Nenhuma incluída · sem preço/);
});

test("fotos avulsas: sem preço não envia; 0 = grátis (todas liberadas); com valor = o valor de cada foto", () => {
  assert.equal(conferirRegras({ incluidas: 0, preco: null }).ok, false);
  assert.equal(conferirRegras({ incluidas: 0, preco: 0 }).regras.incluidas, -1);
  assert.deepEqual(conferirRegras({ incluidas: 0, preco: 7 }).regras, { incluidas: 0, preco: 7 });
  assert.equal(conferirRegras({ incluidas: 30, preco: null }).ok, true);
});

test("Central: abas do site e relatório do período", () => {
  const hoje = "2026-12-15";
  const l = [
    { codigo: "a", criada: "2026-12-01", expira: "2026-12-16" },
    { codigo: "b", criada: "2026-12-02", expira: "2026-12-30" },
    {
      codigo: "c",
      criada: "2026-12-03",
      expira: "2026-12-18",
      baixouTudoEm: "2026-12-15",
      compras: [{ fotos: ["x", "y"], valor: 2000, forma: "pix" }]
    },
    { codigo: "d", criada: "2026-11-01", expira: "2026-11-16", apagadaEm: "2026-11-17" }
  ];
  const ab = separarSite(l, hoje);
  assert.deepEqual(
    ab.site.map(h => h.codigo),
    ["a", "b"]
  );
  assert.deepEqual(
    ab.entregues.map(h => h.codigo),
    ["c", "d"]
  );
  const r = contarPeriodo(l, "2026-12-01", hoje);
  assert.deepEqual([r.enviadas, r.baixaram, r.pendentes, r.perdidas, r.fotosExtras, r.valorExtras, r.pix], [3, 1, 2, 0, 2, 20, 20]);
  // "Já entregue" à mão: sai da espera, sem contar como baixada
  l[0].entregueEm = "2026-12-15";
  assert.deepEqual(
    separarSite(l, hoje).site.map(h => h.codigo),
    ["b"]
  );
  assert.deepEqual(separarSite(l, hoje).lembrar, []);
  const m = contarPeriodo(l, "2026-12-01", hoje);
  assert.deepEqual([m.baixaram, m.naMao, m.pendentes], [1, 1, 1]);
});
test("Já entregue à mão: o ensaio vira Entregue e dá para desfazer; a venda do kit não muda", () => {
  const h = { codigo: "abc", expira: "2026-12-30", entregueEm: "2026-12-24" };
  const ens = { entregaSite: { codigo: "abc" }, entrega: { etapa: "Pronto" } };
  assert.equal(patchDoSite("ensaios", ens, h, "2026-12-24").entrega.etapa, "Entregue");
  assert.equal(patchDoSite("repasse", { entregaSite: { codigo: "abc" }, etapa: "PAGO" }, h, "2026-12-24").etapa, undefined);
  assert.equal(patchDoSite("formandos", { entregaSite: { codigo: "abc" } }, h, "2026-12-24").entregueEm, undefined);
  const volta = Object.assign({}, h, { entregueEm: "" });
  assert.equal(patchDoSite("ensaios", { entrega: { etapa: "Entregue", por: "Central" } }, volta, "2026-12-24").entrega.etapa, "Pronto");
  assert.equal(patchDoSite("ensaios", { entrega: { etapa: "Entregue", por: "Adriano" } }, volta, "2026-12-24").entrega, undefined);
});

import { pessoasDoAluno, patchContatos, statusPessoa, situacao, faltamBaixar } from "../js/entrega-pessoas.js";
import { msgLembrete } from "../js/entrega-site.js";

test("pai e mãe: vêm dos contatos do aluno, e o telefone principal da mãe não vira o do aluno", () => {
  const doc = {
    id: "r1",
    contatos: [
      { tipo: "Mãe", nome: "MARIA EXEMPLO", tel: "21900000002" },
      { tipo: "Outro", nome: "", tel: "21900000009" }
    ],
    telefones: ["21900000002", "21900000009"]
  };
  const p = pessoasDoAluno(doc, "JOÃO EXEMPLO", "5521900000002");
  assert.deepEqual(p.mae, { nome: "MARIA EXEMPLO", tel: "21900000002" });
  assert.deepEqual(p.aluno, { nome: "JOÃO EXEMPLO", tel: "" });
  // ensaio: só o telefone do cliente
  assert.equal(pessoasDoAluno({}, "ANA", "(21) 90000-0001").aluno.tel, "21900000001");
  // sem mãe nem pai: usa o contato que tiver, para ninguém ficar sem receber
  assert.equal(pessoasDoAluno({ contatos: [{ tipo: "Responsável", tel: "21900000005" }] }, "ANA").aluno.tel, "21900000005");
  // só a letra maiúscula mudou: não grava nada; apagar o telefone aqui não apaga no cadastro
  assert.equal(patchContatos("repasse", doc, p, { aluno: p.aluno, mae: { nome: "Maria Exemplo", tel: "21900000002" }, pai: p.pai }), null);
  assert.equal(patchContatos("repasse", doc, p, { aluno: p.aluno, mae: { nome: "Maria Exemplo", tel: "" }, pai: p.pai }), null);
  const n = patchContatos("repasse", doc, p, {
    aluno: p.aluno,
    mae: { nome: "Maria Exemplo", tel: "21900000022" },
    pai: { nome: "José Exemplo", tel: "21 90000-0003" }
  });
  assert.deepEqual(n.telefones, ["21900000022", "21900000009", "21900000003"]);
  assert.deepEqual(n.contatos[2], { tipo: "Pai", nome: "José Exemplo", tel: "21900000003" });
  assert.equal(doc.contatos[0].tel, "21900000002");
});

test("pai e mãe: cada um com o seu link, a situação de cada um e quem lembrar", () => {
  const base = { codigo: "abcdefgh2345", senha: "0427", expira: "2027-01-06", deQue: "da formatura", aluno: "JOÃO EXEMPLO" };
  const m = msgEntrega(Object.assign({ nome: "MARIA", q: "mae" }, base));
  assert.match(m, /^Oi, Maria! As fotos da formatura de João estão prontas/);
  assert.ok(m.includes("?c=abcdefgh2345&q=mae"));
  assert.ok(msgLembrete(Object.assign({ nome: "JOSÉ", q: "pai" }, base)).includes("as fotos de João ficam"));
  assert.ok(!msgEntrega(Object.assign({ nome: "JOÃO", q: "aluno" }, base)).includes("&q="));
  const baixou = { enviadoEm: "2026-12-22", acessos: 3, baixadas: 32, baixouTudoEm: "2026-12-22" };
  const abriu = { enviadoEm: "2026-12-22", acessos: 1 };
  assert.equal(statusPessoa(baixou), "✅ Enviado 22/12 · abriu 3 vezes · baixou as 32 fotos em 22/12");
  assert.equal(statusPessoa(abriu), "👀 Enviado 22/12 · abriu 1 vez · ainda não baixou");
  assert.equal(statusPessoa({}), "Ainda não enviado");
  assert.deepEqual([situacao(baixou), situacao(abriu), situacao(null)], ["Baixou 22/12", "Abriu, não baixou", "—"]);
  assert.deepEqual(
    faltamBaixar({ pessoas: { aluno: baixou, mae: abriu, pai: {} } }).map(p => p.q),
    ["mae"]
  );
  assert.equal(faltamBaixar({ cliente: "ANA", tel: "21900000001" })[0].tel, "21900000001");
});

import { contatosEditados } from "../js/entrega-pessoas.js";
import { quemCobrar, statusCobranca, deQuem, oi } from "../js/va-quem.js";

test("Venda Antecipada: quem cobrar (mãe, pai, aluno e outros), sem repetir número", () => {
  const f = { nome: "JOANA EXEMPLO", tel: "21900000001", primeiroVenc: "2026-12-05", parcelas: 9, pagas: 0, pagamentos: [] };
  assert.deepEqual(
    quemCobrar(f, {}).map(p => [p.q, p.tel]),
    [["aluno", "21900000001"]]
  );
  // passou o número do aluno para a mãe e pôs o do pai: o principal vira o da mãe
  const e = contatosEditados(f, {
    aluno: { nome: "Joana Exemplo", tel: "" },
    mae: { nome: "Maria Exemplo", tel: "21900000001" },
    pai: { nome: "", tel: "(21) 90000-0003" }
  });
  assert.equal(e.tel, "21900000001");
  const g = Object.assign({}, f, e, {
    lembretes: [
      { parcela: 1, etapa: "d+3", em: "2026-12-08T12:00:00Z" },
      { parcela: 1, etapa: "d+10", em: "2026-12-15T12:00:00Z", tel: "21900000001" }
    ]
  });
  const q = quemCobrar(g, {});
  assert.deepEqual(
    q.map(p => p.rot),
    ["Mãe", "Pai"]
  );
  assert.equal(statusCobranca(g, q[0]), "Última cobrança em 15/12 · 10 dias de atraso");
  assert.equal(statusCobranca(g, q[1]), "Lembrete em 08/12, sem registro de quem recebeu");
  assert.equal(oi(q[1]) + deQuem(g, q[1]), "Oi! de Joana");
  // apagou no Editar: sai do cadastro; o responsável continua
  const h = { contatos: [...e.contatos, { tipo: "Responsável", nome: "TIA", tel: "21900000007" }], telefones: ["21900000001"] };
  const z = contatosEditados(h, { aluno: { nome: "J", tel: "" }, mae: { nome: "", tel: "" }, pai: { nome: "", tel: "" } });
  assert.deepEqual([z.tel, z.contatos.length, z.telefones], ["21900000007", 1, ["21900000007"]]);
});

test("Central: trocou o telefone da mãe, que era o principal do cadastro: o principal acompanha", () => {
  const doc = { tel: "21900000002", contatos: [{ tipo: "Mãe", nome: "M", tel: "21900000002" }] };
  const a = pessoasDoAluno(doc, "J", doc.tel);
  const p = patchContatos("formandos", doc, a, Object.assign({}, a, { mae: { nome: "M", tel: "21900000022" } }));
  assert.equal(p.tel, "21900000022");
});

import { textoFaltam } from "../js/va-quem.js";
test("Venda Antecipada: quantas parcelas faltam", () => {
  const f = {
    valor: 90,
    parcelas: 9,
    primeiroVenc: "2026-11-05",
    status: "ativo",
    pagamentos: [{ data: "2026-11-05", valor: 10 }],
    pagas: 1
  };
  assert.match(textoFaltam(f, "2026-12-22"), /^Faltam 8 parcelas de 9 · R\$\s80,00 · 1 atrasada$/);
  assert.match(textoFaltam(Object.assign({}, f, { parcelas: 2, valor: 20 }), "2026-11-20"), /^Falta 1 parcela de 2 · R\$\s10,00$/);
});

test("e-mail: vem do cadastro, o digitado na entrega fica gravado e nada se perde ao editar", () => {
  const doc = { email: "ANA@exemplo.com", contatos: [{ tipo: "Mãe", nome: "M", tel: "21900000002", email: "mae@exemplo.com" }] };
  const p = pessoasDoAluno(doc, "ANA", "21900000001");
  assert.deepEqual([p.aluno.email, p.mae.email, p.pai.email], ["ana@exemplo.com", "mae@exemplo.com", undefined]);
  assert.equal(patchContatos("ensaios", doc, p, p), null);
  const n = patchContatos("ensaios", doc, p, {
    aluno: { ...p.aluno, email: "nova@exemplo.com" },
    mae: { ...p.mae, email: "" },
    pai: { nome: "P", tel: "", email: "pai@exemplo.com" }
  });
  assert.equal(n.email, "nova@exemplo.com");
  assert.deepEqual(n.contatos, [doc.contatos[0], { tipo: "Pai", nome: "P", tel: "", email: "pai@exemplo.com" }]);
  // no PR o e-mail do aluno fica no contato dele
  const r = patchContatos(
    "repasse",
    { contatos: [{ tipo: "Formando", nome: "ANA", tel: "21900000001" }] },
    pessoasDoAluno({}, "ANA", "21900000001"),
    {
      aluno: { nome: "ANA", tel: "21900000001", email: "ana@exemplo.com" },
      mae: { nome: "", tel: "" },
      pai: { nome: "", tel: "" }
    }
  );
  assert.equal(r.contatos[0].email, "ana@exemplo.com");
  const e = contatosEditados(doc, {
    aluno: { nome: "ANA", tel: "", email: "" },
    mae: { nome: "M", tel: "" },
    pai: { nome: "", tel: "", email: "" }
  });
  assert.deepEqual(e.contatos, [{ tipo: "Mãe", nome: "M", tel: "", email: "mae@exemplo.com" }]);
});

test("etapa do ensaio na Agenda: fotos no site = Pronto; baixou = Entregue; sem site, a etapa marcada", () => {
  assert.equal(etapaDoEnsaio({}), "Ensaio feito");
  assert.equal(etapaDoEnsaio({ entrega: { etapa: "Em edição" } }), "Em edição");
  assert.equal(etapaDoEnsaio({ entregaSite: { codigo: "a" } }), "Pronto");
  assert.equal(etapaDoEnsaio({ entregaSite: { codigo: "a" }, entrega: { etapa: "Entregue" } }), "Entregue");
  assert.equal(etapaDoEnsaio({ entregaSite: null, entrega: { etapa: "Pronto" } }), "Pronto");
});
