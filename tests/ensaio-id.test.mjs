import test from "node:test";
import assert from "node:assert/strict";
import {
  tipoIdEnsaio,
  fmtCodigoEnsaio,
  lerCodigoEnsaio,
  precisaCodigo,
  maiorEnsaio,
  anoDoFechamento,
  darCodigoEnsaio,
  darCodigoAgenda
} from "../js/ensaio-id.js";

test("ID do ensaio: tipo pelo serviço do Funil", () => {
  assert.equal(tipoIdEnsaio("Formatura individual (estúdio)"), "EST");
  assert.equal(tipoIdEnsaio("Formatura individual (externo)"), "EXT");
  assert.equal(tipoIdEnsaio("Corporativo"), "COP");
  assert.equal(tipoIdEnsaio("Retrato"), "EST");
  assert.equal(tipoIdEnsaio("Turma"), "");
  assert.equal(tipoIdEnsaio("Outro"), "");
});
test("ID do ensaio: formato 001-EST-26 e leitura", () => {
  assert.equal(fmtCodigoEnsaio(2026, "EST", 1), "001-EST-26");
  assert.equal(fmtCodigoEnsaio(2027, "COP", 123), "123-COP-27");
  assert.deepEqual(lerCodigoEnsaio("042-ext-26"), { aa: "26", tipo: "EXT", n: 42 });
  assert.equal(lerCodigoEnsaio("26CEPNCP-01"), null);
});
test("ID do ensaio: só venda fechada de ensaio e sem ID", () => {
  assert.equal(precisaCodigo({ etapa: "FECHADO", servico: "Corporativo" }), true);
  assert.equal(precisaCodigo({ etapa: "FECHADO", servico: "Corporativo", codigoEnsaio: "001-COP-26" }), false);
  assert.equal(precisaCodigo({ etapa: "PROPOSTA ENVIADA", servico: "Corporativo" }), false);
  assert.equal(precisaCodigo({ etapa: "FECHADO", servico: "Turma" }), false);
  assert.equal(anoDoFechamento({ fechadoEm: "2025-12-30" }), 2025);
  assert.equal(
    maiorEnsaio(2026, "EST", [{ codigoEnsaio: "007-EST-26" }, { codigoEnsaio: "009-EXT-26" }, { codigoEnsaio: "050-EST-25" }]),
    7
  );
});

// Firestore de mentira (em memória) para a transação
function fsFalso(dados) {
  const doc = (_db, c, id) => ({ caminho: c + "/" + id });
  const runTransaction = async (_db, fn) => {
    const ops = [];
    const r = await fn({
      get: async ref => ({ exists: () => ref.caminho in dados, data: () => dados[ref.caminho] }),
      set: (ref, d) => ops.push(() => (dados[ref.caminho] = d)),
      update: (ref, d) => ops.push(() => Object.assign(dados[ref.caminho], d))
    });
    ops.forEach(f => f());
    return r;
  };
  return { doc, runTransaction };
}
test("ID do ensaio: segue a sequência por ano e tipo e não dá dois IDs ao mesmo lead", async () => {
  const dados = {
    "leads/a": { etapa: "FECHADO", servico: "Formatura individual (estúdio)", fechadoEm: "2026-10-01" },
    "leads/b": { etapa: "FECHADO", servico: "Formatura individual (estúdio)", fechadoEm: "2026-10-02" },
    "leads/c": { etapa: "FECHADO", servico: "Formatura individual (externo)", fechadoEm: "2026-10-02" }
  };
  const FS = fsFalso(dados);
  assert.equal(await darCodigoEnsaio(FS, null, "a", []), "001-EST-26");
  assert.equal(await darCodigoEnsaio(FS, null, "a", []), "001-EST-26");
  assert.equal(await darCodigoEnsaio(FS, null, "b", []), "002-EST-26");
  assert.equal(await darCodigoEnsaio(FS, null, "c", []), "001-EXT-26");
  assert.equal(dados["ids/ensaio_26EST"].ultimo, 2);
  // sem internet: não chuta número
  const off = { doc: FS.doc, runTransaction: async () => Promise.reject(new Error("offline")) };
  const w = console.warn;
  console.warn = () => {};
  assert.equal(await darCodigoEnsaio(off, null, "a", []), "");
  console.warn = w;
});

test("WhatsApp certo no Android: o link abre direto o app do número em uso", async () => {
  const { linkNoApp } = await import("../js/numeros-celular.js");
  const u = linkNoApp("https://wa.me/5521999998888?text=Ol%C3%A1%20tudo%20bem", "business");
  assert.match(u, /^intent:\/\/send\/\?phone=5521999998888&text=Ol%C3%A1%20tudo%20bem#Intent;scheme=whatsapp;package=com\.whatsapp\.w4b;/);
  assert.match(u, /S\.browser_fallback_url=https%3A%2F%2Fwa\.me%2F5521999998888/);
  assert.match(linkNoApp("https://wa.me/5521999998888", "whatsapp"), /package=com\.whatsapp;/);
  assert.equal(linkNoApp("https://wa.me/5521999998888", ""), "");
  assert.equal(linkNoApp("https://exemplo.com", "whatsapp"), "");
});

test("ID do ensaio da Agenda: um só ID por pessoa e troca de sequência se mudar o lugar", async () => {
  const dados = {
    "ensaios/a": { cliente: "A", tipo: "Retrato", data: "2026-12-01" },
    "ensaios/b": { cliente: "B", tipo: "Retrato", local: "externo", data: "2026-12-02", leadId: "v" },
    "ensaios/c": { cliente: "C", tipo: "Infantil", data: "2027-01-05", leadId: "z" },
    "ensaios/p": { kind: "pessoal", data: "2026-12-02" },
    "leads/v": { etapa: "PROPOSTA ENVIADA" },
    "leads/z": { etapa: "FECHADO", codigoEnsaio: "009-EST-26" }
  };
  const FS = fsFalso(dados);
  assert.equal(await darCodigoAgenda(FS, null, "a", []), "001-EST-26");
  assert.equal(await darCodigoAgenda(FS, null, "a", []), "001-EST-26");
  assert.equal(await darCodigoAgenda(FS, null, "b", []), "001-EXT-26");
  assert.equal(dados["leads/v"].codigoEnsaio, "001-EXT-26");
  assert.equal(await darCodigoAgenda(FS, null, "c", []), "009-EST-26");
  assert.equal(await darCodigoAgenda(FS, null, "p", []), "");
  dados["ensaios/a"].local = "externo";
  assert.equal(await darCodigoAgenda(FS, null, "a", []), "002-EXT-26");
});
