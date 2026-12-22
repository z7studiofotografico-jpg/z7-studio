// só leitura: quais avisos (webhooks) o app da Meta recebe e o estado do WhatsApp; nada de número, nome ou senha
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const app = ((await db.doc("config/app").get()).data() || {}).waAppId;
const G = "https://graph.facebook.com/v25.0/";
const r = await fetch(`${G}${app}/subscriptions`, { headers: { Authorization: `Bearer ${app}|${process.env.WA_APP_SECRET}` } });
const j = await r.json();
if (!r.ok) console.log("META erro", r.status, j.error && j.error.code, j.error && j.error.type);
for (const s of j.data || []) console.log("META", s.object, s.active ? "ativo" : "inativo", (s.fields || []).map(f => f.name + " " + f.version).join(", "));
const w = ((await db.doc("config/whatsapp").get()).data() || {}).numeros || {};
for (const [n, e] of Object.entries(w)) console.log("NUMERO final", n.slice(-4), e.evento || "-", e.eventoEm || "-", "dono:", e.email ? "sim" : "não");
