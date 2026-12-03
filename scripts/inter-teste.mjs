// 🧪 Teste da API de Cobrança do Banco Inter: confere certificado/chave/credenciais, emite 1 boleto de teste
// (R$ 10,00), espera sair da fila, lê a linha digitável e o Pix, e cancela. Não mexe em nada do app (Firestore).
// Só roda no ambiente de teste (sandbox). Igual ao cora-teste.mjs.
import { conectar, seuNumero, ambiente } from "./inter-api.mjs";

if (ambiente !== "stage") {
  console.error("O teste só roda no ambiente de teste do Inter (INTER_AMBIENTE=stage).");
  process.exit(1);
}

const api = await conectar();
console.log("✓ Certificado, chave e credenciais aceitos: token do Inter recebido (ambiente de teste).");

const venc = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const ref = seuNumero("teste-" + Date.now());
const nova = await api.emitir({
  seuNumero: ref,
  valorNominal: 10.0,
  dataVencimento: venc,
  numDiasAgenda: 60,
  pagador: {
    cpfCnpj: "03639026438",
    tipoPessoa: "FISICA",
    nome: "Cliente Teste Z7",
    endereco: "Estrada Dr. Rufino Goncalves Ferreira",
    numero: "290",
    bairro: "Centro",
    cidade: "Nilopolis",
    uf: "RJ",
    cep: "26510000"
  },
  multa: { codigo: "PERCENTUAL", taxa: 2 },
  mora: { codigo: "TAXAMENSAL", taxa: 1 },
  formasRecebimento: ["BOLETO", "PIX"]
});

const cod = nova.codigoSolicitacao;
if (!cod) throw new Error("O Inter não devolveu codigoSolicitacao: " + JSON.stringify(nova).slice(0, 300));
console.log(`✓ Cobrança criada: codigoSolicitacao ${cod} · seuNumero ${ref} · vence ${venc}`);

const d = await api.esperarEmitido(cod);
const c = d.cobranca || d;
const bol = d.boleto || {};
const pix = d.pix || {};
console.log(`✓ Situação: ${c.situacao || "?"}`);
console.log(
  `  linha digitável: ${bol.linhaDigitavel ? "ok" : "—"} · nossoNumero: ${bol.nossoNumero || "—"} · Pix copia-e-cola: ${pix.pixCopiaECola ? "ok" : "—"}`
);

try {
  const p = await api.pdf(cod);
  const base64 = p && (p.pdf || p.pdfBase64 || (typeof p === "string" ? p : null));
  console.log(`✓ PDF: ${base64 ? Math.round((base64.length * 3) / 4 / 1024) + " KB" : "não veio base64"}`);
} catch (e) {
  console.log("(PDF não veio: " + e.message + ")");
}

await api.cancelar(cod, "teste da integração Z7").then(
  () => console.log("✓ Cobrança de teste cancelada."),
  e => console.log("(não cancelou: " + e.message + ")")
);

console.log("Tudo certo com a API do Inter ✅");
