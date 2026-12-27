// 💳 Pagamentos do kit pelo site, sem depender do app aberto (25/11/2026).
// Antes, o aluno só virava Pago quando o Adriano estava com o app aberto (o app busca a cada 2 minutos). Este robô
// roda no GitHub a cada 10 minutos: busca os pagamentos que a InfinitePay confirmou no site, marca o aluno do link
// como Pago (o mesmo que o app faz; o sinal do ensaio fecha o lead do Funil) e avisa no celular do Adriano, da Luciana e de quem atende o aluno.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { DONOS } from "./config.mjs";
import {
  patchPago,
  patchSinal,
  patchParcela,
  parcelasPagas,
  patchBecasSite,
  ONDE,
  atividadeDoPagamento,
  motivoConferir
} from "../js/pagamentos-site.js";
import { pagoDeNovo } from "../js/inter-regras.js";
import { contarLeituras } from "./leituras.mjs";

const API = "https://z7studio.com.br/previas-api/pagamentos.php";
const COMPROU = ["PAGO", "ENTREGUE"];
const APP_URL = (process.env.APP_URL || "").replace(/\/?$/, "/");
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const brl = v => "R$ " + Number(v).toFixed(2).replace(".", ",");
const primeiro = s =>
  String(s || "")
    .trim()
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/^./, c => c.toUpperCase());

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Falta o segredo FIREBASE_SERVICE_ACCOUNT no GitHub.");
  process.exit(1);
}
const credencial = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
initializeApp({ credential: credencial });
const db = getFirestore();
contarLeituras(db, "pagamentos-site");
// o site aceita quem consegue ler a área do administrador no banco: a conta de serviço consegue
const { access_token } = await credencial.getAccessToken();
const chamar = async (o = {}) => {
  const r = await fetch(API, Object.assign({}, o, { headers: { Authorization: "Bearer " + access_token } }));
  if (!r.ok) throw new Error("pagamentos do site: " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
};

const { pagamentos = [] } = await chamar();
console.log(`${pagamentos.length} pagamento(s) do site para registrar.`);
const avisos = [];
const feito = p => {
  const f = new FormData();
  f.append("feito", p.transaction_nsu);
  return chamar({ method: "POST", body: f });
};
// (27/12/2026) não dá baixa sozinho: os donos conferem na InfinitePay e registram à mão
const paraConferir = (p, quem, motivo) =>
  avisos.push({
    para: DONOS,
    title: `⚠️ Pagamento para conferir: ${primeiro(quem) || "sem nome"} (${p.forma === "pix" ? "Pix" : "cartão"} ${brl(Number(p.valor) / 100)})`,
    body: `${motivo} Não dei baixa. Confira na InfinitePay e registre no app.`
  });
for (const p of pagamentos) {
  try {
    if (p.tipo === "fotos") {
      paraConferir(p, p.quem, "Foto a mais ou impressa: o pagamento não bate com o pedido.");
      await feito(p);
      continue;
    }
    let achou = null;
    for (const [col, campo] of ONDE) {
      const s = await db.collection(col).where(campo, "==", p.codigo).limit(1).get();
      if (!s.empty) {
        achou = { col, ref: s.docs[0].ref, it: s.docs[0].data() };
        break;
      }
    }
    if (!achou) {
      console.warn("Pagamento sem aluno com o link (fica na lista do site).");
      continue;
    }
    const conferir = motivoConferir(achou.col, achou.it, p);
    if (conferir) {
      paraConferir(p, achou.it.nome || achou.it.cliente, conferir);
      console.log("Para conferir:", achou.col);
    } else if (pagoDeNovo(achou.col, achou.it, p.transaction_nsu)) {
      avisos.push({
        para: DONOS,
        title: `⚠️ ${primeiro(achou.it.nome || achou.it.cliente)}: chegou outro pagamento (${p.forma === "pix" ? "Pix" : "cartão"} ${brl(Number(p.valor) / 100)})`,
        body: "Já estava como pago no app. Pode ter pago duas vezes: confira na InfinitePay."
      });
      console.log("Pago de novo:", achou.col);
    } else if (achou.col === "becas") {
      const r = await db.runTransaction(async tx => {
        const s = await tx.get(achou.ref);
        const patch = patchBecasSite(s.data() || {}, p, hoje);
        if (patch) tx.update(achou.ref, Object.assign(patch, { atualizadoEm: new Date().toISOString() }));
        return patch;
      });
      if (r)
        avisos.push({
          para: DONOS,
          title: `💳 ${primeiro(achou.it.cliente)} pagou o aluguel das becas (${p.forma === "pix" ? "Pix" : "cartão"} ${brl(Number(p.valor) / 100)})`,
          body: "Já está como pago no app."
        });
    } else if (achou.col === "formandos") {
      // parcela da formatura no cartão (💳 Cartão): numa transação, para não registrar duas vezes
      const r = await db.runTransaction(async tx => {
        const s = await tx.get(achou.ref);
        const patch = patchParcela(Object.assign({ id: s.id }, s.data()), p, hoje);
        if (patch) tx.update(achou.ref, Object.assign(patch, { atualizadoEm: new Date().toISOString() }));
        return patch;
      });
      if (r)
        avisos.push({
          para: [...DONOS, String(achou.it.respEmail || "").toLowerCase()].filter(Boolean),
          title: `💳 ${primeiro(achou.it.nome)} pagou ${parcelasPagas(achou.it, r)} da formatura (${p.forma === "pix" ? "Pix" : "cartão"} ${brl(Number(p.valor) / 100)})`,
          body: `${achou.it.instNome || ""}. Já está registrada no app.`
        });
      console.log("Parcela paga:", r ? "registrada" : "já estava");
    } else if (achou.col === "leads") {
      if (!achou.it.sinalPago) {
        const patch = Object.assign(patchSinal(p, hoje, achou.it), { atualizadoEm: new Date().toISOString() });
        await achou.ref.update(patch);
        avisos.push({
          para: [...DONOS, String(achou.it.respEmail || "").toLowerCase()].filter(Boolean),
          title: `💳 ${primeiro(achou.it.nome)} pagou o sinal do ensaio (${p.forma === "pix" ? "Pix" : "cartão"} ${brl(patch.sinalPago.valor)})`,
          body: "A venda já está como Fechado no Funil. Falta marcar a data do ensaio."
        });
        console.log("Sinal pago.");
      }
    } else if (!COMPROU.includes(achou.it.etapa)) {
      const patch = Object.assign(patchPago(p, hoje), { atualizadoEm: new Date().toISOString() });
      await achou.ref.update(patch);
      await db.collection("atividades").add(atividadeDoPagamento(achou.it, achou.col, p, hoje));
      avisos.push({
        para: [...DONOS, String(achou.it.respEmail || "").toLowerCase()].filter(Boolean),
        title: `💳 ${primeiro(achou.it.nome)} pagou o kit (${p.forma === "pix" ? "Pix" : "cartão"} ${brl(patch.valor)})`,
        body: `${achou.it.codigo ? achou.it.codigo + " · " : ""}${achou.it.escola || ""}. Já está como Vendido no app.`
      });
      console.log("Pago:", achou.col);
    }
    await feito(p);
  } catch (e) {
    console.error("Pagamento não registrado:", e.message);
    process.exitCode = 1;
  }
}

if (avisos.length) {
  const messaging = getMessaging();
  const tokens = (await db.collection("tokens").get()).docs;
  for (const a of avisos)
    for (const t of tokens.filter(t => a.para.includes(String(t.get("email") || "").toLowerCase()))) {
      await messaging
        .send({
          token: t.id,
          webpush: {
            headers: { Urgency: "high", TTL: "86400" },
            notification: { title: a.title, body: a.body, icon: APP_URL + "icons/icon-192.png", tag: "pago-" + a.title },
            fcmOptions: APP_URL ? { link: APP_URL } : undefined
          }
        })
        .catch(e => console.warn("Aviso não foi:", e.code || e.message));
    }
}
