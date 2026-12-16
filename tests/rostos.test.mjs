import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { agrupar, parecido, centro, maisParecido } from "../js/rostos-separar.js";

// vetores de teste (normalizados): 3 pessoas bem diferentes, com variações de cada uma
function norm(a) {
  const n = Math.sqrt(a.reduce((s, x) => s + x * x, 0)) || 1;
  return a.map(x => x / n);
}
function pessoa(base, ruido, k) {
  return Array.from({ length: k }, () => norm(base.map(v => v + (Math.random() - 0.5) * ruido)));
}

test("agrupar: junta variações da mesma pessoa e separa pessoas diferentes", () => {
  const A = pessoa([1, 0, 0, 0], 0.2, 5);
  const B = pessoa([0, 1, 0, 0], 0.2, 4);
  const C = pessoa([0, 0, 1, 0], 0.2, 3);
  const itens = [...A, ...B, ...C].map((emb, i) => ({ id: i, emb }));
  const grupos = agrupar(itens, 0.42);
  assert.equal(grupos.length, 3, "deve achar 3 pessoas");
  // cada grupo tem só itens de uma pessoa (os 5 primeiros são A, depois 4 de B, depois 3 de C)
  const faixa = id => (id < 5 ? "A" : id < 9 ? "B" : "C");
  for (const g of grupos) assert.equal(new Set(g.map(faixa)).size, 1, "um grupo não pode misturar pessoas");
});

test("agrupar: um rosto sozinho vira um grupo só dele", () => {
  const itens = [
    { id: 0, emb: norm([1, 0, 0]) },
    { id: 1, emb: norm([1, 0.1, 0]) },
    { id: 2, emb: norm([0, 0, 1]) }
  ];
  const grupos = agrupar(itens, 0.42);
  assert.equal(grupos.length, 2);
  assert.ok(grupos.some(g => g.length === 1 && g[0] === 2));
});

test("agrupar: não encadeia — A~B e B~C não podem juntar A e C quando A e C são diferentes", () => {
  const ang = t => norm([Math.cos(t), Math.sin(t), 0]);
  const itens = [
    { id: "A", emb: ang(0) },
    { id: "B", emb: ang(0.9) },
    { id: "C", emb: ang(1.8) }
  ];
  // A·B ≈ 0,62 e B·C ≈ 0,62 (passam do limiar), mas A·C ≈ -0,23 (bem abaixo): A e C não são a mesma pessoa
  const grupos = agrupar(itens, 0.42);
  const g = id => grupos.findIndex(x => x.includes(id));
  assert.notEqual(g("A"), g("C"), "A e C são diferentes e não podem cair no mesmo aluno");
});

test("maisParecido acha o aluno certo para uma foto nova", () => {
  const a = norm([1, 0, 0]),
    b = norm([0, 1, 0]);
  const centros = [a, b];
  assert.equal(maisParecido(norm([0.9, 0.1, 0]), centros).qual, 0);
  assert.equal(maisParecido(norm([0.1, 0.9, 0]), centros).qual, 1);
});

test("centro de um grupo fica entre os rostos e é unitário", () => {
  const c = centro([norm([1, 0.2, 0]), norm([1, -0.2, 0])]);
  assert.ok(Math.abs(Math.hypot(...c) - 1) < 1e-6, "o centro é normalizado");
  assert.ok(parecido(c, norm([1, 0, 0])) > 0.98);
});

// rostos reais (CIEP 156): o agrupador tem que respeitar a semelhança medida pelo modelo
test("rostos reais: pares muito parecidos ficam juntos; muito diferentes, separados", () => {
  const itens = JSON.parse(fs.readFileSync(new URL("./fixtures-rostos.json", import.meta.url)));
  const grupos = agrupar(itens, 0.42);
  const g = id => grupos.findIndex(x => x.includes(id));
  // nem um grupo só, nem todos soltos
  assert.ok(grupos.length > 8 && grupos.length < itens.length, `grupos fora do esperado: ${grupos.length}`);
  // confere a regra em cada par: parecido alto → mesmo grupo; parecido baixo → grupos diferentes
  let altos = 0,
    baixos = 0;
  for (let i = 0; i < itens.length; i++)
    for (let j = i + 1; j < itens.length; j++) {
      const s = parecido(itens[i].emb, itens[j].emb);
      if (s >= 0.6) altos++, assert.equal(g(itens[i].id), g(itens[j].id), `${itens[i].id} e ${itens[j].id} deviam estar juntos`);
      if (s <= 0.15) baixos++, assert.notEqual(g(itens[i].id), g(itens[j].id), `${itens[i].id} e ${itens[j].id} não podiam juntar`);
    }
  assert.ok(altos > 5 && baixos > 20, "o conjunto de teste precisa de pares claros dos dois tipos");
});
