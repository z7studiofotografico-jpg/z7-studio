// Só leitura (ramo temporário): mostra o motivo dos erros ao liberar o WhatsApp hoje, sem e-mail, nome nem número.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const s = await getFirestore().collection("erros").where("em", ">=", "2026-12-22T03:00").get();
const limpo = t =>
  String(t || "")
    .replace(/\S+@\S+/g, "[e-mail]")
    .replace(/\d{5,}/g, "[numero]")
    .replace(/[A-Za-z0-9_-]{30,}/g, "[codigo]")
    .slice(0, 300);
console.log("ERROS hoje:", s.size);
s.docs
  .map(d => d.data())
  .filter(x => /whatsapp/i.test(x.onde || ""))
  .forEach(x => console.log("ERRO", x.em, "|", x.onde, "|", limpo(x.msg), "|", /Mobile|Android/.test(x.app || "") ? "celular" : "computador"));
