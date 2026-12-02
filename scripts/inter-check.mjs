// ✅ Check da integração do Inter: só AUTENTICA (pega o token com mTLS + OAuth) e confirma que o certificado,
// a chave e as credenciais estão certos. NÃO emite boleto, NÃO lê nem grava nada do app. Seguro em produção.
// Usado pelo workflow "Inter · testar a API" porque a conta só tem credencial de produção (o sandbox do Inter
// exige credencial separada).
import { conectar, ambiente } from "./inter-api.mjs";

await conectar();
console.log(`✅ Integração do Inter OK no ambiente "${ambiente}": certificado, chave e credenciais aceitos, token recebido.`);
console.log("Nada foi emitido — foi só a autenticação.");
