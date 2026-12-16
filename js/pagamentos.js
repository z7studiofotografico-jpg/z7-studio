// 💳 Pagamentos (02/12/2026) — tela SÓ do administrador, com tudo de dinheiro num lugar:
//   • Recebimentos: tudo o que entrou (venda antecipada, kit de fotos/PR, contrato do colégio, becas, ensaio),
//     por forma (Boleto, Pix, Cartão, Dinheiro), com busca e filtro. Lido das fontes na hora (não mexe no Dashboard).
//   • Comissões: a MESMA tela de comissões de antes (saiu do Dashboard e veio pra cá).
// A equipe (ex.: Roberto) não entra aqui: a aba é só admin, e os dados sensíveis já são só-admin nas regras do Firebase.
import { periodo as somaPeriodo, descompactarResumo } from "./calc.js";
import { lerFontes } from "./fontes-resumo.js";
import { coletarRecebimentos, resumoPorForma, coletarAReceber, porOrigem } from "./pagamentos-coleta.js";
import { areaComissoes, relatorioComissoes } from "./comissoes.js";
import { rodape } from "./vendas-partes.js";
import { abrirRelatorio, botaoRelatorio } from "./relatorio.js";
import { el, title, sheet } from "./ui.js";
import * as U from "./util.js";
import { brl, reais } from "./regras.js";

let C, FS, db;
let aba = "receb",
  periodo = "mes",
  resumo = null,
  recs = null, // recebimentos já coletados (sessão)
  aReceber = null, // boletos emitidos e em aberto (sessão)
  filtroForma = "tudo",
  busca = "",
  comAtualizando = false, // recalculando as comissões na hora
  comAtualizado = false; // já recalculou nesta sessão (ao abrir a aba)

const $ = id => document.getElementById(id);
const moeda = c => brl(reais(c)); // centavos → R$
const SELO = {
  Boleto: ["pg-boleto", "📄 Boleto"],
  Pix: ["pg-pix", "⚡ Pix"],
  Cartão: ["pg-cartao", "💳 Cartão"],
  Dinheiro: ["pg-dinheiro", "💵 Dinheiro"],
  Outro: ["pg-outro", "• Outro"]
};
const PERIODOS = [
  ["mes", "Este mês"],
  ["passado", "Mês passado"],
  ["ano", "Este ano"],
  ["12m", "Últimos 12 meses"]
];
const ABAS = [
  ["receb", "💵 Recebimentos"],
  ["com", "💰 Comissões"]
];

export function init(ctx) {
  C = ctx;
  FS = ctx.FS;
  db = ctx.db;
}
export function hide() {}

function mesesDoPeriodo() {
  const t = U.todayStr(),
    y = Number(t.slice(0, 4)),
    m = Number(t.slice(5, 7));
  const mm = (yy, mo) => {
    const d = new Date(yy, mo - 1, 1);
    return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}`;
  };
  if (periodo === "mes") return [mm(y, m)];
  if (periodo === "passado") return [mm(y, m - 1)];
  if (periodo === "ano") return Array.from({ length: m }, (_, i) => mm(y, i + 1));
  return Array.from({ length: 12 }, (_, i) => mm(y, m - 11 + i));
}
const nomeDe = k => {
  const u = (C.usuarios || {})[k];
  return u && u.nome ? u.nome : k.includes("@") ? k.split("@")[0] : k;
};
// quadros de número, no padrão do app (sem comparação)
function kpis(corpo, lista) {
  const k = el("div", "kpis");
  lista.forEach(([t, v, cls]) => {
    const c = el("div", "kpi" + (cls ? " " + cls : ""));
    c.append(el("small", null, t), el("b", null, v));
    k.append(c);
  });
  corpo.append(k);
}
function caixa(pai, tit, sub) {
  const b = el("section", "vdbox");
  b.append(el("h3", null, tit));
  if (sub) b.append(el("small", null, sub));
  pai.append(b);
  return b;
}

export async function show(abaInicial) {
  if (abaInicial) aba = abaInicial;
  const v = $("viewPagamentos");
  if (!v) return;
  v.innerHTML = "";
  if (!C.isAdmin) {
    v.append(el("div", "empty", "Esta área é só do administrador."));
    return;
  }
  const head = el("div", "vhead");
  head.append(el("h2", null, "💳 Pagamentos"));
  v.append(head);

  const abas = el("div", "vdareas");
  abas.setAttribute("role", "tablist");
  v.append(abas);
  ABAS.forEach(([k, t]) => {
    const b = el("button", "chip", t);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(aba === k));
    b.onclick = () => {
      aba = k;
      abas.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
      desenhar();
    };
    abas.append(b);
  });

  const chips = el("div", "chips");
  chips.id = "pgChips";
  v.append(chips);
  PERIODOS.forEach(([k, t]) => {
    const b = el("button", "chip", t);
    b.type = "button";
    b.setAttribute("aria-pressed", String(periodo === k));
    b.onclick = () => {
      periodo = k;
      chips.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      desenhar();
    };
    chips.append(b);
  });

  const corpo = el("div");
  corpo.id = "pgCorpo";
  corpo.append(el("div", "empty", "Carregando…"));
  v.append(corpo);

  // carrega o resumo (para a aba Comissões) uma vez
  if (!resumo) {
    try {
      const s = await FS.getDoc(FS.doc(db, "resumos", "dashboard"));
      resumo = s.exists() ? descompactarResumo(s.data()) : null;
    } catch (e) {
      console.warn("[Z7] pagamentos: resumo", e);
    }
  }
  desenhar();
}

function desenhar() {
  const corpo = $("pgCorpo");
  if (!corpo) return;
  corpo.innerHTML = "";
  if (aba === "com") return desenharComissoes(corpo);
  return desenharRecebimentos(corpo);
}

// recalcula o resumo na hora (a comissão conferida aparece sem esperar a atualização de madrugada do Dashboard)
async function atualizarComissoes() {
  if (comAtualizando) return;
  comAtualizando = true;
  try {
    const rg = await import("./resumo-gerar.js");
    // calcula na hora e já mostra o número certo (a comissão conferida aparece); a gravação do resumo é só conveniência
    resumo = await rg.calcularResumo(C);
    comAtualizado = true;
    rg.gravarResumo(C, resumo).catch(e => console.warn("[Z7] gravar resumo", e));
  } catch (e) {
    C.handleErr(e);
  } finally {
    comAtualizando = false;
    if (aba === "com") desenhar();
  }
}

function desenharComissoes(corpo) {
  const topo = el("div", "agact");
  topo.append(botaoRelatorio(relatorioComissoes, () => C.me));
  const bAt = U.mkBtn(comAtualizando ? "🔄 Atualizando…" : "🔄 Atualizar agora", "btn-sm", () => {
    bAt.disabled = true;
    bAt.textContent = "🔄 Atualizando…";
    atualizarComissoes();
  });
  bAt.disabled = comAtualizando;
  topo.append(bAt);
  corpo.append(topo);
  // primeira vez que abre a aba na sessão: recalcula sozinho, pra já mostrar o que foi conferido
  if (!comAtualizado && !comAtualizando) atualizarComissoes();
  if (!resumo) {
    corpo.append(el("p", "hint", comAtualizando ? "Calculando as comissões…" : "Toque em “🔄 Atualizar agora” para calcular."));
    return;
  }
  const nomeP = PERIODOS.find(p => p[0] === periodo)[1];
  const p = somaPeriodo(resumo, mesesDoPeriodo());
  return areaComissoes(corpo, p, nomeP, {
    C,
    resumo,
    kpis,
    caixa,
    nomeDe,
    todos: Object.keys(resumo.meses || {}),
    meses: mesesDoPeriodo(),
    somaPeriodo,
    rodape: () => rodape(corpo, resumo),
    redesenhar: desenhar,
    recalcular: atualizarComissoes
  });
}

async function carregarRecebimentos() {
  const ler = async (c, filtros) =>
    (await FS.getDocs(FS.query(FS.collection(db, c), ...filtros.map(([a, o, vv]) => FS.where(a, o, vv))))).docs.map(d =>
      Object.assign({ id: d.id }, d.data())
    );
  const fontes = await lerFontes(ler, U.todayStr(), Number((C.P || {}).versaoDados) || 0);
  recs = coletarRecebimentos(fontes, U.todayStr());
  aReceber = coletarAReceber(fontes.forms || [], U.todayStr());
}

async function desenharRecebimentos(corpo) {
  const nomeP = PERIODOS.find(p => p[0] === periodo)[1];
  if (!recs) {
    corpo.append(el("div", "empty", "Carregando os recebimentos…"));
    try {
      await carregarRecebimentos();
    } catch (e) {
      corpo.innerHTML = "";
      corpo.append(el("p", "hint", "Não foi possível carregar os recebimentos agora. Verifique a internet e abra de novo."));
      console.warn("[Z7] pagamentos: recebimentos", e);
      return;
    }
    corpo.innerHTML = "";
  }
  const meses = new Set(mesesDoPeriodo());
  const noPeriodo = (recs || []).filter(r => meses.has(r.data.slice(0, 7)));
  const t = resumoPorForma(noPeriodo);

  // Quadros CLICÁVEIS: tocar abre "de onde vem" (filtra por aquela forma). Total mostra todas.
  const kb = el("div", "kpis");
  const quadro = (forma, rotulo, valorC, cls) => {
    const c = el("div", "kpi pg-kpi" + (cls ? " " + cls : "") + (filtroForma === forma ? " sel" : ""));
    c.append(el("small", null, rotulo), el("b", null, moeda(valorC)));
    c.tabIndex = 0;
    c.setAttribute("role", "button");
    const ir = () => {
      filtroForma = forma;
      desenhar();
    };
    c.onclick = ir;
    c.onkeydown = e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        ir();
      }
    };
    kb.append(c);
  };
  quadro("tudo", "Total recebido", t.total, "total");
  quadro("Boleto", "📄 Boleto", t.Boleto);
  quadro("Pix", "⚡ Pix", t.Pix);
  quadro("Cartão", "💳 Cartão", t.Cartão);
  corpo.append(kb);
  if (t.Dinheiro || t.Outro)
    corpo.append(el("p", "hint", `Também: 💵 Dinheiro ${moeda(t.Dinheiro)}${t.Outro ? ` · • Outro ${moeda(t.Outro)}` : ""}`));

  // "De onde vem" — subtotais por origem da seleção atual
  const sel = filtroForma === "tudo" ? noPeriodo : noPeriodo.filter(r => r.grupo === filtroForma);
  const origs = porOrigem(sel);
  if (origs.length) {
    const dv = caixa(corpo, "De onde vem" + (filtroForma === "tudo" ? "" : ` · ${filtroForma}`), null);
    origs.forEach(o => {
      const li = el("div", "pgrow pg-origem");
      li.append(el("b", null, o.origem || "—"), el("b", "pgvalor", moeda(o.valorC)));
      dv.append(li);
    });
  }

  // Boleto: além do recebido, o que foi EMITIDO e está em aberto (venda antecipada vencida não paga)
  if (filtroForma === "Boleto") {
    const ar = aReceber || [];
    const totAR = ar.reduce((s, x) => s + x.valorC, 0);
    const cab = caixa(corpo, "📄 Boletos — emitido × pago", `Pago ${moeda(t.Boleto)} · A receber (em aberto) ${moeda(totAR)}`);
    if (!ar.length) cab.append(el("p", "hint", "Nenhum boleto da venda antecipada vencido em aberto. 🎉"));
    else {
      cab.append(el("p", "hint", `${ar.length} ${ar.length === 1 ? "aluno" : "alunos"} com boleto vencido não pago:`));
      ar.slice(0, 30).forEach(x => {
        const li = el("div", "pgrow");
        const quem = el("div", "pgquem");
        if (x.codigo) quem.append(el("span", "lc-id", x.codigo));
        quem.append(el("b", null, title(x.quem)));
        quem.append(el("small", null, `${x.origem} · ${x.parcelas} parcela(s) em aberto`));
        li.append(el("span", "pgdata", "⚠"), quem, el("span", "pg-selo pg-boleto", "em aberto"), el("b", "pgvalor", moeda(x.valorC)));
        cab.append(li);
      });
      if (ar.length > 30) cab.append(el("p", "hint", `… e mais ${ar.length - 30}.`));
    }
  }

  const b = caixa(corpo, "Pagamentos recebidos", `${nomeP} · ${noPeriodo.length} ${noPeriodo.length === 1 ? "pagamento" : "pagamentos"}`);

  // filtros: forma + busca (numa linha, sem rolar pro lado)
  const fil = el("div", "pgfiltros");
  const grupos = [
    ["tudo", "Todas"],
    ["Boleto", "📄 Boleto"],
    ["Pix", "⚡ Pix"],
    ["Cartão", "💳 Cartão"],
    ["Dinheiro", "💵 Dinheiro"]
  ];
  grupos.forEach(([k, txt]) => {
    const cb = el("button", "chip", txt);
    cb.type = "button";
    cb.setAttribute("aria-pressed", String(filtroForma === k));
    cb.onclick = () => {
      filtroForma = k;
      desenhar();
    };
    fil.append(cb);
  });
  const inp = el("input", "pgbusca");
  inp.type = "search";
  inp.placeholder = "🔎 digite o nome…";
  inp.value = busca;
  inp.oninput = () => {
    busca = inp.value;
    pintarLista();
  };
  fil.append(inp);
  b.append(fil);

  const lista = el("div", "pglista");
  b.append(lista);

  // botão imprimir (no padrão: usa abrirRelatorio)
  const barra = el("div", "actions");
  barra.append(U.mkBtn("🖨 Imprimir o período", "btn-sm", () => imprimir(noPeriodo, nomeP, t)));
  corpo.append(barra);

  const pintarLista = () => {
    lista.innerHTML = "";
    const q = U.chave(busca);
    const vis = noPeriodo.filter(
      r => (filtroForma === "tudo" || r.grupo === filtroForma) && (!q || U.chave(r.quem + " " + r.codigo).includes(q))
    );
    if (!vis.length) {
      lista.append(el("p", "hint", "Nenhum pagamento com esse filtro."));
      return;
    }
    vis.forEach(r => {
      const row = el("div", "pgrow");
      const data = el("span", "pgdata", U.fmtDate(r.data));
      const quem = el("div", "pgquem");
      if (r.codigo) quem.append(el("span", "lc-id", r.codigo));
      quem.append(el("b", null, title(r.quem)));
      quem.append(el("small", null, r.origem));
      const [cls, txt] = SELO[r.grupo] || SELO.Outro;
      const selo = el("button", "pg-selo pg-selo-btn " + cls, txt);
      selo.type = "button";
      selo.title = "Ver detalhes do pagamento";
      selo.setAttribute("aria-label", "Detalhes do pagamento de " + title(r.quem));
      selo.onclick = () => abrirDetalhe(r);
      const val = el("b", "pgvalor", moeda(r.valorC));
      row.append(data, quem, selo, val);
      lista.append(row);
    });
  };
  pintarLista();
}

// ícone de "como entrou": ⚡ automático · ✅ conferido/lançado · 🤝 na mão (retirada/ensaio) · ✍️ incluído à mão
const iconeComo = c => (/autom/i.test(c) ? "⚡" : /conferido|lançado/i.test(c) ? "✅" : /retirada|ensaio/i.test(c) ? "🤝" : "✍️");

// janela com as informações completas do pagamento (abre ao tocar no selo da forma)
function abrirDetalhe(r) {
  sheet(
    "Pagamento",
    (p, close) => {
      const [, selTxt] = SELO[r.grupo] || SELO.Outro;
      const formaTxt = selTxt + (r.forma && r.forma !== "—" && !selTxt.includes(r.forma) ? ` (${r.forma})` : "");
      const comoTxt = `${iconeComo(r.como)} ${r.como || "—"}${r.por ? ` · ${r.por}` : ""}`;
      const linhas = [
        ["Quem", [r.codigo, title(r.quem)].filter(Boolean).join("  ·  ")],
        ["De onde", r.origem + (r.detalhe ? ` · ${r.detalhe}` : "")],
        ["Forma", formaTxt],
        ["Valor", moeda(r.valorC)],
        ["Data", U.fmtDate(r.data)],
        ["Como entrou", comoTxt]
      ];
      if (r.ref) linhas.push(["Comprovante", String(r.ref)]);
      const dl = el("div", "pg-det");
      linhas.forEach(([k, v]) => {
        const linha = el("div", "pg-det-row");
        linha.append(el("span", "pg-det-k", k), el("span", "pg-det-v", v));
        dl.append(linha);
      });
      p.append(dl);
      const bar = el("div", "actions");
      bar.append(U.mkBtn("Fechar", "btn-sm", close));
      p.append(bar);
    },
    { div: true }
  );
}

function imprimir(noPeriodo, nomeP, t) {
  abrirRelatorio(
    {
      titulo: "Recebimentos",
      subtitulo: `${nomeP} · total ${moeda(t.total)} (Boleto ${moeda(t.Boleto)} · Pix ${moeda(t.Pix)} · Cartão ${moeda(t.Cartão)}${t.Dinheiro ? ` · Dinheiro ${moeda(t.Dinheiro)}` : ""})`,
      secoes: [
        {
          tabela: {
            cols: ["Data", "Quem", "Origem", "Forma", "Valor"],
            linhas: noPeriodo.map(r => [
              String(r.data).split("-").reverse().join("/"),
              [r.codigo, r.quem].filter(Boolean).join(" · "),
              r.origem,
              r.forma,
              moeda(r.valorC)
            ])
          },
          vazio: "Nenhum recebimento no período."
        }
      ]
    },
    C.me
  );
}
