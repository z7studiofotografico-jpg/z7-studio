// só leitura: quantos alunos do PR em cada etapa, por ano (nenhum nome, telefone ou valor)
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const n = async q => (await q.count().get()).data().count;
const Y = 2026;
for (const c of ["repasse", "formaturas_pr"]) for (const [t, op, a] of [["ano que vem", "==", Y + 1], ["este ano", "==", Y], ["anteriores", "<", Y]]) {
  const o = {};
  for (const e of ["NA FILA", "SEPARADO", "INCOMPLETO"]) try { o[e] = await n(db.collection(c).where("etapa", "==", e).where("ano", op, a)); } catch (x) { o[e] = "erro " + x.code; }
  console.log("CONTA", c, t, JSON.stringify(o));
}
