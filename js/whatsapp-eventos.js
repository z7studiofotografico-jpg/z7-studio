// Conversas do WhatsApp que chegam da Meta (28/11/2026, Coexistência): transforma cada aviso (webhook) em mensagens
// simples { tel, de, txt, em, id, numero } e em eventos da conta { evento, numero, em }. Sem tela e sem banco: usado
// pelo robô do GitHub (scripts/conversas-whatsapp.mjs) e pelos testes.
// tel = o telefone do cliente (11 dígitos, sem o 55); de = "cliente" (o cliente mandou) ou "estudio" (a equipe mandou
// pelo WhatsApp Business do celular); numero = o número da equipe que conversou (o do Roberto, por exemplo).
const so = v => String(v || "").replace(/\D/g, "");
export const tel11 = v => {
  const d = so(v);
  const n = d.length >= 12 && d.startsWith("55") ? d.slice(2) : d.slice(-11);
  // fora do Rio e de São Paulo o WhatsApp manda o celular antigo, sem o 9 (o cadastro tem os 11 números)
  return /^\d\d[6-9]\d{7}$/.test(n) ? n.slice(0, 2) + "9" + n.slice(2) : n;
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
function mensagem(m, numero, deEstudio, nomes) {
  const cli = deEstudio ? m.to : m.from;
  const txt = textoDe(m);
  if (!cli || !txt) return null;
  const msg = {
    tel: tel11(cli),
    de: deEstudio ? "estudio" : "cliente",
    txt: txt.slice(0, 2000),
    em: quando(m.timestamp),
    id: String(m.id || ""),
    numero
  };
  // o nome do perfil do WhatsApp do cliente e, se ele veio de um anúncio (Clique para o WhatsApp), qual
  const nome = nomes && nomes[so(cli)];
  if (nome) msg.nome = String(nome).slice(0, 80);
  const r = m.referral;
  if (r && r.source_type)
    msg.anuncio = { tipo: String(r.source_type), id: String(r.source_id || ""), titulo: String(r.headline || "").slice(0, 120) };
  return msg;
}
// corpo = o JSON que a Meta mandou. Devolve { msgs: [...], contas: [...], contatos: [{ tel, nome, numero, apagado }],
// wabas: { idDaConta: numero } } (wabas = de qual número é cada conta da Meta, aprendido em cada mensagem que chega)
export function lerAviso(corpo) {
  const msgs = [],
    contas = [],
    contatos = [],
    wabas = {};
  // o próprio site avisa quem ligou o número (wa-conectar.php): o dono do número no app
  if (corpo && corpo.z7_conectado) {
    const z = corpo.z7_conectado;
    contas.push({
      evento: "Z7_CONECTADO",
      numero: tel11(z.tel),
      em: z.em || new Date().toISOString(),
      email: z.email || "",
      nome: z.nome || "",
      pedidos: z.pedidos || null // a resposta da Meta ao pedido dos contatos e do histórico
    });
    if (z.waba && z.tel) wabas[so(z.waba)] = tel11(z.tel);
  }
  for (const e of (corpo && corpo.entry) || []) {
    for (const ch of e.changes || []) {
      const v = ch.value || {};
      const numero = tel11((v.metadata && v.metadata.display_phone_number) || "");
      if (numero && e.id) wabas[so(e.id)] = numero;
      const nomes = {};
      (v.contacts || []).forEach(c => c && c.wa_id && (nomes[so(c.wa_id)] = c.profile && c.profile.name));
      if (ch.field === "messages") (v.messages || []).forEach(m => msgs.push(mensagem(m, numero, false, nomes)));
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
      // (23/12/2026) este aviso vem SEM o número do telefone, só com o número da conta (waba): na queda pedida no celular
      // ele está em waba_info; na troca de aparelho, em entry.id. Quem acha o telefone é o estadoDosNumeros.
      if (ch.field === "account_update" && v.event) {
        const c = { evento: String(v.event), numero, em: quando(e.time) };
        const waba = so((v.waba_info && v.waba_info.waba_id) || e.id);
        if (waba) c.waba = waba;
        contas.push(c);
      }
      // os contatos salvos na agenda do celular (Coexistência: a Meta manda quando liga e a cada mudança)
      if (ch.field === "smb_app_state_sync")
        (v.state_sync || []).forEach(x => {
          const c = x && x.type === "contact" && x.contact;
          if (!c || !c.phone_number) return;
          const nome = String(c.full_name || c.first_name || "").trim();
          contatos.push({ tel: tel11(c.phone_number), nome: nome.slice(0, 80), numero, apagado: x.action === "remove" });
        });
    }
  }
  return { msgs: msgs.filter(Boolean), contas, contatos: contatos.filter(c => c.tel), wabas };
}
// os avisos da Meta que dizem se a ligação caiu ou voltou (os outros, como revisão da conta, não mudam o estado)
const CAIU = ["ACCOUNT_OFFBOARDED", "PARTNER_REMOVED", "PARTNER_APP_UNINSTALLED", "ACCOUNT_DELETED"];
const VOLTOU = ["Z7_CONECTADO", "ACCOUNT_RECONNECTED", "PARTNER_ADDED", "PARTNER_APP_INSTALLED"];
// O estado de cada número depois destes avisos: { "21900000001": { ultimaEnviada, conectado, evento, eventoEm, waba… } }.
// atual = o que já está em config/whatsapp.numeros. Devolve só os números que apareceram agora, já juntados com o atual.
// Aviso de uma conta que ninguém conhece ainda fica em "?" (o admin vê).
export function estadoDosNumeros(atual, { msgs = [], contas = [], wabas = {} }) {
  const novo = {};
  const de = n => (novo[n] = novo[n] || Object.assign({}, (atual || {})[n]));
  for (const [w, n] of Object.entries(wabas)) if (n) de(n).waba = w;
  const donos = w => {
    const todos = Object.assign({}, atual, novo);
    return Object.keys(todos).filter(n => n !== "?" && w && todos[n].waba === w);
  };
  // na ordem em que aconteceram: a fila da hora é lida de novo a cada rodada, e um aviso velho não desfaz um mais novo
  for (const c of [...contas].sort((a, b) => Date.parse(a.em) - Date.parse(b.em))) {
    const achados = c.numero ? [c.numero] : donos(c.waba);
    for (const n of achados.length ? achados : ["?"]) {
      const e = de(n);
      if (c.email) Object.assign(e, { email: c.email, nome: c.nome || "" });
      if (c.pedidos) e.pedidos = c.pedidos;
      const muda = CAIU.includes(c.evento) || VOLTOU.includes(c.evento);
      if (!muda || (e.eventoEm && Date.parse(c.em) < Date.parse(e.eventoEm))) continue;
      Object.assign(e, { evento: c.evento, eventoEm: c.em, conectado: !CAIU.includes(c.evento) });
    }
  }
  for (const m of msgs) {
    if (!m.numero) continue;
    const e = de(m.numero);
    if (m.de === "estudio" && (!e.ultimaEnviada || m.em > e.ultimaEnviada)) e.ultimaEnviada = m.em;
    // chegou mensagem depois da queda: a ligação voltou
    if (e.conectado === false && Date.parse(m.em) > Date.parse(e.eventoEm)) e.conectado = true;
  }
  for (const e of Object.values(novo)) e.ultimaEnviada = e.ultimaEnviada || null;
  return novo;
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

// 📞 Lead automático (pedido do Adriano, 28/11/2026): só no número do estúdio (o Roberto não marca ensaio). Quem não é
// aluno nem lead e mandou mensagem para o estúdio vira lead novo no funil, sem responsável. Origem: "Meta Ads" se
// a pessoa chegou por um anúncio (a Meta manda o "referral" junto), senão "WhatsApp". Se só o estúdio escreveu
// (fornecedor, família…), não vira lead. Devolve o lead (sem a conversa) ou null.
export const NUMERO_ESTUDIO = "21998817771";
// igual ao chave() do util.js (o formato do "nomeBusca"); copiado aqui porque o robô roda fora do navegador
export const chaveNome = t =>
  String(t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
// 🔎 só vira lead quem fala de ensaio (palavras do Adriano, 28/11/2026). Quem veio de anúncio vira lead sempre.
// Compara sem acento e em maiúsculas, pelo começo da palavra ("foto" pega fotos/fotografia; "agend" pega agendar/agenda).
export const PALAVRAS_ENSAIO = [
  "EXTERNO",
  "ENSAIO",
  "FOTO",
  "FORMATURA",
  "BOOK",
  "ORCAMENTO",
  "VALOR",
  "PRECO",
  "QUANTO CUSTA",
  "QUANTO E",
  "PACOTE",
  "BECA",
  "COLACAO",
  "SESSAO",
  "AGEND",
  "MARCAR",
  "HORARIO",
  "ESTUDIO",
  "ANUNCIO"
];
const RE_ENSAIO = new RegExp("(^|[^A-Z0-9])(" + PALAVRAS_ENSAIO.join("|") + ")");
export const falaDeEnsaio = txt => RE_ENSAIO.test(chaveNome(txt));
export const foneBonito = t => (t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : t);
// nomeAgenda = o nome salvo nos contatos do celular do estúdio (vale mais que o nome do perfil do WhatsApp)
export function leadDoWhatsApp(tel, lista, agoraIso, nomeAgenda) {
  const doCliente = (lista || []).filter(m => m.de === "cliente" && m.numero === NUMERO_ESTUDIO);
  if (!doCliente.length || !tel) return null;
  const ad = doCliente.find(m => m.anuncio);
  if (!ad && !doCliente.some(m => falaDeEnsaio(m.txt))) return null;
  const comNome = doCliente.find(m => m.nome);
  const nome = nomeAgenda || (comNome && comNome.nome) || "WhatsApp " + foneBonito(tel);
  const agora = agoraIso || new Date().toISOString();
  return {
    nome,
    telefone: foneBonito(tel),
    valor: 0,
    servico: "",
    origem: ad ? "Meta Ads" : "WhatsApp",
    etapa: "NOVO LEAD",
    followup: agora.slice(0, 10),
    notas:
      "📲 Entrou sozinho pelo WhatsApp do estúdio" + (ad ? " (anúncio" + (ad.anuncio.titulo ? ": " + ad.anuncio.titulo : "") + ")" : ""),
    resp: "",
    respEmail: "",
    nomeBusca: chaveNome(nome),
    criadoEm: agora,
    atualizadoEm: agora,
    tentativas: 0,
    automatico: "whatsapp",
    anuncioId: ad ? ad.anuncio.id : ""
  };
}
