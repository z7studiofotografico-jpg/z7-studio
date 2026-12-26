// 💬 Conversas do WhatsApp (28/11/2026). Roda no GitHub a cada 10 minutos: busca no site a fila do que a Meta
// mandou (wa-fila.php) e grava TODAS: no aluno certo (pelo telefone: PR, Paspatur e Formatura), senão no lead do
// funil, senão em conversasWhatsapp/{tel}. Guarda também o estado do WhatsApp de cada número em config/whatsapp
// (última mensagem enviada e se a conexão caiu), que o app usa para os avisos (10 dias sem mensagem · desconectado).
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import {
  lerAviso,
  textoDe,
  estadoDosNumeros,
  juntarConversa,
  tel11,
  leadDoWhatsApp,
  NUMERO_ESTUDIO,
  foneBonito,
  chaveNome
} from "../js/whatsapp-eventos.js";
import { contarLeituras, sair } from "./leituras.mjs";

const API = "https://z7studio.com.br/previas-api/wa-fila.php";
const COLECOES = ["repasse", "paspatur", "formaturaAlunos"];

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Falta o segredo FIREBASE_SERVICE_ACCOUNT no GitHub.");
  process.exit(1);
}
const credencial = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
initializeApp({ credential: credencial });
const db = getFirestore();
contarLeituras(db, "conversas-whatsapp");
const { access_token } = await credencial.getAccessToken();
const chamar = async (o = {}) => {
  const r = await fetch(
    API,
    Object.assign({}, o, { headers: Object.assign({ Authorization: "Bearer " + access_token }, o.headers || {}) })
  );
  if (!r.ok) throw new Error("fila do WhatsApp: " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
};

const { arquivos = {}, recusados = [] } = await chamar();
if (recusados.length) console.warn("Webhook recusou (últimas):", recusados.join(" | "));
const nomes = Object.keys(arquivos);
console.log(`${nomes.length} arquivo(s) na fila.`);
if (!nomes.length) await sair();

const msgs = [],
  contas = [],
  contatos = [],
  wabas = {};
let historico = 0,
  semHistorico = 0; // a pessoa não aceitou compartilhar o histórico
// (26/12/2026) o que a Meta mandou, por tipo, e as mensagens que não deu para ler (só contagem: o registro é público)
const tipos = {},
  perdidas = {};
const somar = (o, k) => (o[k] = (o[k] || 0) + 1);
for (const n of nomes)
  for (const l of arquivos[n]) {
    try {
      const aviso = JSON.parse(l);
      for (const c of (aviso.entry || []).flatMap(e => e.changes || [])) {
        const v = c.value || {};
        somar(tipos, c.field + (v.statuses ? " (entrega)" : ""));
        const eco = c.field === "smb_message_echoes";
        for (const m of (eco ? v.message_echoes : c.field === "messages" ? v.messages : null) || []) {
          if (!(eco ? m.to : m.from)) somar(perdidas, "sem telefone");
          else if (!textoDe(m)) somar(perdidas, "tipo " + (m.type || "?"));
        }
      }
      const r = lerAviso(aviso);
      const hist = (aviso.entry || []).flatMap(e => e.changes || []).filter(c => c.field === "history");
      if (hist.length) historico += r.msgs.length;
      if (hist.some(c => ((c.value || {}).history || []).some(h => h.errors))) semHistorico++;
      msgs.push(...r.msgs);
      contas.push(...r.contas);
      contatos.push(...r.contatos);
      Object.assign(wabas, r.wabas);
    } catch (e) {
      console.warn("aviso ilegível em", n);
    }
  }
console.log(
  `${msgs.length} mensagem(ns), ${contas.length} evento(s) da conta. Do histórico antigo: ${historico}${semHistorico ? " (não aceitou compartilhar)" : ""}.`
);

const contagem = o =>
  Object.entries(o)
    .map(([k, n]) => `${k}: ${n}`)
    .join(" · ") || "nada";
console.log(`Avisos da Meta por tipo: ${contagem(tipos)}. Mensagens que não deu para ler: ${contagem(perdidas)}.`);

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
// 📇 contatos da agenda do celular do estúdio → contatosWhatsapp/{tel} (só o admin) e o nome dos leads automáticos
const nomesAgenda = new Map();
for (const c of contatos) {
  if (c.numero !== NUMERO_ESTUDIO) continue;
  const ref = db.doc("contatosWhatsapp/" + c.tel);
  if (c.apagado) {
    await ref.delete().catch(() => {});
    continue;
  }
  if (!c.nome) continue;
  nomesAgenda.set(c.tel, c.nome);
  await ref.set({ tel: c.tel, nome: c.nome, numero: c.numero, em: new Date().toISOString() }, { merge: true });
  const auto = await db.collection("leads").where("automatico", "==", "whatsapp").where("telefone", "==", foneBonito(c.tel)).get();
  for (const d of auto.docs)
    if (d.get("nome") !== c.nome)
      await d.ref.update({ nome: c.nome, nomeBusca: chaveNome(c.nome), atualizadoEm: new Date().toISOString() });
}
if (contatos.length) console.log(`${contatos.length} contato(s) da agenda do celular.`);
async function nomeDaAgenda(tel) {
  if (nomesAgenda.has(tel)) return nomesAgenda.get(tel);
  return ((await db.doc("contatosWhatsapp/" + tel).get()).data() || {}).nome || "";
}

const porTel = new Map();
msgs.forEach(m => {
  if (!porTel.has(m.tel)) porTel.set(m.tel, []);
  porTel.get(m.tel).push(m);
});
// leads do funil pelo telefone (28/11/2026: o número do estúdio também grava; o funil guarda o telefone como texto)
let leadsPorTel = null;
async function leadsDoTel(tel) {
  if (!leadsPorTel) {
    leadsPorTel = new Map();
    (await db.collection("leads").select("telefone").get()).forEach(d => {
      const t = tel11(d.get("telefone"));
      if (t.length >= 10) leadsPorTel.set(t, [...(leadsPorTel.get(t) || []), d.ref]);
    });
  }
  return leadsPorTel.get(tel) || [];
}
async function gravar(ref, lista, extra = {}) {
  let ok = false;
  await db.runTransaction(async tx => {
    const d = await tx.get(ref);
    const nova = juntarConversa((d.data() || {}).conversa || [], lista);
    if (!nova) return;
    const dados = Object.assign({ conversa: nova, conversaWaEm: new Date().toISOString() }, extra);
    if (d.exists) tx.update(ref, dados);
    else tx.set(ref, dados);
    ok = true;
  });
  return ok;
}
// grava TODAS (pedido do Adriano): aluno → conversa do aluno; lead do funil → conversa do lead; o resto fica em
// conversasWhatsapp/{tel} (só o admin, pelas regras: nenhuma regra libera essa coleção para a equipe)
let nosAlunos = 0,
  nosLeads = 0,
  leadsNovos = 0,
  semCadastro = 0;
for (const [tel, lista] of porTel) {
  const alunos = await alunosDoTel(tel);
  const leads = alunos.length ? [] : await leadsDoTel(tel);
  for (const ref of alunos) if (await gravar(ref, lista)) nosAlunos += lista.length;
  for (const ref of leads) if (await gravar(ref, lista)) nosLeads += lista.length;
  // número do estúdio: quem chamou e não tem cadastro vira lead novo no funil (origem Meta Ads ou WhatsApp)
  // (a palavra de ensaio pode ter vindo antes: olha também o que já estava guardado "sem cadastro")
  const antes = !alunos.length && !leads.length ? ((await db.doc("conversasWhatsapp/" + tel).get()).data() || {}).conversa || [] : [];
  const novo = !alunos.length && !leads.length ? leadDoWhatsApp(tel, antes.concat(lista), null, await nomeDaAgenda(tel)) : null;
  if (novo) {
    const ref = db.collection("leads").doc();
    // o que já estava guardado "sem cadastro" desse telefone vai junto para o lead
    await ref.set(Object.assign(novo, antes.length ? { conversa: antes } : {}));
    leadsPorTel.set(tel, [ref]);
    if (await gravar(ref, lista)) nosLeads += lista.length;
    leadsNovos++;
    continue;
  }
  if (!alunos.length && !leads.length) {
    const numeros = [...new Set(lista.map(m => m.numero).filter(Boolean))];
    const extra = { tel, numeros: FieldValue.arrayUnion(...(numeros.length ? numeros : ["?"])) };
    if (await gravar(db.doc("conversasWhatsapp/" + tel), lista, extra)) semCadastro += lista.length;
  }
}
console.log(
  `Gravadas: ${nosAlunos} nos alunos, ${nosLeads} nos leads do funil (${leadsNovos} lead(s) novo(s)), ${semCadastro} sem cadastro (conversasWhatsapp).`
);

// estado de cada número da equipe: a última mensagem que ela mandou e se a conexão caiu/voltou
for (const c of contas)
  for (const [t, p] of Object.entries(c.pedidos || {}))
    console.log(
      `Pedido à Meta (${t === "history" ? "histórico" : "contatos"}): ${p.ok ? "aceito" : "RECUSADO, erro " + (p.erro || p.http)} em ${p.vezes} tentativa(s).`
    );
if (contas.length) console.log("Avisos da conta: " + contas.map(c => c.evento + " " + c.em).join(" | "));
if (msgs.length || contas.length || Object.keys(wabas).length) {
  const ref = db.doc("config/whatsapp");
  const atual = ((await ref.get()).data() || {}).numeros || {};
  const numeros = estadoDosNumeros(atual, { msgs, contas, wabas });
  // o número do estúdio (Cloud API, sem dono na equipe) aparece com nome nos avisos do admin
  if (numeros[NUMERO_ESTUDIO] && !numeros[NUMERO_ESTUDIO].nome) numeros[NUMERO_ESTUDIO].nome = "Estúdio";
  await ref.set({ numeros, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
  // (22/12/2026) o registro do GitHub é público: só o final do número, sem nome nem e-mail
  for (const [n, e] of Object.entries(numeros))
    console.log(
      `Estado do WhatsApp: final ${n.slice(-4)} · ${e.conectado === false ? "desconectado" : "ligado"} · última enviada ${e.ultimaEnviada || "-"}`
    );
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
