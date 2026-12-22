import { test } from "node:test";
import assert from "node:assert/strict";
import { PARADO, fechar, horas, segundos, somar, telaDoEndereco, telasDoDia, tempoPorPessoa } from "../js/tempo-uso.js";

const T = 1_800_000_000_000;
const b = (de, agora, toque, x = {}) => ({
  tela: "pr",
  email: "p@x",
  dia: "2026-12-22",
  hora: "09:00",
  ultimaBatida: T + de * 1000,
  agora: T + agora * 1000,
  ultimoToque: T + toque * 1000,
  ...x
});

test("soma enquanto a pessoa mexe e para depois de 5 minutos parada", () => {
  let e = somar(null, b(0, 30, 20));
  assert.equal(segundos(e), 30);
  // último toque em 20 s: conta até 320 s e não passa disso
  for (let t = 30; t < 900; t += 30) e = somar(e, b(t, t + 30, 20));
  assert.equal(segundos(e), 20 + PARADO / 1000);
});
test("duas abas abertas não contam em dobro; aparelho que dormiu não conta", () => {
  const e = somar(null, b(0, 30, 30));
  assert.equal(segundos(somar(e, b(0, 30, 30))), 30);
  assert.equal(somar(null, b(0, 3600, 3600)), null);
});
test("fecha o bloco em minutos inteiros e guarda a sobra", () => {
  const { docs, resto } = fechar(
    { email: "p@x", dia: "2026-12-22", telas: { pr: 605, inst: 40 }, ini: "09:00", fim: "09:11", ate: 1 },
    "Pedro"
  );
  assert.deepEqual(docs, [{ tipo: "tempo", texto: "09:00-09:11", n: 10, lista: "pr", por: "Pedro", email: "p@x", dia: "2026-12-22" }]);
  assert.deepEqual(resto.telas, { pr: 5, inst: 40 });
});
test("tela pelo endereço e horas por extenso", () => {
  assert.equal(telaDoEndereco("#inst-particular"), "inst");
  assert.equal(telaDoEndereco("#repasse"), "pr");
  assert.equal(telaDoEndereco(""), "home");
  assert.deepEqual([5, 60, 160].map(horas), ["5 min", "1h", "2h40"]);
});
test("junta tempo e ações por pessoa e dia; venda automática não conta como uso", () => {
  const t = (texto, n, lista) => ({ tipo: "tempo", texto, n, lista, por: "Pedro", email: "p@x", dia: "2026-12-22" });
  const [p] = tempoPorPessoa([
    t("10:00-10:12", 12, "inst"),
    t("09:05-09:30", 20, "pr"),
    { tipo: "hoje", n: 3, texto: "3 para hoje", email: "p@x", dia: "2026-12-22" },
    { tipo: "venda", n: 1, texto: "vendeu para Ana · pago pelo link (Pix)", email: "p@x", dia: "2026-12-22", em: "2026-12-22T23:00:00Z" },
    { tipo: "venda", n: 1, texto: "vendeu para Ana · pago no Pix (Inter)", email: "p@x", dia: "2026-12-21", em: "2026-12-21T23:00:00Z" }
  ]);
  const d = p.dias["2026-12-22"];
  assert.deepEqual([d.min, d.ini, d.fim, d.acoes], [32, "09:05", "10:12", 3]);
  assert.deepEqual(telasDoDia(d), [
    ["PR", 20],
    ["Instituições", 12]
  ]);
  assert.equal(p.dias["2026-12-21"], undefined);
});
