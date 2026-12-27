// Atualiza os dados antigos para o formato atual do app. Roda no GitHub (Actions → "Atualizar dados" → Run),
// não no celular de ninguém. Pode rodar quantas vezes quiser: só mexe no que ainda está no formato antigo.
// SIMULAR=true mostra quantos registros mudariam, sem gravar nada. O que muda está em js/migracao.js.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { planejar, criarEmailDe, relatorioResponsaveis, VERSAO_DADOS } from "../js/migracao.js";
import { CFG } from "./config.mjs";
import { contarLeituras, podeLerMuito } from "./leituras.mjs";

const SIMULAR = String(process.env.SIMULAR || "") === "true";
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Falta o segredo FIREBASE_SERVICE_ACCOUNT no GitHub.");
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
contarLeituras(db, "migrar");
await podeLerMuito();
const ler = async nome => (await db.collection(nome).get()).docs.map(d => ({ id: d.id, ...d.data() }));

const nomes = ["instituicoes", "formandos", "repasse", "agenda", "ensaios", "leads", "fones", "config", "ids"];
const cols = Object.fromEntries(await Promise.all(nomes.map(async n => [n, await ler(n)])));
// responsável antigo (nome) → e-mail de quem está cadastrado na Equipe (ou dono no config.js)
const { emailDe, comoAchou } = criarEmailDe(await ler("usuarios"), CFG.donos);
const { ops, conta } = planejar(cols, emailDe);
const resp = relatorioResponsaveis(cols, emailDe, comoAchou);

console.log(SIMULAR ? "SIMULAÇÃO (nada gravado):" : "Atualizando:", JSON.stringify(conta), "·", ops.length, "gravações");
// aparece como aviso no resumo da execução no GitHub
console.log(`::notice title=Atualizar dados::${SIMULAR ? "Simulação" : "Gravado"}: ${JSON.stringify(conta)} · ${ops.length} gravações`);
// Responsáveis antigos: quem foi ligado a quem e quem não achou ninguém. O registro do GitHub é público, então aqui
// sai só a quantidade; os nomes ficam no banco, em privado/responsaveisAntigos (só o admin lê).
const semDono = resp.filter(r => !r.email);
console.log(`Responsáveis antigos: ${resp.length - semDono.length} ligados a alguém da Equipe · ${semDono.length} sem cadastro`);
await db
  .collection("privado")
  .doc("responsaveisAntigos")
  .set({
    em: new Date().toISOString(),
    simulado: SIMULAR,
    lista: resp.map(r => ({ nome: r.nome, email: r.email || "", como: r.como || "", registros: r.registros, onde: r.onde }))
  });
if (semDono.length)
  console.log(
    `::warning title=Responsáveis sem cadastro::${semDono.length} nome(s) não bate(m) com ninguém da Equipe. A lista está no banco, em privado/responsaveisAntigos.`
  );
if (!SIMULAR) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = db.batch();
    ops.slice(i, i + 400).forEach(o => {
      const r = db.collection(o.col).doc(o.id);
      const dados = Object.assign({}, o.dados);
      (o.apagar || []).forEach(c => (dados[c] = FieldValue.delete()));
      if (o.tipo === "s") b.set(r, dados);
      else b.update(r, dados);
    });
    await b.commit();
  }
  await db.collection("config").doc("app").set({ versaoDados: VERSAO_DADOS }, { merge: true });
  console.log("Pronto. Versão dos dados:", VERSAO_DADOS);
}
