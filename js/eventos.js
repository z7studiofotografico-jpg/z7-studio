// Formatura e dia de fotos dos colégios: reserva na agenda, aprovação, avisos (WhatsApp e e-mail) e preços mínimos.
// Antes ficava dentro de instituicoes.js; agora o card Formaturas é quem marca as datas e cuida dos preços,
// e o Agendamento usa as mesmas funções.
import { confirmar, perguntarSeEnviou } from "./confirmar.js";
import { feriado } from "./feriados.js";
import { ASSINATURA_EMAIL, ESTUDIO, assuntoDatas } from "./mensagens.js";
import { el, title, field, inp, sel, sheet, botoes as actions, avisoErro, wa, parseTel } from "./ui.js";
import { TIPOS, CARGOS } from "./instituicoes-dados.js";
import * as U from "./util.js";
import { msgDaData } from "./eventos-msg.js";
let C, FS, db;
export function init(ctx) {
  C = ctx;
  FS = ctx.FS;
  db = ctx.db;
}

// Kits e serviços oferecidos aos colégios (público e particular). Os preços ficam em "Preços dos kits".
const PRODUTOS_PADRAO = [
  { nome: "Canudo personalizado" },
  { nome: "Aluguel de beca completa" },
  { nome: "Kit Paspatur" },
  { nome: "Kit Quadro + PR" },
  { nome: "Álbum" },
  { nome: "Formatura no colégio", formatura: "Colégio" },
  { nome: "Formatura no salão", formatura: "Salão" }
];

export function precosDo(t) {
  const all = C.P.precosInst || {};
  const meu = all[t];
  return meu && typeof meu === "object" ? meu : {};
}
// Kits com o preço mínimo do tipo de instituição
export function produtos(t) {
  const pr = precosDo(t);
  return PRODUTOS_PADRAO.map(x => Object.assign({}, x, { preco: pr[x.nome] || "" }));
}

// ---------- compromissos na agenda (formatura e dia de fotos) ----------
// Cada compromisso é um documento agenda/AAAA-MM-DD (_2, _3…); mais de um no mesmo dia só avisa (11/11/2026).
// O vendedor sugere a data (fica "pendente", o dia já fica segurado) e só a Luciana confirma.
export const KINDS = {
  formatura: { campo: "formatura", nome: "Formatura", ico: "🎓" },
  fotos: { campo: "diaFotos", nome: "Dia de fotos", ico: "📸" },
  // colégio que faz só o Paspatur, ou o aluguel de becas no colégio (medir e entregar): cada um no seu dia
  paspatur: { campo: "diaPaspatur", nome: "Paspatur", ico: "🎞️" },
  becas: { campo: "diaBecas", nome: "Aluguel de becas", ico: "👘" }
};
// Várias formaturas no mesmo colégio (turmas, dias e locais diferentes): "formatura2" … "formatura6", cada uma
// no seu campo do colégio e no seu dia da agenda, com a mesma aprovação da Luciana. O dia de fotos é o mesmo.
export const MAX_FORMATURAS = 6;
for (let n = 2; n <= MAX_FORMATURAS; n++) KINDS["formatura" + n] = { campo: "formatura" + n, nome: "Formatura " + n, ico: "🎓" };
export const ehFormaturaKind = k => k === "formatura" || /^formatura[2-9]$/.test(k || "");
export const KINDS_FORMATURA = Object.keys(KINDS).filter(ehFormaturaKind);
// as formaturas marcadas do colégio (com data e não recusadas), na ordem do dia
export const formaturasDe = it =>
  KINDS_FORMATURA.filter(k => it && it[k] && it[k].data && it[k].status !== "recusado").sort((a, b) =>
    it[a].data.localeCompare(it[b].data)
  );
// a próxima formatura livre do colégio ("+ Outra formatura"); null se já tem todas
export const proxFormatura = it => KINDS_FORMATURA.find(k => !(it && it[k] && it[k].data && it[k].status !== "recusado")) || null;
// 11/11/2026: também mais de um dia de fotos e de Paspatur no mesmo colégio ("fotos2", "paspatur2"…)
export const MAX_DIAS = 3;
for (let n = 2; n <= MAX_DIAS; n++) {
  KINDS["fotos" + n] = { campo: "diaFotos" + n, nome: "Dia de fotos " + n, ico: "📸" };
  KINDS["paspatur" + n] = { campo: "diaPaspatur" + n, nome: "Paspatur " + n, ico: "🎞️" };
  // 11/11/2026: aluguel de becas também em mais de um dia (marcar o 2º dia tirava o 1º do lugar)
  KINDS["becas" + n] = { campo: "diaBecas" + n, nome: "Aluguel de becas " + n, ico: "👘" };
}
// "fotos2" → "fotos"; "formatura3" → "formatura"
export const baseKind = k => String(k || "").replace(/\d$/, "");
export const variantes = base => Object.keys(KINDS).filter(k => baseKind(k) === base);
const marcado = (it, k) => {
  const ev = it && it[KINDS[k].campo];
  return !!(ev && ev.data && ev.status !== "recusado");
};
// os dias marcados do colégio para um tipo (fotos, paspatur, formatura), na ordem do dia; e o próximo livre
export const marcadosDe = (it, base) =>
  variantes(base)
    .filter(k => marcado(it, k))
    .sort((a, b) => it[KINDS[a].campo].data.localeCompare(it[KINDS[b].campo].data));
export const proxDe = (it, base) => variantes(base).find(k => !marcado(it, k)) || null;
// Nome do compromisso com o nome da instituição: "Dia de fotos no Colégio Alfa", "Formatura do Colégio Alfa"
export function nomeEvento(kind, instNome) {
  const n = title(instNome || "");
  if (!n) return KINDS[kind] ? KINDS[kind].nome : "Compromisso";
  const num = (/(\d)$/.exec(kind || "") || [])[1];
  if (baseKind(kind) === "paspatur") return `Paspatur ${num ? num + " " : ""}no ${n}`;
  if (baseKind(kind) === "becas") return `Aluguel de becas ${num ? num + " " : ""}no ${n}`;
  if (baseKind(kind) === "fotos") return `Dia de fotos ${num ? num + " " : ""}no ${n}`;
  const nf = /^formatura(\d)$/.exec(kind || "");
  return nf ? `Formatura ${nf[1]} do ${n}` : `Formatura do ${n}`;
}
const STATUS_TXT = { pendente: "⏳ aguardando a Luciana", confirmado: "✅ confirmado", recusado: "❌ recusado" };
// Reserva um ou mais dias de uma vez (ex.: dia de fotos + formatura). Tudo ou nada.
// Erro da agenda com código (a tela mostra a mensagem certa para cada um)
const erroAgenda = (code, extra) => Object.assign(new Error(code), { code }, extra);
export async function reservarVarios(it, pares) {
  for (const [kind, f] of pares) {
    const atual = it[KINDS[kind].campo];
    if (atual && atual.status === "confirmado" && !C.aprovador && atual.data !== f.data) throw erroAgenda("confirmado");
  }
  const datas = pares.map(([, f]) => f.data);
  // 11/11/2026: dois compromissos no mesmo dia só AVISAM (antes bloqueava); o aviso aparece depois de gravar
  const avisos = [];
  if (new Set(datas).size !== datas.length) avisos.push("Atenção: ficaram dois compromissos deste colégio no mesmo dia.");
  // Feriado não bloqueia (o formulário só avisa): dá para marcar colégio em feriado
  // Dia bloqueado por compromisso de dia inteiro (consulta médica, viagem…)
  // (se não der para conferir, o erro sobe e nada é reservado: a agenda nunca é liberada "no escuro")
  for (const d of datas) {
    const bl = (await FS.getDocs(FS.query(FS.collection(db, "ensaios"), FS.where("data", "==", d), FS.limit(50)))).docs
      .map(x => x.data())
      .filter(x => x.kind === "pessoal" && x.diaInteiro);
    if (bl.length) throw erroAgenda("bloqueado", { ocupado: { data: d }, bloqueio: bl[0] });
  }
  const status = C.aprovador ? "confirmado" : "pendente",
    grupo = it.id + "_" + Date.now(),
    agora = new Date().toISOString();
  // Vagas por dia = equipes (Ajustes). Cada vaga é um documento: AAAA-MM-DD, AAAA-MM-DD_2, AAAA-MM-DD_3.
  const vagas = Math.max(1, Math.min(3, Number(C.P.equipesDia) || 1));
  // além das vagas das equipes, até 6 compromissos no dia (os a mais só avisam)
  const idsDoDia = d => Array.from({ length: 6 }, (_, i) => (i ? `${d}_${i + 1}` : d));
  const ehMeu = (sx, kind) => sx.exists() && sx.data().instId === it.id && sx.data().kind === kind;
  const slots = {};
  await FS.runTransaction(db, async tx => {
    const leit = [];
    for (const [kind, f] of pares) {
      const atual = it[KINDS[kind].campo];
      const lidos = [];
      for (const id of idsDoDia(f.data)) lidos.push([id, await tx.get(FS.doc(db, "agenda", id))]);
      // a vaga que já é deste colégio, ou a primeira livre
      const vaga = lidos.find(([, sx]) => ehMeu(sx, kind)) || lidos.find(([, sx]) => !sx.exists());
      if (!vaga) throw erroAgenda("ocupado", { ocupado: lidos[0][1].data() });
      const outros = lidos.filter(([id, sx]) => sx.exists() && id !== vaga[0]).map(([, sx]) => sx.data());
      if (outros.length >= vagas)
        avisos.push(
          `Atenção: ${U.fmtDate(f.data)} já tem ${outros.map(o => nomeEvento(o.kind, o.instNome) + (o.hora ? " às " + o.hora : "")).join(" e ")}. Marcado mesmo assim.`
        );
      const antigoId = atual && atual.data && atual.status !== "recusado" ? atual.agendaId || atual.data : null;
      const antigo = antigoId && antigoId !== vaga[0] ? FS.doc(db, "agenda", antigoId) : null;
      leit.push({ kind, f, novo: FS.doc(db, "agenda", vaga[0]), id: vaga[0], antigo, s1: antigo ? await tx.get(antigo) : null });
    }
    for (const x of leit) {
      if (x.s1 && ehMeu(x.s1, x.kind)) tx.delete(x.antigo);
      slots[x.kind] = x.id;
      x.f.agendaId = x.id;
      tx.set(x.novo, {
        data: x.f.data,
        hora: x.f.hora || "",
        kind: x.kind,
        tipo: nomeEvento(x.kind, it.nome),
        local: x.f.local || "",
        onde: x.f.onde || "",
        obs: x.f.obs || "",
        status,
        grupo,
        contato: x.f.contato || null,
        alunos: x.f.alunos || null,
        turmas: x.f.turmas || "",
        instId: it.id,
        instNome: it.nome,
        instTipo: it.tipo,
        pedidoPor: C.me || "",
        pedidoEmail: C.email || "",
        em: agora,
        ...(status === "confirmado" ? { aprovadoPor: C.me || "", aprovadoEm: agora } : {})
      });
    }
  });
  if (avisos.length) U.toast([...new Set(avisos)].join(" "));
  return { status, grupo, slots, avisos };
}
export async function liberar(it, kind) {
  const ev = it[KINDS[kind].campo];
  if (!ev || !ev.data || ev.status === "recusado") return;
  const ref = FS.doc(db, "agenda", ev.agendaId || ev.data);
  await FS.runTransaction(db, async tx => {
    const s0 = await tx.get(ref);
    if (s0.exists() && s0.data().instId === it.id && s0.data().kind === kind) tx.delete(ref);
  });
}
export const msgErroData = e => msgDaData(e, nomeEvento); // (19/11/2026) os textos ficam em eventos-msg.js
// O que o estúdio faz no dia do colégio (botões na data; "Outros" para o resto)
export const FAZER = ["Medir becas", "Entregar becas", "Recolher becas", "Ensaio do PR", "Fotos do Paspatur", "Foto da turma"];
FAZER.push("Fotografar o colégio");
export function camposEvento(kind, f, instNome, dia) {
  const K = KINDS[kind],
    box = el("div", "imp");
  const data = el("input");
  data.type = "date";
  data.value = dia || (f && f.status !== "recusado" && f.data) || "";
  // 11/11/2026: aceita data que já passou (o trabalho às vezes é feito antes e lançado depois)
  const hora = el("input");
  hora.type = "time";
  hora.value = (f && f.hora) || "";
  const r1 = el("div", "row2");
  const rotDia = { paspatur: "Dia das fotos do Paspatur", becas: "Dia de medir / entregar as becas" };
  r1.append(field(ehFormaturaKind(kind) ? "Dia da formatura" : rotDia[baseKind(kind)] || "Dia das fotos", data), field("Horário", hora));
  // feriado só avisa (pode marcar)
  const avFer = el("p", "wait");
  const verFer = () => {
    const nf = data.value && feriado(data.value);
    avFer.textContent = nf ? `🚫 ${U.fmtDate(data.value)} é feriado (${nf}). Pode marcar mesmo assim.` : "";
    avFer.hidden = !nf;
  };
  data.addEventListener("input", verFer);
  verFer();
  box.append(
    el("h3", null, K.ico + " " + (instNome ? nomeEvento(kind, instNome) : K.nome)),
    el(
      "p",
      "hint",
      (C.aprovador ? "Você confirma direto." : "A data fica segurada e vai para a Luciana aprovar.") +
        " Se o dia já tiver outro compromisso, o app avisa (dá para marcar mesmo assim)."
    ),
    r1,
    avFer
  );
  let onde = null,
    local = null,
    obs = null,
    turmas = null;
  if (ehFormaturaKind(kind)) {
    onde = sel(["Colégio", "Salão"], (f && f.onde) || "Colégio");
    local = inp(f && f.local, "nome do salão ou endereço");
    const r2 = el("div", "row2");
    r2.append(field("Onde", onde), field("Local", local));
    // com mais de uma formatura no colégio, cada uma diz quais turmas são dela
    turmas = inp(f && f.turmas, "ex.: 9º ano A e B (deixe vazio se for a turma toda)", 120);
    box.append(r2, field("Turmas desta formatura", turmas));
  } else {
    // 11/11/2026: botões com o que o estúdio faz no colégio (marca um ou mais); "Outros" abre o campo para escrever
    const PADRAO = {
      fotos: ["Medir becas", "Ensaio do PR"],
      paspatur: ["Fotos do Paspatur"],
      becas: ["Medir becas", "Entregar becas"]
    };
    const ja = String((f && f.obs) || "").trim();
    const marcados = new Set(ja ? ja.split(" + ").filter(x => FAZER.includes(x)) : PADRAO[baseKind(kind)] || []);
    const outrosTxt = ja
      ? ja
          .split(" + ")
          .filter(x => !FAZER.includes(x))
          .join(" + ")
      : "";
    const chips = el("div", "chips");
    FAZER.forEach(t => {
      const b = el("button", "chip", t);
      b.type = "button";
      b.setAttribute("aria-pressed", String(marcados.has(t)));
      b.onclick = () => {
        if (marcados.has(t)) marcados.delete(t);
        else marcados.add(t);
        b.setAttribute("aria-pressed", String(marcados.has(t)));
      };
      chips.append(b);
    });
    const outros = inp(outrosTxt, "escreva o que mais vai ser feito", 150);
    outros.setAttribute("aria-label", "Outros: o que mais vai ser feito");
    const bOut = el("button", "chip", "✏️ Outros");
    bOut.type = "button";
    bOut.setAttribute("aria-pressed", String(!!outrosTxt));
    outros.hidden = !outrosTxt;
    bOut.onclick = () => {
      outros.hidden = !outros.hidden;
      bOut.setAttribute("aria-pressed", String(!outros.hidden));
      if (!outros.hidden) outros.focus();
    };
    chips.append(bOut);
    const fz = el("div", "field");
    fz.append(el("label", null, "O que vai ser feito (toque para marcar)"), chips, outros);
    box.append(fz);
    // o texto que fica gravado: os marcados na ordem dos botões + o que foi escrito em Outros
    obs = {
      get value() {
        return [...FAZER.filter(t => marcados.has(t)), !outros.hidden ? outros.value.trim() : ""].filter(Boolean).join(" + ");
      }
    };
  }
  if (f && f.status === "recusado")
    box.append(
      el(
        "p",
        "wait",
        `A Luciana recusou o dia ${U.fmtDate(f.data)}${f.motivoRecusa ? ": " + f.motivoRecusa : ""}${f.sugestao ? ` · sugeriu ${U.fmtDate(f.sugestao)}` : ""}`
      )
    );
  const err = el("p", "err");
  err.hidden = true;
  box.append(err);
  box.valor = () => ({
    data: data.value,
    hora: hora.value,
    onde: onde ? onde.value : "",
    local: local ? local.value.trim() : "",
    obs: obs ? obs.value.trim() : "",
    turmas: turmas ? turmas.value.trim() : ""
  });
  box.erro = t => {
    err.textContent = t;
    err.hidden = !t;
    if (t) err.scrollIntoView({ block: "center" });
  };
  box.onde = onde;
  return box;
}
// Quando as datas são confirmadas, o colégio recebe um e-mail (instituição + responsáveis com e-mail).
// O app só coloca o e-mail na fila; quem envia é o GitHub, a cada 15 minutos, pelo Gmail do estúdio.
export async function avisarColegioPorEmail(instId, ctx) {
  const c = ctx || C;
  const F = c.FS;
  const s0 = await F.getDoc(F.doc(c.db, "instituicoes", instId));
  if (!s0.exists()) return 0;
  const it = s0.data();
  const para = [
    ...new Set(
      [it.email, ...(it.contatos || []).map(x => x.email)]
        .map(x =>
          String(x || "")
            .trim()
            .toLowerCase()
        )
        .filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))
    )
  ];
  if (!para.length) return 0;
  const sem = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const dia = d => {
    const [y, m, dd] = d.split("-").map(Number);
    return `${sem[new Date(y, m - 1, dd).getDay()]}, ${String(dd).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
  };
  const lin = [];
  if (it.diaFotos && it.diaFotos.status === "confirmado")
    lin.push(
      `📸 Medição de beca e ensaio de estúdio no ${title(it.nome)}: ${dia(it.diaFotos.data)}${it.diaFotos.hora ? " às " + it.diaFotos.hora : ""}`
    );
  // todas as formaturas confirmadas do colégio (uma por turma, quando há mais de uma)
  const fms = formaturasDe(it).filter(k => it[k].status === "confirmado");
  fms.forEach(k => {
    const f = it[k];
    lin.push(
      `🎓 Formatura do ${title(it.nome)}${f.turmas ? " (" + f.turmas + ")" : ""}: ${dia(f.data)}${f.hora ? " às " + f.hora : ""}${f.onde ? " · " + (f.onde === "Salão" ? "no salão" : "no colégio") : ""}${f.local ? " (" + f.local + ")" : ""}`
    );
  });
  if (!lin.length) return 0;
  const nome = title(it.nome);
  await F.addDoc(F.collection(c.db, "emails"), {
    para,
    instId,
    instNome: it.nome,
    status: "pendente",
    criadoEm: new Date().toISOString(),
    por: c.me || "",
    datas: [it.diaFotos && it.diaFotos.status === "confirmado" ? it.diaFotos.data : "", ...fms.map(k => it[k].data)].filter(Boolean),
    assunto: assuntoDatas(nome),
    texto: `Olá!\n\nConfirmamos com o ${nome} as datas das fotos de formatura:\n\n${lin.join("\n")}${it.mediaAlunos ? `\n\nPrevisão de ${it.alunosConfirmados || it.mediaAlunos} alunos${it.alunosConfirmados ? "" : " (depois das fotos informamos a quantidade certa)"}.` : ""}\n\nQualquer dúvida, é só responder este e-mail.\n\n${ASSINATURA_EMAIL}`
  });
  await F.updateDoc(F.doc(c.db, "instituicoes", instId), { avisoEmail: { para, em: new Date().toISOString() } }).catch(e =>
    avisoErro(e, "anotar o aviso por e-mail")
  );
  return para.length;
}
// Mensagem de WhatsApp para o responsável do colégio (quem envia é sempre a pessoa, pelo próprio WhatsApp)
function diaLongo(d) {
  const sem = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const [y, m, dd] = d.split("-").map(Number);
  return `${sem[new Date(y, m - 1, dd).getDay()]}, ${String(dd).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}
export function msgWhatsColegio(instNome, eventos, contato, alunos, quem) {
  const nome = contato && contato.nome ? U.first(title(contato.nome)) : "";
  const conf = eventos.every(e => e.status === "confirmado");
  const lin = eventos.map(
    e =>
      `${KINDS[e.kind].ico} ${nomeEvento(e.kind, instNome)}: ${diaLongo(e.data)}${e.hora ? " às " + e.hora : ""}${e.turmas ? " (" + e.turmas + ")" : ""}${ehFormaturaKind(e.kind) && e.onde ? " · " + (e.onde === "Salão" ? "no salão" + (e.local ? " (" + e.local + ")" : "") : "no colégio") : ""}`
  );
  return (
    `Olá${nome ? ", " + nome : ""}! Aqui é ${quem ? quem + ", do" : "do"} ${ESTUDIO.nome} 📸\n` +
    (conf ? "Está confirmado:\n" : "Deixei pré-agendado (te confirmo em seguida):\n") +
    lin.join("\n") +
    (alunos ? `\nPrevisão de ${alunos} alunos (depois das fotos atualizamos a quantidade certa).` : "") +
    "\nQualquer mudança, é só me avisar por aqui. Obrigado! 😊"
  );
}
// Painel "avisar o colégio": botão do WhatsApp (precisa de um toque da pessoa) e aviso do e-mail
export function painelAvisar(ctx, instNome, eventos, contato, alunos, extra, aoEnviar) {
  if (!C) init(ctx);
  if (!contato || !(contato.tel || contato.email)) {
    if (extra) U.toast(extra);
    return;
  }
  sheet(
    "Avisar o colégio",
    (p, close) => {
      if (extra) p.append(el("p", "hint", extra));
      const msg = msgWhatsColegio(instNome, eventos, contato, alunos, U.first(C.me));
      p.append(el("p", "notes", msg));
      const a = el("div", "panel-actions");
      const sp = el("span");
      sp.style.flex = "1";
      const fechar = el("button", "btn", "Agora não");
      fechar.type = "button";
      fechar.onclick = close;
      a.append(sp, fechar);
      if (contato.tel) {
        const w = el("button", "btn btn-verde", "📲 Enviar no WhatsApp" + (contato.nome ? " de " + U.first(title(contato.nome)) : ""));
        w.type = "button";
        w.onclick = () => {
          wa(contato.tel, msg, U.toast);
          close();
          // só marca "avisado" se a pessoa confirmar o envio ao voltar do WhatsApp (Regra 9)
          if (aoEnviar) perguntarSeEnviou(aoEnviar, "Você enviou o aviso para o colégio?");
        };
        a.append(w);
      }
      p.append(a);
      p.append(
        el(
          "p",
          "hint",
          eventos.every(e => e.status === "confirmado")
            ? (contato.email
                ? `O e-mail de confirmação vai para ${contato.email}.`
                : "Sem e-mail cadastrado: só o WhatsApp avisa o colégio.") +
                (contato.tel ? "" : " Sem WhatsApp cadastrado: o colégio é avisado só por e-mail.")
            : "Quando a Luciana aprovar, o colégio recebe o e-mail de confirmação" +
                (contato.email ? ` (${contato.email})` : " (cadastre o e-mail do responsável)") +
                "."
        )
      );
    },
    { div: true }
  );
}
export function linhaEvento(it, kind) {
  const ev = it[KINDS[kind].campo];
  if (!ev || !ev.data) return null;
  const K = KINDS[kind];
  const t =
    ev.status === "recusado"
      ? `${K.ico} ${nomeEvento(kind, it.nome)}: ${STATUS_TXT.recusado} o dia ${U.fmtDate(ev.data)}${ev.motivoRecusa ? " (" + ev.motivoRecusa + ")" : ""}${ev.sugestao ? " · sugeriu " + U.fmtDate(ev.sugestao) : ""}`
      : `${K.ico} ${nomeEvento(kind, it.nome)}${ev.turmas ? " (" + ev.turmas + ")" : ""}: ${U.fmtDiaMes(ev.data)}/${ev.data.slice(0, 4)}${ev.hora ? " às " + ev.hora : ""}${ev.onde ? " · " + ev.onde : ""}${ev.local ? " (" + ev.local + ")" : ""} · ${STATUS_TXT[ev.status] || STATUS_TXT.pendente}` +
        (ehFormaturaKind(kind) && ev.alunosConfirmados
          ? ` · 👥 ${ev.alunosConfirmados} alunos confirmados`
          : ehFormaturaKind(kind) && ev.alunos
            ? ` · ~${ev.alunos} alunos (previsão)`
            : "");
  return el("div", "fu " + (ev.status === "confirmado" ? "ok" : ev.status === "recusado" ? "late" : "today"), t);
}

// Depois que a formatura acontece: quantos alunos vieram de verdade (fica na própria formatura)
export async function confirmarAlunosFormatura(it, kind) {
  const f = it[KINDS[kind].campo];
  if (!f || !f.data) return;
  const { pedirTexto } = await import("./confirmar.js");
  const t = await pedirTexto(`${nomeEvento(kind, it.nome)}${f.turmas ? " (" + f.turmas + ")" : ""}`, "Quantos alunos participaram?", {
    placeholder: f.alunos ? "previsão: " + f.alunos : "ex.: 45",
    ok: "Confirmar"
  });
  if (t == null) return;
  const n = Number(String(t).replace(/\D/g, "")) || 0;
  if (!n) return U.toast("Escreva só o número de alunos.");
  try {
    await FS.updateDoc(FS.doc(db, "instituicoes", it.id), {
      [KINDS[kind].campo + ".alunosConfirmados"]: n,
      [KINDS[kind].campo + ".alunosConfirmadosPor"]: C.me || "",
      [KINDS[kind].campo + ".alunosConfirmadosEm"]: new Date().toISOString(),
      atualizadoEm: new Date().toISOString()
    });
    U.toast(`${n} alunos confirmados ✅`);
  } catch (e) {
    C.handleErr(e);
  }
}

// (19/11/2026) a janela do agendamento ligada ao sistema: becas (estoque no período) e tudo do colégio
// (o lugar fica reservado já, antes dos botões; o bloco chega depois)
function ligarSistema(p, ...a) {
  const d = el("div");
  p.append(d);
  import("./evento-becas.js").then(m => m.ligarSistema(C, d, p, ...a)).catch(e => console.warn("[Z7] agendamento", e));
}
// dia (opcional): data já escolhida na agenda; entra no campo da data quando ele ainda está vazio
export function openEvento(it, kind, dia) {
  const K = KINDS[kind],
    ev = it[K.campo],
    fot = it.diaFotos;
  const comFotos = ehFormaturaKind(kind); // formatura sempre leva junto o dia de medir beca + ensaio
  // formatura extra (outra turma): o dia de fotos é o mesmo do colégio; desmarcar não mexe nele nem na média
  const extra = comFotos && kind !== "formatura";
  sheet(nomeEvento(kind, it.nome), (p, close) => {
    p.classList.add("cad", "cad-num"); // blocos numerados (o padrão do Cadastrar aluno)
    const travado = !C.aprovador && ev && ev.status === "confirmado" && (!comFotos || (fot && fot.status === "confirmado"));
    if (travado) {
      [
        ["fotos", fot],
        [kind, ev]
      ].forEach(([k, x]) => {
        if (x && x.data && (k === kind || comFotos))
          p.append(
            el(
              "p",
              null,
              `${KINDS[k].ico} ${nomeEvento(k, it.nome)}: ${U.fmtDiaMes(x.data)}/${x.data.slice(0, 4)}${x.hora ? " às " + x.hora : ""} · ✅ confirmado`
            )
          );
      });
      p.append(el("p", "hint", "Confirmado pela Luciana. Para mudar ou desmarcar, fale com ela."));
      ligarSistema(p, it, kind, ev, K.campo, close);
      const a = el("div", "panel-actions");
      const ok = el("button", "btn btn-primary", "Fechar");
      ok.type = "button";
      ok.onclick = close;
      a.append(ok);
      p.append(a);
      return;
    }
    const dBox = comFotos ? camposEvento("fotos", fot, it.nome) : null;
    if (dBox) {
      p.append(
        el(
          "p",
          "hint",
          "Lembrete: a formatura costuma ter 2 dias. Primeiro medir beca e fazer o ensaio de estúdio no colégio, depois a formatura. Se ainda não combinou o dia das fotos, pode deixar em branco."
        )
      );
      p.append(dBox);
    }
    let avisado = false;
    const box = camposEvento(kind, ev, it.nome, dia);
    // colégio que faz só as fotos (ex.: só o Paspatur no particular), sem formatura e sem aluguel de beca
    let soFotos = null;
    if (dBox && !extra) {
      soFotos = el("input");
      soFotos.type = "checkbox";
      soFotos.checked = !!it.semFormatura && !(ev && ev.data);
      const lSo = el("label", "chk");
      lSo.append(soFotos, " Não tem formatura nem aluguel de beca: só as fotos (ex.: só o Paspatur)");
      const lembrete = p.querySelector("p.hint");
      p.insertBefore(lSo, dBox);
      const sync = () => {
        box.hidden = soFotos.checked;
        if (lembrete) lembrete.hidden = soFotos.checked;
        const t = p.querySelector("button[type=submit]");
        if (t) {
          t.dataset.orig = t.dataset.orig || t.textContent;
          t.textContent = soFotos.checked && C.aprovador ? "Confirmar o dia das fotos" : t.dataset.orig;
        }
      };
      soFotos.onchange = sync;
      setTimeout(sync, 0);
    }
    // só a formatura (o dia de fotos fica para depois, ou não vai ter)
    let soForm = null;
    if (dBox && !extra) {
      soForm = el("input");
      soForm.type = "checkbox";
      soForm.checked = !!(ev && ev.data && !(fot && fot.data));
      const lF = el("label", "chk");
      lF.append(soForm, " Agendar só a formatura (sem o dia de fotos)");
      p.insertBefore(lF, dBox);
      const syncF = () => {
        dBox.hidden = soForm.checked;
        if (soForm.checked && soFotos) soFotos.checked = false;
        if (soFotos && soFotos.onchange) soFotos.onchange();
      };
      soForm.addEventListener("change", syncF);
      if (soFotos)
        soFotos.addEventListener("change", () => {
          if (soFotos.checked) {
            soForm.checked = false;
            dBox.hidden = false;
          }
        });
      setTimeout(syncF, 0);
    }
    p.append(box);
    // Com quem foi combinado (recebe o WhatsApp e o e-mail) e a média de alunos (obrigatória)
    const resp = el("div", "imp");
    resp.append(el("h3", null, "👤 Responsável do colégio e alunos"));
    const cs = (it.contatos || []).filter(c => c.tel || c.email);
    const escolha = sel(
      [
        ...cs.map((c, i) => [String(i), [title(c.nome) || c.cargo || "Contato", c.cargo, c.tel, c.email].filter(Boolean).join(" · ")]),
        ["novo", "+ Outro / novo contato"]
      ],
      cs.length ? "0" : "novo"
    );
    const nNome = inp("", "nome"),
      nCargo = sel(CARGOS, "Direção"),
      nTel = inp("", "WhatsApp", 20),
      nEmail = inp("", "e-mail", 120);
    nTel.inputMode = "tel";
    nEmail.type = "email";
    const novoC = el("div");
    const rr1 = el("div", "row2");
    rr1.append(field("Nome", nNome), field("Cargo", nCargo));
    const rr2 = el("div", "row2");
    rr2.append(field("WhatsApp", nTel), field("E-mail", nEmail));
    novoC.append(rr1, rr2);
    const sync = () => {
      novoC.hidden = escolha.value !== "novo";
    };
    escolha.onchange = sync;
    sync();
    const alunos = inp(extra ? (ev && ev.alunos) || "" : it.alunosConfirmados || it.mediaAlunos || "", "ex.: 120", 6);
    alunos.inputMode = "numeric";
    resp.append(
      field("Combinado com", escolha),
      novoC,
      el("p", "hint", "WhatsApp ou e-mail de quem combinou (não é obrigatório). A mensagem sai do WhatsApp de quem agendou."),
      field(
        extra
          ? "Alunos desta formatura (previsão)"
          : it.alunosConfirmados
            ? "Alunos (quantidade confirmada)"
            : "Média de alunos (obrigatório)",
        alunos
      ),
      el(
        "p",
        "hint",
        comFotos
          ? "Começamos com a previsão. A quantidade certa de cada formatura é confirmada depois que ela acontece (em Instituições → Agendamentos)."
          : "Começamos com a média. Depois das fotos, a quantidade certa é confirmada na lista de alunos."
      )
    );
    const errR = el("p", "err");
    errR.hidden = true;
    resp.append(errR);
    p.append(resp);
    const contatoEscolhido = () =>
      escolha.value === "novo"
        ? {
            nome: nNome.value.trim(),
            cargo: nCargo.value,
            tel: parseTel(nTel.value) || nTel.value.trim(),
            email: nEmail.value.trim().toLowerCase(),
            novo: true
          }
        : Object.assign({}, cs[Number(escolha.value)]);
    if (ev && ev.data && ev.status !== "recusado") {
      const lib = el(
        "button",
        "btn btn-danger btn-sm",
        comFotos && !extra ? "Desmarcar formatura e dia de fotos (libera os dias)" : "Desmarcar (libera o dia)"
      );
      lib.type = "button";
      lib.onclick = async () => {
        const quais = comFotos && !extra && fot && fot.data ? "A formatura e o dia de fotos saem" : "O compromisso sai";
        if (!(await confirmar("Desmarcar?", `${quais} da agenda e o dia fica livre.`, { perigo: true }))) return;
        try {
          await liberar(it, kind);
          if (comFotos && !extra) await liberar(it, "fotos");
          await FS.updateDoc(
            FS.doc(db, "instituicoes", it.id),
            Object.assign({ [K.campo]: null, atualizadoEm: new Date().toISOString() }, comFotos && !extra ? { diaFotos: null } : {})
          );
          import("./evento-becas.js").then(m => m.espelharEvento(C, it, K.campo, null)).catch(() => {});
          U.toast("Desmarcado");
          close();
        } catch (e) {
          C.handleErr(e);
        }
      };
      p.append(lib);
    }
    ligarSistema(p, it, kind, ev, K.campo, close);
    p.append(actions(close, C.aprovador ? "Confirmar datas" : "Mandar para a Luciana aprovar"));
    p.addEventListener("submit", async evt => {
      evt.preventDefault();
      const f = box.valor(),
        fd = dBox && !(soForm && soForm.checked) ? dBox.valor() : null;
      const sem = !!(soFotos && soFotos.checked);
      if (sem && (!fd || !fd.data)) {
        dBox.erro("Escolha o dia das fotos.");
        return;
      }
      if (!sem && !f.data) {
        box.erro("Escolha o dia.");
        return;
      }
      const ct = contatoEscolhido(),
        nAl = Number(String(alunos.value).replace(/\D/g, "")) || 0;
      errR.hidden = true;
      if (!nAl) {
        errR.textContent = "Coloque a média de alunos.";
        errR.hidden = false;
        alunos.focus();
        return;
      }
      // basta um dos dois: WhatsApp (preferido) ou e-mail
      const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ct.email || "");
      if (ct.email && !emailOk) {
        errR.textContent = "E-mail inválido.";
        errR.hidden = false;
        return;
      }
      // WhatsApp e e-mail não são obrigatórios (09/11/2026): o colégio já tem o contato no cadastro.
      // Sem nenhum dos dois, a data é gravada do mesmo jeito; só não sai a mensagem de confirmação.
      const contato = { nome: ct.nome || "", cargo: ct.cargo || "", tel: parseTel(ct.tel), email: ct.email || "" };
      f.contato = contato;
      f.alunos = nAl;
      if (fd) {
        fd.contato = contato;
        fd.alunos = nAl;
      }
      // Só as fotos: grava só o dia das fotos (sem formatura) e marca o colégio como "sem formatura"
      if (sem) {
        try {
          if (ev && ev.data && ev.status !== "recusado") await liberar(it, kind);
          const r = await reservarVarios(it, [["fotos", fd]]);
          const patch = {
            diaFotos: Object.assign(fd, { status: r.status, grupo: r.grupo, pedidoPor: C.me || "" }),
            [K.campo]: null,
            semFormatura: true,
            atualizadoEm: new Date().toISOString()
          };
          if (!it.alunosConfirmados) {
            patch.mediaAlunos = nAl;
            patch.alunosEstimado = true;
          }
          if (ct.novo) patch.contatos = [...(it.contatos || []), contato];
          await FS.updateDoc(FS.doc(db, "instituicoes", it.id), patch);
          if (r.status === "confirmado") await avisarColegioPorEmail(it.id);
          close();
          painelAvisar(
            C,
            it.nome,
            [Object.assign({ kind: "fotos" }, fd)],
            contato,
            nAl,
            r.status === "confirmado" ? "Dia das fotos confirmado ✅" : "Dia segurado. Aguardando a Luciana aprovar."
          );
        } catch (e) {
          dBox.erro(msgErroData(e));
          if (!e.code) console.warn(e);
        }
        return;
      }
      // Sugestão (não obrigatório): lembra o vendedor do dia de medir beca + ensaio
      if (dBox && fd && !fd.data && !avisado) {
        avisado = true;
        dBox.erro("Não esqueça do dia de medir beca e fazer o ensaio! Se ainda não combinou, toque de novo para salvar só a formatura.");
        p.querySelector("button[type=submit]").textContent = "Salvar só a formatura";
        return;
      }
      try {
        if (fd && fd.data && fd.data >= f.data) throw erroAgenda("ordem");
        // formatura extra com o mesmo dia de fotos do colégio: não mexe nele (nem na aprovação que ele já tem)
        if (extra && fd && fot && fot.data === fd.data && fot.status !== "recusado") fd.data = "";
        const pares =
          fd && fd.data
            ? [
                ["fotos", fd],
                [kind, f]
              ]
            : [[kind, f]];
        const r = await reservarVarios(it, pares);
        const patch = {
          [K.campo]: Object.assign(
            f,
            { status: r.status, grupo: r.grupo, pedidoPor: C.me || "" },
            ev && ev.becas ? { becas: ev.becas } : {}
          ),
          atualizadoEm: new Date().toISOString()
        };
        if (fd && fd.data) patch.diaFotos = Object.assign(fd, { status: r.status, grupo: r.grupo, pedidoPor: C.me || "" });
        // alunos: guarda a média (a quantidade certa vem depois, pela lista de alunos); a formatura extra só guarda a dela
        if (!it.alunosConfirmados && !extra) {
          patch.mediaAlunos = nAl;
          patch.alunosEstimado = true;
        }
        if (ct.novo) patch.contatos = [...(it.contatos || []), contato];
        await FS.updateDoc(FS.doc(db, "instituicoes", it.id), patch);
        if (p._salvarBecas) await p._salvarBecas(); // as becas da janela vão junto
        if (r.status === "confirmado") await avisarColegioPorEmail(it.id);
        close();
        const evs = [fd && fd.data ? Object.assign({ kind: "fotos" }, fd) : null, Object.assign({ kind }, f)].filter(Boolean);
        painelAvisar(
          C,
          it.nome,
          evs,
          contato,
          nAl,
          r.status === "confirmado" ? "Datas confirmadas ✅" : "Dias segurados. Aguardando a Luciana aprovar."
        );
      } catch (e) {
        (e.code === "ocupado" && dBox && e.ocupado && fd && e.ocupado.data === fd.data ? dBox : box).erro(msgErroData(e));
        if (!e.code) console.warn(e);
      }
    });
  });
}

export function openPrecos(tipoIni) {
  let tipo = tipoIni || "particular",
    ins = [];
  sheet("Preços mínimos", (p, close) => {
    // um tipo de instituição por vez: troca no seletor e a tabela recarrega
    const tp = sel(
      Object.entries(TIPOS).map(([k, t]) => [k, t.nome]),
      tipo
    );
    p.append(field("Tipo de instituição", tp));
    const corpo = el("div");
    p.append(corpo);
    const montar = () => {
      corpo.textContent = "";
      corpo.append(
        el(
          "p",
          "hint",
          `Valor mínimo de cada kit para ${TIPOS[tipo].nome.toLowerCase()}. Na visita, o vendedor pode colocar um valor mais alto, mas não mais baixo.`
        )
      );
      const atual = precosDo(tipo);
      ins = PRODUTOS_PADRAO.map(x => {
        const i = inp(atual[x.nome] || "", "R$", 12);
        i.inputMode = "decimal";
        i.disabled = !C.isAdmin;
        corpo.append(field(x.nome, i));
        return [x.nome, i];
      });
    };
    tp.onchange = () => {
      tipo = tp.value;
      montar();
    };
    montar();
    const a = actions(close, "Salvar preços");
    if (!C.isAdmin) a.ok.hidden = true;
    p.append(a);
    p.addEventListener("submit", async ev => {
      ev.preventDefault();
      if (!C.isAdmin) return;
      try {
        const novos = Object.fromEntries(ins.map(([n, i]) => [n, U.num(i.value)]));
        await FS.setDoc(FS.doc(db, "config", "app"), { precosInst: { [tipo]: novos } }, { merge: true });
        C.P.precosInst = Object.assign({}, C.P.precosInst, { [tipo]: novos });
        U.toast("Preços mínimos salvos para " + TIPOS[tipo].nome.toLowerCase());
        close();
      } catch (e) {
        C.handleErr(e);
      }
    });
  });
}
