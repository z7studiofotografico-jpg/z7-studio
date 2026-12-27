// O registro do GitHub é público: os robôs não podem escrever de quem é o pagamento.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const rodar = codigo =>
  spawnSync(process.execPath, ["--input-type=module", "-e", `import ${JSON.stringify(new URL("../scripts/registro.mjs", import.meta.url).href)};\n${codigo}`], {
    encoding: "utf8"
  });

test("mensagem de erro do banco sai sem o código do aluno, e-mail, telefone ou CPF", () => {
  const r = rodar(
    `console.log("Baixa:", new Error("5 NOT_FOUND: No document to update: projects/p/databases/(default)/documents/repasse/rep_CIEP 1_FULANA DE TAL").message);
     console.warn("fala com fulana@exemplo.com.br", "(21) 90000-1234", "123.456.789-09", 21900001234);
     console.log("Hoje 2026-12-27T18:57:09.000Z · 2026-12-27 18:57:09 · R$ 1350.50 · 6500 leituras");`
  );
  const t = r.stdout + r.stderr;
  assert.doesNotMatch(t, /FULANA|fulana|90000|900001234|123\.456/);
  assert.match(t, /documents\/…/);
  assert.match(t, /2026-12-27T18:57:09.000Z · 2026-12-27 18:57:09 · R\$ 1350.50 · 6500 leituras/);
});

test("robô que cai com erro também não mostra, e termina com falha", () => {
  for (const c of [`throw new Error("x documents/repasse/FULANA")`, `await Promise.reject(new Error("x documents/repasse/FULANA"))`, `Promise.reject(new Error("x documents/repasse/FULANA"))`]) {
    const r = rodar(c);
    assert.equal(r.status, 1);
    assert.doesNotMatch(r.stdout + r.stderr, /FULANA/);
    assert.match(r.stderr, /documents\/…/);
  }
});

test("os robôs que leem o banco usam a proteção e não escrevem o código do cadastro", () => {
  const pasta = new URL("../scripts/", import.meta.url);
  for (const n of fs.readdirSync(pasta).filter(n => n.endsWith(".mjs"))) {
    const s = fs.readFileSync(new URL(n, pasta), "utf8");
    if (/firebase-admin\/firestore/.test(s) && n !== "leituras.mjs") assert.match(s, /\.\/(leituras|registro)\.mjs"/, n);
    for (const l of s.match(/console\.(log|warn|error)\([^;]*;/g) || [])
      assert.doesNotMatch(l, /\b(f|c|r|d|achou|achou\.ref)\.id\b|\.email\b|respEmail/, n + ": " + l);
  }
});
