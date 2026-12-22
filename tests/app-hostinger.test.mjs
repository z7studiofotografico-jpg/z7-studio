import test from "node:test";
import assert from "node:assert/strict";
import { listarApp, mudancas, htaccess } from "../scripts/app-arquivos.mjs";

const RAIZ = new URL("../", import.meta.url).pathname;

test("app na hospedagem: vai o app e nada do resto do projeto", () => {
  const l = listarApp(RAIZ);
  for (const a of ["index.html", "sw.js", "config.js", "js/app.js", "manifest.webmanifest"]) assert.ok(l.includes(a), a);
  assert.deepEqual(
    l.filter(a => /^(scripts|tests|site|docs|\.git)|rules$|\.md$|package/.test(a)),
    []
  );
});

test("app na hospedagem: só envia o que mudou, a página e o sw.js por último", () => {
  const m = mudancas(
    { "js/a.js": "1", "js/velho.js": "1", "sw.js": "1" },
    { "sw.js": "2", "index.html": "1", "js/a.js": "1", "js/b.js": "1" }
  );
  assert.deepEqual(m, { enviar: ["js/b.js", "index.html", "sw.js"], apagar: ["js/velho.js"] });
});

test("app na hospedagem: só a cópia de teste fica fora do Google", () => {
  assert.match(htaccess("app-teste"), /noindex/);
  assert.doesNotMatch(htaccess("app"), /noindex/);
});
