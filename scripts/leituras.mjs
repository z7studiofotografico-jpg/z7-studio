// Leituras do banco feitas pelos robôs e tarefas do GitHub (22/12/2026): somam junto com as do app em ⚙️ Ajustes →
// 📊 Leituras de hoje. O banco grátis aguenta 50 mil por dia e os robôs não apareciam na conta.
// Uso: contarLeituras(db, "retornos") logo depois do getFirestore(); para sair antes do fim, "await sair()".
import { FieldValue, Query, DocumentReference, Transaction } from "firebase-admin/firestore";
import "./registro.mjs"; // o que sai no registro público passa por aqui
import { diaDoLimite, LIMITE_AVISO } from "../js/leituras-dia.js";

let db = null,
  nome = "",
  total = 0,
  gravado = false;
// quanto custou uma resposta: cada documento; consulta vazia ou documento só = 1; contagem = 1 a cada mil
export function custoDoRobo(r) {
  if (r && typeof r.size === "number") return Math.max(1, r.size);
  const c = r && typeof r.data === "function" && !("exists" in r) ? (r.data() || {}).count : null;
  return typeof c === "number" ? Math.max(1, Math.ceil(c / 1000)) : 1;
}
function somarEm(classe) {
  const original = classe.prototype.get;
  classe.prototype.get = async function (...a) {
    const r = await original.apply(this, a);
    total += custoDoRobo(r);
    return r;
  };
}
export function contarLeituras(banco, robo) {
  db = banco;
  nome = robo;
  [Query, DocumentReference, Transaction, db.collection("x").count().constructor].forEach(somarEm);
  process.on("beforeExit", gravar);
}
async function gravar() {
  if (gravado || !db || !total) return;
  gravado = true;
  const dia = diaDoLimite();
  try {
    await db
      .collection("leituras")
      .doc(dia + "_robos")
      .set(
        {
          dia,
          email: "robôs do GitHub",
          aparelho: "robos",
          total: FieldValue.increment(total),
          por: { ["robô " + nome]: FieldValue.increment(total) },
          em: new Date().toISOString()
        },
        { merge: true }
      );
    console.log(`Leituras do banco nesta rodada: ${total}.`);
  } catch (e) {
    console.warn("Não gravou as leituras:", e.code || e.message);
  }
}
export async function sair(codigo = 0) {
  await gravar();
  process.exit(codigo);
}
// tarefas de manutenção que leem listas inteiras: não rodam se o dia já passou do aviso (o app pararia para todos)
export async function podeLerMuito() {
  const s = await db.collection("leituras").where("dia", "==", diaDoLimite()).get();
  const hoje = s.docs.reduce((t, d) => t + (Number(d.get("total")) || 0), 0);
  console.log(`Leituras de hoje até agora: ${hoje}.`);
  if (hoje < LIMITE_AVISO) return;
  console.error("O banco já leu muito hoje. Rode de novo amanhã, depois das 5h.");
  await sair(1);
}
