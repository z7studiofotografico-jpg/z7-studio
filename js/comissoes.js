// 💰 Comissões (28/11/2026, tabela para pagar em 29/11/2026, pedido do Adriano): todas as comissões da equipe numa
// tela, por pessoa e por modalidade (PR, Formatura, Aluguel), com o que já foi pago e o saldo, e o botão 💸 Pagar,
// que registra o pagamento da comissão (valor, data, forma, modalidade) em comissoesPagas/{id}.
// PR: sobre a venda conferida · Formatura: sobre as parcelas pagas · Aluguel (Contrato do colégio): sobre os
// pagamentos conferidos, com a porcentagem do contrato (ou item por item). O "Paguei a comissão" do contrato do
// colégio continua valendo e soma como pago no Aluguel.
// Saldo = toda a comissão desde o começo − tudo o que já foi pago (não depende do período escolhido).
import { el, field, inp, inpReais, sel, sheet } from "./ui.js";
import { confirmar } from "./confirmar.js";
import * as U from "./util.js";
import { brl, reais, taxa, lerReais } from "./regras.js";
import { comissaoDe } from "./calc.js";
import { abrirRelatorio } from "./relatorio.js";
import { numerosDe } from "./numeros.js";

const moeda = c => brl(reais(c));
const LINHAS = { pr: ["pr"], form: ["form", "adesao"], alug: ["pct", "contrato", "aluguel"] };
export const MODALIDADES = [
  ["tudo", "Tudo junto"],
  ["pr", "PR"],
  ["form", "Formatura"],
  ["alug", "Aluguel"]
];
const FORMAS = [
  ["Pix", "Pix"],
  ["Dinheiro", "Dinheiro"],
  ["Transferência", "Transferência"],
  ["Outro", "Outro"]
];

// comissão (centavos) de uma pessoa, por modalidade
export function porModalidade(x, tx) {
  const parte = (com, ls) =>
    comissaoDe({ com: Object.fromEntries(Object.entries(com || {}).filter(([k]) => ls.includes(k.split("|")[0]))) }, tx);
  const pr = parte(x && x.com, LINHAS.pr),
    form = parte(x && x.com, LINHAS.form),
    alug = parte(x && x.com, LINHAS.alug);
  return {
    pr: pr.total,
    form: form.total,
    alug: alug.total,
    total: pr.total + form.total + alug.total,
    alugPago: parte(x && x.comPaga, LINHAS.alug).total, // "Paguei a comissão" do contrato do colégio
    semForma: pr.semForma + form.semForma
  };
}
// pagos (centavos) de uma pessoa nos meses dados (sem meses: todos)
export function pagosDe(lista, pessoa, meses) {
  const ms = meses && new Set(meses);
  return (lista || [])
    .filter(p => !p.excluido && p.pessoa === pessoa && (!ms || ms.has(String(p.data).slice(0, 7))))
    .reduce((t, p) => t + Math.round((Number(p.valor) || 0) * 100), 0);
}

let cachePagos = null;
let ultimo = null; // o último cálculo da tela (para o relatório completo)
async function lerPagos(C) {
  if (cachePagos) return cachePagos;
  const { FS, db } = C;
  const s = await FS.getDocs(FS.query(FS.collection(db, "comissoesPagas"), FS.limit(2000)));
  cachePagos = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
  return cachePagos;
}

// D = { C, resumo, kpis, caixa, nomeDe, todos, meses, somaPeriodo, rodape, redesenhar, recalcular }
export async function areaComissoes(corpo, p, nomeP, D) {
  const { C, resumo, kpis, caixa, nomeDe } = D;
  const tx = (l, f) => taxa(C.P, l, f);
  const vend = new Set((C.vendedoresEmails || []).map(e => e.toLowerCase()));
  const nomesVend = new Set(C.vendedores || []);
  const ehVend = k => vend.has(k) || nomesVend.has(k);
  const tudo = D.somaPeriodo(resumo, D.todos);
  let pagos = [];
  try {
    pagos = await lerPagos(C);
  } catch (e) {
    console.warn("[Z7] comissoesPagas", e);
  }
  const pessoas = [...new Set([...Object.keys(p.pessoas || {}), ...Object.keys(tudo.pessoas || {})])].filter(ehVend);
  const linhas = pessoas
    .map(k => {
      const per = porModalidade((p.pessoas || {})[k], tx),
        sempre = porModalidade((tudo.pessoas || {})[k], tx);
      const pagoPer = pagosDe(pagos, k, D.meses) + per.alugPago;
      // (14/12/2026) O que vale para PAGAR conta de C.P.comissaoDesde (antes disso já foi pago por fora) até hoje —
      // parcela com data futura só entra quando vencer. Saldo, "falta pagar" e a divisão por modalidade usam a MESMA
      // base (desde o começo), para o diálogo de Pagar bater com a tabela e o dinheiro não pular de modalidade quando
      // um pagamento de um mês cobre venda de outro mês. Com a lista dos lançamentos a conta é item a item; sem ela
      // (dados antigos), mês a mês. ("no período" fica só nos KPIs e colunas, como informação.)
      const desde = (C.P && C.P.comissaoDesde) || "",
        hoje = U.todayStr();
      const itensK = ((tudo.pessoas || {})[k] || {}).itens || [];
      const modDe = li => (LINHAS.pr.includes(li) ? "pr" : LINHAS.form.includes(li) ? "form" : LINHAS.alug.includes(li) ? "alug" : null);
      // comissão devida por modalidade e o "Paguei a comissão" marcado no contrato do colégio (i[5]), do começo até hoje
      const devMod = { pr: 0, form: 0, alug: 0 };
      const pagoContrato = { pr: 0, form: 0, alug: 0 };
      if (itensK.length) {
        const com = i => Math.round((i[2] * tx(i[0], i[1])) / 100);
        itensK
          .filter(i => i[3] >= desde && i[3] <= hoje)
          .forEach(i => {
            const mod = modDe(i[0]);
            if (!mod) return;
            const c = com(i);
            devMod[mod] += c;
            if (i[5]) pagoContrato[mod] += c;
          });
      } else {
        const ms = D.todos.filter(m => m >= desde.slice(0, 7) && m <= hoje.slice(0, 7));
        const x = porModalidade((D.somaPeriodo(resumo, ms).pessoas || {})[k], tx);
        devMod.pr = x.pr;
        devMod.form = x.form;
        devMod.alug = x.alug;
        pagoContrato.alug = x.alugPago;
      }
      const devido = devMod.pr + devMod.form + devMod.alug;
      // pago por modalidade (desde o começo): lançamentos de comissoesPagas por modalidade + o "Paguei a comissão" do contrato
      const pagoMod = { pr: pagoContrato.pr, form: pagoContrato.form, alug: pagoContrato.alug, tudo: 0 };
      pagos
        .filter(x => !x.excluido && x.pessoa === k && String(x.data) >= desde)
        .forEach(x => {
          const c = Math.round((Number(x.valor) || 0) * 100);
          pagoMod[x.modalidade === "pr" || x.modalidade === "form" || x.modalidade === "alug" ? x.modalidade : "tudo"] += c;
        });
      const pagoSempre = pagoMod.pr + pagoMod.form + pagoMod.alug + pagoMod.tudo;
      const faltaMod = {
        pr: Math.max(0, devMod.pr - pagoMod.pr),
        form: Math.max(0, devMod.form - pagoMod.form),
        alug: Math.max(0, devMod.alug - pagoMod.alug)
      };
      // o que sobrou de uma modalidade paga além do devido, e os pagamentos "tudo junto", abatem o que falta nas
      // outras, para a soma das faltas bater com o saldo (começa pelo Aluguel, depois Formatura, depois PR)
      let sobraTudo = pagoMod.tudo + ["pr", "form", "alug"].reduce((t, m) => t + Math.max(0, pagoMod[m] - devMod[m]), 0);
      ["alug", "form", "pr"].forEach(m => {
        const tira = Math.min(sobraTudo, faltaMod[m]);
        faltaMod[m] -= tira;
        sobraTudo -= tira;
      });
      return {
        k,
        nome: U.first(nomeDe(k)),
        nomeTodo: nomeDe(k),
        per,
        pagoPer,
        pago: pagoSempre,
        devido,
        saldo: Math.max(0, devido - pagoSempre),
        devMod,
        pagoMod,
        faltaMod,
        sempre: sempre.total,
        itensSempre: itensK.filter(i => i[3] >= desde && i[3] <= hoje),
        desde
      };
    })
    .filter(l => l.per.total || l.saldo || l.pagoPer)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  ultimo = { linhas, pagos, p, nomeP, meses: D.meses, nomeDe, tx, resumo };
  const s = n => (n > 1 ? "s" : "");
  const espera = [];
  if (resumo.aConferir) espera.push([`⏳ ${resumo.aConferir} venda${s(resumo.aConferir)} do PR a conferir`, "pr"]);
  if (resumo.aConferirContrato)
    espera.push([
      `⏳ ${resumo.aConferirContrato} pagamento${s(resumo.aConferirContrato)} do Aluguel (contrato do colégio) a conferir`,
      "contrato"
    ]);
  if (espera.length) {
    const box = el("section", "vdbox vdalerta");
    box.append(
      el("h3", null, "⚠️ Ainda não entram na comissão"),
      el("small", null, "A comissão entra depois que você confere — toque para conferir agora")
    );
    const conf = tipo =>
      import("./conferir-vendas.js").then(m => m.abrirConferir(C, tipo, () => D.recalcular && D.recalcular())).catch(e => C.handleErr(e));
    espera.forEach(([t, tipo]) => {
      const r = el("div", "vdrow");
      r.append(
        el("span", null, t),
        U.mkBtn("✔ Conferir ›", "btn-sm btn-ok", () => conf(tipo))
      );
      box.append(r);
    });
    corpo.append(box);
  }
  const soma = f => linhas.reduce((t, l) => t + f(l), 0);
  kpis(corpo, [
    ["Comissão no período", moeda(soma(l => l.per.total))],
    ["Pago no período", moeda(soma(l => l.pagoPer)), "ok"],
    [
      C.P && C.P.comissaoDesde ? `Saldo a pagar (desde ${dBR(C.P.comissaoDesde)})` : "Saldo a pagar (desde o começo)",
      moeda(soma(l => l.saldo)),
      soma(l => l.saldo) ? "late" : ""
    ]
  ]);

  const b = caixa(corpo, "Comissão de cada pessoa", nomeP + " · toque em 💸 Pagar para registrar o pagamento da comissão");
  const tb = el("div", "vdtab cmstab");
  const h = el("div", "vdtr th");
  ["Pessoa", "PR", "Formatura", "Aluguel", "Total no período", "Pago no período", "Saldo a pagar", ""].forEach(t =>
    h.append(el("span", null, t))
  );
  tb.append(h);
  linhas.forEach(l => {
    const r = el("div", "vdtr");
    // (29/11/2026) cada valor abre o que forma aquele valor; o saldo abre o pagamento
    const cel = (t, rot, abre) => {
      const x = el(abre ? "button" : "span", abre ? "cmsval" : null, t);
      x.dataset.l = rot;
      if (abre) {
        x.type = "button";
        x.title = "Ver de onde vem";
        x.onclick = abre;
      }
      r.append(x);
    };
    const itens = ((p.pessoas || {})[l.k] || {}).itens || [];
    const ver = (mod, tit) => () => verItens(l, mod, tit, itens, tx, nomeP);
    cel(l.nome, "");
    cel(moeda(l.per.pr), "PR", l.per.pr ? ver("pr", "PR") : null);
    cel(moeda(l.per.form), "Formatura", l.per.form ? ver("form", "Formatura") : null);
    cel(moeda(l.per.alug), "Aluguel", l.per.alug ? ver("alug", "Aluguel") : null);
    cel(moeda(l.per.total), "Total no período", l.per.total ? ver(null, "Tudo") : null);
    cel(moeda(l.pagoPer), "Pago no período", l.pagoPer ? () => verPagos(l, pagos, D) : null);
    cel(moeda(l.saldo), "Saldo a pagar", l.saldo ? () => pagar(C, l, pagos, D) : null);
    const bs = el("div", "cmsbts");
    bs.append(
      U.mkBtn("💸 Pagar", "btn-sm" + (l.saldo ? " btn-ok" : ""), () => pagar(C, l, pagos, D)),
      U.mkBtn("📄 Extrato", "btn-sm", () => extrato(C, l, pagos, tx))
    );
    r.append(bs);
    tb.append(r);
  });
  if (!linhas.length) tb.append(el("p", "hint", "Sem comissão no período."));
  b.append(tb);
  if (linhas.some(l => l.per.semForma))
    b.append(el("p", "hint", "⚠️ Há venda sem forma de pagamento: a comissão dela só entra depois de preencher a forma."));

  // histórico dos pagamentos de comissão no período
  const hp = pagos
    .filter(x => !x.excluido && D.meses.includes(String(x.data).slice(0, 7)))
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const bh = caixa(
    corpo,
    "Pagamentos de comissão",
    nomeP + " · registrados aqui (o do Aluguel também pode ser marcado no contrato do colégio)"
  );
  const lh = el("div", "comhist");
  if (!hp.length) lh.append(el("p", "hint", "Nenhum pagamento de comissão registrado no período."));
  hp.forEach(x => {
    const r = el("div", "vdrow");
    const mod = (MODALIDADES.find(([k]) => k === x.modalidade) || [, ""])[1];
    r.append(
      el(
        "span",
        null,
        `${U.fmtDiaMes(x.data)}/${String(x.data).slice(0, 4)}${x.criadoEm ? " às " + new Date(x.criadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""} · ${U.first(nomeDe(x.pessoa))} · ${mod}${x.forma ? " · " + x.forma : ""}${x.adiantado ? " · ⏩ adiantado" : ""}${x.obs ? " · " + x.obs : ""}`
      ),
      el("b", null, brl(x.valor))
    );
    r.append(
      U.mkBtn("🖨 Recibo", "btn-sm", () => recibo(x, nomeDe(x.pessoa))),
      U.mkBtn("Desfazer", "btn-sm", async () => {
        if (!(await confirmar("Desfazer este pagamento?", `${brl(x.valor)} para ${U.first(nomeDe(x.pessoa))} volta para o saldo a pagar.`)))
          return;
        try {
          await C.FS.updateDoc(C.FS.doc(C.db, "comissoesPagas", x.id), {
            excluido: true,
            excluidoEm: new Date().toISOString(),
            excluidoPor: C.me || ""
          });
          cachePagos = null;
          U.toast("Pagamento desfeito");
          D.redesenhar();
        } catch (e) {
          C.handleErr(e);
        }
      })
    );
    lh.append(r);
  });
  bh.append(lh);
  corpo.append(
    el(
      "p",
      "hint",
      "Como é calculada: PR sobre a venda conferida (porcentagem de cada forma de pagamento, em ⚙️ Ajustes) · Formatura sobre as parcelas pagas no período · Aluguel sobre os pagamentos conferidos do contrato do colégio (a porcentagem do contrato; sem ela, a de cada item nos Ajustes). O saldo a pagar soma da data de início das comissões (⚙️ Ajustes) até hoje e desconta tudo o que já foi pago; parcela com data no futuro só entra quando a data chegar."
    )
  );
  D.rodape();
}

// a janela de pagar a comissão de uma pessoa
function pagar(C, l, pagos, D) {
  sheet(
    `Pagar comissão · ${l.nome}`,
    (p, close) => {
      // (14/12/2026) mesma base do saldo da tabela — desde o começo até hoje: valor geral, já recebeu e o que falta.
      // Assim o que o diálogo pede bate com o saldo e não paga a mais.
      const geral = l.devido || 0,
        recebido = l.pago || 0,
        faltaTudo = l.saldo || 0;
      const topo = el("div", "kpi kpi-geral");
      topo.append(el("small", null, "Valor geral da comissão (desde o começo)"), el("b", null, moeda(geral)));
      p.append(topo);
      const resumo2 = el("div", "kpis compacto");
      const kpi2 = (t, vlr, cls) => {
        const k = el("div", "kpi" + (cls ? " " + cls : ""));
        k.append(el("small", null, t), el("b", null, moeda(vlr)));
        return k;
      };
      resumo2.append(kpi2("Já recebeu", recebido, recebido ? "ok" : ""), kpi2("Falta pagar", faltaTudo, faltaTudo ? "late" : ""));
      p.append(resumo2);
      p.append(
        el(
          "p",
          "hint",
          "Pague separado por modalidade (pode ser parcial). O campo já vem com o que falta — zere o que não vai pagar agora."
        )
      );
      // uma linha por modalidade com o que falta; sem modalidade (dados antigos), uma linha "Comissão"
      const MODS = [
        ["pr", "🖼️ PR"],
        ["form", "🎓 Formatura"],
        ["alug", "🏫 Aluguel"]
      ].filter(([m]) => (l.devMod && l.devMod[m]) || (l.faltaMod && l.faltaMod[m]));
      const usados = MODS.length ? MODS : [["tudo", "Comissão"]];
      const campos = {};
      usados.forEach(([m, rot]) => {
        const falta = m === "tudo" ? faltaTudo : (l.faltaMod && l.faltaMod[m]) || 0;
        const dev = m === "tudo" ? geral : (l.devMod && l.devMod[m]) || 0;
        const pago = m === "tudo" ? recebido : (l.pagoMod && l.pagoMod[m]) || 0;
        const inp2 = inpReais(falta ? reais(falta) : "", "0,00");
        campos[m] = inp2;
        const box = el("div", "cmspg");
        const cab = el("div", "cmspg-cab");
        cab.append(el("b", null, rot), el("small", "hint", `falta ${moeda(falta)} · de ${moeda(dev)}, já pago ${moeda(pago)}`));
        box.append(cab, field("Pagar agora (R$)", inp2));
        p.append(box);
      });
      const data = inp(U.todayStr());
      data.type = "date";
      const adiant = el("input");
      adiant.type = "checkbox";
      const lAd = el("label", "chk");
      lAd.append(adiant, document.createTextNode(" Pagamento adiantado (anota o dia e a hora que ele recebeu)"));
      const forma = sel(FORMAS, "Pix");
      const obs = inp("", "ex.: comissão de novembro");
      const r1 = el("div", "row2");
      r1.append(field("Data", data), field("Forma", forma));
      const err = el("p", "err");
      err.hidden = true;
      p.append(r1, lAd, field("Observação", obs), err);
      const a = el("div", "actions");
      a.append(
        U.mkBtn("Cancelar", "", close),
        U.mkBtn("💸 Registrar pagamento", "btn-ok", async () => {
          const lancar = usados.map(([m]) => ({ m, v: lerReais(campos[m].value) })).filter(x => x.v > 0);
          if (!lancar.length || !data.value) {
            err.textContent = "Coloque pelo menos um valor e a data.";
            err.hidden = false;
            return;
          }
          try {
            for (const { m, v } of lancar)
              await C.FS.addDoc(C.FS.collection(C.db, "comissoesPagas"), {
                pessoa: l.k,
                nome: l.nome,
                valor: v,
                data: data.value,
                modalidade: m,
                forma: forma.value,
                obs: obs.value.trim(),
                adiantado: adiant.checked,
                por: C.me || "",
                criadoEm: new Date().toISOString()
              });
            cachePagos = null;
            const total = lancar.reduce((t, x) => t + x.v, 0);
            U.toast(
              `${lancar.length > 1 ? lancar.length + " pagamentos" : "Pagamento"} de ${brl(total)} para ${l.nome} registrado${lancar.length > 1 ? "s" : ""} ✅`
            );
            close();
            D.redesenhar();
          } catch (e) {
            C.handleErr(e);
          }
        })
      );
      p.append(a);
    },
    { div: true }
  );
}

// 🖨️ Relatório completo das comissões (29/11/2026): resumo, uma tabela por pessoa (cada modalidade e forma de
// pagamento, com o valor vendido, a porcentagem e a comissão), o saldo e os pagamentos de comissão do período
const NOME_LINHA = {
  pr: "PR",
  form: "Formatura · kits",
  adesao: "Formatura · adesão",
  pct: "Aluguel · % do contrato",
  contrato: "Aluguel · por item",
  aluguel: "Aluguel"
};
// (28/12/2026) a venda do PR mostra o kit vendido (Paspatur, Kit PR ou Kit Completo); sem o kit (resumo antigo), "PR"
export const nomeDoItem = (linha, kit) => kit || NOME_LINHA[linha] || linha;
export function relatorioComissoes() {
  if (!ultimo) throw new Error("abra a aba Comissões primeiro");
  const { linhas, pagos, p, nomeP, meses, nomeDe, tx, resumo } = ultimo;
  const soma = f => linhas.reduce((t, l) => t + f(l), 0);
  const secoes = [
    {
      titulo: "Resumo",
      kpis: [
        ["Comissão no período", moeda(soma(l => l.per.total))],
        ["Pago no período", moeda(soma(l => l.pagoPer))],
        ["Saldo a pagar (desde o começo)", moeda(soma(l => l.saldo))]
      ],
      nota: [
        resumo.aConferir ? `${resumo.aConferir} venda(s) do PR ainda a conferir (fora da comissão)` : "",
        resumo.aConferirContrato ? `${resumo.aConferirContrato} pagamento(s) do Aluguel ainda a conferir (fora da comissão)` : ""
      ]
        .filter(Boolean)
        .join(" · ")
    },
    {
      titulo: "Comissão de cada pessoa",
      tabela: {
        cols: ["Pessoa", "PR", "Formatura", "Aluguel", "Total no período", "Pago no período", "Saldo a pagar"],
        linhas: linhas.map(l => [
          l.nome,
          moeda(l.per.pr),
          moeda(l.per.form),
          moeda(l.per.alug),
          moeda(l.per.total),
          moeda(l.pagoPer),
          moeda(l.saldo)
        ])
      }
    }
  ];
  // detalhe de cada pessoa: de onde vem cada real de comissão
  linhas.forEach(l => {
    const com = ((p.pessoas || {})[l.k] || {}).com || {};
    const det = Object.entries(com)
      .map(([k, base]) => {
        const [linha, forma] = k.split("|");
        const pct = tx(linha, forma);
        return [
          NOME_LINHA[linha] || linha,
          linha === "pct" ? forma + "%" : forma || "—",
          moeda(base),
          pct + "%",
          moeda(Math.round((base * pct) / 100))
        ];
      })
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
    if (det.length)
      secoes.push({
        titulo: `${l.nome} · de onde vem a comissão`,
        nota: `Total no período ${moeda(l.per.total)} · pago no período ${moeda(l.pagoPer)} · saldo a pagar ${moeda(l.saldo)}`,
        tabela: { cols: ["Modalidade", "Forma / item", "Valor que conta", "%", "Comissão"], linhas: det }
      });
  });
  const hp = pagos
    .filter(x => !x.excluido && meses.includes(String(x.data).slice(0, 7)))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  secoes.push({
    titulo: "Pagamentos de comissão no período",
    tabela: {
      cols: ["Data", "Pessoa", "Modalidade", "Forma", "Valor", "Observação"],
      linhas: hp.map(x => [
        String(x.data).split("-").reverse().join("/"),
        U.first(nomeDe(x.pessoa)),
        (MODALIDADES.find(([k]) => k === x.modalidade) || [, ""])[1],
        x.forma || "",
        brl(x.valor),
        x.obs || ""
      ])
    },
    vazio: "Nenhum pagamento de comissão registrado no período."
  });
  secoes.push({
    nota: "PR: sobre a venda conferida (porcentagem de cada forma de pagamento) · Formatura: sobre as parcelas pagas no período · Aluguel: sobre os pagamentos conferidos do contrato do colégio (a porcentagem do contrato; sem ela, a de cada item). O saldo soma desde o começo e desconta tudo o que já foi pago (aqui e o “Paguei a comissão” do contrato do colégio)."
  });
  return { titulo: "Relatório de comissões", subtitulo: nomeP, secoes };
}

// a lista do que forma um valor: cada venda (PR), parcela (Formatura) ou pagamento do contrato (Aluguel), com a
// porcentagem e a comissão de cada um
const MOD_DA_LINHA = { pr: "pr", form: "form", adesao: "form", pct: "alug", contrato: "alug", aluguel: "alug" };
function verItens(l, mod, tit, itens, tx, nomeP) {
  const lst = itens
    .filter(i => !mod || MOD_DA_LINHA[i[0]] === mod)
    .map(([linha, forma, base, data, desc, paga, kit]) => {
      const pct = tx(linha, forma);
      return { linha, forma, base, data, desc, paga, kit, pct, com: Math.round((base * pct) / 100) };
    })
    .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  sheet(
    `${tit} · ${l.nome}`,
    (p, close) => {
      const tot = lst.reduce((t, i) => t + i.com, 0);
      p.append(el("p", "hint", `${nomeP} · ${lst.length} ${lst.length === 1 ? "lançamento" : "lançamentos"} · comissão ${moeda(tot)}`));
      if (!lst.length)
        p.append(el("p", "empty", "Os detalhes aparecem depois do próximo cálculo dos números (de madrugada ou ao abrir o Dashboard)."));
      const tb = el("div", "cmsdet");
      lst.forEach(i => {
        const r = el("div", "cmsdetrow");
        const esq = el("div");
        esq.append(
          el("b", null, i.desc || nomeDoItem(i.linha, i.kit)),
          el(
            "small",
            null,
            [
              String(i.data).split("-").reverse().join("/"),
              nomeDoItem(i.linha, i.kit),
              i.linha === "pct" ? "" : i.forma,
              `${moeda(i.base)} × ${i.pct}%`,
              i.paga ? "✓ comissão já paga no contrato" : ""
            ]
              .filter(Boolean)
              .join(" · ")
          )
        );
        r.append(esq, el("b", "cmscom", moeda(i.com)));
        tb.append(r);
      });
      p.append(tb);
      p.append(U.mkBtn("Fechar", "", close));
    },
    { div: true }
  );
}
// o que já foi pago à pessoa no período (registrado aqui)
function verPagos(l, pagos, D) {
  const lst = pagos
    .filter(x => !x.excluido && x.pessoa === l.k && D.meses.includes(String(x.data).slice(0, 7)))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  sheet(
    `Pago · ${l.nome}`,
    (p, close) => {
      if (l.per.alugPago)
        p.append(el("p", "hint", `Inclui ${moeda(l.per.alugPago)} marcados como pagos no contrato do colégio (Aluguel).`));
      if (!lst.length) p.append(el("p", "empty", "Nenhum pagamento registrado aqui no período."));
      lst.forEach(x => {
        const r = el("div", "cmsdetrow");
        const esq = el("div");
        esq.append(
          el("b", null, String(x.data).split("-").reverse().join("/")),
          el("small", null, [(MODALIDADES.find(([k]) => k === x.modalidade) || [, ""])[1], x.forma, x.obs].filter(Boolean).join(" · "))
        );
        r.append(esq, el("b", "cmscom", brl(x.valor)));
        p.append(r);
      });
      p.append(U.mkBtn("Fechar", "", close));
    },
    { div: true }
  );
}

// 📄 Extrato da pessoa (desde o começo): cada comissão que entrou e cada pagamento, com o saldo correndo.
// Dá para imprimir e mandar pelo WhatsApp
function linhasExtrato(l, pagos, tx) {
  const mov = [];
  l.itensSempre.forEach(([linha, forma, base, data, desc, paga, kit]) => {
    const pct = tx(linha, forma),
      com = Math.round((base * pct) / 100);
    if (!com) return;
    mov.push({ data, txt: `${nomeDoItem(linha, kit)} · ${desc || ""}`.trim(), mais: com });
    if (paga) mov.push({ data, txt: "Comissão paga no contrato do colégio", menos: com });
  });
  pagos
    .filter(x => !x.excluido && x.pessoa === l.k && String(x.data) >= (l.desde || ""))
    .forEach(x =>
      mov.push({
        data: x.data,
        txt: `Pagamento · ${(MODALIDADES.find(([k]) => k === x.modalidade) || [, ""])[1]}${x.forma ? " · " + x.forma : ""}${x.obs ? " · " + x.obs : ""}`,
        menos: Math.round((Number(x.valor) || 0) * 100)
      })
    );
  mov.sort((a, b) => String(a.data).localeCompare(String(b.data)) || (a.mais ? -1 : 1));
  let saldo = 0;
  mov.forEach(m => {
    saldo += (m.mais || 0) - (m.menos || 0);
    m.saldo = saldo;
  });
  return mov;
}
const dBR = d =>
  String(d || "")
    .slice(0, 10)
    .split("-")
    .reverse()
    .join("/");
function extrato(C, l, pagos, tx) {
  const mov = linhasExtrato(l, pagos, tx);
  const saldo = mov.length ? mov[mov.length - 1].saldo : 0;
  sheet(
    `Extrato · ${l.nome}`,
    (p, close) => {
      p.append(
        el(
          "p",
          "hint",
          `${l.desde ? "Desde " + dBR(l.desde) + " (antes disso já foi pago)" : "Desde o começo"} · ${mov.length} movimentos · saldo a pagar ${moeda(Math.max(0, saldo))}`
        )
      );
      const tb = el("div", "cmsdet");
      mov
        .slice()
        .reverse()
        .forEach(m => {
          const r = el("div", "cmsdetrow");
          const esq = el("div");
          esq.append(el("b", null, m.txt), el("small", null, `${dBR(m.data)} · saldo ${moeda(m.saldo)}`));
          r.append(esq, el("b", "cmscom " + (m.mais ? "sobe" : "desce"), (m.mais ? "+ " : "− ") + moeda(m.mais || m.menos)));
          tb.append(r);
        });
      if (!mov.length) tb.append(el("p", "empty", "Sem movimentos ainda."));
      p.append(tb);
      const a = el("div", "actions");
      a.append(
        U.mkBtn("🖨 Imprimir", "", () => {
          close();
          abrirRelatorio(
            {
              titulo: `Extrato de comissões · ${l.nomeTodo}`,
              subtitulo: `Até ${dBR(U.todayStr())} · saldo a pagar ${moeda(Math.max(0, saldo))}`,
              secoes: [
                {
                  tabela: {
                    cols: ["Data", "Movimento", "Entrou", "Pago", "Saldo"],
                    linhas: mov.map(m => [dBR(m.data), m.txt, m.mais ? moeda(m.mais) : "", m.menos ? moeda(m.menos) : "", moeda(m.saldo)])
                  },
                  vazio: "Sem movimentos."
                }
              ]
            },
            C.me
          );
        }),
        U.mkBtn("📲 Mandar no WhatsApp", "", () => whatsExtrato(C, l, mov, saldo)),
        U.mkBtn("Fechar", "", close)
      );
      p.append(a);
    },
    { div: true }
  );
}
// o resumo do extrato numa mensagem de WhatsApp para a pessoa (abre o WhatsApp com o texto pronto; você confere e envia)
function whatsExtrato(C, l, mov, saldo) {
  const pag = mov.filter(m => m.menos && /^Pagamento/.test(m.txt)).slice(-3);
  const txt = [
    `Olá, ${l.nome}! Segue o resumo da sua comissão no Z7 Studio:`,
    ``,
    `No período: PR ${moeda(l.per.pr)} · Formatura ${moeda(l.per.form)} · Aluguel ${moeda(l.per.alug)} = ${moeda(l.per.total)}`,
    pag.length ? `Últimos pagamentos: ${pag.map(m => `${dBR(m.data)} ${moeda(m.menos)}`).join(" · ")}` : "",
    `Saldo a receber hoje: ${moeda(Math.max(0, saldo))}`,
    ``,
    `Qualquer dúvida, é só chamar.`
  ]
    .filter((x, i, a) => x !== "" || a[i - 1] !== "")
    .join("\n");
  const u = (C.usuarios || {})[l.k] || {};
  const n = (numerosDe(u)[0] || "").replace(/\D/g, "");
  window.open(`https://wa.me/${n ? (n.length <= 11 ? "55" + n : n) : ""}?text=${encodeURIComponent(txt)}`, "_blank", "noopener");
}
// 🖨 Recibo de um pagamento de comissão, para a pessoa assinar
function recibo(x, nome) {
  const mod = (MODALIDADES.find(([k]) => k === x.modalidade) || [, ""])[1];
  abrirRelatorio({
    titulo: "Recibo de pagamento de comissão",
    subtitulo: dBR(x.data),
    secoes: [
      {
        nota: `Eu, ${nome}, recebi do Z7 Studio Fotográfico a quantia de ${brl(x.valor)} referente a comissão de vendas (${mod.toLowerCase()})${x.obs ? " — " + x.obs : ""}, paga em ${dBR(x.data)}${x.forma ? " por " + x.forma : ""}.`
      },
      {
        tabela: {
          cols: ["Data", "Pessoa", "Modalidade", "Forma", "Valor"],
          linhas: [[dBR(x.data), nome, mod, x.forma || "", brl(x.valor)]]
        }
      },
      { nota: "\n\n_______________________________________________\n" + nome + "\n\nNilópolis, " + dBR(x.data) }
    ]
  });
}
