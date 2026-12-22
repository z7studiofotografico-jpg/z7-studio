// Quais arquivos fazem parte do app na hospedagem. O resto do projeto (robôs, testes, regras, documentos)
// nunca vai para lá.
import fs from "node:fs";
import path from "node:path";

const SOLTOS = ["index.html", "medidas.html", "config.js", "sw.js", "manifest.webmanifest"];
const PASTAS = ["js", "css", "icons", "amostras", "modelos"];

export function listarApp(raiz) {
  const r = [];
  const andar = d => {
    for (const n of fs.readdirSync(path.join(raiz, d)).sort()) {
      if (n.startsWith(".")) continue;
      const p = path.posix.join(d, n);
      if (fs.statSync(path.join(raiz, p)).isDirectory()) andar(p);
      else r.push(p);
    }
  };
  PASTAS.forEach(andar);
  return [...r, ...SOLTOS];
}

// O que enviar e o que apagar. A página e o sw.js vão por último: só apontam para arquivos que já chegaram.
export function mudancas(antes, agora) {
  const ordem = a => (a === "sw.js" ? 2 : a.endsWith(".html") ? 1 : 0);
  return {
    enviar: Object.keys(agora)
      .filter(a => antes[a] !== agora[a])
      .sort((a, b) => ordem(a) - ordem(b)),
    apagar: Object.keys(antes).filter(a => !(a in agora))
  };
}

// no-transform: pede à rede da Hostinger para não recomprimir as imagens (ícones e amostras)
export function htaccess(pasta) {
  return `# Gerado por scripts/app-arquivos.mjs (não editar aqui)
DirectoryIndex index.html
Options -Indexes
AddType application/manifest+json .webmanifest
AddType text/javascript .js
AddType application/octet-stream .onnx
AddDefaultCharset utf-8
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !https
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=302,L]
</IfModule>
<FilesMatch "^\\.z7-">
  Require all denied
</FilesMatch>
<IfModule mod_headers.c>
  Header set Access-Control-Allow-Origin "*"
  Header set Cache-Control "no-cache, no-transform"
  <FilesMatch "\\.(onnx|mp4)$">
    Header set Cache-Control "public, max-age=2592000, no-transform"
  </FilesMatch>
${pasta === "app-teste" ? '  Header set X-Robots-Tag "noindex, nofollow"\n' : ""}</IfModule>
`;
}
