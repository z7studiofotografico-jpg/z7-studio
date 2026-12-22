// Confere o app já publicado: baixa cada arquivo e compara com o do projeto, e olha os cabeçalhos.
import fs from "node:fs";
import path from "node:path";
import { listarApp } from "./app-arquivos.mjs";

const BASE = process.argv[2];
const RAIZ = new URL("../", import.meta.url).pathname;
const erros = [];
const arquivos = listarApp(RAIZ);
const conferir = async a => {
  const r = await fetch(new URL(a, BASE), { cache: "no-store" });
  const b = Buffer.from(await r.arrayBuffer());
  if (!r.ok) erros.push(`${a}: resposta ${r.status}`);
  else if (!b.equals(fs.readFileSync(path.join(RAIZ, a))))
    erros.push(
      `${a}: diferente do projeto (${r.headers.get("content-type")}, ${b.length} bytes, no projeto ${fs.statSync(path.join(RAIZ, a)).size})`
    );
  if (["index.html", "sw.js", "js/app.js", "manifest.webmanifest", "modelos/face_detection_yunet_2023mar_dyn.onnx"].includes(a))
    console.log(a, r.status, r.headers.get("content-type"), "|", r.headers.get("cache-control"), "|", r.headers.get("server"));
};
// 8 de cada vez: rápido, sem sobrecarregar a hospedagem
const fila = [...arquivos];
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (fila.length) await conferir(fila.shift());
  })
);
const inicio = await fetch(BASE);
if (!inicio.ok || !(await inicio.text()).includes("manifest.webmanifest")) erros.push(`endereço inicial: resposta ${inicio.status}`);
for (const [a, esperado] of [
  ["js/nao-existe.js", [404]],
  [".z7-enviados.json", [403, 404]]
]) {
  const r = await fetch(new URL(a, BASE));
  console.log(a, r.status);
  if (!esperado.includes(r.status)) erros.push(`${a}: resposta ${r.status}`);
}
console.log(`${arquivos.length} arquivos conferidos, ${erros.length} problema(s).`);
erros.slice(0, 20).forEach(e => console.log("✗", e));
if (erros.length) process.exit(1);
