// 💬 Conversas do WhatsApp nos alunos (28/11/2026). Roda no GitHub a cada 10 minutos: busca no site a fila do que a
// Meta mandou (wa-fila.php), coloca cada mensagem na conversa do aluno certo (pelo telefone: PR, Paspatur e
// Formatura) e guarda o estado do WhatsApp de cada pessoa da equipe em config/whatsapp (última mensagem enviada e se
// a conexão caiu), que o app usa para os avisos (10 dias sem mensagem · desconectado).
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { lerAviso, juntarConversa } from "../js/whatsapp-eventos.js";

const API = "https://z7studio.com.br/previas-api/wa-fila.php";
const COLECOES = ["repasse", "paspatur", "formaturaAlunos"];

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Falta o segredo FIREBASE_SERVICE_ACCOUNT no GitHub.");
  process.exit(1);
}
const credencial = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
initializeApp({ credential: credencial });
const db = getFirestore();
const { access_token } = await credencial.getAccessToken();
const chamar = async (o = {}) => {
  const r = await fetch(
    API,
    Object.assign({}, o, { headers: Object.assign({ Authorization: "Bearer " + access_token }, o.headers || {}) })
  );
  if (!r.ok) throw new Error("fila do WhatsApp: " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
};

const { arquivos = {} } = await chamar();
const nomes = Object.keys(arquivos);
console.log(`${nomes.length} arquivo(s) na fila.`);
if (!nomes.length) process.exit(0);

const msgs = [],
  contas = [];
for (const n of nomes)
  for (const l of arquivos[n]) {
    try {
      const r = lerAviso(JSON.parse(l));
      msgs.push(...r.msgs);
      contas.push(...r.contas);
    } catch (e) {
      console.warn("aviso ilegível em", n);
    }
  }
console.log(`${msgs.length} mensagem(ns), ${contas.length} evento(s) da conta.`);

// aluno pelo telefone (11 dígitos, como o app guarda em "telefones")
const cacheAluno = new Map();
async function alunosDoTel(tel) {
  if (cacheAluno.has(tel)) return cacheAluno.get(tel);
  const achados = [];
  for (const c of COLECOES) {
    const s = await db.collection(c).where("telefones", "array-contains", tel).limit(5).get();
    s.forEach(d => achados.push(d.ref));
  }
  cacheAluno.set(tel, achados);
  return achados;
}
const porTel = new Map();
msgs.forEach(m => {
  if (!porTel.has(m.tel)) porTel.set(m.tel, []);
  porTel.get(m.tel).push(m);
});
let colocadas = 0,
  semAluno = 0;
for (const [tel, lista] of porTel) {
  const refs = await alunosDoTel(tel);
  if (!refs.length) {
    semAluno += lista.length;
    continue;
  }
  for (const ref of refs)
    await db.runTransaction(async tx => {
      const d = await tx.get(ref);
      const nova = juntarConversa((d.data() || {}).conversa || [], lista);
      if (nova) {
        tx.update(ref, { conversa: nova, conversaWaEm: new Date().toISOString() });
        colocadas += lista.length;
      }
    });
}
console.log(`Colocadas nos alunos: ${colocadas}. Sem aluno no app (não guardadas): ${semAluno}.`);

// estado de cada número da equipe: a última mensagem que ela mandou e se a conexão caiu/voltou
const estado = {};
msgs
  .filter(m => m.de === "estudio" && m.numero)
  .forEach(m => {
    const e = (estado[m.numero] = estado[m.numero] || {});
    if (!e.ultimaEnviada || m.em > e.ultimaEnviada) e.ultimaEnviada = m.em;
  });
contas.forEach(c => {
  const e = (estado[c.numero || "?"] = estado[c.numero || "?"] || {});
  e.evento = c.evento;
  e.eventoEm = c.em;
  if (c.email) Object.assign(e, { email: c.email, nome: c.nome || "" });
  e.conectado = !["ACCOUNT_OFFBOARDED", "PARTNER_REMOVED", "ACCOUNT_DELETED"].includes(c.evento);
});
if (Object.keys(estado).length) {
  const ref = db.doc("config/whatsapp");
  const atual = ((await ref.get()).data() || {}).numeros || {};
  const numeros = {};
  for (const [n, e] of Object.entries(estado)) {
    const a = atual[n] || {};
    numeros[n] = Object.assign({}, a, e, {
      ultimaEnviada: [a.ultimaEnviada, e.ultimaEnviada].filter(Boolean).sort().pop() || null
    });
  }
  await ref.set({ numeros, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
  console.log("Estado do WhatsApp:", JSON.stringify(numeros));
}

// apaga só as horas que já fecharam (a hora atual ainda pode receber mensagens; as repetidas não entram de novo)
const horaAgora = new Date()
  .toISOString()
  .slice(0, 13)
  .replace(/[-T]/g, "")
  .replace(/^(\d{8})(\d{2})$/, "$1-$2");
for (const n of nomes) {
  if (n.startsWith(horaAgora)) continue;
  await chamar({
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "apagar=" + encodeURIComponent(n)
  });
}
console.log("Pronto.");
