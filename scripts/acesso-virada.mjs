// Virada do ano (22/12/2026): quem trabalha a Linha de Frente do PR e não tem o módulo "PR · Repasse" deixa de ver,
// em 1º de janeiro, os alunos do ano que acabou. Marca o Repasse para UMA pessoa da equipe, achada pelo final do
// WhatsApp de trabalho. Roda no GitHub (Actions → "Acesso na virada do ano" → Run). SIMULAR=true só mostra.
// O registro do GitHub é público: aqui não sai nome, e-mail nem telefone.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { contarLeituras } from "./leituras.mjs";

const SIMULAR = String(process.env.SIMULAR || "") !== "false";
const FINAL = String(process.env.FINAL || "").replace(/\D/g, "");
if (FINAL.length !== 4) throw new Error("Informe os 4 últimos números do WhatsApp da pessoa.");
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
contarLeituras(db, "acesso-virada");
const equipe = (await db.collection("usuarios").get()).docs.filter(d => d.get("ativo") !== false && d.get("papel") !== "admin");
const tem = (d, m) => (d.get("modulos") || []).includes(m);
const sn = v => (v ? "sim" : "não");
const faltam = equipe.filter(d => tem(d, "lf") && !tem(d, "rep"));
console.log(`Equipe ativa: ${equipe.length} · com Linha de Frente e sem Repasse: ${faltam.length}`);
const achados = equipe.filter(d => (d.get("numeros") || []).some(n => String(n).replace(/\D/g, "").endsWith(FINAL)));
if (achados.length !== 1) throw new Error(`Esperava 1 pessoa com esse final e achei ${achados.length}. Nada foi gravado.`);
const [pessoa] = achados;
console.log(`Pessoa do final ${FINAL}: Linha de Frente ${sn(tem(pessoa, "lf"))} · Repasse ${sn(tem(pessoa, "rep"))}`);
if (tem(pessoa, "rep")) console.log("Já está marcado: nada a fazer.");
else if (SIMULAR) console.log("Simulação: marcaria o Repasse.");
else {
  await pessoa.ref.update({ modulos: FieldValue.arrayUnion("rep") });
  console.log(`Gravado. Repasse agora: ${sn(tem(await pessoa.ref.get(), "rep"))}`);
}
