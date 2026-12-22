// TEMPORÁRIO, só leitura: conta quem tem código (só números)
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { TIPOS_ENSAIO } from "../js/agenda-tempo.js";
import { tipoIdEnsaio } from "../js/ensaio-id.js";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const ler = async c => (await db.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() }));
const [ens, leads, rep, fa, fo, ids] = await Promise.all(["ensaios", "leads", "repasse", "formaturaAlunos", "formandos", "ids"].map(ler));
const cont = (l, f) => JSON.stringify(l.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {}));
const tipo = t => (TIPOS_ENSAIO.includes(t) ? t : t ? "outro texto" : "vazio");
console.log("CONTA ensaios", ens.length, cont(ens, x => [String(x.data || "").slice(0, 4), tipo(x.tipo), x.leadId ? "comLead" : "semLead", x.codigo ? "comCod" : "semCod", x.status || "-"].join("|")));
const L = Object.fromEntries(leads.map(l => [l.id, l]));
console.log("CONTA ensaio com lead", cont(ens.filter(x => x.leadId), x => { const l = L[x.leadId]; return l ? [l.etapa, tipoIdEnsaio(l.servico) || "semtipo", l.codigoEnsaio ? "leadCod" : "leadSem", x.codigo === (l.codigoEnsaio || "") ? "igual" : "dif"].join("|") : "lead sumiu"; }));
const f = leads.filter(l => l.etapa === "FECHADO");
console.log("CONTA fechados", f.length, "de", leads.length, cont(f, l => [String(l.fechadoEm || "").slice(0, 4), tipoIdEnsaio(l.servico) || "semtipo", l.codigoEnsaio ? "comCod" : "semCod", ens.some(e => e.leadId === l.id) ? "naAgenda" : "foraAgenda"].join("|")));
console.log("CONTA contadores", JSON.stringify(ids.filter(x => x.id.startsWith("ensaio_")).map(x => [x.id, x.ultimo])));
for (const [n, l] of [["repasse", rep], ["formaturaAlunos", fa], ["formandos", fo]]) console.log("CONTA", n, l.length, cont(l, x => (x.codigo ? "comCod" : "semCod") + "|" + (x.ano || "-")));
