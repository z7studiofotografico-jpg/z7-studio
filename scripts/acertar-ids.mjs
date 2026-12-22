// TEMPORÁRIO, só leitura: quem está sem código (só números)
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const ler = async c => (await db.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() }));
const [ens, fa, inst] = await Promise.all(["ensaios", "formaturaAlunos", "instituicoes"].map(ler));
const cont = (l, f) => JSON.stringify(l.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {}));
console.log("CONTA kind", cont(ens, x => (x.kind || "ensaio") + "|" + (x.tipo ? "t" : "-")));
const s = fa.filter(x => !x.codigo);
console.log("CONTA campos", cont(s.flatMap(x => Object.keys(x).filter(k => x[k] !== "" && x[k] != null)), k => k));
const nomes = new Set(inst.map(i => i.nome));
console.log("CONTA sem", s.length, cont(s, x => [x.ano, x.escola ? "comEscola" : "semEscola", nomes.has(x.escola) ? "cadastrada" : "naoCad", x.instId ? "inst" : "-", x.etapa || "-", x.kit || "-"].join("|")));
console.log("CONTA escolas distintas", new Set(s.map(x => x.escola + x.ano)).size);
const comEsc = fa.filter(x => x.codigo);
console.log("CONTA mesmas escolas com cod", s.filter(x => comEsc.some(y => y.escola === x.escola && y.ano === x.ano)).length, "formato", cont(comEsc, x => String(x.codigo).replace(/[A-Z]+/g, "A").replace(/\d+/g, "9")));
