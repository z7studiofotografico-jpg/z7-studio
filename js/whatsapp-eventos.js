// Conversas do WhatsApp que chegam da Meta (28/11/2026, Coexistência): transforma cada aviso (webhook) em mensagens
// simples { tel, de, txt, em, id, numero } e em eventos da conta { evento, numero, em }. Sem tela e sem banco: usado
// pelo robô do GitHub (scripts/conversas-whatsapp.mjs) e pelos testes.
// tel = o telefone do cliente (11 dígitos, sem o 55); de = "cliente" (o cliente mandou) ou "estudio" (a equipe mandou
// pelo WhatsApp Business do celular); numero = o número da equipe que conversou (o do Roberto, por exemplo).
const so = v => String(v || "").replace(/\D/g, "");
export const tel11 = v => {
  const d = so(v);
  return d.length >= 12 && d.startsWith("55") ? d.slice(2) : d.slice(-11);
};
const quando = ts => {
  const n = Number(ts);
  return n ? new Date(n * 1000).toISOString() : new Date().toISOString();
};
// o texto de qualquer tipo de mensagem (áudio, foto… viram uma etiqueta)
export function textoDe(m) {
  if (!m) return "";
  const t = m.type;
  if (t === "text" || (m.text && m.text.body)) return String((m.text && m.text.body) || "");
  const rot = { audio: "🎤 Áudio", voice: "🎤 Áudio", image: "📷 Foto", video: "🎬 Vídeo", document: "📄 Documento", sticker: "Figurinha" };
  const leg = (m[t] && m[t].caption) || "";
  if (rot[t]) return rot[t] + (leg ? ": " + leg : "");
  if (t === "reaction") return "Reagiu: " + ((m.reaction && m.reaction.emoji) || "");
  if (t === "button") return String((m.button && m.button.text) || "");
  if (t === "interactive") {
    const i = m.interactive || {};
    return String((i.button_reply && i.button_reply.title) || (i.list_reply && i.list_reply.title) || "Resposta");
  }
  return t ? "[" + t + "]" : "";
}
function mensagem(m, numero, deEstudio) {
  const cli = deEstudio ? m.to : m.from;
  const txt = textoDe(m);
  if (!cli || !txt) return null;
  return {
    tel: tel11(cli),
    de: deEstudio ? "estudio" : "cliente",
    txt: txt.slice(0, 2000),
    em: quando(m.timestamp),
    id: String(m.id || ""),
    numero
  };
}
// corpo = o JSON que a Meta mandou. Devolve { msgs: [...], contas: [...] }
export function lerAviso(corpo) {
  const msgs = [],
    contas = [];
  // o próprio site avisa quem ligou o número (wa-conectar.php): o dono do número no app
  if (corpo && corpo.z7_conectado) {
    const z = corpo.z7_conectado;
    contas.push({
      evento: "Z7_CONECTADO",
      numero: tel11(z.tel),
      em: z.em || new Date().toISOString(),
      email: z.email || "",
      nome: z.nome || ""
    });
  }
  for (const e of (corpo && corpo.entry) || []) {
    for (const ch of e.changes || []) {
      const v = ch.value || {};
      const numero = tel11((v.metadata && v.metadata.display_phone_number) || "");
      if (ch.field === "messages") (v.messages || []).forEach(m => msgs.push(mensagem(m, numero, false)));
      if (ch.field === "smb_message_echoes") (v.message_echoes || []).forEach(m => msgs.push(mensagem(m, numero, true)));
      if (ch.field === "history")
        (v.history || []).forEach(h =>
          (h.threads || []).forEach(th =>
            (th.messages || []).forEach(m => {
              const doEstudio = tel11(m.from) === numero || (m.history_context && m.history_context.from_me);
              msgs.push(mensagem(Object.assign({}, m, { to: m.to || th.id }), numero, !!doEstudio));
            })
          )
        );
      if (ch.field === "account_update" && v.event) contas.push({ evento: String(v.event), numero, em: quando(e.time) });
    }
  }
  return { msgs: msgs.filter(Boolean), contas };
}
// junta as novas na conversa do aluno (sem repetir) e mantém as últimas 200
export function juntarConversa(atual, novas) {
  const ids = new Set((atual || []).map(x => x.id).filter(Boolean));
  const add = novas.filter(m => !m.id || !ids.has(m.id)).map(m => ({ de: m.de, txt: m.txt, em: m.em, por: "WhatsApp", id: m.id }));
  if (!add.length) return null;
  return [...(atual || []), ...add].sort((a, b) => String(a.em).localeCompare(String(b.em))).slice(-200);
}
// aviso de 10 dias: o número da equipe que não manda mensagem há 10 dias ou mais
export const DIAS_SEM_MENSAGEM = 10;
export function semMensagem(ultima, hojeIso) {
  if (!ultima) return false;
  return (Date.parse(hojeIso) - Date.parse(ultima)) / 864e5 >= DIAS_SEM_MENSAGEM;
}
