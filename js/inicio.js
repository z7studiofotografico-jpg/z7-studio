// Tela inicial: os números de cada cartão (para hoje, atrasados, pedidos), contados sem baixar coleções inteiras.
import * as FS from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  collection,
  query,
  where,
  getCountFromServer,
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { avisoErro } from "./ui.js";
import { cadastroPendente } from "./instituicao-cadastro.js";
import { todayStr, addDays, first } from "./util.js";
const $ = id => document.getElementById(id);
// ctx = o mesmo do app (me, isAdmin, pode, email, aprovador, P, carteira); Funil = módulo do funil (contagem dos leads)
export function criarInicio(ctx, Funil) {
  const db = ctx.db,
    pode = m => ctx.pode(m);
  let repCount = { at: 0, n: null };
  function renderHome() {
    // (29/11/2026, visual clássico) o título diz onde você está; embaixo, o dia e quem está usando
    $("hello").textContent = "Início";
    const dia = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    if ($("helloSub")) $("helloSub").textContent = dia.charAt(0).toUpperCase() + dia.slice(1) + (ctx.me ? " · " + first(ctx.me) : "");
    const { late, today } = Funil.contagem();
    $("tVendas").textContent = ctx.isAdmin ? "Abrir" : "Meu desempenho";
    avisoConferir();
    // lista de nomes dos colégios para o cadastro de alunos (a equipe sem Instituições lê dela): o admin atualiza 1x por dia
    if (ctx.isAdmin && !ctx.verComo)
      try {
        if (localStorage.getItem("z7listaColegios") !== todayStr()) {
          localStorage.setItem("z7listaColegios", todayStr());
          FS.getDocs(query(collection(db, "instituicoes"), FS.limit(2000)))
            .then(s =>
              import("./cadastro-aluno.js").then(m =>
                m.gravarListaColegios(
                  ctx,
                  s.docs.map(d => Object.assign({ id: d.id }, d.data()))
                )
              )
            )
            .catch(e => console.warn("[Z7] lista de colégios", e));
        }
      } catch (_) {}
    // ➕ Cadastrar aluno: abre a tela única (não é uma tela do menu)
    const tc = document.getElementById("tileCadastrar");
    if (tc && !tc.dataset.ligado) {
      tc.dataset.ligado = "1";
      tc.addEventListener("click", ev => {
        ev.preventDefault();
        import("./cadastro-aluno.js").then(m => m.abrirCadastroAluno(ctx)).catch(e => ctx.handleErr(e));
      });
    }
    document.querySelectorAll(".tile[data-mod]").forEach(t => {
      // Produtos e estoque: some enquanto o estoque estiver desligado em Ajustes (11/11/2026: começa no ano que vem)
      t.hidden =
        t.dataset.mod === "cadastrar"
          ? !(ctx.isAdmin || ["becas", "rep", "lf", "formaturas", "colegios"].some(m => pode(m)))
          : !pode(t.dataset.mod) || (t.dataset.mod === "produtos" && !(ctx.P && ctx.P.estoqueLigado === "ligado"));
    });
    $("tFunil").textContent =
      late + today ? `${late + today} para hoje` + (late ? ` · ${late} atrasado${late > 1 ? "s" : ""}` : "") : "Nada pendente hoje ✓";
    // (16/12/2026) baixa muitos docs só para contar os atrasados: janela maior corta leituras do Firebase
    if (Date.now() - repCount.at > 20 * 60000) {
      repCount.at = Date.now();
      // (28/11/2026) o card mostra quantos passaram do prazo (retorno vencido ou 3 dias sem resposta), a bolinha
      // vermelha das etapas da equipe (pr-fases.js); o admin vê a equipe toda, a equipe só os seus
      const abertos = ["SEPARADO", "CONTATADO", "INTERESSADO"];
      const filtros = ctx.isAdmin
        ? [where("etapa", "in", abertos)]
        : [
            ...(pode("rep") ? [] : [where("ano", "==", new Date().getFullYear())]),
            where("respEmail", "==", ctx.email),
            where("etapa", "in", abertos)
          ];
      if (pode("rep") || pode("lf"))
        Promise.all([FS.getDocs(query(collection(db, "repasse"), ...filtros, FS.limit(3000))), import("./pr-fases.js")])
          .then(([s, m]) => {
            const hoje = todayStr();
            repCount.n = s.docs.filter(d => m.atrasadoFase(d.data(), hoje)).length;
            paintRep();
          })
          .catch(e => avisoErro(e, "contar o PR"));
    }
    // pedidos de aluno repetido no PR esperando a decisão do admin
    if (ctx.isAdmin && Date.now() - (repCount.pedAt || 0) > 60000) {
      repCount.pedAt = Date.now();
      getCountFromServer(query(collection(db, "pedidos"), where("status", "==", "pendente")))
        .then(c => {
          repCount.ped = c.data().count;
          paintRep();
        })
        .catch(() => {});
    }
    paintRep();
    contarInst();
    contarAgenda();
    contarFormBecas();
  }
  // Cartões Formaturas e Becas: parcelas atrasadas e devoluções atrasadas
  let fbCount = { at: 0 };
  function contarFormBecas() {
    if (Date.now() - fbCount.at < 15 * 60000) return;
    fbCount.at = Date.now();
    const hoje = todayStr();
    // Parcelas atrasadas = próximo vencimento em aberto (proxVenc) antes de hoje. O admin conta no servidor, sem baixar nada.
    const pinta = n => {
      $("tFormaturas").textContent = n ? `⚠️ ${n} parcela${n > 1 ? "s" : ""} atrasada${n > 1 ? "s" : ""}` : "Abrir";
    };
    if (pode("formaturas")) {
      if (ctx.isAdmin)
        getCountFromServer(query(collection(db, "formandos"), where("proxVenc", ">", ""), where("proxVenc", "<", hoje)))
          .then(c => pinta(c.data().count))
          .catch(e => avisoErro(e, "contar parcelas atrasadas"));
      else
        FS.getDocs(query(collection(db, "formandos"), where("respEmail", "==", ctx.email), FS.limit(2000)))
          .then(s => pinta(s.docs.map(d => d.data()).filter(f => f.proxVenc && f.proxVenc < hoje).length))
          .catch(e => avisoErro(e, "contar parcelas atrasadas"));
    }
    if (pode("becas"))
      FS.getDocs(
        ctx.isAdmin
          ? query(collection(db, "becas"), where("status", "in", ["reservado", "retirado"]), FS.limit(500))
          : ctx.carteira("becas")
      )
        .then(s => {
          const l = s.docs.map(d => d.data()),
            at = l.filter(b => b.status === "retirado" && b.devolucao && b.devolucao < hoje).length,
            ret = l.filter(b => b.status === "reservado" && b.retirada && b.retirada <= addDays(1)).length;
          const p = [];
          if (at) p.push(`⚠️ ${at} devolução${at > 1 ? "ões" : ""} atrasada${at > 1 ? "s" : ""}`);
          if (ret) p.push(`${ret} retirada${ret > 1 ? "s" : ""} hoje/amanhã`);
          $("tBecas").textContent = p.join(" · ") || "Abrir";
        })
        .catch(e => avisoErro(e, "contar as becas"));
  }
  // Cartão do Agendamento: para a Luciana, quantas datas esperam aprovação
  let agCount = { at: 0 };
  function contarAgenda() {
    if (!pode("agenda") && !pode("colegios")) return;
    if (Date.now() - agCount.at < 10 * 60000) return;
    agCount.at = Date.now();
    const eu = ctx.aprovador;
    const falhou = (onde, v) => e => {
      avisoErro(e, onde);
      return v;
    };
    const ens = ctx.isAdmin
      ? FS.getDocs(query(collection(db, "ensaios"), where("data", "==", addDays(1)), FS.limit(100)))
          .then(s => s.docs.map(d => d.data()))
          .catch(falhou("ver os ensaios de amanhã", []))
      : Promise.resolve([]);
    const ana =
      ctx.isAdmin && eu
        ? getCountFromServer(query(collection(db, "ensaios"), where("status", "==", "analisar")))
            .then(c => c.data().count)
            .catch(falhou("contar ensaios para analisar", 0))
        : Promise.resolve(0);
    const prz = Number(ctx.P.prazo) || 15;
    const atr = ctx.isAdmin
      ? FS.getDocs(query(collection(db, "ensaios"), where("data", ">=", addDays(-90)), FS.limit(600)))
          .then(
            s =>
              s.docs
                .map(d => d.data())
                .filter(
                  e =>
                    e.kind !== "pessoal" &&
                    e.status !== "faltou" &&
                    e.status !== "remarcar" &&
                    e.data <= addDays(-prz) &&
                    !(e.entrega && e.entrega.etapa === "Entregue")
                ).length
          )
          .catch(falhou("contar entregas", 0))
      : Promise.resolve(0);
    Promise.all([
      getCountFromServer(query(collection(db, "agenda"), where("status", "==", "pendente")))
        .then(c => c.data().count)
        .catch(falhou("contar datas pendentes", 0)),
      ana,
      ens,
      atr
    ]).then(([n, a, amanha, at]) => {
      const p = [];
      if (eu && n + a) p.push(`${n + a} para analisar`);
      else if (n) p.push(`${n} aguardando a Luciana`);
      const lem = amanha.filter(e => e.status !== "remarcar" && !e.lembrado && e.tel).length;
      if (lem) p.push(`${lem} lembrete${lem > 1 ? "s" : ""} para amanhã`);
      if (at) p.push(`⚠️ ${at} entrega${at > 1 ? "s" : ""} atrasada${at > 1 ? "s" : ""}`);
      $("tAgenda").textContent = p.join(" · ") || "Abrir";
    });
  }
  // Retornos de hoje por tipo de instituição (cartões da tela Instituições e da tela inicial)
  let instCount = { at: 0, por: null };
  function contarInst(force) {
    if (!pode("colegios")) return;
    if (!force && Date.now() - instCount.at < 15 * 60000 && instCount.por) return paintInst();
    instCount.at = Date.now();
    const hj = todayStr();
    (ctx.isAdmin
      ? Promise.all([
          FS.getDocs(query(collection(db, "instituicoes"), where("followup", "<=", hj), FS.limit(500))),
          FS.getDocs(query(collection(db, "instituicoes"), where("formatura.status", "in", ["pendente", "confirmado"]), FS.limit(500)))
        ])
      : FS.getDocs(ctx.carteira("instituicoes")).then(s => {
          const docs = s.docs;
          // colégios da planilha que esta pessoa precisa completar (aviso na tela inicial)
          instCount.cad = docs.filter(d => cadastroPendente(d.data()) && d.data().respEmail === ctx.email).length;
          const f = fn => ({ docs: docs.filter(d => fn(d.data())) });
          return [f(x => x.followup && x.followup <= hj), f(x => x.formatura && ["pendente", "confirmado"].includes(x.formatura.status))];
        })
    )
      .then(([s1, s2]) => {
        const por = {},
          vistos = new Set();
        s1.docs.forEach(d => {
          const x = d.data();
          if (x.etapa !== "FECHADO") {
            por[x.tipo] = (por[x.tipo] || 0) + 1;
            vistos.add(d.id);
          }
        });
        // pendência: formatura sem o dia de medir beca + ensaio
        s2.docs.forEach(d => {
          const x = d.data();
          const df = x.diaFotos;
          if (!vistos.has(d.id) && !(df && df.data && df.status !== "recusado")) por[x.tipo] = (por[x.tipo] || 0) + 1;
        });
        instCount.por = por;
        paintInst();
      })
      .catch(e => avisoErro(e, "contar os retornos das instituições"));
  }
  // (09/12/2026) aviso na frente: dinheiro recebido esperando conferência (a comissão do representante só entra depois)
  async function avisoConferir() {
    if (!ctx.isAdmin || ctx.verComo) return;
    let r;
    try {
      r = (await getDoc(doc(db, "resumos", "dashboard"))).data() || {};
    } catch (_) {
      return;
    }
    const n = (r.aConferir || 0) + (r.aConferirContrato || 0);
    let av = document.getElementById("hConferir");
    if (n && !av) {
      av = document.createElement("a");
      av.id = "hConferir";
      av.className = "notice";
      av.href = "#comissoes";
      document.querySelector("#viewHome .tiles").before(av);
    }
    if (av) {
      av.hidden = !n;
      if (n)
        av.textContent = `⏳ ${n} pagamento${n > 1 ? "s" : ""} recebido${n > 1 ? "s" : ""} esperando você conferir — a comissão do representante só entra depois. Toque aqui pra conferir.`;
    }
  }

  function paintInst() {
    const por = instCount.por || {};
    // aviso para o representante: colégios com o cadastro para completar
    let av = document.getElementById("hCadastro");
    if (instCount.cad && !av) {
      av = document.createElement("a");
      av.id = "hCadastro";
      av.className = "notice";
      av.href = "#inst-publico";
      document.querySelector("#viewHome .tiles").before(av);
    }
    if (av) {
      av.hidden = !instCount.cad;
      av.textContent = `📋 Você tem ${instCount.cad} colégio${instCount.cad > 1 ? "s" : ""} com o cadastro para completar (contato, nº de alunos e endereço). Toque aqui e atualize até completar todos.`;
    }
    document.querySelectorAll(".tile[data-inst]").forEach(t => {
      const n = t.dataset.inst === "superior" ? (por.faculdade || 0) + (por.profissionalizante || 0) : por[t.dataset.inst] || 0;
      t.querySelector(".tile-n").textContent = n ? `${n} para hoje` : "Nada pendente hoje ✓";
    });
    const tot = Object.values(por).reduce((a, b) => a + b, 0),
      tile = document.querySelector('.tile[data-mod="colegios"] .tile-n');
    if (tile) tile.textContent = instCount.por ? (tot ? `${tot} para hoje` : "Nada pendente hoje ✓") : "Abrir";
  }
  function paintRep() {
    const base = repCount.n == null ? "" : repCount.n ? `🔴 ${repCount.n} passaram do prazo` : "Tudo em dia ✓";
    $("tRepasse").textContent = base + (repCount.ped ? ` · 📩 ${repCount.ped} pedido${repCount.ped > 1 ? "s" : ""} de aluno repetido` : "");
  }
  return { renderHome, contarInst };
}
