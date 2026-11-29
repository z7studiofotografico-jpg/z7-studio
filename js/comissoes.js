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

// D = { C, resumo, kpis, caixa, nomeDe, todos, meses, somaPeriodo, rodape, redesenhar }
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
      const pagoPer = pagosDe(pagos, k, D.meses) + per.alugPago,
        pagoSempre = pagosDe(pagos, k) + sempre.alugPago;
      return { k, nome: U.first(nomeDe(k)), per, pagoPer, saldo: Math.max(0, sempre.total - pagoSempre), sempre: sempre.total };
    })
    .filter(l => l.per.total || l.saldo || l.pagoPer)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  ultimo = { linhas, pagos, p, nomeP, meses: D.meses, nomeDe, tx, resumo };
  const s = n => (n > 1 ? "s" : "");
  const espera = [];
  if (resumo.aConferir) espera.push(`⏳ ${resumo.aConferir} venda${s(resumo.aConferir)} do PR a conferir`);
  if (resumo.aConferirContrato)
    espera.push(`⏳ ${resumo.aConferirContrato} pagamento${s(resumo.aConferirContrato)} do Aluguel (contrato do colégio) a conferir`);
  if (espera.length) {
    const box = el("section", "vdbox vdalerta");
    box.append(el("h3", null, "⚠️ Ainda não entram na comissão"), el("small", null, "A comissão entra depois que você confere"));
    espera.forEach(t => box.append(el("div", "vdrow", t)));
    corpo.append(box);
  }
  const soma = f => linhas.reduce((t, l) => t + f(l), 0);
  kpis(corpo, [
    ["Comissão no período", moeda(soma(l => l.per.total))],
    ["Pago no período", moeda(soma(l => l.pagoPer)), "ok"],
    ["Saldo a pagar (desde o começo)", moeda(soma(l => l.saldo)), soma(l => l.saldo) ? "late" : ""]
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
    const cel = (t, rot) => {
      const x = el("span", null, t);
      x.dataset.l = rot;
      r.append(x);
    };
    cel(l.nome, "");
    cel(moeda(l.per.pr), "PR");
    cel(moeda(l.per.form), "Formatura");
    cel(moeda(l.per.alug), "Aluguel");
    cel(moeda(l.per.total), "Total no período");
    cel(moeda(l.pagoPer), "Pago no período");
    cel(moeda(l.saldo), "Saldo a pagar");
    r.append(U.mkBtn("💸 Pagar", "btn-sm" + (l.saldo ? " btn-ok" : ""), () => pagar(C, l, pagos, D)));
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
        `${U.fmtDate(x.data)}/${String(x.data).slice(0, 4)} · ${U.first(nomeDe(x.pessoa))} · ${mod}${x.forma ? " · " + x.forma : ""}${x.obs ? " · " + x.obs : ""}`
      ),
      el("b", null, brl(x.valor))
    );
    r.append(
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
      "Como é calculada: PR sobre a venda conferida (porcentagem de cada forma de pagamento, em ⚙️ Ajustes) · Formatura sobre as parcelas pagas no período · Aluguel sobre os pagamentos conferidos do contrato do colégio (a porcentagem do contrato; sem ela, a de cada item nos Ajustes). O saldo a pagar soma desde o começo e desconta tudo o que já foi pago."
    )
  );
  D.rodape();
}

// a janela de pagar a comissão de uma pessoa
function pagar(C, l, pagos, D) {
  sheet(
    `Pagar comissão · ${l.nome}`,
    (p, close) => {
      p.append(
        el(
          "p",
          "hint",
          `No período: PR ${moeda(l.per.pr)} · Formatura ${moeda(l.per.form)} · Aluguel ${moeda(l.per.alug)}. Saldo a pagar (desde o começo): ${moeda(l.saldo)}.`
        )
      );
      const valor = inpReais(l.saldo ? reais(l.saldo) : "", "0,00");
      const data = inp(U.todayStr());
      data.type = "date";
      const mod = sel(MODALIDADES, "tudo");
      const forma = sel(FORMAS, "Pix");
      const obs = inp("", "ex.: comissão de novembro");
      const r1 = el("div", "row2");
      r1.append(field("Valor pago (R$)", valor), field("Data", data));
      const r2 = el("div", "row2");
      r2.append(field("De qual modalidade", mod), field("Forma", forma));
      const err = el("p", "err");
      err.hidden = true;
      p.append(r1, r2, field("Observação", obs), err);
      const a = el("div", "actions");
      a.append(
        U.mkBtn("Cancelar", "", close),
        U.mkBtn("💸 Registrar pagamento", "btn-ok", async () => {
          const v = lerReais(valor.value);
          if (!(v > 0) || !data.value) {
            err.textContent = "Coloque o valor e a data.";
            err.hidden = false;
            return;
          }
          try {
            await C.FS.addDoc(C.FS.collection(C.db, "comissoesPagas"), {
              pessoa: l.k,
              nome: l.nome,
              valor: v,
              data: data.value,
              modalidade: mod.value,
              forma: forma.value,
              obs: obs.value.trim(),
              por: C.me || "",
              criadoEm: new Date().toISOString()
            });
            cachePagos = null;
            U.toast(`Pagamento de ${brl(v)} para ${l.nome} registrado ✅`);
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
