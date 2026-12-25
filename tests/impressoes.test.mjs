import { test } from "node:test";
import assert from "node:assert/strict";
import { TAMANHOS, encaixar, cabeNaFolha, folhaKit } from "../js/impressoes-medidas.js";
import { produtoDoTamanho, itensDaVenda, daVenda, montarFila, codigoDeFora, antigas } from "../js/impressoes-regras.js";
import { PADRAO } from "../js/catalogo.js";
import { codigoDaPasta, ehDoAluno, fotosBoas, fichaPeloNome } from "../js/fotos-no-pc.js";
import { recorte, nitidez } from "../js/folha-desenho.js";

const cruza = (a, b) => a.x < b.x + b.w - 0.02 && b.x < a.x + a.w - 0.02 && a.y < b.y + b.h - 0.02 && b.y < a.y + a.h - 0.02;
function confere(folhas, n) {
  assert.equal(
    folhas.reduce((s, f) => s + f.vagas.length, 0),
    n
  );
  folhas.forEach(f =>
    f.vagas.forEach((v, i) => {
      assert.ok(v.x >= -0.01 && v.y >= -0.01 && v.x + v.w <= f.w + 0.01 && v.y + v.h <= f.h + 0.01, "dentro da folha");
      f.vagas.slice(i + 1).forEach(o => assert.ok(!cruza(v, o), "sem uma foto em cima da outra"));
    })
  );
}
test("todos os tamanhos combinados: 12 na folha A3 e os do rolo; a folha cheia é uma só", () => {
  assert.equal(TAMANHOS.filter(t => !t.rolo).length, 12);
  assert.equal(TAMANHOS.filter(t => t.rolo).length, 14);
  const cabe = { "39x29": 1, a4: 2, "29x21": 2, "20x30": 1, "15x20": 2, "21x15": 4, "13x18": 4, "10x15": 6, porta10x15: 8, "7x10": 16 };
  Object.entries(cabe).forEach(([id, n]) => {
    assert.equal(cabeNaFolha(TAMANHOS.find(t => t.id === id)), n);
    const f = encaixar({ [id]: n });
    assert.equal(f.length, 1, id);
    confere(f, n);
  });
});
test("mistura de tamanhos: encaixa sem sobrepor, no A3 e no rolo", () => {
  const f = encaixar({ "13x18": 2, "10x15": 2, "5x7": 2, "3x4": 8 });
  assert.equal(f.length, 1);
  confere(f, 14);
  let s = 7;
  const r = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 300; i++) {
    const q = Object.fromEntries(TAMANHOS.filter(() => r(3) === 0).map(t => [t.id, 1 + r(6)]));
    confere(
      encaixar(q),
      Object.values(q).reduce((a, b) => a + b, 0)
    );
  }
  const rolo = encaixar({ rolo30x40: 2 });
  assert.equal(rolo[0].w, 610);
  assert.ok(rolo[0].h <= 412, "duas 30×40 lado a lado");
  confere([folhaKit(false)], 13);
  confere([folhaKit(true)], 12);
});
test("a foto enche a vaga sem esticar e gira na vaga deitada", () => {
  const r = recorte({ w: 152, h: 102 }, { width: 4000, height: 6000 });
  assert.ok(r.gira);
  assert.ok(Math.abs(r.cw / r.ch - 102 / 152) < 1e-9);
  assert.equal(nitidez({ w: 101.6, h: 152.4 }, 1200, 1800), 300);
});
test("o que imprimir de cada venda", () => {
  const ids = l => l.map(x => x.id + ":" + x.qtd).join(",");
  assert.equal(ids(itensDaVenda("repasse", { vendaComo: "paspatur" })), "kit:1");
  assert.equal(ids(itensDaVenda("repasse", {})), "39x29:1,porta10x15:2");
  assert.equal(ids(itensDaVenda("formaturaAlunos", { vendaComo: "completo" })), "kit:1,39x29:1,porta10x15:2");
  assert.equal(ids(itensDaVenda("formandos", { kit: "Kit 03 · Quadro 30x40 + 2 porta-retratos + canudo" })), "39x29:1,porta10x15:2");
  assert.equal(ids(itensDaVenda("formandos", { kit: "Kit 02 · Ensaio + fotos digitais + canudo" })), "");
  const al = {
    pacote: ["beca", "certificado", "paspatur"],
    pacoteQtd: { certificado: 2 },
    produtos: [
      { produto: "paspatur", qtd: 1 },
      { produto: "foto_10x15", qtd: 3 },
      { produto: "diploma", estado: "estornado" }
    ]
  };
  assert.equal(ids(itensDaVenda("alugueis", al)), "kit:1,certificado:2,10x15:3");
  const f = { status: "ativo", kit: "Quadro", parcelas: 1, pagamentos: [] };
  assert.equal(daVenda("formandos", "f", f), null, "sem quitar não entra");
});
test("fila: quem foi passado para a frente, depois o prazo; impresso e entregue", () => {
  const v = (id, pagoEm) => daVenda("repasse", id, { nome: id, pagoEm, etapa: "PAGO" });
  const vendas = [v("a", "2026-12-10"), v("b", "2026-12-01"), v("c", "2026-12-20"), v("d", "2026-12-02")];
  const g = {
    repasse_c: { frente: 5 },
    repasse_d: { impresso: "2026-12-05", nome: "d" },
    repasse_z: { impresso: "2026-12-04", nome: "z", itens: [] },
    fora_1: { fora: true, nome: "x", codigo: "001-IMP-26", itens: [{ id: "10x15", qtd: 2 }], prazo: "2026-12-15" }
  };
  const f = montarFila(vendas, g);
  assert.deepEqual(
    f.imprimir.map(l => l.nome),
    ["c", "x", "b", "a"]
  );
  assert.equal(f.imprimir[2].prazo, "2026-12-21");
  assert.deepEqual(
    f.impresso.map(l => l.nome),
    ["d"]
  );
  assert.deepEqual(
    f.entregue.map(l => l.nome),
    ["z"],
    "saiu das vendas em aberto: já foi entregue"
  );
  assert.equal(montarFila(vendas, g, false).entregue.length, 0, "se a leitura falhou, não diz que entregou");
  assert.equal(codigoDeFora(g, 2026), "002-IMP-26");
  assert.equal(codigoDeFora(g, 2027), "001-IMP-27");
  assert.deepEqual(antigas({ a: { entregue: "2026-01-01" }, b: { entregue: "2026-12-01" }, c: {} }, "2026-12-23"), ["a"]);
  // o último código de cliente de fora do ano não sai: senão o próximo repetiria o número
  const deFora = { f1: { codigo: "001-IMP-26", entregue: "2026-01-05" }, f2: { codigo: "002-IMP-26", entregue: "2026-01-06" } };
  assert.deepEqual(antigas(deFora, "2026-12-23"), ["f1"]);
  assert.deepEqual(antigas(deFora, "2027-06-01"), ["f1", "f2"]);
});
test("porta-retrato e quadro: com a borda branca da folha 13 (23/12/2026)", () => {
  for (const n of [8, 2]) {
    const [f] = encaixar({ porta10x15: n });
    assert.equal(f.vagas.length, n);
    assert.ok(Math.abs(f.vagas[0].x - 12.68) < 0.01, "borda branca à esquerda");
    assert.ok(f.vagas.every(v => v.w === 98.66 && v.h === 148 && v.x + v.w <= 407.4 && v.y >= 0.5 && v.y + v.h <= 296.5));
    assert.ok(f.nome, "o nome tem lugar");
  }
  const cheia = encaixar({ porta10x15: 8 })[0];
  assert.ok(cheia.nome.deLado && cheia.nome.x > 407, "folha cheia: nome de lado na borda da direita");
  const q = encaixar({ "39x29": 1 })[0].vagas[0];
  assert.ok(q.x >= 3 && q.y >= 3 && q.x + q.w <= 417 && q.y + q.h <= 294, "quadro com borda nos quatro lados");
});

test("a pasta do aluno: pelo código e pelo nome, sem a ficha nem a arte pronta", () => {
  assert.deepEqual(codigoDaPasta("26 -CEX- 10 - MARIA EXEMPLO"), { aa: 26, sigla: "CEX", n: 10 });
  assert.equal(codigoDaPasta("2026-11-10 - C.E EXEMPLO"), null);
  assert.equal(codigoDaPasta("2026 - Aluguel - E .M. EXEMPLO"), null);
  const maria = { codigo: "26CEX-10", nome: "Maria de Exemplo" };
  assert.ok(ehDoAluno("26 -CEX- 10 - MARIA EXEMPLO", maria));
  assert.ok(!ehDoAluno("26 -CEX- 10 - JOANA EXEMPLO", maria), "mesmo número com outro nome não vale");
  assert.ok(!ehDoAluno("26 -CEX- 01 - MARIA EXEMPLO", maria));
  assert.ok(!ehDoAluno("25 -CEX- 10 - MARIA EXEMPLO", maria), "outro ano");
  const h = l => l.map(name => ({ name }));
  const nomes = l => l.map(x => x.name).join("|");
  const o = h(["A (10).JPG", "A (1).JPG", "A (2).JPG", "A - CERTIFICADO.jpg", "A (4).png", "Thumbs.db"]);
  assert.equal(nomes(fotosBoas(o)), "A (1).JPG|A (2).JPG|A (10).JPG");
  const e = { name: "A (2).jpg" };
  assert.ok(fotosBoas(o, [e]).includes(e), "a editada vale no lugar da original");
  assert.equal(fotosBoas(o, [e]).length, 3);
  assert.equal(fichaPeloNome(["A (2).JPG", "A (1).JPG", "A (11).JPG"]), "A (1).JPG");
});

test("tamanhos e preços: cada tamanho tem um produto só, o mesmo de Produtos e estoque", () => {
  const ids = TAMANHOS.map(t => produtoDoTamanho(t.id));
  ids.forEach((id, i) =>
    assert.ok(
      PADRAO.some(p => p.id === id && p.categoria === "venda"),
      TAMANHOS[i].id
    )
  );
  assert.equal(new Set(ids).size, TAMANHOS.length);
  assert.equal(produtoDoTamanho("39x29"), "quadro_30x40");
  assert.equal(produtoDoTamanho("porta10x15"), "porta_retrato_10x15");
});

test("rolo: foto de até 3 metros numa tira só dela (23/12/2026)", () => {
  const f = encaixar({ rolo60x300: 1, rolo30x40: 2 });
  confere(f, 3);
  assert.equal(f[0].vagas[0].h, 3000);
  assert.equal(f[0].w, 610);
  assert.equal(encaixar({ rolo60x300: 2 }).length, 2);
});

// ——— loja de fotos impressas do site ———
import fs from "node:fs";
import { LOJA_TAMANHOS, medidas, recortar, nitidezDoItem, soBordaBranca } from "../js/loja-arte.js";
import { precosDaLoja, linhaDaLoja, msgPronta } from "../js/loja-site.js";
const ler = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
test("loja: o que o cliente vê e o que é impresso usam o mesmo desenho e os mesmos tamanhos", () => {
  assert.equal(ler("js/loja-arte.js"), ler("site/publico/fotos/arte.js"), "copie um arquivo por cima do outro");
  const php = [...ler("site/publico/previas-api/loja-comum.php").matchAll(/'(rolo\d+x\d+)' => \[(\d+), (\d+)\]/g)].map(m => [
    m[1],
    +m[2],
    +m[3]
  ]);
  assert.deepEqual(
    php,
    LOJA_TAMANHOS.map(t => [t[0], t[2], t[3]])
  );
  LOJA_TAMANHOS.forEach(([id, , w, h]) => {
    const t = TAMANHOS.find(x => x.id === id);
    assert.deepEqual([t.w, t.h], [w, h]);
    assert.ok(w >= 400 && h >= 600, "menor que 40×60 é orçamento");
    assert.ok(produtoDoTamanho(id), "tem produto para guardar o preço");
  });
});
test("loja: o recorte tem a forma do papel, não sai da foto e acha a nitidez", () => {
  for (const [larg, alt] of [
    [4000, 6000],
    [6000, 4000]
  ])
    for (const [tam] of LOJA_TAMANHOS)
      for (const deitada of [false, true])
        for (const borda of ["sem", "branca", "preta"])
          for (const zoom of [1, 2.4]) {
            const o = { tam, deitada, borda, texto: "Ana" };
            Object.assign(o, recortar(o, larg, alt, { x: 0.02, y: 0.97 }, zoom));
            const m = medidas(o);
            assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= 1.0001 && o.y + o.h <= 1.0001);
            assert.ok(Math.abs((o.w * larg) / (o.h * alt) - m.foto.w / m.foto.h) < 1e-6, "não estica a foto");
            assert.ok(nitidezDoItem(o, larg) > 0);
            if (soBordaBranca(tam)) assert.equal(m.borda, "branca");
          }
});
test("loja: os preços do app vão para o site em centavos, e o pedido vira uma linha da fila", () => {
  assert.deepEqual(
    precosDaLoja([
      { id: "foto_40x60", preco: 55.5 },
      { id: "foto_60x90", preco: 0 },
      { id: "foto_30x40", preco: 20 }
    ]),
    { rolo40x60: 5550 }
  );
  const p = {
    nsu: "abcdefghjkmn-ipxabcde",
    cliente: "ANA EXEMPLO",
    pagoEm: "2026-12-23T18:00:00-03:00",
    itens: [
      { tam: "rolo40x60", qtd: 2 },
      { tam: "rolo40x60", qtd: 1 },
      { tam: "rolo60x90", qtd: 1 }
    ]
  };
  const l = linhaDaLoja(p, "001-EST-26");
  assert.deepEqual(l.itens, [
    { id: "rolo40x60", qtd: 3 },
    { id: "rolo60x90", qtd: 1 }
  ]);
  assert.equal(l.prazo, "2026-12-30");
  assert.equal(montarFila([l], {}).imprimir.length, 1);
  const f = montarFila([], { [l.k]: { nome: "Ana", itens: l.itens, entregue: "2026-12-28" } });
  assert.equal(f.entregue[0].col, "loja");
  assert.equal(f.entregue[0].id, p.nsu);
  assert.match(msgPronta(p), /^Oi, Ana! Suas fotos impressas estão prontas/);
});
