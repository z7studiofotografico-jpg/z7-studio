// Sobe as páginas de site/publico para a hospedagem do site (Hostinger, por FTP). Roda no GitHub
// (.github/workflows/site-publico.yml) quando algo em site/publico muda. Ex.: site/publico/previa/index.html
// → z7studio.com.br/previa/ (a página do link da prévia do aluno).
import { Client } from "basic-ftp";
import fs from "node:fs";
import tls from "node:tls";
import path from "node:path";

const RAIZ = new URL("../site/publico/", import.meta.url).pathname;
const arquivos = [];
(function andar(dir) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) andar(p);
    else arquivos.push(path.relative(RAIZ, p));
  }
})(RAIZ);
// as partes comuns sobem primeiro: a página que precisa delas nunca fica no ar sem elas
arquivos.sort((a, b) => /-?comum\.php$/.test(b) - /-?comum\.php$/.test(a));
console.log("Arquivos:", arquivos.join(", "));
// (27/12/2026) o acesso com que o site grava o contato do formulário e as medidas da beca (usuário "site-z7", que só cria
// essas duas coisas). Se não sair, para aqui, antes de enviar qualquer coisa: o site continua como estava.
let acessoDoSite = "";
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  const { CFG } = await import("./config.mjs");
  const cracha = await getAuth(initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) })).createCustomToken(
    "site-z7"
  );
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=" + CFG.firebase.apiKey, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: cracha, returnSecureToken: true })
  });
  const j = await r.json().catch(() => ({}));
  acessoDoSite = String(j.refreshToken || "");
  if (!/^[\w.~+/=-]{50,}$/.test(acessoDoSite)) throw new Error("O Firebase não criou o acesso do site (HTTP " + r.status + ").");
  console.log(`::add-mask::${acessoDoSite}`);
}
const ftp = new Client(60000);
// (23/12/2026) com criptografia (FTPS): a senha e as chaves não passam abertas. Se o certificado do servidor não conferir,
// para aqui, antes de enviar qualquer coisa: o site continua como estava.
// O certificado da Hostinger está no nome dela (*.hstgr.io), não no do nosso endereço: confere por esse nome.
await ftp.access({
  host: process.env.FTP_HOST,
  user: process.env.FTP_USER,
  password: process.env.FTP_PASS,
  secure: true,
  secureOptions: { checkServerIdentity: (_, cert) => tls.checkServerIdentity("ftp.hstgr.io", cert) }
});
// a conta FTP pode começar na pasta do usuário (com public_html dentro) ou já no public_html
const raizSite = (await ftp.list()).some(x => x.name === "public_html") ? "/public_html" : await ftp.pwd();
for (const a of arquivos) {
  await ftp.cd(raizSite);
  const pasta = path.dirname(a);
  if (pasta !== ".") await ftp.ensureDir(pasta);
  await ftp.uploadFrom(path.join(RAIZ, a), path.basename(a));
  console.log("Subiu:", a);
}
// os segredos (do GitHub, opcionais) vão só para o site, nunca para o repositório, num arquivo só (segredo.php):
// INFINITEPAY_KEY (pagamentos) e WA_APP_SECRET (o segredo do app da Meta, que confere as conversas do WhatsApp)
const linhas = [];
const limpo = v => String(v || "").replace(/[^A-Za-z0-9._-]/g, "");
if (process.env.INFINITEPAY_KEY) linhas.push(`const Z7_INFINITE_KEY = '${limpo(process.env.INFINITEPAY_KEY)}';`);
if (process.env.WA_APP_SECRET) linhas.push(`const Z7_WA_APP_SECRET = '${limpo(process.env.WA_APP_SECRET)}';`);
// (22/12/2026) a chave que deixa o site acordar o robô da baixa quando um pagamento chega (só liga robôs deste projeto)
if (process.env.ROBO_TOKEN) linhas.push(`const Z7_ROBO_TOKEN = '${limpo(process.env.ROBO_TOKEN)}';`);
// conferência sem mostrar a chave: a da Meta tem 32 letras/números (0-9 e a-f)
if (process.env.WA_APP_SECRET) {
  const w = limpo(process.env.WA_APP_SECRET);
  console.log(`WA_APP_SECRET: ${w.length} caracteres, ${/^[0-9a-f]{32}$/.test(w) ? "formato certo" : "FORMATO ESTRANHO"}`);
}
// (03/12/2026) Banco Inter na hora: credenciais em segredo.php e o certificado/chave numa pasta fechada (.z7inter)
if (process.env.INTER_CLIENT_ID && process.env.INTER_CLIENT_SECRET) {
  linhas.push(`const Z7_INTER_CLIENT_ID = '${limpo(process.env.INTER_CLIENT_ID)}';`);
  linhas.push(`const Z7_INTER_CLIENT_SECRET = '${limpo(process.env.INTER_CLIENT_SECRET)}';`);
  linhas.push(`const Z7_INTER_CONTA = '${String(process.env.INTER_CONTA_CORRENTE || "").replace(/\D/g, "")}';`);
  // chave Pix do Inter: a do segredo INTER_PIX_CHAVE; sem ela, o CNPJ do estúdio
  const chavePix = String(process.env.INTER_PIX_CHAVE || "28336346000184").replace(/[^A-Za-z0-9@.+_-]/g, "");
  linhas.push(`const Z7_INTER_PIX_CHAVE = '${chavePix}';`);
}
if (acessoDoSite) linhas.push(`const Z7_SITE_ACESSO = '${acessoDoSite}';`);
if (linhas.length) {
  const { Readable } = await import("node:stream");
  await ftp.cd(raizSite);
  await ftp.ensureDir("previas-api");
  await ftp.uploadFrom(Readable.from([Buffer.from(`<?php\n${linhas.join("\n")}\n`)]), "segredo.php");
  console.log(`Subiu: previas-api/segredo.php (${linhas.length} segredo${linhas.length > 1 ? "s" : ""})`);
}
if (process.env.INTER_CERT && process.env.INTER_KEY) {
  const { Readable } = await import("node:stream");
  const pem = v => Buffer.from(String(v).replace(/\\n/g, "\n").trim() + "\n");
  await ftp.cd(raizSite);
  await ftp.ensureDir("previas-api/.z7inter");
  await ftp.uploadFrom(Readable.from([Buffer.from("Require all denied\n")]), ".htaccess");
  await ftp.uploadFrom(Readable.from([pem(process.env.INTER_CERT)]), "cert.pem");
  await ftp.uploadFrom(Readable.from([pem(process.env.INTER_KEY)]), "key.pem");
  console.log("Subiu: certificado e chave do Inter (pasta fechada)");
}
ftp.close();
