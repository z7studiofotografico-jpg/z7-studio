// Dashboard → 📈 Histórico (só admin): os resumos de cada ano (planilhas "PERCENTUAL PR"), com gráficos.
// Fica guardado em resumos/historico = { anos: { "2021": { ano, colegios: [...], atualizadoEm } }, importadoEm, importadoPor }
// (resumos: só o admin lê e grava). As contas estão em historico-dados.js.
import { el, sheet, field, botoes, carregarLib, title } from "./ui.js";
import * as U from "./util.js";
import { brl, reais } from "./regras.js";
import { lerPercentual, anoDaPlanilha, resumoDoAno, colegiosNosAnos, destaques } from "./historico-dados.js";

const AZUL = "#b3202a", // (29/11/2026) gráficos no vermelho do Z7; o nome ficou AZUL para não mexer no resto
  GRAFITE = "#3f4652",
  VERDE = "#1f7a4d",
  LARANJA = "#d97706";
const moeda = c => brl(reais(c || 0));
const pc = v => Math.round((v || 0) * 100) + "%";
let anoSel = null;

// D = { C, caixa, canvas, tabela, lista, registrar(chart) } (peças do Dashboard)
export async function areaHistorico(corpo, D) {
  const { C } = D;
  if (!C.isAdmin) return;
  const topo = el("div", "agact");
  topo.append(U.mkBtn("📥 Importar planilhas PERCENTUAL", "btn-sm btn-primary", () => importar(D, () => areaDeNovo(corpo, D))));
  corpo.append(topo);
  const espera = el("p", "hint", "Carregando o histórico…");
  corpo.append(espera);
  let hs = [];
  try {
    const s = await C.FS.getDoc(C.FS.doc(C.db, "resumos", "historico"));
    hs = Object.values((s.exists() && s.data().anos) || {})
      .filter(h => h && h.ano && Array.isArray(h.colegios))
      .sort((a, b) => a.ano - b.ano);
  } catch (e) {
    espera.textContent = "Não foi possível ler o histórico agora.";
    console.warn("[Z7] histórico", e);
    return;
  }
  if (!corpo.isConnected) return; // trocou de aba enquanto carregava
  espera.remove();
  if (!hs.length) {
    corpo.append(
      el(
        "div",
        "empty",
        "Nenhum ano no histórico ainda. Toque em “📥 Importar planilhas PERCENTUAL” e escolha as planilhas de cada ano (ex.: “2021 - PERCENTUAL PR.xlsx”)."
      )
    );
    return;
  }
  desenhar(corpo, D, hs);
}
function areaDeNovo(corpo, D) {
  D.limpar();
  corpo.innerHTML = "";
  areaHistorico(corpo, D);
}

function desenhar(corpo, D, hs) {
  const { caixa, tabela } = D;
  const rs = hs.map(resumoDoAno);
  const ult = hs[hs.length - 1];
  // 1) os anos lado a lado
  const b1 = caixa(corpo, "Ano a ano", "PR + formatura · conversão = vendas ÷ alunos fotografados");
  tabela(
    b1,
    ["Ano", "Alunos", "Vendas", "Conversão", "Faturamento", "Ticket", "R$ por aluno", "PR", "Formatura"],
    rs.map((r, i) => [
      String(r.ano) + (hs[i].atualizadoEm && i === hs.length - 1 ? ` (até ${U.fmtDate(hs[i].atualizadoEm)})` : ""),
      r.geral.alunos,
      r.geral.vendas,
      pc(r.geral.conversao),
      moeda(r.geral.total),
      moeda(r.geral.ticket),
      moeda(r.geral.porAluno),
      moeda(r.pr.total),
      moeda(r.formatura.total)
    ])
  );
  const anos = rs.map(r => String(r.ano));
  // 2) faturamento por ano (PR × formatura)
  grafico(D, caixa(corpo, "Faturamento por ano", "PR × formatura, em R$"), {
    type: "bar",
    data: {
      labels: anos,
      datasets: [
        { label: "PR", data: rs.map(r => reais(r.pr.total)), backgroundColor: AZUL, borderRadius: 4 },
        { label: "Formatura", data: rs.map(r => reais(r.formatura.total)), backgroundColor: GRAFITE, borderRadius: 4 }
      ]
    },
    options: {
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: { stacked: true, beginAtZero: true, ticks: { callback: v => "R$ " + v.toLocaleString("pt-BR") } }
      }
    },
    dinheiro: true
  });
  // 3) conversão por ano
  grafico(D, caixa(corpo, "Conversão por ano", "% dos alunos fotografados que compraram"), {
    type: "line",
    data: {
      labels: anos,
      datasets: [
        {
          label: "Geral",
          data: rs.map(r => Math.round(r.geral.conversao * 100)),
          borderColor: VERDE,
          backgroundColor: VERDE,
          tension: 0.25
        },
        {
          label: "PR",
          data: rs.map(r => (r.pr.alunos ? Math.round(r.pr.conversao * 100) : null)),
          borderColor: AZUL,
          backgroundColor: AZUL,
          tension: 0.25
        },
        {
          label: "Formatura",
          data: rs.map(r => (r.formatura.alunos ? Math.round(r.formatura.conversao * 100) : null)),
          borderColor: GRAFITE,
          backgroundColor: GRAFITE,
          tension: 0.25
        }
      ]
    },
    options: { scales: { y: { beginAtZero: true, ticks: { callback: v => v + "%" } } } },
    sufixo: "%"
  });
  // 4) forma de pagamento por ano (% do faturamento)
  const fp = (r, k) => (r.geral.total ? Math.round((r.geral[k] / r.geral.total) * 100) : 0);
  grafico(D, caixa(corpo, "Forma de pagamento por ano", "% do faturamento"), {
    type: "bar",
    data: {
      labels: anos,
      datasets: [
        { label: "Cartão", data: rs.map(r => fp(r, "cartao")), backgroundColor: AZUL },
        { label: "Boleto", data: rs.map(r => fp(r, "boleto")), backgroundColor: LARANJA },
        { label: "Dinheiro/Pix", data: rs.map(r => fp(r, "dinheiro")), backgroundColor: VERDE }
      ]
    },
    options: {
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, max: 100, ticks: { callback: v => v + "%" } } }
    },
    sufixo: "%"
  });
  // 5) o mesmo colégio em vários anos (PR): um cartão por colégio, um quadrinho colorido por ano
  const rep = colegiosNosAnos(hs);
  if (rep.length) {
    const b5 = caixa(
      corpo,
      "O mesmo colégio em vários anos (PR)",
      "Cada quadrinho é um ano: a % de alunos que comprou e quantos compraram de quantos foram fotografados."
    );
    b5.append(legendaConv());
    rep
      .map(x => ({ x, ult: Math.max(...Object.keys(x.anos).map(Number)) }))
      .sort((a, b) => b.ult - a.ult || a.x.nome.localeCompare(b.x.nome, "pt-BR"))
      .forEach(({ x }) => b5.append(cartaoColegio(x, anos)));
  }
  // 6) um ano em detalhe
  if (!anoSel || !hs.some(h => h.ano === anoSel)) anoSel = ult.ano;
  const chips = el("div", "chips");
  hs.forEach(h => {
    const b = el("button", "chip", String(h.ano));
    b.type = "button";
    b.setAttribute("aria-pressed", String(h.ano === anoSel));
    b.onclick = () => {
      anoSel = h.ano;
      corpo.innerHTML = "";
      D.limpar();
      desenhar(corpo, D, hs);
      document.getElementById("histAno") && document.getElementById("histAno").scrollIntoView({ block: "start" });
    };
    chips.append(b);
  });
  const tit = el("h3", "grp", "Um ano em detalhe");
  tit.id = "histAno";
  corpo.append(tit, chips);
  const h = hs.find(x => x.ano === anoSel),
    ant = hs.filter(x => x.ano < anoSel).pop();
  const b6 = caixa(
    corpo,
    `${anoSel} · destaques`,
    h.atualizadoEm ? "planilha atualizada em " + U.fmtDate(h.atualizadoEm) + "/" + h.atualizadoEm.slice(0, 4) : ""
  );
  D.lista(
    b6,
    destaques(h, ant).map(t => [t, ""]),
    "Sem destaques."
  );
  const ord = h.colegios.filter(c => c.alunos).sort((a, b) => b.vendas / b.alunos - a.vendas / a.alunos);
  grafico(D, caixa(corpo, `${anoSel} · conversão por colégio`, "azul = PR · cinza = formatura"), {
    type: "bar",
    altura: Math.max(240, ord.length * 26),
    data: {
      labels: ord.map(c => c.nome.slice(0, 32)),
      datasets: [
        {
          data: ord.map(c => Math.round((c.vendas / c.alunos) * 100)),
          backgroundColor: ord.map(c => (c.tipo === "pr" ? AZUL : GRAFITE)),
          borderRadius: 4
        }
      ]
    },
    options: {
      indexAxis: "y",
      plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, max: 100, ticks: { callback: v => v + "%" } }, y: { grid: { display: false } } }
    },
    sufixo: "%"
  });
  const b7 = caixa(corpo, `${anoSel} · colégios`, "do que mais converteu ao que menos converteu");
  b7.append(legendaConv(true));
  ord.forEach(c => b7.append(cartaoDoAno(c)));
}

// "C.E SANTO ANTONIO (N.IGUAÇU)" → "C.E Santo Antonio (N.Iguaçu)": siglas (C.E, CIEP, GET, II) ficam em maiúsculas
const nomeBonito = n =>
  String(n || "")
    .split(" ")
    .map(w => (/^(CIEP|GET|[IVX]+|[A-Z]\.[A-Z.]*|[A-Z]\.?)$/.test(w) ? w : title(w)))
    .join(" ")
    .replace(/^(\S+)/, m => m.charAt(0).toUpperCase() + m.slice(1));
// Faixas de conversão (cores do quadrinho)
const faixa = v => (Math.round(v * 100) >= 30 ? "boa" : Math.round(v * 100) >= 20 ? "media" : "baixa"); // pela % mostrada
function legendaConv(semVazio) {
  const l = el("div", "hleg");
  [
    ["boa", "30% ou mais"],
    ["media", "20% a 29%"],
    ["baixa", "abaixo de 20%"],
    ["vazio", "não fotografamos"]
  ]
    .filter(([k]) => !(semVazio && k === "vazio"))
    .forEach(([k, t]) => {
      const i = el("span", "hleg-i");
      i.append(el("i", "hq-" + k), document.createTextNode(t));
      l.append(i);
    });
  return l;
}
function cartaoColegio(x, anos) {
  const c = el("div", "hcol");
  const feitos = anos.filter(a => x.anos[a]);
  const conv = a => x.anos[a].vendas / (x.anos[a].alunos || 1);
  const topo = el("div", "hcol-topo");
  topo.append(el("b", null, nomeBonito(x.nome)));
  if (feitos.length > 1) {
    const [a0, a1] = [feitos[0], feitos[feitos.length - 1]];
    const d = Math.round((conv(a1) - conv(a0)) * 100);
    const t = d >= 3 ? ["sobe", `↗ subiu ${d} pontos`] : d <= -3 ? ["desce", `↘ caiu ${-d} pontos`] : ["igual", "→ estável"];
    const tag = el("span", "hcol-tend " + t[0], t[1]);
    tag.title = `de ${a0} (${pc(conv(a0))}) a ${a1} (${pc(conv(a1))})`;
    topo.append(tag);
  }
  c.append(topo);
  const g = el("div", "hcol-anos");
  g.style.gridTemplateColumns = `repeat(${anos.length}, minmax(0, 1fr))`;
  anos.forEach(a => {
    const v = x.anos[a];
    const q = el("div", "hq hq-" + (v ? faixa(conv(a)) : "vazio"));
    q.append(el("small", null, a));
    q.append(el("strong", null, v ? pc(conv(a)) : "—"));
    q.append(el("small", null, v ? `${v.vendas} de ${v.alunos}` : ""));
    if (v) q.title = `${a}: ${v.vendas} compraram de ${v.alunos} alunos · ${moeda(v.total)}`;
    g.append(q);
  });
  c.append(g);
  return c;
}

// Um colégio no ano: conversão em destaque (com a cor da faixa) e os números ao lado
function cartaoDoAno(c) {
  const k = el("div", "hcol");
  const topo = el("div", "hcol-topo");
  topo.append(el("b", null, nomeBonito(c.nome)));
  topo.append(
    el(
      "span",
      "hcol-tend " + (c.tipo === "pr" ? "pr" : "form"),
      c.tipo === "pr" ? "PR" : "Formatura" + (c.turma ? " · turma " + c.turma : "")
    )
  );
  k.append(topo);
  const g = el("div", "hcol-num");
  const q = (cls, rot, val, sub) => {
    const d = el("div", "hq " + cls);
    d.append(el("small", null, rot), el("strong", null, val));
    if (sub) d.append(el("small", null, sub));
    g.append(d);
  };
  const conv = c.vendas / c.alunos;
  q("hq-" + faixa(conv), "Conversão", pc(conv), `${c.vendas} de ${c.alunos}`);
  q("hq-vazio", "Total", moeda(c.total));
  q("hq-vazio", "Ticket", c.vendas ? moeda(Math.round(c.total / c.vendas)) : "—");
  q("hq-vazio", "Por aluno", moeda(Math.round(c.total / c.alunos)));
  k.append(g);
  const obs = [
    c.devolucoes ? `↩️ ${c.devolucoes} devolução${c.devolucoes > 1 ? "ões" : ""}` : "",
    c.beca ? "👘 beca " + moeda(c.beca) : "",
    c.obs
      ? "📝 " +
        c.obs
          .replace(/^([\d.,]+)\s+DEVENDO/i, "R$ $1 devendo")
          .toLowerCase()
          .replace(/^r\$/, "R$")
      : ""
  ].filter(Boolean);
  if (obs.length) k.append(el("p", "hcol-obs", obs.join("  ·  ")));
  return k;
}

// Um gráfico do Chart.js (ou nada, se a biblioteca não carregou: as tabelas já mostram os números)
function grafico(D, box, cfg) {
  const Chart = window.Chart;
  if (!Chart) return;
  const c = D.canvas(box, cfg.altura || 240);
  const fmt = v => (v == null ? "—" : cfg.dinheiro ? brl(v) : v + (cfg.sufixo || ""));
  const eixo = cfg.options && cfg.options.indexAxis === "y" ? "x" : "y";
  const plugins = Object.assign(
    { tooltip: { callbacks: { label: x => ` ${x.dataset.label ? x.dataset.label + ": " : ""}${fmt(x.parsed[eixo])}` } } },
    (cfg.options || {}).plugins
  );
  D.registrar(
    new Chart(c, { type: cfg.type, data: cfg.data, options: Object.assign({ maintainAspectRatio: false }, cfg.options, { plugins }) })
  );
}

// Importar as planilhas PERCENTUAL (uma ou várias; o ano vem do nome do arquivo ou da aba)
function importar(D, aoTerminar) {
  const { C } = D;
  sheet("Importar planilhas PERCENTUAL", (p, close) => {
    p.append(
      el(
        "p",
        "hint",
        "Escolha as planilhas “PERCENTUAL” de cada ano (pode selecionar várias). O ano vem do nome do arquivo (ex.: “2023 - PERCENTUAL PR.xlsx”). Importar o mesmo ano de novo substitui os números daquele ano."
      )
    );
    const inp = el("input");
    inp.type = "file";
    inp.accept = ".xlsx,.xls,.csv";
    inp.multiple = true;
    p.append(field("Planilhas", inp));
    const out = el("div", "imp");
    p.append(out, botoes(close, "Salvar no histórico"));
    const ok = p.querySelector("button[type=submit]");
    ok.disabled = true;
    let lidos = [];
    inp.onchange = async () => {
      out.innerHTML = "";
      ok.disabled = true;
      lidos = [];
      try {
        const X = await carregarLib("xlsx");
        for (const f of inp.files) {
          try {
            const wb = X.read(await f.arrayBuffer(), { type: "array", cellDates: true, codepage: 65001 });
            const ano = anoDaPlanilha(f.name, wb.SheetNames);
            if (!ano) {
              out.append(el("p", "err", `${f.name}: não achei o ano no nome do arquivo (ex.: “2023 - PERCENTUAL PR.xlsx”).`));
              continue;
            }
            if (lidos.some(x => x.ano === ano))
              out.append(el("p", "err", `${f.name}: o ano ${ano} veio em mais de uma planilha; fica a última.`));
            const h = lerPercentual(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true }), ano);
            const r = resumoDoAno(h).geral;
            lidos = lidos.filter(x => x.ano !== ano).concat(h);
            out.append(
              el(
                "p",
                null,
                `${ano}: ${h.colegios.length} colégios · ${r.alunos} alunos · ${r.vendas} vendas (${pc(r.conversao)}) · ${moeda(r.total)}`
              )
            );
          } catch (e) {
            out.append(el("p", "err", `${f.name}: não consegui ler (${e.message || e}).`));
          }
        }
        ok.disabled = !lidos.length;
      } catch (e) {
        out.append(el("p", "err", "Não consegui ler: " + (e.message || e)));
      }
    };
    p.addEventListener("submit", async ev => {
      ev.preventDefault();
      if (!lidos.length) return;
      ok.disabled = true;
      try {
        const anos = {};
        lidos.forEach(h => (anos[h.ano] = h));
        await C.FS.setDoc(
          C.FS.doc(C.db, "resumos", "historico"),
          { anos, importadoEm: new Date().toISOString(), importadoPor: C.me || C.email || "" },
          { merge: true }
        );
        U.toast(`Histórico salvo: ${Object.keys(anos).sort().join(", ")} ✅`);
        close();
        aoTerminar();
      } catch (e) {
        ok.disabled = false;
        C.handleErr(e);
      }
    });
  });
}
