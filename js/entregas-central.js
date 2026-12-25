// 📤 Central de Entregas (15/12/2026, pedido do Adriano): um lugar só, no Agendamento, para entregar as fotos pelo
// site. Junta os ensaios do estúdio, o PR (Kit PR, Kit Completo e Paspatur), a Formatura (Linha de Frente/Repasse e
// Venda Antecipada) e quem não comprou kit (fotos avulsas). Cada aluno mostra DE ONDE são as fotos, O QUE comprou e
// COMO pagou, para ter certeza do que está enviando. Abas:
//   Para enviar  → vendido e pago, ainda sem fotos no site (ensaios dos últimos 3 meses)
//   Aguardando baixar → o link já foi; ainda não baixou (com os dias que faltam)
//   ⏰ Lembrar    → sai do site em até 3 dias e não baixou
//   Entregues    → baixou, disse "Recebi" ou foi marcada em "Já entregue" (e as que saíram sem baixar)
//   🛒 Avulsas    → não comprou kit: as fotos com marca d'água, ele escolhe e paga cada uma (sem preço até você pôr)
//   📄 Relatório → o período: enviadas, baixadas, pendentes, fotos extras vendidas e quanto entrou
// Leituras do banco: só ao abrir (uma consulta por tipo, sem ficar ouvindo); as entregas vêm do site, sem banco.
import { buscarCodigos, codigoDaEntrega } from "./entrega-codigos.js";
import { el, title, comId, sheet, abrirEmail } from "./ui.js";
import * as U from "./util.js";
import { linhaGenerica } from "./lista-compacta.js";
import { confirmar } from "./confirmar.js";
import { waPelo, quadroEntrega } from "./numeros-celular.js";
import {
  api,
  abrirEntregaSite,
  abrirRelatorio,
  dataBR,
  reais,
  resumoRelatorio,
  relatorioEnxuto,
  msgLembrete,
  tamanho,
  linkFotos
} from "./entrega-site.js";
import { PESSOAS, situacao, statusPessoa, faltamBaixar, temPessoas, rotulo } from "./entrega-pessoas.js";
import { regrasDe, textoRegras, tipoPorKit } from "./entrega-regras.js";
import { kitDe, NOME_KIT } from "./kits.js";
import { quitado, pagasDe, nParcelas } from "./regras.js";
import { sincronizarEntregas } from "./entrega-sync.js";
import { separarSite, contarPeriodo, saiuDaEspera, naMao, marcarEntregue } from "./entregas-contas.js";

export const DIAS_ENSAIOS = 90;
let cacheEnsaios = null;
let cacheCaidos = null; // { em, lista } os caídos do PR e da Formatura, também por 10 minutos
const ROTULO_COL = { ensaios: "📸 Ensaio", repasse: "🖼️ PR", formaturaAlunos: "🎓 Formatura", formandos: "🎓 Formatura" };
const hoje = () => U.todayStr();
const semAcento = s =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const forma = f => (/pix/i.test(f || "") ? "Pix" : /cart/i.test(f || "") ? "cartão" : f || "");

// ——— o que cada aluno é (puro: monta a linha e a explicação) ———
export function itemEnsaio(x, P) {
  const etapa = (x.entrega && x.entrega.etapa) || "Ensaio feito";
  return {
    id: "ensaios/" + x.id,
    col: "ensaios",
    doc: x,
    tipo: "ensaio",
    nome: x.cliente,
    tel: x.tel,
    codigo: x.codigo || "",
    colegio: "",
    selo: "ENSAIO",
    sub: `📸 ${x.tipo || "Ensaio"}${x.local === "externo" ? " (externo)" : ""} · feito em ${dataBR(x.data)}`,
    passo: `${etapa} · ${textoRegras(regrasDe(P, "ensaio"))}`,
    deQue: "do ensaio",
    origem: [
      [
        "De onde são",
        `${x.codigo ? "ID " + x.codigo + ", " : ""}${x.tipo || "Ensaio"}${x.local === "externo" ? " externo" : ""}, feito em ${dataBR(x.data)}${x.hora ? " às " + x.hora : ""}`
      ],
      ["Quais fotos", "as fotos tratadas desse ensaio, em alta (as que ficaram prontas na edição)"],
      ["Etapa da edição", etapa],
      ["Sinal", x.sinalPago ? `pago${x.sinalValor ? " (" + U.money(x.sinalValor) + ")" : ""}` : "não registrado"],
      ["Obs.", x.obs || ""]
    ]
  };
}
export function itemPR(it, col) {
  const k = kitDe(it);
  const ehForm = col === "formaturaAlunos";
  const nomeKit = ehForm ? it.kit || "Formatura" : NOME_KIT[k];
  return {
    id: col + "/" + it.id,
    col,
    doc: it,
    tipo: ehForm ? "formatura" : tipoPorKit(k),
    nome: it.nome,
    tel: it.tel,
    codigo: it.codigo || "",
    colegio: it.escola || "",
    selo: String(nomeKit).toUpperCase(),
    sub: `${ROTULO_COL[col]} · ${it.escola || "sem colégio"}${it.turma ? " · " + it.turma : ""}`,
    passo: `Comprou ${nomeKit}${it.pagoEm ? " · pago em " + dataBR(it.pagoEm) : ""}${it.formaPag ? " no " + forma(it.formaPag) : ""}${it.valor ? " · " + U.money(it.valor) : ""}`,
    deQue: ehForm ? "da formatura" : "do kit",
    origem: [
      [
        "De onde são",
        `fotos do ensaio no colégio ${it.escola || "(colégio não informado)"}${it.turma ? " (turma " + it.turma + ")" : ""}${it.codigo ? ", ID " + it.codigo : ""}`
      ],
      [
        "Quais fotos",
        !ehForm && k === "paspatur"
          ? "as fotos do aluno: o Paspatur não inclui as digitais, então ele escolhe e paga cada uma"
          : "as fotos digitais do aluno (o kit inclui todas), da pasta com o ID dele"
      ],
      [
        "Comprou",
        `${nomeKit}${it.pagoEm ? " em " + dataBR(it.pagoEm) : ""}${it.formaPag ? ", " + forma(it.formaPag) : ""}${it.valor ? ", " + U.money(it.valor) : ""}`
      ],
      ["Quem vendeu", it.resp || ""]
    ]
  };
}
export function itemFormando(f) {
  return {
    id: "formandos/" + f.id,
    col: "formandos",
    doc: f,
    tipo: "formatura",
    nome: f.nome,
    tel: f.tel,
    codigo: f.codigo || "",
    colegio: f.instNome || "",
    selo: "FORMATURA",
    sub: `🎓 Formatura · ${f.instNome || "sem colégio"}${f.serie ? " · " + f.serie : ""}`,
    passo: `${f.kit || "Kit da formatura"} · ${pagasDe(f)}/${nParcelas(f)} parcelas pagas${quitado(f) ? " (quitado)" : ""}`,
    deQue: "da formatura",
    origem: [
      ["De onde são", `fotos da formatura do ${f.instNome || "colégio"}${f.codigo ? ", ID " + f.codigo : ""}`],
      ["Quais fotos", `as fotos digitais do ${f.kit || "kit"} (o kit inclui todas), da pasta com o ID do aluno`],
      ["Pagamento", `${pagasDe(f)} de ${nParcelas(f)} parcelas${quitado(f) ? ", quitado" : ""}`]
    ]
  };
}
export function itemAvulsa(it, col, P) {
  const base = col === "formandos" ? itemFormando(it) : itemPR(it, col);
  return Object.assign(base, {
    id: base.id,
    tipo: "avulsa",
    selo: "NÃO COMPROU",
    sub: `🛒 Não comprou kit · ${base.colegio || "sem colégio"}`,
    passo: `${it.caidoMotivo || it.motivo || "sem motivo anotado"} · ${textoRegras(regrasDe(P, "avulsa"))}`,
    deQue: col === "ensaios" || col === "repasse" ? "do ensaio" : "da formatura",
    origem: [
      base.origem[0],
      ["Quais fotos", "todas as fotos do aluno, com marca d'água: ele escolhe e paga cada uma (sem preço até você colocar; 0 = grátis)"],
      ["Por que não comprou", it.caidoMotivo || it.motivo || ""]
    ]
  });
}
export async function abrirCentral(C, ctx) {
  const { FS, db } = ctx;
  let aba = ctx.aba || "enviar",
    busca = ctx.busca || "",
    origem = "",
    colegio = "",
    periodo = "mes";
  let site = [],
    enviar = [],
    avulsas = null,
    nAvulsas = "…",
    ocultos = {}, // cards escondidos da Central (id → { nome, em, por }); não apaga o cadastro
    carregando = true,
    erroSite = "";
  const pegar = async (col, ...w) => {
    const s = await FS.getDocs(FS.query(FS.collection(db, col), ...w));
    return s.docs.map(d => Object.assign({ id: d.id }, d.data()));
  };
  const gravarEm = (col, id) => patch => FS.updateDoc(FS.doc(db, col, id), patch);
  const noSite = () => new Set(site.filter(h => !h.apagadaEm).map(h => h.ref));
  // esconder/mostrar cards na Central (guardado em config/entregasOcultos; vale nos dois logins). Não apaga nada.
  const refOcultos = () => FS.doc(db, "config", "entregasOcultos");
  async function carregarOcultos() {
    try {
      const s = await FS.getDoc(refOcultos());
      ocultos = (s.exists() && s.data().ids) || {};
    } catch (_) {
      ocultos = {};
    }
  }
  // grava só o card mexido: gravar a lista inteira apagava o que o outro aparelho escondeu
  async function gravarOculto(id, valor) {
    try {
      await FS.setDoc(refOcultos(), { ids: { [id]: valor } }, { merge: true });
    } catch (e) {
      U.toast("Não consegui salvar: " + e.message);
    }
  }
  async function ocultar(id, nome) {
    if (!id) return;
    const o = { nome: nome || "", em: hoje(), por: C.me || "" };
    ocultos = Object.assign({}, ocultos, { [id]: o });
    desenhar();
    gravarOculto(id, o);
  }
  async function restaurar(id) {
    const o = Object.assign({}, ocultos);
    delete o[id];
    ocultos = o;
    desenhar();
    gravarOculto(id, FS.deleteField());
  }
  const btnRemover = i =>
    U.mkBtn("✕ Remover da lista", "btn-off", async () => {
      const ok = await confirmar(
        "Remover da lista?",
        comId(i, title(i.nome || "este aluno")) + " some da Central (dá para restaurar depois). O cadastro da pessoa não é apagado."
      );
      if (ok) ocultar(i.id, i.nome);
    });

  async function carregar() {
    carregando = true;
    desenhar();
    await carregarOcultos();
    try {
      site = (await api(C, { acao: "todas" })).entregas || [];
      erroSite = "";
    } catch (e) {
      erroSite = e.message;
    }
    const lista = [];
    try {
      // (16/12/2026) os ensaios dos últimos 3 meses: uma consulta só quando a Central abre (sem ficar ouvindo),
      // guardada por 10 minutos; a Agenda continua carregando só o último mês
      if (!cacheEnsaios || Date.now() - cacheEnsaios.em > 10 * 60 * 1000)
        cacheEnsaios = {
          em: Date.now(),
          lista: await pegar("ensaios", FS.where("data", ">=", U.addDays(-DIAS_ENSAIOS)), FS.where("data", "<", hoje()))
        };
      cacheEnsaios.lista
        .filter(
          x =>
            x.kind !== "pessoal" &&
            !["cancelado", "remarcar", "faltou"].includes(x.status) &&
            !x.excluido &&
            !(x.entrega && x.entrega.etapa === "Entregue")
        )
        .forEach(x => lista.push(itemEnsaio(x, C.P)));
    } catch (e) {
      (ctx.ensaios() || []).filter(x => !(x.entrega && x.entrega.etapa === "Entregue")).forEach(x => lista.push(itemEnsaio(x, C.P)));
    }
    try {
      for (const col of ["repasse", "formaturaAlunos"])
        (await pegar(col, FS.where("etapa", "==", "PAGO"))).forEach(it => lista.push(itemPR(it, col)));
      (await pegar("formandos", FS.where("status", "==", "ativo")))
        .filter(f => quitado(f) && !f.entregueEm)
        .forEach(f => lista.push(itemFormando(f)));
    } catch (e) {
      C.handleErr(e);
    }
    const ja = noSite();
    enviar = lista.filter(i => !ja.has(i.id) && !(i.doc.entregaSite && i.doc.entregaSite.codigo));
    carregando = false;
    desenhar();
    const lidos = lista.concat((cacheEnsaios ? cacheEnsaios.lista : []).map(x => ({ id: "ensaios/" + x.id, codigo: x.codigo })));
    buscarCodigos(C, FS, db, site, lidos).then(novo => novo && desenhar());
    sincronizarEntregas(C, FS, db, true);
    // o número das Avulsas já aparece ao abrir, contado no servidor; a lista (todos os caídos) só é lida ao tocar na aba
    if (aba === "avulsas" && !avulsas) carregarAvulsas();
    else if (nAvulsas === "…") contarAvulsas();
  }
  async function contarAvulsas() {
    const conta = async (col, campo, v) =>
      (await FS.getCountFromServer(FS.query(FS.collection(db, col), FS.where(campo, "==", v)))).data().count;
    try {
      const caidos = (await conta("repasse", "etapa", "CAÍDO")) + (await conta("formaturaAlunos", "etapa", "CAÍDO"));
      nAvulsas = caidos + (await conta("formandos", "status", "semkit"));
      if (!avulsas) desenhar();
    } catch (e) {} // sem o número a aba continua funcionando
  }
  async function carregarAvulsas() {
    avulsas = [];
    desenhar();
    const l = [];
    try {
      // (23/12/2026) procurava "CAIDO" sem acento e a aba ficava sem os caídos do PR e da Formatura
      if (!cacheCaidos || Date.now() - cacheCaidos.em > 10 * 60 * 1000) {
        const lista = [];
        for (const col of ["repasse", "formaturaAlunos"])
          (await pegar(col, FS.where("etapa", "==", "CAÍDO"))).forEach(it => lista.push([it, col]));
        cacheCaidos = { em: Date.now(), lista };
      }
      cacheCaidos.lista
        .filter(([it]) => !(it.excluido && it.excluido.em)) // com pedido de exclusão não se oferece nada
        .forEach(([it, col]) => l.push(itemAvulsa(it, col, C.P)));
      (await pegar("formandos", FS.where("status", "==", "semkit"))).forEach(f => l.push(itemAvulsa(f, "formandos", C.P)));
    } catch (e) {
      C.handleErr(e);
    }
    const ja = noSite();
    avulsas = l.filter(i => !ja.has(i.id));
    desenhar();
  }

  let corpo, filtros, chips;
  sheet(
    "📤 Central de Entregas",
    (p, close) => {
      p.classList.add("central-entregas");
      p.append(
        el(
          "p",
          "hint",
          "Tudo o que precisa ir para o cliente: ensaios, PR e Formatura. Toque no aluno para ver de onde são as fotos e o que ele comprou, e envie pelo site."
        )
      );
      chips = el("div", "chips central-abas");
      filtros = el("div", "central-filtros");
      corpo = el("div", "central-lista");
      const fim = el("div", "panel-actions");
      const f = el("button", "btn", "Fechar");
      f.type = "button";
      f.onclick = close;
      fim.append(f);
      p.append(quadroEntrega(C), chips, filtros, corpo, fim);
      carregar();
    },
    { div: true, wide: true }
  );

  function itemSite(h) {
    const [col, id] = String(h.ref || "").split("/");
    const baixou = h.baixouTudoEm || h.recebidoEm;
    const falta = Math.round((new Date(h.expira + "T12:00") - new Date(hoje() + "T12:00")) / 864e5);
    const rel = relatorioEnxuto(h);
    const selo = baixou
      ? h.recebidoEm
        ? "RECEBEU"
        : "BAIXOU"
      : naMao(h)
        ? "ENTREGUE"
        : h.apagadaEm
          ? "SAIU SEM BAIXAR"
          : falta <= 3
            ? "LEMBRAR"
            : "AGUARDANDO BAIXAR";
    return {
      id: "site:" + h.codigo,
      col,
      docId: id,
      h,
      nome: h.cliente,
      tel: h.tel,
      codigo: codigoDaEntrega(h),
      colegio: "",
      selo,
      cor: baixou || naMao(h) ? "verde" : h.apagadaEm ? "vermelho" : falta <= 3 ? "amarelo" : "azul",
      sub: `${ROTULO_COL[col] || "📷"} · fotos ${h.tipo || ""} · enviada em ${dataBR(h.criada)}`,
      passo: baixou
        ? resumoRelatorio(rel)
        : naMao(h)
          ? `Marcada como entregue em ${dataBR(h.entregueEm)}${h.apagadaEm ? "" : " · o link vale até " + dataBR(h.expira)}`
          : h.apagadaEm
            ? `Saiu do site em ${dataBR(h.apagadaEm)} sem baixar`
            : `Fica até ${dataBR(h.expira)} (${falta <= 0 ? "último dia" : falta === 1 ? "falta 1 dia" : "faltam " + falta + " dias"}) · ${h.acessos ? "abriu " + h.acessos + "x" : "ainda não abriu"}${resumoRelatorio(rel) ? " · " + resumoRelatorio(rel) : ""}`,
      rel
    };
  }
  async function mudarEntregue(h, sim) {
    try {
      await marcarEntregue(C, h, sim);
    } catch (e) {
      return U.toast("Não consegui marcar: " + e.message);
    }
    U.toast(sim ? "Marcada como entregue ✔ Está na aba Entregues" : "Voltou para Aguardando baixar");
    desenhar();
    await sincronizarEntregas(C, FS, db, true); // o ensaio muda também na Agenda
  }
  function cardSite(i) {
    const h = i.h;
    const e = el("article", "card");
    const info = el("div", "entrega-info");
    const a = el("a", "", linkFotos(h.codigo));
    a.href = linkFotos(h.codigo);
    a.target = "_blank";
    a.rel = "noopener";
    const lk = el("div", "entrega-linha", "Link: ");
    lk.append(a);
    info.append(
      lk,
      el("div", "entrega-senha", "Senha: " + (h.senha || "—")),
      el(
        "div",
        "entrega-linha",
        `${h.nFotos || 0} fotos · ${tamanho(h.bytes || 0)} · ${textoRegras(Object.assign({}, h.regras, { preco: (h.regras || {}).preco ? h.regras.preco / 100 : 0 }))}`
      ),
      el("div", "entrega-linha", resumoRelatorio(i.rel) || "Ainda não escolheu nem baixou")
    );
    PESSOAS.forEach(([q]) => {
      const p = temPessoas(h.pessoas) && h.pessoas[q];
      if (p)
        info.append(
          el(
            "div",
            "entrega-linha",
            `${rotulo(q, i.col === "ensaios")}${p.nome ? " (" + U.first(title(p.nome)) + ")" : ""}: ${statusPessoa(p)}`
          )
        );
    });
    e.append(info);
    const act = el("div", "actions");
    if (!h.apagadaEm)
      act.append(
        U.mkBtn("🌐 Abrir a entrega", "btn-primary", () =>
          abrirEntregaSite(C, {
            ref: h.ref,
            nome: h.cliente,
            tel: h.tel,
            deQue: h.tipo,
            col: i.col,
            lerDoc: async () => {
              if (!i.col || !i.docId) return null;
              const s = await FS.getDoc(FS.doc(db, i.col, i.docId));
              return s.exists() ? Object.assign({ id: s.id || i.docId }, s.data()) : null;
            },
            tipo: "ensaio",
            entrega: {
              codigo: h.codigo,
              senha: h.senha,
              expira: h.expira,
              fotos: h.nFotos || 0,
              bytes: h.bytes || 0,
              regras: Object.assign({}, h.regras, { preco: (h.regras || {}).preco / 100 }),
              relatorio: i.rel
            },
            gravar: patch => (i.col && i.docId ? gravarEm(i.col, i.docId)(patch).catch(() => {}) : Promise.resolve())
          })
        )
      );
    if (!h.apagadaEm && !saiuDaEspera(h))
      faltamBaixar(h).forEach(p =>
        act.append(
          U.mkBtn(
            temPessoas(h.pessoas) ? `📲 Lembrar ${rotulo(p.q, i.col === "ensaios").toLowerCase()}` : "📲 Lembrar no WhatsApp",
            "btn-verde",
            () => {
              const m = msgLembrete({ nome: p.nome, codigo: h.codigo, expira: h.expira, q: p.q, aluno: h.cliente });
              // quem só tem e-mail recebe o lembrete por lá
              const foi =
                !p.tel && p.email
                  ? abrirEmail(p.email, "Lembrete: suas fotos · Z7 Studio Fotográfico", m, U.toast)
                  : waPelo(C, "entrega", p.tel, m);
              if (foi && temPessoas(h.pessoas)) api(C, { acao: "enviado", codigo: h.codigo, q: p.q }).catch(() => {});
            }
          )
        )
      );
    act.append(U.mkBtn("📄 Relatório", "btn-azul", () => abrirRelatorio(h.cliente, i.rel, i.codigo)));
    if (naMao(h) && !h.apagadaEm) act.append(U.mkBtn("Voltar para aguardando", "", () => mudarEntregue(h, false)));
    act.append(btnRemover(i));
    e.append(act);
    return e;
  }
  function cardEnviar(i) {
    const e = el("article", "card");
    const o = el("div", "entrega-origem");
    i.origem.forEach(([r, t]) => {
      if (!t) return;
      const l = el("div", "");
      l.append(el("b", "", r + ": "), document.createTextNode(t));
      o.append(l);
    });
    e.append(o);
    const act = el("div", "actions");
    const [col, id] = i.id.split("/");
    act.append(
      U.mkBtn(i.tipo === "avulsa" ? "🛒 Oferecer as fotos" : "🌐 Enviar as fotos", "btn-primary", () =>
        abrirEntregaSite(C, {
          ref: i.id,
          nome: i.nome,
          tel: i.tel,
          deQue: i.deQue,
          tipo: i.tipo,
          origem: i.origem,
          col,
          doc: i.doc,
          entrega: i.doc.entregaSite,
          antes: i.doc.entregaSiteAntes,
          gravar: gravarEm(col, id),
          aoMandar: async () => {
            await aoMandar(col, id, i.doc);
            carregar();
          }
        })
      )
    );
    act.append(btnRemover(i));
    e.append(act);
    return e;
  }
  async function aoMandar(col, id, d) {
    if (col === "ensaios" && !(d.entrega && d.entrega.etapa === "Entregue")) {
      // (23/12/2026) ligado à Agenda: mandou o link = "Pronto"; vira "Entregue" sozinho quando o cliente baixar tudo
      await FS.updateDoc(FS.doc(db, col, id), { entrega: { etapa: "Pronto", em: hoje(), por: C.me || "" } });
      U.toast("Na Agenda: Pronto. Quando o cliente baixar tudo, vira Entregue sozinho.");
    } else if ((col === "repasse" || col === "formaturaAlunos") && d.etapa === "PAGO") {
      if (await confirmar("Marcar como entregue?", "Mandou o link das fotos. Marcar a venda como entregue?"))
        await FS.updateDoc(FS.doc(db, col, id), {
          etapa: "ENTREGUE",
          entregueEm: hoje(),
          followup: U.addDays(2),
          atualizadoEm: new Date().toISOString()
        });
    } else if (col === "formandos" && !d.entregueEm) {
      if (await confirmar("Marcar como entregue?", "Mandou o link das fotos. Marcar a formatura como entregue?"))
        await FS.updateDoc(FS.doc(db, col, id), { entregueEm: hoje(), atualizadoEm: new Date().toISOString() });
    }
  }

  // enviar fotos avulsas para quem já comprou, uma troca, ou alguém que não está na lista:
  // digita o nome (e o WhatsApp, se tiver) e escolhe as fotos no computador.
  function enviarAvulsaManual() {
    sheet(
      "➕ Enviar fotos avulsas",
      (p, close) => {
        p.append(
          el(
            "p",
            "hint",
            "Para quem já comprou e quer fotos extras, uma troca, ou alguém que não está na lista. Digite o nome (e o WhatsApp, se tiver) e depois escolha as fotos no computador."
          )
        );
        const campo = (rot, ph) => {
          const f = el("label", "field");
          const i = el("input");
          i.placeholder = ph;
          f.append(el("span", "", rot), i);
          p.append(f);
          return i;
        };
        const nome = campo("Nome do cliente", "Ex.: Agatha Souza");
        const tel = campo("WhatsApp (opcional)", "Ex.: 21 99999-0000");
        const a = el("div", "panel-actions");
        const f = el("button", "btn", "Fechar");
        f.type = "button";
        f.onclick = close;
        a.append(
          f,
          U.mkBtn("Continuar →", "btn-primary", () => {
            const n = nome.value.trim();
            if (!n) return U.toast("Digite o nome do cliente");
            close();
            abrirEntregaSite(C, {
              nome: n,
              tel: tel.value.trim(),
              deQue: "",
              tipo: "avulsa",
              gravar: () => Promise.resolve(),
              aoMandar: () => {}
            });
          })
        );
        p.append(a);
      },
      { div: true }
    );
  }
  function barraAvulsaManual() {
    const box = el("div", "central-avulsa-manual");
    box.append(
      el(
        "p",
        "hint",
        "Quer mandar avulsas para quem já comprou (ex.: Agatha), uma troca, ou alguém que não está na lista? Use o botão: digite o nome e escolha as fotos no computador."
      ),
      U.mkBtn("➕ Enviar avulsa para outro aluno", "btn-primary", () => enviarAvulsaManual())
    );
    return box;
  }
  function barraOcultos(n) {
    const box = el("div", "central-ocultos");
    box.append(
      el("span", "hint", n + (n === 1 ? " card removido da lista" : " cards removidos da lista")),
      U.mkBtn("Ver / restaurar", "btn-off", () => abrirOcultos())
    );
    return box;
  }
  function abrirOcultos() {
    sheet(
      "Cards removidos da Central",
      (p, close) => {
        const ids = Object.keys(ocultos);
        if (!ids.length) p.append(el("p", "hint", "Nenhum card removido."));
        p.append(el("p", "hint", "Estes cards foram escondidos da Central. O cadastro de cada um continua no sistema."));
        ids.forEach(id => {
          const o = ocultos[id] || {};
          const linha = el("div", "central-oculto-linha");
          linha.append(
            el("span", "", (o.nome ? title(o.nome) : id) + (o.em ? " · removido em " + o.em : "")),
            U.mkBtn("Restaurar", "btn-verde", () => {
              restaurar(id);
              linha.remove();
            })
          );
          p.append(linha);
        });
        const a = el("div", "panel-actions");
        const f = el("button", "btn", "Fechar");
        f.type = "button";
        f.onclick = close;
        a.append(f);
        p.append(a);
      },
      { div: true }
    );
  }

  function desenhar() {
    if (!corpo) return;
    const ab = separarSite(site, hoje());
    const abas = [
      ["enviar", "Para enviar", enviar.length],
      ["site", "Aguardando baixar", ab.site.length],
      ["avulsas", "🛒 Avulsas", avulsas ? avulsas.length : nAvulsas],
      ["entregues", "Entregues", ab.entregues.length],
      ["lembrar", "⏰ Lembrar", ab.lembrar.length],
      ["relatorio", "📄 Relatório", ""]
    ];
    chips.textContent = "";
    abas.forEach(([k, t, n]) => {
      const b = el("button", "chip", t);
      b.type = "button";
      b.setAttribute("aria-pressed", String(aba === k));
      if (n !== "") b.append(el("span", "n", String(n)));
      b.onclick = () => {
        aba = k;
        if (k === "avulsas" && !avulsas) carregarAvulsas();
        desenhar();
      };
      chips.append(b);
    });
    corpo.textContent = "";
    filtros.textContent = "";
    if (erroSite) corpo.append(el("p", "aviso-erro", "Não consegui falar com o site: " + erroSite));
    if (carregando) return corpo.append(el("p", "hint", "Carregando as entregas…"));
    if (aba === "relatorio") return relatorio();
    const itens =
      aba === "enviar"
        ? enviar
        : aba === "avulsas"
          ? avulsas || []
          : (aba === "site" ? ab.site : aba === "lembrar" ? ab.lembrar : ab.entregues).map(itemSite);
    // filtros no padrão: origem e colégio, com a busca "digite o nome" embaixo
    const sOrig = el("select");
    sOrig.setAttribute("aria-label", "Origem das fotos");
    [
      ["", "Todas as origens"],
      ["ensaio", "📸 Ensaios"],
      ["pr", "🖼️ PR"],
      ["formatura", "🎓 Formatura"]
    ].forEach(([v, t]) => {
      const o = el("option", "", t);
      o.value = v;
      o.selected = v === origem;
      sOrig.append(o);
    });
    const origemDe = i => (i.col === "ensaios" ? "ensaio" : i.col === "repasse" ? "pr" : "formatura");
    const cols = [...new Set(itens.map(i => i.colegio).filter(Boolean))].sort();
    const sCol = el("select");
    sCol.setAttribute("aria-label", "Colégio");
    [["", "Todos os colégios"], ...cols.map(c => [c, c])].forEach(([v, t]) => {
      const o = el("option", "", t);
      o.value = v;
      o.selected = v === colegio;
      sCol.append(o);
    });
    const bq = el("input");
    bq.placeholder = "🔎 Buscar o aluno pelo nome ou ID";
    bq.value = busca;
    bq.setAttribute("aria-label", "Buscar pelo nome");
    filtros.append(sOrig, bq, sCol);
    sOrig.onchange = () => {
      origem = sOrig.value;
      desenhar();
    };
    sCol.onchange = () => {
      colegio = sCol.value;
      desenhar();
    };
    const lista = el("div", "lc-lista");
    const pintar = () => {
      lista.textContent = "";
      const q = semAcento(bq.value);
      const vis = itens.filter(
        i =>
          !ocultos[i.id] &&
          (!origem || origemDe(i) === origem) &&
          (!colegio || i.colegio === colegio) &&
          (!q || semAcento(i.nome + " " + i.codigo).includes(q))
      );
      if (!vis.length)
        lista.append(
          el(
            "div",
            "empty",
            aba === "avulsas" && !avulsas.length && avulsas
              ? "Ninguém sem kit agora ✓"
              : aba === "enviar"
                ? "Nada para enviar agora ✓"
                : "Nenhuma entrega aqui"
          )
        );
      vis.forEach(i =>
        lista.append(
          linhaGenerica({
            id: i.id,
            cor: i.cor || (i.tipo === "avulsa" ? "amarelo" : "cinza"),
            idAluno: i.codigo,
            titulo: title(i.nome || ""),
            sub: i.sub,
            passo: i.passo,
            selo: i.selo,
            acao: i.h && !i.h.apagadaEm && !saiuDaEspera(i.h) && U.mkBtn("Já entregue", "btn-ok", () => mudarEntregue(i.h, true)),
            card: () => (i.h ? cardSite(i) : cardEnviar(i))
          })
        )
      );
    };
    bq.oninput = () => {
      busca = bq.value;
      pintar();
    };
    pintar();
    const nOcultos = Object.keys(ocultos).length;
    if (nOcultos) corpo.append(barraOcultos(nOcultos));
    if (aba === "avulsas") corpo.append(barraAvulsaManual());
    corpo.append(lista);
  }

  function relatorio() {
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    const ini = (y, m) => `${y}-${pad(m + 1)}-01`;
    const PER = {
      mes: ["Este mês", ini(d.getFullYear(), d.getMonth()), hoje()],
      passado: [
        "Mês passado",
        ini(d.getMonth() ? d.getFullYear() : d.getFullYear() - 1, (d.getMonth() + 11) % 12),
        U.addDays(-d.getDate())
      ],
      d90: ["Últimos 90 dias", U.addDays(-90), hoje()],
      tudo: ["Tudo (6 meses)", U.addDays(-180), hoje()]
    };
    const s = el("select");
    s.setAttribute("aria-label", "Período");
    Object.entries(PER).forEach(([k, [t]]) => {
      const o = el("option", "", t);
      o.value = k;
      o.selected = k === periodo;
      s.append(o);
    });
    s.onchange = () => {
      periodo = s.value;
      desenhar();
    };
    filtros.append(s);
    const [, de, ate] = PER[periodo];
    const r = contarPeriodo(site, de, ate);
    const kpis = el("div", "stats central-kpis");
    [
      ["Enviadas", r.enviadas],
      ["Baixaram", r.baixaram],
      ["Marcadas como entregues", r.naMao],
      ["Aguardando baixar", r.pendentes],
      ["Saíram sem baixar", r.perdidas],
      ["Fotos extras", r.fotosExtras],
      ["Extras vendidas", reais(r.valorExtras)]
    ].forEach(([t, v]) => {
      const k = el("div", "kpi");
      k.append(el("b", "", String(v)), el("small", "", t));
      kpis.append(k);
    });
    corpo.append(kpis);
    if (r.valorExtras) corpo.append(el("p", "hint", `Pix ${reais(r.pix)} · cartão ${reais(r.cartao)}`));
    const t = el("table", "central-tabela");
    const cab = el("tr");
    const COLS = [
      "Enviada",
      "Código",
      "Cliente",
      "Origem",
      "Fotos",
      "Escolheu",
      "Comprou",
      "Baixou",
      ...PESSOAS.map(p => p[1]),
      "Situação"
    ];
    COLS.forEach(x => cab.append(el("th", "", x)));
    t.append(cab);
    const linhas = [COLS.join("\t")];
    r.lista.forEach(h => {
      const col = String(h.ref || "").split("/")[0];
      const comp = (h.compras || []).reduce((a, c) => [a[0] + (c.fotos || []).length, a[1] + (c.valor || 0) / 100], [0, 0]);
      const sit = h.recebidoEm
        ? "Recebeu"
        : h.baixouTudoEm
          ? "Baixou"
          : naMao(h)
            ? "Marcada como entregue"
            : h.apagadaEm
              ? "Saiu sem baixar"
              : "Aguardando baixar, até " + dataBR(h.expira);
      const cel = [
        dataBR(h.criada).slice(0, 5),
        codigoDaEntrega(h) || "—",
        title(h.cliente || ""),
        (ROTULO_COL[col] || "") + " " + (h.tipo || ""),
        String(h.nFotos || 0),
        String((h.escolhidas || []).length || "—"),
        comp[0] ? `${comp[0]} (${reais(comp[1])})` : "—",
        String((h.baixadas || []).length),
        // entrega de antes do pai e mãe: só o cliente recebeu
        ...PESSOAS.map(([q]) =>
          temPessoas(h.pessoas) ? situacao(h.pessoas[q]) : q === "aluno" ? situacao(Object.assign({ enviadoEm: h.criada }, h)) : "—"
        ),
        sit
      ];
      const tr = el("tr");
      cel.forEach(c => tr.append(el("td", "", c)));
      t.append(tr);
      linhas.push(cel.join("\t"));
    });
    const caixa = el("div", "central-tabela-caixa");
    caixa.append(t);
    corpo.append(r.lista.length ? caixa : el("div", "empty", "Nenhuma entrega nesse período"));
    const act = el("div", "actions");
    act.append(
      U.mkBtn("🖨 Imprimir", "btn-azul", () => {
        const w = window.open("", "_blank");
        if (!w) return U.toast("Libere as janelas do navegador para imprimir");
        w.document.write(
          `<html><head><meta charset="utf-8"><title>Relatório de entregas</title><style>body{font-family:sans-serif;padding:16px}table{border-collapse:collapse;width:100%;font-size:12px}td,th{border:1px solid #ccc;padding:4px 6px;text-align:left}</style></head><body><h2>Relatório de entregas · ${PER[periodo][0]}</h2><p>Enviadas ${r.enviadas} · Baixaram ${r.baixaram} · Marcadas como entregues ${r.naMao} · Aguardando baixar ${r.pendentes} · Saíram sem baixar ${r.perdidas} · Fotos extras ${r.fotosExtras} (${reais(r.valorExtras)})</p>${t.outerHTML}</body></html>`
        );
        w.document.close();
        w.print();
      }),
      U.mkBtn("📋 Copiar", "", () =>
        navigator.clipboard
          .writeText(linhas.join("\n"))
          .then(() => U.toast("Copiado (cola na planilha)"))
          .catch(() => U.toast("Não deu para copiar"))
      )
    );
    corpo.append(act);
  }
}
