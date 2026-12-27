// API de Cobrança v3 do Banco Inter (boleto com Pix): mTLS (certificado + chave privada) + token OAuth
// client_credentials. Mesma ideia do cora-api.mjs, com a "cara" igual (conectar() → { emitir, detalhes, pdf,
// cancelar } + seuNumero), para o resto do sistema mudar o mínimo.
//
// Os segredos ficam só no GitHub (Settings → Secrets):
//   INTER_CLIENT_ID, INTER_CLIENT_SECRET, INTER_CERT (certificado .crt/.pem), INTER_KEY (chave privada .key)
// Opcionais: INTER_CONTA_CORRENTE (só se a aplicação tiver mais de uma conta) · INTER_AMBIENTE ("stage" teste
// padrão, ou "prod" boletos de verdade).
//
// Diferenças em relação à Cora: o Inter pede client_secret e scope no token; o valor vai em REAIS (valorNominal:
// 191.88), não em centavos; a emissão é assíncrona (devolve só o codigoSolicitacao e o boleto fica
// EM_PROCESSAMENTO por alguns segundos até sair a linha digitável e o Pix).
import "./registro.mjs"; // o que sai no registro público passa por aqui
import https from "node:https";
import crypto from "node:crypto";

const AMB = (process.env.INTER_AMBIENTE || "stage").trim() === "prod" ? "prod" : "stage";
// produção x sandbox (o sandbox espelha a produção)
const HOST = AMB === "prod" ? "cdpj.partners.bancointer.com.br" : "cdpj-sandbox.partners.uatinter.co";
const ESCOPOS = "boleto-cobranca.write boleto-cobranca.read";
export const ambiente = AMB;

function faltando() {
  return ["INTER_CLIENT_ID", "INTER_CLIENT_SECRET", "INTER_CERT", "INTER_KEY"].filter(k => !String(process.env[k] || "").trim());
}
const agente = () =>
  new https.Agent({
    cert: process.env.INTER_CERT.replace(/\\n/g, "\n"),
    key: process.env.INTER_KEY.replace(/\\n/g, "\n"),
    keepAlive: true
  });

function pedir(ag, metodo, caminho, { corpo, headers = {}, form } = {}) {
  return new Promise((ok, erro) => {
    const dados = form ? new URLSearchParams(form).toString() : corpo ? JSON.stringify(corpo) : "";
    const req = https.request(
      {
        host: HOST,
        path: caminho,
        method: metodo,
        agent: ag,
        headers: Object.assign(
          { accept: "application/json" },
          dados
            ? {
                "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json",
                "Content-Length": Buffer.byteLength(dados)
              }
            : {},
          headers
        )
      },
      res => {
        const partes = [];
        res.on("data", c => partes.push(c));
        res.on("end", () => {
          const t = Buffer.concat(partes).toString("utf8");
          let j = null;
          try {
            j = t ? JSON.parse(t) : null;
          } catch (e) {
            j = { texto: t };
          }
          if (res.statusCode >= 400)
            return erro(
              Object.assign(new Error(`Inter ${metodo} ${caminho}: HTTP ${res.statusCode} ${t.slice(0, 300)}`), { status: res.statusCode })
            );
          ok(j);
        });
      }
    );
    req.on("error", erro);
    req.setTimeout(30000, () => req.destroy(new Error("Inter: tempo esgotado")));
    if (dados) req.write(dados);
    req.end();
  });
}

const dorme = ms => new Promise(r => setTimeout(r, ms));

// cliente da API: pega o token na primeira chamada (vale 1h; o robô roda e termina, então um token por execução basta)
export async function conectar(escopos = ESCOPOS) {
  const f = faltando();
  if (f.length) throw new Error("Faltam os segredos do Inter no GitHub: " + f.join(", "));
  const ag = agente();
  const id = process.env.INTER_CLIENT_ID.trim();
  const secret = process.env.INTER_CLIENT_SECRET.trim();
  const conta = String(process.env.INTER_CONTA_CORRENTE || "").trim();
  // diagnóstico sem expor segredo: a parte pública do certificado diz para quem ele foi feito e até quando vale
  try {
    const c = new crypto.X509Certificate(process.env.INTER_CERT.replace(/\\n/g, "\n"));
    console.log(`Certificado: ${c.subject.replace(/\n/g, " · ")} · válido até ${c.validTo}`);
  } catch (e) {
    console.log("Certificado: não consegui ler (confira se colou o .crt inteiro, com as linhas BEGIN e END)");
  }
  console.log(`Client-id: ${id.slice(0, 6)}… (${id.length} letras) · ambiente ${AMB}${conta ? ` · conta ${conta}` : ""}`);
  const t = await pedir(ag, "POST", "/oauth/v2/token", {
    form: { grant_type: "client_credentials", client_id: id, client_secret: secret, scope: escopos }
  });
  // cabeçalhos fixos de toda chamada autenticada (x-conta-corrente só quando a aplicação tem mais de uma conta)
  const auth = Object.assign({ Authorization: "Bearer " + t.access_token }, conta ? { "x-conta-corrente": conta } : {});
  const base = "/cobranca/v3/cobrancas";

  const detalhes = cod => pedir(ag, "GET", `${base}/${encodeURIComponent(cod)}`, { headers: auth });

  // a emissão é assíncrona: espera o boleto sair de EM_PROCESSAMENTO para já devolver com linha digitável e Pix
  async function esperarEmitido(cod, tentativas = 8) {
    for (let i = 0; i < tentativas; i++) {
      const d = await detalhes(cod);
      const s = (d.cobranca && d.cobranca.situacao) || d.situacao;
      if (s && s !== "EM_PROCESSAMENTO") return d;
      await dorme(1500);
    }
    return detalhes(cod);
  }

  return {
    // corpo: { seuNumero, valorNominal, dataVencimento, numDiasAgenda, pagador:{...}, multa, mora, formasRecebimento }
    emitir: corpo => pedir(ag, "POST", base, { corpo, headers: auth }),
    esperarEmitido,
    detalhes,
    // lista as cobranças (ex.: as RECEBIDAS nos últimos dias, filtrando pela data da situação), todas as páginas
    async listar({ dataInicial, dataFinal, situacao, filtrarDataPor = "SITUACAO" }) {
      const todas = [];
      for (let pg = 0; pg < 20; pg++) {
        const q = new URLSearchParams({ dataInicial, dataFinal, filtrarDataPor, itensPorPagina: "1000", paginaAtual: String(pg) });
        if (situacao) q.set("situacao", situacao);
        const r = await pedir(ag, "GET", `${base}?${q}`, { headers: auth });
        todas.push(...((r && r.cobrancas) || []));
        if (!r || !r.totalPaginas || pg + 1 >= r.totalPaginas) break;
      }
      return todas;
    },
    // (03/12/2026) Pix na hora (API Pix): as cobranças imediatas pagas (CONCLUIDA) entre inicio e fim (ISO)
    async listarPix({ inicio, fim }) {
      const todas = [];
      for (let pg = 0; pg < 20; pg++) {
        const q = new URLSearchParams({
          inicio,
          fim,
          status: "CONCLUIDA",
          "paginacao.paginaAtual": String(pg),
          "paginacao.itensPorPagina": "1000"
        });
        const r = await pedir(ag, "GET", `/pix/v2/cob?${q}`, { headers: auth });
        todas.push(...((r && r.cobs) || []));
        const tot = r && r.parametros && r.parametros.paginacao && r.parametros.paginacao.quantidadeDePaginas;
        if (!tot || pg + 1 >= tot) break;
      }
      return todas;
    },
    // (03/12/2026) tira do ar um Pix na hora que não vale mais (a parcela já foi paga de outro jeito)
    cancelarPix: txid =>
      pedir(ag, "PATCH", `/pix/v2/cob/${encodeURIComponent(txid)}`, {
        corpo: { status: "REMOVIDA_PELO_USUARIO_RECEBEDOR" },
        headers: auth
      }),
    // (22/12/2026) o endereço que o Inter chama quando uma cobrança é paga (caminho: o da Cobrança ou o do Pix)
    verAviso: caminho => pedir(ag, "GET", caminho, { headers: auth }),
    ligarAviso: (caminho, webhookUrl) => pedir(ag, "PUT", caminho, { corpo: { webhookUrl }, headers: auth }),
    pdf: cod => pedir(ag, "GET", `${base}/${encodeURIComponent(cod)}/pdf`, { headers: auth }),
    cancelar: (cod, motivo = "pedido cancelado pelo cliente") =>
      pedir(ag, "POST", `${base}/${encodeURIComponent(cod)}/cancelar`, { corpo: { motivoCancelamento: motivo }, headers: auth })
  };
}

// a mesma parcela sempre com o mesmo "seuNumero" (máx. 15 caracteres): se o robô cair no meio, o Inter trata
// seuNumero+valor+vencimento+cpfCnpj como chave por 30 min e não duplica. Guardar o codigoSolicitacao no
// Firestore é o que garante que não reemita depois desses 30 min.
export function seuNumero(texto) {
  const h = crypto
    .createHash("sha256")
    .update("z7-inter:" + texto)
    .digest("hex");
  return ("Z7" + h).slice(0, 15);
}
