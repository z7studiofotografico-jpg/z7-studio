// Dá o ID a quem é fotografado e ainda não tem (ver dar-codigos-plano.mjs). Roda no GitHub
// (Actions → "Dar código a quem falta" → Run). SIMULAR=true só mostra o que mudaria.
// O projeto no GitHub é público: o resumo mostra só colégios e quantidades, nunca nome de pessoa.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { planejarCodigos } from "./dar-codigos-plano.mjs";
import { contarLeituras, podeLerMuito } from "./leituras.mjs";

const SIMULAR = process.env.SIMULAR !== "false";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
contarLeituras(db, "dar-codigos");
await podeLerMuito();
const ler = async q => (await q.get()).docs.map(d => ({ id: d.id, ...d.data() }));
const campos = ["nome", "escola", "ano", "codigo", "excluido"];
// o plano gratuito do banco tem limite de leituras por dia: o PR só é lido nos colégios de quem está sem ID
const [ensaios, leads, alunos, instituicoes, ids] = await Promise.all([
  ler(db.collection("ensaios")),
  ler(db.collection("leads").select("codigoEnsaio")),
  ler(db.collection("formaturaAlunos").select(...campos)),
  ler(db.collection("instituicoes").select("nome", "sigla")),
  ler(db.collection("ids"))
]);
const escolas = [...new Set(alunos.filter(a => !a.codigo && a.escola).map(a => a.escola))];
const repasse = [];
for (let i = 0; i < escolas.length; i += 30)
  repasse.push(
    ...(await ler(
      db
        .collection("repasse")
        .where("escola", "in", escolas.slice(i, i + 30))
        .select(...campos)
    ))
  );
const { ops, conta, grupos } = planejarCodigos({ ensaios, leads, alunos, repasse, instituicoes, ids });
const novos = ops.filter(o => o.col === "formaturaAlunos").map(o => o.dados.codigo);
const usados = new Set(alunos.map(a => a.codigo).filter(Boolean));
console.log(SIMULAR ? "SIMULAÇÃO (nada gravado)" : "Gravando");
console.log(
  `Ensaios com ID novo: ${conta.ensaios} (${ops
    .filter(o => o.col === "ensaios")
    .map(o => o.dados.codigo)
    .join(", ")})`
);
console.log(`Alunos com ID novo: ${conta.alunos} (${conta.doPR} com o mesmo ID do PR) · sem colégio ou ano: ${conta.semColegio}`);
console.log(
  `Repetidos: ${novos.length - new Set(novos).size} entre os novos · ${novos.filter(c => usados.has(c)).length} com quem já tinha`
);
Object.entries(grupos).forEach(([g, n]) => console.log(`- ${g}: ${n}`));
if (!SIMULAR) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = db.batch();
    ops.slice(i, i + 400).forEach(o => b.set(db.collection(o.col).doc(o.id), o.dados, { merge: true }));
    await b.commit();
  }
  console.log(`Gravado: ${ops.length}.`);
}
