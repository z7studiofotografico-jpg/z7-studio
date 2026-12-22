// Sobe o app (index.html, js, css, ícones…) para a hospedagem do site (Hostinger, por FTP).
// Roda no GitHub (.github/workflows/app-hostinger.yml). PASTA=app-teste → cópia de teste em
// z7studio.com.br/app-teste/; PASTA=app → a pasta do endereço app.z7studio.com.br.
// Só envia o que mudou (compara com a lista .z7-enviados.json guardada na hospedagem) e só apaga arquivos
// que ele mesmo enviou antes. Nunca mexe fora da PASTA.
import { Client } from "basic-ftp";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable, Writable } from "node:stream";
import { listarApp, mudancas, htaccess } from "./app-arquivos.mjs";

const PASTA = process.env.PASTA || "app-teste";
if (!["app", "app-teste"].includes(PASTA)) throw new Error("PASTA só pode ser app ou app-teste.");
const LISTA = ".z7-enviados.json";
const RAIZ = new URL("../", import.meta.url).pathname;

const conteudo = new Map(listarApp(RAIZ).map(a => [a, fs.readFileSync(path.join(RAIZ, a))]));
conteudo.set(".htaccess", Buffer.from(htaccess(PASTA)));
const agora = Object.fromEntries([...conteudo].map(([a, b]) => [a, crypto.createHash("sha256").update(b).digest("hex")]));

const ftp = new Client(60000);
try {
  await ftp.access({ host: process.env.FTP_HOST, user: process.env.FTP_USER, password: process.env.FTP_PASS, secure: false });
  // a conta FTP pode começar na pasta do usuário (com public_html dentro) ou já no public_html
  const raizSite = (await ftp.list()).some(x => x.name === "public_html") ? "/public_html" : await ftp.pwd();
  const base = path.posix.join(raizSite, PASTA);
  await ftp.ensureDir(base);
  const nomes = (await ftp.list()).map(x => x.name);
  let antes = {};
  if (nomes.includes(LISTA)) {
    const partes = [];
    await ftp.downloadTo(new Writable({ write: (c, _, ok) => (partes.push(c), ok()) }), LISTA);
    antes = JSON.parse(Buffer.concat(partes).toString("utf8"));
  } else if (nomes.some(n => n !== "." && n !== "..")) {
    throw new Error(`A pasta ${PASTA} já tem arquivos que não são do app. Nada foi enviado.`);
  }
  const guardarLista = async l => {
    await ftp.cd(base);
    await ftp.uploadFrom(Readable.from([Buffer.from(JSON.stringify(l))]), LISTA);
  };
  // a lista vai primeiro: se o envio parar no meio, a próxima rodada reconhece a pasta e continua
  if (!nomes.includes(LISTA)) await guardarLista({});
  const { enviar, apagar } = mudancas(antes, agora);
  console.log(`Pasta ${PASTA}: ${enviar.length} para enviar, ${apagar.length} para apagar, ${conteudo.size} no total.`);
  const feito = { ...antes };
  let enviados = 0;
  for (const a of enviar) {
    await ftp.cd(base);
    const dir = path.posix.dirname(a);
    if (dir !== ".") await ftp.ensureDir(dir);
    const nome = path.posix.basename(a);
    // envia com outro nome e troca no fim: quem estiver abrindo o app nunca pega um arquivo pela metade
    await ftp.uploadFrom(Readable.from([conteudo.get(a)]), nome + ".z7novo");
    await ftp.rename(nome + ".z7novo", nome);
    feito[a] = agora[a];
    // guarda de 25 em 25: se o envio parar no meio, a próxima rodada continua de onde parou
    if (++enviados % 25 === 0) await guardarLista(feito);
  }
  for (const a of apagar) {
    await ftp.cd(base);
    await ftp.remove(a, true);
    delete feito[a];
  }
  if (enviar.length || apagar.length) await guardarLista(feito);
  console.log("Pronto.");
} finally {
  ftp.close();
}
