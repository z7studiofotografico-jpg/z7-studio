// 🖨️ Card Impressões (23/12/2026, desenho aprovado pelo Adriano): montar as folhas, abrir as artes e a fila de impressão.
// A fila vem sozinha do que foi vendido; ele pode incluir um cliente de fora, passar qualquer um para a frente e
// imprimir a etiqueta dos Correios. Só o administrador vê. Regras e contas: impressoes-regras.js.
import { el, title, emPartes, clicavel, avisoErro } from "./ui.js";
import * as U from "./util.js";
import { confirmar } from "./confirmar.js";
import { fotosDoAlunoNoSite } from "./site-previas.js";
import { daVenda, montarFila, NOMES, ORIGEM, ehArte, ehFoto, antigas } from "./impressoes-regras.js";

let C,
  vendas = null, // { em, linhas, completo }
  guardado = {},
  fila = { imprimir: [], impresso: [], entregue: [] },
  aba = "imprimir",
  busca = "",
  colegio = "",
  lendo = false;
// quem está com a caixinha marcada, na aba aberta (continua marcado ao buscar outro nome ou trocar o colégio)
const escolhidos = new Set();
const $ = id => document.getElementById(id);
const ref = () => C.FS.doc(C.db, "privado", "impressoes");
export function init(ctx) {
  C = ctx;
}
const abrir = (arq, fn) => import(arq).then(fn).catch(e => C.handleErr(e));

const CARTOES = [
  [
    "kit",
    "Folha A3 do Kit Paspatur",
    "Escolha o aluno. A folha sai pronta em alta, com o nome dele e as linhas de corte.",
    "Montar a folha"
  ],
  [
    "quadros",
    "Quadros e fotos avulsas",
    "De 3×4 até 60×300. O app encaixa os tamanhos na folha A3 ou no rolo e gasta menos papel.",
    "Escolher os tamanhos"
  ],
  ["artes", "Artes para imprimir", "Diploma, calendário e quadro da turma, com os alunos do colégio.", "Abrir as artes"]
];
const abrirArtes = () => abrir("./diploma-abrir.js", m => m.abrirDiploma(C));

export async function show() {
  const v = $("viewImpressoes");
  const topo = el("div", "vhead");
  topo.append(el("h2", null, "Impressões"));
  const grade = el("div", "imp-cards");
  const acao = {
    kit: () => abrir("./folha-a3.js", m => m.abrirFolha(C, { modo: "kit" })),
    quadros: () => abrir("./folha-a3.js", m => m.abrirFolha(C, { modo: "avulsas" })),
    artes: abrirArtes
  };
  CARTOES.forEach(([k, nome, txt, bt]) => {
    const c = el("div", "imp-card"),
      im = el("img");
    im.src = `icons/impressoes/${k}.svg`;
    im.alt = "";
    c.append(im, el("b", null, nome), el("p", null, txt), U.mkBtn(bt, "btn-primary", acao[k]));
    grade.append(c);
  });
  const cab = el("div", "imp-cab");
  cab.append(
    el("h3", null, "Fila de impressão"),
    el("span", "imp-cab-vao"),
    U.mkBtn("Tamanhos e preços", "", () => abrir("./impressoes-precos.js", m => m.abrirPrecos(C))),
    U.mkBtn("Incluir cliente de fora", "", () => abrirFora(null))
  );
  const abas = el("div", "imp-abas");
  abas.id = "impAbas";
  abas.setAttribute("role", "tablist");
  const filtro = el("div", "imp-filtro");
  filtro.id = "impFiltro";
  const lista = el("div", "imp-lista");
  lista.id = "impLista";
  v.replaceChildren(topo, grade, cab, abas, filtro, lista, barraDoLote());
  montarFiltro();
  pintar();
  await ler();
}

function abrirFora(l) {
  abrir("./impressoes-fora.js", m => m.abrirClienteDeFora(C, l, guardado, guardar));
}

async function ler() {
  if (lendo) return;
  lendo = true;
  const { FS, db } = C;
  const pegar = async (col, ...w) =>
    (await FS.getDocs(FS.query(FS.collection(db, col), ...w))).docs.map(d => daVenda(col, d.id, d.data())).filter(Boolean);
  try {
    guardado = ((await FS.getDoc(ref())).data() || {}).itens || {};
    // as vendas ficam guardadas por 10 minutos (menos leituras do banco)
    if (!vendas || !vendas.completo || !vendas.loja || Date.now() - vendas.em > 600000) {
      let completo = true;
      const partes = await Promise.all(
        [
          ["repasse", FS.where("etapa", "==", "PAGO")],
          ["formaturaAlunos", FS.where("etapa", "==", "PAGO")],
          ["formandos", FS.where("status", "==", "ativo")],
          ["alugueis", FS.where("status", "in", ["Cadastrado", "Beca medida", "Produtos em produção", "Pronto para retirada"])]
        ].map(a =>
          pegar(...a).catch(e => {
            completo = false;
            C.handleErr(e);
            return [];
          })
        )
      );
      // o que foi pago na loja do site (não gasta leitura do banco). Site fora do ar: o resto da fila continua normal
      const loja = await import("./loja-site.js")
        .then(m => m.pedidosDaLoja(C))
        .catch(e => (avisoErro(e, "ler os pedidos da loja", U.toast), null));
      vendas = { em: Date.now(), linhas: partes.flat().concat(loja || []), completo, loja: !!loja };
    }
  } catch (e) {
    C.handleErr(e);
  }
  lendo = false;
  refazer();
}
function refazer() {
  // sem resposta do site não dá para saber se um pedido impresso da loja já saiu: ele espera, em vez de virar "entregue"
  const g =
    vendas && vendas.loja
      ? guardado
      : Object.fromEntries(Object.entries(guardado).filter(([k, x]) => !k.startsWith("loja_") || x.entregue));
  fila = montarFila((vendas && vendas.linhas) || [], g, !!(vendas && vendas.completo));
  if (vendas && vendas.completo)
    try {
      localStorage.setItem("z7_impressoes", String(fila.imprimir.length)); // o número do card no Início
    } catch (_) {
      /* sem espaço no aparelho: o card fica sem o número */
    }
  montarFiltro();
  pintar();
}
// muda só as linhas pedidas: { chave: { campo: valor } }; valor null apaga o campo
async function guardar(mudancas, msg) {
  const { FS } = C;
  const p = {};
  antigas(guardado, U.todayStr()).forEach(k => (p[k] = FS.deleteField()));
  Object.entries(mudancas).forEach(([k, m]) => {
    p[k] = m === null ? FS.deleteField() : Object.fromEntries(Object.entries(m).map(([c, v]) => [c, v === null ? FS.deleteField() : v]));
  });
  try {
    await FS.setDoc(ref(), { itens: p }, { merge: true });
  } catch (e) {
    C.handleErr(e);
    return false;
  }
  const novo = { ...guardado };
  Object.entries(p).forEach(([k]) => {
    const m = mudancas[k];
    if (!m) return delete novo[k];
    novo[k] = { ...novo[k], ...m };
    Object.keys(m).forEach(c => m[c] === null && delete novo[k][c]);
  });
  guardado = novo;
  if (msg) U.toast(msg);
  refazer();
  return true;
}
// o que fica guardado de quem já foi impresso (a venda some da lista quando é entregue)
const retrato = l => (l.col === "fora" ? {} : { nome: l.nome, codigo: l.codigo, colegio: l.colegio, ano: l.ano, itens: l.itens });

function visiveis(qual) {
  const q = U.chave(busca);
  return fila[qual].filter(
    l => (!colegio || (l.colegio || ORIGEM[l.col]) === colegio) && (!q || U.chave(l.nome + " " + l.codigo).includes(q))
  );
}
function montarFiltro() {
  const f = $("impFiltro");
  if (!f) return;
  const b = f.querySelector("input");
  const nomes = [
    ...new Set(
      Object.values(fila)
        .flat()
        .map(l => l.colegio || ORIGEM[l.col])
    )
  ].sort((x, y) => x.localeCompare(y, "pt-BR"));
  if (colegio && !nomes.includes(colegio)) colegio = "";
  const s = el("select");
  s.setAttribute("aria-label", "Colégio");
  s.dataset.semBusca = ""; // a busca já está ao lado
  s.append(new Option("Todos os colégios", ""), ...nomes.map(n => new Option(title(n), n, n === colegio, n === colegio)));
  s.addEventListener("change", () => {
    colegio = s.value;
    pintar();
  });
  if (b) return f.replaceChild(s, f.querySelector("select"));
  const i = el("input");
  i.type = "search";
  i.placeholder = "Buscar por nome ou código";
  i.setAttribute("aria-label", "Buscar na fila");
  i.value = busca;
  i.addEventListener("input", () => {
    busca = i.value;
    pintar();
  });
  f.append(i, s);
}
// a barra do lote fica embaixo da lista e acompanha a tela: só vale para quem está com a caixinha marcada
function barraDoLote() {
  const b = el("div", "imp-lote"),
    rot = el("label"),
    todos = el("input"),
    n = el("span");
  b.id = "impLote";
  n.id = "impQuantos";
  todos.type = "checkbox";
  todos.id = "impTodos";
  todos.addEventListener("change", () => {
    visiveis(aba).forEach(l => (todos.checked ? escolhidos.add(l.k) : escolhidos.delete(l.k)));
    pintarLote();
  });
  rot.append(todos, "Escolher todos");
  const im = U.mkBtn("Marcar como impressos", "", imprimirEscolhidos),
    en = U.mkBtn("Marcar como entregues", "", () => entregar(osEscolhidos()));
  im.id = "impImpressos";
  en.id = "impEntregues";
  b.append(rot, n, im, en);
  return b;
}
const osEscolhidos = () => fila[aba].filter(l => escolhidos.has(l.k));
function pintarLote() {
  const l = visiveis(aba),
    n = escolhidos.size,
    aqui = l.filter(x => escolhidos.has(x.k)).length;
  $("impLote").hidden = aba === "entregue" || (!l.length && !n);
  $("impTodos").checked = !!l.length && aqui === l.length;
  $("impTodos").indeterminate = aqui > 0 && aqui < l.length;
  $("impQuantos").textContent = n ? `${n} escolhido${n > 1 ? "s" : ""}` : "";
  $("impImpressos").hidden = aba !== "imprimir";
  $("impImpressos").disabled = $("impEntregues").disabled = !n;
  document.querySelectorAll("#impLista .imp-marca input").forEach(i => (i.checked = escolhidos.has(i.value)));
}
// o que a pergunta diz antes de gravar o lote
function quemVale(l) {
  const v = new Set(visiveis(aba).map(x => x.k)),
    fora = l.filter(x => !v.has(x.k)).length;
  return `Vale só para quem você escolheu.${fora ? ` ${fora} não ${fora > 1 ? "aparecem" : "aparece"} na busca de agora.` : ""}`;
}
async function imprimirEscolhidos() {
  const l = osEscolhidos();
  const ok = await confirmar(
    `Marcar ${l.length} como impresso${l.length > 1 ? "s" : ""}?`,
    `${quemVale(l)} Dá para voltar um por um depois.`
  );
  if (ok)
    guardar(Object.fromEntries(l.map(x => [x.k, { ...retrato(x), impresso: U.todayStr(), frente: null }])), "Marcados como impressos ✔");
}

function pintar() {
  const abas = $("impAbas"),
    lista = $("impLista");
  if (!abas) return;
  abas.replaceChildren(
    ...[
      ["imprimir", "Para imprimir"],
      ["impresso", "Impresso"],
      ["entregue", "Entregue"]
    ].map(([k, t]) => {
      const b = U.mkBtn(vendas ? `${t} ${visiveis(k).length}` : t, aba === k ? "btn-escuro" : "", () => {
        if (aba !== k) escolhidos.clear();
        aba = k;
        pintar();
      });
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(aba === k));
      return b;
    })
  );
  const l = visiveis(aba);
  lista.replaceChildren();
  // quem já saiu desta aba sai também dos escolhidos
  const nesta = new Set(fila[aba].map(x => x.k));
  escolhidos.forEach(k => nesta.has(k) || escolhidos.delete(k));
  pintarLote();
  if (!vendas) return lista.append(el("p", "hint", "Lendo o que foi vendido..."));
  if (!l.length)
    return lista.append(
      el(
        "p",
        "hint",
        busca || colegio
          ? "Ninguém com esse filtro."
          : {
              imprimir: "Nada para imprimir. O que for vendido aparece aqui sozinho.",
              impresso: "Nada impresso esperando entrega.",
              entregue: "O que for entregue aparece aqui."
            }[aba]
      )
    );
  const c = el("div", "imp-linha imp-titulos");
  c.append(
    el("span"),
    el("span", null, "Aluno"),
    el("span", "imp-oque", "O que imprimir"),
    el("span", null, aba === "entregue" ? "Entregue em" : "Entregar até"),
    el("span")
  );
  c.children[2].append(el("i", null, "Quantidade"));
  lista.append(c);
  emPartes(lista, l, linha, 30);
}

function linha(l) {
  const r = el("div", "imp-linha"),
    hoje = U.todayStr();
  const foto = el("div", "imp-foto"),
    marca = el("label", "imp-marca");
  miniatura(l, foto);
  if (aba !== "entregue") {
    const cx = el("input");
    cx.type = "checkbox";
    cx.value = l.k;
    cx.checked = escolhidos.has(l.k);
    cx.setAttribute("aria-label", `Escolher ${title(l.nome || "sem nome")}${l.codigo ? ", " + l.codigo : ""}`);
    cx.addEventListener("change", () => {
      if (cx.checked) escolhidos.add(l.k);
      else escolhidos.delete(l.k);
      pintarLote();
    });
    marca.append(cx);
  }
  marca.append(foto);
  const quem = el("div", "imp-quem");
  if (l.codigo) quem.append(el("b", null, l.codigo));
  quem.append(el(l.codigo ? "span" : "b", null, title(l.nome || "Sem nome")));
  quem.append(el("small", null, [l.colegio && title(l.colegio), ORIGEM[l.col]].filter(Boolean).join(", ")));
  if (l.g.frente && aba === "imprimir") quem.append(el("em", null, "Na frente da fila"));
  if (l.col === "fora") clicavel(quem, () => abrirFora(l), "Mudar os dados deste cliente");
  const oque = el("div", "imp-oque");
  l.itens.forEach(x => {
    const d = el("div");
    d.append(el("span", null, NOMES[x.id] || x.id), el("i", null, String(x.qtd)));
    oque.append(d);
  });
  const dia = aba === "entregue" ? l.g.entregue : l.prazo;
  const pz = el("div", "imp-prazo" + (aba !== "entregue" && dia && dia < hoje ? " atrasado" : ""));
  pz.append(el("small", null, aba === "entregue" ? "Entregue em " : "Entregar até "), dia ? U.fmtDate(dia) : "Sem data");
  const ac = el("div", "imp-acoes");
  // a loja é só com retirada no estúdio: no lugar da etiqueta, o aviso de que ficou pronta
  const etiqueta =
    l.col !== "loja"
      ? U.mkBtn("Etiqueta", "", () => abrirEtiqueta(l))
      : aba === "impresso"
        ? U.mkBtn("Avisar que está pronta", "", () => abrir("./loja-site.js", m => m.avisarPronta(l)))
        : "";
  if (aba === "imprimir") {
    if (l.col === "loja")
      ac.append(U.mkBtn("Abrir o pedido", "btn-primary", () => abrir("./loja-site.js", m => m.abrirPedidoDaLoja(C, l))));
    const fotos = l.col !== "loja" && l.itens.some(x => x.id === "kit" || ehFoto(x.id));
    if (fotos) ac.append(U.mkBtn("Montar a folha", "btn-primary", () => montar(l)));
    else if (l.col !== "loja" && l.itens.some(x => ehArte(x.id))) ac.append(U.mkBtn("Abrir as artes", "btn-primary", abrirArtes));
    ac.append(
      U.mkBtn("Já imprimi", "", () => guardar({ [l.k]: { ...retrato(l), impresso: hoje, frente: null } }, "Impresso ✔")),
      l.g.frente
        ? U.mkBtn("Voltar ao lugar", "", () => guardar({ [l.k]: { frente: null } }))
        : U.mkBtn("Passar para a frente", "", () => guardar({ [l.k]: { frente: Date.now() } }, "Passou para a frente ✔")),
      U.mkBtn("Já entreguei", "", () => entregar([l])),
      etiqueta
    );
  } else if (aba === "impresso") {
    ac.append(U.mkBtn("Já entreguei", "btn-primary", () => entregar([l])));
    if (!l.feito) ac.append(U.mkBtn("Voltar para imprimir", "", () => guardar({ [l.k]: { impresso: null } }, "Voltou para imprimir")));
    ac.append(etiqueta);
  } else {
    // no aluguel e no cliente de fora a entrega fica só aqui na fila: dá para voltar
    if (!muda(l) && l.col !== "loja")
      ac.append(U.mkBtn("Voltar para impresso", "", () => guardar({ [l.k]: { entregue: null } }, "Voltou para impresso")));
    ac.append(etiqueta);
  }
  r.append(marca, quem, oque, pz, ac);
  return r;
}

// a miniatura é a prévia do aluno que já está no site (não gasta leitura do banco)
function miniatura(l, box) {
  if (l.col === "fora" || !l.colegio) return;
  fotosDoAlunoNoSite(C, { escola: l.colegio, ano: l.ano, codigo: l.codigo, nome: l.nome })
    .then(r => {
      const f = r && (r.fotos[0] || r.folhas[0]);
      if (!f) return;
      const i = el("img");
      i.loading = "lazy";
      i.alt = "";
      i.src = f.id;
      i.addEventListener("error", () => i.remove());
      box.append(i);
    })
    .catch(() => {});
}

function montar(l) {
  const kit = l.itens.some(x => x.id === "kit"),
    qtds = Object.fromEntries(l.itens.filter(x => ehFoto(x.id)).map(x => [x.id, x.qtd]));
  const avulsas = Object.keys(qtds).length > 0;
  abrir("./folha-a3.js", m =>
    m.abrirFolha(C, { modo: kit ? "kit" : "avulsas", trocaModo: kit && avulsas, qtds, aluno: { codigo: l.codigo, nome: l.nome } })
  );
}

// a entrega destes muda também a venda, igual ao botão "Entregue" do aluno: a Central de Entregas e o PR mudam junto.
// No aluguel só a fila muda: a retirada e a devolução da beca continuam em Aluguel de becas.
const muda = l => !["fora", "alugueis", "loja"].includes(l.col);
async function entregar(l) {
  const { FS, db } = C,
    hoje = U.todayStr(),
    vende = l.filter(muda),
    n = l.length;
  const ok = await confirmar(
    n > 1 ? `Marcar ${n} como entregues?` : "Já entregou?",
    [
      n > 1 ? quemVale(l) : `${title(l[0].nome)}${l[0].codigo ? " (" + l[0].codigo + ")" : ""}`,
      vende.length &&
        (vende.length === n
          ? `${n > 1 ? "Todos ficam entregues" : "Fica como entregue"} em todo o app.`
          : `${vende.length} de venda ${vende.length > 1 ? "ficam entregues" : "fica entregue"} em todo o app.`),
      l.some(x => x.col === "alugueis") && "No aluguel muda só esta fila: a retirada da beca continua em Aluguel de becas."
    ]
      .filter(Boolean)
      .join(" ")
  );
  if (!ok) return;
  // de 400 em 400 (limite do banco); se a internet cair no meio, os que já foram gravados ficam certos na fila
  for (let i = 0; i < n; i += 400) {
    const parte = l.slice(i, i + 400),
      b = FS.writeBatch(db);
    parte
      .filter(muda)
      .forEach(x =>
        b.update(
          FS.doc(db, x.col, x.id),
          x.col === "formandos"
            ? { entregueEm: hoje, atualizadoEm: new Date().toISOString() }
            : { etapa: "ENTREGUE", entregueEm: hoje, followup: U.addDays(2) }
        )
      );
    try {
      if (parte.some(muda)) await b.commit();
    } catch (e) {
      return C.handleErr(e);
    }
    // pedido da loja: o site guarda que entregou e apaga a cópia da foto
    const daLoja = parte.filter(x => x.col === "loja" && x.doc);
    try {
      if (daLoja.length) {
        const m = await import("./loja-site.js");
        await Promise.all(daLoja.map(x => m.lojaEntregue(C, x.id)));
      }
    } catch (e) {
      return C.handleErr(e);
    }
    const foi = new Set(parte.filter(x => muda(x) || x.col === "loja").map(x => x.k));
    if (foi.size) vendas.linhas = vendas.linhas.filter(x => !foi.has(x.k));
    const gravou = await guardar(
      Object.fromEntries(parte.map(x => [x.k, { ...retrato(x), entregue: hoje, frente: null }])),
      n > 1 ? "Marcados como entregues ✔" : "Entrega registrada ✔"
    );
    if (!gravou) return;
  }
}

async function abrirEtiqueta(l) {
  const { FS, db } = C;
  try {
    let d = l.doc;
    if (l.col !== "fora") {
      // lê de novo: o endereço pode ter mudado
      const s = await FS.getDoc(FS.doc(db, l.col, l.id));
      if (s.exists()) d = l.doc = s.data();
    }
    const m = await import("./etiqueta-entrega.js");
    m.abrirEtiquetaEntrega(C, { ...d, nome: l.nome, codigo: l.codigo }, async (patch, msg) => {
      if (l.col === "fora") return guardar({ [l.k]: patch }, msg);
      try {
        await FS.updateDoc(FS.doc(db, l.col, l.id), patch);
        if (msg) U.toast(msg);
      } catch (e) {
        C.handleErr(e);
      }
    });
  } catch (e) {
    C.handleErr(e);
  }
}
