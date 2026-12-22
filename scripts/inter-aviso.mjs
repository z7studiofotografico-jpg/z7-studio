// 🔔 Liga o aviso do Banco Inter (22/12/2026): cadastra no Inter o endereço do site que recebe "este boleto/Pix foi
// pago" (site/publico/previas-api/inter-aviso.php). Roda uma vez, à mão (inter-aviso.yml).
// O registro do GitHub é público: o endereço leva uma senha, então nunca é escrito aqui.
import crypto from "node:crypto";
import { conectar } from "./inter-api.mjs";

const senha = crypto.createHmac("sha256", process.env.INTER_CLIENT_SECRET.trim()).update("z7-aviso-inter").digest("hex").slice(0, 40);
const SITE = "https://z7studio.com.br/previas-api/inter-aviso.php";
const url = `${SITE}?k=${senha}`;
const chavePix = String(process.env.INTER_PIX_CHAVE || "28336346000184")
  .trim()
  .replace(/^\+/, "");
const limpar = t =>
  String(t || "")
    .split(senha)
    .join("***");

// o endereço precisa estar no ar antes de o Inter começar a avisar
const t = await fetch(url);
if (!t.ok) {
  console.error(`O site ainda não responde no endereço do aviso (HTTP ${t.status}). Rode antes "Páginas do site".`);
  process.exit(1);
}

async function ligar(nome, escopos, caminho) {
  try {
    const api = await conectar(escopos);
    const atual = await api.verAviso(caminho).catch(e => {
      if (e.status === 404) return null;
      throw e;
    });
    const antes = (atual && atual.webhookUrl) || "";
    if (antes && !antes.startsWith(SITE)) {
      // outro sistema já recebe os avisos: não troca sem o dono saber
      console.error(`${nome}: já existe outro endereço cadastrado no Inter (${new URL(antes).host}). Não mudei nada.`);
      process.exitCode = 1;
      return;
    }
    if (antes !== url) await api.ligarAviso(caminho, url);
    console.log(`${nome}: aviso ligado.`);
  } catch (e) {
    console.error(`${nome}: não liguei. ${limpar(e.message).slice(0, 300)}`);
    process.exitCode = 1;
  }
}
await ligar("Boleto", "boleto-cobranca.write boleto-cobranca.read", "/cobranca/v3/cobrancas/webhook");
await ligar("Pix na hora", "webhook.write webhook.read", `/pix/v2/webhook/${encodeURIComponent(chavePix)}`);
