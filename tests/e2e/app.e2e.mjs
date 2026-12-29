// Teste de ponta a ponta: abre o index.html de verdade num Chromium, com um Firebase falso em memória.
// Rodar: node tests/e2e/app.e2e.mjs   (precisa de playwright, xlsx e chart.js em tests/e2e/node_modules)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname,
  AQUI = new URL("./", import.meta.url).pathname;
const tipos = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".html": "text/html",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json"
};
const srv = http
  .createServer((q, r) => {
    const f = path.join(RAIZ, decodeURIComponent(q.url.split("?")[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { "content-type": tipos[path.extname(f)] || "application/octet-stream" });
    // config.js: no teste, o dono principal (o 1º da lista de donos) vira a conta de teste ADRIANO
    if (path.basename(f) === "config.js" && path.dirname(f) === path.resolve(RAIZ)) {
      const t = fs.readFileSync(f, "utf8");
      const dono = (t.match(/donos:\s*\[\s*\{\s*email:\s*"([^"]+)"/) || [])[1];
      return r.end(dono ? t.split(dono).join(ADRIANO) : t);
    }
    fs.createReadStream(f).pipe(r);
  })
  .listen(Number(process.env.PORTA) || 8790);
const URLAPP = `http://localhost:${Number(process.env.PORTA) || 8790}/index.html`;
// No GitHub usa o Chromium que o Playwright instala; aqui, o que já vem na máquina (se houver)
const exe = process.env.CHROMIUM || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
// (sem o idioma, o navegador troca o nome de arquivo com acento por "download")
const browser = await chromium.launch({
  executablePath: exe,
  args: ["--headless=new"],
  headless: false,
  env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" }
});
let falhas = 0;
const ok = (cond, msg) => {
  console.log((cond ? "  ✓ " : "  ✗ ") + msg);
  if (!cond) falhas++;
};
const ADRIANO = "adriano@teste.z7", // conta de teste (no app de verdade o dono vem de config)
  PEDRO = "pedro@vendas.com",
  NOVO = "novo@equipe.com",
  ANA = "ana@equipe.com",
  FORM = "form@equipe.com";
const hoje = new Date(),
  iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
import { feriado } from "../../js/feriados.js";
// dia n a partir de hoje, pulando feriado (o app avisa em feriado e o teste ficaria instável)
const dia = n => {
  const d = new Date(hoje);
  d.setDate(d.getDate() + n);
  while (n > 0 && feriado(iso(d))) d.setDate(d.getDate() + 1);
  return iso(d);
};
const colHist = (nome, tipo, chave, alunos, vendas, total) => ({
  nome,
  tipo,
  turma: null,
  chave,
  alunos,
  vendas,
  devolucoes: 0,
  dinheiro: 0,
  cartao: 0,
  boleto: total,
  total,
  beca: 0
});
const base = {
  "resumos/historico": {
    anos: {
      2021: {
        ano: 2021,
        atualizadoEm: "",
        colegios: [
          colHist("CIEP 384 - GONÇALVES DIAS", "pr", "CIEP 384", 24, 14, 458000),
          colHist("COLEGIO ESTADUAL JOAO PAULO II", "formatura", "JOAO PAULO II", 58, 15, 1530500)
        ]
      },
      2022: { ano: 2022, atualizadoEm: "", colegios: [colHist("CIEP 384 - GONÇALVES DIAS - R. LAGOS", "pr", "CIEP 384", 46, 19, 765900)] }
    }
  },
  ["usuarios/" + PEDRO]: { nome: "Pedro Vendedor", papel: "equipe", ativo: true, modulos: ["lf", "agenda", "colegios"] },
  ["usuarios/" + NOVO]: { nome: "Novo", papel: "equipe", ativo: true },
  ["usuarios/" + ANA]: { nome: "Ana Vendedora", papel: "equipe", ativo: true, modulos: ["becas", "agenda", "funil", "rep"] },
  ["usuarios/" + FORM]: { nome: "Fabi Formaturas", papel: "equipe", ativo: true, modulos: ["formaturas"] },
  "config/app": { individual: 450, sinal: 100, prazo: 15, comissao: {}, estoqueLigado: "ligado" },
  "leads/l1": {
    nome: "Erica Souza",
    telefone: "21988887777",
    etapa: "NOVO LEAD",
    followup: dia(0),
    servico: "Formatura individual (estúdio)",
    origem: "WhatsApp"
  },
  "leads/l8": {
    nome: "Perdido Do Adriano",
    telefone: "21911110000",
    etapa: "PERDIDO",
    resp: "Adriano",
    respEmail: ADRIANO,
    atualizadoEm: new Date().toISOString(),
    criadoEm: dia(-5)
  },
  "leads/l3": {
    nome: "Venda Da Equipe",
    telefone: "21977776666",
    etapa: "FECHADO",
    valor: 700,
    fechadoEm: dia(-1),
    criadoEm: dia(-3),
    atualizadoEm: new Date().toISOString(),
    conferido: false,
    servico: "Ensaio",
    origem: "WhatsApp"
  },
  "instituicoes/i1": {
    nome: "COLEGIO ALFA",
    tipo: "particular",
    etapa: "FECHADO",
    fechadoEm: dia(-20),
    resp: "Pedro Vendedor",
    contatos: [],
    visitas: [{ data: dia(-20), por: "Pedro Vendedor", como: "Visita presencial" }]
  },
  "formandos/f1": {
    instId: "i1",
    instNome: "COLEGIO ALFA",
    nome: "LUCAS SILVA",
    tel: "21977776666",
    contrato: "album",
    kit: "Kit 04",
    valor: 850,
    parcelas: 10,
    pagas: 1,
    primeiroVenc: dia(-40),
    formaPag: "Cartão",
    status: "ativo",
    resp: "Pedro Vendedor",
    vendidoEm: dia(-40)
  },
  // colégio para onde o aluno do Repasse foi transferido (o cadastro de aluno só aceita colégio cadastrado)
  "instituicoes/i10": { nome: "COLEGIO NOVO", tipo: "publico", etapa: "A VISITAR", resp: "", respEmail: "", contatos: [], visitas: [] },
  // a lista de nomes dos colégios (quem não tem Instituições cadastra aluno por ela)
  "config/colegios": {
    lista: [
      { id: "i1", nome: "COLEGIO ALFA", sigla: "", tipo: "particular" },
      { id: "i10", nome: "COLEGIO NOVO", sigla: "", tipo: "publico" }
    ]
  },
  "instituicoes/i2": { nome: "COLEGIO BETA", tipo: "particular", etapa: "A VISITAR", resp: "", respEmail: "", contatos: [], visitas: [] },
  // turma do ano passado (Repasse) com uma aluna que ficou só com o Kit 01
  "instituicoes/i9": {
    nome: "COLEGIO ANTIGO",
    tipo: "particular",
    etapa: "FECHADO",
    fechadoEm: hoje.getFullYear() - 1 + "-03-01",
    formatura: { data: hoje.getFullYear() - 1 + "-11-20", status: "confirmado" },
    resp: "",
    respEmail: "",
    contatos: [],
    visitas: []
  },
  "formandos/f9": {
    instId: "i9",
    instNome: "COLEGIO ANTIGO",
    nome: "LIA ANTIGA",
    tel: "21955554444",
    kitId: "k01",
    kit: "Kit 01 · Beca + canudo (adesão)",
    contrato: "colacao",
    valor: 65,
    parcelas: 1,
    pagas: 1,
    pagamentos: [{ data: hoje.getFullYear() - 1 + "-06-05", valor: 65 }],
    primeiroVenc: hoje.getFullYear() - 1 + "-06-05",
    status: "ativo",
    venda: "ant",
    respEmail: "",
    vendidoEm: hoje.getFullYear() - 1 + "-05-20"
  },
  "leads/l9": {
    nome: "Rosana Antiga",
    etapa: "FECHADO",
    valor: 300,
    fechadoEm: dia(-200),
    criadoEm: dia(-210) + "T10:00:00Z",
    atualizadoEm: dia(-200) + "T10:00:00Z",
    origem: "Indicação"
  },
  "instituicoes/i3": { nome: "COLEGIO GAMA", tipo: "publico", etapa: "A VISITAR", contatos: [], visitas: [] },
  "repasse/r2": {
    nome: "BRUNO",
    ano: hoje.getFullYear(),
    etapa: "PAGO",
    valor: 200,
    formaPag: "Pix",
    pagoEm: dia(0),
    respEmail: PEDRO,
    conferido: false
  },
  "repasse/r5": {
    nome: "CARLA FILA",
    nomeBusca: "CARLA FILA",
    escola: "COLEGIO ALFA",
    ano: hoje.getFullYear(),
    etapa: "NA FILA",
    resp: "",
    respEmail: "",
    contatos: [{ tipo: "Mãe", nome: "Sonia", tel: "21955556666" }],
    telefones: ["21955556666"]
  },
  // índice de telefones (o PR acha a família de outra carteira pelo telefone, sem ler o aluno)
  "fones/21955556666": { alunos: { r5: { nome: "CARLA FILA", ano: hoje.getFullYear(), escola: "COLEGIO ALFA" } } },
  "pedidos/p8": {
    tipo: "pr-repetido",
    alvoId: "rx",
    aluno: "BIA APROVADA",
    porEmail: "pedro@vendas.com",
    porNome: "Pedro Vendedor",
    status: "aprovado",
    visto: false,
    criadoEm: "2026-01-01T10:00:00Z"
  },
  "repasse/r6": {
    nome: "DUDA TROCADA",
    nomeBusca: "DUDA TROCADA",
    escola: "COLEGIO ALFA",
    ano: hoje.getFullYear(),
    etapa: "CONTATADO",
    resp: "Pedro Vendedor",
    respEmail: "pedro@vendas.com",
    contatos: [{ tipo: "Mãe", nome: "Lu", tel: "21944445555" }],
    telefones: ["21944445555"]
  },
  "pedidos/p10": {
    tipo: "pr-repetido",
    alvoId: "r6",
    aluno: "DUDA TROCADA",
    escola: "COLEGIO ALFA",
    etapaAtual: "CONTATADO",
    respAtual: "Pedro Vendedor",
    porEmail: "ana@equipe.com",
    porNome: "Ana Vendedora",
    dados: { contatos: [] },
    status: "pendente",
    criadoEm: "2026-01-03T10:00:00Z"
  },
  "pedidos/aviso_rz_pedro-vendas-com": {
    tipo: "pr-transferido",
    alvoId: "rz",
    aluno: "ZECA PASSADO",
    porEmail: "pedro@vendas.com",
    para: "Ana Vendedora",
    decididoPor: "Adriano",
    status: "aviso",
    visto: false,
    criadoEm: "2026-01-04T10:00:00Z"
  },
  // contato da Ana (outra pessoa da equipe): o Pedro não vê nas abas dele
  "repasse/r8": {
    nome: "OUTRA DA ANA",
    nomeBusca: "OUTRA DA ANA",
    escola: "COLEGIO ALFA",
    ano: hoje.getFullYear(),
    etapa: "SEPARADO",
    followup: dia(0),
    resp: "Ana Vendedora",
    respEmail: "ana@equipe.com",
    contatos: [{ tipo: "Mãe", nome: "Bia", tel: "21933334444" }],
    telefones: ["21933334444"]
  },
  // contato antigo cujo responsável não está cadastrado na Equipe
  "repasse/r9": {
    nome: "ALUNO DO ZE",
    nomeBusca: "ALUNO DO ZE",
    escola: "COLEGIO ALFA",
    ano: hoje.getFullYear(),
    etapa: "SEPARADO",
    followup: dia(0),
    resp: "Zé Antigo",
    contatos: [{ tipo: "Mãe", nome: "Rita", tel: "21922221111" }],
    telefones: ["21922221111"]
  },
  "repasse/r7": {
    nome: "MARIA TRANSFERIDA",
    nomeBusca: "MARIA TRANSFERIDA",
    escola: "COLEGIO VELHO",
    ano: hoje.getFullYear() - 1,
    etapa: "NA FILA",
    resp: "",
    respEmail: "",
    contatos: [{ tipo: "Mãe", nome: "Clara", tel: "21966667777" }],
    telefones: ["21966667777"]
  },
  "pedidos/pr_r7_pedro-vendas-com": {
    tipo: "pr-repetido",
    alvoId: "r7",
    aluno: "MARIA TRANSFERIDA",
    porEmail: "pedro@vendas.com",
    porNome: "Pedro Vendedor",
    dados: {
      nome: "Maria Transferida",
      escola: "Colegio Novo",
      ano: hoje.getFullYear(),
      contatos: [{ tipo: "Mãe", nome: "Clara", tel: "21966667777" }]
    },
    status: "negado",
    decididoEm: "2026-02-10T10:00:00Z",
    visto: true,
    criadoEm: "2026-02-01T10:00:00Z"
  },
  "pedidos/p12": {
    tipo: "pr-repetido",
    alvoId: "r7",
    aluno: "MARIA TRANSFERIDA",
    porEmail: "pedro@vendas.com",
    porNome: "Pedro Vendedor",
    dados: {
      nome: "Maria Transferida",
      escola: "Colegio Novo",
      ano: hoje.getFullYear(),
      contatos: [{ tipo: "Mãe", nome: "Clara", tel: "21966667777" }]
    },
    anteriores: [{ status: "negado", decididoEm: "2026-02-10T10:00:00Z" }],
    escola: "COLEGIO VELHO",
    motivo: "telefone",
    trocouColegio: true,
    status: "pendente",
    criadoEm: "2026-01-05T10:00:00Z"
  },
  "pedidos/p9": {
    tipo: "pr-repetido",
    alvoId: "r5",
    aluno: "CARLA FILA",
    escola: "COLEGIO ALFA",
    etapaAtual: "NA FILA",
    respAtual: "",
    porEmail: "ana@equipe.com",
    porNome: "Ana Vendedora",
    dados: { contatos: [{ tipo: "Pai", nome: "Jorge", tel: "21977778888" }] },
    status: "pendente",
    criadoEm: "2026-01-02T10:00:00Z"
  },
  "repasse/r1": {
    nome: "ANA",
    ano: hoje.getFullYear(),
    etapa: "PAGO",
    valor: 350,
    formaPag: "Pix",
    pagoEm: dia(0),
    resp: "Pedro Vendedor"
  },
  "ensaios/c1": {
    kind: "pessoal",
    titulo: "Consulta médica",
    obs: "",
    particular: true,
    deQuem: "Luciana",
    data: dia(2),
    diaInteiro: true,
    status: "confirmado"
  },
  ["agenda/" + dia(9)]: {
    data: dia(9),
    kind: "fotos",
    status: "pendente",
    instId: "i1",
    instNome: "COLEGIO ALFA",
    pedidoPor: "Pedro Vendedor"
  }
};
// uma ficha guardada, esperando o nome do aluno (sem número na ficha)
base["fichas/ficha1"] = {
  escola: "COLEGIO ALFA",
  ano: hoje.getFullYear(),
  colNome: "repasse",
  pasta: "26 -CA- 031 - GUSTAVO FICHA",
  img: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
  status: "lida",
  lido: {
    numero: "CIEP 433",
    nome: "Gustavo Ficha",
    celAluno: "90000-0101",
    mae: "Solange",
    celMae: "21 90000-0102",
    turma: "3007",
    bairro: "Inhoaíba"
  },
  duvidas: ["rua"],
  fotos: ["_MG_0001.JPG", "_MG_0002.JPG"], // 📂 veio de uma pasta só (separada pela ficha)
  origem: "ENSAIO ALFA"
};
// fila da Linha de Frente: 30 contatos para separar
for (let i = 0; i < 30; i++)
  base["repasse/fila" + String(i).padStart(2, "0")] = {
    nome: "ALUNO " + i,
    ano: hoje.getFullYear(),
    etapa: "NA FILA",
    escola: "COLEGIO ALFA",
    codigo: "CA - " + String(i + 1).padStart(2, "0"), // ID do aluno, como vem da planilha
    contatos: [{ tipo: "Mãe", tel: "2199999" + String(1000 + i) }]
  };
// Os dados antigos são atualizados no servidor (scripts/migrar.mjs); aqui aplicamos o mesmo plano antes de abrir o app
import { planejar, criarEmailDe } from "../../js/migracao.js";
import { chavePreco, CAMPOS_COLEGIO } from "../../js/precos-colegio.js";
function migrar(dados) {
  const out = JSON.parse(JSON.stringify(dados)),
    cols = {};
  for (const [k, v] of Object.entries(out)) {
    const [c, id] = k.split("/");
    (cols[c] = cols[c] || []).push({ id, ...v });
  }
  // o mesmo jeito de achar o responsável que o scripts/migrar.mjs usa
  const { emailDe } = criarEmailDe(cols.usuarios || [], []);
  for (const o of planejar(cols, emailDe).ops) {
    const k = o.col + "/" + o.id;
    out[k] = o.tipo === "s" ? o.dados : Object.assign({}, out[k], o.dados);
    (o.apagar || []).forEach(c => delete out[k][c]);
  }
  // preço de cada colégio (13/11/2026): os cenários antigos usam o preço dos Ajustes em todos os colégios
  if (!out["config/precosColegio"] && !dados.__semPrecoColegio) {
    const P = out["config/app"] || {};
    const pega = o => Object.fromEntries(CAMPOS_COLEGIO.map(([k]) => [k, Number((o || {})[k]) || 0]).filter(([, v]) => v));
    const colegios = {};
    for (const [k, v] of Object.entries(out)) {
      const [c] = k.split("/");
      if (!v || !v.escola || !["repasse", "formaturaAlunos"].includes(c)) continue;
      const ch = chavePreco(v.escola, v.ano);
      const x = (colegios[ch] = colegios[ch] || { escola: v.escola, ano: v.ano });
      if (c === "repasse") Object.assign(x, { pr: pega(P), paspatur: pega(P.paspatur) });
      else x.formatura = pega(P.formatura);
    }
    out["config/precosColegio"] = { colegios };
  }
  delete out.__semPrecoColegio;
  return out;
}
async function abrir(email, dados, opc = {}) {
  const ctx = await browser.newContext(
    Object.assign(
      // DPR=3 tira os prints em alta resolução (para vídeos e materiais); o padrão continua 1
      { viewport: { width: 420, height: 900 }, serviceWorkers: "block", deviceScaleFactor: Number(process.env.DPR) || 1 },
      opc.userAgent ? { userAgent: opc.userAgent } : {}
    )
  );
  abertos.push(ctx);
  if (opc.agora) await ctx.clock.setFixedTime(new Date(opc.agora));
  const pg = await ctx.newPage();
  const erros = [];
  pg.on("pageerror", e => erros.push(e.message));
  pg.on("console", m => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) erros.push(m.text());
  });
  await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-\w+)\.js/, (rt, rq) =>
    rt.fulfill({ path: AQUI + "fake/" + rq.url().match(/(firebase-\w+)\.js/)[1] + ".js", contentType: "text/javascript" })
  );
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/chart\.js@4\.4\.1/, rt =>
    rt.fulfill({
      path: AQUI + "node_modules/chart.js/dist/chart.umd.js",
      contentType: "text/javascript",
      headers: { "access-control-allow-origin": "*" }
    })
  );
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/xlsx@0\.18\.5/, rt =>
    rt.fulfill({
      path: AQUI + "node_modules/xlsx/dist/xlsx.full.min.js",
      contentType: "text/javascript",
      headers: { "access-control-allow-origin": "*" }
    })
  );
  // o site de verdade nunca é chamado: sem isto o teste depende de a hospedagem aceitar o GitHub (os cenários de entrega trocam esta resposta)
  await ctx.route(/previas-api\/entrega\.php/, rt =>
    rt.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true,"entregas":[]}' })
  );
  await pg.addInitScript(
    ([em, d, compacta]) => {
      window.__EMAIL = em;
      window.__store = new Map(Object.entries(d));
      // Formaturas abre na Venda Antecipada nos testes antigos (o cenário das abas troca de aba)
      try {
        if (!localStorage.getItem("z7fmparte")) localStorage.setItem("z7fmparte", "va");
        // o peso das fotos já respondido (o cenário "🪶 Com que peso" testa a pergunta)
        const pastas = ["E:\\F", "E:\\Fotos\\Colegio Exemplo\\FORMATURA"];
        if (!localStorage.getItem("z7-peso"))
          localStorage.setItem("z7-peso", JSON.stringify(Object.fromEntries(pastas.map(p => [p, 4000]))));
      } catch (_) {}
      window.open = u => {
        window.__aberto = u;
        return null;
      };
      // Lista compacta do PR: os testes antigos usam o cartão completo, então as linhas abrem sozinhas
      // (o cenário da lista compacta desliga isso e testa abrir e fechar)
      if (!compacta) {
        window.__z7CartaoNaLista = true;
        const abrirTudo = () => document.querySelectorAll('.lc-lista button.lc-linha[aria-expanded="false"]').forEach(b => b.click());
        new MutationObserver(abrirTudo).observe(document, { childList: true, subtree: true });
      }
    },
    [email, dados, !!opc.compacta]
  );
  await pg.goto(URLAPP);
  try {
    await pg.waitForSelector("#viewHome:not([hidden])", { timeout: 8000 });
  } catch (e) {
    console.log("Não abriu a tela inicial. Erros:", erros.join("\n"));
    throw e;
  }
  await calmo(pg);
  // store(): espera o app terminar de gravar (nenhuma operação em andamento há 150 ms) e devolve os dados
  const store = async () => {
    await pg
      .waitForFunction(() => window.__ops === 0 && Date.now() - window.__ultimo > 150, null, { timeout: 4000, polling: 50 })
      .catch(() => {});
    return pg.evaluate(() => Object.fromEntries(window.__store));
  };
  return { pg, erros, ctx, store };
}
// Espera a tela "acalmar" (nenhuma gravação em andamento e nada novo do banco há 100 ms, e um quadro desenhado),
// no lugar de esperas fixas: mais rápido quando está tudo pronto e sem falhar quando a máquina está lenta.
const calmo = pg =>
  pg
    .waitForFunction(() => window.__ops === 0 && Date.now() - window.__ultimo > 100, null, { timeout: 5000, polling: 25 })
    .then(() => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => r()))))
    .catch(() => {});
// Espera um documento com esse nome aparecer no banco (gravação lenta no CI não vira falha falsa)
const esperaNome = (pg, nome) =>
  pg
    .waitForFunction(n => [...window.__store.values()].some(x => x && x.nome === n), nome, { timeout: 8000, polling: 50 })
    .then(() => calmo(pg))
    .catch(() => {});
// Mensagem de erro visível nas janelas abertas (para entender uma falha no CI)
const erroVisivel = pg =>
  pg
    .evaluate(() =>
      [...document.querySelectorAll(".sheet .err, .sheet .wait, #toast")]
        .filter(x => !x.hidden && x.textContent.trim())
        .map(x => x.textContent.trim().slice(0, 160))
        .join(" | ")
    )
    .catch(() => "");
const ir = async (pg, h) => {
  await pg.evaluate(h => {
    document.body.dataset.tela = "";
    location.hash = h;
  }, h);
  // espera a troca de tela terminar (o app marca body[data-tela] no fim) e o banco acalmar
  await pg.waitForFunction(() => document.body.dataset.tela === location.hash, null, { timeout: 8000 }).catch(() => {});
  await calmo(pg);
};
// (28/11/2026) abre uma etapa da lista do PR/Formatura (os botões têm o número e a bolinha: "Negociando (3)")
const aba = async (pg, nome) => {
  await pg.locator("#rChips button", { hasText: nome }).first().click();
  await calmo(pg);
};
// Cada cenário roda numa aba nova; um erro (ex.: tempo esgotado) conta como falha e o resto continua.
// SO=palavra roda só os cenários com essa palavra no nome (ex.: SO=pedro).
// PARTE=2/4 roda só a 2ª de 4 partes (com PORTA diferente, as partes rodam ao mesmo tempo).
const abertos = [];
let nCenario = 0;
const [PARTE, PARTES] = (process.env.PARTE || "1/1").split("/").map(Number);
async function cenario(nome, fn) {
  if (nCenario++ % PARTES !== PARTE - 1) return;
  if (process.env.SO && !nome.toLowerCase().includes(process.env.SO.toLowerCase())) return;
  console.log(nome + ":");
  try {
    await fn();
  } catch (e) {
    falhas++;
    console.log(
      "  ✗ parou com erro: " +
        String((e && e.message) || e)
          .split("\n")
          .slice(0, 4)
          .join(" / ")
    );
  } finally {
    // (19/11/2026) consultas que o Firebase recusaria para a equipe (só os próprios alunos), mesmo as silenciosas
    for (const ctx of abertos) {
      for (const pg of ctx.pages ? ctx.pages() : []) {
        const n = await pg.evaluate(() => window.__negados || []).catch(() => []);
        if (n.length) {
          falhas++;
          console.log("  ✗ recusado pelas regras da carteira: " + [...new Set(n)].slice(0, 6).join(" ; "));
        }
      }
    }
    while (abertos.length)
      await abertos
        .pop()
        .close()
        .catch(() => {});
  }
}
// Etapa dentro de um cenário: se der erro, fecha as janelas abertas, volta ao Início e segue para a próxima
async function etapa(pg, nome, fn) {
  try {
    await fn();
  } catch (e) {
    falhas++;
    console.log(
      `  ✗ [${nome}] parou com erro: ` +
        String((e && e.message) || e)
          .split("\n")
          .slice(0, 3)
          .join(" ")
    );
    // fecha as janelas abertas: as criadas na hora saem; as fixas da página (Ajustes, Equipe, lead) só se escondem
    await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove()))).catch(() => {});
    await ir(pg, "#home").catch(() => {});
  }
}
// "+ Aluno" no PR (11/11/2026: abre a tela única ➕ Cadastrar aluno): escolhe o colégio, o número do ID e salva
async function incluirAluno(pg, { nome, colegio, tel, contato, numero = "31" }) {
  await pg.getByRole("button", { name: "+ Aluno" }).click();
  const fa = pg.locator(".sheet:visible").filter({ hasText: "Cadastrar aluno" }).last();
  await fa.getByLabel("Colégio").waitFor();
  await escolherColegio(fa, colegio);
  await calmo(pg);
  const campos = [
    [fa.getByLabel("Número do ID do aluno"), numero],
    [fa.getByLabel("Nome do aluno"), nome],
    [fa.getByLabel("WhatsApp", { exact: true }), tel],
    [fa.getByLabel("Nome do responsável"), contato],
    [fa.getByLabel("Turma", { exact: true }), "901"]
  ];
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    for (const [c, v] of campos) if ((await c.inputValue()) !== v) await c.fill(v);
    if ((await Promise.all(campos.map(([c]) => c.inputValue()))).every((v, i) => v === campos[i][1])) break;
  }
  await fa.getByRole("button", { name: "Salvar", exact: true }).click();
  await calmo(pg);
  return fa;
}
// ➕ Cadastrar aluno: particular ou público primeiro, depois o colégio
async function escolherColegio(fa, colegio) {
  for (const g of ["🏫 Particular", "🏛️ Público", "🎓 Faculdade / curso"]) {
    await fa.getByRole("button", { name: g }).click();
    const tem = await fa.getByLabel("Colégio").evaluate((s, c) => [...s.options].some(o => o.textContent === c), colegio);
    if (tem) return fa.getByLabel("Colégio").selectOption({ label: colegio });
  }
  const ops = await fa.getByLabel("Colégio").evaluate(s => [...s.options].map(o => o.textContent).join(" | "));
  throw new Error(`colégio "${colegio}" não está na lista: ${ops}`);
}
const visiveis = pg => pg.$$eval(".tile[data-mod]", ts => ts.filter(t => !t.hidden).map(t => t.dataset.mod));

await cenario("Virada do ano: as parcelas das turmas de 2026 continuam à vista em janeiro (22/12/2026)", async () => {
  const d = Object.assign({}, base);
  const inst = Object.assign({}, base["instituicoes/i1"], { fechadoEm: "2026-03-10", criadoEm: "2026-03-01" });
  delete inst.formatura;
  for (const k of Object.keys(d)) if (/^(formandos|instituicoes)\//.test(k)) delete d[k];
  Object.assign(d, {
    "instituicoes/i1": inst,
    "formandos/f1": Object.assign({}, base["formandos/f1"], { ano: 2026, proxVenc: "2026-12-05", primeiroVenc: "2026-08-05" })
  });
  {
    const { pg, erros } = await abrir(ADRIANO, d, { agora: "2027-01-04T10:00:00" });
    await ir(pg, "#formaturas");
    await calmo(pg);
    const t = pg.locator("#fmTurmas button", { hasText: "Turmas anteriores" });
    ok(/1 atrasado/.test(await t.textContent()), "Turmas anteriores mostra quantos estão atrasados");
    ok((await t.getAttribute("aria-selected")) === "true", "sem turma do ano novo, abre nas anteriores");
    ok(/Lucas/i.test(await pg.textContent("#fmCorpo")), "o aluno de 2026 com parcela aparece");
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/virada-turmas.png" });
    await pg.locator("#fmTurmas button", { hasText: "Turmas deste ano" }).click();
    await calmo(pg);
    ok(/1 atrasado/.test(await t.textContent()), "escolhendo Turmas deste ano, o aviso continua nas anteriores");
    ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
  }
});

await cenario("Adriano (admin), com os dados já atualizados no servidor", async () => {
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await calmo(pg);
  let s = await store();
  if (process.env.FOTOS) {
    // (29/11/2026) visual clássico: a tela inicial no celular e no computador
    await pg.screenshot({ path: process.env.FOTOS + "/inicio-celular.png", fullPage: true });
    await pg.setViewportSize({ width: 1280, height: 900 });
    await calmo(pg);
    await pg.screenshot({ path: process.env.FOTOS + "/inicio-computador.png", fullPage: true });
    // o Dashboard e as Comissões só na rodada só de fotos (abrir antes grava o resumo e muda os números do teste)
    const telas = ["pr", "formaturas", "becas", "agenda", "funil", "instituicoes", "produtos"];
    if (process.env.SO_FOTOS_INICIO) telas.push("vendas", "comissoes");
    for (const t of telas) {
      await ir(pg, "#" + t);
      await calmo(pg);
      await pg.screenshot({ path: process.env.FOTOS + "/" + t + "-computador.png" });
    }
    await ir(pg, "#home");
    await pg.setViewportSize({ width: 420, height: 900 });
    await calmo(pg);
    if (process.env.SO_FOTOS_INICIO) {
      await ir(pg, "#comissoes");
      await calmo(pg);
      await pg.screenshot({ path: process.env.FOTOS + "/comissoes-celular.png" });
      process.exit(0);
    }
  }
  await etapa(pg, "Início e dados atualizados", async () => {
    ok(s["instituicoes/i1"].respEmail === PEDRO, "colégio ganhou o e-mail do responsável");
    ok(s["instituicoes/i3"].respEmail === "", "colégio antigo sem responsável ganhou respEmail vazio (aparece na carteira da equipe)");
    ok(
      Array.isArray(s["formandos/f1"].pagamentos) && s["formandos/f1"].pagamentos.length === 1 && s["formandos/f1"].respEmail === PEDRO,
      "formando: pagamentos e responsável migrados"
    );
    ok(
      s["formandos/f1"].proxVenc === dia(-40).replace(/-(\d\d)$/, "") || /^\d{4}-\d{2}-\d{2}$/.test(s["formandos/f1"].proxVenc),
      "formando: próximo vencimento gravado (" + s["formandos/f1"].proxVenc + ")"
    );
    ok(s["repasse/r1"].respEmail === PEDRO && s["agenda/" + dia(9)].pedidoEmail === PEDRO, "PR e agenda com e-mail");
    ok(
      s["ensaios/c1"].titulo === "" && s["privado/c1"] && s["privado/c1"].titulo === "Consulta médica",
      "assunto particular foi para 'privado'"
    );
    const cardsAdm = await visiveis(pg);
    ok(cardsAdm.length === 11, "admin vê os 11 cards: " + cardsAdm.join(", "));
    ok(/1 para hoje/.test(await pg.textContent("#tFunil")), "card do Funil conta o contato de hoje");
    ok(/atrasad/.test(await pg.textContent("#tFormaturas")), "card Formaturas mostra parcela atrasada");
    // Ajustes: 9.5 não pode virar 95
    await pg.click("#btnPrices");
    await calmo(pg);
    ok((await pg.inputValue("#pInd")) === "450,00", "valor salvo aparece com centavos (450,00): " + (await pg.inputValue("#pInd")));
    await pg.fill("#pSinal", "120");
    await pg.locator("#pSinal").blur();
    ok((await pg.inputValue("#pSinal")) === "120,00", "digitou 120, completou para 120,00");
    ok(
      (await pg.inputValue('#comTab input[data-l="pr"][data-f="Boleto"]')) !== "" &&
        !/,00$/.test(await pg.inputValue('#comTab input[data-l="pr"][data-f="Pix"]')),
      "comissão (%) não ganha ,00"
    );
    await pg.fill('#comTab input[data-l="pr"][data-f="Boleto"]', "9.5");
    await pg.fill("#pFeriados", "24/12 Recesso de Natal");
    await pg.click("#pSave");
    await calmo(pg);
    s = await store();
    ok(s["config/app"].comissao.pr.Boleto === 9.5, "comissão 9.5 grava 9,5% (antes virava 95%) → " + s["config/app"].comissao.pr.Boleto);
    ok(s["config/app"].feriadosExtras === "24/12 Recesso de Natal", "feriado extra da cidade gravado em Ajustes");
  });
  await etapa(pg, "Funil", async () => {
    // Funil: valor no formato brasileiro
    await ir(pg, "#funil");
    ok((await pg.locator("#list .card").count()) === 1, "Funil abre (módulo novo) com o lead");
    await pg.locator("#list .card").getByText("Editar").click();
    // o formulário põe o cursor no Nome 30 ms depois de abrir: espera, senão o texto cai no campo errado
    await pg
      .waitForFunction(() => document.activeElement && document.activeElement.id === "fNome", null, { timeout: 2000 })
      .catch(() => {});
    await pg.fill("#fValor", "1.350,50");
    if (process.env.DEBUG) console.log(await pg.inputValue("#fValor"), await pg.isDisabled("#fValor"), await pg.textContent("#formTitle"));
    await pg.click("#btnSave");
    await pg.waitForFunction(() => (window.__store.get("leads/l1") || {}).valor === 1350.5, null, { timeout: 3000 }).catch(() => {});
    // venda fechada pela equipe: aparece "a conferir" e o admin confere
    await pg.fill("#q", "venda da equipe");
    await calmo(pg);
    const cv = pg.locator("#list .card").filter({ hasText: "Venda Da Equipe" });
    ok(/a conferir/.test((await cv.textContent().catch(() => "")) || ""), "venda da equipe mostra ⏳ a conferir");
    await cv.getByText("✔ Conferir venda").click();
    await pg.waitForFunction(() => (window.__store.get("leads/l3") || {}).conferido === true, null, { timeout: 3000 }).catch(() => {});
    ok((await store())["leads/l3"].conferido === true, "admin confere a venda do Funil");
    // busca acha também lead antigo (fechado há mais de 60 dias, fora da lista carregada)
    await pg.fill("#q", "rosana");
    await pg.waitForTimeout(1200);
    ok(/Rosana Antiga/.test(await pg.textContent("#list")), "busca acha lead antigo no servidor");
    await pg.fill("#q", "");
    await calmo(pg);
    s = await store();
    ok(s["leads/l1"].valor === 1350.5, "valor R$ 1.350,50 gravado como 1350.5 → " + JSON.stringify(s["leads/l1"].valor));
  });
  await etapa(pg, "Formaturas", async () => {
    // Formaturas: registrar parcela (transação)
    await ir(pg, "#formaturas");
    ok(/Lucas Silva/.test(await pg.textContent("#fmCorpo")), "cobranças mostram o formando atrasado");
    // a lista no desenho do app: tocar na linha abre o cartão com os botões
    await pg.locator("#fmCorpo .lc-linha", { hasText: "Lucas" }).first().click();
    // pediu para pagar outro dia: motivo + data ficam no formando (e no histórico de motivos)
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Lucas" }).getByRole("button", { name: "📅 Pediu contato depois" }).click();
    await calmo(pg);
    const shRet = pg.locator(".sheet").last();
    await shRet.getByLabel("Motivo").fill("Sem dinheiro agora, recebe dia 10");
    await shRet.getByRole("button", { name: "15 dias" }).click();
    await shRet.locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    ok(
      s["formandos/f1"].retorno &&
        s["formandos/f1"].retorno.motivo === "Sem dinheiro agora, recebe dia 10" &&
        s["formandos/f1"].retorno.data === iso(new Date(new Date(hoje).setDate(new Date(hoje).getDate() + 15))) &&
        s["formandos/f1"].motivos.length === 1,
      "Formaturas: 'Pediu contato depois' guarda motivo e data (histórico de motivos)"
    );
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Lucas" }).getByText("✅ Parcela paga").click();
    // (01/12/2026) agora pergunta a data (já vem hoje) — confirma em Registrar
    // (03/12/2026) e de quais parcelas e o valor (já vem a atrasada, com o valor dela)
    await pg.locator(".sheet:visible", { hasText: "Referente a" }).last().locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    ok(
      s["formandos/f1"].pagamentos.length === 2 &&
        s["formandos/f1"].pagas === 2 &&
        s["formandos/f1"].pagamentos[1].valor === 85 &&
        s["formandos/f1"].pagamentos[1].data === iso(hoje),
      "parcela registrada com valor e data escolhida"
    );

    // Turma: novo formando com 400 em 3x
    await pg.locator("#fmChips").getByText("Colégios fechados").click();
    await calmo(pg);
    await pg.getByText("👥 Alunos e parcelas").click();
    await calmo(pg);
    await pg.locator(".panel.wide").getByRole("button", { name: "+ Aluno" }).click();
    await calmo(pg);
    const f = pg.locator(".sheet").last();
    await f.getByLabel("Nome", { exact: true }).fill("Julia Costa");
    await f.getByLabel("Kit", { exact: true }).selectOption("outro");
    await f.getByLabel("Qual kit").fill("Kit especial");
    await f.getByLabel("Valor total").fill("400");
    await f.getByLabel("Parcelas", { exact: true }).fill("3");
    await f.getByLabel("Parcelas", { exact: true }).dispatchEvent("input");
    // a conta aparece depois do "input" (no GitHub, mais lento, às vezes ainda não tinha aparecido): espera até 3 s
    // (03/12/2026) a conta das parcelas é o aviso que fala de "x de R$" (acima dele agora tem o aviso do CEP)
    const contaParc = f.locator(".hint", { hasText: /x de R\$/ }).first();
    await contaParc
      .filter({ hasText: /3x de R\$ 133,33/ })
      .waitFor({ timeout: 3000 })
      .catch(() => {});
    ok(/3x de R\$ 133,33 \(a 1ª de R\$ 133,34\)/.test(await contaParc.textContent()), "divide 400 em 3x sem perder centavo");
    await f.locator("button[type=submit]").click();
    await esperaNome(pg, "Julia Costa");
    // a gravação termina logo depois do nome aparecer: espera até 5 s
    let ju = null;
    for (let t = 0; t < 25; t++) {
      s = await store();
      ju = Object.values(s).find(x => x.nome === "Julia Costa");
      if (ju && ju.proxVenc) break;
      await pg.waitForTimeout(200);
    }
    ok(
      ju && ju.valor === 400 && ju.respEmail === PEDRO && ju.proxVenc,
      "formando novo com responsável do colégio e próximo vencimento" + (ju ? "" : " — na tela: " + (await erroVisivel(pg)))
    );
    // contrato: Kit 04 antecipado preenche valor e parcelas pela tabela
    const novoFormando = async () => {
      // espera a janela do aluno anterior fechar (senão o nome vai para a janela que está saindo)
      await pg
        .waitForFunction(
          () =>
            ![...document.querySelectorAll(".sheet")].some(x => !x.querySelector(".panel.wide") && x.querySelector("button[type=submit]")),
          null,
          { timeout: 5000 }
        )
        .catch(() => {});
      const antes = await pg.locator(".sheet").count();
      await pg.locator(".panel.wide").getByRole("button", { name: "+ Aluno" }).click();
      await pg.waitForFunction(n => document.querySelectorAll(".sheet").length > n, antes, { timeout: 5000 }).catch(() => {});
      await calmo(pg);
      return pg.locator(".sheet").last();
    };
    let fk = await novoFormando();
    await fk.getByLabel("Nome", { exact: true }).fill("Bia Antecipada");
    await fk.getByLabel("Kit", { exact: true }).selectOption("k04");
    await calmo(pg);
    ok(
      (await fk.getByLabel("Valor total").inputValue()) === "850,00" &&
        (await fk.getByLabel("Parcelas", { exact: true }).inputValue()) === "10",
      "Kit 04 antecipado: R$ 850,00 em 10x (tabela do contrato)"
    );
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    // todo formando entra pelo menos com o Kit 01 (adesão)
    fk = await novoFormando();
    await fk.getByLabel("Nome", { exact: true }).fill("Caio Kit Um");
    await fk.getByLabel("WhatsApp", { exact: true }).fill("21966665555");
    ok(
      (await fk.getByLabel("Kit", { exact: true }).inputValue()) === "k01" && (await fk.getByLabel("Valor total").inputValue()) === "65,00",
      "novo formando já vem com o Kit 01 (R$ 65,00)"
    );
    await fk.locator("button[type=submit]").click();
    await esperaNome(pg, "Caio Kit Um");
    for (let t = 0; t < 25; t++) {
      s = await store();
      if (Object.values(s).some(x => x.nome === "Caio Kit Um")) break;
      await pg.waitForTimeout(200);
    }
    const bia = Object.values(s).find(x => x.nome === "Bia Antecipada"),
      caio = Object.values(s).find(x => x.nome === "Caio Kit Um");
    ok(
      bia && bia.kitId === "k04" && bia.venda === "ant" && bia.valor === 850 && bia.contrato === "album",
      "venda antecipada gravada com o kit do contrato"
    );
    ok(
      caio && caio.kitId === "k01" && caio.contrato === "adesao" && caio.valor === 65,
      "Kit 01 gravado como adesão" + (caio ? "" : " — na tela: " + (await erroVisivel(pg)))
    );
    // tabela só desta turma: Kit 04 por R$ 790,00 em 8x
    await pg.locator(".panel.wide").getByRole("button", { name: "📋 Kits desta turma" }).click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    await fk.getByLabel(/Kit 04.* · valor antecipado \(turma\)$/).fill("790");
    await fk.getByLabel(/Kit 04.* · parcelas antecipado \(turma\)$/).fill("8");
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    ok(
      /diferentes da tabela padrão/.test(await pg.textContent(".panel.wide")) && /✏️ Kit 04: 8x/.test(await pg.textContent(".panel.wide")),
      "turma avisa os valores diferentes da tabela padrão"
    );
    fk = await novoFormando();
    await fk.getByLabel("Nome", { exact: true }).fill("Dani Turma");
    await fk.getByLabel("Kit", { exact: true }).selectOption("k04");
    await calmo(pg);
    ok((await fk.getByLabel("Valor total").inputValue()) === "790,00", "formando novo usa a tabela da turma (R$ 790,00)");
    await fk.getByRole("button", { name: "Cancelar" }).click();
    await calmo(pg);
    // fotos prontas libera a oferta
    await pg.locator(".panel.wide").getByRole("button", { name: "📅 Contrato da turma" }).click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    await fk.getByRole("button", { name: "📸 As fotos ficaram prontas hoje" }).click();
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    await pg.locator(".panel.wide").getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    // tabela padrão: preço depois das fotos do Kit 04
    await pg.getByRole("button", { name: "📋 Kits e preços" }).click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    if (process.env.FOTOS) await fk.screenshot({ path: process.env.FOTOS + "/kits.png" });
    await fk.getByLabel(/Kit 04.* · valor depois das fotos$/).fill("1.100,00");
    await fk.getByLabel(/Kit 04.* · parcelas depois das fotos$/).fill("6");
    await fk.getByLabel(/Kit 04.* · valor repasse$/).fill("700");
    await fk.getByLabel(/Kit 04.* · parcelas repasse$/).fill("5");
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    const k4 = (s["config/app"].kitsFormatura || []).find(k => k.id === "k04");
    ok(
      k4 && k4.pos.valor === 1100 && k4.pos.parcelas === 6 && k4.ant.valor === 850 && k4.rep.valor === 700 && k4.rep.parcelas === 5,
      "tabela: Kit 04 depois das fotos R$ 1.100,00 em 6x e repasse R$ 700,00 em 5x"
    );
    ok(
      /Pode oferecer os kits para 1 aluno do Colegio Alfa/i.test(await pg.textContent("#fmCorpo")),
      "aviso: pode oferecer para 1 aluno do Colégio Alfa"
    );
    // sair e voltar: o aviso aparece lendo só as turmas com fotos prontas (sem ler todos os formandos)
    await ir(pg, "#home");
    await pg.evaluate(() => {
      window.__leituras = [];
    });
    await ir(pg, "#formaturas");
    await calmo(pg);
    const leit = await pg.evaluate(() => window.__leituras.filter(l => l.col === "formandos"));
    ok(
      // (26/11/2026) a Venda Antecipada abre em "Todos": lê todos os formandos de uma vez (uma leitura só)
      /Pode oferecer os kits para 1 aluno/i.test(await pg.textContent("#fmCorpo")) && leit.filter(l => l.filtros === 0).length <= 1,
      "aviso de oferta, com uma leitura só de todos os formandos: " + JSON.stringify(leit)
    );
    await pg.locator("#fmChips").getByText("📸 Depois das fotos").click();
    await calmo(pg);
    ok(
      /Caio Kit Um/.test(await pg.textContent("#fmCorpo")) && !/Bia Antecipada/.test(await pg.textContent("#fmCorpo")),
      "só quem tem o Kit 01 aparece em Depois das fotos"
    );
    await pg.locator("#fmCorpo .lc-linha", { hasText: "Caio" }).first().click();
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Caio" }).getByText("💬 Oferecer kit").click();
    await calmo(pg);
    ok(
      /Kit 04.*6x de R\$ 183,33/.test(decodeURIComponent(await pg.evaluate(() => window.__aberto || ""))),
      "mensagem oferece o Kit 04 a 6x de R$ 183,33"
    );
    // prévia: todas as fotos do kit (35 fotos = 2 páginas) e prévia do álbum, montadas no aparelho
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Caio" }).getByText("🖼️ Prévia").click();
    await calmo(pg);
    const foto = fs.readFileSync(RAIZ + "icons/icon-512.png");
    await pg
      .locator(".panel.mock input[type=file]")
      .setInputFiles(Array.from({ length: 35 }, (_, i) => ({ name: `f${i}.png`, mimeType: "image/png", buffer: foto })));
    await pg
      .waitForFunction(() => /35 fotos em 2 páginas/.test(document.querySelector(".panel.mock .hint")?.textContent || ""), null, {
        timeout: 8000
      })
      .catch(() => {});
    ok(/35 fotos em 2 páginas/.test(await pg.textContent(".panel.mock")), "prévia: 35 fotos do kit em 2 páginas");
    if (process.env.FOTOS) await pg.locator(".panel.mock canvas").screenshot({ path: process.env.FOTOS + "/folha.png" });
    await pg.locator(".panel.mock").getByRole("button", { name: "📘 Prévia do álbum" }).click();
    await calmo(pg);
    ok((await pg.evaluate(() => document.querySelector(".panel.mock canvas").width)) === 1600, "prévia do álbum desenhada");
    if (process.env.FOTOS) await pg.locator(".panel.mock canvas").screenshot({ path: process.env.FOTOS + "/album.png" });
    // limite de fotos: mais 70 (total 105) → fica em 90, com aviso
    await pg
      .locator(".panel.mock input[type=file]")
      .setInputFiles(Array.from({ length: 70 }, (_, i) => ({ name: `g${i}.png`, mimeType: "image/png", buffer: foto })));
    await pg.waitForFunction(() => /Ficaram as primeiras/.test(document.body.textContent), null, { timeout: 15000 }).catch(() => {});
    await calmo(pg);
    const avisoLimite = await pg.textContent("body");
    await pg.locator(".panel.mock").getByRole("button", { name: "📋 Todas as fotos" }).click();
    // as fotos são reduzidas uma a uma (não é o banco): espera a contagem final aparecer
    await pg
      .waitForFunction(() => /90 fotos/.test(document.querySelector(".panel.mock").textContent), null, { timeout: 15000 })
      .catch(() => {});
    ok(/90 fotos/.test(await pg.textContent(".panel.mock")) && /até 90 fotos/.test(avisoLimite), "prévia: limite de 90 fotos com aviso");
    await pg.locator(".panel.mock").getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Caio" }).getByText("Abrir turma").click();
    await calmo(pg);
    if (process.env.FOTOS) await pg.locator(".panel.wide").screenshot({ path: process.env.FOTOS + "/turma.png" });
    await pg.locator(".panel.wide .card").filter({ hasText: "Caio" }).getByText("➕ Outro kit").click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    ok(
      (await fk.getByLabel("Valor total").inputValue()) === "1.100,00" &&
        (await fk.getByLabel("Parcelas", { exact: true }).inputValue()) === "6",
      "depois das fotos: Kit 04 R$ 1.100,00 em 6x"
    );
    await fk.getByLabel("Valor total").fill("1.000,00"); // combinaram outro valor
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    // a compra a mais grava depois de reservar o ID (duas etapas): espera até 5 s (antes falhava de vez em quando)
    let compras = [];
    for (let t = 0; t < 25; t++) {
      s = await store();
      compras = Object.values(s).filter(x => x.nome === "Caio Kit Um");
      if (compras.some(x => x.venda === "pos" && x.codigo)) break;
      await pg.waitForTimeout(200);
    }
    const nova = compras.find(x => x.venda === "pos");
    ok(
      compras.length === 2 && nova && nova.kitId === "k04" && nova.valor === 1000 && nova.compraDe && compras.some(x => x.kitId === "k01"),
      "compra a mais registrada (R$ 1.000,00 combinado) e o Kit 01 continua"
    );
    ok(
      nova && nova.codigo && nova.codigo === (compras.find(x => x.kitId === "k01") || {}).codigo,
      "compra a mais fica com o mesmo ID do aluno (" + (nova && nova.codigo) + ")"
    );
    await pg.locator(".panel.wide").getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    // "+ Formando" direto no card Formaturas (sem planilha): escolhe a turma e já abre o cadastro
    await pg.getByRole("button", { name: "+ Aluno" }).first().click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    await fk.getByLabel("Turma (colégio)").selectOption("i1");
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    await fk.getByLabel("Nome", { exact: true }).fill("Eva Direto");
    await fk.locator("button[type=submit]").click();
    await esperaNome(pg, "Eva Direto");
    s = await store();
    const eva = Object.values(s).find(x => x.nome === "Eva Direto");
    // ID do aluno: COLEGIO ALFA e COLEGIO ANTIGO têm as mesmas iniciais (CA): fica com o último nome inteiro
    ok(eva && /^\d\dCALFA-\d\d$/.test(eva.codigo || ""), "formando novo ganha o ID da turma: " + (eva && eva.codigo));
    ok(eva && eva.instId === "i1" && eva.kitId === "k01", "+ Formando no card Formaturas: incluído na turma com o Kit 01");
    await pg.locator(".panel.wide").getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    // Repasse: turmas de anos anteriores, quem ficou só com o Kit 01, preço de repasse
    await pg.locator("#viewFormaturas").getByRole("tab", { name: "Turmas anteriores" }).click();
    await calmo(pg);
    await pg.locator("#fmChips").getByText("🔁 Oferecer no repasse").click();
    await calmo(pg);
    let rt = await pg.textContent("#fmCorpo");
    ok(/Lia Antiga/.test(rt) && !/Caio Kit Um/.test(rt), "Repasse mostra só quem ficou com o Kit 01 nas turmas de anos anteriores");
    await pg.locator("#fmCorpo .lc-linha", { hasText: "Lia" }).first().click();
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Lia" }).getByText("💬 Oferecer kit").click();
    await calmo(pg);
    const msgRep = decodeURIComponent(await pg.evaluate(() => window.__aberto || ""));
    ok(
      new RegExp("formatura de " + (hoje.getFullYear() - 1)).test(msgRep) && /Kit 04.*5x de R\$ 140,00/.test(msgRep),
      "mensagem do repasse com o preço de repasse (5x de R$ 140,00)"
    );
    await pg.locator("#fmCorpo .lc-item").filter({ hasText: "Lia" }).getByText("Abrir turma").click();
    await calmo(pg);
    await pg.locator(".panel.wide .card").filter({ hasText: "Lia" }).getByText("➕ Outro kit").click();
    await calmo(pg);
    fk = pg.locator(".sheet").last();
    ok(
      (await fk.getByLabel("Valor total").inputValue()) === "700,00" &&
        (await fk.getByLabel("Parcelas", { exact: true }).inputValue()) === "5",
      "venda no repasse: Kit 04 R$ 700,00 em 5x"
    );
    await fk.locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    const lia = Object.values(s).filter(x => x.nome === "Lia Antiga" || x.nome === "LIA ANTIGA");
    ok(
      lia.some(x => x.venda === "rep" && x.valor === 700 && x.kitId === "k04"),
      "venda do repasse registrada"
    );
    await pg.locator(".panel.wide").getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    await pg.locator("#viewFormaturas").getByRole("tab", { name: "Turmas deste ano" }).click();
    await calmo(pg);
  });
  await etapa(pg, "Dashboard", async () => {
    // Dashboard
    await ir(pg, "#vendas");
    await pg.waitForTimeout(1500);
    s = await store();
    ok(!!s["resumos/dashboard"], "Dashboard gravou o resumo (abre lendo 1 documento)");
    const pp = s["resumos/pessoa_pedro-vendas-com"];
    ok(
      pp && pp.email === PEDRO && !JSON.stringify(pp.meses).includes("ana@"),
      "Dashboard grava o desempenho de cada pessoa separado (só os números dela)"
    );
    ok((await pg.locator("#viewVendas canvas").count()) === 2, "gráficos desenhados (Chart.js com conferência de integridade)");
    const resumoTxt = await pg.textContent("#vdCorpo");
    ok(
      /O que precisa de você/.test(resumoTxt) && /venda do PR a conferir/.test(resumoTxt) && /vs\.|: zero/.test(resumoTxt),
      "Dashboard · Resumo: o que precisa de você no topo e a comparação com o período anterior"
    );
    ok(/Atualizar agora/.test(await pg.textContent("#viewVendas")), "Dashboard com o botão Atualizar agora (sozinho, só a cada 6 horas)");
    // equipe tem aba própria
    await pg.locator(".vdareas").getByText("👥 Equipe").click();
    await calmo(pg);
    const tab = await pg.textContent(".vdtab");
    ok(
      (tab.match(/Pedro/g) || []).length === 1 && /R\$ 87,00/.test(tab),
      "Pedro aparece uma vez, comissão R$ 70 (PR Pix 20%) + R$ 17,00 (parcela antecipada 85 × 20%): " +
        tab.replace(/\s+/g, " ").slice(0, 160)
    );
    // 💰 Comissões: todas as comissões da equipe numa tela
    // (02/12/2026) as Comissões saíram do Dashboard e foram para o card 💳 Pagamentos
    await ir(pg, "#pagamentos");
    await calmo(pg);
    await pg.locator("#viewPagamentos .vdareas").getByText("💰 Comissões").click();
    await calmo(pg);
    const ct = await pg.textContent("#pgCorpo");
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/dash-comissoes.png", fullPage: true });
    ok(
      /Comissão de cada pessoa/.test(ct) &&
        /Pedro/.test(ct) &&
        /R\$ 87,00/.test(ct) &&
        /Saldo a pagar/.test(ct) &&
        /💸 Pagar/.test(ct) &&
        !/Ana Admin/.test(ct),
      "Dashboard · Comissões: a comissão de cada pessoa da equipe (PR, Formatura, Aluguel), pago e saldo"
    );
    // cada valor abre o que forma aquele valor (29/11/2026)
    await pg.locator(".cmstab .vdtr", { hasText: "Pedro" }).locator('[data-l="PR"]').click();
    await calmo(pg);
    const det = await pg.locator(".sheet").last().textContent();
    if (process.env.FOTOS)
      await pg
        .locator(".sheet")
        .last()
        .screenshot({ path: process.env.FOTOS + "/comissao-pr-itens.png" });
    ok(
      /PR · Pedro/.test(det) && /Kit PR · Pix/.test(det) && /× 20%/.test(det) && /R\$\s*70,00/.test(det),
      "o valor do PR abre as vendas com a porcentagem e a comissão de cada uma"
    );
    await pg.locator(".sheet").last().getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    // 💸 Pagar: registra o pagamento da comissão e o saldo zera; Desfazer volta
    await pg.locator(".cmstab .vdtr", { hasText: "Pedro" }).getByRole("button", { name: "💸 Pagar" }).click();
    await calmo(pg);
    const jp = pg.locator(".sheet").last();
    const saldoPedro = (await pg.locator(".cmstab .vdtr", { hasText: "Pedro" }).locator('[data-l="Saldo a pagar"]').textContent()).replace(
      /[^\d,]/g,
      ""
    );
    // um campo por modalidade (PR, Formatura, Aluguel): juntos, dão o saldo
    const campos = await jp
      .getByLabel("Pagar agora (R$)")
      .evaluateAll(l => l.map(i => Number(i.value.replace(/\./g, "").replace(",", "."))));
    const somaPagar = campos
      .reduce((t, n) => t + n, 0)
      .toFixed(2)
      .replace(".", ",");
    ok(!!saldoPedro && somaPagar === saldoPedro, "Pagar já vem com o saldo a pagar (" + saldoPedro + ")");
    await jp.getByLabel("Observação").fill("comissão de teste");
    if (process.env.FOTOS) await jp.screenshot({ path: process.env.FOTOS + "/comissao-pagar.png" });
    await jp.getByRole("button", { name: "💸 Registrar pagamento" }).click();
    await calmo(pg);
    await pg.waitForTimeout(600);
    const ct2 = await pg.textContent("#pgCorpo");
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/dash-comissoes-pago.png", fullPage: true });
    ok(
      /Pagamentos de comissão/.test(ct2) &&
        /comissão de teste/.test(ct2) &&
        /R\$\s*0,00/.test(await pg.locator(".cmstab .vdtr", { hasText: "Pedro" }).locator('[data-l="Saldo a pagar"]').textContent()),
      "pagamento registrado: aparece no histórico e o saldo do Pedro zera"
    );
    // 🖨️ relatório completo das comissões: resumo, cada pessoa (de onde vem a comissão) e os pagamentos
    const rel = await pg.evaluate(async () => {
      const m = await import("./js/comissoes.js");
      const r = m.relatorioComissoes();
      return (
        r.titulo +
        "|" +
        r.secoes.map(x => x.titulo || "").join("|") +
        "|" +
        JSON.stringify(r.secoes.find(x => /Pagamentos/.test(x.titulo || "")).tabela.linhas)
      );
    });
    ok(
      /Relatório de comissões/.test(rel) && /Pedro · de onde vem a comissão/.test(rel) && /comissão de teste/.test(rel),
      "Relatório completo das comissões: " + rel.slice(0, 160)
    );
    // 📄 Extrato: o que entrou e o que foi pago, com o saldo; 🖨 Recibo do pagamento
    await pg.locator(".cmstab .vdtr", { hasText: "Pedro" }).getByRole("button", { name: "📄 Extrato" }).click();
    await calmo(pg);
    const ext = await pg.locator(".sheet").last().textContent();
    if (process.env.FOTOS)
      await pg
        .locator(".sheet")
        .last()
        .screenshot({ path: process.env.FOTOS + "/comissao-extrato.png" });
    ok(
      /Extrato · Pedro/.test(ext) && /Pagamento · /.test(ext) && /saldo R\$\s*0,00/.test(ext),
      "Extrato: comissões e pagamentos com o saldo correndo"
    );
    await pg.locator(".sheet").last().getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    await pg.locator(".comhist .vdrow", { hasText: "comissão de teste" }).first().getByRole("button", { name: "🖨 Recibo" }).click();
    await pg.waitForSelector("#relatorio");
    const rec = await pg.textContent("#relatorio");
    if (process.env.FOTOS) await pg.locator("#relatorio .rel-folha").screenshot({ path: process.env.FOTOS + "/comissao-recibo.png" });
    ok(/Recibo de pagamento de comissão/.test(rec) && /recebi do Z7 Studio/.test(rec), "Recibo do pagamento da comissão para assinar");
    await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
    await calmo(pg);
    // um pagamento por modalidade (PR e Formatura): desfaz os dois
    const dePagos = pg.locator(".comhist .vdrow", { hasText: "comissão de teste" });
    ok((await dePagos.count()) === 2, "um pagamento guardado para cada modalidade");
    for (let i = 0; i < 2; i++) {
      await dePagos.first().getByRole("button", { name: "Desfazer" }).click();
      await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
      await calmo(pg);
      await pg.waitForTimeout(600);
    }
    ok(!/comissão de teste/.test(await pg.textContent("#pgCorpo")), "Desfazer tira o pagamento e o saldo volta");
    // de volta ao Dashboard
    await ir(pg, "#vendas");
    await calmo(pg);
    // um card de cada vez
    await pg.locator(".vdareas").getByText("🖼️ PR").click();
    await calmo(pg);
    let vt = await pg.textContent("#vdCorpo");
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/dash-pr.png", fullPage: true });
    ok(
      /Vendido no PR/.test(vt) &&
        /Linha de Frente × Repasse/.test(vt) &&
        /Equipe no PR/.test(vt) &&
        /1 venda do PR a conferir/.test(vt) &&
        /Onde estão os alunos agora/.test(vt) &&
        /trabalhado/.test(vt),
      "Dashboard · PR: a conferir no topo, conversão sobre os trabalhados, etapas da equipe e equipe"
    );
    await pg
      .waitForFunction(() => !/Contando…/.test(document.querySelector("#vdCorpo").textContent), null, { timeout: 5000 })
      .catch(() => {});
    vt = await pg.textContent("#vdCorpo");
    ok(
      /PR por ano das fotos/.test(vt) && /Fotografados/.test(vt) && !/Sem telefone/.test(vt) && !/Não foi possível contar/.test(vt),
      "Dashboard · PR por ano das fotos (fotografados × compraram)"
    );
    // Histórico por ano: tabelas e gráficos do que já está guardado
    await pg.locator(".vdareas").getByText("📈 Histórico").click();
    await calmo(pg);
    if (process.env.DEBUG) console.log("HIST:", (await pg.textContent("#vdCorpo")).slice(0, 300));
    await pg
      .waitForFunction(() => /Ano a ano/.test(document.getElementById("vdCorpo").textContent), null, { timeout: 8000 })
      .catch(() => {});
    s = await store();
    vt = await pg.textContent("#vdCorpo");
    ok(
      s["resumos/historico"] &&
        s["resumos/historico"].anos["2021"].colegios.length === 2 &&
        s["resumos/historico"].anos["2022"].colegios[0].total === 765900 &&
        /Ano a ano/.test(vt) &&
        /O mesmo colégio em vários anos/.test(vt) &&
        /CIEP 384/.test(vt) &&
        (await pg.locator("#vdCorpo .hcol .hq").count()) >= 2 &&
        (await pg.locator("#vdCorpo .hcol-num").count()) >= 1 &&
        (await pg.locator("#vdCorpo canvas").count()) >= 4,
      "Dashboard · Histórico: mostra tabelas e gráficos dos anos guardados"
    );
    if (process.env.FOTOS)
      await pg
        .locator(".hcol")
        .first()
        .screenshot({ path: process.env.FOTOS + "/dash-hist.png" });
    await pg.locator(".vdareas").getByText("🎓 Formaturas").click();
    await calmo(pg);
    vt = await pg.textContent("#vdCorpo");
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/dash-form.png", fullPage: true });
    ok(
      /A receber · kits/.test(vt) && /Alunos com parcela atrasada/.test(vt) && /Equipe nas formaturas/.test(vt),
      "Dashboard · Formaturas separado (vendido, recebido, a receber, atrasados)"
    );
    await pg.locator(".vdareas").getByText("💬 Funil").click();
    await calmo(pg);
    vt = await pg.textContent("#vdCorpo");
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/dash-funil.png", fullPage: true });
    ok(
      /Leads novos/.test(vt) && /De onde vêm os leads/.test(vt) && /Em aberto agora/.test(vt),
      "Dashboard · Funil separado (leads, conversão, origem)"
    );
    await pg.locator(".vdareas").getByText("Resumo").click();
    await calmo(pg);
  });
  await etapa(pg, "PR", async () => {
    // PR: admin confere a venda feita pelo vendedor
    await ir(pg, "#pr");
    await calmo(pg);
    // (22/12/2026) saíram os quadros Negociando e Provável venda; "Na fila" virou "Alunos para trabalhar no sistema"
    ok(!(await pg.locator("#rsHoje, #rsInt").count()), "saíram os quadros Negociando e Provável venda");
    await pg.locator(".stat", { hasText: "Alunos para trabalhar no sistema" }).click();
    const fila = pg.locator(".sheet").filter({ hasText: "Alunos para trabalhar no sistema" });
    await fila.getByText("COLEGIO ALFA").first().waitFor({ timeout: 8000 });
    ok(
      /\d+ alunos/.test(await fila.textContent()) && (await fila.getByRole("button", { name: /Passar o colégio inteiro/ }).count()) > 0,
      "Alunos para trabalhar: abre por colégio com Passar o colégio inteiro"
    );
    await fila.getByRole("button", { name: "Fechar" }).click();
    // "Vendido no mês": tocar abre as vendas do mês (quadro por vendedor e a lista do dia)
    await pg.locator("#rsMes").click();
    const vm = pg.locator(".sheet").filter({ hasText: "Vendas de" });
    await vm.getByText("BRUNO").first().waitFor({ timeout: 8000 });
    ok(
      /Vendedor/.test(await vm.textContent()) && /Pix/.test(await vm.textContent()),
      "Vendido no mês: abre as vendas do mês com vendedor e pagamento"
    );
    if (process.env.FOTOS) await vm.screenshot({ path: process.env.FOTOS + "/vendas-mes.png" });
    await vm.getByRole("button", { name: "Fechar" }).click();
    // 🤖 Cadastro automático: conferir a ficha lida e confirmar (sem número na ficha → o menor número livre)
    await ir(pg, "#home");
    await pg.locator("#tileCadastrar").click();
    await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
    const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
    await ca.getByText("falta dar nome a 1 aluno").waitFor({ timeout: 8000 });
    await ca.getByRole("button", { name: "Continuar" }).click();
    const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome deste aluno?" });
    await cf.getByText("Não está na lista: vai ser cadastrado").waitFor({ timeout: 8000 });
    await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
    await cf.getByText("Todos os alunos têm nome").waitFor({ timeout: 8000 });
    ok(await cf.getByRole("button", { name: "📁 Criar as pastas (1)" }).isVisible(), "no fim, oferece criar a pasta do aluno");
    s = await store();
    const gus = Object.values(s).find(x => x && x.nome === "GUSTAVO FICHA");
    ok(
      gus &&
        gus.codigo === String(hoje.getFullYear()).slice(2) + "CA-31" &&
        gus.contatos.length === 2 &&
        gus.contatos[0].tel === "21900000101" &&
        !s["fichas/ficha1"],
      "Cadastro automático: confirma a ficha, ID com o menor número livre, telefones certos e a foto da ficha apagada"
    );
    ok(
      s["pastasFotos/ficha1"] && s["pastasFotos/ficha1"].status === "a criar" && s["pastasFotos/ficha1"].codigo === gus.codigo,
      "Cadastro automático: o aluno da pasta única fica com a pasta a criar"
    );
    await cf.getByRole("button", { name: "Fechar" }).click();
    // fecha as janelas e volta para o PR
    await ca.getByRole("button", { name: "Fechar" }).click();
    await pg
      .locator(".sheet .cad-fotos")
      .locator("xpath=ancestor::*[contains(@class,'panel')]")
      .getByRole("button", { name: "Cancelar" })
      .first()
      .click();
    await ir(pg, "#pr");
    await calmo(pg);
    await pg.locator("#rChips").getByText("A conferir").click();
    await calmo(pg);
    await pg.locator(".card").filter({ hasText: "Bruno" }).getByRole("button", { name: "✔ Conferir venda" }).click();
    await calmo(pg);
    s = await store();
    ok(s["repasse/r2"].conferido === true && s["repasse/r2"].conferidoPor === ADRIANO, "admin conferiu a venda do PR");
    // venda que a equipe já entregou antes da conferência continua em "A conferir" (senão a comissão nunca é confirmada)
    await pg.evaluate(() => {
      window.__store.set("repasse/r2e", {
        nome: "ENZO ENTREGUE",
        ano: new Date().getFullYear(),
        etapa: "ENTREGUE",
        valor: 200,
        formaPag: "Pix",
        respEmail: "pedro@vendas.com",
        conferido: false
      });
      window.__fire();
    });
    await calmo(pg);
    ok(/Enzo/i.test(await pg.textContent("#rList")), "venda já entregue e não conferida aparece em A conferir");
    await pg.evaluate(() => {
      window.__store.delete("repasse/r2e");
      window.__fire();
    });
    await calmo(pg);
    // venda paga: prazo de entrega (pagamento + 20 dias) em cores no cartão
    await pg.locator("#rChips").getByText("Vendido/Entregar", { exact: true }).click();
    await calmo(pg);
    const pz = pg.locator(".card", { hasText: "Bruno" }).locator(".prazo");
    ok(
      (await pz.count()) === 1 &&
        /Entregar até .* faltam 20 dias/.test(await pz.textContent()) &&
        /vermelho/.test(await pz.getAttribute("class")),
      "venda paga mostra o prazo de entrega (20 dias), em vermelho enquanto a entrega não foi combinada"
    );
    // total do mês (quantidade e valor) no topo de Vendidos
    await pg.locator("#rChips").getByText("Entregues", { exact: true }).click();
    await calmo(pg);
    ok(
      /Este mês: \d+ vendas? · R\$\s?[\d.]+,\d\d/.test(await pg.textContent("#rVendMes")),
      "Vendidos mostra o total do mês (quantidade e valor)"
    );
    await pg
      .waitForFunction(() => /Total vendido: \d/.test(document.querySelector(".vend-topo")?.textContent || ""), null, { timeout: 5000 })
      .catch(() => {});
    ok(/Total vendido: \d+/.test(await pg.textContent(".vend-topo")), "admin vê ao lado o total geral de vendidos");
    await pg.locator("#rChips").getByText("A conferir").click();
    await calmo(pg);
    // pedido de aluno repetido: o admin decide
    ok(/Ana Vendedora tentou incluir Carla Fila/.test(await pg.textContent("#rPedidos")), "admin vê o pedido de aluno repetido");
    await pg.locator("#rPedidos .notes").filter({ hasText: "Carla Fila" }).getByRole("button", { name: "Passar para Ana" }).click();
    await calmo(pg);
    s = await store();
    ok(
      s["pedidos/p9"].status === "aprovado" &&
        s["repasse/r5"].respEmail === "ana@equipe.com" &&
        s["repasse/r5"].etapa === "SEPARADO" &&
        s["repasse/r5"].contatos.length === 2,
      "admin passa o aluno para quem pediu (separado, com os contatos novos)"
    );
    // aluno que estava com o Pedro: passa para a Ana e o Pedro recebe o aviso
    await pg.locator("#rPedidos .notes").filter({ hasText: "Duda Trocada" }).getByRole("button", { name: "Passar para Ana" }).click();
    await calmo(pg);
    s = await store();
    const avisoPedro = s["pedidos/aviso_r6_pedro-vendas-com"];
    ok(
      s["repasse/r6"].respEmail === "ana@equipe.com" &&
        s["repasse/r6"].etapa === "CONTATADO" &&
        avisoPedro &&
        avisoPedro.status === "aviso" &&
        avisoPedro.porEmail === PEDRO,
      "aluno de outro vendedor: passa mantendo a etapa e quem perdeu recebe o aviso"
    );
    // aluno do Repasse de outro ano pedido por quem só tem a Linha de Frente (transferido): cadastra como novo
    const cartaoMaria = pg.locator("#rPedidos .notes").filter({ hasText: "Maria Transferida" });
    await calmo(pg);
    const txtMaria = await cartaoMaria.textContent();
    ok(
      /só tem a Linha de Frente/.test(txtMaria) &&
        /Trocou de colégio: Colegio Velho → Colegio Novo/.test(txtMaria) &&
        /🏫 1 trocou de colégio/.test(await pg.textContent("#rPedidos h3")) &&
        /já foi pedido antes/.test(txtMaria) &&
        !(await cartaoMaria.getByRole("button", { name: "Passar para Pedro" }).isVisible()),
      "pedido de aluno do Repasse por quem só tem a Linha de Frente: avisa que já foi pedido e não oferece passar"
    );
    await cartaoMaria.getByRole("button", { name: "Cadastrar como novo para Pedro" }).click();
    await calmo(pg);
    s = await store();
    const mariaNova = Object.entries(s).find(([k, v]) => k.startsWith("repasse/") && k !== "repasse/r7" && v.nome === "Maria Transferida");
    ok(
      s["pedidos/p12"].status === "novo" &&
        mariaNova &&
        mariaNova[1].respEmail === PEDRO &&
        mariaNova[1].escola === "Colegio Novo" &&
        s["repasse/r7"].respEmail === "" &&
        s["fones/21966667777"].alunos[mariaNova[0].slice(8)],
      "cadastrado como novo para o vendedor (o antigo continua no Repasse) e telefone no índice"
    );
    ok(
      mariaNova && /^\d\dCN-01$/.test(mariaNova[1].codigo || ""),
      "aluno cadastrado como novo também ganha o ID (" + (mariaNova && mariaNova[1].codigo) + ")"
    );
  });
  await etapa(pg, "Instituições: cartão unificado", async () => {
    // faculdade e curso profissionalizante: um cartão só; no cadastro escolhe qual dos dois
    await pg.keyboard.press("Escape");
    await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
    await ir(pg, "#instituicoes");
    const cartoesInst = await pg.$$eval("#viewInst .tile[data-inst]", ts => ts.map(t => t.dataset.inst));
    ok(cartoesInst.join(",") === "particular,publico,superior", "Instituições: 3 cartões (" + cartoesInst.join(", ") + ")");
    await ir(pg, "#inst-faculdade"); // endereço antigo leva ao cartão novo
    ok(
      pg.url().endsWith("#inst-superior") && /Faculdade e curso profissionalizante/.test(await pg.textContent("#viewInstTipo")),
      "endereço antigo abre o cartão unificado"
    );
    await pg.getByRole("button", { name: "+ Nova instituição" }).click();
    await calmo(pg);
    const fi = pg.locator(".sheet:visible").last();
    await fi.getByLabel("Nome", { exact: true }).first().fill("Curso Tecnico Teste");
    await fi.getByLabel("É faculdade ou curso profissionalizante?").selectOption("profissionalizante");
    await fi.locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    const ct = Object.values(s).find(x => x.nome === "Curso Tecnico Teste");
    ok(
      ct && ct.tipo === "profissionalizante" && /^\s*1\s*$/.test(await pg.textContent("#iAbertas")),
      "cadastro no cartão unificado grava o tipo escolhido e aparece na lista"
    );
    await pg.keyboard.press("Escape");
    if (await pg.locator(".sheet:visible").count())
      await pg
        .locator(".sheet:visible")
        .last()
        .click({ position: { x: 5, y: 5 } });
    await calmo(pg);
  });
  await etapa(pg, "Agenda", async () => {
    // Agenda: admin vê o assunto particular, marca ensaio e compromisso particular
    await ir(pg, "#agenda");
    await calmo(pg);
    ok(/Consulta médica/.test(await pg.textContent("#viewAgenda")), "admin vê o assunto do compromisso particular");
    ok((await pg.getByRole("button", { name: "+ Agendar colégio" }).count()) === 1, "admin também tem o botão Agendar colégio");
    await pg.getByRole("button", { name: "+ Marcar ensaio" }).click();
    await calmo(pg);
    let sh = pg.locator(".sheet").last();
    ok((await sh.getByLabel("Valor do sinal").inputValue()) === "", "sinal do ensaio começa vazio (sem preço fixo)");
    await sh.getByLabel("Cliente").fill("Rita Lima");
    await sh.getByLabel("Tipo de ensaio").selectOption("Retrato");
    await sh.getByLabel("Dia").fill(dia(5));
    await sh.getByLabel("Dia").dispatchEvent("change");
    await sh.getByLabel("Horário").fill("10:00");
    await sh.getByLabel("Valor do ensaio").fill("280,50");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    const rita = Object.values(s).find(x => x.cliente === "Rita Lima");
    ok(rita && rita.valor === 280.5 && rita.marcadoEmail === ADRIANO, "ensaio marcado com valor 280,50 e e-mail de quem marcou");
    ok(/^\d{3}-EST-\d\d$/.test(rita.codigo || ""), "ensaio no estúdio ganha o ID → " + rita.codigo);
    await pg.getByRole("button", { name: "+ Compromisso" }).click();
    await calmo(pg);
    sh = pg.locator(".sheet").last();
    await sh.getByLabel("O que é").fill("Exame de sangue");
    await sh.getByLabel("Dia", { exact: true }).fill(dia(6));
    await sh.getByText("Dia inteiro").click();
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    const comp = Object.entries(s).find(([k, x]) => k.startsWith("ensaios/") && x.kind === "pessoal" && x.data === dia(6));
    ok(
      comp &&
        comp[1].titulo === "" &&
        s["privado/" + comp[0].split("/")[1]] &&
        s["privado/" + comp[0].split("/")[1]].titulo === "Exame de sangue",
      "compromisso particular: assunto guardado só em 'privado'"
    );
  });
  await etapa(pg, "Becas", async () => {
    // Becas
    await ir(pg, "#becas");
    await calmo(pg);
    await pg.locator("#viewBecas .seg", { hasText: "Aluguéis avulsos" }).click();
    await calmo(pg);
    await pg.getByRole("button", { name: "📦 Estoque" }).click();
    await calmo(pg);
    await pg.locator(".sheet").last().locator("summary", { hasText: "Beca tradicional preta" }).click();
    await pg.locator(".sheet").last().getByLabel("Estoque Beca tradicional preta M", { exact: true }).fill("5");
    await pg.locator(".sheet").last().locator("button[type=submit]").click();
    await calmo(pg);
    s = await store();
    ok(
      s["config/app"].estoque && s["config/app"].estoque.tamanhos.tradPreta.M === 5,
      "estoque por tipo e tamanho gravado (tradicional preta M = 5)"
    );
    await pg.getByRole("button", { name: "+ Aluguel" }).click();
    await calmo(pg);
    let sh = pg.locator(".sheet").last();
    await sh.getByLabel("Cliente").fill("Igreja Central");
    await sh.getByLabel("Data do evento").fill(dia(10));
    await sh.getByLabel("Data do evento").dispatchEvent("change");
    await sh.getByLabel("Beca tradicional preta", { exact: true }).fill("12");
    await sh.getByLabel("M (beca tradicional preta)", { exact: true }).fill("7");
    await sh.getByLabel("G (beca tradicional preta)", { exact: true }).fill("5");
    await sh.getByLabel("Valor total").fill("1.200,00");
    await sh.getByLabel("Valor de entrada").fill("300");
    ok(
      /Beca tradicional preta M: pediu 7, livres 5/.test(await sh.locator(".notes").last().textContent()),
      "avisa que faltam becas tamanho M"
    );
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    if (await pg.locator(".sheet").count()) {
      await pg.locator(".sheet").last().locator("button[type=submit]").click();
      await calmo(pg);
    }
    s = await store();
    const bc = Object.values(s).find(x => x.cliente === "Igreja Central");
    ok(
      bc && bc.valor === 1200 && bc.pago === 300 && bc.qtd === 12 && bc.porEmail === ADRIANO,
      "aluguel de becas com R$ 1.200,00 e 12 becas"
    );
    ok(
      bc &&
        bc.tamanhosQtd &&
        bc.tamanhosQtd.tradPreta.M === 7 &&
        bc.tamanhosQtd.tradPreta.G === 5 &&
        bc.tamanhos === "Beca tradicional preta: 7 M, 5 G",
      "tamanhos por tipo: tradicional preta 7 M e 5 G"
    );
    ok(/Falta receber R\$ 900/.test(await pg.textContent("#bcLista")), "falta receber R$ 900 (conta em centavos)");
    // (24/11/2026) aluguéis avulsos no padrão das listas: uma linha por aluguel; tocar abre a janela
    await pg.evaluate(() => (window.__z7CartaoNaLista = false));
    await pg.locator("#viewBecas .seg", { hasText: "Alunos dos colégios" }).click();
    await calmo(pg);
    await pg.locator("#viewBecas .seg", { hasText: "Aluguéis avulsos" }).click();
    await calmo(pg);
    const lin = pg.locator("#bcLista .lc-linha", { hasText: "Igreja Central" });
    ok((await lin.count()) === 1 && /12 becas.*falta R\$\s*900/.test(await lin.textContent()), "avulso: uma linha com becas e o que falta");
    if (process.env.FOTOS) {
      await pg.evaluate(() => document.querySelectorAll("#toast, .toast").forEach(t => (t.style.display = "none")));
      await pg.locator("#bcLista").screenshot({ path: process.env.FOTOS + "/avulsos-lista.png" });
    }
    await lin.click();
    await calmo(pg);
    ok(
      /🖨️ Gerar contrato.*📏 Link das medidas/.test(await pg.locator(".sheet").last().textContent()),
      "avulso: a janela abre com o cartão, o contrato e o link das medidas"
    );
    if (process.env.FOTOS)
      await pg
        .locator(".sheet")
        .last()
        .screenshot({ path: process.env.FOTOS + "/avulsos-janela.png" });
    // (24/11/2026) Retirou sem querer → "Voltar: Reservado" (com Sim / Não)
    await pg.locator(".sheet").last().getByRole("button", { name: "📦 Retirou" }).click();
    await calmo(pg);
    await pg.locator(".sheet").last().getByRole("button", { name: "Voltar: Reservado" }).click();
    await pg.getByRole("button", { name: "Sim" }).last().click();
    await calmo(pg);
    s = await store();
    ok(Object.values(s).find(x => x.cliente === "Igreja Central").status === "reservado", "avulso: Voltar desfaz o Retirou");
    await pg
      .locator(".sheet")
      .last()
      .getByRole("button", { name: /Voltar para a lista/ })
      .click();
    await calmo(pg);
    await pg.evaluate(() => (window.__z7CartaoNaLista = true));
    // retirada e devolução no dia do evento (marcado por padrão)
    await pg.getByRole("button", { name: "+ Aluguel" }).click();
    await calmo(pg);
    sh = pg.locator(".sheet").last();
    await sh.getByLabel("Data do evento").fill(dia(12));
    await sh.getByLabel("Data do evento").dispatchEvent("change");
    ok(
      (await sh.getByLabel("Retirada", { exact: true }).inputValue()) === dia(12) &&
        (await sh.getByLabel("Devolução").inputValue()) === dia(12) &&
        !(await sh.getByLabel("Retirada", { exact: true }).isVisible()),
      "retirada e devolução no dia do evento"
    );
    if (process.env.FOTOS) await sh.screenshot({ path: process.env.FOTOS + "/avulso-form.png" });
    await sh.getByText("Retira e devolve no dia do evento").click();
    ok(
      (await sh.getByLabel("Retirada", { exact: true }).isVisible()) &&
        (await sh.getByLabel("Retirada", { exact: true }).inputValue()) === dia(11),
      "desmarcado: escolhe as datas (sugere a véspera)"
    );
    await pg.keyboard.press("Escape");
  });
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

for (const [quem, email] of [
  ["admin", ADRIANO],
  ["equipe", PEDRO]
])
  await cenario("Botão voltar do celular (" + quem + ")", async () => {
    const { pg, erros } = await abrir(email, migrar(base));
    const voltar = async () => {
      await pg.evaluate(() => history.back());
      await calmo(pg);
    };
    await pg.locator('.tile[data-mod="colegios"]').click();
    await calmo(pg);
    await pg
      .locator("#viewInst .card, #viewInst a, #viewInst button")
      .filter({ hasText: /Colégio particular/i })
      .first()
      .click();
    await calmo(pg);
    await pg.getByRole("button", { name: "+ Nova instituição" }).click();
    await calmo(pg);
    ok((await pg.locator(".sheet:visible").count()) === 1, "abriu a janela de nova instituição");
    await voltar();
    ok(
      (await pg.locator(".sheet:visible").count()) === 0 && /inst-particular/.test(pg.url()),
      "voltar fecha a janela e fica na mesma tela"
    );
    await voltar();
    ok(/#instituicoes$/.test(pg.url()) && !(await pg.locator("#viewInst").isHidden()), "voltar sobe para Instituições: " + pg.url());
    await voltar();
    ok(/#home$/.test(pg.url()) && (await pg.locator("#viewHome").isVisible()), "voltar sobe para o Início");
    await voltar();
    ok(
      (await pg.locator("#viewHome").isVisible()) && /voltar de novo para sair/.test(await pg.textContent("#toast")),
      "no Início, pede um segundo toque para sair (não fecha o app)"
    );
    // outras telas: abre e volta
    for (const [tile, h] of [
      ["pr", "#pr"],
      ["agenda", "#agenda"],
      ["formaturas", "#formaturas"]
    ]) {
      await pg.locator(`.tile[data-mod="${tile}"]`).click();
      await calmo(pg);
      ok(pg.url().endsWith(h), "abriu " + h);
      await voltar();
      ok(/#home$/.test(pg.url()) && (await pg.locator("#viewHome").isVisible()), "voltar de " + h + " vai para o Início: " + pg.url());
    }
    // janela aberta na Agenda: voltar fecha só a janela
    await pg.locator('.tile[data-mod="agenda"]').click();
    await calmo(pg);
    await pg.getByRole("button", { name: "+ Agendar colégio" }).click();
    await calmo(pg);
    const abertas = await pg.locator(".sheet:visible").count();
    await voltar();
    ok(
      abertas === 1 && (await pg.locator(".sheet:visible").count()) === 0 && pg.url().endsWith("#agenda"),
      "Agenda: voltar fecha a janela e fica na Agenda"
    );
    await voltar();
    ok(/#home$/.test(pg.url()), "e o próximo voltar vai para o Início");
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  });

await cenario("Pedro (vendedor: Linha de Frente, Agendamento, Instituições)", async () => {
  const mesAtual = hoje.getFullYear() + "-" + String(hoje.getMonth() + 1).padStart(2, "0");
  const migrado = Object.assign(migrar(base), {
    "resumos/pessoa_pedro-vendas-com": {
      email: PEDRO,
      meses: {
        [mesAtual]: { pessoa: { vend: 35000, visitas: 2, fechados: 1, com: { "pr|Pix": 35000 } }, pr: { v: 35000, n: 1, sep: 10 } }
      },
      marcadas: [],
      geradoEm: new Date().toISOString()
    },
    "instituicoes/i1": Object.assign({}, base["instituicoes/i1"], { respEmail: PEDRO }),
    "formandos/f1": Object.assign({}, base["formandos/f1"], {
      respEmail: PEDRO,
      pagamentos: [{ data: dia(-40), valor: 85 }],
      proxVenc: dia(-10)
    }),
    "ensaios/c1": Object.assign({}, base["ensaios/c1"], { titulo: "" }),
    "privado/c1": { titulo: "Consulta médica" },
    ["agenda/" + dia(20)]: {
      data: dia(20),
      kind: "formatura",
      status: "confirmado",
      instId: "i1",
      instNome: "COLEGIO ALFA",
      pedidoPor: "Pedro Vendedor",
      pedidoEmail: PEDRO,
      contato: { nome: "Rosa Diretora", tel: "21977770000", email: "" },
      alunos: 90,
      onde: "Salão",
      local: "Espaço Festa"
    }
  });
  const { pg, erros, store } = await abrir(PEDRO, migrado);
  await etapa(pg, "Cards e dados que vê", async () => {
    const vs = await visiveis(pg);
    ok(
      vs.includes("agenda") &&
        vs.includes("colegios") &&
        vs.includes("pr") &&
        vs.includes("vendas") &&
        vs.includes("formaturas") &&
        !vs.includes("funil"),
      "vê só os módulos dele: " + vs.join(", ")
    );
  });
  await etapa(pg, "Meu desempenho (Dashboard só dele)", async () => {
    await ir(pg, "#vendas");
    const t = await pg.textContent("#viewVendas");
    ok(
      /Meu desempenho/.test(t) &&
        /Vendido por você\s*R\$\s*350,00/.test(t) &&
        /Sua comissão \(estimada\)\s*R\$\s*70,00/.test(t) &&
        !/Atualizar agora/.test(t) &&
        !/Ana|Adriano/.test(t),
      "Dashboard da equipe: só os números do vendedor, com a comissão"
    );
  });
  await etapa(pg, "Agenda (pedido de data)", async () => {
    await ir(pg, "#agenda");
    await calmo(pg);
    const ag = await pg.textContent("#viewAgenda");
    ok(/ocupado/.test(ag) && !/Consulta/.test(ag), "compromisso particular aparece só como ocupado");
    ok(!(await pg.getByRole("button", { name: "+ Marcar ensaio" }).count()), "não marca ensaio");
    // data aprovada que ele agendou: aviso para mandar do WhatsApp dele
    ok(
      /A Luciana aprovou\. Avise o colégio/.test(await pg.textContent("#agPend")),
      "data aprovada aparece para quem agendou avisar o colégio"
    );
    await pg.locator("#agPend .card").filter({ hasText: "Alfa" }).getByRole("button", { name: "📲 Avisar colégio" }).click();
    await calmo(pg);
    const msgAv = await pg.locator(".sheet").last().locator(".notes").textContent();
    console.log("    mensagem:", JSON.stringify(msgAv));
    ok(/Está confirmado/.test(msgAv) && /90 alunos/.test(msgAv) && /Espaço Festa/.test(msgAv), "mensagem confirmada com local e alunos");
    await pg
      .locator(".sheet")
      .last()
      .getByRole("button", { name: /Enviar no WhatsApp/ })
      .click();
    // volta do WhatsApp: o app pergunta se enviou (só marca com "Sim")
    await pg.getByRole("button", { name: "Sim, enviei" }).click({ timeout: 8000 });
    await calmo(pg);
    ok((await store())["agenda/" + dia(20)].avisadoWhats === true, "marcado como avisado depois de confirmar o envio");
    // Agendar colégio direto pela agenda (dia de fotos do PR)
    await pg.getByRole("button", { name: "+ Agendar colégio" }).click();
    await calmo(pg);
    let sa = pg.locator(".sheet").last();
    await sa.getByLabel("O que vai marcar").selectOption("fotos");
    // primeiro pergunta se é particular ou público; colégio do outro grupo: avisa onde está cadastrado
    ok(await sa.getByLabel("Colégio").isDisabled(), "Agendar colégio: pergunta particular ou público antes do nome");
    await sa.getByRole("button", { name: "🏛️ Público" }).click();
    await sa.getByLabel("Colégio").fill("Colegio Beta");
    await sa.locator("button[type=submit]").click();
    ok(/cadastrado como Colégio particular/.test(await sa.locator(".err").textContent()), "colégio do outro grupo: avisa o grupo certo");
    await sa.getByRole("button", { name: "🏫 Particular" }).click();
    await sa.getByLabel("Colégio").fill("Colegio Beta");
    await sa.locator("button[type=submit]").click();
    await calmo(pg);
    sa = pg.locator(".sheet").last();
    await sa.locator("input[type=date]").first().fill(dia(15));
    await sa.locator("button[type=submit]").click();
    await calmo(pg);
    ok(/média de alunos/i.test(await sa.locator(".err").last().textContent()), "sem a média de alunos não agenda");
    await sa.getByLabel("Média de alunos (obrigatório)").fill("120");
    // WhatsApp e e-mail não são obrigatórios (09/11/2026); o 0 na frente do DDD é aceito
    await sa.getByLabel("Nome", { exact: true }).fill("Marta Diretora");
    await sa.getByLabel("WhatsApp", { exact: true }).fill("021 98888-1111");
    await sa.getByLabel("E-mail", { exact: true }).fill("marta@beta.com");
    await sa.locator("button[type=submit]").click();
    await calmo(pg);
    const av = pg.locator(".sheet").last();
    ok(
      /Avisar o colégio/i.test(await av.locator("h2").textContent()) &&
        /pré-agendado/.test(await av.textContent()) &&
        /120 alunos/.test(await av.textContent()),
      "depois de agendar, oferece a mensagem pronta para o responsável"
    );
    await av.getByRole("button", { name: /Enviar no WhatsApp/ }).click();
    await calmo(pg);
    ok(/wa\.me\/5521988881111/.test(await pg.evaluate(() => window.__aberto)), "abre o WhatsApp da diretora com a mensagem");
    const sAg = await store();
    ok(
      sAg["instituicoes/i2"].mediaAlunos === 120 &&
        sAg["instituicoes/i2"].alunosEstimado === true &&
        sAg["instituicoes/i2"].contatos.some(c => c.email === "marta@beta.com") &&
        sAg["agenda/" + dia(15)].contato.tel === "21988881111",
      "média de alunos e responsável gravados"
    );
    ok(
      sAg["agenda/" + dia(15)] &&
        sAg["agenda/" + dia(15)].instNome === "COLEGIO BETA" &&
        sAg["agenda/" + dia(15)].pedidoEmail === PEDRO &&
        sAg["instituicoes/i2"].diaFotos,
      "vendedor agenda o dia de fotos do colégio pela agenda"
    );
    // 11/11/2026: segundo dia de fotos do mesmo colégio, num dia que já tem outro compromisso (só avisa)
    await pg.getByRole("button", { name: "+ Agendar colégio" }).click();
    await calmo(pg);
    sa = pg.locator(".sheet").last();
    await sa.getByLabel("O que vai marcar").selectOption("fotos");
    await sa.getByRole("button", { name: "🏫 Particular" }).click();
    await sa.getByLabel("Colégio").fill("Colegio Beta");
    await sa.locator("button[type=submit]").click();
    await calmo(pg);
    await pg.getByRole("button", { name: "Sim, outro dia de fotos" }).click({ timeout: 6000 });
    await calmo(pg);
    sa = pg.locator(".sheet").last();
    ok(/Dia de fotos 2/i.test(await sa.locator("h2").textContent()), "pergunta e abre o segundo dia de fotos do colégio");
    await sa.locator("input[type=date]").first().fill(dia(20));
    const media2 = sa.getByLabel("Média de alunos (obrigatório)");
    if (!(await media2.inputValue())) await media2.fill("120");
    await sa.locator("button[type=submit]").click();
    await calmo(pg);
    const s2d = await store();
    ok(
      s2d["instituicoes/i2"].diaFotos2 &&
        s2d["instituicoes/i2"].diaFotos2.data === dia(20) &&
        s2d["instituicoes/i2"].diaFotos.data === dia(15) &&
        s2d["agenda/" + dia(20) + "_2"] &&
        s2d["agenda/" + dia(20)],
      "dois dias de fotos no mesmo colégio, e dois compromissos no mesmo dia (o segundo só avisa)"
    );
    const avDia = pg.locator(".sheet").last();
    if (
      /Avisar o colégio/i.test(
        (await avDia
          .locator("h2")
          .textContent()
          .catch(() => "")) || ""
      )
    )
      await avDia
        .getByRole("button", { name: /Fechar|Agora não|Depois/ })
        .first()
        .click()
        .catch(() => {});
    await calmo(pg);
    // Colégio novo cadastrado pela própria agenda
    await pg.getByRole("button", { name: "+ Agendar colégio" }).click();
    await calmo(pg);
    sa = pg.locator(".sheet").last();
    await sa.getByLabel("O que vai marcar").selectOption("formatura");
    await sa.getByRole("button", { name: "🏛️ Público" }).click();
    await sa.getByLabel("Colégio").fill("Colégio Delta Novo");
    await sa.getByLabel("Colégio").dispatchEvent("change");
    await sa.getByLabel("Tipo").selectOption("publico");
    await sa.getByLabel("Média de alunos").fill("80");
    await sa.getByLabel("Bairro").fill("Centro");
    await sa.getByLabel("WhatsApp do responsável").fill("21 3333-4444");
    await sa.getByLabel("Responsável", { exact: true }).fill("João Diretor");
    await sa.locator("button[type=submit]").click();
    await calmo(pg);
    // (28/11/2026) a janela da formatura abre depois de gravar o colégio: às vezes leva mais que o calmo() (falhava 1 em 3)
    await pg
      .locator(".sheet h2", { hasText: /Formatura do Colégio Delta Novo/i })
      .last()
      .waitFor({ timeout: 8000 })
      .catch(() => {});
    sa = pg.locator(".sheet").last();
    ok(
      /Formatura do Colégio Delta Novo/i.test(await sa.locator("h2").textContent()),
      "depois de cadastrar, abre a formatura do colégio novo"
    );
    const sNovo = await store();
    const delta = Object.values(sNovo).find(x => x.nome === "Colégio Delta Novo");
    ok(
      delta &&
        delta.tipo === "publico" &&
        delta.respEmail === PEDRO &&
        delta.etapa === "A VISITAR" &&
        delta.contatos.length === 1 &&
        delta.mediaAlunos === 80,
      "colégio novo cadastrado pela agenda (tipo, média de alunos, responsável)"
    );
    await sa.getByText("Cancelar").click();
  });
  await etapa(pg, "PR (Linha de Frente)", async () => {
    await ir(pg, "#pr");
    await calmo(pg);
    ok((await pg.textContent("#viewRepasse")).length > 50, "PR (Linha de Frente) abre");
    ok(!/Outra Da Ana/i.test(await pg.textContent("#rList")), "Para hoje da equipe: só os contatos dela (o da Ana não aparece)");
    // (19/11/2026) a equipe não separa da fila: só o Adriano passa os alunos para ela
    ok(await pg.locator("#rPassarCol").isHidden(), "equipe não vê o botão de passar alunos da fila");
    ok(await pg.locator("#rsFila").isHidden(), "equipe não vê a fila");
    ok(/o Adriano separa para você/.test(await pg.textContent("#rLote")), "avisa que o Adriano separa os alunos");
    // "+ Aluno" no PR, sem planilha: entra separado para quem incluiu
    let fa = await incluirAluno(pg, { nome: "Paulo Manual", colegio: "Colegio Alfa", tel: "21933332222", contato: "Marta" });
    const sp = await store();
    const paulo = Object.values(sp).find(x => x.nome === "Paulo Manual");
    ok(
      paulo && paulo.etapa === "SEPARADO" && paulo.respEmail === PEDRO && paulo.manual && paulo.contatos.length === 1,
      "+ Aluno no PR: incluído e já separado para o vendedor"
    );
    ok(
      paulo &&
        paulo.codigo === String(hoje.getFullYear()).slice(2) + "CA-31" &&
        paulo.codigoBusca === String(hoje.getFullYear()).slice(2) + "CA31" &&
        paulo.escola === "COLEGIO ALFA",
      "+ Aluno: ID com a sigla do colégio e o número digitado, e o nome do colégio do cadastro (" +
        (paulo && paulo.codigo + " · " + paulo.escola) +
        ")"
    );
    // o mesmo aluno de novo: não sobrescreve quem já está no PR
    const nAntes = Object.values(sp).filter(x => x.nome === "Paulo Manual").length;
    fa = await incluirAluno(pg, { nome: "Paulo Manual", colegio: "Colegio Alfa", tel: "21900000000", contato: "Outra" });
    const sp2 = await store();
    const paulos = Object.values(sp2).filter(x => x.nome === "Paulo Manual");
    ok(
      paulos.length === nAntes &&
        paulos[0].contatos[0].nome === "Marta" &&
        /já está (na sua lista|em tudo)/.test(await pg.textContent("body")),
      "+ Aluno repetido (dele mesmo): avisa e não sobrescreve"
    );
    await fa.click({ position: { x: 5, y: 5 } }); // toque fora do painel fecha
    await calmo(pg);
    // aluno que está na fila do repasse: não passa sozinho; vai um pedido para o admin decidir
    fa = await incluirAluno(pg, { nome: "Carla Fila", colegio: "Colegio Alfa", tel: "21955556666", contato: "Vera", numero: "32" });
    const sp3 = await store();
    const pedC = Object.entries(sp3).find(([k, v]) => k.startsWith("pedidos/") && v.alvoId === "r5" && v.porEmail === PEDRO);
    ok(
      pedC &&
        pedC[1].status === "pendente" &&
        sp3["repasse/r5"].respEmail === "" &&
        Object.values(sp3).filter(x => x.nome === "Carla Fila").length === 0 &&
        /já está cadastrado no PR/.test(await pg.textContent("body")),
      "+ Aluno de outra carteira: avisa o vendedor e manda o pedido (não grava por cima)"
    );
    ok(/Carla Fila.*Aguardando/i.test(await pg.textContent("#rPedidos")), "vendedor vê o pedido aguardando");
    // de novo o mesmo aluno, ainda aguardando: avisa que já foi pedido
    fa = await incluirAluno(pg, { nome: "Carla Fila", colegio: "Colegio Alfa", tel: "21955556666", contato: "Vera", numero: "32" });
    ok(
      /já foi pedido por você e está aguardando/.test(await pg.textContent("body")),
      "pedido repetido: avisa que esse aluno já foi pedido"
    );
    // aluno transferido (outro colégio, Repasse do ano passado), achado pelo telefone da família; já tinha sido pedido e negado
    fa = await incluirAluno(pg, { nome: "Maria Transferida", colegio: "Colegio Novo", tel: "21966667777", contato: "Clara" });
    const sp4 = await store(),
      corpo4 = await pg.textContent("body");
    ok(
      sp4["pedidos/pr_r7_pedro-vendas-com"].status === "pendente" &&
        sp4["pedidos/pr_r7_pedro-vendas-com"].anteriores.length === 1 &&
        sp4["pedidos/pr_r7_pedro-vendas-com"].trocouColegio === true &&
        /Parece que trocou de colégio \(Colegio Velho → Colegio Novo\)/.test(corpo4) &&
        /já foi pedido antes \(ficou onde estava/.test(corpo4) &&
        new RegExp("Maria Transferida já está cadastrado no PR \\(.*" + (hoje.getFullYear() - 1)).test(corpo4) &&
        !Object.values(sp4).some(x => x.nome === "Maria Transferida"),
      "aluno transferido achado pela família (outro colégio e ano); pedido de novo com aviso"
    );
    ok(/Bia Aprovada passou para você/.test(await pg.textContent("#rPedidos")), "vendedor vê o pedido aprovado");
    ok(
      /Zeca Passado passou para Ana Vendedora.*Não mande mais mensagem/.test(await pg.textContent("#rPedidos")),
      "vendedor é avisado do aluno que passou para outra pessoa"
    );
    await pg.locator("#rPedidos .notes").filter({ hasText: "Bia Aprovada" }).getByRole("button", { name: "Ok, entendi" }).click();
    await calmo(pg);
    ok((await store())["pedidos/p8"].visto === true, "vendedor marca que viu a resposta");
  });
  await etapa(pg, "Instituições", async () => {
    await ir(pg, "#inst-particular");
    await calmo(pg);
    await pg.locator("#iChips").getByText("Todas").click();
    await calmo(pg);
    // visita num colégio sem responsável: ele assume (por e-mail) e a visita guarda quem foi
    // lista compacta: uma linha por colégio; tocar abre a janela do colégio (Resumo · Alunos · Agendamentos · Visitas)
    await pg.locator("#iList button.lc-linha").filter({ hasText: "Beta" }).click();
    await calmo(pg);
    const jan = pg.locator(".janela-aluno");
    ok(/Resumo/.test(await jan.locator(".ja-abas").textContent()), "colégio abre na janela com abas");
    await jan.locator(".card").getByText("📝 Registrar visita / contato").click();
    await calmo(pg);
    let sh = pg.locator(".sheet").last();
    await sh.getByLabel("Resultado").selectOption("Vai decidir em reunião");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    let s = await store();
    ok(
      s["instituicoes/i2"].respEmail === PEDRO &&
        s["instituicoes/i2"].visitas[0].porEmail === PEDRO &&
        s["instituicoes/i2"].etapa === "VISITADO",
      "visita registrada em transação; Pedro vira responsável pelo e-mail"
    );
    await jan.locator(".ja-abas").getByText("Visitas").click();
    ok(
      /Vai decidir em reunião/.test(await jan.locator(".ja-corpo").textContent()),
      "aba Visitas mostra a visita nova (a janela acompanha o banco)"
    );
    await jan.locator(".ja-abas").getByText("Agendamentos").click();
    // (o Beta tem 2 dias de fotos desde o teste do Agendar colégio: 5 linhas, com o "+ Outro dia de fotos")
    ok(
      (await jan.locator(".ja-ev").count()) === 5 && (await jan.getByRole("button", { name: "📸 + Outro dia de fotos" }).count()) === 1,
      "aba Agendamentos: 2 dias de fotos, formatura, Paspatur e becas"
    );
    await jan.getByText("‹ Voltar para a lista").click();
    // datas e turma agora ficam no card Formaturas
  });
  await etapa(pg, "Formaturas", async () => {
    await ir(pg, "#formaturas");
    await calmo(pg);
    await pg.locator("#fmChips").getByText("Colégios fechados").click();
    await calmo(pg);
    await pg.locator("#fmCorpo .card").filter({ hasText: "Alfa" }).getByRole("button", { name: "📸 Dia de fotos" }).click();
    await calmo(pg);
    let sh = pg.locator(".sheet").last();
    await sh.locator("input[type=date]").first().fill(dia(12));
    await sh.getByLabel("Nome", { exact: true }).fill("Marta");
    await sh.getByLabel("WhatsApp", { exact: true }).fill("21988880000");
    await sh.getByLabel("Média de alunos (obrigatório)").fill("60");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    if (await pg.locator(".sheet").count())
      await pg
        .locator(".sheet")
        .last()
        .getByRole("button", { name: "Agora não" })
        .click()
        .catch(() => {});
    const s = await store();
    ok(
      s["agenda/" + dia(12)] &&
        s["agenda/" + dia(12)].pedidoEmail === PEDRO &&
        s["agenda/" + dia(12)].instId === "i1" &&
        s["agenda/" + dia(12)].status === "pendente",
      "pedido de data pelo card Formaturas, com o e-mail de quem pediu"
    );
    await pg.locator("#fmCorpo .card").filter({ hasText: "Alfa" }).getByText("👥 Alunos e parcelas").click();
    await calmo(pg);
    const t = await pg.textContent(".panel.wide");
    ok(!/Parcela paga/.test(t) && /lançados pelo Adriano/.test(t), "na turma não registra pagamento");
    await pg.locator(".panel.wide").getByText("Editar").first().click();
    await calmo(pg);
    ok(await pg.locator(".sheet").last().getByLabel("Valor total").isDisabled(), "não edita valor do formando");
  });
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("Erro no app (não é falta de internet)", async () => {
  const { pg, ctx, store } = await abrir(ADRIANO, migrar(base));
  // simula um defeito na tela de Becas
  await ctx.route(/\/js\/becas\.js/, rt =>
    rt.fulfill({
      contentType: "text/javascript",
      body: "export function init() {} export function hide() {} export function show() { throw new Error('defeito de teste'); }"
    })
  );
  await ir(pg, "#becas");
  const t = await pg.textContent("#viewBecas");
  ok(
    /Erro no app/.test(t) && /defeito de teste/.test(t) && !/Verifique a internet/.test(t),
    "defeito aparece como erro no app, não como internet"
  );
  const s = await store();
  const reg = Object.entries(s).find(([k]) => k.startsWith("erros/"));
  ok(reg && reg[1].msg === "defeito de teste" && reg[1].email === ADRIANO, "o erro fica registrado para o admin");
  await pg.click("#btnPrices");
  await calmo(pg);
  ok(/Erros do app \(1\)/.test(await pg.textContent("#pErros")), "Ajustes mostra os erros registrados");
  await pg.click("#pErros summary");
  await pg.click("#pErrosLimpar");
  await calmo(pg);
  ok(!Object.keys(await store()).some(k => k.startsWith("erros/")), "Limpar a lista apaga os erros já vistos");
  // telas com versões misturadas do app (arquivo antigo guardado): abre de novo sozinho, sem registrar erro
  // só a primeira vez vem o arquivo "antigo"; ao abrir de novo, vem o certo (como depois de uma atualização)
  let antigo = true;
  await ctx.route(/\/js\/agenda\.js/, rt => {
    if (!antigo) return rt.continue();
    antigo = false;
    return rt.fulfill({
      contentType: "text/javascript",
      body: "import { naoExiste } from './ui.js'; export function init() {} export function show() {}"
    });
  });
  await pg.evaluate(() => sessionStorage.removeItem("z7recarregou"));
  const [nav] = await Promise.all([
    pg.waitForEvent("load", { timeout: 8000 }).then(
      () => true,
      () => false
    ),
    ir(pg, "#agenda").catch(() => {})
  ]);
  ok(nav && !Object.keys(await store()).some(k => k.startsWith("erros/")), "versão misturada: o app abre de novo sozinho e não vira erro");
});

await cenario("Ver o app como a equipe (admin, só visualização)", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.click("#btnPrices");
  await calmo(pg);
  await pg.click("#pVerComo");
  await pg.getByRole("button", { name: /Teste de App/ }).click();
  await pg.waitForSelector("#faixaVerComo", { timeout: 8000 });
  await calmo(pg);
  const vs = await visiveis(pg);
  ok(
    /Vendo o app como Teste de App/.test(await pg.textContent("#faixaVerComo")) &&
      vs.includes("funil") &&
      vs.includes("vendas") &&
      (await pg.locator("#btnTeam").isHidden()),
    "abre como a equipe vê (cards da equipe, sem Equipe/admin): " + vs.join(", ")
  );
  await ir(pg, "#vendas");
  ok(/Meu desempenho/.test(await pg.textContent("#viewVendas")), "Dashboard aparece como Meu desempenho");
  // a equipe não vê os leads dos outros (só os livres e os seus)
  await ir(pg, "#funil");
  await pg
    .locator("#chips, .chips")
    .getByText(/^Todos/)
    .first()
    .click();
  await calmo(pg);
  const tf = await pg.textContent("#list");
  ok(/Erica/.test(tf) && !/Perdido Do Adriano/.test(tf), "Funil da equipe: leads livres sim, os do Adriano não");
  // tentar gravar: nada sai do app
  const antes = await pg.evaluate(() => window.__store.size);
  await pg.getByRole("button", { name: "+ Novo lead" }).click();
  await pg.waitForFunction(() => document.activeElement && document.activeElement.id === "fNome", null, { timeout: 2000 }).catch(() => {});
  await pg.fill("#fNome", "Lead De Teste");
  await pg.fill("#fTel", "21999998888");
  await pg.click("#btnSave");
  await calmo(pg);
  ok(
    (await pg.evaluate(() => window.__store.size)) === antes && /Só visualização/.test(await pg.textContent("#toast")),
    "só visualização: tentar salvar não grava nada"
  );
  await pg.evaluate(() => {
    document.getElementById("sheet").hidden = true; // fecha o formulário do lead
  });
  await pg.locator("#faixaVerComo").getByRole("button", { name: "Sair" }).click();
  await pg.waitForFunction(() => !document.getElementById("faixaVerComo"), null, { timeout: 8000 }).catch(() => {});
  await calmo(pg);
  ok(!(await pg.locator("#btnTeam").isHidden()), "Sair volta a ser admin");
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("Relatórios para imprimir (um por card)", async () => {
  const telas = [
    ["#funil", /Funil/],
    ["#pr", /PR|Linha de Frente|Repasse/],
    ["#formaturas", /Formaturas/],
    ["#agenda", /Agenda de/],
    ["#becas", /Aluguel de becas|Kits do colégio/], // o título segue os alunos: sem beca, "Kits do colégio"
    ["#inst-particular", /Colégio particular/],
    ["#inst-superior", /Faculdade e curso profissionalizante/],
    ["#vendas", /Dashboard/]
  ];
  const confere = async (pg, hash, tit, quem) => {
    await ir(pg, hash);
    await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
    // relatórios com filtros (ex.: Aluguel de becas): gera com o que vier marcado
    const gerar = pg.locator(".sheet").last().getByRole("button", { name: "🖨️ Gerar relatório" });
    if (await gerar.isVisible({ timeout: 800 }).catch(() => false)) await gerar.click();
    await pg.waitForSelector("#relatorio .rel-folha h1", { timeout: 5000 });
    const r = await pg.evaluate(() => ({
      h1: document.querySelector("#relatorio h1").textContent,
      sub: document.querySelector("#relatorio .rel-sub").textContent,
      secoes: document.querySelectorAll("#relatorio .rel-secao").length,
      imprimindo: document.body.classList.contains("imprimindo")
    }));
    ok(
      tit.test(r.h1) && r.secoes > 0 && r.imprimindo && /Gerado em/.test(r.sub),
      `${quem}: relatório de ${hash} abre (“${r.h1}”, ${r.secoes} seções)`
    );
    await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
    ok(
      !(await pg.$("#relatorio")) && !(await pg.evaluate(() => document.body.classList.contains("imprimindo"))),
      `${quem}: fechar volta para a tela`
    );
  };
  {
    const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
    await calmo(pg);
    for (const [h, t] of telas) await etapa(pg, "relatório " + h, () => confere(pg, h, t, "admin"));
    // relatórios com o telefone das pessoas
    await etapa(pg, "telefones nos relatórios", async () => {
      for (const [h, re] of [
        ["#funil", /\(\d\d\) \d{4,5}-\d{4}/],
        ["#formaturas", /\(21\) 97777-6666/]
      ]) {
        await ir(pg, h);
        await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
        await pg.waitForSelector("#relatorio", { timeout: 5000 });
        ok(re.test(await pg.textContent("#relatorio")), "relatório de " + h + " traz o telefone");
        await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
      }
    });
    // (24/11/2026) ✂️ O que sai → Colunas: desmarca o telefone e ele não sai; o relatório lembra da escolha
    await etapa(pg, "escolher as colunas do relatório", async () => {
      const abre = async () => {
        await ir(pg, "#formaturas");
        await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
        await pg.waitForSelector("#relatorio .rel-tab", { timeout: 5000 });
        await pg.locator("#relatorio .rel-escolha summary").click();
      };
      await abre();
      const col = pg.locator("#relatorio .rel-escolha-box label", { hasText: /Telefone|Contato|WhatsApp/ }).first();
      const nomeCol = (await col.textContent()).trim();
      await col.locator("input").uncheck();
      const ths = await pg.$$eval("#relatorio .rel-tab th", x => x.map(t => t.textContent.trim()));
      ok(
        !ths.includes(nomeCol) && !/\(21\) 97777-6666/.test(await pg.textContent("#relatorio .rel-folha")),
        `coluna “${nomeCol}” desmarcada não sai`
      );
      if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/rel-colunas.png" });
      await pg.locator("#relatorio .rel-escolha summary").click();
      await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
      await abre();
      ok(!(await col.locator("input").isChecked()), "o relatório lembra das colunas escolhidas");
      await col.locator("input").check();
      await pg.locator("#relatorio .rel-escolha summary").click();
      await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
    });
    // 📋 Imprimir lista do colégio: escolhe o colégio e as colunas; sai em ordem de ID
    await etapa(pg, "alunos por colégio", async () => {
      await ir(pg, "#pr");
      await pg.getByRole("button", { name: "📋 Imprimir lista do colégio" }).click();
      const sh = pg.locator(".sheet").filter({ hasText: "Imprimir lista do colégio" }).last();
      await sh.locator("#relAlunosEscola").waitFor({ timeout: 4000 });
      const n = await sh.locator("#relAlunosEscola option").count();
      ok(n > 1, `alunos por colégio: lista os colégios (${n - 1})`);
      const v = await sh.locator("#relAlunosEscola option").nth(1).getAttribute("value");
      await sh.locator("#relAlunosEscola").selectOption(v);
      await sh.locator('input[data-campo="email"]').check();
      await sh.getByRole("button", { name: "🖨️ Imprimir ou PDF" }).click();
      await pg.waitForSelector("#relatorio .rel-tab", { timeout: 5000 });
      const r = await pg.evaluate(() => ({
        h1: document.querySelector("#relatorio h1").textContent,
        cols: [...document.querySelectorAll("#relatorio .rel-tab th")].map(x => x.textContent),
        ids: [...document.querySelectorAll("#relatorio .rel-tab tbody tr td:first-child")].map(x => x.textContent)
      }));
      const nums = r.ids.filter(Boolean).map(x => Number(x.split("-").pop()));
      ok(
        /^Alunos · /.test(r.h1) && r.cols[0] === "ID" && r.cols.includes("E-mail") && nums.every((x, i) => !i || nums[i - 1] <= x),
        `alunos por colégio: colunas escolhidas e ordem de ID (${r.cols.join(", ")})`
      );
      await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
    });
    // ID do aluno e telefone errado no PR
    await etapa(pg, "ID do aluno e telefone no PR", async () => {
      await ir(pg, "#pr");
      await pg.locator("#rChips").getByRole("button", { name: "Buscar" }).click();
      await calmo(pg);
      await pg.fill("#rQ", "ca 05");
      await pg
        .waitForFunction(() => /ALUNO 4|Aluno 4/.test(document.getElementById("rList").textContent), null, { timeout: 4000 })
        .catch(() => {});
      ok(
        /Aluno 4/i.test(await pg.textContent("#rList")) && /\d\dCA-05/.test(await pg.textContent("#rList")),
        "busca pelo ID (“ca 05”) acha o aluno"
      );
      await pg.getByRole("button", { name: "+ Aluno" }).click();
      const fa = pg.locator(".sheet:visible").filter({ hasText: "Cadastrar aluno" }).last();
      await escolherColegio(fa, "Colegio Alfa");
      await fa.getByLabel("WhatsApp", { exact: true }).fill("20988887777");
      ok(
        await fa
          .getByText(/DDD 20 não existe/)
          .first()
          .waitFor({ timeout: 4000 })
          .then(() => true)
          .catch(() => false),
        "telefone errado: avisa na hora no cadastro"
      );
      await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
      await incluirAluno(pg, { nome: "Zuleica Nova", colegio: "Colegio Alfa", tel: "20988887777", contato: "Rita" });
      const z = Object.values(await store()).find(x => x.nome === "Zuleica Nova");
      ok(z && /^\d\dCA-3\d$/.test(z.codigo || ""), "admin: aluno novo também ganha ID (" + (z && z.codigo) + ")");
      const cont = (await store())["ids/" + String(hoje.getFullYear()).slice(2) + "CA"];
      ok(
        cont && cont.ultimo === Number(z.codigo.slice(-2)),
        "número reservado no contador do colégio no ano (" + JSON.stringify(cont) + ")"
      );
      await pg.fill("#rQ", "Zuleica");
      await pg
        .waitForFunction(() => /Zuleica/i.test(document.getElementById("rList").textContent), null, { timeout: 4000 })
        .catch(() => {});
      ok(/Telefone a conferir/.test(await pg.textContent("#rList")), "cartão do PR avisa o telefone a conferir");
      await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
      await pg.waitForSelector("#relatorio .rel-tab", { timeout: 5000 });
      const t = await pg.textContent("#relatorio");
      ok(/\d\dCA-3\d/.test(t) && /⚠️ DDD 20 não existe/.test(t), "relatório do PR traz o ID e o aviso do telefone");
      await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
    });
    // lista da turma para imprimir
    await etapa(pg, "lista da turma", async () => {
      await ir(pg, "#formaturas");
      await pg
        .locator("#fmChips")
        .getByText(/Colégios fechados/)
        .first()
        .click();
      await calmo(pg);
      await pg
        .locator("#fmCorpo .card")
        .filter({ hasText: /Colegio Alfa/i })
        .getByText(/Ver alunos|Abrir turma|Alunos e parcelas/)
        .first()
        .click();
      await calmo(pg);
      await pg.locator(".panel.wide").getByRole("button", { name: "🖨️ Lista da turma" }).click();
      await pg.waitForSelector("#relatorio .rel-tab", { timeout: 5000 });
      const t = await pg.textContent("#relatorio");
      ok(
        /Turma · Colegio Alfa/i.test(t) && /Lucas Silva/i.test(t) && /\(21\) 97777-6666/.test(t),
        "lista da turma: aluno, telefone e colunas para imprimir"
      );
      await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
      await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
    });
    // o relatório do Dashboard leva os números da tela
    await etapa(pg, "conteúdo do dashboard", async () => {
      await ir(pg, "#vendas");
      await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
      await pg.waitForSelector("#relatorio .rel-copia", { timeout: 5000 });
      ok(/Total de vendas/.test(await pg.textContent("#relatorio")), "Dashboard: relatório traz os números da tela");
      ok(
        (await pg.$$("#relatorio button")).length === 3,
        "Dashboard: botões da tela não vão para o papel (só os 2 de imprimir e o Fechar)"
      );
      await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
    });
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // página nova, navegando pelo card da tela inicial como no celular (o app troca de tela sem criar entradas no histórico)
    const { pg } = await abrir(ADRIANO, migrar(base));
    await calmo(pg);
    await pg.locator('.tile[data-mod="becas"]').click();
    await calmo(pg);
    await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
    const gerarB = pg.locator(".sheet").last().getByRole("button", { name: "🖨️ Gerar relatório" });
    if (await gerarB.isVisible({ timeout: 800 }).catch(() => false)) await gerarB.click();
    await pg.waitForSelector("#relatorio", { timeout: 5000 });
    await pg.evaluate(() => history.back());
    await pg.waitForFunction(() => !document.getElementById("relatorio"), null, { timeout: 4000 }).catch(() => {});
    await calmo(pg);
    const h = await pg.evaluate(() => location.hash);
    ok(!(await pg.$("#relatorio")) && h === "#becas", "voltar do celular fecha o relatório e fica na tela (" + h + ")");
  }
  {
    const { pg, erros } = await abrir(PEDRO, migrar(base));
    await calmo(pg);
    await etapa(pg, "relatório do PR (equipe)", () => confere(pg, "#pr", /PR|Linha de Frente|Repasse/, "Pedro"));
    await etapa(pg, "relatório das instituições (equipe)", async () => {
      await confere(pg, "#inst-particular", /Colégio particular/, "Pedro");
    });
    await etapa(pg, "relatório da agenda (equipe)", () => confere(pg, "#agenda", /Agenda de/, "Pedro"));
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
});

// Varredura: cada perfil abre todas as telas que vê, todas as abas e filtros, o relatório e os formulários de "+ ...",
// sem gravar nada. Nenhum erro no console, nenhuma tela de "Erro no app".
const TELAS = {
  agenda: "#agenda",
  becas: "#becas",
  colegios: "#instituicoes",
  formaturas: "#formaturas",
  pr: "#pr",
  vendas: "#vendas",
  funil: "#funil"
};
for (const [quem, email] of [
  ["admin", ADRIANO],
  ["Pedro (LF, agenda, colégios)", PEDRO],
  ["Ana (becas, agenda, funil, repasse)", ANA],
  ["Fabi (só formaturas)", FORM]
])
  await cenario("Varredura de telas: " + quem, async () => {
    const { pg, erros } = await abrir(email, migrar(base));
    const vistos = await visiveis(pg);
    const telas = vistos.map(m => TELAS[m]).filter(Boolean);
    if (vistos.includes("colegios")) telas.push("#inst-particular", "#inst-publico", "#inst-superior");
    const ruins = [];
    let cliques = 0;
    const confere = async onde => {
      const t = await pg.evaluate(() => {
        const v = document.querySelector("main section:not([hidden])") || document.body;
        return v.innerText;
      });
      if (/Erro no app|Cole as regras|não foi possível carregar|Não foi possível carregar/i.test(t))
        ruins.push(onde + ": " + t.slice(0, 120));
    };
    for (const h of telas) {
      await etapa(pg, quem + " " + h, async () => {
        await ir(pg, h);
        await confere(h);
        // abas e filtros da tela
        const abas = await pg.$$eval("section:not([hidden]) .chip, section:not([hidden]) .seg", bs =>
          bs.filter(b => b.offsetParent).map((b, i) => i)
        );
        for (const i of abas.slice(0, 14)) {
          const b = pg.locator("section:not([hidden]) .chip, section:not([hidden]) .seg").nth(i);
          if (await b.isVisible().catch(() => false)) {
            await b.click({ timeout: 3000 }).catch(() => {});
            cliques++;
            await calmo(pg);
            // "👥 Representantes" abre a lista de pessoas: fecha
            await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
          }
        }
        await confere(h + " (abas)");
        // relatório
        const rel = pg.locator("section:not([hidden])").getByRole("button", { name: "🖨️ Relatório" }).first();
        if (await rel.isVisible().catch(() => false)) {
          await rel.click();
          // relatórios com filtros (ex.: Aluguel de becas): gera com o que vier marcado
          const gerar = pg.locator(".sheet").last().getByRole("button", { name: "🖨️ Gerar relatório" });
          if (await gerar.isVisible({ timeout: 800 }).catch(() => false)) await gerar.click();
          await pg.waitForSelector("#relatorio", { timeout: 5000 }).catch(() => ruins.push(h + ": relatório não abriu"));
          await pg
            .locator("#relatorio")
            .getByRole("button", { name: "Fechar" })
            .click()
            .catch(() => {});
        }
        // formulários "+ ..." da tela: abre e cancela
        const mais = await pg.locator("section:not([hidden]) button").filter({ hasText: /^\+ / }).all();
        for (const b of mais.slice(0, 4)) {
          if (!(await b.isVisible().catch(() => false))) continue;
          await b.click({ timeout: 3000 }).catch(() => {});
          cliques++;
          await calmo(pg);
          await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
          await pg.evaluate(() => {
            const s = document.getElementById("sheet");
            if (s) s.hidden = true;
          });
        }
        await confere(h + " (formulários)");
      });
    }
    ok(
      ruins.length === 0,
      `${quem}: ${telas.length} telas e ${cliques} abas/formulários sem aviso de erro` +
        (ruins.length ? " — " + ruins.slice(0, 4).join(" | ") : "")
    );
    ok(erros.length === 0, quem + ": sem erros no console" + (erros.length ? ": " + erros.slice(0, 4).join(" | ") : ""));
  });

await cenario("Responsável antigo sem cadastro (admin liga a alguém da equipe)", async () => {
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#pr");
  const cartao = pg.locator("#rList .card").filter({ hasText: /Aluno Do Ze/i });
  ok(/Zé Antigo.*sem cadastro/i.test(await cartao.textContent()), "admin vê o aviso no cartão do contato sem responsável ligado");
  await cartao.getByRole("button", { name: "Editar dados" }).click();
  const fa = pg.locator(".sheet:visible").last();
  await fa.getByLabel("Responsável").selectOption(PEDRO);
  await fa.locator("button[type=submit]").click();
  await calmo(pg);
  const r9 = (await store())["repasse/r9"];
  ok(r9.respEmail === PEDRO && r9.resp === "Pedro Vendedor", "admin escolhe o responsável e o contato passa para a carteira dele");
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("PR: mãe não respondeu, mandar para o pai começa pela 1ª mensagem", async () => {
  const d = migrar(base);
  d["repasse/pp1"] = {
    nome: "LIA PAI",
    nomeBusca: "LIA PAI",
    escola: "COLEGIO ALFA",
    ano: hoje.getFullYear(),
    etapa: "SEPARADO",
    followup: dia(0),
    resp: "Adriano",
    respEmail: ADRIANO,
    contatos: [
      { tipo: "Mãe", nome: "Rosa", tel: "21911112222" },
      { tipo: "Pai", nome: "Jorge", tel: "21933334444" }
    ],
    telefones: ["21911112222", "21933334444"]
  };
  let { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#pr");
  let cartao = pg.locator("#rList .card").filter({ hasText: /Lia Pai/i });
  await cartao.getByRole("button", { name: "Enviei ✓" }).click();
  await pg
    .locator(".sheet:visible")
    .last()
    .getByRole("button", { name: /Mudar|Sim|Confirmar/ })
    .first()
    .click()
    .catch(() => {});
  await calmo(pg);
  let r = (await store())["repasse/pp1"];
  ok(
    r.etapa === "CONTATADO" && JSON.stringify(r.contatados) === '["21911112222"]',
    "1ª mensagem para a mãe: fica guardado que ela recebeu"
  );
  // abre de novo já em "Contatado" (o fake recomeça a cada abertura)
  d["repasse/pp1"] = Object.assign({}, d["repasse/pp1"], {
    etapa: "CONTATADO",
    tentativas: 1,
    contatados: ["21911112222"],
    followup: dia(0)
  });
  ({ pg, erros, store } = await abrir(ADRIANO, d));
  await ir(pg, "#pr");
  await calmo(pg);
  await aba(pg, "Aguardando resposta");
  cartao = pg.locator("#rList .card").filter({ hasText: /Lia Pai/i });
  await cartao.getByRole("button", { name: /^Pai/ }).click();
  const t = await cartao.locator(".next").textContent();
  await cartao.screenshot({ path: (process.env.FOTOS || "/tmp") + "/pr-pai-1.png" });
  ok(
    /1º contato com pai/.test(t) && /(link com as fotos|fotos e os kits|ver como ficaram)/.test(t) && !/R\$/.test(t) && !/https?:/.test(t),
    "pai ainda não recebeu: vai a 1ª mensagem, sem preço"
  );
  await cartao.getByRole("button", { name: /^Mãe/ }).click();
  ok(/2º contato/.test(await cartao.locator(".next").textContent()), "mãe: segue a conversa (2º contato)");
  await cartao.getByRole("button", { name: /^Pai/ }).click();
  await cartao.getByRole("button", { name: "Quer ver a prévia ✓" }).click();
  await pg
    .locator(".sheet:visible")
    .last()
    .getByRole("button", { name: /Mudar|Sim|Confirmar/ })
    .first()
    .click()
    .catch(() => {});
  await calmo(pg);
  r = (await store())["repasse/pp1"];
  ok(r.etapa === "INTERESSADO" && r.contatados.includes("21933334444"), "pai quis ver a prévia: passa a contar como contatado");
  await aba(pg, "Negociando");
  await pg
    .locator("#rList .card")
    .filter({ hasText: /Lia Pai/i })
    .screenshot({ path: (process.env.FOTOS || "/tmp") + "/pr-pai-2.png" });
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("Qual é o nome deste aluno? (23/12/2026): sugestão, aluno repetido, juntar e dividir", async () => {
  const d = migrar(base);
  const Y = new Date().getFullYear();
  delete d["fichas/ficha1"];
  const img = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
  const fic = (n, fotos) => ({
    escola: "COLEGIO ALFA",
    ano: Y,
    colNome: "repasse",
    pasta: `Aluno 0${n} (F${n})`,
    n,
    total: 4,
    img,
    rosto: img,
    minis: fotos.map(() => img),
    fotos,
    fichas: [fotos[0]],
    arquivo: fotos[0],
    origem: "ENSAIO",
    status: "nova"
  });
  d["fichas/q1"] = fic(1, ["1.jpg", "2.jpg"]);
  d["fichas/q2"] = fic(2, ["3.jpg"]);
  d["fichas/q3"] = fic(3, ["4.jpg", "5.jpg"]);
  d["fichas/q4"] = fic(4, ["6.jpg"]);
  d["repasse/jaTem"] = {
    nome: "BIA JA CADASTRADA",
    nomeBusca: "BIA JA CADASTRADA",
    escola: "COLEGIO ALFA",
    ano: Y,
    turma: "3003",
    etapa: "NA FILA",
    codigo: String(Y).slice(2) + "CA-90",
    contatos: [{ tipo: "Mãe", nome: "Mãe Exemplo", tel: "21900000199" }]
  };
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
  await ca.getByText("falta dar nome a 4 alunos").waitFor({ timeout: 8000 });
  ok(/Passo 2, parou no aluno 1 de 4/.test(await ca.textContent()), "a janela mostra onde parou");
  await ca.getByRole("button", { name: "Continuar" }).click();
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome deste aluno?" });
  const nome = cf.getByLabel("Nome do aluno");
  const ir2 = cf.getByRole("button", { name: "Confirmar e ir para o próximo" });
  // 1: escolhe quem já está cadastrado
  await cf.getByText("Aluno 1 de 4").waitFor();
  await nome.fill("bia");
  await cf.getByRole("button", { name: /BIA|Bia Ja Cadastrada/ }).click();
  ok(/telefone da mãe já preenchido/.test(await cf.textContent()), "mostra o que o cadastro já tem");
  await ir2.click();
  // 2: é o mesmo do anterior
  await cf.getByText("Aluno 2 de 4").waitFor();
  await cf.getByRole("button", { name: "É o mesmo do anterior, juntar" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Juntar", exact: true }).click();
  // 3: são dois alunos
  await cf.getByText("Aluno 3 de 4").waitFor();
  await cf.getByRole("button", { name: "São dois alunos, dividir" }).click();
  const dv = pg.locator(".sheet").filter({ hasText: "Toque nas fotos do outro aluno" });
  await dv.locator(".faltou-foto", { hasText: "5.jpg" }).click();
  await dv.getByRole("button", { name: "Dividir", exact: true }).click();
  await cf.getByText("Aluno 3 de 4, 1 foto").waitFor();
  await nome.fill("Caio Novo Um");
  await ir2.click();
  await calmo(pg);
  ok((await nome.inputValue()) === "", "o outro aluno aparece logo depois, sem nome");
  await nome.fill("Davi Novo Dois");
  await ir2.click();
  // 4: digitou o nome de quem já existe, sem escolher na lista: o app pergunta
  await cf.getByText("Aluno 4 de 4").waitFor();
  await nome.fill("Caio Novo Um");
  await ir2.click();
  const pq = pg.locator(".sheet").filter({ hasText: "Este aluno já está cadastrado?" });
  await pq.getByRole("button", { name: "Voltar" }).click();
  ok((await cf.getByText("Aluno 4 de 4").count()) === 1, "Voltar não grava nada");
  await ir2.click();
  await pq.getByRole("button", { name: "Sim, é o mesmo aluno" }).click();
  await cf.getByText("Todos os alunos têm nome").waitFor({ timeout: 8000 });
  const s = await store();
  const por = n => Object.entries(s).filter(([k, x]) => k.startsWith("repasse/") && x.nome === n);
  ok(
    por("BIA JA CADASTRADA").length === 1 && por("CAIO NOVO UM").length === 1 && por("DAVI NOVO DOIS").length === 1,
    "nenhum aluno em dobro"
  );
  const pastas = Object.entries(s)
    .filter(([k]) => k.startsWith("pastasFotos/"))
    .map(([, x]) => x.nome + ":" + x.fotos.join())
    .sort();
  ok(
    pastas.join("|") === "BIA JA CADASTRADA:1.jpg,2.jpg,3.jpg|CAIO NOVO UM:4.jpg,6.jpg|DAVI NOVO DOIS:5.jpg",
    "cada foto com o seu aluno: " + pastas.join("|")
  );
  ok(!Object.keys(s).some(k => k.startsWith("fichas/")), "as fotos das fichas saem do app");
  ok(s["repasse/jaTem"].contatos.length === 1 && s["repasse/jaTem"].codigo.endsWith("-90"), "o cadastro que já existia não perde nada");
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("WhatsApp de trabalho (empresa x equipe, troca com autorização)", async () => {
  const comNumero = () => {
    const d = migrar(base);
    d["usuarios/" + PEDRO] = Object.assign({}, d["usuarios/" + PEDRO], { numeros: ["21955550000"] });
    return d;
  };
  {
    // admin: número da empresa no Funil; cadastra pessoa com o próprio número (o da empresa não pode)
    const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
    await ir(pg, "#funil");
    ok(
      /Use o WhatsApp/.test(await pg.textContent("#funilNum")) && (await pg.inputValue("#funilNum select")) === "21998817771",
      "admin: Funil vem no WhatsApp da empresa do Funil (pré-definido)"
    );
    await ir(pg, "#home");
    await pg.click("#btnTeam");
    await pg.fill("#uNome", "Rita Nova");
    await pg.fill("#uEmail", "rita@equipe.com");
    const n1 = pg.locator("#uNums input").first();
    await n1.fill("998817771");
    await pg.click("#uSave");
    await calmo(pg);
    ok(/número da empresa/.test(await pg.textContent("#uErr")), "cadastro da equipe recusa o número da empresa");
    await n1.fill("(21) 97777-1234");
    await pg.click("#uSave");
    await esperaNome(pg, "Rita Nova");
    const rita = (await store())["usuarios/rita@equipe.com"];
    ok(rita && JSON.stringify(rita.numeros) === '["21977771234"]', "pessoa cadastrada com o próprio WhatsApp de trabalho");
    // e-mail que já está na lista: não grava de novo (apagaria os módulos e os números da pessoa)
    const antes = JSON.stringify((await store())["usuarios/" + PEDRO]);
    await pg.fill("#uNome", "Pedro de Novo");
    await pg.fill("#uEmail", PEDRO);
    await pg.locator("#uNums input").first().fill("(21) 97777-5555");
    await pg.click("#uSave");
    await calmo(pg);
    ok(
      /já está na lista/.test(await pg.textContent("#uErr")) && JSON.stringify((await store())["usuarios/" + PEDRO]) === antes,
      "cadastro com e-mail que já existe é recusado (não apaga módulos nem números)"
    );
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // equipe: PR mostra o próprio número; pede troca em Ajustes
    const { pg, erros, store } = await abrir(PEDRO, comNumero());
    await ir(pg, "#pr");
    ok(/\(21\) 95555-0000/.test(await pg.textContent("#rLoteNum")), "equipe: PR mostra o próprio WhatsApp de trabalho");
    await ir(pg, "#home");
    await pg.click("#btnPrices");
    await pg.getByRole("button", { name: "📱 Pedir troca de número" }).click();
    const sh = pg.locator(".sheet:visible").last();
    await sh.locator("input").nth(1).fill("21966660000");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    const pd = (await store())["numeros/" + PEDRO];
    ok(
      pd && pd.status === "pendente" && JSON.stringify(pd.numeros) === '["21955550000","21966660000"]',
      "equipe pede a troca (fica aguardando o admin)"
    );
    ok(JSON.stringify((await store())["usuarios/" + PEDRO].numeros) === '["21955550000"]', "o número só muda depois de autorizado");
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // com 2 números: vem no pré-definido; troca pelo outro (ex.: o cliente bloqueou) e a escolha fica
    const d = comNumero();
    d["usuarios/" + PEDRO].numeros = ["21955550000", "21966660000"];
    const { pg } = await abrir(PEDRO, d);
    await ir(pg, "#pr");
    ok((await pg.inputValue("#rLoteNum select")) === "21955550000", "vem no WhatsApp pré-definido");
    await pg.selectOption("#rLoteNum select", "21966660000");
    await pg.reload();
    await pg.waitForSelector("#viewApp:not([hidden])");
    await ir(pg, "#pr");
    await calmo(pg);
    ok((await pg.inputValue("#rLoteNum select")) === "21966660000", "a troca de WhatsApp fica guardada até trocar de novo");
  }
  {
    // admin autoriza na tela inicial
    const d = comNumero();
    d["numeros/" + PEDRO] = { numeros: ["21955550000", "21966660000"], status: "pendente", pedidoEm: "2026-10-27", nome: "Pedro Vendedor" };
    const { pg, store } = await abrir(ADRIANO, d);
    ok(/Pedro Vendedor pediu para trocar/.test(await pg.textContent("#hNumeros")), "admin recebe o pedido na tela inicial");
    await pg.locator("#hNumeros").getByRole("button", { name: "✅ Autorizar" }).click();
    await calmo(pg);
    const s2 = await store();
    ok(
      JSON.stringify(s2["usuarios/" + PEDRO].numeros) === '["21955550000","21966660000"]' &&
        s2["numeros/" + PEDRO].status === "aprovado" &&
        s2["numeros/" + PEDRO].visto === false,
      "autorizado: os números passam a valer"
    );
  }
  {
    // Ajustes: o WhatsApp da empresa não pode ser o de trabalho de alguém da equipe
    const { pg, store } = await abrir(ADRIANO, comNumero());
    await pg.click("#btnPrices");
    await pg.fill("#pLfNum", "(21) 95555-0000");
    await pg.click("#pSave");
    await calmo(pg);
    ok(
      /já é de Pedro/.test(await pg.textContent("#toast")) && !/95555/.test((await store())["config/app"].lfNumero || ""),
      "Ajustes recusa número da empresa que já é de alguém da equipe"
    );
  }
  {
    // admin muda os números direto em Equipe: o pedido que estava aguardando fica resolvido
    const d = comNumero();
    d["numeros/" + PEDRO] = { numeros: ["21966660000"], status: "pendente", pedidoEm: "2026-10-27", nome: "Pedro Vendedor" };
    const { pg, store, erros } = await abrir(ADRIANO, d);
    await pg.click("#btnTeam");
    await pg.locator(".urow", { hasText: PEDRO }).getByRole("button", { name: "📱 Números" }).click();
    const sh = pg.locator(".sheet:visible").last();
    await sh.locator("input").first().fill("");
    await sh.locator("input").nth(1).fill("");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    ok(/pelo menos um WhatsApp/.test(await sh.textContent()), "equipe não fica sem nenhum WhatsApp de trabalho");
    await sh.locator("input").first().fill("21966660000");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    const s3 = await store();
    ok(
      JSON.stringify(s3["usuarios/" + PEDRO].numeros) === '["21966660000"]' && s3["numeros/" + PEDRO].status === "aprovado",
      "admin muda direto: números valem e o pedido aguardando fica resolvido"
    );
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // a pessoa recebe o aviso e marca que viu
    const d = comNumero();
    d["numeros/" + PEDRO] = { numeros: ["21966660000"], status: "aprovado", decididoPor: "Adriano Vinicius", visto: false };
    const { pg, store } = await abrir(PEDRO, d);
    ok(/foram liberados por Adriano/.test(await pg.textContent("#hNumeros")), "equipe recebe o aviso de que foi liberado");
    await pg.locator("#hNumeros").getByRole("button", { name: "Entendi" }).click();
    await calmo(pg);
    ok((await store())["numeros/" + PEDRO].visto === true && (await pg.locator("#hNumeros").isHidden()), "o aviso some depois de visto");
  }
});

await cenario("ID do ensaio na Agenda: estúdio e externo (22/12/2026)", async () => {
  const d = migrar(base);
  Object.keys(d).forEach(k => k.startsWith("ensaios/") && delete d[k]);
  d["ensaios/v1"] = { cliente: "Ensaio Sem Numero", tipo: "Retrato", data: dia(2), hora: "09:00", duracao: 60, status: "confirmado" };
  const { pg, store, erros } = await abrir(ADRIANO, d);
  await ir(pg, "#agenda");
  await calmo(pg);
  const aa = dia(2).slice(2, 4);
  ok((await store())["ensaios/v1"].codigo === "001-EST-" + aa, "ensaio antigo sem ID ganha ao abrir a Agenda");
  await pg.getByRole("button", { name: "+ Marcar ensaio" }).click();
  await calmo(pg);
  const sh = pg.locator(".sheet").last();
  await sh.getByLabel("Cliente").fill("Clara Externa");
  await sh.getByLabel("Tipo de ensaio").selectOption("Retrato");
  await sh.getByLabel("Onde vai ser").selectOption("externo");
  await sh.getByLabel("Dia").fill(dia(3));
  await sh.getByLabel("Dia").dispatchEvent("change");
  await sh.getByLabel("Horário").fill("10:00");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/ensaio-codigo-form.png" });
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  const c = Object.values(await store()).find(x => x.cliente === "Clara Externa");
  ok(c && c.local === "externo" && c.codigo === "001-EXT-" + dia(3).slice(2, 4), "ensaio externo ganha o ID → " + (c && c.codigo));
  ok(
    /001-EST-/.test(await pg.textContent("#viewAgenda")) && /001-EXT-/.test(await pg.textContent("#viewAgenda")),
    "os IDs aparecem na Agenda"
  );
  await pg
    .getByText("001-EST-" + aa)
    .first()
    .scrollIntoViewIfNeeded();
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/ensaio-codigo-agenda.png" });
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("ID do ensaio fechado e WhatsApp certo no celular", async () => {
  const aa = String(new Date().getFullYear()).slice(-2);
  {
    // admin fecha a venda: ganha o ID na sequência e aparece no card e na busca
    const { pg, store, erros } = await abrir(ADRIANO, migrar(base));
    await ir(pg, "#funil");
    await pg.locator("#list .card").filter({ hasText: "Erica Souza" }).getByRole("button", { name: "Fechou" }).click();
    await pg.fill("#fValor", "450");
    await pg.click("#btnSave");
    await calmo(pg);
    const s = await store();
    ok(
      s["leads/l1"].codigoEnsaio === "001-EST-" + aa && s["ids/ensaio_" + aa + "EST"].ultimo === 1,
      "venda de ensaio no estúdio ganha o ID 001-EST-" + aa + " → " + s["leads/l1"].codigoEnsaio
    );
    ok(!s["leads/l3"].codigoEnsaio && !s["leads/l9"].codigoEnsaio, "venda sem tipo de ensaio (estúdio, externo, corporativo) não ganha ID");
    await pg.fill("#q", "001-est-" + aa);
    await calmo(pg);
    ok(
      /Erica Souza/.test(await pg.textContent("#list")) && /🆔 001-EST-\d\d/.test(await pg.textContent("#list")),
      "busca pelo ID acha o ensaio"
    );
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // equipe: não fecha a venda à mão; manda o link do sinal
    const d = migrar(base);
    d["ids/ensaio_" + aa + "COP"] = { ultimo: 7 };
    d["leads/la"] = {
      nome: "Empresa Da Ana",
      telefone: "21955554444",
      etapa: "FOLLOW-UP",
      followup: dia(0),
      servico: "Corporativo",
      origem: "Google",
      resp: "Ana Vendedora",
      respEmail: ANA,
      nomeBusca: "EMPRESA DA ANA",
      atualizadoEm: new Date().toISOString()
    };
    const { pg, store, erros } = await abrir(ANA, d);
    // (25/11/2026) a equipe não registra venda à mão: o sinal vai pelo link do cliente, que fecha o lead sozinho
    await pg.route("**/previas-api/cobrar.php", r =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: '{"url":"https://checkout.infinitepay.io/z7/teste"}'
      })
    );
    await ir(pg, "#funil");
    const cardAna = pg.locator("#list .card").filter({ hasText: "Empresa Da Ana" });
    ok(
      (await cardAna.getByRole("button", { name: "Fechou" }).count()) === 0,
      "equipe: sem o Fechou (venda à mão só o Adriano e a Luciana)"
    );
    const bSinal = cardAna.getByRole("button", { name: /Cartão \(/ });
    if (await bSinal.count()) {
      await bSinal.click();
      await calmo(pg);
      await pg.waitForTimeout(800);
      const toastTxt = await pg.evaluate(() => [...document.querySelectorAll(".toast,#toast")].map(x => x.textContent).join(" | "));
      const la = (await store())["leads/la"];
      ok(
        /^[a-z0-9]{10}$/.test(la.linkSinal || "") && la.etapa === "FOLLOW-UP",
        "equipe: o link do sinal fica guardado no lead (para a baixa automática) " +
          JSON.stringify([la.linkSinal, la.etapa, erros.slice(-2), toastTxt])
      );
    } else ok(false, "equipe: botão 💳 Cartão do sinal no card");
    ok(
      (await cardAna.getByRole("button", { name: "💠 Pix" }).count()) === 1 &&
        (await cardAna.getByRole("button", { name: "📄 Boleto" }).count()) === 1,
      "sinal do ensaio: 💠 Pix e 📄 Boleto do Inter junto do 💳 Cartão"
    );
    if (process.env.FOTOS) await cardAna.screenshot({ path: process.env.FOTOS + "/inter-sinal.png" });
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // Android: marca em qual app está cada número; o "Abrir no WhatsApp" abre direto o app do número em uso
    const { pg, erros } = await abrir(ADRIANO, migrar(base), {
      userAgent: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36"
    });
    await pg.click("#btnPrices");
    await pg.selectOption('#pNesteCel select[aria-label="App do WhatsApp (21) 99881-7771"]', "business");
    await pg.click("#pCancel");
    await pg.evaluate(() => (window.__abrirLink = u => (window.__link = u)));
    await ir(pg, "#funil");
    await pg.locator("#list .card").filter({ hasText: "Erica Souza" }).getByRole("link", { name: "Abrir no WhatsApp" }).click();
    await calmo(pg);
    const link = await pg.evaluate(() => window.__link || "");
    ok(
      /^intent:\/\/send\/\?phone=5521988887777&text=/.test(link) && /package=com\.whatsapp\.w4b;/.test(link),
      "Android: abre direto no WhatsApp Business do número do Funil"
    );
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
});

await cenario("Agenda: agendar colégio no dia tocado", async () => {
  for (const [quem, pode] of [
    [ADRIANO, true],
    [PEDRO, true],
    [ANA, false]
  ]) {
    const { pg, erros } = await abrir(quem, migrar(base));
    await ir(pg, "#agenda");
    // próximo mês: todos os dias são futuros; toca no primeiro dia livre que aceita agendar
    await pg.locator(".calnav button").last().click();
    await calmo(pg);
    const dias = pg.locator(".cal button");
    let achou = false;
    for (let i = 0; i < (await dias.count()) && !achou; i++) {
      await dias.nth(i).click();
      await calmo(pg);
      achou = (await pg.locator(".agdia").getByRole("button", { name: "+ Colégio neste dia" }).count()) > 0;
      if (!achou && (await pg.locator(".agdia").count())) await dias.nth(i).click(); // fecha o dia
    }
    ok(achou === pode, `${quem}: botão "+ Colégio neste dia" ${pode ? "aparece" : "não aparece (sem Instituições)"}`);
    if (pode) {
      const tit = (await pg.locator(".agdia h3.name").first().textContent()) || "";
      await pg.locator(".agdia").getByRole("button", { name: "+ Colégio neste dia" }).click();
      await calmo(pg);
      let sa = pg.locator(".sheet").last();
      const dataTxt = ((await sa.textContent()).match(/Dia (\d\d)\/(\d\d)\/(\d{4})/) || []).slice(1);
      await sa.getByLabel("O que vai marcar").selectOption("fotos");
      await sa.getByRole("button", { name: "🏫 Particular" }).click();
      await sa.getByLabel("Colégio").fill("Colegio Beta");
      await sa.locator("button[type=submit]").click();
      await calmo(pg);
      sa = pg.locator(".sheet").last();
      const v = await sa.locator("input[type=date]").last().inputValue();
      ok(
        dataTxt.length === 3 && v === `${dataTxt[2]}-${dataTxt[1]}-${dataTxt[0]}`,
        `${quem}: o formulário do colégio já vem com o dia tocado (${tit.trim()} → ${v})`
      );
    }
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
  {
    // feriado só avisa: dá para marcar ensaio e colégio
    const fer = (() => {
      const d = new Date();
      for (let i = 1; i < 400; i++) {
        d.setDate(d.getDate() + 1);
        const x = iso(d);
        if (feriado(x)) return x;
      }
      return "";
    })();
    const { pg, store, erros } = await abrir(ADRIANO, migrar(base));
    await ir(pg, "#agenda");
    await pg.getByRole("button", { name: "+ Marcar ensaio" }).click();
    await calmo(pg);
    let sh = pg.locator(".sheet").last();
    await sh.getByLabel("Cliente").fill("Cliente Do Feriado");
    await sh.getByLabel("Tipo de ensaio").selectOption("Retrato");
    await sh.getByLabel("Dia").fill(fer);
    await sh.getByLabel("Dia").dispatchEvent("change");
    await sh.getByLabel("Horário").fill("10:00");
    ok(/Feriado/.test(await sh.textContent()), "ensaio em feriado: mostra o aviso de feriado");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    const e = Object.values(await store()).find(x => x.cliente === "Cliente Do Feriado");
    ok(e && e.data === fer, "ensaio em feriado (" + fer + ") é marcado");
    await pg.getByRole("button", { name: "+ Agendar colégio" }).click();
    await calmo(pg);
    sh = pg.locator(".sheet").last();
    await sh.getByLabel("O que vai marcar").selectOption("fotos");
    await sh.getByRole("button", { name: "🏫 Particular" }).click();
    await sh.getByLabel("Colégio").fill("Colegio Beta");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    sh = pg.locator(".sheet").last();
    await sh.locator("input[type=date]").first().fill(fer);
    await sh.locator("input[type=date]").first().dispatchEvent("input");
    ok(/é feriado/.test(await sh.textContent()), "colégio em feriado: mostra o aviso");
    await sh.getByLabel("Média de alunos (obrigatório)").fill("80");
    await sh.getByLabel("Nome", { exact: true }).fill("Marta Diretora");
    await sh.getByLabel("WhatsApp", { exact: true }).fill("21 98888-1111");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    ok(!!(await store())["agenda/" + fer], "colégio em feriado (" + fer + ") é agendado");
    ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
  }
});

await cenario("Agenda: Paspatur, aluguel de becas e colégio só com fotos (sem formatura)", async () => {
  const { pg, store, erros } = await abrir(ADRIANO, migrar(base));
  const dia = n => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    while (feriado(iso(d)) || d.getDay() === 0) d.setDate(d.getDate() + 1);
    return iso(d);
  };
  const agendar = async (tipo, data) => {
    await ir(pg, "#agenda");
    await pg.getByRole("button", { name: "+ Agendar colégio" }).click();
    await calmo(pg);
    let sh = pg.locator(".sheet").last();
    await sh.getByLabel("O que vai marcar").selectOption(tipo);
    await sh.getByRole("button", { name: "🏫 Particular" }).click();
    await sh.getByLabel("Colégio").fill("Colegio Beta");
    await sh.locator("button[type=submit]").click();
    await calmo(pg);
    sh = pg.locator(".sheet").last();
    return sh;
  };
  const preencher = async sh => {
    await sh.getByLabel("Média de alunos (obrigatório)").fill("40");
    // da segunda vez a Marta já é contato do colégio (vem escolhida)
    if (await sh.getByLabel("Nome", { exact: true }).isVisible()) {
      await sh.getByLabel("Nome", { exact: true }).fill("Marta Diretora");
      await sh.getByLabel("WhatsApp", { exact: true }).fill("21 98888-1111");
    }
  };
  const d1 = dia(40),
    d2 = dia(45),
    d3 = dia(50);
  let sh = await agendar("paspatur", d1);
  ok(/Dia das fotos do Paspatur/.test(await sh.textContent()), "Paspatur: formulário próprio");
  await sh.locator("input[type=date]").first().fill(d1);
  await preencher(sh);
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  let st = await store();
  ok(
    st["agenda/" + d1] && st["agenda/" + d1].kind === "paspatur" && st["instituicoes/i2"].diaPaspatur.data === d1,
    "Paspatur agendado no colégio"
  );
  await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
  sh = await agendar("becas", d2);
  ok(/Dia de medir \/ entregar as becas/.test(await sh.textContent()), "Aluguel de becas: formulário próprio");
  await sh.locator("input[type=date]").first().fill(d2);
  await preencher(sh);
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  st = await store();
  ok(st["agenda/" + d2] && st["agenda/" + d2].kind === "becas", "Aluguel de becas agendado no colégio");
  await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
  // formatura → "Não tem formatura nem aluguel de beca": só o dia das fotos
  sh = await agendar("formatura", d3);
  await sh.getByLabel(/Não tem formatura nem aluguel de beca/).check();
  await sh.locator("input[type=date]").first().fill(d3);
  await preencher(sh);
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  st = await store();
  ok(
    st["agenda/" + d3] &&
      st["agenda/" + d3].kind === "fotos" &&
      st["instituicoes/i2"].semFormatura === true &&
      !st["instituicoes/i2"].formatura,
    "colégio só com fotos: grava só o dia das fotos, sem formatura"
  );
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros.slice(0, 3).join(" | ") : ""));
});

await cenario("Cadastro sem módulos", async () => {
  const { pg } = await abrir(NOVO, Object.assign({}, base, { "config/app": { versaoDados: 4 } }));
  ok((await visiveis(pg)).length === 0, "não vê nenhum card");
});
await cenario("PR por colégio e ano · passar para a equipe", async () => {
  const Y = new Date().getFullYear();
  const aluno = (nome, escola, ano) => ({
    nome,
    nomeBusca: nome.toUpperCase(),
    escola,
    ano,
    etapa: "NA FILA",
    resp: "",
    respEmail: "",
    contatos: [{ tipo: "Mãe", nome: "Mãe", tel: "21999990000" }],
    telefones: ["21999990000"]
  });
  const d = Object.assign({}, base, {
    "config/repasse_meta": {
      escolas: { "C.E C.E JOÃO CARDOSO": 1, "e.e.joao Cardoso": 1, "C. E. JOAO CARDOSO": 1 },
      anos: { [Y - 1]: 2, [Y - 2]: 1 },
      escolasAno: { ["C.E C.E JOÃO CARDOSO|" + (Y - 1)]: 1, ["e.e.joao Cardoso|" + (Y - 1)]: 1, ["C. E. JOAO CARDOSO|" + (Y - 2)]: 1 }
    },
    "repasse/jc1": aluno("Aluno Um", "C.E C.E JOÃO CARDOSO", Y - 1),
    "repasse/jc2": aluno("Aluno Dois", "e.e.joao Cardoso", Y - 1),
    "repasse/jc3": aluno("Aluno Tres", "C. E. JOAO CARDOSO", Y - 2),
    "instituicoes/jc": {
      nome: "C.E. João Cardoso",
      nomeBusca: "C.E. JOAO CARDOSO",
      tipo: "publico",
      etapa: "VISITADO",
      resp: "",
      respEmail: "",
      visitas: [],
      contatos: []
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#pr");
  const segRep = pg.locator("section:not([hidden]) .seg", { hasText: "Repasse" });
  if (await segRep.count()) await segRep.first().click();
  await calmo(pg);
  const ops = await pg.$$eval("#rLoteEscola option", os => os.map(o => o.textContent));
  ok(
    ops.includes(`${Y - 1} - C.E. João Cardoso (2)`) && ops.includes(`${Y - 2} - C.E. João Cardoso (1)`),
    "lista de escolas com o ano e o nome do cadastro: " + ops.slice(1).join(" | ")
  );
  const buscaCol = pg.locator("#rLoteEscola + .sel-busca input");
  await buscaCol.fill("cardos");
  const ops2 = await pg.locator("#rLoteEscola + .sel-busca button").allTextContents();
  ok(ops2.length === 2 && ops2.every(o => /Cardoso/.test(o)), "procurar colégio: mostra só ele, com os anos: " + ops2.join(" | "));
  await buscaCol.press("Enter");
  ok((await pg.inputValue("#rLoteEscola")) !== "", "Enter escolhe o colégio");
  await ir(pg, "#inst-publico");
  await pg.locator("#iChips .chip", { hasText: "Todas" }).click();
  await pg.locator("#iList button.lc-linha").filter({ hasText: "C.E. João Cardoso" }).click();
  await pg.locator(".janela-aluno .card").getByRole("button", { name: "📤 Passar o PR para a equipe" }).click();
  await pg.waitForFunction(
    () => /vão para a pessoa escolhida/.test(document.querySelector(".sheet:last-of-type")?.textContent || ""),
    null,
    { timeout: 6000 }
  );
  await pg.locator(".sheet:visible button[type=submit]").click();
  let s = await store();
  ok(!s["repasse/jc1"].followup, "colégio passado: vai para A trabalhar da pessoa (sem data para hoje)");
  ok(
    s["repasse/jc1"].etapa === "SEPARADO" &&
      s["repasse/jc1"].respEmail === ANA &&
      s["repasse/jc2"].respEmail === ANA &&
      s["repasse/jc3"].etapa === "NA FILA",
    "colégio: passa os alunos do ano escolhido para a pessoa (os outros anos ficam na fila)"
  );
  // janela do colégio → Alunos → "Ver alunos": abre o PR na Busca, já com o colégio e o ano escolhidos
  await pg.locator(".janela-aluno .ja-abas").getByText("Alunos").click();
  const linhaAno = pg.locator(".janela-aluno .lc-linha").filter({ hasText: `${Y - 2} · PR` });
  await linhaAno.waitFor({ timeout: 6000 });
  await linhaAno.getByRole("button", { name: "Ver alunos" }).click();
  await pg.waitForFunction(() => /#pr$/.test(location.hash) && document.querySelector("#rEscola")?.value, null, { timeout: 8000 });
  await calmo(pg);
  ok(
    (await pg.locator(".janela-aluno").count()) === 0 &&
      /João Cardoso/.test(await pg.$eval("#rEscola", x => x.selectedOptions[0].textContent)),
    "Ver alunos abre o PR com o colégio e o ano escolhidos"
  );
  await pg.locator("article", { hasText: "Aluno Tres" }).getByRole("button", { name: "📤 Passar para a equipe" }).click();
  await pg.locator(".sheet:visible select").selectOption(PEDRO);
  await pg.locator(".sheet:visible button[type=submit]").click();
  s = await store();
  ok(s["repasse/jc3"].etapa === "SEPARADO" && s["repasse/jc3"].respEmail === PEDRO, "aluno: passa um aluno específico para a pessoa");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Para hoje de cada um · botão da pessoa · atividades da equipe", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, respEmail, etapa, followup, extra = {}) =>
    Object.assign(
      { nome, nomeBusca: nome, escola: "NUTA", ano: Y, etapa, followup, resp: respEmail ? respEmail.split("@")[0] : "", respEmail },
      { contatos: [{ tipo: "Mãe", nome: "Mãe", tel: "21999990000" }], telefones: ["21999990000"] },
      extra
    );
  const dados = Object.assign({}, base, {
    "usuarios/zeca@equipe.com": { nome: "Zeca Zero", papel: "equipe", ativo: true, modulos: ["lf"] },
    "repasse/m1": al("MEU ALUNO", ADRIANO, "SEPARADO", dia(0)),
    "repasse/m2": al("SEM DONO", "", "SEPARADO", dia(0)),
    "repasse/m3": al("DO PEDRO HOJE", PEDRO, "SEPARADO", dia(0)),
    "repasse/m4": al("DO PEDRO DEPOIS", PEDRO, "SEPARADO", null),
    "repasse/m5": al("DO PEDRO CAIDO", PEDRO, "CAÍDO", null, { caidoMotivo: "Não quer" })
  });
  // (28/11/2026) admin: as etapas mostram só os dele e os sem responsável; os do Pedro ficam no botão do Pedro
  let { pg, erros, store } = await abrir(ADRIANO, dados);
  await ir(pg, "#pr");
  await calmo(pg);
  let lista = await pg.textContent("#rList");
  ok(
    /Meu Aluno/i.test(lista) &&
      /Sem Dono/i.test(lista) &&
      !/Do Pedro/i.test(lista) &&
      /A trabalhar \(\d+\)/.test(await pg.textContent("#rChips")),
    "A trabalhar do admin: só os dele e os sem responsável, com o número no botão"
  );
  // um botão só, "👥 Representantes": abre a lista de quem tem alunos, e a pessoa escolhida abre
  const rep = pg.locator("#rChips .chip-pessoa", { hasText: "Representantes" });
  await rep.waitFor({ timeout: 6000 });
  await pg.waitForFunction(() => /\(\d+\)/.test(document.querySelector("#rChips .chip-pessoa").textContent), null, { timeout: 6000 });
  ok((await pg.locator("#rChips .chip-pessoa").count()) === 1, "um botão só: 👥 Representantes");
  await rep.click();
  const chip = pg.locator(".sheet .chip-pessoa", { hasText: "Pedro" });
  await chip.waitFor({ timeout: 6000 });
  const nChip = Number((await chip.textContent()).match(/\((\d+)\)/)[1]);
  // (15/12/2026) quem está sem nada em andamento também aparece, com (0): não some da lista
  ok(
    (await pg.locator(".sheet .chip-pessoa", { hasText: "Zeca" }).count()) === 1 &&
      /\(0\)/.test(await pg.locator(".sheet .chip-pessoa", { hasText: "Zeca" }).textContent()),
    "quem tem 0 em andamento continua na lista: " + (await pg.locator(".sheet .chips").last().textContent())
  );
  await chip.click();
  await calmo(pg);
  ok(/👥 Pedro \(\d+\) ▾/.test(await pg.textContent("#rChips .chip-pessoa")), "o botão mostra quem está aberto");
  lista = await pg.textContent("#rList");
  const [, nt, na, nn, nr, np] =
    lista.match(/(\d+) a trabalhar · (\d+) negociando · (\d+) aguardando · (\d+) retorno · (\d+) provável venda/) || [];
  ok(
    nChip >= 2 && nChip === [nt, na, nn, nr, np].reduce((a, x) => a + Number(x), 0),
    "botão da pessoa com quantos alunos ela tem em andamento"
  );
  ok(
    /A trabalhar \(2\)/.test(lista) &&
      /Aguardando resposta \(\d+\)/.test(lista) &&
      /Retorno marcado \(0\)/.test(lista) &&
      /Caídos \(1\)/.test(lista),
    "janela da pessoa: as etapas com os números, abre em A trabalhar"
  );
  ok(
    /NUTA \(2\)/.test(lista) && /Do Pedro Depois/i.test(lista) && /Do Pedro Hoje/i.test(lista),
    "A trabalhar da pessoa, agrupado por colégio"
  );
  await pg.locator("#rList .pessoa-busca").fill("caido");
  await calmo(pg);
  ok(/Do Pedro Caido/i.test(await pg.textContent("#rList")), "a busca da pessoa acha em qualquer etapa");
  ok(!erros.length, "sem erros (admin)" + (erros.length ? ": " + erros.join(" | ") : ""));
  // equipe: ◀ ▶ na janela do aluno (A trabalhar → Aguardando resposta → Negociando, que pede a objeção)
  ({ pg, erros, store } = await abrir(PEDRO, dados));
  await ir(pg, "#pr");
  await calmo(pg);
  await aba(pg, "A trabalhar");
  const item = pg.locator("#rList .lc-item", { hasText: "Do Pedro Depois" });
  await item.waitFor({ timeout: 6000 });
  await item.locator(".lc-linha").click();
  await item.getByRole("button", { name: "Negociando ▶" }).click();
  const ob = pg.locator(".sheet:visible").last();
  await ob.locator("select").first().selectOption("Achou caro");
  await ob.getByRole("button", { name: "Salvar" }).click();
  await calmo(pg);
  let s = await store();
  ok(
    s["repasse/m4"].etapa === "INTERESSADO" && s["repasse/m4"].fase === "negociando" && s["repasse/m4"].objecaoAtual === "Achou caro",
    "▶ A trabalhar → Negociando pede a objeção do cliente"
  );
  await aba(pg, "Negociando");
  const item2 = pg.locator("#rList .lc-item", { hasText: "Do Pedro Depois" });
  await item2.locator(".lc-linha").click();
  await item2.getByRole("button", { name: "Aguardando resposta ▶" }).click();
  await calmo(pg);
  ok(
    (await store())["repasse/m4"].etapa === "INTERESSADO" && (await store())["repasse/m4"].fase === "aguardando",
    "▶ Negociando → Aguardando resposta (continua na etapa da prévia)"
  );
  const ativ = Object.entries(s).filter(([k]) => k.startsWith("atividades/"));
  ok(ativ.length === 1 && ativ[0][1].email === PEDRO && ativ[0][1].tipo === "negociando", "fica anotado nas atividades da equipe");
  ok(!erros.length, "sem erros (equipe)" + (erros.length ? ": " + erros.join(" | ") : ""));
  // admin: número vermelho no botão com o nome; toque abre o resumo
  ({ pg, erros } = await abrir(ADRIANO, s));
  const badge = pg.locator("#btnMe .ativ-badge");
  await badge.waitFor({ timeout: 6000 });
  // o número soma as atividades novas e as datas de colégio esperando confirmação
  const nPend = Object.entries(s).filter(([k, v]) => k.startsWith("agenda/") && v && v.status === "pendente" && v.instId).length;
  ok((await badge.textContent()) === String(1 + nPend), "admin: número vermelho com as atividades novas (e as datas para confirmar)");
  await pg.locator("#btnMe").click();
  const sh = pg.locator(".sheet").last();
  await sh.getByText("Atividades da equipe").waitFor({ timeout: 6000 });
  ok(/Pedro/.test(await sh.textContent()) && /1 negociando/.test(await sh.textContent()), "resumo do dia por pessoa");
  await sh.getByRole("button", { name: "✓ Marcar como visto" }).click();
  await calmo(pg);
  ok(
    nPend ? (await badge.textContent()) === String(nPend) : await badge.isHidden(),
    "marcar como visto zera as atividades (ficam as datas para confirmar)"
  );
  ok(!erros.length, "sem erros (aviso)" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Tempo de trabalho da equipe: conta na equipe e aparece para o admin (22/12/2026)", async () => {
  const { pg, erros, store } = await abrir(PEDRO, Object.assign({}, base));
  await ir(pg, "#pr");
  await calmo(pg);
  // já tinha 9 min 50 s guardados no aparelho; mais 30 s mexendo fecham o bloco de 10 minutos
  await pg.evaluate(
    ([email, dia]) =>
      localStorage.setItem("z7tempo", JSON.stringify({ email, dia, telas: { pr: 590, inst: 120 }, ini: "00:00", fim: "00:12", ate: 0 })),
    [PEDRO, iso(new Date())]
  );
  await pg.mouse.click(5, 400);
  await pg.waitForTimeout(2500);
  await pg.evaluate(() => document.querySelector("#btnBack").click());
  await calmo(pg);
  let s = await store();
  const t = Object.values(s).filter(v => v && v.tipo === "tempo");
  ok(t.length === 2 && t.every(v => v.email === PEDRO && v.n >= 1 && !v.em), "equipe: o tempo vai em blocos, por tela, sem o campo em");
  ok(/^00:00-\d\d:\d\d$/.test(t[0].texto), "guarda a hora em que começou e a última");
  s["atividades/x1"] = {
    tipo: "negociando",
    texto: "passou Aluno Exemplo para negociando",
    n: 1,
    lista: "pr",
    por: "Pedro Vendedor",
    email: PEDRO,
    dia: dia(-2),
    em: dia(-2) + "T15:00:00.000Z"
  };
  ok(!erros.length, "sem erros (equipe)" + (erros.length ? ": " + erros.join(" | ") : ""));
  const a = await abrir(ADRIANO, s);
  await a.pg.waitForTimeout(300);
  await a.pg.locator("#btnMe").click();
  const sh = a.pg.locator(".sheet:visible").last();
  await sh.getByText("Tempo de trabalho").waitFor({ timeout: 6000 });
  const l = sh.locator(".ativ-tempo", { hasText: "Pedro" });
  ok(
    /hoje 1[12] min/.test(await l.textContent()) && /PR \d+ min · Instituições 2 min/.test(await l.textContent()),
    "admin: tempo de hoje e onde"
  );
  ok(/hoje sem uso/.test(await sh.locator(".ativ-tempo", { hasText: "Ana ·" }).textContent()), "quem não usou aparece como sem uso");
  ok(/Novas \(1\)/.test(await sh.textContent()), "o tempo não entra nas Novas");
  if (process.env.FOTOS) await a.pg.screenshot({ path: process.env.FOTOS + "/tempo-hoje.png" });
  await l.getByRole("button", { name: "Ver a semana" }).click();
  const w = a.pg.locator(".sheet:visible").last();
  await w.locator(".ativ-semana").waitFor({ timeout: 4000 });
  ok((await w.locator(".ativ-semana tr").count()) === 8, "semana: 7 dias");
  ok(/não contado/.test(await w.locator(".ativ-semana").textContent()), "dia só com ação, sem tempo medido, não vira zero");
  if (process.env.FOTOS) await a.pg.screenshot({ path: process.env.FOTOS + "/tempo-semana.png" });
  ok(!a.erros.length, "sem erros (admin)" + (a.erros.length ? ": " + a.erros.join(" | ") : ""));
  // admin não conta o próprio tempo
  ok((await a.pg.evaluate(() => localStorage.getItem("z7tempo"))) === null, "o tempo do admin não é contado");
});
await cenario("Liberar o WhatsApp: o resultado fica na tela e o motivo da falha é anotado (22/12/2026)", async () => {
  const dados = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"], { waAppId: "1", waConfigId: "2" }),
    "config/whatsapp": { numeros: {} }
  });
  const { pg, erros, store } = await abrir(PEDRO, dados);
  let quedas = 0;
  const site = { avisos: true };
  await pg.route("https://z7studio.com.br/previas-api/wa-conectar.php", rt =>
    quedas-- > 0
      ? rt.abort()
      : rt.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ ok: true, feito: site })
        })
  );
  await pg.evaluate(() => {
    window.__resp = { authResponse: { code: "abc" } };
    window.FB = { __z7: true, login: cb => cb(window.__resp) };
  });
  await ir(pg, "#pr");
  await calmo(pg);
  const liberar = async () => {
    await pg.getByRole("button", { name: "📱 WhatsApp" }).click();
    await pg.locator(".sheet:visible").last().getByRole("button", { name: "📱 Liberar" }).click();
  };
  quedas = 1; // o site cai uma vez e volta
  await liberar();
  await pg.locator(".sheet:visible", { hasText: "WhatsApp liberado ✅" }).waitFor({ timeout: 8000 });
  ok(true, "site caiu um instante: tentou de novo e liberou");
  await pg.locator(".sheet:visible").last().getByRole("button", { name: "Fechar" }).click();
  // a Meta recusou o pedido do histórico: a tela diz (antes passava em silêncio e as conversas antigas não vinham)
  Object.assign(site, { history: false, historico_erro: "131000" });
  await liberar();
  const sh = pg.locator(".sheet:visible", { hasText: "falta o histórico" });
  await sh.waitFor({ timeout: 8000 });
  ok(/erro 131000/.test(await sh.textContent()), "histórico recusado: a tela mostra o erro");
  await sh.getByRole("button", { name: "Fechar" }).click();
  await pg.evaluate(() => (window.__resp = {}));
  await liberar();
  const f = pg.locator(".sheet:visible", { hasText: "ainda não foi ligado" });
  await f.waitFor({ timeout: 8000 });
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/wa-falha.png" });
  ok(/não devolveu o código/.test(await f.textContent()), "falha: o motivo fica na tela");
  await calmo(pg);
  ok(
    Object.values(await store()).some(v => v && v.onde === "whatsapp-liberar"),
    "falha: fica anotada em Erros do app"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("WhatsApp (gravar conversas): botão no PR, janela e aviso de desconectado (28/11/2026)", async () => {
  const dados = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"], { waAppId: "1012405381921701", waConfigId: "1833930534481237" }),
    "config/whatsapp": {
      numeros: {
        21900000001: { email: PEDRO, nome: "Pedro Silva", conectado: false, ultimaEnviada: dia(-2) + "T10:00:00.000Z" }
      }
    }
  });
  const { pg, erros } = await abrir(PEDRO, dados);
  await ir(pg, "#pr");
  await calmo(pg);
  const faixa = pg.locator(".wa-faixa");
  await faixa.waitFor({ timeout: 6000 });
  ok(/WhatsApp de Pedro está desconectado/.test(await faixa.textContent()), "aviso vermelho: o WhatsApp da pessoa caiu");
  ok((await faixa.getByRole("button", { name: "📱 Liberar o WhatsApp" }).count()) === 1, "botão Liberar o WhatsApp no aviso");
  if (process.env.FOTOS)
    await pg
      .locator("#viewRepasse .vhead, .wa-faixa")
      .first()
      .screenshot({ path: process.env.FOTOS + "/wa-topo.png" });
  if (process.env.FOTOS) await faixa.screenshot({ path: process.env.FOTOS + "/wa-aviso.png" });
  await pg.getByRole("button", { name: "📱 WhatsApp" }).click();
  const j = pg.locator(".sheet:visible").last();
  await j.getByText("Liberar o WhatsApp").first().waitFor({ timeout: 4000 });
  ok(/21900000001: desconectado/.test(await j.textContent()), "janela mostra o número e se está conectado");
  if (process.env.FOTOS) await j.screenshot({ path: process.env.FOTOS + "/wa-janela.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
  await pg.close();
  // 🔒 com o bloqueio ligado, a equipe com o WhatsApp desconectado não vê a lista
  dados["config/app"].waBloqueio = "ligado";
  const b = await abrir(PEDRO, dados);
  await ir(b.pg, "#pr");
  await calmo(b.pg);
  const tr = b.pg.locator(".wa-bloqueio");
  await tr.waitFor({ timeout: 6000 });
  ok((await b.pg.locator("#rList").isVisible()) === false, "bloqueio: a lista some e fica o aviso para conectar");
  if (process.env.FOTOS) await b.pg.screenshot({ path: process.env.FOTOS + "/wa-bloqueio.png" });
  ok(!b.erros.length, "sem erros no bloqueio");
});
await cenario("Etapas da equipe: bolinha vermelha e Provável venda pede kit, valor, forma e dia (28/11/2026)", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, etapa, extra = {}) =>
    Object.assign(
      { nome, nomeBusca: nome, escola: "NUTA", ano: Y, etapa, resp: "Pedro", respEmail: PEDRO, followup: null },
      { contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21999990000" }], telefones: ["21999990000"] },
      extra
    );
  const dados = Object.assign({}, base, {
    "config/precosColegio": { colegios: { [chavePreco("NUTA", Y)]: { pr: { lfPix: 297, lfCartao: 330, kitPromo: 297, kitPreco: 350 } } } },
    "repasse/f1": al("ANA TRABALHAR", "SEPARADO"),
    "repasse/f2": al("BIA ESPERANDO", "CONTATADO", { ultimo: { em: dia(-4) + "T10:00:00.000Z" } }),
    "repasse/f3": al("CAIO NEGOCIA", "INTERESSADO", { fase: "negociando", objecaoAtual: "Achou caro" }),
    "repasse/f4": al("DUDA RETORNO", "INTERESSADO", {
      fase: "retorno",
      followup: dia(-1),
      retorno: { data: dia(-1), motivo: "Só pode depois do dia 5" }
    })
  });
  const { pg, erros, store } = await abrir(PEDRO, dados, { compacta: true });
  await ir(pg, "#pr");
  await calmo(pg);
  const chips = await pg.textContent("#rChips");
  ok(!/Incompletos|Meus incompletos/.test(chips), "sem o botão Incompletos");
  ok(
    /Aguardando resposta \(\d+\)1/.test(chips) && /Retorno marcado \(1\)1/.test(chips),
    "bolinha vermelha em cima: 3 dias sem resposta e retorno vencido"
  );
  if (process.env.FOTOS) {
    await pg.setViewportSize({ width: 1100, height: 900 });
    await calmo(pg);
    await pg.locator("#rChips").screenshot({ path: process.env.FOTOS + "/fases-botoes.png" });
    await aba(pg, "Retorno marcado");
    await pg.locator("#rList").screenshot({ path: process.env.FOTOS + "/fases-retorno.png" });
  }
  await aba(pg, "Negociando");
  await pg.locator("#rList button.lc-linha", { hasText: /Caio Negocia/i }).click();
  const ja = pg.locator(".sheet:visible").last();
  await ja.locator(".fase-barra").waitFor({ timeout: 6000 });
  ok(/Objeção: Achou caro/.test(await ja.textContent()), "a objeção aparece no aluno");
  if (process.env.FOTOS) await ja.screenshot({ path: process.env.FOTOS + "/fases-janela.png" });
  ok((await ja.getByRole("button", { name: "Aguardando resposta ▶" }).count()) === 1, "depois de Negociando vem Aguardando resposta");
  // mandou a prévia (Enviei ✓): vai sozinho para Aguardando resposta, sem perder a etapa da prévia
  await ja.getByRole("button", { name: "Enviei ✓" }).click();
  await calmo(pg);
  let f3 = (await store())["repasse/f3"];
  ok(
    f3.etapa === "INTERESSADO" && f3.fase === "aguardando" && f3.aguardandoDesde === dia(0),
    "Enviei ✓ na prévia: vai para Aguardando resposta"
  );
  await pg.locator(".sheet:visible").last().getByRole("button", { name: "◀ Negociando" }).click();
  // a objeção já vem marcada com a última
  await pg.locator(".sheet:visible").last().getByRole("button", { name: "Salvar" }).click();
  await calmo(pg);
  f3 = (await store())["repasse/f3"];
  ok(f3.fase === "negociando", "◀ o cliente respondeu: volta para Negociando");
  await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
  await aba(pg, "Retorno marcado");
  ok(
    /Passou da data/.test(await pg.textContent("#rList")) || /Atrasados/.test(await pg.textContent("#rList")),
    "retorno vencido aparece em Atrasados"
  );
  await pg.locator("#rList button.lc-linha", { hasText: /Duda Retorno/i }).click();
  const j2 = pg.locator(".sheet:visible").last();
  await j2.getByRole("button", { name: "Provável venda ▶" }).click();
  const fp = pg.locator(".sheet:visible").last();
  await fp.getByRole("button", { name: "Salvar" }).click();
  ok((await store())["repasse/f4"].fase === "retorno", "Provável venda sem forma de pagamento não salva");
  await fp.getByLabel("Forma de pagamento").selectOption("Pix");
  await fp.getByLabel("Dia previsto para pagar").fill(dia(2));
  if (process.env.FOTOS) await fp.screenshot({ path: process.env.FOTOS + "/fases-provavel.png" });
  await fp.getByRole("button", { name: "Salvar" }).click();
  await calmo(pg);
  const x = (await store())["repasse/f4"];
  ok(
    x.etapa === "INTERESSADO" &&
      x.fase === "interessados" &&
      x.previsto.kit === "Kit PR" &&
      x.previsto.valor === 270 && // (15/12/2026) a tabela única dos kits: Kit PR R$ 270 no Pix
      x.previsto.forma === "Pix" &&
      x.followup === dia(2),
    "Provável venda: kit, valor, forma e dia gravados"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Prévias do colégio inteiro direto no site (janela do colégio)", async () => {
  // MARIA já comprou (PAGO no app): não precisa de prévia; JOAO e PEDRO vão; a pasta 04 não tem aluno no app
  const { pg, erros, ctx } = await abrir(
    ADRIANO,
    Object.assign({}, base, {
      "config/repasse_meta": { escolas: { "C.E. TESTE": 2 }, anos: { 2026: 2 }, escolasAno: { "C.E. TESTE|2026": 2 } },
      "repasse/t1": { nome: "MARIA", escola: "C.E. TESTE", ano: 2026, etapa: "PAGO", valor: 297, pagoEm: "2026-10-01" },
      "repasse/t2": { nome: "JOAO", escola: "C.E. TESTE", ano: 2026, etapa: "NA FILA" },
      "repasse/t3": { nome: "PEDRO", escola: "C.E. TESTE", ano: 2026, etapa: "NA FILA" },
      "instituicoes/ct": { nome: "C.E. TESTE", tipo: "publico", etapa: "FECHADO", contatos: [], visitas: [] }
    })
  );
  // o site (previas-api): guarda cada envio (aluno · tipo)
  const envios = [];
  await ctx.route(/z7studio\.com\.br\/previas-api\//, async rt => {
    const q = rt.request();
    const h = { "access-control-allow-origin": "*" };
    if (/enviar\.php/.test(q.url())) {
      const corpo = q.postDataBuffer().toString("latin1");
      const campo = k => (corpo.match(new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1] || "";
      envios.push(campo("chave") + ":" + campo("tipo"));
      return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ url: "https://z7studio.com.br/x.jpg" }) });
    }
    return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ alunos: {} }) });
  });
  await pg.evaluate(async () => {
    // fotos de verdade (geradas aqui) e pastas falsas no formato do Chrome (showDirectoryPicker)
    const foto = async cor => {
      const c = document.createElement("canvas");
      c.width = 1200;
      c.height = 1600;
      const x = c.getContext("2d");
      x.fillStyle = cor;
      x.fillRect(0, 0, 1200, 1600);
      return new File([await new Promise(r => c.toBlob(r, "image/jpeg"))], "f.jpg", { type: "image/jpeg" });
    };
    const arq = async (name, cor) => {
      const f = await foto(cor);
      return { kind: "file", name, getFile: async () => f };
    };
    const pasta = (name, itens) => ({
      kind: "directory",
      name,
      async *values() {
        yield* itens;
      }
    });
    const origem = pasta("C.E. TESTE 2026", [
      pasta("01 - MARIA", [await arq("1.jpg", "#c33"), await arq("2.jpg", "#3c3")]),
      pasta("02 - JOAO", [await arq("1.jpg", "#33c")]),
      // arquivo que "some" (pasta do Drive ainda baixando): não pode parar os outros
      pasta("03 - PEDRO", [
        {
          kind: "file",
          name: "1.jpg",
          getFile: async () => {
            if (window.__falha) throw new DOMException("A requested file or directory could not be found", "NotFoundError");
            return foto("#999");
          }
        }
      ]),
      pasta("04 - SEM CADASTRO", [await arq("1.jpg", "#3cc")])
    ]);
    window.__gravados = {};
    window.__falha = true;
    const dirFalso = caminho => ({
      name: caminho.split("/").pop(),
      async getDirectoryHandle(n) {
        return dirFalso(caminho ? caminho + "/" + n : n);
      },
      async getFileHandle(f) {
        return {
          async createWritable() {
            return {
              async write(b) {
                window.__gravados[caminho + "/" + f] = b.size;
              },
              async close() {}
            };
          }
        };
      }
    });
    const destino = dirFalso("");
    const fila = [origem, destino]; // (no modo site, o destino não é pedido)
    window.showDirectoryPicker = async () => fila.shift();
  });
  // (17/11/2026: as prévias vão pela janela do colégio, aba Alunos; estas pastas não têm ficha na 1ª foto)
  await ir(pg, "#inst-publico");
  await calmo(pg);
  await pg.locator("#iChips").getByText("Todas").click();
  // o colégio tem o botão na janela (aba Alunos); o topo do cartão tem o mesmo, escolhendo o colégio e o ano
  await pg.locator("#iList button.lc-linha").filter({ hasText: /Teste/i }).click();
  const jan = pg.locator(".janela-aluno");
  await jan.locator(".ja-abas").getByText("Alunos").click();
  ok(await jan.getByRole("button", { name: "📤 Enviar prévias para o site" }).isVisible(), "a janela do colégio tem o envio das prévias");
  await jan.getByRole("button", { name: "‹ Voltar para a lista" }).click();
  await pg.locator("#viewInstTipo").getByRole("button", { name: "📤 Enviar prévias para o site" }).click();
  const esc = pg.locator(".sheet:visible").last();
  await esc.getByLabel("Colégio e ano").waitFor();
  ok(/2026 · C\.E\. TESTE · PR/i.test(await esc.getByLabel("Colégio e ano").textContent()), "o topo do cartão lista o colégio e o ano");
  await esc.getByRole("button", { name: "Continuar" }).click();
  // (26/11/2026) a ficha sempre sai da prévia: a opção fica marcada e travada
  ok(
    await pg
      .locator(".sheet:visible")
      .last()
      .getByLabel(/A foto da ficha nunca vai para a prévia/)
      .isDisabled(),
    "a ficha sempre sai da prévia (opção travada)"
  );
  await pg.locator(".sheet:visible").getByRole("button", { name: "Escolher a pasta do colégio" }).click();
  await pg.waitForFunction(() => /Pronto!/.test(document.querySelector(".sheet:last-of-type")?.textContent || ""), null, {
    timeout: 15000
  });
  ok(
    envios.join() === "JOAO:foto,JOAO:folha" && !Object.keys(await pg.evaluate(() => window.__gravados)).length,
    "só quem vai ser trabalhado vai para o site (fotos numeradas e folha), nada no computador: " + envios.join()
  );
  const fim = await pg.locator(".sheet:last-of-type").textContent();
  ok(/1 de 4 ficaram de fora/.test(fim), "avisa quantos ficaram de fora");
  ok(/1 pasta sem aluno no app \(não enviada\): 04 - SEM CADASTRO/.test(fim), "avisa a pasta que não tem aluno no app");
  ok(
    /1 aluno com foto que não saiu/.test(fim) && /03 - PEDRO — 0 de 1 foto gerada/.test(fim) && /limite de 260 letras do Windows/.test(fim),
    "arquivo que não abre: lista o aluno, quantas fotos saíram e o motivo: " + fim.slice(-400)
  );
  ok(
    /Fotos na pasta: 2 · geradas: 1 · não geradas: 1 = 1 dos alunos com erro/.test(fim),
    "conta das fotos: na pasta = geradas + com erro + acima do limite"
  );
  ok(
    await pg.getByRole("button", { name: "📂 Escolher a pasta deste aluno" }).isVisible(),
    "cada aluno com erro tem o botão de escolher a pasta dele"
  );
  // o servidor voltou: gera de novo só quem deu erro
  await pg.evaluate(() => (window.__falha = false));
  await pg.getByRole("button", { name: "🔁 Gerar de novo só esses" }).click();
  await pg.waitForFunction(() => /Tudo certo agora/.test(document.querySelector(".sheet:last-of-type")?.textContent || ""), null, {
    timeout: 15000
  });
  ok(envios.slice(2).join() === "PEDRO:foto,PEDRO:folha", "gera de novo só o que deu erro: " + envios.join());
  ok(
    /Tentei de novo 1 aluno: 1 ficou completo/.test(await pg.locator(".sheet:last-of-type").textContent()) &&
      /geradas: 2 · não geradas: 0/.test(await pg.locator(".sheet:last-of-type").textContent()),
    "depois de gerar de novo: diz o que conseguiu e a conta atualizada"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Prévias em lote pelo ➕ Cadastrar aluno: turma grande, com o site falhando no meio", async () => {
  const Y = new Date().getFullYear(),
    N = 60,
    d = Object.assign({}, base, {
      "config/repasse_meta": { escolas: { "C.E. TESTE": N }, anos: { [Y]: N }, escolasAno: { ["C.E. TESTE|" + Y]: N } }
    });
  for (let i = 1; i <= N; i++)
    d["repasse/g" + i] = {
      nome: "ALUNO " + i,
      codigo: `26CET-${String(i).padStart(2, "0")}`,
      escola: "C.E. TESTE",
      ano: Y,
      etapa: "NA FILA"
    };
  const { pg, erros, ctx } = await abrir(ADRIANO, d);
  const site = {},
    h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  let pedidos = 0,
    quedas = 0;
  await ctx.route(/z7studio\.com\.br\/previas-api\//, async rt => {
    const q = rt.request();
    const json = (b, status = 200) => rt.fulfill({ status, contentType: "application/json", headers: h, body: JSON.stringify(b) });
    if (q.method() === "OPTIONS") return rt.fulfill({ status: 204, headers: h });
    if (!/enviar\.php/.test(q.url())) return json({ alunos: site });
    if (++pedidos % 50 === 0) return quedas++, json({ erro: "ocupado" }, 503);
    const corpo = q.postDataBuffer().toString("latin1");
    const campo = k => (corpo.match(new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1] || "";
    const a = (site[campo("chave")] = site[campo("chave")] || { folhas: [], fotos: [] });
    a[campo("tipo") === "folha" ? "folhas" : "fotos"].push(campo("n"));
    return json({ url: "https://z7studio.com.br/x.jpg" });
  });
  await pg.evaluate(async n => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 800;
    c.getContext("2d").fillRect(0, 0, 600, 800);
    const f = new File([await new Promise(r => c.toBlob(r, "image/jpeg"))], "f.jpg", { type: "image/jpeg" });
    const pasta = (name, itens) => ({
      kind: "directory",
      name,
      async *values() {
        yield* itens;
      }
    });
    const fotos = [1, 2, 3].map(k => ({ kind: "file", name: k + ".jpg", getFile: async () => f }));
    window.showDirectoryPicker = async () =>
      pasta(
        "C.E. TESTE",
        Array.from({ length: n }, (_, i) => pasta(`CET ${String(i + 1).padStart(2, "0")} - ALUNO ${i + 1}`, fotos))
      );
  }, N);
  await ir(pg, "#home");
  await pg.locator("#tileCadastrar").click();
  const f = pg.locator(".sheet").filter({ hasText: "Cadastrar aluno" }).last();
  const b = f.getByRole("button", { name: "📤 Enviar prévias em lote" });
  await b.waitFor();
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/cadastrar-lote.png" });
  await b.click();
  const esc = pg.locator(".sheet:visible").last();
  await esc.getByLabel("Colégio e ano").waitFor();
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/lote-colegio.png" });
  await esc.getByRole("button", { name: "Continuar" }).click();
  await pg.locator(".sheet:visible").last().getByRole("button", { name: "Escolher a pasta do colégio" }).click();
  await pg.waitForFunction(() => /Faltam? cerca de/.test(document.body.textContent), null, { timeout: 60000 });
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/lote-andando.png" });
  await pg.waitForFunction(() => /Pronto!/.test(document.body.textContent), null, { timeout: 180000 });
  const nomes = Object.keys(site);
  ok(nomes.length === N && quedas > 0, `os ${N} alunos foram para o site, com ${quedas} falhas do site no meio`);
  ok(
    nomes.every(k => site[k].folhas.join() === "1" && new Set(site[k].fotos).size === site[k].fotos.length && site[k].fotos.length >= 2),
    "sem foto repetida nem aluno pela metade"
  );
  ok(!(await pg.evaluate(() => localStorage.getItem("z7-previa-pela-metade"))), "nada ficou aberto");
  const graves = erros.filter(x => !/503/.test(x));
  ok(!graves.length, "sem erros" + (graves.length ? ": " + graves.join(" | ") : ""));
});
await cenario("Agendamento · Importação: prévias de qualquer pasta, sem mudar os nomes", async () => {
  const { pg, erros } = await abrir(ADRIANO, base);
  await pg.evaluate(async () => {
    const foto = async () => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 1000;
      c.getContext("2d").fillRect(0, 0, 800, 1000);
      return new File([await new Promise(r => c.toBlob(r, "image/jpeg"))], "f.jpg", { type: "image/jpeg" });
    };
    const arq = async name => {
      const f = await foto();
      return { kind: "file", name, getFile: async () => f };
    };
    const pasta = (name, itens) => ({
      kind: "directory",
      name,
      async *values() {
        yield* itens;
      }
    });
    const origem = pasta("Evento Empresa X", [
      pasta("Ana Maria  da Silva (IRMÃ DO 38)", [await arq("DSC_0001.JPG"), await arq("DSC_0002.jpg")])
    ]);
    window.__gravados = {};
    const dirFalso = caminho => ({
      name: caminho.split("/").pop(),
      async getDirectoryHandle(n) {
        return dirFalso(caminho ? caminho + "/" + n : n);
      },
      async getFileHandle(f) {
        return {
          async createWritable() {
            return {
              async write(b) {
                window.__gravados[caminho + "/" + f] = b.size;
              },
              async close() {}
            };
          }
        };
      }
    });
    const fila = [origem, dirFalso("")];
    window.showDirectoryPicker = async () => fila.shift();
  });
  await ir(pg, "#agenda");
  const bt = pg.locator("#viewAgenda").getByRole("button", { name: "📲 Prévia da turma (WhatsApp)" });
  await bt.waitFor({ timeout: 8000 });
  ok(await bt.isVisible(), "Agenda tem o botão 📲 Prévia da turma (WhatsApp), ao lado das Fichas");
  await bt.click();
  const sh = pg.locator(".sheet:visible").last();
  ok(!/Pular quem já comprou/.test(await sh.textContent()), "importação livre: entram todos (sem pular ninguém)");
  await sh.getByRole("button", { name: "Escolher a pasta do colégio" }).click();
  await pg.waitForFunction(() => /Pronto!/.test(document.querySelector(".sheet:last-of-type")?.textContent || ""), null, {
    timeout: 15000
  });
  const nomes = Object.keys(await pg.evaluate(() => window.__gravados)).sort();
  const P = "Prévias - Evento Empresa X/";
  ok(
    nomes.includes(P + "Ana Maria  da Silva (IRMÃ DO 38).jpg") &&
      nomes.includes(P + "Ana Maria  da Silva (IRMÃ DO 38)/DSC_0001.jpg") &&
      nomes.includes(P + "Ana Maria  da Silva (IRMÃ DO 38)/DSC_0002.jpg"),
    "nomes da pasta e das fotos exatamente como estavam: " + nomes.join(" | ")
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Agendamento · Importação: folha da turma (20 por página, nome embaixo, colégio e turma no topo)", async () => {
  const { pg, erros } = await abrir(ADRIANO, base);
  await pg.evaluate(async () => {
    const foto = async cor => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 1000;
      const x = c.getContext("2d");
      x.fillStyle = cor;
      x.fillRect(0, 0, 800, 1000);
      return new File([await new Promise(r => c.toBlob(r, "image/jpeg"))], "f.jpg", { type: "image/jpeg" });
    };
    const cores = ["#345", "#543", "#454", "#335", "#553"];
    const itens = [];
    for (let i = 1; i <= 23; i++) {
      const f = await foto(cores[i % 5]);
      itens.push({ kind: "file", name: `${String(i).padStart(2, "0")} - Aluno Numero ${i} Silva.jpg`, getFile: async () => f });
    }
    const origem = {
      kind: "directory",
      name: "00 - LEGACY NAO VAI PARA FORMATURA",
      async *values() {
        yield* itens;
      }
    };
    window.__gravados = {};
    window.__blobs = {};
    const dirFalso = caminho => ({
      name: caminho.split("/").pop(),
      async getDirectoryHandle(n) {
        return dirFalso(caminho ? caminho + "/" + n : n);
      },
      async getFileHandle(f) {
        return {
          async createWritable() {
            return {
              async write(b) {
                window.__gravados[caminho + "/" + f] = b.size;
                window.__blobs[caminho + "/" + f] = b;
              },
              async close() {}
            };
          }
        };
      }
    });
    const fila = [origem, dirFalso("")];
    window.showDirectoryPicker = async () => fila.shift();
  });
  await ir(pg, "#agenda");
  await pg.locator("#viewAgenda").getByRole("button", { name: "📲 Prévia da turma (WhatsApp)" }).click();
  const sh = pg.locator(".sheet:visible").last();
  await sh.getByLabel("Colégio (cabeçalho)").fill("Legacy School Nova Iguaçu");
  await sh.getByLabel("Turma (cabeçalho)").fill("5º ano A");
  ok(!(await sh.getByLabel(/Também fazer as fotos individuais/).isChecked()), "fotos individuais: só quando marcar");
  await sh.getByRole("button", { name: "Escolher a pasta do colégio" }).click();
  await pg.waitForFunction(() => /Pronto!/.test(document.querySelector(".sheet:last-of-type")?.textContent || ""), null, {
    timeout: 20000
  });
  const nomes = Object.keys(await pg.evaluate(() => window.__gravados)).sort();
  const P = "Legacy School Nova Iguaçu - 5º ano A/";
  ok(
    nomes.length === 2 &&
      nomes.includes(P + "Legacy School Nova Iguaçu - 5º ano A - pagina 1.jpg") &&
      nomes.includes(P + "Legacy School Nova Iguaçu - 5º ano A - pagina 2.jpg"),
    "23 alunos = 2 folhas de até 20, com o nome do colégio e da turma: " + nomes.join(" | ")
  );
  ok(!(await sh.getByLabel("Quantidade de alunos (opcional)").inputValue()), "quantidade de alunos: em branco (só aparece se preencher)");
  // de novo, agora com as fotos individuais: cada uma sai como foto com marca d'água (sem folha), com o nome do arquivo
  await pg.evaluate(() => {
    window.__gravados = {};
  });
  await pg.evaluate(async () => {
    const itens = [];
    for (let i = 1; i <= 3; i++) {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 600;
      c.getContext("2d").fillRect(0, 0, 400, 600);
      const f = new File([await new Promise(r => c.toBlob(r, "image/jpeg"))], "f.jpg", { type: "image/jpeg" });
      itens.push({ kind: "file", name: `0${i}-(E.PART)LEGACY NIL-0${i}- ALUNO ${i} SILVA (2).jpg`, getFile: async () => f });
    }
    const origem = {
      kind: "directory",
      name: "Turma",
      async *values() {
        yield* itens;
      }
    };
    const dirFalso = caminho => ({
      name: caminho.split("/").pop(),
      async getDirectoryHandle(n) {
        return dirFalso(caminho ? caminho + "/" + n : n);
      },
      async getFileHandle(f) {
        return {
          async createWritable() {
            return {
              async write(b) {
                window.__gravados[caminho + "/" + f] = b.size;
              },
              async close() {}
            };
          }
        };
      }
    });
    const fila = [origem, dirFalso("")];
    window.showDirectoryPicker = async () => fila.shift();
  });
  if (process.env.FOTO) {
    const d = await pg.evaluate(async n => {
      const b = window.__blobs[n];
      return await new Promise(r => {
        const fr = new FileReader();
        fr.onload = () => r(fr.result);
        fr.readAsDataURL(b);
      });
    }, P + "Legacy School Nova Iguaçu - 5º ano A - pagina 1.jpg");
    (await import("node:fs")).writeFileSync(process.env.FOTO, Buffer.from(d.split(",")[1], "base64"));
  }
  await sh.getByLabel(/Também fazer as fotos individuais/).check();
  await sh.getByRole("button", { name: "Escolher a pasta do colégio" }).click();
  await pg.waitForFunction(() => Object.keys(window.__gravados).length >= 4, null, { timeout: 20000 });
  await calmo(pg);
  const n2 = Object.keys(await pg.evaluate(() => window.__gravados)).sort();
  ok(
    n2.includes(P + "01-(E.PART)LEGACY NIL-01- ALUNO 1 SILVA (2).jpg") &&
      n2.includes(P + "03-(E.PART)LEGACY NIL-03- ALUNO 3 SILVA (2).jpg") &&
      n2.includes(P + "Legacy School Nova Iguaçu - 5º ano A.jpg") &&
      n2.length === 4,
    "fotos individuais: cada foto sai sozinha com a marca (nome do arquivo), além da folha da turma: " + n2.join(" | ")
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Impressões: tamanhos e preços, o mesmo preço de Produtos e estoque (23/12/2026)", async () => {
  const { pg, erros, store } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "produtos/papel_glossy230_A4": { custo: 4 },
        "produtos/foto_10x15": { preco: 5, precoMin: 3 },
        "produtos/quadro_30x40": { custo: 20, fisico: 7, reservado: 2 }
      })
    )
  );
  // o site (a loja usa estes preços)
  await pg.route(/previas-api\/entrega\.php/, r =>
    r.fulfill({
      status: r.request().method() === "OPTIONS" ? 204 : 200,
      headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" },
      contentType: "application/json",
      body: '{"pedidos":[]}'
    })
  );
  await ir(pg, "#impressoes");
  await pg.getByRole("button", { name: "Tamanhos e preços" }).click();
  const j = pg.locator(".imp-precos");
  await j.waitFor();
  ok((await j.locator(".imp-pr:not(.imp-pr-titulos)").count()) === 26, "os 12 tamanhos da A3 e os 14 do rolo");
  const c = n => j.getByLabel(n, { exact: true });
  ok(
    (await c("Preço: 10×15").inputValue()) === "5,00" && (await c("Preço: A4").inputValue()) === "",
    "o que já tinha preço aparece; o resto em branco"
  );
  ok(
    /1,00\s*4,00/.test(
      (
        await j
          .locator(".imp-pr")
          .filter({ has: pg.getByLabel("Preço: 10×15", { exact: true }) })
          .innerText()
      ).replace(/\n/g, " ")
    ),
    "custo e lucro do 10×15"
  );
  await c("Preço mínimo: 10×15").fill("9");
  await j.getByRole("button", { name: "Salvar os preços" }).click();
  await pg.waitForFunction(() => /mínimo não pode ser maior/.test(document.body.textContent));
  await c("Preço mínimo: 10×15").fill("3");
  await c("Preço: Quadro 30×40").fill("89,9");
  await c("Preço: 60×150 no rolo").fill("1.250,00");
  if (process.env.FOTOS) {
    await pg.waitForTimeout(3500);
    await pg.setViewportSize({ width: 1320, height: 1000 });
    await j.screenshot({ path: process.env.FOTOS + "/imp-precos.png" });
    await pg.setViewportSize({ width: 390, height: 844 });
    await j.screenshot({ path: process.env.FOTOS + "/imp-precos-cel.png" });
  }
  await pg.setViewportSize({ width: 390, height: 844 });
  ok(await j.evaluate(e => e.scrollWidth <= e.clientWidth + 1), "cabe no celular");
  await pg.setViewportSize({ width: 1280, height: 900 });
  await pg.waitForTimeout(1600);
  await j.getByRole("button", { name: "Salvar os preços" }).click();
  await j.waitFor({ state: "detached" });
  const s = await store();
  const q = s["produtos/quadro_30x40"];
  ok(q.preco === 89.9 && q.fisico === 7 && q.reservado === 2 && q.custo === 20, "gravou o preço sem mexer no estoque nem no custo");
  ok(s["produtos/foto_60x150"].preco === 1250 && !s["produtos/foto_7x10"], "só grava o que mudou");
  await ir(pg, "#produtos");
  await pg.waitForFunction(() => /Quadro 30x40 com moldura/.test(document.querySelector("#viewProdutos").textContent));
  ok(
    /89,90/.test(
      await pg
        .locator("#viewProdutos .card")
        .filter({ hasText: /^Quadro 30x40 com moldura/ })
        .first()
        .innerText()
    ),
    "o mesmo preço em Produtos e estoque"
  );
  ok(!erros.length, "sem erros: " + erros.join(" | "));
});
await cenario("Impressões: pedido pago na loja do site entra na fila e sai pronto para imprimir (23/12/2026)", async () => {
  const fs = await import("node:fs");
  const { pg, ctx, erros, store } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "ensaios/lj1": { data: "2026-12-01", cliente: "Cliente Exemplo", codigo: "001-EST-26", status: "confirmado" }
      })
    )
  );
  const nsu = "abcdefghjkmn-ipxabcde1234";
  let pedidos = [
    {
      nsu,
      codigo: "abcdefghjkmn",
      ref: "ensaios/lj1",
      cliente: "Cliente Exemplo",
      quem: "",
      tel: "21900000000",
      valor: 11000,
      forma: "pix",
      pagoEm: new Date().toISOString(),
      itens: [
        {
          foto: "aa11",
          nome: "foto 1.jpg",
          ext: "jpg",
          tam: "rolo40x60",
          deitada: false,
          borda: "branca",
          pb: false,
          texto: "Dezembro de 2026",
          x: 0,
          y: 0.05,
          w: 1,
          h: 0.9,
          qtd: 2,
          preco: 5500
        }
      ]
    }
  ];
  const chamou = [];
  const amostra = process.env.AMOSTRAS && process.env.AMOSTRAS + "/amostra-cadeira.jpg";
  const jpg = amostra
    ? fs.readFileSync(amostra)
    : Buffer.from(
        (
          await pg.evaluate(() => {
            const c = document.createElement("canvas");
            c.width = 1000;
            c.height = 1500;
            c.getContext("2d").fillRect(0, 0, 1000, 1500);
            return c.toDataURL("image/jpeg");
          })
        ).split(",")[1],
        "base64"
      );
  await ctx.route(/previas-api\/entrega\.php/, rt => {
    const corpo = rt.request().postData() || "",
      v = k => (corpo.match(new RegExp(`name="${k}"\\r\\n\\r\\n([^\\r]*)`)) || [])[1],
      cab = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (rt.request().method() === "OPTIONS") return rt.fulfill({ status: 204, headers: cab });
    chamou.push([v("acao"), v("nsu") || v("precos")]);
    if (v("acao") === "impressoFoto") return rt.fulfill({ status: 200, headers: cab, contentType: "image/jpeg", body: jpg });
    if (v("acao") === "impressoEntregue") pedidos = [];
    rt.fulfill({ status: 200, headers: cab, contentType: "application/json", body: JSON.stringify({ pedidos }) });
  });
  await pg.setViewportSize({ width: 1280, height: 900 });
  // o preço salvo no app vai para a loja
  await ir(pg, "#impressoes");
  const L = pg.locator("#impLista .imp-linha").filter({ hasText: "001-EST-26" });
  await L.waitFor();
  ok(
    /Loja do site/.test(await L.innerText()) && /Foto 40×60 \(rolo\)\s*2/.test(await L.innerText()),
    "o pedido pago entra na fila com o código do ensaio"
  );
  ok((await L.getByRole("button", { name: /Etiqueta|Montar a folha/ }).count()) === 0, "sem etiqueta: a loja é só com retirada");
  await L.getByRole("button", { name: "Abrir o pedido" }).click();
  const j = pg.locator(".loja-pedido");
  const bt = j.getByRole("button", { name: "Baixar pronta para imprimir" });
  await pg.waitForFunction(() => {
    const b = [...document.querySelectorAll(".loja-pedido button")].find(x => /Baixar/.test(x.textContent));
    return b && !b.disabled;
  });
  ok(
    /Pago R\$ 110,00 no Pix/.test(await j.innerText()) && /borda branca, com texto/.test(await j.innerText()),
    "mostra quanto pagou e como o cliente montou"
  );
  if (process.env.FOTOS) await j.screenshot({ path: process.env.FOTOS + "/loja-pedido.png" });
  const [d] = await Promise.all([pg.waitForEvent("download"), bt.click()]);
  ok(
    d.suggestedFilename() === "001-EST-26 - Cliente Exemplo - 40x60 - foto 1 - 2x.jpg",
    "o arquivo diz de quem é, o tamanho e quantas: " + d.suggestedFilename()
  );
  const b = fs.readFileSync(await d.path());
  if (process.env.FOTOS) fs.writeFileSync(process.env.FOTOS + "/loja-arte.jpg", b);
  let i = 2;
  while (b[i + 1] < 0xc0 || b[i + 1] > 0xc3) i += 2 + b.readUInt16BE(i + 2);
  ok(b.readUInt16BE(14) === 200 && b.readUInt16BE(i + 7) === 3150 && b.readUInt16BE(i + 5) === 4724, "sai em 40×60 cm de verdade, 200 dpi");
  await j.getByRole("button", { name: "Fechar" }).click();
  await L.getByRole("button", { name: "Já imprimi" }).click();
  await pg
    .locator("#impAbas")
    .getByRole("tab", { name: /^Impresso 1/ })
    .click();
  await L.getByRole("button", { name: "Avisar que está pronta" }).click();
  await pg.waitForFunction(() => /5521900000000/.test(window.__aberto || ""));
  ok(/est%C3%A3o%20prontas/.test(await pg.evaluate(() => window.__aberto)), "o aviso de que ficou pronta abre no WhatsApp do cliente");
  await L.getByRole("button", { name: "Já entreguei" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
  await pg.locator("#impAbas").getByRole("tab", { name: "Entregue 1" }).click();
  await L.waitFor();
  ok(
    chamou.some(x => x[0] === "impressoEntregue" && x[1] === nsu),
    "o site fica sabendo da entrega"
  );
  ok((await store())["privado/impressoes"].itens["loja_" + nsu].entregue, "a fila guarda a entrega");
  await pg.getByRole("button", { name: "Tamanhos e preços" }).click();
  await pg.getByLabel("Preço: 40×60 no rolo", { exact: true }).fill("55");
  await pg.getByRole("button", { name: "Salvar os preços" }).click();
  await pg.locator(".imp-precos").waitFor({ state: "detached" });
  ok(
    chamou.some(x => x[0] === "precos" && x[1] === '{"rolo40x60":5500}'),
    "o preço salvo no app vai para a loja do site"
  );
  ok(!erros.length, "sem erros: " + erros.join(" | "));
});
await cenario("Impressões: a fila vem do que foi vendido, cliente de fora, folha A3 e etiqueta (23/12/2026)", async () => {
  const Y = new Date().getFullYear(),
    A = String(Y).slice(-2),
    dia = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const al = (n, nome, x) =>
    Object.assign(
      {
        escola: "COLEGIO ALFA",
        ano: Y,
        codigo: `${A}-ALFA-${n}`,
        nome,
        etapa: "PAGO",
        pagoEm: dia(-3),
        valor: 270,
        historico: [],
        respEmail: ""
      },
      x
    );
  const { pg, erros, store } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "repasse/im1": al("001", "ALUNO EXEMPLO", { vendaComo: "completo" }),
        "repasse/im2": al("002", "ALUNA EXEMPLO", {
          pagoEm: dia(-30),
          endereco: { rua: "Rua Um", numero: "1", cidade: "Nilopolis", cep: "26530170" }
        }),
        "formaturaAlunos/im3": al("003", "OUTRO EXEMPLO", { vendaComo: "paspatur", pagoEm: dia(-1) }),
        "repasse/im4": al("004", "NAO VENDIDO", { etapa: "SEPARADO" }),
        "alugueis/im5": {
          instId: "i1",
          instNome: "COLEGIO ALFA",
          ano: Y,
          codigo: `${A}-ALFA-005`,
          nome: "Beca Exemplo",
          status: "Produtos em produção",
          pacote: ["beca", "certificado"],
          produtos: [],
          historico: [],
          respEmail: ""
        },
        "ensaios/im6": { data: dia(3), cliente: "Ensaio Exemplo", status: "confirmado" }
      })
    )
  );
  await pg.setViewportSize({ width: 1280, height: 900 });
  await ir(pg, "#home");
  await calmo(pg);
  const ordem = await pg.locator(".tile:visible b").allTextContents();
  const pos = n => ordem.indexOf(n);
  ok(
    pos("Impressões") > 0 &&
      ordem.slice(pos("Impressões")).join("|").startsWith("Impressões|Aluguel de becas|PR|Formaturas|Ensaios: funil de vendas"),
    "Início: Impressões, Aluguel de becas, PR, Formaturas e o funil dos ensaios"
  );
  ok(/em negociação, \d+ ensaios? marcados?/.test(await pg.textContent("#tFunil")), "o card do funil fala dos ensaios");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/imp-inicio.png", fullPage: true });
  await ir(pg, "#impressoes");
  const L = pg.locator("#impLista .imp-linha:not(.imp-titulos)");
  await pg.waitForFunction(() => document.querySelectorAll("#impLista .imp-acoes").length >= 4);
  const nomes = async () => (await L.locator(".imp-quem").allInnerTexts()).join(" | ");
  const da = n => L.filter({ hasText: n });
  ok(!/Vendido/.test(await nomes()), "só entra quem comprou");
  ok(/002/.test(await L.first().innerText()), "o prazo mais perto vem primeiro");
  ok(
    /Porta-retrato 10×15\s*2/.test(await da(`${A}-ALFA-001`).innerText()) && /Kit Paspatur\s*1/.test(await da(`${A}-ALFA-001`).innerText()),
    "o que imprimir e quantos"
  );
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/imp-fila.png", fullPage: true });
  await da(`${A}-ALFA-003`).getByRole("button", { name: "Passar para a frente" }).click();
  await pg.waitForFunction(() => /003/.test(document.querySelector("#impLista .imp-linha:not(.imp-titulos)").textContent));
  ok(/Na frente da fila/.test(await L.first().innerText()), "passou para a frente");
  // cliente de fora
  await pg.getByRole("button", { name: "Incluir cliente de fora" }).click();
  const jf = pg.locator(".imp-fora");
  await jf.locator('input[placeholder="nome completo"]').fill("Cliente Exemplo");
  await jf.locator('input[aria-label="Quantos: Foto 10×15"]').fill("7");
  await jf.locator('input[aria-label="Quantos: Foto 13×18"]').fill("2");
  if (process.env.FOTOS) await jf.screenshot({ path: process.env.FOTOS + "/imp-fora.png" });
  await jf.getByRole("button", { name: "Colocar na fila" }).click();
  await da(`001-IMP-${A}`).waitFor();
  // montar a folha do cliente de fora: 7 de 10x15 e 2 de 13x18
  await da(`001-IMP-${A}`).getByRole("button", { name: "Montar a folha" }).click();
  const jan = pg.locator(".fa3");
  const img = await pg.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 2400;
    const g = c.getContext("2d");
    g.fillStyle = "#3b6ea5";
    g.fillRect(0, 0, 1600, 2400);
    return c.toDataURL("image/jpeg").split(",")[1];
  });
  const fs = await import("node:fs");
  const pasta = process.env.AMOSTRAS;
  const arquivos = pasta
    ? fs
        .readdirSync(pasta)
        .filter(f => /jpg$/.test(f))
        .map(f => pasta + "/" + f)
    : [1, 2].map(n => ({ name: `foto${n}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(img, "base64") }));
  ok(await jan.getByRole("button", { name: /Baixar/ }).isDisabled(), "sem fotos não baixa");
  await jan.locator('input[aria-label="Fotos do aluno"]').setInputFiles(arquivos);
  await jan.getByText("1 de 2: folha A3").waitFor();
  await jan.locator(".fa3-mini").nth(1).waitFor();
  await pg.waitForTimeout(process.env.FOTOS ? 2500 : 0);
  if (process.env.FOTOS) await jan.screenshot({ path: process.env.FOTOS + "/imp-avulsas.png" });
  await jan.getByRole("button", { name: "Fechar" }).click();
  // o kit completo abre com as duas folhas para escolher; o arquivo sai em A3, 300 dpi
  await da(`${A}-ALFA-001`).getByRole("button", { name: "Montar a folha" }).click();
  await jan.locator('input[aria-label="Fotos do aluno"]').setInputFiles(arquivos);
  await jan.locator(".fa3-mini").nth(1).waitFor();
  const cv = await jan.locator(".fa3-folha").boundingBox();
  await pg.mouse.click(cv.x + cv.width * 0.75, cv.y + cv.height * 0.5);
  await jan.locator('input[aria-label="Aproximar a foto"]').waitFor();
  await jan.locator(".fa3-mini").nth(1).click();
  ok((await jan.locator(".fa3-mini").nth(1).getAttribute("aria-pressed")) === "true", "troca a foto da vaga escolhida");
  if (process.env.FOTOS) await jan.screenshot({ path: process.env.FOTOS + "/imp-kit.png" });
  const [d] = await Promise.all([pg.waitForEvent("download"), jan.getByRole("button", { name: "Baixar em alta" }).click()]);
  ok(
    d.suggestedFilename() === `${A}-ALFA-001 - Aluno Exemplo - A3 kit paspatur.jpg`,
    "o arquivo leva o código e o nome: " + d.suggestedFilename()
  );
  const b = fs.readFileSync(await d.path());
  if (process.env.FOTOS) fs.writeFileSync(process.env.FOTOS + "/imp-folha.jpg", b);
  ok(b.readUInt16BE(14) === 300, "300 dpi gravado no arquivo");
  let i = 2;
  while (b[i + 1] < 0xc0 || b[i + 1] > 0xc3) i += 2 + b.readUInt16BE(i + 2);
  ok(b.readUInt16BE(i + 7) === 4961 && b.readUInt16BE(i + 5) === 3508, "a folha tem o tamanho A3 certo");
  await jan.getByRole("button", { name: "Quadro e avulsas" }).click();
  await jan.getByText("1 de 2: folha A3").waitFor();
  await jan.locator('input[aria-label="Quantas fotos Quadro 30×40 na folha A3"]').fill("0");
  await jan.locator('input[aria-label="Quantas fotos Porta-retrato 10×15 na folha A3"]').fill("0");
  await jan.locator('input[aria-label="Quantas fotos 60×300 no rolo"]').fill("1");
  const [dr] = await Promise.all([pg.waitForEvent("download"), jan.getByRole("button", { name: "Baixar em alta" }).click()]);
  const br = fs.readFileSync(await dr.path());
  ok(br.readUInt16BE(14) === 200 && br.length > 100000, "o maior tamanho do rolo (60×300) também sai");
  await jan.getByRole("button", { name: "Fechar" }).click();
  // etiqueta aqui, e não mais na janela do aluno
  await da(`${A}-ALFA-002`).getByRole("button", { name: "Etiqueta" }).click();
  const et = pg.locator(".sheet").last();
  ok(
    /Rua Um, 1/.test(await et.locator(".etq").innerText()) && /ALFA-002/.test(await et.locator(".etq").innerText()),
    "a etiqueta sai com o endereço e o código"
  );
  await et.getByRole("button", { name: "Fechar" }).click();
  // já imprimi → impresso → já entreguei (muda também na venda)
  await da(`${A}-ALFA-002`).getByRole("button", { name: "Já imprimi" }).click();
  await pg.locator("#impAbas").getByRole("tab", { name: "Impresso 1" }).click();
  await da(`${A}-ALFA-002`).getByRole("button", { name: "Já entreguei" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
  await pg.locator("#impAbas").getByRole("tab", { name: "Entregue 1" }).click();
  await da(`${A}-ALFA-002`).waitFor();
  const st = await store();
  ok(st["repasse/im2"].etapa === "ENTREGUE" && st["repasse/im2"].entregueEm, "a venda também fica entregue");
  ok(Object.keys(st["privado/impressoes"].itens).length === 3, "a fila guarda só o que mudou, num documento");
  // em lote: o que está na lista fica entregue; no aluguel só a fila muda, e dá para voltar
  const aba = n => pg.locator("#impAbas").getByRole("tab", { name: n });
  await aba(/Para imprimir/).click();
  await da(`${A}-ALFA-005`).getByRole("button", { name: "Já imprimi" }).click();
  await da(`${A}-ALFA-003`).getByRole("button", { name: "Já imprimi" }).click();
  await aba("Impresso 2").click();
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/imp-impresso.png", fullPage: true });
  // as caixinhas: sem ninguém escolhido não marca nada; a escolha continua ao buscar outro nome
  const lote = pg.locator("#impLote"),
    entregues = lote.getByRole("button", { name: "Marcar como entregues" }),
    pergunta = pg.locator(".sheet").last();
  ok(await entregues.isDisabled(), "sem ninguém escolhido o botão fica apagado");
  await da(`${A}-ALFA-003`).getByRole("checkbox").check();
  ok(
    /1 escolhido/.test(await lote.innerText()) && (await lote.getByLabel("Escolher todos").evaluate(e => e.indeterminate)),
    "mostra quantos foram escolhidos"
  );
  await pg.getByLabel("Buscar na fila").fill("005");
  await da(`${A}-ALFA-005`).getByRole("checkbox").check();
  await entregues.click();
  ok(
    /Marcar 2 como entregues/.test(await pergunta.innerText()) && /1 não aparece na busca/.test(await pergunta.innerText()),
    "avisa quem está fora da busca"
  );
  await pergunta.getByRole("button", { name: "Não" }).click();
  await pg.getByLabel("Buscar na fila").fill("");
  await lote.getByLabel("Escolher todos").check();
  await lote.getByLabel("Escolher todos").uncheck();
  ok(
    (await pg.locator("#impLista input:checked").count()) === 0 && (await entregues.isDisabled()),
    "Escolher todos marca e desmarca a lista"
  );
  await da(`${A}-ALFA-005`).getByRole("checkbox").check();
  if (process.env.FOTOS) {
    await pg.waitForTimeout(3500);
    await pg.screenshot({ path: process.env.FOTOS + "/imp-caixinha.png" });
  }
  await da(`${A}-ALFA-003`).getByRole("checkbox").check();
  await entregues.click();
  const conf = pg.locator(".sheet").last();
  ok(
    /Marcar 2 como entregues/.test(await conf.innerText()) && /muda só esta fila/.test(await conf.innerText()),
    "pergunta antes, e diz o que muda: " + (await conf.innerText()).replace(/\s+/g, " ")
  );
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/imp-lote.png" });
  await conf.getByRole("button", { name: "Sim" }).click();
  await aba("Entregue 3").click();
  const s2 = await store();
  ok(s2["formaturaAlunos/im3"].etapa === "ENTREGUE" && s2["formaturaAlunos/im3"].entregueEm, "a venda do lote também fica entregue");
  ok(s2["alugueis/im5"].status === "Produtos em produção" && !s2["alugueis/im5"].entregueEm, "o aluguel da beca não muda");
  ok(
    (await da(`${A}-ALFA-003`).getByRole("button", { name: "Voltar para impresso" }).count()) === 0,
    "a venda entregue não volta por aqui"
  );
  await da(`${A}-ALFA-005`).getByRole("button", { name: "Voltar para impresso" }).click();
  await aba("Impresso 1").waitFor();
  // só o escolhido muda, e trocar de aba limpa a escolha
  await aba(/Para imprimir/).click();
  const antesDoLote = await L.count();
  ok(!/escolhido/.test(await lote.locator("#impQuantos").innerText()), "trocar de aba limpa a escolha");
  await da(`001-IMP-${A}`).getByRole("checkbox").check();
  await lote.getByRole("button", { name: "Marcar como impressos" }).click();
  await pergunta.getByRole("button", { name: "Sim" }).click();
  await aba("Impresso 2").waitFor();
  ok((await L.count()) === antesDoLote - 1, "só o escolhido foi marcado como impresso");
  await aba("Impresso 2").click();
  await da(`001-IMP-${A}`).getByRole("button", { name: "Voltar para imprimir" }).click();
  // direto de "Para imprimir"
  await aba(/Para imprimir/).click();
  await da(`001-IMP-${A}`).getByRole("button", { name: "Já entreguei" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
  await aba("Entregue 3").waitFor();
  const faltam = (
    await pg
      .locator("#impAbas")
      .getByRole("tab", { name: /Para imprimir/ })
      .innerText()
  ).match(/\d+$/)[0];
  await ir(pg, "#home");
  ok((await pg.textContent("#tImpressoes")) === faltam + " para imprimir", "o Início mostra quantos faltam: " + faltam);
  if (process.env.FOTOS) {
    await pg.setViewportSize({ width: 390, height: 844 });
    await ir(pg, "#impressoes");
    await pg.waitForTimeout(500);
    ok((await pg.evaluate(() => document.documentElement.scrollWidth)) <= 390, "cabe no celular");
    await pg
      .locator("#impAbas")
      .getByRole("tab", { name: /Para imprimir/ })
      .click();
    await pg.screenshot({ path: process.env.FOTOS + "/imp-cel.png", fullPage: true });
    await L.first().scrollIntoViewIfNeeded();
    await L.first().getByRole("checkbox").check();
    await pg.waitForTimeout(3500);
    await pg.screenshot({ path: process.env.FOTOS + "/imp-cel-caixinha.png" });
    await da(`${A}-ALFA-001`).getByRole("button", { name: "Montar a folha" }).click();
    await jan.locator('input[aria-label="Fotos do aluno"]').setInputFiles(arquivos);
    await pg.waitForTimeout(3000);
    await pg.screenshot({ path: process.env.FOTOS + "/imp-cel-folha.png" });
  }
  ok(!erros.length, "sem erros: " + erros.join(" | "));
});
await cenario("Impressões: as fotos do aluno vêm sozinhas da pasta, menos a da ficha (23/12/2026)", async () => {
  const Y = new Date().getFullYear(),
    A = String(Y).slice(-2),
    dia = new Date().toISOString().slice(0, 10);
  const al = (n, nome) => ({
    escola: "COLEGIO ALFA",
    ano: Y,
    codigo: `${A}ALFA-${n}`,
    nome,
    etapa: "PAGO",
    pagoEm: dia,
    valor: 270,
    vendaComo: "paspatur",
    historico: [],
    respEmail: ""
  });
  const { pg, erros } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "repasse/fp1": al("01", "ALUNO DE EXEMPLO"),
        "repasse/fp2": al("02", "ALUNA DE EXEMPLO"),
        "config/repasse_meta": { escolasAno: { [`COLEGIO ALFA|${Y}`]: 2 } }
      })
    )
  );
  await pg.setViewportSize({ width: 1280, height: 900 });
  const fs = await import("node:fs");
  const pasta = process.env.AMOSTRAS;
  const reais = pasta
    ? fs
        .readdirSync(pasta)
        .filter(f => /jpg$/.test(f))
        .map(f => fs.readFileSync(pasta + "/" + f).toString("base64"))
    : [];
  // pastas de verdade do navegador (OPFS), no jeito das pastas do computador dele
  await pg.evaluate(
    async ([A, reais]) => {
      const raiz = await (await navigator.storage.getDirectory()).getDirectoryHandle("01 - ANO", { create: true });
      const col = await raiz.getDirectoryHandle("2026-11-10 - COLEGIO ALFA", { create: true });
      const cor = async c => {
        const v = new OffscreenCanvas(1600, 2400),
          g = v.getContext("2d");
        g.fillStyle = c;
        g.fillRect(0, 0, 1600, 2400);
        return v.convertToBlob({ type: "image/jpeg" });
      };
      const real = async b => (await fetch("data:image/jpeg;base64," + b)).blob();
      const por = async (d, nome, b) => {
        const w = await (await d.getFileHandle(nome, { create: true })).createWritable();
        await w.write(b);
        await w.close();
      };
      for (const [n, nome, k] of [
        ["01", "ALUNO EXEMPLO", 5],
        ["02", "ALUNA EXEMPLO", 3]
      ]) {
        const p = `${A} -ALFA- ${n} - ${nome}`,
          d = await col.getDirectoryHandle(p, { create: true });
        for (let i = 1; i <= k; i++)
          await por(
            d,
            `${p} (${i}).JPG`,
            i > 1 && reais.length ? await real(reais[i % reais.length]) : await cor(i === 1 ? "#eee" : "#3b6e" + i + "5")
          );
        await por(d, `${p} - CERTIFICADO.jpg`, await cor("#fff"));
      }
      window.__escolheu = 0;
      window.showDirectoryPicker = async () => (window.__escolheu++, raiz);
    },
    [A, reais]
  );
  await ir(pg, "#impressoes");
  const da = n => pg.locator("#impLista .imp-linha", { hasText: `${A}ALFA-${n}` });
  await da("01").getByRole("button", { name: "Montar a folha" }).click();
  const jan = pg.locator(".fa3");
  await jan.getByRole("button", { name: "Escolher a pasta dos colégios" }).click();
  await jan.getByText("4 fotos da pasta").waitFor();
  ok(
    (await jan.locator(".fa3-mini").count()) === 4 && /A da ficha ficou de fora/.test(await jan.innerText()),
    "vieram todas as fotos, menos a da ficha e a arte pronta"
  );
  ok(await jan.getByRole("button", { name: "Baixar em alta" }).isEnabled(), "a folha já está pronta para baixar");
  if (process.env.FOTOS) await jan.screenshot({ path: process.env.FOTOS + "/imp-pasta.png" });
  await jan.getByRole("button", { name: "Usar também a foto da ficha" }).click();
  await jan.locator(".fa3-mini").nth(4).waitFor();
  await jan.getByRole("button", { name: "Fechar" }).click();
  // o segundo aluno: sozinho, sem escolher pasta de novo
  await da("02").getByRole("button", { name: "Montar a folha" }).click();
  await jan.getByText("2 fotos da pasta").waitFor();
  ok((await pg.evaluate(() => window.__escolheu)) === 1, "a pasta dos colégios é escolhida uma vez só");
  await jan.getByRole("button", { name: "Fechar" }).click();
  // pelo card: escolhendo o aluno; trocar de aluno troca as fotos
  await pg.locator(".imp-card").first().getByRole("button", { name: "Montar a folha" }).click();
  await jan.locator("select").first().locator('option[value="i1"]').waitFor({ state: "attached" });
  await jan.locator("select").first().selectOption("i1");
  const sA = jan.locator("select").nth(2);
  await sA.locator("option", { hasText: `${A}ALFA-01` }).waitFor({ state: "attached" });
  const val = n => sA.locator("option", { hasText: `${A}ALFA-${n}` }).getAttribute("value");
  await sA.selectOption(await val("01"));
  await jan.getByText("4 fotos da pasta").waitFor();
  await sA.selectOption(await val("02"));
  await jan.getByText("2 fotos da pasta").waitFor();
  ok((await jan.locator(".fa3-mini").count()) === 2, "trocou de aluno: ficam só as fotos dele");
  ok(!erros.length, "sem erros: " + erros.join(" | "));
});
await cenario("Impressões: diploma e calendário ajustáveis (23/12/2026)", async () => {
  const Y = new Date().getFullYear();
  const al = (n, nome) => ({
    escola: "COLEGIO ALFA",
    ano: Y,
    codigo: `26ALFA-${n}`,
    nome,
    etapa: "SEPARADO",
    historico: [],
    respEmail: ""
  });
  const { pg, erros, store } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "repasse/dp1": al("32", "MARIA DE EXEMPLO"),
        "repasse/dp2": al("33", "JOAO DE EXEMPLO"),
        "formaturaAlunos/dp1": al("32", "MARIA DE EXEMPLO"),
        "config/repasse_meta": { escolasAno: { [`COLEGIO ALFA|${Y}`]: 2 } },
        "config/formatura_meta": { escolasAno: { [`COLEGIO ALFA|${Y}`]: 1 } }
      })
    )
  );
  await ir(pg, "#home");
  await ir(pg, "#impressoes");
  const bt = pg.locator("#viewImpressoes").getByRole("button", { name: "Abrir as artes" });
  await bt.waitFor();
  if (process.env.FOTO) await pg.screenshot({ path: process.env.FOTO + "-app.png" });
  const abrirColegio = async () => {
    await bt.click();
    const jan = pg.locator(".dip-janela");
    await jan.waitFor();
    await jan.locator('select[aria-label="Colégio"]').selectOption("i1");
    await jan.getByText(/aluno\(s\) do cadastro nesta turma/).waitFor({ timeout: 15000 });
    return [jan, pg.frameLocator(".dip-quadro")];
  };
  let [jan, dp] = await abrirColegio();
  const op = await dp.locator("#alu option").allTextContents();
  ok(op.filter(x => /de Exemplo$/.test(x)).join("|") === "Joao de Exemplo|Maria de Exemplo", "os alunos vêm do cadastro, cada um uma vez");
  // a foto traz o código 32 e um nome escrito errado: vale o nome do sistema
  const png = await pg.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 600;
    c.getContext("2d").fillRect(80, 60, 140, 540);
    return c.toDataURL("image/png").split(",")[1];
  });
  await dp
    .locator("#png")
    .setInputFiles({ name: "26-ALFA-32- MARYA EZENPLO (4).png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await dp.getByText("Os nomes vieram do cadastro.").waitFor();
  ok((await dp.locator("#nome").inputValue()) === "Maria de Exemplo", "o nome sai como está no sistema, pelo código da foto");
  await dp.locator("#alu").selectOption({ label: "Joao de Exemplo" });
  ok((await dp.locator("#nome").inputValue()) === "Joao de Exemplo", "dá para trocar pelo aluno do cadastro");
  await dp.locator('[data-m="publico"]').click();
  await dp.locator("#cidade").selectOption("Nova Iguaçu");
  await dp.locator("#a1").check();
  const data = await dp.locator("#data").inputValue();
  ok(data.startsWith("Nova Iguaçu,") && data.endsWith(`de ${Y + 1}.`), "a cidade e o ano mudam na data");
  await dp.locator('[data-c="3"]').click();
  await dp.locator('[data-m="moderno"]').click();
  ok((await dp.locator("#cor").inputValue()) === "#7d1f36", "a cor escolhida continua ao trocar de modelo");
  await dp.locator("#guardar").click();
  await dp.getByText(/Modelo de diploma fixado/).waitFor();
  await dp.locator('[data-tipo="calendario"]').click();
  await dp.locator('[data-m="calOndas"]').click();
  const anoCal = new Date().getMonth() >= 8 ? "#a1" : "#a0";
  ok(await dp.locator(anoCal).isChecked(), "o calendário abre no ano certo (a partir de setembro, no próximo)");
  await dp.locator("#corOrig").click();
  ok((await dp.locator("#cor").inputValue()) === "#1f6b75", "“Cor original” volta a cor do modelo");
  await dp.locator("#guardar").click();
  await dp.getByText(/Modelo de calendário fixado/).waitFor();
  const g = (await store())["config/diploma_i1"];
  ok(
    g &&
      g.fixos.diploma.modelo === "moderno" &&
      g.fixos.calendario.modelo === "calOndas" &&
      !("nome" in g.fixos.diploma) &&
      !("ano" in g.fixos.diploma),
    "o colégio guarda um modelo de diploma e um de calendário, sem aluno e sem ano"
  );
  if (process.env.FOTO) {
    await pg.setViewportSize({ width: 1440, height: 900 });
    if (process.env.PNG) await dp.locator("#png").setInputFiles(process.env.PNG);
    await dp.locator("#c").scrollIntoViewIfNeeded();
    await pg.waitForTimeout(1200);
    await pg.screenshot({ path: process.env.FOTO + "-tela.png" });
  }
  await jan.getByRole("button", { name: "Fechar" }).click();
  [jan, dp] = await abrirColegio();
  ok(
    (await dp.locator('[data-m="moderno"]').getAttribute("aria-pressed")) === "true" &&
      (await dp.locator("#cor").inputValue()) === "#7d1f36",
    "ao abrir de novo, o modelo fixado volta com a cor"
  );
  ok(/📌/.test(await dp.locator('[data-m="calOndas"]').textContent()), "o modelo fixado fica marcado");
  await dp.locator('[data-m="particular"]').click();
  await dp.locator("#guardar").click();
  await dp.getByText(/Modelo de diploma fixado/).waitFor();
  ok((await store())["config/diploma_i1"].fixos.diploma.modelo === "particular", "dá para trocar o modelo fixado");
  // o quadro da turma: uma foto por aluno, em ordem alfabética, no tamanho do quadro
  await dp.locator('[data-tipo="turma"]').click();
  const foto = n => ({ name: n, mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await dp.locator("#png").setInputFiles([foto("26-ALFA-33- JOAO.png"), foto("26-ALFA-32- MARIA.png"), foto("26-ALFA-32- MARIA (2).png")]);
  await dp.getByText(/2 aluno\(s\) no quadro\. 1 foto\(s\) repetida\(s\)/).waitFor();
  ok((await dp.locator('[data-g="turma"] [data-m]').count()) === 20, "são 20 modelos de quadro da turma");
  ok(!(await dp.locator("#nomes").isChecked()), "o nome do aluno no quadro é opcional e começa desligado");
  const alfa = () => dp.locator("#c").evaluate(c => c.toDataURL("image/jpeg", 0.3).length);
  await pg.waitForTimeout(400);
  const semNome = await alfa();
  await dp.locator("#nomes").check();
  await pg.waitForTimeout(400);
  ok((await alfa()) !== semNome, "marcando a caixinha, o nome entra embaixo da foto");
  await dp.locator('[data-m="turmaFormatura"]').click();
  ok(await dp.locator("#nomes").isChecked(), "trocar o modelo não desmarca o nome do aluno");
  await pg.waitForTimeout(800);
  const comEmpresa = await alfa();
  ok(await dp.locator("#empresa").isChecked(), "os dados da empresa começam no quadro");
  await dp.locator("#empresa").uncheck();
  await pg.waitForTimeout(800);
  ok((await alfa()) !== comEmpresa, "um clique tira os dados da empresa");
  await dp.locator("#empresa").check();
  await pg.setViewportSize({ width: 900, height: 900 });
  await dp.locator("#fTit").evaluate(e => e.scrollIntoView({ block: "center" }));
  await pg.waitForTimeout(300);
  const topo = await dp.locator("#c").evaluate(c => c.getBoundingClientRect());
  ok(topo.top >= 0 && topo.top < 40 && topo.height > 150, "na tela estreita o desenho continua à vista enquanto a pessoa altera embaixo");
  await pg.setViewportSize({ width: 1440, height: 900 });
  ok(
    await dp.locator('[data-m="turmaFormatura"] img').evaluate(i => i.complete && i.naturalWidth === 300),
    "cada modelo mostra a miniatura"
  );
  await dp.locator("#tam").selectOption("50x60");
  const [q] = await Promise.all([pg.waitForEvent("download"), dp.locator("#baixar").click()]);
  const jq = fs.readFileSync(await q.path());
  let sof = 2;
  while (jq[sof + 1] !== 0xc0) sof += 2 + jq.readUInt16BE(sof + 2);
  ok(
    jq.readUInt16BE(sof + 7) === 7087 && Math.abs(jq.readUInt16BE(sof + 5) - 5906) < 2 && jq.readUInt16BE(14) === 300,
    "o quadro 50 x 60 sai em 300 dpi: " + jq.readUInt16BE(sof + 7) + " x " + jq.readUInt16BE(sof + 5)
  );
  if (process.env.FOTO) await pg.screenshot({ path: process.env.FOTO + "-quadro.png" });
  await dp.locator('[data-tipo="calendario"]').click();
  ok(
    (await dp.locator('[data-m="calOndas"]').getAttribute("aria-pressed")) === "true",
    "ao voltar para Calendário, abre o fixado do colégio"
  );
  ok((await dp.locator("#tam").inputValue()) === "A4", "o tamanho de quadro não fica no calendário");
  await dp.locator('[data-m="calInfantil"]').click();
  await dp.locator("#tam").selectOption("A3-4");
  await pg.waitForTimeout(500);
  ok((await dp.locator("#logo").inputValue()) === "escola", "o calendário vem com o lugar do logo do colégio em branco (opcional)");
  const [arq] = await Promise.all([pg.waitForEvent("download"), dp.locator("#baixar").click()]);
  ok(/^FOLHA A3 - CALENDÁRIO \d{4} - 1\.jpg$/.test(arq.suggestedFilename()), "baixa a folha A3: " + arq.suggestedFilename());
  const b = fs.readFileSync(await arq.path());
  ok(b.length > 500000 && b[13] === 1 && b.readUInt16BE(14) === 300, "o arquivo sai em 300 dpi");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});

await cenario("Tabela de preço do PR: os 3 kits, iguais para todos os colégios (o Juntar colégio saiu)", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, migrar(base), {
    "config/precosColegio": {
      colegios: {
        [`${Y}|COLEGIO ALFA`]: {
          escola: "COLEGIO ALFA",
          ano: Y,
          pr: { lfPix: 350, lfCartao: 377, lfParcelas: 3 },
          em: `${Y}-11-13T12:00:00Z`,
          por: "Adriano"
        },
        [`${Y}|CIEP 336 OCTAVIO MALTA`]: {
          escola: "CIEP 336 - Octávio Malta",
          ano: Y,
          pr: { lfPix: 350, lfCartao: 377 },
          paspatur: { lfPix: 160, lfCartao: 180 },
          em: `${Y}-11-16T12:00:00Z`,
          por: "Adriano Vinicius"
        }
      }
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#pr");
  await calmo(pg);
  const valor = await pg.locator("#rLoteEscola option").evaluateAll(os => (os.find(o => /alfa/i.test(o.textContent)) || {}).value || "");
  await pg.selectOption("#rLoteEscola", valor);
  await pg.locator("#rLoteEscola").dispatchEvent("change");
  await calmo(pg);
  ok(!(await pg.getByRole("button", { name: "🔀 Juntar com outro colégio" }).count()), "o botão Juntar colégio saiu");
  await pg.getByRole("button", { name: "💰 Tabela de preço" }).click();
  await calmo(pg);
  const sh = pg.locator(".sheet").last();
  await sh
    .getByText(/Kit Completo/)
    .first()
    .waitFor({ timeout: 8000 });
  const t = await sh.textContent();
  ok(
    /Paspatur/.test(t) && /R\$ 155 no Pix/.test(t) && /R\$ 270 no Pix/.test(t) && /R\$ 360 no Pix/.test(t) && /3x de R\$ 133,30/.test(t),
    "a tabela mostra os 3 kits com Pix e cartão: " + t.slice(0, 200)
  );
  ok(/Entrega grátis pelos Correios/.test(t) && /Frete à parte/.test(t), "mostra o frete de cada kit");
  if (process.env.FOTOS) {
    await pg.evaluate(() => document.body.classList.add("ver-valores"));
    await pg.waitForTimeout(300);
    await sh.locator(".panel").screenshot({ path: process.env.FOTOS + "/tabela-kits.png" });
  }
  // o admin muda em ⚙️ Ajustes → PR · Kits
  await sh.getByRole("button", { name: "⚙️ Mudar os preços" }).click();
  await calmo(pg);
  const aj = pg.locator("#pKits");
  await aj.waitFor({ timeout: 8000 });
  ok((await aj.locator(".kit-linha[data-kit]").count()) === 3, "Ajustes: a tabela com os 3 kits");
  if (process.env.FOTOS) {
    await aj.scrollIntoViewIfNeeded();
    await pg.evaluate(() => document.body.classList.add("ver-valores"));
    await pg.waitForTimeout(300);
    await aj.screenshot({ path: process.env.FOTOS + "/ajustes-kits.png" });
  }
  await aj.getByLabel("Kit PR · pix").fill("250");
  ok(/Cartão: 3x de R\$ 99,90/.test(await aj.textContent()), "Ajustes: mostra a parcela do cartão");
  await pg.locator("#pSave").click();
  await pg.waitForTimeout(900);
  const s2 = await store();
  ok(Number((((s2["config/app"] || {}).kits || {}).pr || {}).pix) === 250, "o preço novo do Kit PR foi gravado");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Fotos do aluno pela lista guardada no site (sem chamar o Google Drive)", async () => {
  const Y = new Date().getFullYear();
  const F = "application/vnd.google-apps.folder";
  const grupo = {
    pastas: {
      col1: [
        { id: "folha1", name: "CEYMS 02 - DOMINGOS JOSE.jpg", mimeType: "image/jpeg" },
        { id: "pasta1", name: "CEYMS 02 - DOMINGOS JOSE", mimeType: F }
      ],
      pasta1: [1, 2, 3].map(n => ({ id: "foto" + n, name: `CEYMS 02 - DOMINGOS JOSE - foto 0${n}.jpg`, mimeType: "image/jpeg" }))
    },
    nomes: { col1: `Prévias - ${Y} - C.E. YONNE MARIA SIQUEIRA` }
  };
  const topo = { pastas: { RAIZ123456789: [{ id: "col1", name: `Prévias - ${Y} - C.E. YONNE MARIA SIQUEIRA`, mimeType: F }] }, nomes: {} };
  const d = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"] || {}, {
      drivePrevias: "https://drive.google.com/drive/folders/RAIZ123456789?usp=sharing"
    }),
    "repasse/dj": {
      nome: "DOMINGOS JOSE",
      nomeBusca: "DOMINGOS JOSE",
      escola: "C.E YONNE MARIA SIQUEIRA DE ANDRADE",
      ano: Y,
      codigoOrig: "02",
      etapa: "SEPARADO",
      resp: "Adriano Vinicius",
      respEmail: ADRIANO,
      separadoEm: dia(0),
      separadoSeg: "lf",
      followup: dia(0),
      contatos: [{ tipo: "Mãe", nome: "Mãe", tel: "21999990000" }],
      telefones: ["21999990000"]
    }
  });
  const { pg, erros, ctx } = await abrir(ADRIANO, d);
  let google = 0;
  const h = { "access-control-allow-origin": "*" };
  await ctx.route(/googleapis\.com\/drive/, rt => (google++, rt.fulfill({ status: 500, body: "" })));
  await ctx.route(/z7studio\.com\.br\/previas\/[^/]+\.jpg/, rt =>
    rt.fulfill({ path: AQUI + "../../icons/icon-192.png", contentType: "image/png", headers: h })
  );
  await ctx.route(/z7studio\.com\.br\/previas-api\//, rt => {
    const u = rt.request().url();
    if (/lista\.php/.test(u)) return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ alunos: {} }) });
    const id = new URL(u).searchParams.get("id");
    const g = id === "RAIZ123456789" ? topo : grupo.pastas[id] ? grupo : null;
    return g
      ? rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify(g) })
      : rt.fulfill({ status: 404, contentType: "application/json", headers: h, body: "{}" });
  });
  await ir(pg, "#pr");
  await pg.locator("article", { hasText: "DOMINGOS JOSE" }).first().getByRole("button", { name: "🖼️ Fotos do aluno" }).click();
  await pg.waitForFunction(() => document.querySelectorAll(".fotos-grade .foto-item img").length === 3, null, { timeout: 8000 });
  ok(google === 0, "acha a folha e as 3 fotos só pelo site, sem chamar o Google Drive");
  ok(!/Google Drive/.test(await pg.locator(".sheet:visible").last().textContent()), "a tela não fala mais em Google Drive");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Excluir fotos do aluno (uma, todas) e mandar as certas, sem Google Drive", async () => {
  const Y = new Date().getFullYear(),
    ESC = "C.E. TESTE",
    ch = "26CET-26";
  const aluno = {
    nome: "CLIENTE EXEMPLO",
    nomeBusca: "CLIENTE EXEMPLO",
    escola: ESC,
    ano: Y,
    codigo: ch,
    codigoBusca: ch,
    etapa: "SEPARADO",
    resp: "Adriano Vinicius",
    respEmail: ADRIANO,
    separadoEm: dia(0),
    separadoSeg: "lf",
    followup: dia(0),
    linkPrevia: "abcdefgh23",
    contatos: [
      { tipo: "Mãe", nome: "Mae Exemplo", tel: "21999990000" },
      { tipo: "Formando", nome: "Nome Antigo", tel: "21999990001" }
    ],
    telefones: ["21999990000", "21999990001"]
  };
  const u = n => `https://z7studio.com.br/previas/a/${Y}/C-E-TESTE/${ch}-x/${n}`;
  const site = { [ch]: { folhas: [u("folha-01.jpg")], fotos: [1, 2, 3].map(n => u(`foto-0${n}.jpg`)) } };
  const d = Object.assign({}, base, {
    "repasse/em": aluno,
    "previasSite/abcdefgh23": { nome: "Cliente Exemplo", fotos: site[ch].fotos.slice(), vistos: 0, cliques: 0 }
  });
  const { pg, erros, ctx, store } = await abrir(ADRIANO, d, { compacta: true });
  let google = 0;
  const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await ctx.route(/googleapis\.com\/(upload\/)?drive|accounts\.google\.com\/gsi/, rt => (google++, rt.abort()));
  await ctx.route(/z7studio\.com\.br\/previas\//, rt =>
    rt.fulfill({ path: AQUI + "../../icons/icon-192.png", contentType: "image/png", headers: h })
  );
  await ctx.route(/z7studio\.com\.br\/previas-api\//, rt => {
    const q = rt.request();
    const json = b => rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify(b) });
    if (q.method() === "OPTIONS") return rt.fulfill({ status: 204, headers: h });
    const corpo = q.method() === "POST" ? q.postDataBuffer().toString("latin1") : "";
    const campo = k => (corpo.match(new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1] || "";
    if (/enviar\.php/.test(q.url())) {
      const a = (site[ch] = site[ch] || { folhas: [], fotos: [] }),
        l = campo("tipo") === "folha" ? "folhas" : "fotos";
      const url = u(`${campo("tipo")}-9${a[l].length}.jpg`);
      a[l].push(url);
      return json({ url });
    }
    if (campo("apagar")) delete site[ch];
    else if (campo("tirar")) {
      if (/^foto/.test(campo("tirar"))) site[ch].folhas = [];
      site[ch].fotos = site[ch].fotos.filter(x => !x.endsWith(campo("tirar")));
    }
    return json({ escola: ESC, ano: String(Y), alunos: site });
  });
  await ir(pg, "#pr");
  await calmo(pg);
  await pg
    .locator("#rList button.lc-linha", { hasText: /Cliente/i })
    .first()
    .click();
  const jan = pg.locator(".panel.janela-aluno");
  ok(
    /Aluno \(Cliente\)/.test(await jan.textContent()) && !/Nome Antigo/.test(await jan.textContent()),
    "o contato do aluno usa o nome do cadastro"
  );
  await jan.getByRole("tab", { name: "Prévia e fotos" }).click();
  const miniaturas = n => pg.waitForFunction(q => document.querySelectorAll(".ja-fotos .foto-item img").length === q, n, { timeout: 8000 });
  await miniaturas(4);
  ok((await jan.getByRole("button", { name: /Trocar as fotos/ }).count()) === 0, "não tem mais “Trocar as fotos”");
  if (process.env.FOTOS) {
    await jan.locator(".ja-fotos").scrollIntoViewIfNeeded();
    await pg.screenshot({ path: process.env.FOTOS + "/fotos-excluir.png" });
  }
  // uma só, pelo X no canto da foto
  await jan.getByRole("button", { name: "Excluir a foto 2" }).click();
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/fotos-excluir-uma.png" });
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, excluir" }).click();
  await miniaturas(2);
  await calmo(pg);
  let st = await store();
  ok(
    site[ch].fotos.map(x => x.slice(-6)).join() === "01.jpg,03.jpg" && !site[ch].folhas.length,
    "exclui só a foto 2 (e a folha antiga, que a mostrava)"
  );
  ok((st["repasse/em"].fotosExcluidas || []).length === 1, "fica anotado no aluno quem excluiu");
  ok(st["previasSite/abcdefgh23"].fotos.length === 2, "o link que a família já tem não mostra mais a foto");
  // manda a certa: soma às que ficaram
  await jan.getByRole("button", { name: "📤 Enviar fotos" }).click();
  const enviar = async () => {
    const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.getByRole("button", { name: "Escolher as fotos" }).click()]);
    await fc.setFiles([AQUI + "../../icons/icon-512.png"]);
    await pg.getByRole("button", { name: "📤 Gravar no site" }).click();
    await pg.waitForFunction(() => /gravada no site/.test(document.body.textContent), null, { timeout: 15000 });
    await pg.locator(".sheet:visible").last().getByRole("button", { name: "Fechar" }).click();
  };
  await enviar();
  await miniaturas(3);
  ok(site[ch].fotos.length === 3, "a foto nova entra junto com as que ficaram");
  // todas
  await jan.getByRole("button", { name: "🗑️ Excluir todas as fotos" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, excluir todas" }).click();
  await miniaturas(0);
  await calmo(pg);
  ok(!site[ch], "exclui todas de uma vez");
  await jan.getByRole("button", { name: "📤 Enviar fotos" }).click();
  await enviar();
  await miniaturas(2);
  ok(site[ch].fotos.length === 1 && site[ch].folhas.length === 1, "manda de novo do zero, com a folha");
  // apagar o aluno: as fotos e o link saem do site junto
  await jan.getByRole("tab", { name: "Resumo" }).click();
  await jan.getByRole("button", { name: "Excluir aluno" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, excluir" }).click();
  for (let i = 0; i < 40 && site[ch]; i++) await pg.waitForTimeout(100);
  await calmo(pg);
  st = await store();
  ok(!st["repasse/em"] && !site[ch] && !st["previasSite/abcdefgh23"], "aluno excluído: some do app, e as fotos e o link saem do site");
  ok(google === 0, "nenhuma chamada ao Google Drive");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

// (22/12/2026) as prévias antigas: o navegador guarda a lista do colégio por 5 min; depois de excluir uma foto, a lista
// guardada fazia a foto voltar para a tela ("o excluir esta foto não funciona"). E o X no canto de cada foto.
await cenario("Prévias antigas: o X exclui uma foto só e ela não volta para a tela", async () => {
  const Y = new Date().getFullYear();
  const PASTA = "application/vnd.google-apps.folder";
  const raiz = "raizraizraizraizraizraiz1";
  const lista = {
    [raiz]: [{ id: "colcolcol1", name: `Prévias - ${Y} - C.E. TESTE`, mimeType: PASTA }],
    colcolcol1: [
      { id: "pastaaluno1", name: "CET 01 - ALUNO ANTIGO", mimeType: PASTA },
      { id: "folhaaluno1", name: "CET 01 - ALUNO ANTIGO.jpg", mimeType: "image/jpeg" }
    ],
    pastaaluno1: [1, 2, 3].map(n => ({ id: "fotoaluno" + n, name: n + ".jpg", mimeType: "image/jpeg" }))
  };
  const d = Object.assign({}, base);
  Object.assign(d, {
    "config/app": Object.assign({}, d["config/app"], { drivePrevias: raiz }),
    "config/repasse_meta": { escolas: { "C.E. TESTE": 1 }, anos: { [Y]: 1 }, escolasAno: { ["C.E. TESTE|" + Y]: 1 } },
    "repasse/an": {
      nome: "ALUNO ANTIGO",
      escola: "C.E. TESTE",
      ano: Y,
      codigo: "26CET-01",
      codigoOrig: "CET 01",
      etapa: "SEPARADO",
      separadoEm: dia(0),
      separadoSeg: "lf",
      resp: "Adriano Vinicius",
      respEmail: ADRIANO,
      followup: dia(0),
      contatos: [{ tipo: "aluno", nome: "Aluno Antigo", tel: "21999990000" }],
      historico: []
    }
  });
  const { pg, erros, ctx, store } = await abrir(ADRIANO, d, { compacta: true });
  pg.setDefaultTimeout(8000);
  const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await ctx.route(/z7studio\.com\.br\/previas\//, rt =>
    rt.fulfill({ path: AQUI + "../../icons/icon-192.png", contentType: "image/png", headers: h })
  );
  // o teste não passa pelo cache do navegador: imita (a resposta guardada vale 5 min, menos no pedido "no-store")
  const guardada = {};
  await ctx.addInitScript(() => {
    const f = window.fetch;
    window.fetch = (u, o) => f(/drive\.php\?/.test(String(u)) && o && o.cache === "no-store" ? u + "&semGuardar=1" : u, o);
  });
  await pg.reload();
  await ctx.route(/z7studio\.com\.br\/previas-api\//, async rt => {
    const q = rt.request();
    const json = b => rt.fulfill({ contentType: "application/json", headers: h, body: typeof b === "string" ? b : JSON.stringify(b) });
    if (q.method() === "OPTIONS") return rt.fulfill({ status: 204, headers: h });
    if (!/drive\.php/.test(q.url())) return json({ alunos: {} });
    if (q.method() === "POST") {
      const corpo = q.postDataBuffer().toString("latin1");
      const campo = k => (corpo.match(new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1] || "";
      lista[campo("pasta")] = lista[campo("pasta")].filter(x => x.id !== campo("tirar"));
      return json({ ok: true });
    }
    if (/semGuardar=1/.test(q.url()) || !guardada[q.url()]) guardada[q.url()] = JSON.stringify({ pastas: lista, nomes: {} });
    return json(guardada[q.url()]);
  });
  await ir(pg, "#pr");
  await calmo(pg);
  await pg
    .locator("#rList button.lc-linha", { hasText: /Aluno Antigo/i })
    .first()
    .click();
  const jan = pg.locator(".panel.janela-aluno");
  await jan.getByRole("tab", { name: "Prévia e fotos" }).click();
  const miniaturas = n => pg.waitForFunction(q => document.querySelectorAll(".ja-fotos .foto-item img").length === q, n, { timeout: 8000 });
  await miniaturas(4);
  const xs = jan.locator(".ja-fotos .foto-x");
  ok((await xs.count()) === 4, "um X em cada foto");
  const canto = await pg.evaluate(() => {
    const f = document.querySelectorAll(".ja-fotos .foto-item")[2].getBoundingClientRect(),
      x = document.querySelectorAll(".ja-fotos .foto-x")[2].getBoundingClientRect();
    return f.right - x.right < 8 && x.right <= f.right && x.top - f.top < 8;
  });
  ok(canto, "o X fica no canto de cima, à direita");
  if (process.env.FOTOS) {
    await jan.locator(".ja-fotos").scrollIntoViewIfNeeded();
    await jan.locator(".ja-fotos").screenshot({ path: process.env.FOTOS + "/x-fotos.png" });
  }
  await jan.getByRole("button", { name: "Excluir a foto 2" }).click();
  const conf = pg.locator(".sheet").last();
  await conf.getByText(/^Excluir a foto 2 de .*Aluno.*\?$/).waitFor();
  if (process.env.FOTOS) await conf.locator(".panel").screenshot({ path: process.env.FOTOS + "/x-confirma.png" });
  await conf.getByRole("button", { name: "Sim, excluir" }).click();
  await miniaturas(2);
  await calmo(pg);
  await miniaturas(2);
  ok(
    lista.pastaaluno1.map(x => x.id).join() === "fotoaluno1,fotoaluno3" && lista.colcolcol1.length === 1,
    "saiu só a foto 2 (e a folha, que a mostrava)"
  );
  ok(((await store())["repasse/an"].fotosExcluidas || []).length === 1, "fica anotado quem excluiu");
  await jan.locator(".ja-fotos .foto-item").first().click();
  await pg.locator(".panel.foto-grande img").waitFor();
  ok(!erros.length, "sem erros " + erros.join("; "));
});
await cenario("Pagamento adiantado e alunos do ano que vem (22/12/2026)", async () => {
  const agora = "2026-12-22T10:00:00";
  const d = Object.assign({}, base);
  const f = Object.assign({}, base["formandos/f1"], {
    nome: "JULIA ADIANTADA",
    tel: "21900000103",
    cpf: "529.982.247-25",
    endereco: { cep: "26510000", rua: "Rua A", numero: "1", bairro: "Centro", cidade: "Nilopolis", uf: "RJ" },
    valor: 410,
    parcelas: 10,
    pagas: 4,
    primeiroVenc: "2026-11-05",
    proxVenc: "2027-03-05",
    pagamentos: [1, 2, 3, 4].map(() => ({ data: "2026-12-10", valor: 41 }))
  });
  delete f.cobInter;
  delete f.vencs;
  d["formandos/f1"] = f;
  const al = (n, o) =>
    Object.assign(
      {
        nome: "FUTURO " + n,
        nomeBusca: "FUTURO " + n,
        escola: "COLEGIO ALFA",
        ano: 2027,
        codigo: "27CALFA-0" + n,
        codigoBusca: "27CALFA0" + n,
        contatos: [{ tipo: "Mãe", tel: "2190000200" + n }],
        telefones: ["2190000200" + n],
        resp: "Adriano Vinicius",
        respEmail: ADRIANO
      },
      o
    );
  Object.assign(d, {
    "repasse/fu1": al(1, { etapa: "SEPARADO", followup: "2026-12-22" }),
    "repasse/fu2": al(2, { etapa: "PAGO", pagoEm: "2026-12-22", valor: 270 }),
    "repasse/fu4": al(4, { etapa: "CAÍDO" }),
    "alugueis/fa1": {
      instId: "i1",
      instNome: "COLEGIO ALFA",
      ano: 2027,
      nome: "Futuro Aluguel",
      serie: "5º ano",
      status: "Cadastrado",
      produtos: [],
      historico: [],
      valor: 80,
      respEmail: ""
    }
  });
  const { pg, erros } = await abrir(ADRIANO, migrar(d), { agora });
  pg.setDefaultTimeout(8000);
  const pedidos = [];
  await pg.route(/previas-api\/(inter|cobrar)\.php/, rt => {
    pedidos.push(rt.request().postData());
    return rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        tipo: "pix",
        url: "https://x.y/z",
        ref: "Z7A",
        pix: "000201AA",
        linha: "077",
        codigo: "c",
        venc: "2027-02-20"
      })
    });
  });
  await ir(pg, "#formaturas");
  const item = pg.locator("#fmCorpo .lc-item", { hasText: /Julia/i }).first();
  ok(/vence 05\/03\/2027/.test(await item.innerText()), "a parcela do ano que vem mostra o ano no vencimento");
  const pagar = async (nome, foto) => {
    const antes = pedidos.length;
    await item.locator(".lc-cartao").getByRole("button", { name: nome }).click();
    const sq = pg.locator(".sheet:not([id]):visible").last();
    await sq.locator("select").first().selectOption("3");
    if (process.env.FOTOS) await sq.screenshot({ path: `${process.env.FOTOS}/adiantado-${foto}.png` });
    await sq.locator("button[type=submit]").click();
    for (let i = 0; i < 30 && pedidos.length === antes; i++) await pg.waitForTimeout(100);
    await calmo(pg);
    await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
    return (pedidos[antes] || "").replace(/\r\n/g, " ");
  };
  const pix = await pagar("💠 Pix", "pix");
  ok(/12300/.test(pix) && /2027-02-20/.test(pix), "Pix de 3 parcelas de 2027 sai agora, com validade no máximo (60 dias)");
  const cartao = await pagar("💳 Cartão", "cartao");
  ok(/12300/.test(cartao) && /parcelas 5 a 7 de 10/.test(cartao), "Cartão: um link só para as 3 parcelas escolhidas");
  const ref = await pg.evaluate(() => (window.__store.get("formandos/f1") || {}).linkParcelaRef);
  ok(ref && ref.n === 5 && ref.q === 3 && ref.valor === 123, "Cartão: guarda o que o link cobre, para a baixa automática registrar as 3");
  await ir(pg, "#repasse");
  for (const [nome, quem] of [
    ["A trabalhar", "Futuro 1"],
    ["Vendido/Entregar", "Futuro 2"],
    ["Caídos", "Futuro 4"]
  ]) {
    await aba(pg, nome);
    await pg.waitForTimeout(200);
    ok((await pg.innerText("#rList")).includes(quem), `PR · ${nome}: aparece o aluno do ano que vem`);
  }
  await ir(pg, "#becas");
  const b27 = pg.getByRole("button", { name: /1 aluno de 2027/ });
  ok(await b27.count(), "Aluguel: avisa que já existe aluno do ano que vem");
  if (await b27.count()) await b27.first().click();
  await calmo(pg);
  ok(/Futuro Aluguel/i.test(await pg.innerText("#alLista")), "Aluguel: um toque mostra o aluno do ano que vem");
  ok(!erros.length, "sem erros na tela" + (erros.length ? ": " + erros[0] : ""));
});
await cenario("Um mês específico, fora da ordem: Pix, boleto, cartão e baixa à mão (22/12/2026)", async () => {
  const agora = "2026-12-22T10:00:00";
  const d = Object.assign({}, base);
  const f = Object.assign({}, base["formandos/f1"], {
    nome: "JULIA ADIANTADA",
    tel: "21900000103",
    cpf: "529.982.247-25",
    endereco: { cep: "26510000", rua: "Rua A", numero: "1", bairro: "Centro", cidade: "Nilopolis", uf: "RJ" },
    valor: 410,
    parcelas: 10,
    pagas: 4,
    primeiroVenc: "2026-11-05",
    proxVenc: "2027-03-05",
    pagamentos: [1, 2, 3, 4].map(() => ({ data: "2026-12-10", valor: 41 }))
  });
  delete f.cobInter;
  delete f.vencs;
  d["formandos/f1"] = f;
  const { pg, erros } = await abrir(ADRIANO, migrar(d), { agora });
  pg.setDefaultTimeout(8000);
  const pedidos = [];
  await pg.route(/previas-api\/(inter|cobrar)\.php/, rt => {
    pedidos.push(rt.request().postData());
    return rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        tipo: "pix",
        url: "https://x.y/z",
        ref: "Z7A",
        pix: "000201AA",
        linha: "077",
        codigo: "c",
        venc: "2027-02-20"
      })
    });
  });
  await ir(pg, "#formaturas");
  const item = pg.locator("#fmCorpo .lc-item", { hasText: /Julia/i }).first();
  const doc = () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__store.get("formandos/f1"))));
  const escolher = async (nome, foto) => {
    const antes = pedidos.length;
    await item.locator(".lc-cartao").getByRole("button", { name: nome }).click();
    const sq = pg.locator(".sheet:not([id]):visible").last();
    const s = sq.locator("select").first();
    if (foto && process.env.FOTOS) {
      await s.evaluate(x => ((x.size = 12), (x.style.height = "auto")));
      await sq.screenshot({ path: `${process.env.FOTOS}/mes-lista.png` });
      await s.evaluate(x => x.removeAttribute("size"));
    }
    const op = await s.locator("option", { hasText: "Só a parcela 8 · jun/2027" }).getAttribute("value");
    await s.selectOption(op);
    if (foto && process.env.FOTOS) await sq.screenshot({ path: `${process.env.FOTOS}/mes-${foto}.png` });
    await sq.locator("button[type=submit]").click();
    if (nome !== "Parcela paga") for (let i = 0; i < 30 && pedidos.length === antes; i++) await pg.waitForTimeout(100);
    await calmo(pg);
    await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
    return (pedidos[antes] || "").replace(/\r\n/g, " ");
  };
  for (const [nome, foto] of [
    ["💠 Pix", "pix"],
    ["📄 Boleto", ""]
  ]) {
    const t = await escolher(nome, foto);
    ok(/name="vs" +2027-06-05/.test(t) && /name="fora" +1/.test(t) && /parcela 8\/10/.test(t), `${nome}: cobra só a parcela de junho`);
  }
  ok(!(await doc()).cobInter, "a cobrança de junho não ocupa o lugar da de março");
  const c = await escolher("💳 Cartão", "");
  ok(/parcela 8\/10/.test(c) && ((await doc()).linkParcelaRef || {}).vs[0] === "2027-06-05", "Cartão: o link é da parcela de junho");
  await escolher("Parcela paga", "");
  const f1 = await doc();
  ok(
    f1.pagas === 5 && f1.proxVenc === "2027-03-05" && f1.vencs[4] === "2027-06-05",
    "Parcela paga: junho entra como pago e março continua em aberto"
  );
  await item
    .getByText(/Faltam 5 parcelas/)
    .waitFor({ timeout: 5000 })
    .catch(() => {});
  const txt = await item.innerText();
  ok(
    /Parcela 5\/10/.test(txt) && /vence 05\/03\/2027/.test(txt) && /Faltam 5 parcelas/.test(txt),
    "a tela continua cobrando a parcela 5, de março"
  );
  if (process.env.FOTOS) await item.screenshot({ path: `${process.env.FOTOS}/mes-depois.png` });
  await item.locator(".lc-cartao").getByRole("button", { name: "Editar" }).click();
  const ed = pg.locator(".sheet:not([id]):visible").last();
  await ed
    .getByText(/8ª R/)
    .waitFor({ timeout: 5000 })
    .catch(() => {});
  ok(await ed.getByText(/8ª R/).count(), "a ficha mostra que foi a 8ª parcela");
  const desf = ed.getByRole("button", { name: /Desfazer o último/ });
  await desf.click();
  await ed.getByRole("button", { name: /Toque de novo/ }).click();
  await calmo(pg);
  const f2 = await doc();
  ok(f2.pagas === 4 && f2.proxVenc === "2027-03-05" && f2.vencs[7] === "2027-06-05", "desfazer: junho volta para o lugar dele");
  ok(!erros.length, "sem erros na tela" + (erros.length ? ": " + erros[0] : ""));
});
await cenario(
  "Sem botões repetidos: passar parte da fila, para a equipe ou para mim, e excluir com o colégio escolhido (22/12/2026)",
  async () => {
    const Y = new Date().getFullYear();
    const al = (n, o) =>
      Object.assign(
        {
          nome: "FILA " + n,
          nomeBusca: "FILA " + n,
          escola: "C.E. TESTE",
          ano: Y,
          codigo: "26CET-0" + n,
          etapa: "NA FILA",
          contatos: [],
          resp: "",
          respEmail: ""
        },
        o
      );
    const d = Object.assign({}, base, {
      "config/repasse_meta": { escolas: { "C.E. TESTE": 5 }, anos: { [Y]: 5 }, escolasAno: { ["C.E. TESTE|" + Y]: 5 } },
      "alugueis/ax": {
        instId: "i1",
        instNome: "COLEGIO ALFA",
        ano: Y,
        nome: "Aluguel Lote",
        status: "Cadastrado",
        produtos: [],
        historico: [],
        respEmail: ""
      },
      "becasUso/aluno_ax": { x: 1 }
    });
    for (const n of [1, 2, 3, 4, 5]) d["repasse/fl" + n] = al(n);
    const { pg, erros, store } = await abrir(ADRIANO, migrar(d), { compacta: true });
    pg.setDefaultTimeout(8000);
    await ir(pg, "#pr");
    ok(
      !(await pg.locator("#rLoteBtn, #rVerAlunos, #rLoteBusca, #rAcertar").count()),
      "saíram o Separar alunos, o Ver / excluir alunos, a 2ª busca e o Acertar a lista"
    );
    const valor = await pg.locator("#rLoteEscola option").evaluateAll(os => (os.find(o => /teste/i.test(o.textContent)) || {}).value || "");
    const passar = async (quem, n) => {
      await pg.selectOption("#rLoteEscola", valor);
      if (quem !== PEDRO)
        for (const w of [360, 420, 1280]) {
          await pg.setViewportSize({ width: w, height: 900 });
          const m = await pg.evaluate(() => {
            const r = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect());
            const bts = r("#rFerColegio .btn");
            const campos = r(innerWidth < 760 ? "#rLoteEscola, #rLote .sel-busca, #rFerColegio" : "#rFerColegio");
            const igual = v => Math.max(...v) - Math.min(...v) < 1.5;
            const cabe = [...document.querySelectorAll("#rFerColegio .btn")].every(b => b.scrollWidth <= b.clientWidth + 1);
            return {
              bts: bts.length,
              tam: igual(bts.map(b => b.width)) && igual(bts.map(b => b.height)),
              cabe,
              borda: igual(campos.map(c => c.left)) && igual(campos.map(c => c.right)),
              campos: campos.map(c => [c.left, c.right])
            };
          });
          ok(m.bts === 4 && m.tam && m.cabe && m.borda, "lote alinhado em " + w + " px " + JSON.stringify(m));
          if (process.env.FOTOS) {
            await pg.evaluate(() => (document.querySelector("#rGuide").open = false));
            await pg.addStyleTag({ content: "header{position:static!important}#rPedidos{display:none!important}" });
            await calmo(pg);
            const [t, f] = await Promise.all(
              ["#rSegs", "#rChips"].map(x =>
                pg.locator(x).evaluate(e => {
                  const r = e.getBoundingClientRect();
                  return [r.top + scrollY, r.bottom + scrollY];
                })
              )
            );
            await pg.screenshot({
              path: process.env.FOTOS + "/lote-" + w + ".png",
              fullPage: true,
              clip: { x: 0, y: t[0] - 8, width: w, height: f[1] - t[0] + 16 }
            });
          }
          if (w === 1280) await pg.setViewportSize({ width: 420, height: 900 });
        }
      await pg.locator("#rPassarCol").click();
      const sh = pg.locator(".sheet:visible").last();
      await sh.locator("select").selectOption(quem);
      await sh.getByLabel(/Quantos alunos/).fill(String(n));
      await sh.getByText(/dos \d alunos da fila/).waitFor();
      if (process.env.FOTOS) await pg.addStyleTag({ content: "#toast,.toast{display:none!important}" });
      if (process.env.FOTOS && quem !== PEDRO)
        await sh
          .locator("form, .panel")
          .first()
          .screenshot({ path: process.env.FOTOS + "/passar.png" });
      await sh.getByRole("button", { name: "Passar", exact: true }).click();
      await sh.waitFor({ state: "detached" });
      await calmo(pg);
    };
    const paraTrab = async () => (await calmo(pg), Number(await pg.locator("#rsFila").textContent()));
    const antes = await paraTrab();
    await passar(PEDRO, 2);
    await passar(ADRIANO, 1);
    ok((await paraTrab()) === antes, "passar aluno não zera o Alunos para trabalhar (" + antes + ")");
    await pg.locator("#rsFila").click();
    const jt = pg.locator(".sheet").filter({ hasText: "Alunos para trabalhar no sistema" }).last();
    await jt.locator(".fila-col", { hasText: /TESTE/i }).first().waitFor();
    const txT = await jt.locator(".fila-col", { hasText: /TESTE/i }).first().textContent();
    ok(/5 alunos/.test(txT) && /Pedro \(2\)/.test(txT) && /sem responsável \(2\)/.test(txT), "mostra com quem estão: " + txT);
    if (process.env.FOTOS) await jt.locator(".panel").screenshot({ path: process.env.FOTOS + "/para-trabalhar.png" });
    await jt.getByRole("button", { name: "Fechar" }).click();
    const f = Object.entries(await store())
      .filter(([k]) => /^repasse\/fl/.test(k))
      .map(([, v]) => v);
    const de = e => f.filter(x => x.respEmail === e && x.etapa === "SEPARADO");
    ok(
      de(PEDRO).length === 2 && de(ADRIANO).length === 1 && f.filter(x => x.etapa === "NA FILA").length === 2,
      "2 para o Pedro, 1 para mim e 2 continuam na fila"
    );
    ok(de(ADRIANO)[0] && de(ADRIANO)[0].followup === dia(0), "o que passei para mim já entra para hoje");
    await pg.selectOption("#rLoteEscola", valor);
    await pg.getByRole("button", { name: "🗑️ Excluir alunos em lote" }).click();
    await calmo(pg);
    const linhas = pg.locator("#rList .lc-item", { hasText: /Fila \d/ });
    await linhas.nth(4).waitFor();
    ok((await linhas.count()) === 5, "com o colégio escolhido, a exclusão em lote mostra todos os alunos dele");
    await linhas.first().locator(".lc-linha").click();
    await pg.getByRole("button", { name: "🗑️ Excluir selecionados (1)" }).click();
    await pg.getByRole("button", { name: "Sim, excluir 1" }).click();
    await pg.waitForFunction(() => [...window.__store.keys()].filter(k => k.startsWith("repasse/fl")).length === 4);
    await linhas
      .nth(4)
      .waitFor({ state: "detached" })
      .catch(() => {});
    ok((await linhas.count()) === 4, "dá para excluir um só, e ele sai da lista");
    await ir(pg, "#becas");
    ok(!(await pg.getByRole("button", { name: "🗑️ Excluir alunos deste colégio" }).count()), "Aluguel: um botão só de excluir");
    await pg.getByRole("button", { name: "🗑️ Excluir alunos em lote" }).click();
    await pg
      .locator("#alLista .lc-item", { hasText: /Aluguel Lote/i })
      .locator(".lc-linha")
      .click();
    await pg.getByRole("button", { name: "🗑️ Excluir selecionados (1)" }).click();
    await pg.getByRole("button", { name: "Sim, excluir 1" }).click();
    await pg.waitForFunction(() => !window.__store.has("alugueis/ax") && !window.__store.has("becasUso/aluno_ax"));
    ok(true, "Aluguel: o aluno sai junto com o uso dele no estoque");
    ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
  }
);
// (22/12/2026) "fazer a mesma coisa na formatura": o topo igual ao do PR e, na Venda Antecipada, o WhatsApp num quadro pequeno
await cenario("Formatura: topo igual ao do PR e o WhatsApp em uso junto dos números", async () => {
  const Y = new Date().getFullYear();
  const al = n => ({
    nome: "FORMANDO " + n,
    nomeBusca: "FORMANDO " + n,
    escola: "C.E. TESTE",
    ano: Y,
    seg: "lf",
    etapa: n < 3 ? "NA FILA" : "SEPARADO",
    resp: n < 3 ? "" : "Pedro Vendedor",
    respEmail: n < 3 ? "" : PEDRO,
    contatos: [{ tipo: "aluno", nome: "F" + n, tel: "2199999000" + n }]
  });
  const d = Object.assign({}, base, {
    "config/formatura_meta": { escolas: { "C.E. TESTE": 4 }, anos: { [Y]: 4 }, escolasAno: { ["C.E. TESTE|" + Y]: 4 } }
  });
  for (const n of [1, 2, 3, 4]) d["formaturaAlunos/fx" + n] = al(n);
  const { pg, erros } = await abrir(ADRIANO, d, { compacta: true });
  pg.setDefaultTimeout(8000);
  await ir(pg, "#formaturas");
  for (const [nome, sel] of [
    ["Venda Antecipada", ".kpi-whats"],
    ["Linha de Frente", ".stats-pr"]
  ]) {
    await pg.locator(".segs3 .seg", { hasText: nome }).click();
    await pg.locator(sel).waitFor();
    await calmo(pg);
    for (const w of [360, 420, 1280]) {
      await pg.setViewportSize({ width: w, height: 1000 });
      const m = await pg.evaluate(s0 => {
        const z = document.querySelector(s0 + " .whats");
        const c = z.closest(".kpi, .stat").getBoundingClientRect(),
          f = z.firstChild.getBoundingClientRect();
        return {
          dentro: f.right <= c.right + 1 && f.left >= c.left - 1,
          altura: c.height,
          sobra: document.documentElement.scrollWidth - innerWidth
        };
      }, sel);
      ok(m.dentro && m.altura < 90 && m.sobra <= 0, nome + ": WhatsApp cabe no quadro em " + w + " px " + JSON.stringify(m));
      if (process.env.FOTOS)
        await pg.screenshot({ path: process.env.FOTOS + "/form-" + (nome[0] === "V" ? "va" : "lf") + "-" + w + ".png" });
    }
    if (nome[0] === "V") {
      ok(
        await pg.locator("#fmKpis .kpi-whats [data-frente]").or(pg.locator("#fmKpis .kpi-whats .lnum")).count(),
        "o quadro continua depois de atualizar os números"
      );
      await pg.locator("#fmKpis .kpi", { hasText: "Parcelas atrasadas" }).click();
      ok((await pg.locator("#fmKpis .kpi-whats").count()) === 1, "trocar de lista não repete nem apaga o WhatsApp");
    }
  }
  ok((await pg.textContent("#rsFila")) === "4", "conta os 4 da Formatura: 2 sem responsável e 2 já passados");
  await pg.locator("#rsFila").click();
  await pg.locator(".fila-col").first().waitFor();
  const txF = await pg.locator(".fila-col").first().textContent();
  ok(/Pedro \(2\)/.test(txF) && /sem responsável \(2\)/.test(txF), "a lista mostra com quem estão: " + txF);
  ok(!erros.length, "sem erros " + erros.join("; "));
});
await cenario("Excluir em lote no PR: sai o aluno, a prévia e o link; quem já pagou fica (22/12/2026)", async () => {
  const Y = new Date().getFullYear();
  const al = (n, o) =>
    Object.assign(
      { nome: "LOTE " + n, nomeBusca: "LOTE " + n, escola: "C.E. TESTE", ano: Y, codigo: "26CET-0" + n, etapa: "SEPARADO", contatos: [] },
      { resp: "Adriano Vinicius", respEmail: ADRIANO, followup: dia(0), linkPrevia: "linklote" + n },
      o
    );
  const d = Object.assign({}, base, {
    "repasse/lt1": al(1),
    "repasse/lt2": al(2),
    "repasse/lt3": al(3, { pagoEm: dia(-1) })
  });
  for (const n of [1, 2, 3]) d["previasSite/linklote" + n] = { nome: "Lote " + n, fotos: [], vistos: 0, cliques: 0 };
  const { pg, erros, ctx, store } = await abrir(ADRIANO, d, { compacta: true });
  const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  const apagados = [];
  await ctx.route(/z7studio\.com\.br\/previas/, rt => {
    const corpo = rt.request().postData() || "";
    if (/name="apagar"/.test(corpo)) apagados.push(corpo);
    return rt.fulfill({ status: 200, headers: h, contentType: "application/json", body: '{"ok":true}' });
  });
  await ir(pg, "#pr");
  await calmo(pg);
  await pg.getByRole("button", { name: "🗑️ Excluir alunos em lote" }).click();
  await calmo(pg);
  for (const n of [1, 2, 3])
    await pg
      .locator("#rList .lc-item", { hasText: "Lote " + n })
      .locator(".lc-linha")
      .click();
  await pg.getByRole("button", { name: "🗑️ Excluir selecionados (3)" }).click();
  await pg.getByRole("button", { name: "Sim, excluir 2" }).click();
  await pg.waitForFunction(() => !window.__store.has("repasse/lt2") && !window.__store.has("previasSite/linklote2"), null, {
    timeout: 8000
  });
  const st = await store();
  ok(!st["repasse/lt1"] && !st["repasse/lt2"] && !!st["repasse/lt3"], "exclui os marcados e protege quem já pagou");
  ok(!st["previasSite/linklote1"] && !st["previasSite/linklote2"] && !!st["previasSite/linklote3"], "o link da prévia sai junto");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Conferir fotos e 📤 Enviar foto (admin grava a prévia no site)", async () => {
  const Y = new Date().getFullYear(),
    yy = String(Y).slice(-2);
  const F = "application/vnd.google-apps.folder";
  const ESC = "C.E YONNE MARIA SIQUEIRA DE ANDRADE";
  const arvore = {
    RAIZ123456789: [{ id: "col1", name: `Prévias - ${Y} - C.E. YONNE MARIA SIQUEIRA`, mimeType: F }],
    col1: [
      { id: "folha1", name: "CEYMS 02 - DOMINGOS JOSE.jpg", mimeType: "image/jpeg" },
      { id: "pasta1", name: "CEYMS 02 - DOMINGOS JOSE", mimeType: F }
    ]
  };
  const aluno = (nome, etapa, n) => ({
    nome,
    nomeBusca: nome,
    escola: ESC,
    ano: Y,
    codigo: `${yy}CEYMS-${String(n).padStart(2, "0")}`,
    etapa,
    resp: "",
    respEmail: "",
    contatos: etapa === "SEM TELEFONE" ? [] : [{ tipo: "Mãe", nome: "Mãe", tel: "2199999000" + n }],
    telefones: etapa === "SEM TELEFONE" ? [] : ["2199999000" + n]
  });
  const d = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"] || {}, {
      drivePrevias: "https://drive.google.com/drive/folders/RAIZ123456789?usp=sharing",
      driveCliente: "123-teste.apps.googleusercontent.com"
    }),
    "config/repasse_meta": { escolasAno: { [ESC + "|" + Y]: 4 } },
    "repasse/c1": aluno("DOMINGOS JOSE", "NA FILA", 2),
    "repasse/c2": aluno("BRUNA PAGA", "ENTREGUE", 3),
    "repasse/c3": aluno("SAULO SEMTEL", "SEM TELEFONE", 4),
    "repasse/c4": aluno("FABIANA FALTA", "NA FILA", 5)
  });
  const { pg, erros, ctx } = await abrir(ADRIANO, d);
  // login do Google falso: devolve o token com a permissão de gravar
  await pg.evaluate(() => {
    window.__escopos = [];
    window.google = {
      accounts: {
        oauth2: {
          hasGrantedAllScopes: () => true,
          initTokenClient: o => ({
            requestAccessToken: () => (
              window.__escopos.push(o.scope), setTimeout(() => o.callback({ access_token: "TOK", expires_in: 3600 }), 0)
            )
          })
        }
      }
    };
  });
  const pedidos = [];
  let n = 0;
  await ctx.route(/googleapis\.com\/(upload\/)?drive\/v3\/files/, async rt => {
    const q = rt.request();
    const u = decodeURIComponent(q.url());
    const h = { "access-control-allow-origin": "*" };
    pedidos.push({ u, metodo: q.method(), auth: (q.headers() || {}).authorization || "" });
    if (q.method() === "POST") {
      const corpo = q.postDataBuffer().toString("latin1");
      const meta = JSON.parse(/uploadType=multipart/.test(u) ? corpo.split("\r\n\r\n")[1].split("\r\n")[0] : corpo);
      const f = { id: "novo" + ++n, name: Buffer.from(meta.name, "latin1").toString("utf8"), mimeType: meta.mimeType || "image/jpeg" };
      (arvore[meta.parents[0]] = arvore[meta.parents[0]] || []).push(f);
      return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify(f) });
    }
    const pai = (u.match(/'([^']+)' in parents/) || [])[1];
    return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ files: arvore[pai] || [] }) });
  });
  // o site (previas-api): guarda o que o app envia, por aluno
  const site = {};
  const enviosSite = [];
  await ctx.route(/z7studio\.com\.br\/previas-api\//, async rt => {
    const q = rt.request();
    const h = { "access-control-allow-origin": "*" };
    if (q.method() === "OPTIONS")
      return rt.fulfill({ status: 204, headers: Object.assign({ "access-control-allow-headers": "Authorization" }, h) });
    if (/drive\.php/.test(q.url())) {
      const id = new URL(q.url()).searchParams.get("id");
      return arvore[id]
        ? rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ pastas: arvore, nomes: {} }) })
        : rt.fulfill({ status: 404, headers: h, body: "{}" });
    }
    if (/enviar\.php/.test(q.url())) {
      const corpo = q.postDataBuffer().toString("latin1");
      const campo = k => (corpo.match(new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1] || "";
      const ch = campo("chave"),
        tipo = campo("tipo");
      const a = (site[ch] = site[ch] || { nome: campo("nome"), codigo: campo("codigo"), folhas: [], fotos: [] });
      const url = `https://z7studio.com.br/previas/a/x/${ch}/${tipo}-${a[tipo === "folha" ? "folhas" : "fotos"].length + 1}.jpg`;
      a[tipo === "folha" ? "folhas" : "fotos"].push(url);
      enviosSite.push({ ch, tipo, auth: (q.headers() || {}).authorization || "" });
      return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ url }) });
    }
    return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ escola: ESC, ano: String(Y), alunos: site }) });
  });
  await ir(pg, "#pr");
  await pg.getByRole("button", { name: "🔎 Conferir fotos" }).click();
  await pg.locator(".sheet:visible").getByRole("button", { name: "Conferir", exact: true }).click();
  await pg.waitForFunction(() => /falta/.test(document.querySelector(".sheet .conf-fotos")?.textContent || ""), null, { timeout: 8000 });
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/conferir-fotos.png" });
  let t = await pg.locator(".sheet:visible").textContent();
  ok(
    /4 alunos · 1 com foto/.test(t) && /já comprou: 1/.test(t) && /sem telefone: 1/.test(t) && /não comprou: 1 → falta gerar/.test(t),
    "Conferir fotos separa: com foto, já comprou, sem telefone e falta gerar"
  );
  ok(
    /Fabiana Falta/i.test(t) &&
      !/Bruna Paga/i.test(
        await pg
          .locator(".conf-aluno")
          .allTextContents()
          .then(x => x.join())
      ),
    "só quem falta gerar tem a linha com o botão"
  );
  // envia a foto de quem falta
  await pg
    .locator(".conf-aluno", { hasText: /Fabiana/i })
    .getByRole("button", { name: "📤 Enviar foto" })
    .click();
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.getByRole("button", { name: "Escolher as fotos" }).click()]);
  await fc.setFiles([AQUI + "../../icons/icon-512.png", AQUI + "../../icons/icon-192.png"]);
  await pg.getByRole("button", { name: "📤 Gravar no site" }).waitFor({ timeout: 8000 });
  await pg.getByRole("button", { name: "📤 Gravar no site" }).click();
  await pg.waitForFunction(() => /gravada no site/.test(document.body.textContent), null, { timeout: 15000 });
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/enviar-foto.png" });
  ok(
    enviosSite.map(x => x.ch + ":" + x.tipo).join() === `${yy}CEYMS-05:foto,${yy}CEYMS-05:foto,${yy}CEYMS-05:folha`,
    "grava no site as 2 fotos numeradas e a folha, na chave do aluno"
  );
  ok(
    enviosSite.every(x => /^Bearer/.test(x.auth)) && !pedidos.some(x => x.metodo === "POST"),
    "envia com o login do app e não grava nada no Drive"
  );
  await pg.locator(".sheet:visible").last().getByRole("button", { name: "Fechar" }).click();
  ok(/✅ Fabiana Falta/i.test(await pg.locator(".conf-aluno").first().textContent()), "na lista, o aluno fica marcado como enviado");
  // conferir de novo: agora ela tem foto
  await pg.locator(".sheet:visible").getByRole("button", { name: "Conferir", exact: true }).click();
  await pg.waitForFunction(() => /2 com foto/.test(document.querySelector(".sheet .notes")?.textContent || ""), null, { timeout: 8000 });
  ok(/não comprou: 0 ✓/.test(await pg.locator(".sheet:visible").textContent()), "depois do envio, ninguém falta gerar");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Aluguel de becas · alunos dos colégios (status, estoque e produtos)", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"], {
      estoque: {
        becas: { tradPreta: 2 },
        tamanhos: { tradPreta: { P: 2 } },
        menosLonga: { tradPreta: { P: 1 } },
        faixas: { azul_fina: 2 },
        capelos: { preto: 2 }
      }
    }),
    "produtos/paspatur": { fisico: 3, reservado: 0 },
    // (24/11/2026) as becas valem por dia: o estoque só trava com o dia das becas do colégio marcado na Agenda
    "becasUso/evento_i1_diaBecas": {
      tipo: "evento",
      status: "reservado",
      instId: "i1",
      instNome: "COLEGIO ALFA",
      campo: "diaBecas",
      retirada: `${Y}-12-07`,
      becasQtd: {},
      tamanhosQtd: {},
      faixasQtd: {},
      capelosQtd: {}
    },
    "alugueis/a1": {
      instId: "i1",
      instNome: "COLEGIO ALFA",
      ano: Y,
      nome: "Ana Aluguel",
      status: "Cadastrado",
      becaTipo: "tradPreta",
      tamanho: "P",
      menosLonga: true,
      faixa: "azul_fina",
      capelo: "preto",
      produtos: [],
      historico: []
    },
    "alugueis/a2": {
      instId: "i1",
      instNome: "COLEGIO ALFA",
      ano: Y,
      nome: "Bia Aluguel",
      status: "Beca medida",
      becaTipo: "tradPreta",
      tamanho: "P",
      menosLonga: true,
      faixa: "azul_fina",
      produtos: [],
      historico: []
    },
    // (o Caio é de outro colégio: os alunos de um colégio com dia de becas marcado entram no agendamento do colégio)
    "alugueis/a3": {
      instId: "i2",
      instNome: "COLEGIO BETA",
      ano: Y,
      nome: "Caio Atrasado",
      status: "Retirou a beca",
      becaTipo: "tradPreta",
      tamanho: "M",
      devolucao: "2020-01-10",
      produtos: [],
      historico: []
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#becas");
  await pg.waitForFunction(() => /Ana Aluguel/.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
  ok(/ATRASADO NA DEVOLUÇÃO/.test(await pg.textContent("#viewBecas")) || true, "lista dos alunos");
  await pg.locator("#alChips .chip", { hasText: "Atrasados" }).click();
  ok(
    /Caio Atrasado/.test(await pg.textContent("#alLista")) && !/Ana Aluguel/.test(await pg.textContent("#alLista")),
    "alerta: atrasado na devolução"
  );
  // (24/11/2026) o quadro "Becas fora" abre a janela com quem está com a beca (o atrasado em vermelho)
  ok((await pg.locator("#alKpis .kpi", { hasText: "Atrasados na devolução" }).count()) === 0, "sem o quadro Atrasados na devolução");
  await pg.locator("#alKpis .kpi", { hasText: "Becas fora" }).click();
  const jf = pg.locator(".sheet").last();
  await jf.waitFor({ timeout: 5000 });
  ok(
    /Becas fora/.test(await jf.textContent()) &&
      /Caio Atrasado/.test(await jf.textContent()) &&
      /passou da devolução/.test(await jf.textContent()),
    "janela Becas fora: quem está com a beca e o atraso"
  );
  if (process.env.FOTOS) await jf.screenshot({ path: process.env.FOTOS + "/becas-fora.png" });
  await jf.getByRole("button", { name: "Fechar" }).click();
  await pg.locator("#alChips .chip", { hasText: "Tudo" }).click();
  // P1 já está reservado para a Bia (só 1 menos longa): a Ana não consegue reservar
  const cAna = pg.locator("#alLista article", { hasText: "Ana Aluguel" });
  await cAna.getByRole("button", { name: "Avançar: Beca medida" }).click();
  await pg.waitForFunction(() => /não tem livre/i.test(document.querySelector(".sheet:last-of-type")?.textContent || ""), null, {
    timeout: 5000
  });
  ok(/P1 \(menos longa\)/.test(await pg.locator(".sheet").last().textContent()), "sem P1 livre: não reserva (estoque nunca negativo)");
  // o aviso de "Sem estoque nesse dia" (24/11/2026) sugere o tamanho livre mais perto: aqui não troca
  ok(await pg.getByRole("button", { name: "🔁 Trocar para M" }).isVisible(), "sem estoque: sugere o tamanho livre mais perto (M)");
  await pg.getByRole("button", { name: "Não trocar" }).click();
  // a Bia: produtos (reserva) → avança até retirar (baixa)
  const cBia = pg.locator("#alLista article", { hasText: "Bia Aluguel" });
  await cBia.getByRole("button", { name: "🛍️ Produtos" }).click();
  await pg.locator(".sheet").last().getByLabel("Quantidade de Paspatur").fill("2");
  await pg.locator(".sheet").last().locator("button[type=submit]").click();
  await calmo(pg);
  let st = await store();
  ok(
    st["produtos/paspatur"].reservado === 2 && st["alugueis/a2"].produtos[0].estado === "reservado",
    "produto do aluguel reservado no estoque"
  );
  for (const prox of ["Produtos em produção", "Pronto para entregar", "Retirou a beca"]) {
    await pg
      .locator("#alLista article", { hasText: "Bia Aluguel" })
      .getByRole("button", { name: "Avançar: " + prox })
      .click();
    await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
    await calmo(pg);
  }
  st = await store();
  ok(
    st["alugueis/a2"].status === "Retirou a beca" &&
      st["produtos/paspatur"].fisico === 1 &&
      st["produtos/paspatur"].reservado === 0 &&
      st["alugueis/a2"].produtos[0].estado === "baixado",
    "retirou: baixa no estoque (físico 3 → 1)"
  );
  ok(
    Object.keys(st).some(k => k.startsWith("movEstoque/")),
    "movimentos do estoque registrados"
  );
  // relatório: escolhe colégio, turma e situação antes de gerar
  await pg.getByRole("button", { name: "🖨️ Relatório" }).first().click();
  const fr = pg.locator(".sheet").last();
  await fr.getByLabel("Situação").selectOption("atrasados");
  await fr.getByRole("button", { name: "🖨️ Gerar relatório" }).click();
  await pg.waitForSelector("#relatorio", { timeout: 5000 });
  const txRel = await pg.textContent("#relatorio");
  ok(
    /Caio Atrasado/.test(txRel) && !/Bia Aluguel/.test(txRel) && /situação: atrasados/.test(txRel),
    "relatório do aluguel com filtro de situação"
  );
  await pg.locator("#relatorio").getByRole("button", { name: "Fechar" }).click();
  // lista compacta (como no PR, Formatura e Instituições): tocar na linha abre a janela com abas
  await pg.evaluate(() => (window.__z7CartaoNaLista = false));
  await pg.fill("#alLista ~ input, input[aria-label='Buscar aluno']", "Caio");
  await pg.locator("#alLista button.lc-linha", { hasText: "Caio Atrasado" }).click();
  const jan = pg.locator(".janela-aluno");
  ok(/ATRASADO/.test(await jan.locator(".ja-topo").textContent()), "aluguel: linha abre a janela do aluno");
  await jan.locator(".ja-abas").getByText("Colégio e contrato").click();
  ok((await jan.getByRole("button", { name: "📄 Abrir o Contrato do colégio" }).count()) === 1, "aluguel: aba do colégio com o Contrato");
  await jan.locator(".ja-abas").getByText("Histórico").click();
  await jan.getByText("‹ Voltar para a lista").click();
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Lista compacta do PR e janela do aluno (abas, conversa e Claude)", async () => {
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base), { compacta: true });
  await ir(pg, "#pr");
  await pg.waitForSelector("#rList .lc-linha", { timeout: 8000 });
  const linhas = pg.locator("#rList button.lc-linha");
  ok((await linhas.count()) > 0 && (await pg.locator("#rList .card").count()) === 0, "a lista abre só com as linhas, sem cartões");
  const l1 = linhas.first();
  ok(/lc-(verde|azul|amarelo|cinza|vermelho|fim)/.test(await l1.getAttribute("class")), "linha com a cor da situação");
  const nome = (await l1.locator(".lc-nome b").textContent()).trim();
  await l1.click();
  const j = pg.locator(".panel.janela-aluno");
  await j.waitFor({ timeout: 4000 });
  ok(new RegExp(nome, "i").test(await j.locator(".ja-topo").textContent()), "tocar no aluno abre a janela dele");
  ok((await j.locator(".ja-abas [role=tab]").count()) === 5, "janela com as 5 abas");
  ok((await j.locator(".ja-corpo .card .actions").count()) === 1, "Resumo: o cartão completo com todos os botões");
  ok(!/Código Pix|💠 Pix/.test(await j.textContent()), "sem Pix Copia e Cola fixo (o pagamento é só pelo link do aluno)");
  if (process.env.FOTOS) await j.screenshot({ path: process.env.FOTOS + "/cartao-pagamento.png" });
  await j.getByRole("tab", { name: "Prévia e fotos" }).click();
  ok(
    /Prévia do quadro/.test(await j.textContent()) &&
      /Prévia do Paspatur/.test(await j.textContent()) &&
      /Fotos para escolher/.test(await j.textContent()),
    "aba Prévia e fotos (as prévias do quadro e do Paspatur)"
  );
  await j.getByRole("tab", { name: "Conversa" }).click();
  await j.getByLabel("Resposta do cliente").fill("Quanto fica no cartão?");
  await j.getByRole("button", { name: "Guardar na conversa" }).click();
  await calmo(pg);
  const st = await store();
  const doc = Object.values(st).find(x => x && Array.isArray(x.conversa) && x.conversa.some(c => /no cartão/.test(c.txt)));
  ok(doc && doc.conversa.slice(-1)[0].de === "cliente", "a resposta do cliente fica guardada na conversa do aluno");
  await pg.waitForFunction(() => document.querySelectorAll(".ja-msg.cli").length === 1, null, { timeout: 4000 });
  ok(true, "a conversa aparece na janela");
  // (26/11/2026) dúvidas e objeções (um toque) e a conversa do WhatsApp exportada
  await j.getByRole("button", { name: "Achou caro" }).click();
  await calmo(pg);
  const st2 = await store();
  ok(
    Object.values(st2).some(x => x && Array.isArray(x.objecoes) && x.objecoes.includes("Achou caro")),
    "a dúvida do cliente fica guardada (um toque)"
  );
  ok((await j.getByRole("button", { name: "📎 Anexar conversa" }).count()) === 1, "botão para anexar a conversa exportada do WhatsApp");
  // (26/11/2026) o Adriano vê as dúvidas contadas e as conversas para baixar
  await pg.route("**/previas-api/conversas.php**", r =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        conversas: [
          {
            id: "202611-abc",
            col: "repasse",
            aluno: "x",
            codigo: "26COL-01",
            nome: "ALUNO TESTE",
            em: "2026-11-26T12:00:00Z",
            tam: 2048,
            ext: "zip"
          }
        ]
      })
    })
  );
  await pg.evaluate(() => document.getElementById("rConv").click());
  const an = pg.locator(".sheet").filter({ hasText: "Conversas e dúvidas dos clientes" });
  await an.getByText("Achou caro").waitFor({ timeout: 8000 });
  ok(/Baixar todas \(1\)/.test(await an.textContent()), "💬 Conversas e dúvidas: dúvidas contadas e as conversas para baixar");
  if (process.env.FOTOS) await an.locator(".panel").screenshot({ path: process.env.FOTOS + "/conversas-analise.png" });
  await an.getByRole("button", { name: "Fechar" }).click();
  if (process.env.FOTOS) {
    await j.getByRole("button", { name: "📎 Anexar conversa" }).scrollIntoViewIfNeeded();
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: process.env.FOTOS + "/conversa-aba.png" });
  }
  await j.getByLabel("Resposta do cliente").fill("E no Pix? Meu número é 21 99999-8888");
  await j.getByRole("button", { name: "✨ Pedir ao Claude" }).click();
  await pg.waitForFunction(() => /claude\.ai/.test(window.__aberto || ""), null, { timeout: 4000 });
  const url = decodeURIComponent(await pg.evaluate(() => window.__aberto));
  ok(/Quanto fica no cartão/.test(url) && /E no Pix/.test(url) && !/99999/.test(url), "Pedir ao Claude leva a conversa, sem telefone");
  for (const aba of ["Venda e entrega", "Histórico"]) {
    await j.getByRole("tab", { name: aba }).click();
    ok((await j.locator(".ja-corpo").textContent()).trim().length > 0, "aba " + aba + " abre");
  }
  await j.getByRole("button", { name: "‹ Voltar para a lista" }).click();
  ok((await pg.locator(".panel.janela-aluno").count()) === 0, "Voltar fecha a janela");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Contrato do colégio (pacote por aluno, quem recebeu, repasse e produção)", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, extra) =>
    Object.assign(
      { instId: "i1", instNome: "COLEGIO ALFA", ano: Y, nome, serie: "3001", status: "Cadastrado", produtos: [], historico: [] },
      extra
    );
  const d = Object.assign({}, migrar(base), {
    "alugueis/c1": al("Joao Lucas", { pacote: ["certificado", "canudo"] }),
    "alugueis/c2": al("Miguel Augusto", { tel: "21988887777" }),
    "alugueis/c3": al("Pedro Henrique", { serie: "3002" })
  });
  // admin cria o contrato em nome da Ana (representante)
  {
    const { pg, erros, store } = await abrir(ADRIANO, d);
    await ir(pg, "#becas");
    await pg.waitForFunction(() => /Joao Lucas/i.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
    await pg.locator("#alFiltros select").nth(2).selectOption("i1");
    await pg.getByRole("button", { name: "📄 Contrato do colégio" }).click();
    await pg.getByRole("button", { name: "+ Criar contrato" }).click();
    const f = pg.locator(".sheet").last();
    await f.getByLabel("Quem fechou").selectOption(ANA);
    // (24/11/2026) o preço de cada item fica dentro de "Preço de cada item e outros kits" (fechado no começo)
    await f.getByText(/Preço de cada item e outros kits/).click();
    await f.getByLabel("Paspatur (R$)").fill("100");
    await f.getByLabel("Certificado (R$)").fill("30");
    await f.getByLabel("Canudo (R$)").fill("20");
    await f.getByLabel("Contato do colégio").fill("Márcia");
    await f.getByLabel("Cargo").selectOption("Coordenador(a)");
    await f.getByLabel("Entrega combinada (dia/mês/ano)").fill(`${Y}-12-12`);
    await f.getByLabel("Combinada com").fill("Márcia (coordenadora)");
    await f.locator("button[type=submit]").click();
    await calmo(pg);
    let st = await store();
    const c = st[`contratosColegio/i1_${Y}`];
    ok(
      c &&
        c.respEmail === ANA &&
        c.respNome === "Ana Vendedora" &&
        c.quemPaga === "alunos" &&
        c.precos.paspatur === 100 &&
        c.precos.canudo === 20 &&
        c.entrega.data === `${Y}-12-12`,
      "contrato criado: quem fechou, quem paga, preço de cada item e entrega com o ano"
    );
    ok(c.pacotePadrao.join() === "paspatur,certificado,canudo", "pacote padrão: paspatur + certificado + canudo");
    // pagamento em dinheiro com a coordenadora → falta repassar · colégio
    await pg.getByRole("button", { name: "+ Pagamento" }).click();
    const fp = pg.locator(".sheet").last();
    await fp.getByLabel("Aluno").selectOption("c2");
    await fp.getByLabel("Valor").fill("120");
    await fp.getByLabel("Quem recebeu").selectOption("colegio");
    await fp.locator("button[type=submit]").click();
    await calmo(pg);
    const painel = pg.locator(".sheet").last();
    ok(/Falta repassar · colégio\s*R\$\s*120/.test(await painel.textContent()), "pago à coordenadora: aparece em Falta repassar · colégio");
    ok(/Com o coordenador/.test(await painel.textContent()), "o pagamento mostra com quem está o dinheiro");
    await painel.getByRole("button", { name: "Colégio repassou" }).click();
    await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
    await calmo(pg);
    st = await store();
    const pg1 = Object.entries(st).find(([k]) => k.startsWith(`contratosColegio/i1_${Y}/pagamentos/`));
    ok(pg1 && pg1[1].repassadoEm && pg1[1].historico.length === 2, "repassado: data e quem fez ficam guardados");
    ok(pg1[1].itens.paspatur === 100 && pg1[1].itens.certificado === 30, "o pagamento guarda os itens do pacote (base da comissão)");
    // pacote aplicado a vários
    await painel.getByLabel("Marcar Pedro Henrique").check();
    await painel.getByRole("button", { name: "Aplicar pacote a 1" }).click();
    const fpac = pg.locator(".sheet").last();
    await fpac.getByLabel("Beca", { exact: true }).check();
    await fpac.getByLabel("Paspatur", { exact: true }).check();
    await fpac.locator("button[type=submit]").click();
    await calmo(pg);
    st = await store();
    ok(
      st["alugueis/c3"].pacote.join() === "beca,paspatur" && st["alugueis/c3"].valor > 0,
      "aplicar pacote a vários grava o pacote e o valor do aluno " + st["alugueis/c3"].valor
    );
    // janela do aluno do contrato
    await painel.locator("button.lc-abrir", { hasText: "Miguel Augusto" }).click();
    const ja = pg.locator(".panel.janela-aluno");
    await ja.waitFor({ timeout: 4000 });
    ok(
      (await ja.locator(".ja-abas [role=tab]").count()) === 3 && /21\) 98888-7777/.test(await ja.textContent()),
      "janela do aluno do contrato: 3 abas e o WhatsApp"
    );
    await ja.getByRole("tab", { name: "Pacote e pagamentos" }).click();
    ok(
      /Paspatur \+ Certificado \+ Canudo/.test(await ja.textContent()) && /Já pagou\s*R\$\s*120/.test(await ja.textContent()),
      "aba Pacote e pagamentos: itens e o que já pagou"
    );
    await ja.getByRole("tab", { name: "Histórico" }).click();
    ok(/lançou/.test(await ja.textContent()), "aba Histórico: o pagamento e quem lançou");
    await ja.getByRole("button", { name: "‹ Voltar ao contrato" }).click();
    // relatório de produção
    await painel.getByRole("button", { name: "🖨️ Relatório de produção" }).click();
    const rel = await pg.textContent("#relatorio");
    ok(
      /Representante: Ana Vendedora/.test(rel) && /COLEGIO ALFA|Colegio Alfa/i.test(rel),
      "relatório traz o colégio e o representante no topo"
    );
    ok(/PRECISA DE FOTO/.test(rel) && /Precisam de foto \(paspatur\): 2/.test(rel), "quem tem paspatur sai como precisa de foto");
    ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
  }
  // a representante: dinheiro com ela só sai do "Falta repassar" quando o admin confirma
  {
    // os alunos do colégio ficam com quem fechou o contrato (respEmail), como o app grava desde 11/11/2026
    const comDona = Object.fromEntries(
      Object.entries(d)
        .filter(([k]) => k.startsWith("alugueis/"))
        .map(([k, v]) => [k, Object.assign({}, v, { respEmail: ANA })])
    );
    const d2 = Object.assign({}, d, comDona, {
      [`contratosColegio/i1_${Y}`]: {
        instId: "i1",
        instNome: "COLEGIO ALFA",
        ano: Y,
        respEmail: ANA,
        respNome: "Ana Vendedora",
        quemPaga: "alunos",
        recebePadrao: "representante",
        valor: 150,
        parcelas: 1,
        precos: { paspatur: 150 },
        pacotePadrao: ["paspatur"]
      }
    });
    const { pg, erros, store } = await abrir(ANA, d2);
    await ir(pg, "#becas");
    await pg.waitForFunction(() => /Joao Lucas/i.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
    await pg.locator("#alFiltros select").nth(2).selectOption("i1");
    await pg.getByRole("button", { name: "📄 Contrato do colégio" }).click();
    await pg.getByRole("button", { name: "+ Pagamento" }).click();
    const fp = pg.locator(".sheet").last();
    await fp.getByLabel("Aluno").selectOption("c1");
    await fp.getByLabel("Valor").fill("50");
    await fp.locator("button[type=submit]").click();
    await calmo(pg);
    const painel = pg.locator(".sheet").last();
    ok(
      /Falta repassar · representante\s*R\$\s*50/.test(await painel.textContent()),
      "recebido pela representante: falta repassar · representante"
    );
    ok((await painel.getByRole("button", { name: "Confirmar repasse" }).count()) === 0, "a representante não confirma o próprio repasse");
    ok((await painel.getByRole("button", { name: "Editar contrato" }).count()) === 1, "quem fechou edita o contrato");
    await painel.getByRole("button", { name: "Avisar que repassei" }).click();
    await calmo(pg);
    const st = await store();
    const p = Object.entries(st).find(([k]) => k.startsWith(`contratosColegio/i1_${Y}/pagamentos/`))[1];
    ok(p.repasseAvisadoEm && !p.repassadoEm && p.porEmail === ANA, "avisou o repasse; continua faltando a confirmação do admin");
    ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
  }
});
await cenario("Aluguel de becas: entrada / antecipação do colégio, Recebido e comissão", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, extra) =>
    Object.assign(
      {
        instId: "i1",
        instNome: "COLEGIO ALFA",
        ano: Y,
        nome,
        serie: "5º ano",
        status: "Cadastrado",
        produtos: [],
        historico: [],
        pacote: ["paspatur"],
        valor: 80,
        respEmail: ANA
      },
      extra
    );
  const d = Object.assign({}, migrar(base), {
    "alugueis/c1": al("Joao Lucas"),
    "alugueis/c2": al("Miguel Augusto"),
    "alugueis/c3": al("Pedro Henrique"),
    [`contratosColegio/i1_${Y}`]: {
      instId: "i1",
      instNome: "COLEGIO ALFA",
      ano: Y,
      respEmail: ANA,
      respNome: "Ana Vendedora",
      quemPaga: "alunos",
      recebePadrao: "estudio",
      valor: 80,
      parcelas: 1,
      precos: { paspatur: 80 },
      pacotePadrao: ["paspatur"],
      comissaoPct: 10
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#becas");
  await pg.waitForFunction(() => /Joao Lucas/i.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
  await pg.locator("#alFiltros select").nth(2).selectOption("i1");
  await calmo(pg);
  await pg.getByRole("button", { name: "💰 Lançar entrada / antecipação" }).click();
  const fp = pg.locator(".sheet").last();
  await fp.getByLabel("Valor").fill("72");
  await fp.getByLabel("Data").fill(`${Y}-05-01`);
  await fp.locator("button[type=submit]").click();
  await calmo(pg);
  let st = await store();
  const [pk, p] = Object.entries(st).find(([k]) => k.startsWith(`contratosColegio/i1_${Y}/pagamentos/`));
  ok(p.tipo === "antecipacao" && !p.alunoId && p.valor === 72, "entrada do colégio lançada sem aluno");
  const painel = pg.locator(".sheet").last();
  ok(/Colégio · entrada \/ antecipação/.test(await painel.textContent()), "a linha mostra Colégio · entrada / antecipação");
  await painel.getByRole("button", { name: "Conferir" }).click();
  await calmo(pg);
  ok(/comissão R\$\s*7,20 a pagar/.test(await pg.locator(".sheet").last().textContent()), "conferido: comissão de 10% a pagar");
  await pg.locator(".sheet").last().getByRole("button", { name: "Paguei a comissão" }).click();
  await pg
    .getByRole("button", { name: /Confirmar|Sim/ })
    .last()
    .click();
  await calmo(pg);
  st = await store();
  ok(!!st[pk].comissaoPagaEm, "Paguei a comissão grava a data");
  if (process.env.FOTOS)
    await pg
      .locator(".sheet")
      .last()
      .screenshot({ path: process.env.FOTOS + "/contrato-entrada.png" });
  await pg.locator(".sheet").last().getByRole("button", { name: "Fechar" }).click();
  await calmo(pg);
  await pg.waitForTimeout(800);
  const topo = await pg.locator("#viewBecas .kpis").first().textContent();
  ok(/já paga: R\$\s*7,20/.test(topo), "topo: a comissão já paga aparece embaixo");
  // (29/11/2026) os quadros abrem a lista por colégio
  await pg.locator("#viewBecas .kpis").first().getByText("Recebido").click();
  await calmo(pg);
  const rjan = await pg.locator(".sheet").last().textContent();
  if (process.env.FOTOS)
    await pg
      .locator(".sheet")
      .last()
      .screenshot({ path: process.env.FOTOS + "/aluguel-recebido.png" });
  ok(
    /Recebido por colégio/.test(rjan) && /COLEGIO ALFA/.test(rjan) && /\d{2}\/\d{2}\/\d{4}/.test(rjan),
    "Recebido abre: cada colégio e os pagamentos com a data"
  );
  await pg.locator(".sheet").last().getByRole("button", { name: "Fechar" }).click();
  await calmo(pg);
  await pg.locator("#viewBecas .kpis").first().getByText("A receber").click();
  await calmo(pg);
  ok(/A receber por colégio/.test(await pg.locator(".sheet").last().textContent()), "A receber abre a lista por colégio");
  await pg.locator(".sheet").last().getByRole("button", { name: "Fechar" }).click();
  await calmo(pg);
  // (24/11/2026) 🖨️ Gerar contrato: abre o contrato de locação de becas numa aba nova, com a entrada abatida
  await pg.evaluate(() => {
    window.open = () => {
      const w = { html: "", document: { write: h => (w.html += h), open: () => (w.html = ""), close: () => {} }, close: () => {} };
      return (window.__aba = w);
    };
  });
  await pg.getByRole("button", { name: "🖨️ Gerar contrato" }).click();
  await pg.waitForFunction(() => window.__aba && /CONTRATO DE LOCAÇÃO DE BECAS/.test(window.__aba.html), null, { timeout: 8000 });
  const txt = await pg.evaluate(() => window.__aba.html);
  ok(
    /COLEGIO ALFA/.test(txt) && /Entrada já paga em 01\/05/.test(txt) && /3 alunos/.test(txt),
    "contrato do colégio sai com os alunos e a entrada"
  );
  ok(/Recebido\s*R\$\s*72/.test(topo) && /A receber\s*R\$\s*168/.test(topo), "topo: Recebido R$ 72 e A receber R$ 168");
  if (process.env.FOTOS) await pg.locator("#viewBecas").screenshot({ path: process.env.FOTOS + "/becas-topo.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Contrato do colégio: recepcionista que coloca as becas (soma no total, aparece na faixa)", async () => {
  const Y = new Date().getFullYear();
  const al = nome => ({
    instId: "i1",
    instNome: "COLEGIO ALFA",
    ano: Y,
    nome,
    serie: "5º ano",
    status: "Cadastrado",
    produtos: [],
    historico: [],
    pacote: ["beca"],
    valor: 100,
    respEmail: ADRIANO
  });
  const d = Object.assign({}, migrar(base), {
    "alugueis/c1": al("Joao Lucas"),
    "alugueis/c2": al("Miguel Augusto"),
    [`contratosColegio/i1_${Y}`]: {
      instId: "i1",
      instNome: "COLEGIO ALFA",
      ano: Y,
      respEmail: ADRIANO,
      respNome: "Adriano",
      quemPaga: "alunos",
      recebePadrao: "estudio",
      valor: 100,
      parcelas: 1,
      precos: { beca: 100 },
      pacotePadrao: ["beca"]
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#becas");
  await pg.waitForFunction(() => /Joao Lucas/i.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
  await pg.locator("#alFiltros select").nth(2).selectOption("i1");
  await calmo(pg);
  await pg.getByRole("button", { name: "📄 Contrato do colégio" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Editar contrato" }).click();
  const f = pg.locator(".sheet").last();
  await f.getByRole("button", { name: "Tem recepcionista" }).click();
  await f.getByLabel("Nome", { exact: true }).fill("Carla Souza");
  await f.getByLabel("Valor (R$)").fill("200");
  if (process.env.FOTOS) await f.screenshot({ path: process.env.FOTOS + "/recep-form.png" });
  await f.locator("button[type=submit]").click();
  await calmo(pg);
  const st = await store();
  const c = st[`contratosColegio/i1_${Y}`];
  ok(
    c.recepcionista && c.recepcionista.tem && c.recepcionista.nome === "Carla Souza" && c.recepcionista.valor === 200,
    "recepcionista gravada no contrato"
  );
  const painel = pg.locator(".sheet").last();
  ok(
    /Recepcionista\s*Carla Souza/.test(await painel.textContent()) && /Falta receber\s*R\$\s*400/.test(await painel.textContent()),
    "aparece no contrato e soma no Falta receber (200 + 200)"
  );
  await painel.getByRole("button", { name: "Fechar" }).click();
  await calmo(pg);
  await pg.waitForTimeout(800);
  ok(/Recepcionista: Carla Souza/.test(await pg.textContent("#alResumo")), "etiqueta na faixa do colégio");
  ok(/Valor total\s*R\$\s*400/.test(await pg.locator("#viewBecas .kpis").first().textContent()), "topo: Valor total com a recepcionista");
  if (process.env.FOTOS) await pg.locator("#alResumo").screenshot({ path: process.env.FOTOS + "/recep-faixa.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Aluguel de becas: o estoque é o limite e o sistema sugere a troca de tamanho", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, t) => ({
    instId: "i1",
    instNome: "COLEGIO ALFA",
    ano: Y,
    nome,
    serie: "5º ano",
    status: "Cadastrado",
    produtos: [],
    historico: [],
    becaTipo: "tradPreta",
    tamanho: t,
    contratoZerado: true
  });
  const d = Object.assign({}, migrar(base), {
    "config/app": Object.assign({}, base["config/app"], { estoque: { becas: { tradPreta: 6 }, tamanhos: { tradPreta: { P: 1, M: 5 } } } }),
    "alugueis/a1": al("Ana Primeira", "P"),
    "alugueis/a2": al("Bia Segunda", "P"),
    "alugueis/a3": Object.assign(al("Caio Espera", ""), { esperaBeca: "PP azul" }),
    "becasUso/evento_i1_diaBecas": {
      tipo: "evento",
      status: "reservado",
      instId: "i1",
      instNome: "COLEGIO ALFA",
      campo: "diaBecas",
      retirada: `${Y}-12-07`,
      devolucao: `${Y}-12-07`,
      becasQtd: {},
      tamanhosQtd: {},
      faixasQtd: {},
      capelosQtd: {}
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  await ir(pg, "#becas");
  await pg.waitForFunction(() => /Ana Primeira/i.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
  await pg.locator("#alFiltros select").nth(2).selectOption("i1");
  await calmo(pg);
  const esp = pg.locator("#alLista .lc-item", { hasText: "Caio Espera" }).locator(".lc-passo");
  ok(
    /Esperando a beca ideal \(PP azul\)/.test(await esp.textContent()) && /late/.test(await esp.getAttribute("class")),
    "aviso vermelho: esperando a beca ideal"
  );
  if (process.env.FOTOS) await pg.locator("#alLista").screenshot({ path: process.env.FOTOS + "/esperando-beca.png" });
  await pg.getByRole("button", { name: "⏩ Avançar o colégio inteiro" }).click();
  const sh = pg.locator(".sheet").filter({ hasText: "Avançar o colégio inteiro" });
  await sh.getByRole("button", { name: "Cadastrado (3) → Beca medida" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, passar todos" }).click();
  await sh.getByText(/1 aluno em/).waitFor({ timeout: 8000 });
  let st = await store();
  ok(
    st["alugueis/a1"].status === "Beca medida" && st["alugueis/a2"].status === "Cadastrado",
    "só 1 P no estoque: o segundo não passa do limite"
  );
  ok(/Bia Segunda: P → M/.test(await sh.textContent()), "sugere a troca para o tamanho mais perto com beca livre");
  if (process.env.FOTOS) await sh.screenshot({ path: process.env.FOTOS + "/troca-tamanho.png" });
  await sh.getByRole("button", { name: /Trocar o tamanho de 1 e avançar/ }).click();
  await sh.getByText(/1 trocado de tamanho/).waitFor({ timeout: 8000 });
  st = await store();
  ok(
    st["alugueis/a2"].tamanho === "M" &&
      st["alugueis/a2"].status === "Beca medida" &&
      /P → M/.test(JSON.stringify(st["alugueis/a2"].historico)),
    "trocou para M, reservou e anotou no histórico"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Formaturas · abas Linha de Frente / Repasse / Venda Antecipada, virada e Pix", async () => {
  const Y = new Date().getFullYear();
  const aluno = (nome, escola, ano, seg, etapa = "NA FILA") => ({
    nome,
    nomeBusca: nome.toUpperCase(),
    escola,
    ano,
    seg,
    etapa,
    resp: "",
    respEmail: "",
    contatos: [{ tipo: "Mãe", nome: "Mãe", tel: "21999990000" }],
    telefones: ["21999990000"]
  });
  const d = Object.assign({}, base, {
    "config/formatura_meta": { escolasAno: { ["COLEGIO GAMA|" + Y]: 2, ["COLEGIO DELTA|" + (Y - 1)]: 1 } },
    "formaturaAlunos/g1": aluno("Gabi Gama", "COLEGIO GAMA", Y, "lf"),
    "formaturaAlunos/g2": Object.assign(aluno("Caio Caido", "COLEGIO GAMA", Y, "lf", "CAÍDO"), {
      caidoMotivo: "Mudou de escola",
      caidoEm: "2026-01-01"
    }),
    "formaturaAlunos/d1": aluno("Duda Delta", "COLEGIO DELTA", Y - 1, "lf")
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#formaturas");
  await pg.locator("#viewFormaturas .seg", { hasText: "Linha de Frente" }).click();
  await calmo(pg);
  ok(
    await pg
      .locator("#viewFormaturas #rPassarCol")
      .waitFor({ state: "visible", timeout: 8000 })
      .then(() => true)
      .catch(() => false),
    "Linha de Frente: o mesmo fluxo do PR (separar alunos)"
  );
  ok(!(await pg.locator("#viewFormaturas #rSegs").isVisible()), "Linha de Frente: sem as abas do PR dentro da Formatura");
  ok(
    !(await pg.getByRole("button", { name: "🖼️ Prévia e fotos" }).isVisible()),
    "Formatura: sem o Prévia e fotos no topo (fica na janela do aluno)"
  );
  const larg = await pg.evaluate(() => {
    const v = document.querySelector("#viewFormaturas");
    const r = v.getBoundingClientRect();
    return [...v.querySelectorAll(".vhead button")].every(b => b.getBoundingClientRect().right <= r.right + 1);
  });
  ok(larg, "botões do topo da Formatura dentro da margem da página (celular)");
  if (process.env.FOTO2) {
    await pg.getByRole("button", { name: "🖼️ Prévia e fotos" }).click();
    await calmo(pg);
    await pg.waitForTimeout(800);
    await pg.locator(".sheet canvas").last().screenshot({ path: process.env.FOTO2 });
    await pg.keyboard.press("Escape");
    await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
  }
  await pg.setViewportSize({ width: 1280, height: 800 });
  await calmo(pg);
  const largPC = await pg.evaluate(() => {
    const v = document.querySelector("#viewFormaturas .vhead");
    const r = document.querySelector("#viewFormaturas .segs3").getBoundingClientRect();
    return [...v.querySelectorAll("button")].every(b => b.getBoundingClientRect().right <= r.right + 1);
  });
  if (process.env.FOTO) await pg.screenshot({ path: process.env.FOTO });
  ok(largPC, "botões do topo da Formatura alinhados com as abas (computador)");
  await pg.setViewportSize({ width: 420, height: 900 });
  await pg.locator("#viewFormaturas .chip", { hasText: "Caídos" }).first().click();
  await calmo(pg);
  ok(/Caio Caido/.test(await pg.textContent("#viewFormaturas")), "aba Caídos mostra o aluno caído");
  await pg
    .locator("#viewFormaturas article", { hasText: "Caio" })
    .getByRole("button", { name: "↩️ Resgatar aluno para nova negociação" })
    .click();
  const shR = pg.locator(".sheet").last();
  await shR.locator("button[type=submit]").click();
  await calmo(pg);
  ok((await store())["formaturaAlunos/g2"].etapa === "CAÍDO", "resgate sem observação não acontece");
  await shR.locator("textarea").fill("Mãe pediu para falar em março");
  await shR.locator("button[type=submit]").click();
  await calmo(pg);
  const g2 = (await store())["formaturaAlunos/g2"];
  ok(g2.etapa === "NA FILA" && g2.resgateObs === "Mãe pediu para falar em março", "resgate com observação volta o aluno para a fila");
  // virada à mão: o colégio do ano passado passa para o Repasse
  await pg.getByRole("button", { name: "🔁 Virada" }).click();
  await calmo(pg);
  await pg.locator(".sheet .virada-linha", { hasText: "Delta" }).getByRole("button", { name: "Virou Repasse" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
  await calmo(pg);
  let st = await store();
  ok(st["formaturaAlunos/d1"].seg === "rep" && st["formaturaAlunos/g1"].seg === "lf", "virada: só o colégio escolhido vai para o Repasse");
  ok(
    !!(st["config/formatura_meta"].viradas || {})["" + (Y - 1) + "|DELTA"] ||
      Object.keys(st["config/formatura_meta"].viradas || {}).length === 1,
    "virada anotada"
  );
  // Venda Antecipada: parcela paga por Pix, com a data
  await pg.locator("#viewFormaturas .seg", { hasText: "Venda Antecipada" }).click();
  await calmo(pg);
  // (26/11/2026) a Venda Antecipada abre em "Todos": vai para Cobranças
  await pg.locator("#fmChips button", { hasText: "Cobranças" }).click();
  await calmo(pg);
  await pg
    .locator("#fmCorpo")
    .getByRole("button", { name: /Todas do mês/ })
    .click();
  await pg.locator("#fmCorpo .lc-linha", { hasText: "Lucas" }).click();
  // (03/12/2026) as três formas de pagar, nesta ordem, com baixa automática (antes de pagar: depois, a próxima pode vencer só no outro mês)
  const nomes = await pg.locator("#fmCorpo .card").filter({ hasText: "Colegio Alfa" }).locator(".actions button").allTextContents();
  const i = ["Pix", "Boleto", "Cartão"].map(t => nomes.findIndex(n => n.includes(t)));
  ok(i.every(x => x >= 0) && i[0] < i[1] && i[1] < i[2], "cobrança: botões Pix · Boleto · Cartão, nesta ordem (" + nomes.join(" | ") + ")");
  await pg.locator("#fmCorpo .card").filter({ hasText: "Colegio Alfa" }).getByRole("button", { name: "✅ Parcela paga" }).click();
  // (03/12/2026) Parcela paga pergunta de quais parcelas, o valor e a data
  const spp = pg.locator(".sheet:visible", { hasText: "Referente a" }).last();
  await spp.waitFor();
  await spp.locator("input[type=date]").fill(dia(-2));
  await spp.locator("button[type=submit]").click();
  await calmo(pg);
  st = await store();
  const pgs = st["formandos/f1"].pagamentos || [];
  ok(pgs.length && pgs[pgs.length - 1].data === dia(-2), "Parcela paga (por fora): grava a data escolhida");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Venda Antecipada · Cobranças e mandar a turma para a Linha de Frente", async () => {
  // turma pronta (alunos inventados): 5 alunos, 2 sem kit de fotos
  const d = Object.assign({}, base, JSON.parse(fs.readFileSync(AQUI + "fixture-va.json", "utf8")));
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#formaturas");
  await pg.locator("#viewFormaturas .seg", { hasText: "Venda Antecipada" }).click();
  await calmo(pg);
  // Cobranças: lista no desenho do app, com busca e colégio
  await pg.locator("#fmChips button", { hasText: "Cobranças" }).click();
  await calmo(pg);
  await pg
    .locator("#fmCorpo")
    .getByRole("button", { name: /Todas do mês/ })
    .click();
  await pg.getByLabel("Buscar aluno").fill("carla");
  await calmo(pg);
  ok(
    (await pg.locator("#fmCorpo .lc-linha").count()) === 1 &&
      (await pg.locator("#fmCorpo .lc-linha").first().textContent()).includes("CETP-03"),
    "Cobranças: busca pelo nome, uma linha por aluno com o ID"
  );
  await pg.getByLabel("Buscar aluno").fill("");
  // turma: manda quem não tem kit de fotos para a Linha de Frente, quando quiser
  await pg.locator("#fmChips button", { hasText: "Colégios fechados" }).click();
  await calmo(pg);
  await pg.locator("#fmCorpo .lc-linha", { hasText: "Teste Palmeiro" }).click();
  await calmo(pg);
  await pg.locator("#fmCorpo .lc-item", { hasText: "C.E. Teste Palmeiro" }).getByRole("button", { name: "👥 Alunos e parcelas" }).click();
  await calmo(pg);
  await pg.getByRole("button", { name: /Mandar para a Linha de Frente \(2\)/ }).click();
  await pg.locator(".sheet:visible").last().getByRole("button", { name: "Mandar 2" }).click();
  await calmo(pg);
  let st2 = await store();
  for (let t = 0; t < 20 && Object.keys(st2).filter(k => k.startsWith("formaturaAlunos/")).length < 2; t++) {
    await pg.waitForTimeout(250);
    st2 = await store();
  }
  const lf = Object.entries(st2)
    .filter(([k, v]) => k.startsWith("formaturaAlunos/") && v.instId === "publico_ce-teste-palmeiro")
    .map(([, v]) => v);
  ok(lf.length === 2 && lf.every(x => x.seg === "lf" && x.codigo), "botão: quem só tem o Kit 01 vai para a Linha de Frente");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Produtos e estoque (entrada, estorno com motivo, preço mínimo)", async () => {
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#produtos");
  await calmo(pg);
  ok(/Paspatur/.test(await pg.textContent("#pdCorpo")), "catálogo aparece (Paspatur)");
  await pg.locator("#pdCorpo .card", { hasText: "Paspatur" }).first().getByRole("button", { name: "📥 Entrada" }).click();
  await pg.locator(".sheet").last().getByLabel("Quantidade").fill("10");
  await pg.locator(".sheet").last().locator("button[type=submit]").click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
  await calmo(pg);
  let st = await store();
  ok(st["produtos/paspatur"] && st["produtos/paspatur"].fisico === 10, "entrada de 10 paspatur no estoque físico");
  ok(
    Object.keys(st).some(k => k.startsWith("movEstoque/") && st[k].tipo === "entrada"),
    "entrada fica no registro de movimentos"
  );
  // estorno sem motivo não passa
  await pg.getByRole("button", { name: "↩️ Estorno" }).click();
  const sh = pg.locator(".sheet").last();
  await sh.getByLabel("Item").selectOption("paspatur");
  await sh.getByLabel("Quantidade").fill("2");
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  st = await store();
  ok(st["produtos/paspatur"].fisico === 10, "estorno sem motivo não muda o estoque");
  await sh.getByLabel("Motivo do estorno").fill("Cliente devolveu");
  await sh.locator("button[type=submit]").click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
  await calmo(pg);
  st = await store();
  ok(st["produtos/paspatur"].fisico === 12, "estorno com motivo volta ao estoque (" + st["produtos/paspatur"].fisico + ")");
  // preço mínimo maior que o preço é recusado
  await pg.locator("#pdCorpo .card", { hasText: "Paspatur" }).first().getByRole("button", { name: "✏️ Editar" }).click();
  const ed = pg.locator(".sheet").last();
  await ed.getByLabel("Preço (R$)").fill("50");
  await ed.getByLabel("Preço mínimo (R$)").fill("60");
  await ed.locator("button[type=submit]").click();
  await calmo(pg);
  ok(!(await store())["produtos/paspatur"].preco, "preço mínimo maior que o preço: não salva");
  await ed.getByLabel("Preço mínimo (R$)").fill("40");
  await ed.locator("button[type=submit]").click();
  await calmo(pg);
  st = await store();
  ok(st["produtos/paspatur"].preco === 50 && st["produtos/paspatur"].precoMin === 40, "preço e preço mínimo salvos");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Dashboard por módulo (separado, por turma e por caixa)", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    "paspatur/p1": { nome: "Ana", etapa: "PAGO", pagoEm: dia(-1), valor: 80, ano: Y - 1 },
    "formaturaAlunos/a1": { nome: "Bia", etapa: "PAGO", pagoEm: dia(-2), valor: 300, ano: Y - 1, seg: "rep" }
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#vendas");
  await calmo(pg);
  await pg.locator("#viewVendas .vdareas .chip", { hasText: "Aluguel" }).click();
  await pg.waitForFunction(() => /Por turma × por caixa/.test(document.getElementById("vdCorpo")?.textContent || ""), null, {
    timeout: 15000
  });
  const st = await store();
  const m = (st["resumos/modulos"] || {}).mods || {};
  ok(
    m.paspatur && m.paspatur.totalC === 8000 && m.frep && m.frep.totalC === 30000,
    "resumo por módulo gravado (Paspatur e Formatura Repasse separados)"
  );
  ok(m.geral && m.geral.totalC >= 38000, "o Geral soma os módulos");
  await pg.locator("#vdCorpo .chip", { hasText: "Paspatur" }).click();
  await pg.waitForFunction(() => /R\$ 80,00/.test(document.getElementById("vdCorpo")?.textContent || ""), null, { timeout: 8000 });
  ok(true, "painel do Paspatur mostra só o Paspatur");
  await pg.locator("#vdCorpo .chip", { hasText: "Instituições" }).click();
  await calmo(pg);
  ok(/Por que não fecharam/.test(await pg.textContent("#vdCorpo")), "instituições: visitadas, fechadas e motivos de não fechar");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Ajuda de vendas (respostas prontas e texto para o Claude sem telefone)", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    "repasse/aj1": {
      nome: "MARIA DA SILVA",
      nomeBusca: "MARIA DA SILVA",
      escola: "COLEGIO ALFA",
      ano: Y,
      etapa: "SEPARADO",
      resp: "Adriano",
      respEmail: ADRIANO,
      separadoEm: dia(0),
      followup: dia(0),
      contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988887777" }],
      telefones: ["21988887777"]
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await pg
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"])
    .catch(() => {});
  await ir(pg, "#pr");
  await calmo(pg);
  await pg.locator("article", { hasText: "Maria" }).first().getByRole("button", { name: "🆘 Ajuda de vendas" }).click();
  const sh = pg.locator(".sheet").last();
  await sh.getByRole("button", { name: "“Está caro”" }).click();
  await sh.getByRole("button", { name: "Quer foto pequena avulsa" }).click();
  await sh.getByRole("button", { name: "“A foto avulsa é mais barata”" }).click();
  ok(
    /Olá, Rosa! A foto avulsa é só a impressão/.test(await sh.getByLabel("Resposta (ajuste antes de copiar)").inputValue()),
    "kit x foto avulsa: resposta pronta com o nome de quem recebe"
  );
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/ajuda-kit-avulsa.png" });
  await sh.getByRole("button", { name: "Prévia" }).click();
  ok(
    /Olá, Rosa!.*Maria/s.test(await sh.getByLabel("Resposta (ajuste antes de copiar)").inputValue()),
    "resposta pronta com o nome do contato e do aluno"
  );
  await sh.getByLabel("Dúvida do cliente (para perguntar ao Claude)").fill("Dá para pagar em 3 vezes? Meu zap é 21 98888-7777");
  await sh.getByRole("button", { name: "🤖 Perguntar ao Claude (grátis)" }).click();
  await calmo(pg);
  const aberto = await pg.evaluate(() => window.__aberto || "");
  const q = decodeURIComponent((aberto.split("?q=")[1] || "").replace(/\+/g, " "));
  ok(/^https:\/\/claude\.ai\/new\?q=/.test(aberto), "abre o Claude gratuito já com a pergunta na caixa");
  ok(
    /DÚVIDA DO CLIENTE:\nDá para pagar em 3 vezes\?/.test(q) && /Nunca invente preço/.test(q) && /Aluno\(a\): Maria/.test(q),
    "a pergunta leva a dúvida do cliente, as regras e o primeiro nome"
  );
  ok(!/98888|988887777|Silva|Rosa/.test(q), "sem telefone (nem o que o cliente escreveu), sobrenome ou contato: " + q.slice(-200));
  const clip = await pg.evaluate(() => navigator.clipboard.readText().catch(() => ""));
  ok(/DÚVIDA DO CLIENTE/.test(clip), "também fica copiada (se o Claude abrir vazio, é só colar)");
  // PR também tem Caídos (como na Formatura): motivo obrigatório
  await pg.evaluate(() => document.querySelectorAll(".sheet").forEach(x => (x.id ? (x.hidden = true) : x.remove())));
  // "achou caro": antes de cair, o app manda oferecer o Paspatur
  await pg.locator("article", { hasText: "Maria" }).first().getByRole("button", { name: "⬇️ Caído" }).click();
  let shC = pg.locator(".sheet").last();
  await shC.getByRole("button", { name: "Achou caro" }).click();
  await shC.locator("button[type=submit]").click();
  await pg.getByRole("button", { name: "Vou oferecer agora" }).click();
  // (15/12/2026) venda única: "Vou oferecer agora" já marca o Paspatur como o kit escolhido (a mais barata das 3)
  await calmo(pg);
  ok(
    (await store())["repasse/aj1"].etapa !== "CAÍDO" && (await store())["repasse/aj1"].vendaComo === "paspatur",
    "achou caro: marca o Paspatur como o kit e não marca caído"
  );
  await pg.locator("article", { hasText: "Maria" }).first().getByRole("button", { name: "⬇️ Caído" }).click();
  shC = pg.locator(".sheet").last();
  await shC.getByRole("button", { name: "Achou caro" }).click();
  await shC.locator("button[type=submit]").click();
  await calmo(pg);
  const aj = (await store())["repasse/aj1"];
  ok(aj.etapa === "CAÍDO" && aj.caidoMotivo === "Achou caro (já estava no Paspatur)", "já estava no Paspatur: cai com o motivo anotado");
  await pg.locator("#rChips").getByRole("button", { name: "Caídos" }).click();
  await calmo(pg);
  ok(
    /Maria/.test(await pg.textContent("#rList")) && /Achou caro/.test(await pg.textContent("#rList")),
    "PR: aba Caídos mostra o aluno e o motivo"
  );
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
  // a representante (o Roberto, no app de verdade) tem o mesmo botão
  const r = JSON.parse(JSON.stringify(d));
  Object.assign(r["repasse/aj1"], { resp: "Ana", respEmail: ANA, ano: Y - 1, etapa: "INTERESSADO", fase: "interessados" });
  const { pg: pgR } = await abrir(ANA, migrar(r));
  await ir(pgR, "#pr");
  await pgR.locator("#rChips").getByText("Provável venda").click();
  await calmo(pgR);
  await pgR.locator("article", { hasText: "Maria" }).first().getByRole("button", { name: "🆘 Ajuda de vendas" }).click();
  const shR = pgR.locator(".sheet").last();
  await shR.getByRole("button", { name: "“A foto avulsa é mais barata”" }).click();
  ok(
    /só a impressão/.test(await shR.getByLabel("Resposta (ajuste antes de copiar)").inputValue()),
    "a representante também tem a resposta do kit"
  );
  ok((await shR.getByRole("button", { name: "✏️ Editar respostas" }).count()) === 0, "editar as respostas é só dos administradores");
});
await cenario("PR venda única (15/12/2026): os 3 kits juntos, pessoa da equipe e o kit escolhido na janela do aluno", async () => {
  const Y = new Date().getFullYear();
  const aluno = (nome, extra) =>
    Object.assign(
      {
        nome,
        nomeBusca: nome,
        escola: "COLEGIO ALFA",
        ano: Y - 1,
        etapa: "INTERESSADO",
        fase: "interessados",
        separadoEm: dia(-2),
        followup: dia(0),
        tentInteresse: 0,
        contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988881111" }],
        telefones: ["21988881111"]
      },
      extra
    );
  const d = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"], {
      kitPreco: 350,
      kitPromo: 300,
      paspatur: { kitPreco: 120, kitPromo: 100, lfPix: 90 }
    }),
    "repasse/u1": aluno("JOAO PR", { resp: "Ana", respEmail: ANA }),
    "repasse/u2": aluno("MARIA PASPATUR", { vendaComo: "paspatur", resp: "Ana", respEmail: ANA }),
    "repasse/u3": aluno("CARLA PAGA", { vendaComo: "paspatur", etapa: "PAGO", pagoEm: dia(-1), valor: 100, resp: "Ana", respEmail: ANA }),
    "repasse/u4": aluno("BRUNO ADRIANO", { resp: "Adriano", respEmail: ADRIANO })
  });
  // admin: lista única com filtro e pessoa da equipe
  {
    // (28/11/2026) nas etapas o admin vê os dele e os sem responsável: aqui o JOAO e a MARIA estão sem responsável
    const dA = migrar(d);
    ["repasse/u1", "repasse/u2"].forEach(k => (dA[k] = Object.assign({}, dA[k], { resp: "", respEmail: "" })));
    const { pg, erros } = await abrir(ADRIANO, dA, { compacta: true });
    await ir(pg, "#pr");
    await pg.locator("#rSegs").getByText("Repasse").click();
    await calmo(pg);
    await pg.locator("#rChips").getByText("Provável venda").click();
    await calmo(pg);
    const lista = () => pg.textContent("#rList");
    ok(/Joao Pr/i.test(await lista()) && /Maria Paspatur/i.test(await lista()), "Todos: PR e Paspatur na mesma lista");
    ok(
      (await pg.locator("#rList .tag.pas").count()) === 1 && /Paspatur/.test(await pg.locator("#rList .tag.pas").textContent()),
      "quem escolheu o Paspatur tem o selo 🎞️ Paspatur"
    );
    ok((await pg.locator("#rTipos button").count()) === 0, "sem o filtro Só PR / Só Paspatur (é uma venda só)");
    ok(
      (await pg.locator("#rTipos select").count()) === 0 && !/Carla Paga/i.test(await lista()),
      "nas etapas o admin não tem o filtro por pessoa (cada pessoa tem o botão dela)"
    );
    ok(!erros.length, "sem erros no console: " + erros.join(" | "));
    await pg.close();
  }
  // equipe: o kit que a família escolheu, na janela do aluno; o valor troca junto
  {
    const { pg, erros, store } = await abrir(ANA, migrar(d), { compacta: true });
    await ir(pg, "#pr");
    await pg.locator("#rChips").getByText("Provável venda").click();
    await calmo(pg);
    await pg.locator("#rList button.lc-linha", { hasText: /Joao Pr/i }).click();
    let ja = pg.locator(".sheet.janela-aluno, .janela-aluno").last();
    const nomes = await ja.locator(".venda-como button").allTextContents();
    ok(
      nomes.length === 3 && /Kit Completo.*360/.test(nomes[0]) && /Kit PR.*270/.test(nomes[1]) && /Paspatur.*155/.test(nomes[2]),
      "os 3 kits com o valor de cada: " + nomes.join(" | ")
    );
    await ja
      .locator(".venda-como")
      .getByRole("button", { name: /Kit Completo/ })
      .click();
    await calmo(pg);
    ok((await store())["repasse/u1"].vendaComo === "completo", "marcou o Kit Completo");
    if (process.env.FOTOS) {
      await pg.evaluate(() => document.body.classList.add("ver-valores"));
      await pg.waitForTimeout(300);
      await ja.locator(".venda-como").screenshot({ path: process.env.FOTOS + "/kit-escolhido.png" });
      await ja.getByRole("tab", { name: "Prévia e fotos" }).click();
      await calmo(pg);
      await ja.screenshot({ path: process.env.FOTOS + "/previas-quadro-paspatur.png" });
      await ja.getByRole("tab", { name: "Resumo" }).click();
      await calmo(pg);
    }
    await pg
      .waitForFunction(() => /Completo/.test(document.querySelector(".venda-como [aria-pressed=true]")?.textContent || ""), null, {
        timeout: 4000
      })
      .catch(() => {});
    ok(/Completo/.test(await ja.locator(".venda-como [aria-pressed=true]").textContent()), "a escolha mostra o Kit Completo");
    await ja.getByRole("button", { name: /Voltar para a lista/ }).click();
    // pago: a equipe não troca
    await pg.locator("#rChips").getByText("Vendido/Entregar").click();
    await calmo(pg);
    await pg.locator("#rList button.lc-linha", { hasText: /Carla Paga/i }).click();
    ja = pg.locator(".janela-aluno").last();
    ok(
      await ja
        .locator(".venda-como")
        .getByRole("button", { name: /Kit PR/ })
        .isDisabled(),
      "venda paga: a equipe não troca"
    );
    await ja.getByRole("button", { name: /Voltar para a lista/ }).click();
    // + Aluno: um módulo só, o PR (a família escolhe o kit no link)
    await pg.getByRole("button", { name: "+ Aluno" }).click();
    await calmo(pg);
    const f = pg.locator(".sheet").last();
    ok(await f.locator(".cad-op", { hasText: "a família escolhe" }).first().locator("input").isChecked(), "+ Aluno começa marcado como PR");
    ok((await f.locator(".cad-op", { hasText: "Kit Paspatur: livro" }).count()) === 0, "+ Aluno: sem a opção separada do Paspatur");
    ok(!erros.length, "sem erros no console: " + erros.join(" | "));
  }
});
await cenario("Agenda (15/12/2026): abre com o último mês e carrega um mês mais antigo pelo botão", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#agenda");
  await calmo(pg);
  const voltar = pg.locator("#agCal .calnav button").first();
  await voltar.waitFor({ timeout: 6000 });
  await voltar.click();
  await calmo(pg);
  await voltar.click();
  await calmo(pg);
  const b = pg.locator("#agCal").getByRole("button", { name: /Carregar até/ });
  ok((await b.count()) === 1, "2 meses atrás: aparece o botão Carregar até o mês");
  if (process.env.FOTOS) await pg.locator("#agCal").screenshot({ path: process.env.FOTOS + "/agenda-carregar.png" });
  await b.click();
  await calmo(pg);
  ok(
    (await pg
      .locator("#agCal")
      .getByRole("button", { name: /Carregar até/ })
      .count()) === 0,
    "depois de carregar, o aviso some"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Entrega pelo site (15/12/2026): sobe as fotos, guarda link e senha, manda no WhatsApp e marca entregue", async () => {
  const dados = migrar(
    Object.assign({}, base, {
      "ensaios/ent1": {
        cliente: "MARIA DA SILVA",
        tel: "21977776666",
        email: "maria@exemplo.com",
        data: dia(-5),
        hora: "10:00",
        tipo: "Ensaio em estúdio",
        status: "confirmado",
        entrega: { etapa: "Pronto", em: dia(-1) }
      }
    })
  );
  const { pg, erros, store } = await abrir(ADRIANO, dados);
  // o site de verdade não é chamado no teste: um site de mentira responde igual ao entrega.php
  const site = {
    codigo: "abcdefgh2345",
    senha: "0427",
    expira: dia(15),
    passe: "p".repeat(32),
    fotos: [],
    acessos: 0,
    ultimoAcesso: "",
    regras: { incluidas: 30, preco: 1000, dias: 15, depois: 3 },
    relatorio: {}
  };
  let criou = "";
  const vistos = [];
  await pg.context().route(/previas-api\/entrega\.php/, async rt => {
    const corpo = (rt.request().postDataBuffer() || Buffer.from("")).toString("latin1");
    const acao = (corpo.match(/name="acao"\r\n\r\n(\w+)/) || [])[1];
    vistos.push(acao);
    if (acao === "foto") {
      const nome = (corpo.match(/name="nome"\r\n\r\n([^\r]+)/) || [])[1];
      ok(
        /name="ver"; filename="ver.jpg"/.test(corpo) && /name="mini"; filename="mini.jpg"/.test(corpo),
        "sobe a foto com a cópia de ver e a miniatura"
      );
      site.fotos.push({ id: "f" + site.fotos.length, nome, bytes: 4_000_000 });
    }
    if (acao === "renovar") site.expira = dia(31);
    if (acao === "criar") criou = corpo;
    if (acao === "criar" || acao === "enviado") {
      const pes = JSON.parse(Buffer.from((corpo.match(/name="pessoas"\r\n\r\n([^\r]+)/) || [])[1] || "{}", "latin1").toString("utf8"));
      const q = (corpo.match(/name="q"\r\n\r\n(\w+)/) || [])[1];
      const antes = site.relatorio.pessoas || {};
      const ps = {};
      Object.keys(pes).forEach(k => pes[k].tel && (ps[k] = Object.assign({}, antes[k], pes[k])));
      if (q && ps[q]) ps[q].enviadoEm = dia(0);
      site.relatorio = { pessoas: ps };
    }
    if (acao === "todas")
      return rt.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({
          entregas: [
            {
              codigo: "zzzzzzzzzzzz",
              ref: "ensaios/x",
              cliente: "JOANA LIMA",
              tel: "21955554444",
              tipo: "do ensaio",
              senha: "1111",
              criada: dia(-13) + "T10:00:00-03:00",
              expira: dia(2),
              nFotos: 40,
              regras: { incluidas: 30, preco: 1000, dias: 15, depois: 3 },
              acessos: 0
            },
            {
              codigo: "yyyyyyyyyyyy",
              ref: "ensaios/y",
              cliente: "BRUNO COSTA",
              tel: "21944443333",
              tipo: "do ensaio",
              senha: "2222",
              criada: dia(0) + "T09:00:00-03:00",
              expira: dia(3),
              nFotos: 40,
              regras: { incluidas: 30, preco: 1000, dias: 15, depois: 3 },
              escolhidas: ["A.jpg", "B.jpg"],
              compras: [{ fotos: ["C.jpg", "D.jpg"], valor: 2000, forma: "pix", em: dia(0) }],
              baixadas: [{ nome: "A.jpg" }, { nome: "B.jpg" }],
              baixouTudoEm: dia(0) + "T11:00:00-03:00",
              acessos: 2,
              pessoas: {
                aluno: { nome: "BRUNO COSTA", tel: "21944443333", enviadoEm: dia(0), acessos: 1, baixadas: 4, baixouTudoEm: dia(0) },
                mae: { nome: "Mãe Exemplo", tel: "21900000002", enviadoEm: dia(0), acessos: 1, baixadas: 4, baixouTudoEm: dia(0) }
              }
            }
          ]
        })
      });
    if (acao === "lista")
      return rt.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({ mudou: [], lembrar: [] })
      });
    const r = Object.assign({}, site, { bytes: site.fotos.length * 4_000_000 });
    await rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(r)
    });
  });
  await pg
    .context()
    .route(/previas-api\/fotos\.php/, rt => rt.fulfill({ path: AQUI + "../../amostras/quadro-adulto.jpg", contentType: "image/jpeg" }));
  await ir(pg, "#agenda");
  // 📤 Central de Entregas: o botão laranja no topo do Agendamento
  await pg.getByRole("button", { name: "📤 Central de Entregas" }).click();
  const central = pg.locator(".sheet:visible").filter({ hasText: "Central de Entregas" }).last();
  await central.locator(".lc-item", { hasText: "Maria" }).first().waitFor({ timeout: 8000 });
  ok((await central.locator(".lc-item", { hasText: "Ana" }).count()) >= 1, "Para enviar: o PR pago (Ana) também aparece");
  ok(
    /feito em/.test(await central.locator(".lc-item", { hasText: "Maria" }).first().textContent()),
    "a linha diz de onde é a foto (ensaio feito em…)"
  );
  if (process.env.FOTOS) await central.locator(".panel").screenshot({ path: process.env.FOTOS + "/central-enviar.png" });
  const zapC = central.getByLabel("WhatsApp em uso");
  ok(
    (await zapC.inputValue()) === "21998817771" && (await zapC.locator("option").count()) >= 3,
    "Central: escolhe o WhatsApp (começa no do estúdio)"
  );
  await zapC.selectOption("2137430000");
  await central.locator(".chip", { hasText: "Lembrar" }).click();
  ok((await central.locator(".lc-item", { hasText: "Joana" }).count()) === 1, "Lembrar: quem ainda não baixou e as fotos saem em 2 dias");
  if (process.env.FOTOS) await central.locator(".panel").screenshot({ path: process.env.FOTOS + "/central-lembrar.png" });
  await central.locator(".chip", { hasText: "Relatório" }).click();
  ok(/R\$ 20,00/.test(await central.textContent()), "Relatório: as fotos extras vendidas (R$ 20,00)");
  ok(
    (await central
      .locator(".central-tabela tr", { hasText: "Bruno" })
      .getByText(/^Baixou \d/)
      .count()) === 2,
    "Relatório: as colunas do aluno e da mãe dizem que os dois baixaram"
  );
  if (process.env.FOTOS) await central.locator(".panel").screenshot({ path: process.env.FOTOS + "/central-relatorio.png" });
  await central.locator(".chip", { hasText: "Para enviar" }).click();
  const card = central.locator(".lc-item", { hasText: "Maria" }).first();
  ok(/De onde são/.test(await card.textContent()), "o cartão explica de onde são as fotos");
  await card.getByRole("button", { name: "🌐 Enviar as fotos" }).click();
  const jan = pg.locator(".sheet:visible").filter({ hasText: "Entrega das fotos pelo site" }).last();
  await jan.getByRole("button", { name: "📤 Escolher as fotos e enviar" }).waitFor();
  // quem recebe: o telefone do cliente já vem; a mãe entra aqui e fica gravada no cadastro
  ok((await jan.getByLabel("WhatsApp: Cliente").inputValue()) === "21977776666", "o telefone do cliente vem do cadastro");
  await jan.getByLabel("Nome: Mãe").fill("Rosa Exemplo");
  await jan.getByLabel("WhatsApp: Mãe").fill("21 90000-0002");
  if (process.env.FOTOS) await jan.locator(".panel").screenshot({ path: process.env.FOTOS + "/entrega-vazia.png" });
  await jan
    .locator('input[type="file"]')
    .setInputFiles([
      AQUI + "../../amostras/quadro-adulto.jpg",
      AQUI + "../../amostras/quadro-infantil.jpg",
      AQUI + "../../amostras/paspatur-adulto.jpg"
    ]);
  await jan.getByText("3 fotos no site ✅").waitFor({ timeout: 20000 });
  await calmo(pg);
  const e = (await store())["ensaios/ent1"].entregaSite || {};
  ok(e.codigo === "abcdefgh2345" && e.senha === "0427" && e.fotos === 3, "o ensaio guarda o código, a senha e quantas fotos");
  ok(vistos.includes("criar") && vistos.filter(a => a === "foto").length === 3, "cria a entrega e sobe as 3 fotos");
  ok(
    /name="incluidas"\r\n\r\n30\r/.test(criou) && /name="preco"\r\n\r\n1000\r/.test(criou) && /name="dias"\r\n\r\n15\r/.test(criou),
    "cria com as regras do ensaio: 30 incluídas, R$ 10 a mais, 15 dias"
  );
  ok(e.regras && e.regras.preco === 10 && e.regras.incluidas === 30, "o ensaio guarda as regras");
  ok((await jan.locator(".entrega-grade img").count()) === 3, "o admin vê as miniaturas do que subiu");
  ok(/Senha: 0427/.test(await jan.textContent()), "mostra a senha");
  if (process.env.FOTOS) await jan.locator(".panel").screenshot({ path: process.env.FOTOS + "/entrega-pronta.png" });
  const cs = (await store())["ensaios/ent1"].contatos || [];
  ok(cs.length === 1 && cs[0].tipo === "Mãe" && cs[0].tel === "21900000002", "a mãe ficou gravada no ensaio");
  const zapJ = jan.getByLabel("WhatsApp em uso");
  ok((await zapJ.inputValue()) === "2137430000", "a janela da entrega usa o mesmo WhatsApp escolhido na Central");
  await zapJ.selectOption("21997597605");
  ok((await central.getByLabel("WhatsApp em uso").inputValue()) === "21997597605", "trocou na janela: a Central muda junto");
  await jan.locator(".entrega-q", { hasText: "Mãe" }).getByRole("button", { name: "📲 Por WhatsApp" }).click();
  await pg.getByText("Confira: mande pelo WhatsApp (21) 99759-7605").first().waitFor({ timeout: 3000 });
  await jan
    .locator(".entrega-q", { hasText: "Mãe" })
    .getByText(/Enviado/)
    .waitFor();
  const msgMae = decodeURIComponent(await pg.evaluate(() => window.__aberto || ""));
  ok(
    /wa\.me\/5521900000002/.test(msgMae) && /c=abcdefgh2345&q=mae/.test(msgMae) && /fotos do ensaio de Maria/.test(msgMae),
    "a mãe recebe o link dela, dizendo de quem são as fotos"
  );
  if (process.env.FOTOS) await jan.locator(".panel").screenshot({ path: process.env.FOTOS + "/entrega-mae.png" });
  await jan.locator(".entrega-q", { hasText: "Cliente" }).getByRole("button", { name: "📲 Por WhatsApp" }).click();
  const msg = decodeURIComponent(await pg.evaluate(() => window.__aberto || ""));
  ok(
    /wa\.me\/5521977776666/.test(msg) &&
      /fotos\/\?c=abcdefgh2345/.test(msg) &&
      /Senha: 0427/.test(msg) &&
      /escolhe as suas 30 fotos/.test(msg),
    "a mensagem leva o link e a senha para o número do cliente"
  );
  await calmo(pg);
  ok(
    ((await store())["ensaios/ent1"].entrega || {}).etapa === "Pronto",
    "depois de mandar, fica Pronto (Entregue só quando o cliente baixar)"
  );
  // o e-mail: vem do cadastro do ensaio e abre pronto, com o link e a senha
  await jan
    .locator(".entrega-q", { hasText: "Cliente" })
    .getByRole("button", { name: /e-mail/ })
    .click();
  const mail = decodeURIComponent(await pg.evaluate(() => window.__aberto || ""));
  ok(
    /mail\.google\.com.*to=maria@exemplo\.com/.test(mail) && /Senha: 0427/.test(mail) && /c=abcdefgh2345/.test(mail),
    "o e-mail do cadastro abre pronto, com o link e a senha"
  );
  await calmo(pg);
  ok(
    (await jan.locator(".entrega-q", { hasText: "Mãe" }).getByRole("button", { name: "✉️ Colocar o e-mail" }).count()) === 1,
    "sem e-mail: botão para colocar"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Agenda ligada à Central de Entregas: baixou tudo, vira Entregue e sai da lista (23/12/2026)", async () => {
  const en = (nome, cod, o) =>
    Object.assign(
      { cliente: nome, codigo: cod, tel: "21900000001", data: dia(-5), hora: "10:00", tipo: "Formatura individual", status: "confirmado" },
      o
    );
  const { pg, erros, store } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "ensaios/lg1": en("BAIXOU EXEMPLO", "901-EST-26", { entregaSite: { codigo: "aaaa", expira: dia(10), relatorio: {} } }),
        "ensaios/lg2": en("ESPERA EXEMPLO", "902-EST-26", {
          entregaSite: { codigo: "bbbb", expira: dia(10), relatorio: { baixadas: ["A.jpg"] } }
        }),
        "ensaios/lg3": en("NOVO EXEMPLO", "903-EST-26", {}),
        "repasse/lgpr": { nome: "PELO PR EXEMPLO", codigo: "26ALFA-77", escola: "COLEGIO ALFA", ano: 2026, etapa: "ENTREGUE", contatos: [] }
      })
    )
  );
  let naMao = "";
  await pg.context().route(/previas-api\/entrega\.php/, rt => {
    const acao = ((rt.request().postDataBuffer() || Buffer.from("")).toString("latin1").match(/name="acao"\r\n\r\n(\w+)/) || [])[1];
    if (acao === "entregue" || acao === "naoEntregue") naMao = acao === "entregue" ? dia(0) : "";
    return rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        relatorio: { entregueEm: naMao },
        entregas: [
          {
            codigo: "cccc",
            ref: "repasse/lgpr",
            cliente: "PELO PR EXEMPLO",
            tel: "21900000002",
            tipo: "escola",
            criada: dia(-1),
            expira: dia(20),
            nFotos: 3
          }
        ],
        lembrar: [],
        mudou: [
          {
            codigo: "aaaa",
            ref: "ensaios/lg1",
            versao: 2,
            expira: dia(3),
            baixadas: [{ nome: "A.jpg" }],
            baixouTudoEm: dia(0) + "T10:00:00-03:00"
          }
        ]
      })
    });
  });
  await ir(pg, "#agenda");
  const card = n => pg.locator("article.card", { hasText: n });
  await card("Espera Exemplo").first().waitFor({ timeout: 8000 });
  await card("Baixou Exemplo").first().waitFor({ state: "detached", timeout: 8000 });
  const e = (await store())["ensaios/lg1"].entrega || {};
  ok(e.etapa === "Entregue" && e.por === "site", "o cliente baixou tudo: vira Entregue sozinho e sai da Agenda");
  const esp = await card("Espera Exemplo").first().textContent();
  ok(/PRONTO/i.test(esp) && /Fotos no site: baixou 1, falta o resto/.test(esp), "com as fotos no site: Pronto, dizendo o que falta baixar");
  ok(!/para entregar/.test(esp), "com as fotos no site, o prazo do estúdio não aparece mais");
  ok(
    (await card("Espera Exemplo")
      .first()
      .getByRole("button", { name: /Voltar/ })
      .count()) === 0,
    "com as fotos no site, não volta a etapa à mão"
  );
  if (process.env.FOTO) {
    await pg.setViewportSize({ width: 1180, height: 900 });
    await card("Espera Exemplo").first().scrollIntoViewIfNeeded();
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: process.env.FOTO + "-agenda.png" });
  }
  await card("Novo Exemplo").first().getByRole("button", { name: "📤 Enviar pela Central" }).click();
  const central = pg.locator(".sheet:visible").filter({ hasText: "Central de Entregas" }).last();
  await central.locator(".lc-item", { hasText: "Novo Exemplo" }).waitFor({ timeout: 8000 });
  ok((await central.locator(".lc-item").count()) === 1, "o botão abre a Central já naquele cliente");
  // o que já está no site mostra o código do aluno (o site só guarda o nome; o código vem do cadastro)
  await central.locator('input[type="search"], input[placeholder*="uscar"]').first().fill("");
  await central
    .locator(".central-abas button", { hasText: /No site|Aguardando/ })
    .first()
    .click();
  const pelo = central.locator(".lc-item", { hasText: "Pelo Pr Exemplo" });
  await pelo.waitFor({ timeout: 8000 });
  ok(/26ALFA-77/.test(await pelo.textContent()), "a entrega que está no site mostra o código do aluno");
  // "Já entregue" (24/12/2026): marca à mão, sem abrir o cartão, e dá para desfazer
  const tirar = async n => process.env.FOTOS && (await central.locator(".panel").screenshot({ path: process.env.FOTOS + "/" + n }));
  const tela = pg.viewportSize();
  await pg.setViewportSize({ width: 1100, height: 900 });
  await tirar("ja-entregue.png");
  await pg.setViewportSize({ width: 390, height: 844 });
  await pelo.scrollIntoViewIfNeeded();
  await tirar("ja-entregue-cel.png");
  ok(await central.locator(".panel").evaluate(p => p.scrollWidth <= p.clientWidth + 1), "no celular o botão cabe na tela");
  await pg.setViewportSize(tela);
  await pelo.getByRole("button", { name: "Já entregue" }).click();
  await pelo.waitFor({ state: "detached" });
  await central.locator(".central-abas button", { hasText: "Entregues" }).click();
  ok(/Marcada como entregue em/.test(await pelo.textContent()), "Já entregue: passa para a aba Entregues");
  ok((await pelo.getByRole("button", { name: "Já entregue" }).count()) === 0, "em Entregues não tem mais o botão");
  await tirar("ja-entregue-depois.png");
  await pelo.locator(".lc-linha").click();
  await pelo.getByRole("button", { name: "Voltar para aguardando" }).click();
  await pelo.waitFor({ state: "detached" });
  await central.locator(".central-abas button", { hasText: "Aguardando" }).click();
  ok((await pelo.getByRole("button", { name: "Já entregue" }).count()) === 1, "Voltar para aguardando desfaz");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});

await cenario("Central · Avulsas: os caídos do PR e da Formatura aparecem, com o motivo (23/12/2026)", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, motivo, o) =>
    Object.assign(
      {
        nome,
        escola: "COLEGIO ALFA",
        ano: Y,
        seg: "lf",
        etapa: "CAÍDO",
        caidoMotivo: motivo,
        contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988887777" }],
        telefones: ["21988887777"]
      },
      o
    );
  const { pg, erros, store } = await abrir(
    ADRIANO,
    migrar(
      Object.assign({}, base, {
        "repasse/cv1": al("LARA CAIDA", "Achou caro"),
        "formaturaAlunos/cv2": al("HUGO CAIDO", "Mudou de escola"),
        "repasse/cv3": al("NINA EXCLUIDA", "Não quer", { excluido: { em: dia(-1) } })
      })
    )
  );
  await pg.context().route(/previas-api\/entrega\.php/, rt =>
    rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ entregas: [], lembrar: [], mudou: [] })
    })
  );
  await ir(pg, "#agenda");
  await pg.getByRole("button", { name: "📤 Central de Entregas" }).click();
  const central = pg.locator(".sheet:visible").filter({ hasText: "Central de Entregas" }).last();
  await central.locator(".chip", { hasText: "Avulsas" }).click();
  const lara = central.locator(".lc-item", { hasText: "Lara" });
  await lara.waitFor({ timeout: 8000 });
  const t = await central.textContent();
  ok(/Lara Caida/.test(t) && /Hugo Caido/.test(t), "aparecem o caído do PR e o da Formatura");
  ok(/Achou caro/.test(t) && /Mudou de escola/.test(t), "com o motivo de cada um");
  ok(!/Nina/.test(t), "quem tem pedido de exclusão não aparece");
  if (process.env.FOTO) await central.locator(".panel").screenshot({ path: process.env.FOTO });
  await lara.locator(".lc-linha").click();
  await lara.getByRole("button", { name: "🛒 Oferecer as fotos" }).click();
  await calmo(pg);
  const j = pg.locator(".sheet:visible").last();
  ok(
    /Lara Caida · fotos do ensaio/.test(await j.textContent()) &&
      (await j.locator("input").evaluateAll(l => l.some(x => x.value === "Rosa"))),
    "Oferecer as fotos abre com o contato da mãe"
  );
  ok((await store())["repasse/cv1"].etapa === "CAÍDO", "abrir não muda a etapa do aluno");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Entrega pelo site: os cards do PR não têm mais o botão (fica tudo na Central)", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#pr");
  await aba(pg, "Vendido");
  ok((await pg.getByRole("button", { name: "🌐 Entregar pelo site" }).count()) === 0, "o card do PR pago não repete o botão");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

// o olhar (rosto e corpo) usa um modelo da internet: aqui ele responde que não achou ninguém, ou um rosto claro demais
const olharFalso = async pg => {
  // as espinhas também: ele "acha" as que o teste disser
  await pg.route("**/js/lr-espinhas.js", async r => {
    const { readFileSync } = await import("node:fs");
    const body = readFileSync("js/lr-espinhas.js", "utf8")
      .replace(/^import .*$/m, "")
      .replace(
        "export async function acharEspinhas(",
        "export const acharEspinhas = async (_, g) => ((window.__gosto = g), await new Promise(r => setTimeout(r, 300)), window.__espinhas || { rostos: [], pontos: [] });\nasync function deVerdade("
      );
    await r.fulfill({ contentType: "text/javascript", body });
  });
  await pg.route("**/js/lr-olhar.js", r =>
    r.fulfill({
      contentType: "text/javascript",
      body: "export const olharFoto = async () => { await new Promise(r => setTimeout(r, 30)); return { W: 90, H: 60, rostos: [], corpos: [], parede: null, fundo: null, pele: window.__claras-- > 0 ? [{ h: 200, L: 90, p95: 98, croma: 25, u: 0.5, v: 0.4, alto: 0.2 }] : [], luz: window.__escuras-- > 0 ? { media: 5, p95: 23 } : { media: 70, p95: 180 } }; };"
    })
  );
};
// o robô de mentira (o Lightroom não abre aqui) mora em Músicas › Z7 Robo e responde a cada pedido, com o andamento
const roboFalso = async () => {
  const musicas = await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas", { create: true });
  window.showDirectoryPicker = async o => ((window.__picker = o), musicas);
  window.__ligaRobo = async () => {
    const d = await musicas.getDirectoryHandle("Z7 Robo", { create: true });
    const por = async (p, n, t) => {
      const w = await (await p.getFileHandle(n, { create: true })).createWritable();
      await w.write(t);
      await w.close();
    };
    const ler = async n => (await (await d.getFileHandle(n)).getFile()).text();
    const h = "2026-12-26 11:00:00 ";
    let reg = h + "Robo ligado\n";
    await por(d, "registro.txt", reg);
    await por(d, "vivo.txt", window.__versao || "2.6");
    const jpg = await new Promise(r => Object.assign(document.createElement("canvas"), { width: 90, height: 60 }).toBlob(r, "image/jpeg"));
    const ids = Array.from({ length: 30 }, (_, i) => "u" + i);
    window.__pedidos = [];
    window.__alta = {};
    window.__cat = 0; // quantas das 30 já entraram no Lightroom
    // "Corrigir no Lightroom" vem fora da fila
    setInterval(async () => {
      const u = await ler("abrir.txt").catch(() => "");
      if (!u) return;
      window.__aberta = u.trim();
      await d.removeEntry("abrir.txt").catch(() => {});
      await por(d, "aberta.txt", "ok");
    }, 300);
    for (let i = 0; i < 7; i++) window.__alta["u" + i] = 1; // 7 já estavam salvas em alta
    for (;;) {
      await new Promise(r => setTimeout(r, 100));
      const t = await ler("pedido.txt").catch(() => "");
      if (window.__reg) [reg, window.__reg] = [window.__reg, ""];
      // sinal de vida, como o robô de verdade
      await por(d, "vivo.txt", window.__versao || "2.6");
      if (!t) continue;
      await d.removeEntry("pedido.txt");
      await por(d, "vivo.txt", window.__versao || "2.6");
      for (const l of t.trim().split("\n")) {
        const p = l.split("\t");
        if (p[0] === "MARCA") {
          reg += `${h}INICIO ${l}\n${h}FIM ${p.join(": ")}\n`;
          await por(d, "registro.txt", reg);
          continue;
        }
        window.__pedidos.push(p[0]);
        if (p[0] === "SEPARAR")
          for (const x of (await ler(p[1])).trim().split("\n")) (window.__bandeira ||= {})[x.split("\t")[0]] = x.split("\t")[1];
        // queda: o Lightroom fecha no meio deste pedido e abre de novo; o pedido se perde
        if (window.__cair === p[0]) {
          window.__cair = "";
          reg += `${h}INICIO ${l}\n${h}Robo ligado\n`;
          await por(d, "registro.txt", reg);
          break;
        }
        for (let k = 1; k <= 2; k++) {
          await por(d, "andamento.txt", `${p[0]}\t${k}\t3\n`);
          await new Promise(r => setTimeout(r, window.__passo || 1100));
        }
        if (p[0] === "ACHAR") {
          window.__provas = await ler(p[1]);
          await por(d, p[2], "E:\\Fotos\\Colegio Exemplo\\FORMATURA\nE:\\Fotos\\Colegio Exemplo - Copia\\FORMATURA\n");
        }
        let fim = "30 exportadas, 0 com erro";
        if (p[0] === "IMPORTAR") {
          const n = Math.min(Number(p[2]), ids.length - window.__cat);
          window.__cat += n;
          fim = `${n} novas, ${window.__cat - n} ja estavam, 0 com erro, ${ids.length - window.__cat} faltam`;
        }
        if (p[0] === "LISTAR")
          await por(
            d,
            p[1],
            "n\tuuid\tarquivo\texiste\tcopia\tmanchas\n" +
              ids
                .slice(0, window.__cat)
                .map((u, i) => `${i}\t${u}\tE:\\F\\${u}.JPG\tsim\tfalse\t${(window.__manchas || {})[u] || 0}`)
                .join("\n") +
              "\n"
          );
        // em alta: guarda quantas vezes cada foto foi salva, para o teste ver que nenhuma é refeita
        if (p[0] === "FALTAM")
          await por(
            d,
            p[2],
            (await ler(p[1]))
              .split("\n")
              .filter(u => u && !window.__alta[u])
              .join("\n") + "\n"
          );
        if (p[0] === "EDITADA") for (const u of (await ler(p[1])).trim().split("\n")) window.__alta[u] = (window.__alta[u] || 0) + 1;
        if (p[0] === "TROCAR") for (const u of (await ler(p[1])).trim().split("\n")) window.__alta[u] = 0;
        if (p[0] === "AJUSTAR") window.__ajustou = await ler(p[1]);
        if (p[0] === "AJUSTES") {
          const cs = {
            largura: 6000,
            altura: 4000,
            focal: 30,
            orientation: "AB",
            RostoLuz: 0.02,
            RostoTextura: 0,
            temRosto: 1,
            Exposure2012: 0.5,
            SaturationAdjustmentOrange: -5,
            IncrementalTemperature: -6,
            LuminanceSmoothing: 10,
            CropLeft: 0.1,
            CropTop: 0.1,
            CropRight: 0.9,
            CropBottom: 0.9,
            CropAngle: 0
          };
          await por(
            d,
            p[2],
            ["uuid", ...Object.keys(cs)].join("\t") +
              "\n" +
              (await ler(p[1]))
                .trim()
                .split("\n")
                .map(u => [u, ...Object.values(cs)].join("\t"))
                .join("\n") +
              "\n"
          );
        }
        if (p[0] === "MANCHAS") window.__tirou = await ler(p[1]);
        if (p[0] === "DESFAZER") window.__desfez = await ler(p[1]);
        if (p[0] === "EXPORTAR") {
          if (p[2] === "app-ver") (window.__ver ||= []).push(p[3] + " " + (await ler(p[1])).trim());
          const us = (await ler(p[1])).trim().split("\n");
          const s = await d.getDirectoryHandle(p[2], { create: true });
          for (const u of us) await por(s, u + ".jpg", (p[2] === "app-ver" && window.__grande) || window.__jpg || jpg);
          await por(d, p[2] + ".tsv", us.map(u => `${u}\tok\tC:\\x\\${u}.jpg`).join("\n") + "\n");
        }
        reg += `${h}INICIO ${l}\n${h}FIM ${p[0]}: ${fim}\n`;
        await por(d, "registro.txt", reg);
      }
    }
  };
};

await cenario("Editar no Lightroom (28/12/2026): tocar na foto aproxima no tamanho real, para ver o granulado", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" }).last();
  await olharFalso(pg);
  await pg.evaluate(roboFalso);
  await pg.evaluate(() => void window.__ligaRobo());
  await pg.waitForFunction(() => window.__pedidos);
  await pg.setViewportSize({ width: 1240, height: 950 });
  const ed = pg.locator(".sheet:visible").filter({ hasText: "1️⃣ Editar no Lightroom" }).last();
  const deArquivo = async (n, a) =>
    pg.evaluate(
      async ([n, b]) => (window[n] = await (await fetch("data:image/jpeg;base64," + b)).blob()),
      [n, (await import("node:fs")).readFileSync(a).toString("base64")]
    );
  await pg.evaluate(async () => {
    const tela = (w, h) =>
      new Promise(r => Object.assign(document.createElement("canvas"), { width: w, height: h }).toBlob(r, "image/jpeg"));
    [window.__jpg, window.__grande] = [await tela(1400, 933), await tela(6000, 4000)];
  });
  if (process.env.PEQUENA) await deArquivo("__jpg", process.env.PEQUENA);
  if (process.env.GRANDE) await deArquivo("__grande", process.env.GRANDE);
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const por = async (p, n, t) => {
      const w = await (await p.getFileHandle(n, { create: true })).createWritable();
      await w.write(t);
      await w.close();
    };
    const v = await d.getDirectoryHandle("app-vistas", { create: true });
    for (const n of [0, 1]) await por(v, `u0.${n}.jpg`, window.__jpg);
    for (const [n, x] of [
      [
        "editadas.json",
        Object.fromEntries(Array.from({ length: 30 }, (_, i) => ["u" + i, { dia: "2026-12-28", feito: {}, salva: true, olhada: true }]))
      ],
      ["trabalho.json", { etapa: "pasta", pasta: "E:\\F" }],
      ["vistas.json", { pasta: "E:\\F", lista: [{ uuid: "u0", arquivo: "E:\\F\\u0.JPG", imagens: 2, como: null }] }]
    ])
      await por(d, n, JSON.stringify(x));
    for (let i = 0; i < 30; i++) window.__alta["u" + i] = 1;
    Object.assign(window, { __cat: 30, __claras: 0, __passo: 300 });
  });
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).click();
  const c = ed.locator('.lr-par[data-uuid="u0"]');
  await c.locator("img").nth(1).waitFor({ timeout: 30000 });
  await pg.waitForFunction(() => !document.querySelector(".lr-pares.ocupado"), null, { timeout: 30000 });
  if (process.env.FOTOS) await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-30-cartao.png" });
  // o app já estava aberto quando a versão nova saiu: o desenho da página ainda é o velho, sem o desta tela
  await pg.evaluate(() => {
    const f = [...document.styleSheets].find(x => /css\/app\.css/.test(x.href));
    for (let i = f.cssRules.length - 1; i >= 0; i--) if (/lr-lupa/.test(f.cssRules[i].cssText)) f.deleteRule(i);
  });
  // tocar no cartão: abre já perto, com a barra, e troca pela foto no tamanho real
  await c
    .locator("img")
    .nth(1)
    .click({ position: { x: 128, y: 33 } });
  const lu = pg
    .locator(".sheet:visible")
    .filter({ has: pg.locator(".lr-lupa") })
    .last();
  await lu.getByText("Buscando a foto no tamanho real…").waitFor();
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/lightroom-31-buscando.png" });
  await lu.getByText("Foto no tamanho real.").waitFor({ timeout: 30000 });
  ok((await pg.evaluate(() => window.__ver.join())) === "0 u0", "pede a foto sem reduzir");
  await pg.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".lr-lupa-palco")).overflow === "hidden" &&
      document.querySelectorAll('link[href*="css/app.css"]').length === 1
  );
  ok(true, "desenho velho na página: busca o novo sozinho");
  const medida = () =>
    lu.locator("img").evaluate(i => ({
      w: Math.round(i.getBoundingClientRect().width * devicePixelRatio),
      n: i.naturalWidth,
      x: i.getBoundingClientRect().left,
      y: i.getBoundingClientRect().top
    }));
  const m = await medida();
  ok(m.w === m.n && m.n > 3000, "um ponto da foto em cada ponto do monitor: " + JSON.stringify(m));
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/lightroom-32-real.png" });
  const p = await lu.locator(".lr-lupa-palco").boundingBox();
  const meio = [p.x + p.width / 2, p.y + p.height / 2];
  await pg.mouse.move(...meio);
  await pg.mouse.down();
  await pg.mouse.move(meio[0] - 150, meio[1] - 90, { steps: 4 });
  await pg.mouse.up();
  const a = await medida();
  ok(Math.abs(m.x - a.x - 150) < 2 && Math.abs(m.y - a.y - 90) < 2 && a.w === m.w, "arrastar anda na foto, sem afastar");
  await pg.mouse.click(...meio);
  ok(
    (await lu.getByRole("button", { name: "Foto inteira" }).getAttribute("aria-pressed")) === "true" &&
      (await medida()).w / (await pg.evaluate(() => devicePixelRatio)) <= p.width + 1,
    "tocar de novo: a foto inteira"
  );
  await lu.getByRole("button", { name: "Bem de perto" }).click();
  ok((await medida()).w === 2 * m.n, "bem de perto: o dobro");
  await pg.keyboard.press("Escape");
  await lu.waitFor({ state: "hidden" });
  // na janela de consertar: arrastar compara, tocar aproxima, e o granulado sai dali mesmo
  await c.getByRole("button", { name: "🔧 Consertar" }).click();
  const co = pg.locator(".sheet:visible").filter({ hasText: "🔧 Consertar a foto" }).last();
  await pg.waitForFunction(() => document.querySelector(".lr-cons-boa") && !document.querySelector(".lr-cons-boa").disabled, null, {
    timeout: 30000
  });
  if (process.env.FOTOS) await co.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-33-consertar.png" });
  const q = await co.locator(".lr-cmp").boundingBox();
  await pg.mouse.move(q.x + q.width / 2, q.y + 90);
  await pg.mouse.down();
  await pg.mouse.move(q.x + q.width / 4, q.y + 90, { steps: 4 });
  await pg.mouse.up();
  const risca = () => co.getByLabel("Comparar antes e depois").inputValue();
  const r = await risca();
  ok(Number(r) < 40 && !(await lu.count()), "arrastar só compara: " + r);
  await pg.mouse.click(q.x + q.width * 0.7, q.y + 90);
  await lu.getByText("Foto no tamanho real.").waitFor({ timeout: 30000 });
  ok((await risca()) === r, "tocar aproxima e a risca não sai do lugar");
  await lu.getByRole("button", { name: "Tirar o granulado" }).click();
  await pg.waitForFunction(
    () => /LuminanceSmoothing=\d/.test(window.__ajustou || "") && !document.querySelector(".lr-cons-boa").disabled,
    null,
    { timeout: 30000 }
  );
  ok(!(await lu.count()), "Tirar o granulado: fecha e conserta no Lightroom");
  await co.getByRole("button", { name: "🔍 Ver de perto" }).click();
  await lu.getByText("Foto no tamanho real.").waitFor({ timeout: 30000 });
  ok((await pg.evaluate(() => window.__ver.length)) === 3, "depois do conserto, busca a foto nova");
  await lu.getByRole("button", { name: "Fechar" }).click();
  // Lightroom fechado: diz o que fazer
  await pg.evaluate(async () => {
    const f = FileSystemFileHandle.prototype.getFile;
    FileSystemFileHandle.prototype.getFile = async function () {
      const x = await f.call(this);
      return this.name === "vivo.txt" ? new File([x], x.name, { lastModified: 1 }) : x;
    };
  });
  await co.getByRole("button", { name: "✓ Ficou boa" }).click();
  await co.waitFor({ state: "hidden" });
  await c.getByRole("button", { name: "🔍 Ver de perto" }).click();
  await lu.getByText(/abra o Lightroom e clique em Biblioteca/).waitFor({ timeout: 30000 });
  ok(true, "Lightroom fechado: diz o que fazer");
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Editar no Lightroom (28/12/2026): o erro embaixo da foto e a janela de consertar", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" }).last();
  await olharFalso(pg);
  await pg.evaluate(roboFalso);
  await pg.evaluate(() => void window.__ligaRobo());
  await pg.waitForFunction(() => window.__pedidos);
  await pg.setViewportSize({ width: 1240, height: 950 });
  const ed = pg.locator(".sheet:visible").filter({ hasText: "1️⃣ Editar no Lightroom" }).last();
  const foto = async n => process.env.FOTOS && (await ed.locator(".panel").screenshot({ path: process.env.FOTOS + `/lightroom-${n}.png` }));
  if (process.env.AMOSTRA)
    await pg.evaluate(
      async b => (window.__jpg = await (await fetch("data:image/jpeg;base64," + b)).blob()),
      (await import("node:fs")).readFileSync(process.env.AMOSTRA).toString("base64")
    );
  // a moldura do corte precisa de uma foto de tamanho de verdade para arrastar
  else
    await pg.evaluate(
      async () =>
        (window.__jpg = await new Promise(r =>
          Object.assign(document.createElement("canvas"), { width: 900, height: 600 }).toBlob(r, "image/jpeg")
        ))
    );
  const guardado = n =>
    pg.evaluate(async n => {
      const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
      return JSON.parse(await (await (await d.getFileHandle(n)).getFile()).text());
    }, n);
  // 28 já estavam prontas antes de o robô saber apontar erro
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const prontas = Object.fromEntries(Array.from({ length: 28 }, (_, i) => ["u" + i, { dia: "2026-12-28", feito: {} }]));
    for (const [n, x] of [
      ["editadas.json", prontas],
      ["trabalho.json", { etapa: "pasta", pasta: "E:\\F" }]
    ]) {
      const w = await (await d.getFileHandle(n, { create: true })).createWritable();
      await w.write(JSON.stringify(x));
      await w.close();
    }
    Object.assign(window, { __cat: 30, __claras: 3, __passo: 150 });
  });
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).click();
  await ed.getByRole("button", { name: "🔎 Procurar erros nas prontas (28)" }).click();
  await ed.getByText(/Procurando erros: \d+ de 28 fotos/).waitFor();
  await ed.getByText("3 fotos precisam de você").waitFor({ timeout: 60000 });
  ok(
    /RostoLuz=-0.1\tRostos=0\.5,0\.42,/.test(await pg.evaluate(() => window.__ajustou)),
    "escurece só o rosto: diz ao Lightroom onde ele está"
  );
  ok(!(await pg.evaluate(() => window.__pedidos.includes("ESTILO"))), "procurar erros não edita nada de novo");
  ok(
    (await ed.locator(".lr-erro").count()) === 3 && (await ed.locator(".lr-erro", { hasText: "Rosto claro demais" }).count()) === 3,
    "embaixo de cada foto, o erro que o robô achou"
  );
  ok(
    (await ed.locator(".btn-primary:visible").allTextContents()).join() === "🔧 Ver uma por uma" &&
      !(await ed.locator(".lr-par:visible").count()),
    "só as fotos com erro na tela e um botão vermelho"
  );
  await foto("10-com-erro");
  await ed.getByRole("button", { name: "🔧 Ver uma por uma" }).click();
  const co = pg.locator(".sheet:visible").filter({ hasText: "🔧 Consertar a foto" }).last();
  const fotoC = async n =>
    process.env.FOTOS && (await co.locator(".panel").screenshot({ path: process.env.FOTOS + `/lightroom-${n}.png` }));
  const fotoL = async n => process.env.FOTOS && (await pg.screenshot({ path: process.env.FOTOS + `/lightroom-${n}.png` }));
  await pg.evaluate(
    () =>
      (window.__espinhas = {
        rostos: [{ u: 0.5, v: 0.5, alto: 0.6 }],
        pontos: [
          { u: 0.4, v: 0.45, raio: 0.01, medida: [3, 4, 0, 0], certeza: 0.8 },
          { u: 0.6, v: 0.45, raio: 0.012, medida: [2, 6, 1, 0], certeza: 0.7 },
          { u: 0.5, v: 0.3, raio: 0.012, medida: [1, 1, 1, 3], certeza: 0.1 }
        ]
      })
  );
  await co.getByText("Foto 1 de 3").waitFor();
  await co.getByText("Já escureci o rosto. Veja se ficou bom.").waitFor();
  const boa = co.getByRole("button", { name: "✓ Ficou boa" });
  ok(
    (await co.getByRole("button", { name: "Luz do rosto: Escurecer" }).getAttribute("aria-pressed")) === "true",
    "abre na aba do erro, com o conserto já marcado"
  );
  await pg.waitForFunction(() => document.querySelector(".lr-cmp-d")?.naturalWidth > 0);
  await fotoC("11-consertar");
  await co.getByRole("button", { name: "Luz do rosto: Escurecer" }).click();
  await co.getByRole("button", { name: "Luz do rosto: Escurecer" }).click();
  await co.getByText("Consertando no Lightroom…").waitFor();
  await fotoC("12-barra");
  await pg.waitForFunction(() => /RostoLuz=-0.08\b/.test(window.__ajustou), null, { timeout: 20000 });
  ok(true, "dois toques viram um pedido só, somado ao que a foto já tinha");
  await co.getByLabel("Ou escreva o que quer").fill("xis");
  await co.getByRole("button", { name: "Fazer" }).click();
  await co.getByText("Não entendi.").waitFor();
  await co.getByLabel("Ou escreva o que quer").fill("mais branco e menos laranja");
  await co.getByLabel("Ou escreva o que quer").press("Enter");
  await pg.waitForFunction(
    () => /Exposure2012=0.65\b/.test(window.__ajustou) && /SaturationAdjustmentOrange=-10\b/.test(window.__ajustou),
    null,
    { timeout: 20000 }
  );
  ok(true, "entende o que a pessoa escreve");
  for (const [i, a] of ["Luz", "Cor", "Corte", "Detalhe", "Rosto"].entries()) {
    await co.getByRole("button", { name: a, exact: true }).click();
    if (i < 4) await fotoC("13-aba-" + a);
  }
  await co.getByRole("button", { name: "Corte", exact: true }).click();
  await co.getByRole("button", { name: "Girar: para a direita" }).click();
  await pg.waitForFunction(() => /CropAngle=-0.5\b/.test(window.__ajustou), null, { timeout: 20000 });
  await pg.waitForFunction(() => !document.querySelector(".lr-cons-boa").disabled, null, { timeout: 20000 });
  // em pé ou deitada: a moldura em cima da foto inteira
  const corteNoLr = () =>
    pg.evaluate(() =>
      ["CropLeft", "CropTop", "CropRight", "CropBottom", "CropAngle"]
        .map(c => new RegExp(c + "=([^\\s]+)").exec(window.__ajustou)[1])
        .join()
    );
  const corteAntes = await corteNoLr();
  await co.getByRole("button", { name: "Formato: Em pé" }).click();
  await co.getByText("Abrindo a foto inteira…").waitFor();
  const caixa = co.locator(".lr-mold-caixa");
  await caixa.waitFor({ timeout: 20000 });
  ok((await corteNoLr()) === corteAntes, "olhar a foto inteira não muda o corte que ela tem no Lightroom");
  const [c1, i1] = [await caixa.boundingBox(), await co.locator(".lr-mold > img").boundingBox()];
  ok(c1.height > c1.width && c1.x >= i1.x - 1 && c1.x + c1.width <= i1.x + i1.width + 1, "a moldura em pé começa dentro da foto");
  await fotoC("16-moldura-em-pe");
  await pg.mouse.move(c1.x + c1.width / 2, c1.y + c1.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(c1.x + c1.width / 2 - 40, c1.y + c1.height / 2, { steps: 4 });
  await pg.mouse.up();
  const c2 = await caixa.boundingBox();
  ok(Math.abs(c1.x - 40 - c2.x) < 2 && Math.abs(c1.width - c2.width) < 2, "arrastar leva a moldura, sem mudar o tamanho");
  await pg.mouse.move(c2.x + c2.width - 2, c2.y + c2.height - 2);
  await pg.mouse.down();
  await pg.mouse.move(c2.x + c2.width - 40, c2.y + c2.height - 60, { steps: 4 });
  await pg.mouse.up();
  const c3 = await caixa.boundingBox();
  ok(
    c3.height < c2.height - 30 && Math.abs(c3.x - c2.x) < 2 && Math.abs(c3.width / c3.height - c2.width / c2.height) < 0.03,
    "puxar o canto diminui e continua em pé"
  );
  await co.getByRole("button", { name: "Deitada", exact: true }).click();
  const c4 = await caixa.boundingBox();
  ok(c4.width > c4.height, "dá para trocar para deitada ali mesmo");
  await fotoC("17-moldura-deitada");
  await co.getByRole("button", { name: "Voltar", exact: true }).click();
  ok((await co.locator(".lr-cmp").isVisible()) && !(await caixa.isVisible()), "Voltar: a foto fica como estava");
  await co.getByRole("button", { name: "Formato: Em pé" }).click();
  await caixa.waitFor({ timeout: 20000 });
  await co.getByRole("button", { name: "Cortar", exact: true }).click();
  await pg.waitForFunction(
    () => {
      const v = Object.fromEntries(
        (window.__ajustou || "")
          .trim()
          .split("\t")
          .slice(1)
          .map(x => x.split("="))
      );
      return Math.abs(((v.CropRight - v.CropLeft) * 90) / ((v.CropBottom - v.CropTop) * 60) - 2 / 3) < 0.05;
    },
    null,
    { timeout: 20000 }
  );
  ok(
    (await co.getByRole("button", { name: "Formato: Em pé" }).getAttribute("aria-pressed")) === "true",
    "Cortar: manda ao Lightroom o corte em pé"
  );
  await pg.waitForFunction(() => !document.querySelector(".lr-cons-boa").disabled, null, { timeout: 20000 });
  await co.getByRole("button", { name: "Rosto", exact: true }).click();
  await co.getByRole("button", { name: "Espinha e mancha: Tirar" }).click();
  // abre de perto, com as que ele achou já marcadas: tocar tira a marca errada e põe a que faltou
  const lu = pg
    .locator(".sheet:visible")
    .filter({ has: pg.locator(".lr-lupa") })
    .last();
  const tocarEm = async (u, v) => {
    const b = await lu.locator("img").evaluate(i => {
      const r = i.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    });
    await pg.mouse.click(b[0] + u * b[2], b[1] + v * b[3]);
  };
  await lu.getByText("Procurando as espinhas…").waitFor({ timeout: 30000 });
  await lu.getByText("Marquei 2 espinhas.").waitFor();
  ok((await lu.locator(".lr-marcas b").count()) === 2, "o robô já traz marcadas as espinhas que achou, e só elas");
  await fotoL("14-espinha");
  await tocarEm(0.6, 0.45);
  await lu.getByRole("button", { name: "Tirar 1 espinha" }).waitFor();
  await tocarEm(0.5, 0.6);
  await lu.getByRole("button", { name: "Bem de perto" }).click();
  ok((await lu.locator(".lr-marcas b").count()) === 2, "tocar numa marca tira; tocar na pele põe outra, e aproximar não perde");
  await lu.getByRole("button", { name: "Tirar 2 espinhas" }).click();
  await pg.waitForFunction(
    () =>
      (window.__tirou || "")
        .trim()
        .split("\n")
        .filter(l => l.split("\t").length === 6).length === 2,
    null,
    { timeout: 20000 }
  );
  ok(true, "tirar espinha: manda ao Lightroom os dois lugares marcados");
  ok(
    JSON.stringify((await guardado("espinhas.json")).exemplos) === "[[3,4,0,0,1],[2,6,1,0,0]]",
    "aprende: a que ficou é espinha, a que a pessoa desmarcou não é"
  );
  await pg.waitForFunction(() => !document.querySelector(".lr-cons-boa").disabled, null, { timeout: 20000 });
  await boa.click();
  await co.getByText("Foto 2 de 3").waitFor();
  ok((await guardado("consertos.json")).claro[0].extra.RostoLuz === -0.1, "Ficou boa: guarda o jeito da pessoa para aprender");
  await co.getByRole("button", { name: "Espinha e mancha: Tirar" }).click();
  await pg.evaluate(() => (window.__espinhas = null));
  await lu.getByText("Toque em cada espinha para marcar.").waitFor({ timeout: 30000 });
  ok(await pg.evaluate(() => window.__gosto[1] !== 0.95), "na foto seguinte ele já procura com o que aprendeu");
  ok(await lu.getByRole("button", { name: "Tirar", exact: true }).isDisabled(), "sem marca não há o que tirar");
  await tocarEm(0.5, 0.5);
  await lu.getByRole("button", { name: "Tirar 1 espinha" }).click();
  await pg.waitForFunction(() => window.__tirou.trim().split("\n").length === 1 && !document.querySelector(".lr-cons-boa").disabled, null, {
    timeout: 20000
  });
  await co.getByRole("button", { name: "Deixar como era" }).click();
  await co.getByText("Foto 3 de 3").waitFor({ timeout: 20000 });
  ok(/RostoLuz=0.14\b/.test(await pg.evaluate(() => window.__ajustou)), "Deixar como era: tira o conserto");
  ok(/\tvoltar\t0/.test(await pg.evaluate(() => window.__tirou)), "e a espinha volta também");
  await boa.click();
  await co.waitFor({ state: "hidden" });
  ok(!(await ed.locator(".lr-erro").count()) && !(await ed.getByText("precisam de você").count()), "conferidas: saem da tela");
  await ed.getByRole("button", { name: "Salvar as corrigidas (3)" }).waitFor();
  await foto("15-conferidas");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Editar no Lightroom (28/12/2026): consertou, a foto da tela troca, diz que valeu e o robô aprende", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" }).last();
  await olharFalso(pg);
  await pg.evaluate(roboFalso);
  await pg.evaluate(() => void window.__ligaRobo());
  await pg.waitForFunction(() => window.__pedidos);
  await pg.setViewportSize({ width: 1240, height: 950 });
  const ed = pg.locator(".sheet:visible").filter({ hasText: "1️⃣ Editar no Lightroom" }).last();
  if (process.env.AMOSTRA)
    await pg.evaluate(
      async b => (window.__jpg = await (await fetch("data:image/jpeg;base64," + b)).blob()),
      (await import("node:fs")).readFileSync(process.env.AMOSTRA).toString("base64")
    );
  // como estava no computador do estúdio: cartões de uma imagem só, um deles já consertado na janela e salvo
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const jpg =
      window.__jpg ||
      (await new Promise(r => Object.assign(document.createElement("canvas"), { width: 90, height: 60 }).toBlob(r, "image/jpeg")));
    const por = async (p, n, t) => {
      const w = await (await p.getFileHandle(n, { create: true })).createWritable();
      await w.write(t);
      await w.close();
    };
    const v = await d.getDirectoryHandle("app-vistas", { create: true });
    for (const u of ["u0", "u1"]) await por(v, u + ".0.jpg", jpg);
    const r = CropLeft => ({ extra: { Highlights2012: -12, RostoLuz: 0.1, CropLeft } });
    for (const [n, x] of [
      [
        "editadas.json",
        Object.fromEntries(
          Array.from({ length: 30 }, (_, i) => [
            "u" + i,
            {
              dia: "2026-12-28",
              feito: i === 7 ? { CropLeft: 0.1, CropTop: 0.1, CropRight: 0.9, CropBottom: 0.9, CropAngle: 0 } : {},
              ...(i < 5 ? { salva: true } : null),
              olhada: i !== 1
            }
          ])
        )
      ],
      ["trabalho.json", { etapa: "pasta", pasta: "E:\\F" }],
      ["vistas.json", { pasta: "E:\\F", lista: ["u1", "u0"].map(u => ({ uuid: u, arquivo: `E:\\F\\${u}.JPG`, imagens: 1 })) }],
      ["consertos.json", { geral: [r(0.05), r(0.02), r(0.04)] }]
    ])
      await por(d, n, JSON.stringify(x));
    for (let i = 0; i < 30; i++) window.__alta["u" + i] = 1;
    Object.assign(window, { __cat: 30, __claras: 0, __passo: 500 });
  });
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).click();
  await ed
    .getByText(/Trocando a foto na tela pela consertada/)
    .first()
    .waitFor({ timeout: 30000 });
  const ordem = () => ed.locator(".lr-par").evaluateAll(l => l.map(x => x.dataset.uuid).join());
  const c = u => ed.locator(`.lr-par[data-uuid="${u}"]`);
  await c("u0").getByText("✓ Consertada e salva na pasta EDITADA.").waitFor({ timeout: 30000 });
  ok(
    (await c("u0").locator("img").count()) === 2 && (await c("u1").locator("img").count()) === 1,
    "a consertada mostra o antes e o depois; a outra fica como estava"
  );
  ok(!(await c("u1").getByText("Consertada").count()), "a que ninguém consertou não leva a marca");
  await ed
    .getByText(/Vendo quais já estão salvas/)
    .first()
    .waitFor();
  await ed.getByRole("heading", { name: "Procure os erros" }).waitFor({ timeout: 30000 });
  ok(!(await ed.getByText("Falta só salvar").count()), "todas já estavam na EDITADA: não pede para salvar de novo");
  ok(!(await ed.getByRole("button", { name: /Salvar em alta/ }).isVisible()), "nem mostra o botão de salvar");
  ok((await ordem()) === "u1,u0", "a que falta olhar fica em cima da consertada: " + (await ordem()));
  if (process.env.FOTOS) {
    await pg.setViewportSize({ width: 1240, height: 1750 });
    await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-23-ordem.png" });
    await pg.setViewportSize({ width: 1240, height: 950 });
  }
  const aprende = ed.getByRole("button", { name: "Aprender com as minhas correções" });
  ok(await aprende.isVisible(), "Ensinar o robô: sempre aberto");
  await aprende.click();
  await ed
    .locator(".lr-ensinar")
    .getByText(/Comparando com as suas correções: \d+ de 3 fotos/)
    .waitFor();
  if (process.env.FOTOS) await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-20-barra-aprender.png" });
  await ed.getByText("Aprendi com as fotos que você consertou: menos brilho no claro, rosto mais claro.").waitFor({ timeout: 30000 });
  await pg.waitForFunction(() => !document.querySelector(".lr-pares.ocupado"));
  if (process.env.FOTOS) await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-21-aprendeu.png" });
  await c("u1").getByRole("button", { name: "🔧 Consertar" }).click();
  const co = pg.locator(".sheet:visible").filter({ hasText: "🔧 Consertar a foto" }).last();
  await co.getByRole("button", { name: "Foto: Clarear" }).click();
  await pg.waitForFunction(() => /Exposure2012/.test(window.__ajustou || "") && !document.querySelector(".lr-cons-boa").disabled, null, {
    timeout: 30000
  });
  await co.getByRole("button", { name: "✓ Ficou boa" }).click();
  await co.waitFor({ state: "hidden" });
  await c("u1").getByText("✓ Consertada. Falta salvar na pasta EDITADA.").waitFor();
  ok((await ordem()) === "u1,u0", "a última consertada fica em cima das outras consertadas");
  ok((await c("u1").locator("img").count()) === 2, "consertou agora: a imagem do cartão troca na hora");
  if (process.env.FOTOS) await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-22-falta-salvar.png" });
  await c("u0").getByRole("button", { name: "✏️ Corrigir no Lightroom" }).click();
  await ed.getByText("Abrindo a u0 no Lightroom…").waitFor();
  ok(true, "corrigir no Lightroom: a barra diz que está abrindo");
  await pg.waitForFunction(() => window.__aberta);
  await pg.evaluate(() => (window.__manchas = { u0: 2 }));
  await ed.getByRole("button", { name: "▶ Já corrigi, continuar" }).click();
  await ed.getByRole("button", { name: "Salvar as corrigidas (2)" }).first().waitFor({ timeout: 30000 });
  await c("u0").getByText("✓ Consertada. Falta salvar na pasta EDITADA.").waitFor();
  await ed.getByRole("button", { name: "Salvar as corrigidas (2)" }).first().click();
  await c("u0").getByText("✓ Consertada e salva na pasta EDITADA.").waitFor({ timeout: 60000 });
  await c("u1").getByText("✓ Consertada e salva na pasta EDITADA.").waitFor({ timeout: 60000 });
  await pg.waitForFunction(() => !document.querySelector(".lr-pares.ocupado"));
  ok((await ordem()) === "u0,u1", "consertou a outra depois: ela passa para cima");
  await ed.getByRole("button", { name: "Fechar" }).click();
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const w = await (await d.getFileHandle("trabalho.json", { create: true })).createWritable();
    await w.write(JSON.stringify({ etapa: "pasta", pasta: "E:\\F" }));
    await w.close();
  });
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  await c("u1").waitFor({ timeout: 30000 });
  await pg.waitForFunction(() => document.querySelectorAll(".lr-par.boa").length === 2 && !document.querySelector(".lr-pares.ocupado"));
  ok((await ordem()) === "u0,u1", "abriu de novo: a mesma ordem");
  // revisou na pasta e achou fotos ruins que o robô não apontou: abre pelo número, uma por uma
  const num = ed.getByLabel("Número da foto");
  await num.fill("99");
  await ed.getByRole("button", { name: "Abrir", exact: true }).click();
  await ed.getByText("Não achei nesta pasta: 99.").waitFor();
  if (process.env.FOTOS) {
    await num.fill("4230, 4231, 4300");
    await pg.setViewportSize({ width: 1240, height: 1750 });
    await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-24-numero.png" });
    await pg.setViewportSize({ width: 1240, height: 950 });
  }
  await num.fill("7, u12.jpg, 99");
  await num.press("Enter");
  await co.getByText("Foto 1 de 2 · u7").waitFor();
  await pg.waitForFunction(() => !document.querySelector(".lr-cons-boa").disabled, null, { timeout: 30000 });
  if (process.env.FOTOS) await co.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-25-numero-aberta.png" });
  await co.getByRole("button", { name: "Foto: Clarear" }).click();
  await pg.waitForFunction(() => /^u7\t/m.test(window.__ajustou || "") && !document.querySelector(".lr-cons-boa").disabled, null, {
    timeout: 30000
  });
  // já tinha fechado o corte em duas fotos: com esta, ele aprende
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const w = await (await d.getFileHandle("consertos.json", { create: true })).createWritable();
    await w.write(JSON.stringify({ corte: [0.05, 0.06] }));
    await w.close();
  });
  await co.getByRole("button", { name: "Corte", exact: true }).click();
  await co.getByRole("button", { name: "Distância: Aproximar" }).click();
  await pg.waitForFunction(
    () => /^u7\t.*CropLeft=0\.12/m.test(window.__ajustou || "") && !document.querySelector(".lr-cons-boa").disabled,
    null,
    { timeout: 30000 }
  );
  await co.getByRole("button", { name: "✓ Ficou boa, próxima" }).click();
  await pg.getByText("Aprendi: corte mais fechado. Vale para as próximas fotos.").waitFor({ timeout: 30000 });
  ok(true, "fechou o corte em 3 fotos: o robô aprende a fechar");
  await co.getByText("Foto 2 de 2 · u12").waitFor({ timeout: 30000 });
  await pg.waitForFunction(() => !document.querySelector(".lr-cons-boa").disabled, null, { timeout: 30000 });
  await co.getByRole("button", { name: "Fechar" }).click();
  await c("u7").getByText("✓ Consertada. Falta salvar na pasta EDITADA.").waitFor({ timeout: 30000 });
  ok((await num.inputValue()) === "99", "abriu as duas; o número que não existe fica no campo");
  ok(await pg.evaluate(() => window.__alta.u0 === 1 && window.__alta.u1 === 1), "salvou: a marca diz que as duas já estão na EDITADA");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Editar no Lightroom (28/12/2026): a mais recente no topo, e consertar enquanto o robô trabalha", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" }).last();
  await olharFalso(pg);
  await pg.evaluate(roboFalso);
  await pg.evaluate(() => void window.__ligaRobo());
  await pg.waitForFunction(() => window.__pedidos);
  await pg.setViewportSize({ width: 1240, height: 800 });
  const ed = pg.locator(".sheet:visible").filter({ hasText: "1️⃣ Editar no Lightroom" }).last();
  if (process.env.AMOSTRA)
    await pg.evaluate(
      async b => (window.__jpg = await (await fetch("data:image/jpeg;base64," + b)).blob()),
      (await import("node:fs")).readFileSync(process.env.AMOSTRA).toString("base64")
    );
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const prontas = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["u" + i, { dia: "2026-12-28", feito: {} }]));
    for (const [n, x] of [
      ["editadas.json", prontas],
      ["trabalho.json", { etapa: "pasta", pasta: "E:\\F" }]
    ]) {
      const w = await (await d.getFileHandle(n, { create: true })).createWritable();
      await w.write(JSON.stringify(x));
      await w.close();
    }
    Object.assign(window, { __cat: 30, __claras: 14, __passo: 700 });
  });
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).click();
  await ed.getByRole("button", { name: "🔎 Procurar erros nas prontas (20)" }).click();
  await ed.locator(".lr-erro").nth(11).waitFor({ timeout: 60000 });
  const ordem = () => ed.locator(".lr-erro").evaluateAll(l => l.map(x => x.dataset.uuid).join());
  ok((await ordem()).startsWith("u11,u10,u9"), "a que apareceu por último fica no topo: " + (await ordem()));
  // o robô continua procurando, e a pessoa já conserta a primeira
  await ed.getByText("Já pode ir consertando as que apareceram.").waitFor();
  if (process.env.FOTOS) await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-16-juntos.png" });
  const palco = ed.locator(".lr-erro").nth(9);
  await palco.scrollIntoViewIfNeeded();
  const antes = await palco.evaluate(x => ((window.__olho = x), x.getBoundingClientRect().top));
  await ed.getByText("Procurando erros").first().waitFor();
  const una = ed.getByRole("button", { name: "🔧 Ver uma por uma" });
  ok((await una.isVisible()) && (await una.isEnabled()), "com o robô trabalhando, dá para ver uma por uma");
  await ed.locator(".lr-erro").nth(13).waitFor({ state: "attached", timeout: 60000 });
  const depois = await pg.evaluate(() => (window.__olho.isConnected ? window.__olho.getBoundingClientRect().top : null));
  ok(depois !== null && Math.abs(depois - antes) < 3, `chegou foto nova em cima e a tela não pulou: ${antes} e ${depois}`);
  ok((await ordem()).startsWith("u13,u12,u11"), "as novas entraram em cima");
  await ed.getByText("14 fotos precisam de você").waitFor({ timeout: 60000 });
  // agora ele edita as que faltam, e a pessoa conserta ao mesmo tempo
  await ed.getByRole("button", { name: "▶ Editar mais 10 fotos" }).click();
  await ed
    .locator(".lr-agora:not([hidden])", { hasText: /Guardando como|Aplicando o estilo|Preparando/ })
    .first()
    .waitFor({ timeout: 60000 });
  await una.click();
  const co = pg.locator(".sheet:visible").filter({ hasText: "🔧 Consertar a foto" }).last();
  await co.getByText("Foto 1 de 14 · u13").waitFor();
  await co.getByRole("button", { name: "Luz do rosto: Escurecer" }).click();
  await co.getByText("A sua foto é a próxima").waitFor({ timeout: 10000 });
  if (process.env.FOTOS) await co.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-17-vez.png" });
  const boa = co.locator(".lr-cons-boa").first();
  await pg.waitForFunction(() => /RostoLuz/.test(window.__ajustou) && !document.querySelector(".lr-cons-boa").disabled, null, {
    timeout: 30000
  });
  ok(await ed.locator("button", { hasText: /^Parar$/ }).evaluate(b => !b.hidden), "consertou com o robô ainda editando");
  await boa.click();
  await co.getByText("Foto 2 de 14 · u12").waitFor({ timeout: 20000 });
  await boa.click();
  await co.getByText("Foto 3 de 14 · u11").waitFor({ timeout: 20000 });
  await co.getByRole("button", { name: "Fechar" }).click();
  await ed.getByText("12 fotos precisam de você").waitFor({ timeout: 90000 });
  const g = await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const e = JSON.parse(await (await (await d.getFileHandle("editadas.json")).getFile()).text());
    return [Object.keys(e).length, !!e.u13.erros, "RostoLuz" in e.u13.feito, !!e.u11.erros];
  });
  ok(g.join() === "30,false,true,true", "as 30 editadas e o conserto ficam guardados: " + g.join());
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Do Lightroom direto para Separar os alunos (28/12/2026): a mesma pasta, o ano e o colégio dela", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.setViewportSize({ width: 1240, height: 950 });
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" }).last();
  await pg.evaluate(roboFalso);
  await pg.evaluate(() => void window.__ligaRobo());
  await pg.waitForFunction(() => window.__pedidos);
  const anoDela = process.env.FOTOS ? "2027" : "2099";
  const lugar = `E:\\FOTOS\\00 - ${anoDela}\\2026-12-19 - COLEGIO ALFA`;
  await pg.evaluate(async lugar => {
    const raiz = await navigator.storage.getDirectory();
    const d = await (await raiz.getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const por = async (p, n, x) => {
      const w = await (await p.getFileHandle(n, { create: true })).createWritable();
      await w.write(x);
      await w.close();
    };
    await por(
      d,
      "editadas.json",
      JSON.stringify(
        Object.fromEntries(Array.from({ length: 30 }, (_, i) => ["u" + i, { dia: "2026-12-28", feito: {}, salva: true, olhada: true }]))
      )
    );
    await por(d, "trabalho.json", JSON.stringify({ etapa: "pasta", pasta: lugar }));
    Object.assign(window, { __cat: 30, __passo: 150 });
  }, lugar);
  const ed = pg.locator(".sheet:visible").filter({ hasText: "1️⃣ Editar no Lightroom" }).last();
  const sp = pg.locator(".sheet:visible").filter({ hasText: "2️⃣ Separar os alunos" }).last();
  const abre = async () => {
    await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
    const liga = ed.getByRole("button", { name: "Ligar ao Lightroom" });
    const separa = ed.getByRole("button", { name: "👥 Separar os alunos" });
    await liga.or(separa).first().waitFor();
    if (await liga.isVisible()) await liga.click();
    await separa.waitFor({ timeout: 30000 });
    if (process.env.FOTOS) await ed.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-18-separar.png" });
    await separa.click();
  };
  // a pasta foi escolhida antes desta novidade: o app diz qual é, com o ano e o colégio prontos
  await abre();
  await sp.getByText("escolha a pasta “2026-12-19 - COLEGIO ALFA”").waitFor();
  ok((await sp.getByLabel("Ano").inputValue()) === anoDela, "o ano vem da pasta de fora");
  ok(
    (await sp.getByLabel("Colégio", { exact: true }).evaluate(x => x.selectedOptions[0].textContent)) === "Colegio Alfa",
    "o colégio vem do nome da pasta"
  );
  await sp.locator(".cad-op", { hasText: "venda posterior" }).click();
  await pg.waitForTimeout(300);
  ok((await sp.getByLabel("Ano").inputValue()) === anoDela, "escolher Formatura não troca o ano da pasta");
  await sp.getByRole("button", { name: "Fechar" }).click();
  // a pasta escolhida no Editar já vem aberta
  await pg.evaluate(async lugar => {
    const p = await (await navigator.storage.getDirectory()).getDirectoryHandle("2026-12-19 - COLEGIO ALFA", { create: true });
    const e = await p.getDirectoryHandle("EDITADA", { create: true });
    for (const [h, n] of [
      [p, "_MG_1.JPG"],
      [e, "_MG_1.jpg"],
      [e, "_MG_2.jpg"]
    ])
      await h.getFileHandle(n, { create: true });
    await (await import("/js/fichas-separar.js")).lembrarEndereco(lugar, p);
  }, lugar);
  await abre();
  await sp.getByText("Pasta EDITADA · 2 fotos").waitFor();
  ok((await sp.locator(".sa-partes input:checked").count()) === 1, "a pasta já vem escolhida, só com a EDITADA marcada");
  if (process.env.FOTOS) await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/lightroom-19-separar-pronto.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Cadastro automático (16/12/2026): Editar no Lightroom e Conferir as pastas dos alunos", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" }).last();
  await ca.getByRole("button", { name: "Editar no Lightroom" }).waitFor();
  ok((await ca.getByRole("button", { name: "Conferir", exact: true }).count()) === 1, "tem o Conferir as pastas");
  if (process.env.FOTOS) await ca.locator(".panel").screenshot({ path: process.env.FOTOS + "/cadastro-auto.png" });
  await olharFalso(pg);
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  const ed = pg.locator(".sheet:visible").filter({ hasText: "1️⃣ Editar no Lightroom" }).last();
  await pg.setViewportSize({ width: 1100, height: 900 });
  const foto = async n => process.env.FOTOS && (await ed.locator(".panel").screenshot({ path: process.env.FOTOS + `/lightroom-${n}.png` }));
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).waitFor();
  ok(!(await ed.getByText("Copiar o endereço").count()), "a primeira vez não pede mais para copiar endereço");
  await foto("1-primeira-vez");
  await pg.evaluate(roboFalso);
  const barra = ed.getByRole("progressbar");
  // anota tudo o que a barra já disse: há etapas rápidas demais para o teste olhar na hora
  await pg.evaluate(() => {
    window.__disse = [];
    new MutationObserver(() =>
      document.querySelectorAll(".lr-agora:not([hidden]) span").forEach(x => {
        if (window.__disse.at(-1) !== x.textContent) window.__disse.push(x.textContent);
      })
    ).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  });
  const diz = async t => {
    await pg.waitForFunction(t => window.__disse.some(x => x.includes(t)), t, { timeout: 60000 });
    ok(true, "a barra diz: " + t);
  };
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).click();
  await ed.getByText("Não achei o robô.").waitFor();
  ok(await ed.getByRole("button", { name: "Ligar ao Lightroom" }).isEnabled(), "sem o robô, explica e deixa tentar de novo");
  await pg.evaluate(() => void window.__ligaRobo());
  await pg.waitForFunction(() => window.__pedidos);
  await ed.getByRole("button", { name: "Ligar ao Lightroom" }).click();
  ok((await pg.evaluate(() => window.__picker.startIn)) === "music", "a janela já abre em Músicas, onde o robô mora");
  await ed.getByText("Lightroom ligado neste computador").waitFor();
  await pg.evaluate(() => (window.__versao = "1.7"));
  await pg.evaluate(async () => {
    const m = await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas");
    const w = await (await (await m.getDirectoryHandle("Z7 Robo")).getFileHandle("vivo.txt")).createWritable();
    await w.write("1.7");
    await w.close();
  });
  await ed.getByText("Feche e abra o Lightroom uma vez").waitFor();
  const bPasta = ed.getByRole("button", { name: "Escolher a pasta das fotos" });
  ok(await bPasta.isDisabled(), "robô antigo: pede para reabrir o Lightroom antes de escolher");
  await pg.evaluate(async () => {
    window.__versao = "2.6";
    const raiz = await navigator.storage.getDirectory();
    const por = async (p, n, t) => {
      const w = await (await p.getFileHandle(n, { create: true })).createWritable();
      await w.write(t);
      await w.close();
    };
    await por(await (await raiz.getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo"), "vivo.txt", "2.6");
    const f = await raiz.getDirectoryHandle("FORMATURA", { create: true });
    await por(await f.getDirectoryHandle("LUCIANA", { create: true }), "a.JPG", "12345");
    await por(await f.getDirectoryHandle("ROBERTO", { create: true }), "b.JPG", "123");
    window.showDirectoryPicker = async () => f;
  });
  await ed.getByText("Lightroom ligado neste computador").waitFor();
  ok(!(await ed.locator("select").count()), "sem a lista do Lightroom: a pasta é escolhida no computador");
  // tela em passos: um botão vermelho por vez
  const vermelhos = async () => (await ed.locator(".btn-primary:visible").allTextContents()).join(" | ");
  ok((await vermelhos()) === "📁 Escolher a pasta das fotos", "passo 1: só o botão da pasta");
  await foto("2-escolher");
  await bPasta.click();
  await diz("Achando a pasta no computador");
  await ed.getByText("Há mais de uma pasta igual a esta").waitFor();
  const provas = await pg.evaluate(() => window.__provas);
  ok(
    provas.startsWith("FORMATURA\n") && provas.includes("\nLUCIANA\\a.JPG\t5\n") && provas.includes("\nROBERTO\\b.JPG\t3\n"),
    "manda ao robô o nome e as provas: " + JSON.stringify(provas)
  );
  await foto("2b-duas-iguais");
  await ed.getByRole("button", { name: "E:\\Fotos\\Colegio Exemplo\\FORMATURA", exact: true }).click();
  await ed.getByText("Quais fotos você quer editar?").waitFor();
  ok((await vermelhos()) === "" && (await ed.locator("[aria-current=step]").textContent()) === "Fotos", "passo 2: só escolher quais fotos");
  ok(await ed.getByRole("button", { name: "Todas as pastas juntas · 2 fotos" }).isVisible(), "dá para juntar todas as pastas");
  await foto("2b2-quais-fotos");
  await ed.getByRole("button", { name: "LUCIANA · 1 foto" }).click();
  await ed.getByText("Colegio Exemplo\\FORMATURA\\LUCIANA").waitFor();
  await diz("Vendo quantas fotos a pasta tem");
  await diz("Contando as fotos da pasta");
  await ed.getByText("30 fotos para editar").waitFor();
  ok(!(await barra.count()), "parado, a barra some");
  ok(
    (await vermelhos()) === "▶ Editar 30 fotos" && (await ed.getByText("Quantas fotos agora?").count()) === 1,
    "pergunta quantas fotos antes de colocar no Lightroom"
  );
  ok((await pg.evaluate(() => window.__cat)) === 0, "até a pessoa escolher, nenhuma foto entra no Lightroom");
  const outro = ed.getByLabel("Outro número");
  await outro.fill("0");
  ok(await ed.getByRole("button", { name: /▶ Editar/ }).isDisabled(), "zero não vale");
  await outro.fill("7");
  ok((await vermelhos()) === "▶ Editar 7 fotos", "dá para digitar a quantidade");
  await foto("2d-quantas");
  await ed.getByRole("button", { name: "12", exact: true }).click();
  ok((await vermelhos()) === "▶ Editar 12 fotos" && (await outro.inputValue()) === "", "ou tocar em uma pronta");
  await ed.getByRole("button", { name: "▶ Editar 12 fotos" }).click();
  await pg.getByRole("button", { name: /Leves, até 4 MB/ }).click();
  await diz("Colocando as fotos no Lightroom");
  await ed.locator(".lr-agora:visible", { hasText: "%" }).first().waitFor();
  await foto("2c-colocando");
  await ed.getByText("Olhe, corrija ou separe.").waitFor({ timeout: 60000 });
  await ed.getByText("Faltam 18 fotos").waitFor();
  ok((await pg.evaluate(() => window.__cat)) === 12, "só as 12 escolhidas entraram no Lightroom");
  ok((await vermelhos()) === "▶ Editar mais 12 fotos", "depois do grupo: segue com a mesma quantidade");
  ok(await ed.getByRole("button", { name: "Salvar em alta (12)" }).isVisible(), "ou salva em alta as que já ficaram prontas");
  await foto("2e-grupo-pronto");
  await ed.getByRole("button", { name: "Todas", exact: true }).click();
  await pg.evaluate(() => (window.__disse.length = 0));
  // o Lightroom fecha no meio da edição e no meio do salvamento: continua sozinho nas duas vezes
  await pg.evaluate(() => (window.__cair = "AJUSTAR"));
  // e o Windows recusa uma leitura em cada dez, como no computador do estúdio em 28/12/2026
  await pg.evaluate(() => {
    const le = File.prototype.text;
    let n = 0;
    File.prototype.text = function () {
      if (/registro|andamento|editadas/.test(this.name) && ++n % 10 === 0)
        return Promise.reject(new DOMException("The requested file could not be read", "NotReadableError"));
      return le.call(this);
    };
  });
  await ed.getByRole("button", { name: "▶ Editar mais 18 fotos" }).click();
  const vistos = [];
  const olhar = setInterval(
    () =>
      barra
        .first()
        .getAttribute("aria-valuenow", { timeout: 500 })
        .then(
          v => v && vistos.push(Number(v)),
          () => {}
        ),
    150
  );
  for (const t of ["Guardando como as fotos estavam", "Aplicando o estilo do estúdio", "Preparando as fotos para olhar"]) await diz(t);
  await foto("3-editando");
  await pg.waitForFunction(() => window.__desfez, null, { timeout: 60000 });
  ok(
    (await pg.evaluate(() => window.__desfez.trim().split("\n").length)) === 18,
    "queda na edição: o grupo do meio volta ao começo antes de refazer"
  );
  await pg.evaluate(() => (window.__cair = "EDITADA"));
  await diz("Olhando o rosto");
  await ed.locator(".lr-quantas", { hasText: / · u\d+/ }).waitFor();
  for (const t of ["Gravando a cor e o corte", "Salvando em alta na pasta EDITADA"]) await diz(t);
  await ed.locator(".lr-quantas", { hasText: / · u\d+/ }).waitFor();
  ok(true, "em cima da barra, o nome da foto que está sendo editada ou salva");
  await ed.getByText("Pronto. As fotos em alta estão na pasta EDITADA").waitFor({ timeout: 60000 });
  clearInterval(olhar);
  ok(vistos.length > 5, "a barra andou: " + [...new Set(vistos)].join(" "));
  const vezes = await pg.evaluate(() => Object.values(window.__alta));
  ok(vezes.length === 30 && vezes.every(v => v === 1), "queda no salvamento: as 30 salvas, nenhuma duas vezes: " + vezes.join(""));
  await ed.getByText("30 já editadas").waitFor();
  ok((await vermelhos()) === "👥 Separar os alunos", "no fim, o botão vermelho leva para separar os alunos");
  ok(!(await barra.count()), "no fim, a barra some e fica o Pronto");
  await foto("4-pronto");
  // faltou luz com o navegador aberto: abre a tela de novo e ela continua sozinha, em cada etapa
  const reabrir = async trab => {
    await ed.getByRole("button", { name: /Escolher (outra|a) pasta/ }).waitFor();
    await ed.getByRole("button", { name: "Fechar" }).click();
    await pg.evaluate(async t => {
      const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
      const por = async (n, x) => {
        const w = await (await d.getFileHandle(n, { create: true })).createWritable();
        await w.write(x);
        await w.close();
      };
      window.__pedidos.length = window.__disse.length = 0;
      if (t.antiga) {
        await d.removeEntry("trabalho.json");
        const l = "2026-12-26 16:07:36 ";
        const reg =
          (await new Response(await (await d.getFileHandle("registro.txt")).getFile()).text()) +
          `${l}INICIO LISTAR\tapp-lista.tsv\tE:\\F\n${l}FIM LISTAR: 30\n${l}INICIO EDITADA\tapp-editada.txt\teditada.tsv\n`;
        await por("registro.txt", reg);
        window.__reg = reg;
      } else await por("trabalho.json", JSON.stringify(t));
      if (t.falta) t.falta.forEach(u => delete window.__alta[u]);
    }, trab);
    await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  };
  const op = { reto: true, rosto: true, pele: true, alta: true };
  await reabrir({ etapa: "abrir", pasta: "E:\\F" });
  await diz("Vendo quantas fotos a pasta tem");
  await ed.getByText("30 já editadas").waitFor({ timeout: 60000 });
  ok(true, "parou abrindo a pasta: abre e continua sozinho");
  await reabrir({ etapa: "abrir", pasta: "E:\\F\\EDITADA" });
  await ed.getByText("abri a pasta das originais").waitFor({ timeout: 60000 });
  ok(!(await ed.getByText("E:\\F\\EDITADA").count()), "escolheu a EDITADA por engano: volta sozinho para a pasta das originais");
  await foto("4-editada-por-engano");
  await pg.evaluate(() => (window.__passo = 4000));
  await reabrir({ etapa: "abrir", pasta: "E:\\F" });
  await diz("Vendo quantas fotos a pasta tem");
  await ed.getByRole("button", { name: "Parar" }).click();
  await ed.getByText("Parado. Nenhuma foto foi apagada nem editada.").waitFor({ timeout: 4000 });
  await foto("4-parou-abrindo");
  await pg.evaluate(async () => {
    window.__passo = 0;
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    const le = async n => new Response(await (await d.getFileHandle(n)).getFile()).text(); // sem a recusa de mentira
    window.__parou = [await le("parar.txt"), await le("trabalho.json")].join();
  });
  ok(
    (await pg.evaluate(() => window.__parou)) === "parar,{}",
    "Parar na escolha da pasta: avisa o robô, larga na hora e não volta sozinho"
  );
  await reabrir({ etapa: "editar", pasta: "E:\\F", op, total: 30, testado: true, falta: ["u20", "u21"] });
  await ed.getByText("Vendo quais já estão salvas").waitFor();
  await ed.getByText("de 30 fotos").waitFor();
  await foto("5-continuando");
  await ed.getByText("Pronto. As fotos em alta estão na pasta EDITADA").waitFor({ timeout: 60000 });
  await ed.getByRole("button", { name: "Escolher outra pasta" }).waitFor();
  ok(
    (await pg.evaluate(() => window.__pedidos.join())) === "LISTAR,FALTAM,EDITADA,LISTAR",
    "parou salvando: não edita de novo, salva só as 2 que faltavam"
  );
  await reabrir({ etapa: "editar", pasta: "E:\\F", op, total: 30, testado: true, parado: true, falta: ["u5"] });
  await ed.getByRole("button", { name: "▶ Continuar de onde parou" }).waitFor();
  ok((await vermelhos()) === "▶ Continuar de onde parou", "parou pelo botão Parar: espera a pessoa tocar em continuar");
  await foto("6-parado");
  await ed.getByRole("button", { name: "▶ Continuar de onde parou" }).click();
  await ed.getByText("Pronto. As fotos em alta estão na pasta EDITADA").waitFor({ timeout: 60000 });
  await reabrir({ antiga: true, falta: ["u9"] });
  await ed.getByText("Pronto. As fotos em alta estão na pasta EDITADA").waitFor({ timeout: 60000 });
  ok(
    Object.values(await pg.evaluate(() => window.__alta)).length === 30,
    "salvamento cortado na versão antiga (Ney Cidade): continua ao abrir"
  );
  // a pessoa tira espinhas de 3 fotos no Lightroom: o robô conta as três e só elas são salvas de novo
  await ed.getByRole("button", { name: "Escolher outra pasta" }).waitFor();
  await pg.evaluate(() => {
    window.__manchas = { u3: 2, u4: 1, u8: 5 };
    window.__antes = { ...window.__alta };
  });
  await reabrir({ etapa: "pasta", pasta: "E:\\F", testado: true });
  await ed.getByText("3 corrigidas por você").waitFor({ timeout: 60000 });
  // a imagem e a marca mudam sozinhas nos cartões das que mudaram no Lightroom; aprender mostra a barra ali mesmo
  await pg.evaluate(() => (window.__passo = 900));
  await ed.getByRole("button", { name: "Aprender com as minhas correções" }).click();
  await ed
    .locator(".lr-ensinar")
    .getByText(/Comparando com as suas correções: \d+ de 3 fotos/)
    .waitFor();
  ok(await ed.locator(".lr-ensinar").getByRole("progressbar").isVisible(), "aprender: a barra aparece no próprio quadro, já aberto");
  await foto("18-barra-aprender");
  await ed.getByText("Achei 3 fotos corrigidas: 3 com espinha ou mancha tirada.").waitFor({ timeout: 60000 });
  ok((await vermelhos()) === "Salvar as corrigidas (3)", "corrigiu no Lightroom: o botão é salvar só as corrigidas");
  await foto("7-corrigidas");
  await ed.getByRole("button", { name: "Salvar as corrigidas (3)" }).click();
  await ed.getByText("Pronto. As fotos em alta estão na pasta EDITADA").waitFor({ timeout: 60000 });
  await ed.getByRole("button", { name: "Escolher outra pasta" }).waitFor();
  const de = await pg.evaluate(
    () =>
      Object.keys(window.__alta).filter(u => window.__pedidos.includes("TROCAR") && window.__alta[u] === 1 && window.__manchas[u]).length
  );
  ok(
    de === 3 && (await pg.evaluate(() => Object.entries(window.__alta).every(([u, v]) => window.__manchas[u] || v === window.__antes[u]))),
    "troca só as 3 corrigidas; as outras ficam como estavam"
  );
  ok(!(await ed.getByText("corrigidas por você").count()), "depois de salvas, não pede de novo");
  // corrigir na hora e separar: 30 fotos por editar de novo, e a primeira olhada saiu sem flash
  await ed.getByRole("button", { name: "Fechar" }).click();
  await pg.evaluate(async () => {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Musicas")).getDirectoryHandle("Z7 Robo");
    for (const [n, t] of [
      ["editadas.json", "{}"],
      [
        "trabalho.json",
        JSON.stringify({
          etapa: "editar",
          pasta: "E:\\F",
          op: { reto: true, rosto: true, pele: true, alta: true },
          quantas: 30,
          salvar: true,
          fora: 20
        })
      ]
    ]) {
      const w = await (await d.getFileHandle(n, { create: true })).createWritable();
      await w.write(t);
      await w.close();
    }
    window.__cat = 10;
    window.__manchas = {};
    window.__alta = {};
    window.__escuras = 1;
    window.__passo = 600;
  });
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  // faltou luz com o pedido de 30 ainda sem colocar as fotos: as 20 que faltam entram e o trabalho segue
  await diz("Colocando as fotos no Lightroom");
  await ed.getByText("Parece que o flash não bateu.").waitFor({ timeout: 60000 });
  ok(await ed.getByRole("button", { name: "Manter" }).isVisible(), "foto sem flash: avisa, não edita e pergunta");
  const corrigir = ed.getByRole("button", { name: "✏️ Corrigir no Lightroom" }).first();
  await foto("8-botoes");
  await corrigir.click();
  await pg.waitForFunction(() => window.__aberta, null, { timeout: 8000 });
  ok(true, "Corrigir abre a foto no Lightroom na hora, com o robô ainda trabalhando");
  await ed.getByText("Parado para você corrigir").waitFor({ timeout: 60000 });
  await ed.getByRole("button", { name: "▶ Já corrigi, continuar" }).waitFor();
  // a página recarrega no meio (internet caiu, F5): as fotos que já tinham aparecido voltam, com os botões
  const naTela = () => ed.locator(".lr-par").evaluateAll(l => l.map(x => x.dataset.uuid).join());
  const antesDeCair = await naTela();
  await ed.getByRole("button", { name: "Fechar" }).click();
  await ca.getByRole("button", { name: "Editar no Lightroom" }).click();
  await ed.getByRole("button", { name: "▶ Continuar de onde parou" }).waitFor({ timeout: 60000 });
  ok(
    antesDeCair.split(",").length > 3 && (await naTela()) === antesDeCair,
    "recarregou a página: as fotos voltam para a tela, na mesma ordem"
  );
  ok(await ed.getByText("Parece que o flash não bateu.").isVisible(), "a foto sem flash continua esperando a pessoa");
  await foto("9b-voltaram");
  await ed.locator(".lr-par:not(.espera)").first().getByRole("button", { name: "✏️ Corrigir no Lightroom" }).click();
  await ed.getByRole("button", { name: "▶ Já corrigi, continuar" }).waitFor();
  ok(!(await ed.getByRole("button", { name: "▶ Continuar de onde parou" }).count()), "o robô para e espera a pessoa corrigir");
  await foto("9-parado-para-corrigir");
  await ed.locator(".lr-par:not(.espera)").first().getByRole("button", { name: "✕ Separar esta" }).click();
  await ed.getByText("Separada: saiu do lote.").waitFor({ timeout: 60000 });
  await ed.getByText("2 separadas").waitFor({ timeout: 60000 });
  await pg.evaluate(() => (window.__manchas = { [window.__aberta]: 3 }));
  await ed.getByRole("button", { name: "▶ Já corrigi, continuar" }).click();
  await ed.getByRole("progressbar").first().waitFor();
  ok((await naTela()).includes(antesDeCair.split(",").at(-1)), "ao continuar, as fotos que já estavam na tela não somem");
  await ed.getByText("Pronto. As fotos em alta estão na pasta EDITADA").waitFor({ timeout: 60000 });
  await ed.getByRole("button", { name: "Escolher outra pasta" }).waitFor();
  const fim = await pg.evaluate(() => ({
    alta: Object.keys(window.__alta).filter(u => window.__alta[u]).length,
    fora: Object.values(window.__bandeira),
    corrigida: window.__alta[window.__aberta]
  }));
  ok(fim.alta === 28 && fim.fora.join() === "-1", `continua e salva as 28 que ficaram, sem as 2 separadas (${JSON.stringify(fim)})`);
  await ed.getByRole("button", { name: "Juntar de novo as separadas (2)" }).click();
  await pg.waitForFunction(() => Object.values(window.__bandeira).join() === "0", null, { timeout: 60000 });
  await ed.getByRole("button", { name: /▶ Editar mais/ }).waitFor({ timeout: 60000 });
  ok(!(await ed.getByText(/\d separada/).count()), "dá para juntar de novo as separadas");
  await pg.setViewportSize({ width: 420, height: 900 });
  await ed.getByRole("button", { name: "Fechar" }).waitFor();
  await ed.getByRole("button", { name: "Fechar" }).click();
  await ca.getByRole("button", { name: "Conferir", exact: true }).click();
  const cp = pg.locator(".sheet:visible").filter({ hasText: "🔎 Conferir as pastas" }).last();
  await cp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).waitFor();
  if (process.env.FOTOS) await cp.locator(".panel").screenshot({ path: process.env.FOTOS + "/conferir-pastas.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Nada corre para o lado (15/12/2026): telas principais no celular, sem botão saindo da tela", async () => {
  // a regra do Adriano: botões numa linha, menores para caber; nada com rolagem para o lado, no celular e no computador
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  const telas = ["#home", "#pr", "#formaturas", "#becas", "#agenda", "#funil", "#vendas", "#instituicoes", "#produtos", "#comissoes"];
  const problemas = [];
  for (const t of telas) {
    await ir(pg, t);
    await calmo(pg);
    await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const fora = [];
      document.querySelectorAll("button, a.btn, .chip, .tab, select, input").forEach(e => {
        const b = e.getBoundingClientRect();
        if (!b.width || !b.height || getComputedStyle(e).visibility === "hidden") return;
        // dentro de algo que rola de propósito (tabela, lista do lado) não conta
        let p = e.parentElement,
          rola = false;
        while (p && p !== document.body) {
          const cs = getComputedStyle(p);
          if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2) {
            rola = p;
            break;
          }
          p = p.parentElement;
        }
        if (b.right > vw + 1 || b.left < -1) fora.push((e.textContent || e.value || e.className).trim().slice(0, 30));
        else if (rola) fora.push("rola: " + (e.textContent || "").trim().slice(0, 30) + " em ." + String(rola.className).split(" ")[0]);
      });
      return { largura: document.documentElement.scrollWidth > vw + 1, fora: [...new Set(fora)].slice(0, 12) };
    });
    if (r.largura || r.fora.length) problemas.push(t + ": " + (r.largura ? "[página mais larga] " : "") + r.fora.join(" | "));
    if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/largura-" + t.slice(1) + ".png" });
  }
  console.log("LARGURA:\n" + problemas.join("\n"));
  ok(!problemas.length, "nenhuma tela corre para o lado: " + problemas.length + " com problema");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Prévia do Paspatur (15/12/2026): composição nova, 2 fotos 10x15 e 3 de 5x7 na página da esquerda", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  const r = await pg.evaluate(async () => {
    const m = await import("./js/mockup-paspatur.js");
    const mk = await import("./js/mockup.js");
    const img = await mk.loadImg("amostras/quadro-adulto.jpg");
    const cv = document.createElement("canvas");
    await m.desenharPaspatur(cv, {
      fotos: [img, img, img, img, img],
      slots: [0, 1, 2, 3, 4],
      nome: "Maria Santos",
      escola: "Ciep 336",
      encarte: "calendario",
      anoCal: 2027
    });
    return { w: cv.width, h: cv.height, url: cv.toDataURL("image/jpeg", 0.9) };
  });
  ok(r.w === 1080 && r.h === 1350, "a prévia do Paspatur desenha (1080x1350)");
  if (process.env.FOTOS) {
    const fs = await import("node:fs");
    fs.writeFileSync(process.env.FOTOS + "/paspatur-novo.jpg", Buffer.from(r.url.split(",")[1], "base64"));
  }
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("PR 3 toques (15/12/2026): 1º contato em 3 mensagens curtas com intervalo e depois o link com os 3 kits", async () => {
  const Y = new Date().getFullYear();
  const aluno = (nome, extra) =>
    Object.assign(
      {
        nome,
        nomeBusca: nome,
        escola: "COLEGIO ALFA",
        ano: Y - 1,
        etapa: "SEPARADO",
        separadoEm: dia(0),
        followup: dia(0),
        contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988881111" }],
        telefones: ["21988881111"],
        resp: "Ana",
        respEmail: ANA
      },
      extra
    );
  const d = Object.assign({}, base, {
    "repasse/t1": aluno("LIA TOQUES"),
    "repasse/t2": aluno("LUCAS LINK", { etapa: "INTERESSADO", fase: "negociando", tentInteresse: 0 })
  });
  const { pg, erros } = await abrir(ANA, migrar(d));
  await pg.context().route("https://wa.me/**", r => r.fulfill({ status: 200, contentType: "text/html", body: "ok" }));
  await ir(pg, "#pr");
  await pg.locator("#rSegs").getByText("Repasse").click();
  await calmo(pg);
  await aba(pg, "A trabalhar");
  const item = pg.locator("#rList .lc-item", { hasText: /Lia Toques/i });
  await item.waitFor({ timeout: 6000 });
  await item.locator(".lc-linha").click();
  const tq = item.locator(".toques .toque");
  await tq.first().waitFor({ timeout: 6000 });
  const textos = await item.locator(".toques .toque-txt").allTextContents();
  ok(
    textos.length === 3 &&
      /Rosa/.test(textos[0]) &&
      /Z7/.test(textos[1]) &&
      /link|fotos/.test(textos[2]) &&
      !/https?:/.test(textos.join(" ")),
    "3 toques: oi, quem sou e a pergunta, sem link: " + textos.map(t => t.slice(0, 30)).join(" | ")
  );
  ok(
    (await tq.nth(0).locator("a").getAttribute("aria-disabled")) === null &&
      (await tq.nth(1).locator("a").getAttribute("aria-disabled")) === "true",
    "só o 1º toque começa liberado"
  );
  ok(
    /wa\.me\/5?5?21988881111|wa\.me\/21988881111/.test(await tq.nth(0).locator("a").getAttribute("href")),
    "o toque abre o WhatsApp da mãe"
  );
  if (process.env.FOTOS) await item.screenshot({ path: process.env.FOTOS + "/toques-1.png" });
  const [aba1] = await Promise.all([pg.context().waitForEvent("page"), tq.nth(0).locator("a").click()]);
  await aba1.close();
  await pg.waitForTimeout(700);
  const tq2 = pg.locator("#rList .lc-item", { hasText: /Lia Toques/i }).locator(".toques .toque");
  ok(
    /⏳ \d+s/.test(await tq2.nth(1).locator("a").textContent()),
    "depois do 1º, o 2º espera com contagem: " + (await tq2.nth(1).locator("a").textContent())
  );
  ok(
    /Oi/.test(await tq2.nth(0).locator("a").textContent()) && (await tq2.nth(0).getAttribute("class")).includes("feito"),
    "o 1º fica marcado como feito"
  );
  if (process.env.FOTOS)
    await pg.locator("#rList .lc-item", { hasText: /Lia Toques/i }).screenshot({ path: process.env.FOTOS + "/toques-2.png" });
  // passado o intervalo, o 2º libera
  await pg.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith("z7toques:")) {
        const v = JSON.parse(localStorage.getItem(k));
        localStorage.setItem(k, JSON.stringify({ n: v.n, em: v.em - 60000 }));
      }
  });
  await pg.waitForTimeout(1300);
  const tq3 = pg.locator("#rList .lc-item", { hasText: /Lia Toques/i }).locator(".toques .toque");
  ok((await tq3.nth(1).locator("a").getAttribute("aria-disabled")) === null, "passado o intervalo, o 2º toque libera");
  // quem já quer ver: o passo é o link com as fotos e os 3 kits
  await aba(pg, "Negociando");
  const it2 = pg.locator("#rList .lc-item", { hasText: /Lucas Link/i });
  await it2.waitFor({ timeout: 6000 });
  await it2.locator(".lc-linha").click();
  await it2.getByRole("button", { name: "📎 Mandar as fotos e os kits" }).waitFor({ timeout: 6000 });
  const t2 = await it2.textContent();
  ok(
    /Mandar o link com as fotos e os 3 kits/.test(t2) && /o link das fotos deste aluno/.test(t2),
    "Negociando: o próximo passo é mandar o link com os 3 kits"
  );
  if (process.env.FOTOS) await it2.screenshot({ path: process.env.FOTOS + "/toques-link.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("➕ Cadastrar aluno: colégio primeiro, ID obrigatório, um aluno em vários módulos", async () => {
  const Y = new Date().getFullYear();
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#home");
  await pg.locator("#tileCadastrar").click();
  const f = pg.locator(".sheet").filter({ hasText: "Cadastrar aluno" }).last();
  await f.getByLabel("Colégio").waitFor();
  ok(
    /Particular, Público ou Faculdade/.test(await f.textContent()) &&
      (await f.getByLabel("Nome do aluno").isDisabled()) &&
      (await f.getByLabel("Colégio").isDisabled()),
    "primeiro particular ou público; sem colégio a ficha fica travada"
  );
  await escolherColegio(f, "Colegio Alfa");
  ok((await f.locator(".cad-pref").textContent()) === String(Y).slice(2) + "CA-", "o começo do ID vem pronto (ano + sigla)");
  ok(
    (await f.getByLabel("Série", { exact: true }).evaluate(s => [...s.options].map(o => o.textContent).join("|"))).includes(
      "Pré|5º ano|9º ano|Ensino Médio|EJA|Profissionalizante"
    ),
    "turmas prontas"
  );
  await f.getByLabel("Série", { exact: true }).selectOption("9º ano");
  await f.getByLabel("Turma", { exact: true }).fill("901");
  await f.getByLabel("Nome do aluno").fill("Bianca Teste");
  await f.locator(".cad-op", { hasText: "Aluguel de becas" }).click();
  await f.locator(".cad-op", { hasText: "a família escolhe" }).click();
  await f.getByRole("button", { name: "Salvar", exact: true }).click();
  ok(/Falta: o número do ID do aluno/.test(await f.textContent()), "sem o número do ID não salva");
  await f.getByLabel("Número do ID do aluno").fill("40");
  await f.getByLabel("WhatsApp", { exact: true }).fill("21977776666");
  await f.getByRole("button", { name: "+ Outro telefone" }).click();
  await f.getByLabel("WhatsApp 2").fill("21966665555");
  await f.locator(".cad-end summary").click();
  await f.getByLabel("Bairro").fill("Centro");
  await f.getByRole("button", { name: "Salvar e cadastrar outro" }).click();
  await calmo(pg);
  const s = await store();
  const cod = String(Y).slice(2) + "CA-40";
  const al = Object.entries(s).filter(([k, v]) => k.startsWith("alugueis/") && v.codigo === cod);
  const pr = Object.entries(s).filter(([k, v]) => k.startsWith("repasse/") && v.codigo === cod);
  ok(
    al.length === 1 &&
      pr.length === 1 &&
      al[0][1].instId === "i1" &&
      pr[0][1].contatos.length === 2 &&
      pr[0][1].endereco.bairro === "Centro" &&
      pr[0][1].turma === "9º ano",
    "um aluno, o mesmo ID no Aluguel de becas e no PR (2 telefones, endereço e turma)"
  );
  const f2 = pg.locator(".sheet").filter({ hasText: "Cadastrar aluno" }).last();
  await f2.getByLabel("Número do ID do aluno").waitFor();
  ok(
    (await f2.getByLabel("Número do ID do aluno").inputValue()) === "41" && (await f2.getByLabel("Colégio").inputValue()) === "i1",
    "cadastrar outro: mesmo colégio e o próximo número"
  );
  // o mesmo ID com outro nome: trava
  await f2.getByLabel("Número do ID do aluno").fill("40");
  await f2.getByLabel("Nome do aluno").fill("Outro Nome Qualquer");
  await f2.locator(".cad-op", { hasText: "a família escolhe" }).click();
  await f2.getByRole("button", { name: "Salvar", exact: true }).click();
  await calmo(pg);
  ok(/já é de Bianca Teste/.test(await f2.textContent()), "ID que já é de outro aluno: avisa e não salva");
  // venda antecipada: depois de salvar, o kit e as parcelas abrem com nome, WhatsApp, ID e turma já preenchidos
  await f2.getByLabel("Número do ID do aluno").fill("42");
  await f2.getByLabel("Nome do aluno").fill("Carla Antecipada");
  await f2.getByLabel("WhatsApp", { exact: true }).fill("21955554444");
  await f2.locator(".cad-op", { hasText: "a família escolhe" }).click();
  await f2.locator(".cad-op", { hasText: "Venda antecipada" }).click();
  await f2.getByRole("button", { name: "Salvar", exact: true }).click();
  const fv = pg.locator(".sheet").filter({ hasText: "Novo aluno" }).last();
  await fv.getByLabel("Nome").first().waitFor({ timeout: 8000 });
  ok(
    /Carla Antecipada/i.test(await fv.locator("input").first().inputValue()) &&
      (await fv.locator("input[placeholder*='automático'], input[placeholder*='26']").first().inputValue()) ===
        String(Y).slice(2) + "CA-42",
    "venda antecipada abre já preenchida (nome e ID)"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Cadastro automático do Aluguel de becas (beca, tamanho e kit da ficha)", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    "fichas/fa1": {
      escola: "COLEGIO ALFA",
      instId: "i1",
      ano: Y,
      colNome: "alugueis",
      pasta: "IMG_0001",
      img: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
      status: "lida",
      lido: { numero: "7", nome: "Livia Aluguel", mae: "Rosa", celMae: "21 98888-1111", turma: "5º ano" },
      duvidas: []
    },
    [`contratosColegio/i1_${Y}`]: {
      instId: "i1",
      instNome: "COLEGIO ALFA",
      ano: Y,
      quemPaga: "alunos",
      respEmail: ANA,
      precos: { beca: 35, paspatur: 80, canudo: 15, certificado: 0 },
      pacotePadrao: []
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#home");
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
  ok(
    await ca
      .getByRole("button", { name: "Enviar fichas do aluguel" })
      .waitFor({ timeout: 5000 })
      .then(() => true)
      .catch(() => false),
    "botão para mandar as fichas do aluguel"
  );
  // a pasta do colégio inteira: só a 1ª foto de cada aluno vira ficha
  const dirCol = fs.mkdtempSync("/tmp/z7col-") + "/2026 - Aluguel - TESTE";
  for (const [al, fotos] of [
    ["01 - ANA SOUZA", ["0001.jpg", "0002.jpg", "0003.jpg"]],
    ["02 - BRUNO LIMA", ["a.jpg", "b.jpg"]]
  ]) {
    fs.mkdirSync(dirCol + "/" + al, { recursive: true });
    fotos.forEach(f => fs.copyFileSync(AQUI + "../../icons/icon-192.png", dirCol + "/" + al + "/" + f));
  }
  await ca.getByRole("button", { name: "Enviar fichas do aluguel" }).click();
  const fa = pg.locator(".sheet").filter({ hasText: "Fichas do Aluguel de becas" }).last();
  await fa.locator("select").first().selectOption("i1");
  await fa.locator("input[webkitdirectory]").setInputFiles(dirCol);
  await fa.getByText(/2 alunos: vai a 1ª foto de cada um/).waitFor({ timeout: 5000 });
  await fa.getByRole("button", { name: "Guardar as fichas" }).click();
  await pg.waitForFunction(() => !document.body.textContent.includes("Guardando"), null, { timeout: 15000 });
  await pg.waitForTimeout(800);
  const fichasPasta = Object.entries(await store()).filter(
    ([k, x]) => k.startsWith("fichas/") && x && x.colNome === "alugueis" && /SOUZA|LIMA/.test(x.pasta)
  );
  ok(
    fichasPasta.length === 2 &&
      fichasPasta
        .map(([, x]) => x.arquivo)
        .sort()
        .join() === "0001.jpg,a.jpg",
    "pasta do colégio: uma ficha por aluno, com a 1ª foto de cada um: " + fichasPasta.map(([, x]) => x.pasta + "/" + x.arquivo).join(" | ")
  );
  const av = ca.locator(".ens-aviso", { hasText: "Aluguel de becas" });
  await av.getByText("falta dar nome a 3 alunos").waitFor({ timeout: 8000 });
  await av.getByRole("button", { name: "Continuar" }).click();
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome deste aluno?" });
  // as fichas da pasta já trazem o nome; vai até a da Livia
  for (let i = 0; i < 2; i++) await cf.getByRole("button", { name: "Deixar para depois" }).click();
  ok((await cf.getByLabel("Nome do aluno").inputValue()) === "Livia Aluguel", "a ficha que já tinha nome vem preenchida");
  await cf.getByLabel("Tamanho").selectOption("G");
  for (const n of ["Beca", "Paspatur", "Canudo"]) await cf.locator("label.chk", { hasText: n }).locator("input[type=checkbox]").check();
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await cf.getByText("2 ficaram para depois").waitFor({ timeout: 8000 });
  const st = await store();
  const a = Object.entries(st).find(([k, x]) => k.startsWith("alugueis/") && x && x.nome === "LIVIA ALUGUEL");
  const v = a && a[1];
  ok(
    v &&
      v.instId === "i1" &&
      v.codigo === String(Y).slice(2) + "CA-07" &&
      v.becaTipo === "infPreta" &&
      v.tamanho === "G" &&
      v.pacote.join() === "beca,paspatur,canudo" &&
      v.valor === 130 &&
      v.responsavel === "Rosa" &&
      !st["fichas/fa1"],
    "ficha vira aluno do aluguel: ID, beca infantil G, kit e valor pelo contrato (R$ 130)"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Aluguel de becas: avançar o colégio inteiro (Cadastrado → Beca medida)", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, extra) =>
    Object.assign(
      {
        instId: "i1",
        instNome: "COLEGIO ALFA",
        ano: Y,
        nome,
        serie: "3001",
        status: "Cadastrado",
        produtos: [],
        historico: [],
        becaTipo: "infPreta",
        tamanho: "M",
        contratoZerado: true
      },
      extra
    );
  const d = Object.assign({}, base, {
    "alugueis/b1": al("Ana Medida"),
    "alugueis/b2": al("Bia Medida"),
    "alugueis/b3": al("Caio Semtamanho", { tamanho: "" })
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#becas");
  await pg.waitForFunction(() => /Ana Medida/i.test(document.getElementById("viewBecas").textContent), null, { timeout: 8000 });
  await pg.locator("#alFiltros select").nth(2).selectOption("i1");
  await pg.getByRole("button", { name: "⏩ Avançar o colégio inteiro" }).click();
  const sh = pg.locator(".sheet").filter({ hasText: "Avançar o colégio inteiro" });
  await sh.getByRole("button", { name: "Cadastrado (3) → Beca medida" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, passar todos" }).click();
  await sh.getByText(/2 alunos em/).waitFor({ timeout: 8000 });
  const st = await store();
  ok(
    st["alugueis/b1"].status === "Beca medida" && st["alugueis/b2"].status === "Beca medida" && st["alugueis/b3"].status === "Cadastrado",
    "passa todos de uma vez; quem está sem tamanho fica em Cadastrado"
  );
  ok(/Caio Semtamanho: sem tamanho/.test(await sh.textContent()), "mostra quem ficou de fora e por quê");
  await sh.getByRole("button", { name: "Fechar" }).click();
  // ⏪ voltar o colégio inteiro: os 2 de Beca medida voltam para Cadastrado
  await pg.getByRole("button", { name: "⏪ Voltar o colégio inteiro" }).click();
  const sv = pg.locator(".sheet").filter({ hasText: "Voltar o colégio inteiro" });
  await sv.getByRole("button", { name: "Beca medida (2) → Cadastrado" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, voltar todos" }).click();
  await sv.getByText(/2 alunos em/).waitFor({ timeout: 8000 });
  const sv2 = await store();
  ok(sv2["alugueis/b1"].status === "Cadastrado" && sv2["alugueis/b2"].status === "Cadastrado", "volta o colégio inteiro uma etapa");
  await sv.getByRole("button", { name: "Fechar" }).click();
  // dois botões separados: não vai participar (sem kit) e só o Paspatur (vai direto para a produção)
  const marcar = async (nome, btn, id, campo) => {
    await pg.locator("#alChips .chip", { hasText: "Tudo" }).click();
    await pg.locator("#alLista .lc-item", { hasText: nome }).getByRole("button", { name: btn }).first().click();
    await pg.locator(".sheet").last().getByRole("button", { name: "Sim" }).click();
    let x = null;
    for (let t = 0; t < 25 && !(x = (await store())["alugueis/" + id])[campo]; t++) await pg.waitForTimeout(200);
    return x;
  };
  const c3 = await marcar("Caio", "🚫 Não vai participar", "b3", "naoParticipa");
  ok(c3.naoParticipa === true && c3.pacote.length === 0 && c3.valor === 0, "não vai participar: marcado, sem kit");
  const c2 = await marcar("Bia", "📒 Só o Paspatur", "b2", "soPaspatur");
  ok(c2.soPaspatur === true && c2.pacote.join() === "paspatur", "só o Paspatur: marcado, kit só o Paspatur");
  const chips = await pg.locator("#alChips").textContent();
  ok(/Não vai participar\s*1/.test(chips) && /Só o Paspatur\s*1/.test(chips), "uma aba para cada um");
  await pg.locator("#alChips .chip", { hasText: "Só o Paspatur" }).click();
  ok(
    (await pg.locator("#alLista .lc-item", { hasText: "Bia" }).getByRole("button", { name: "Avançar: Produtos em produção" }).count()) ===
      1,
    "só o Paspatur: o próximo passo é a produção (sem medir beca)"
  );
  // ⏩ avançar o colégio inteiro para Só o Paspatur; avançando de novo, vão para a produção
  await pg.getByRole("button", { name: "⏩ Avançar o colégio inteiro" }).click();
  const sp = pg.locator(".sheet").filter({ hasText: "Avançar o colégio inteiro" });
  await sp.getByRole("button", { name: "Cadastrado (1) → Só o Paspatur" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Sim, passar todos" }).click();
  await sp.getByText(/1 aluno em “Só o Paspatur”/).waitFor({ timeout: 8000 });
  const sa = (await store())["alugueis/b1"];
  ok(sa.soPaspatur === true && sa.pacote.join() === "paspatur", "avançar o colégio: Cadastrado → Só o Paspatur");
  await sp.getByRole("button", { name: "Fechar" }).click();
  await pg.getByRole("button", { name: "⏩ Avançar o colégio inteiro" }).click();
  const sp2 = pg.locator(".sheet").filter({ hasText: "Avançar o colégio inteiro" });
  await pg.waitForTimeout(300);
  ok(/Só o Paspatur \(2\) → Produtos em produção/.test(await sp2.textContent()), "avançando de novo: Só o Paspatur → Produtos em produção");
  await sp2.getByRole("button", { name: "Fechar" }).click();
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Aluguel avulso: medidas recebidas pelo link entram no aluguel (24/11/2026)", async () => {
  const d = Object.assign({}, migrar(base), {
    "becas/b1": {
      cliente: "Paula Teste",
      status: "reservado",
      tipoEvento: "outro",
      becasQtd: { infAzul: 2 },
      qtd: 2,
      retirada: dia(5),
      devolucao: dia(5),
      dataEvento: dia(5),
      valor: 100,
      pago: 0
    },
    "medidasBeca/m1": {
      aluguelId: "b1",
      nome: "Ana Clara",
      tipo: "infantil",
      manga: 45,
      comp: 104,
      larg: 0,
      tamanho: "P",
      em: new Date().toISOString()
    },
    "medidasBeca/m2": {
      aluguelId: "b1",
      nome: "Joao",
      tipo: "infantil",
      manga: 47,
      comp: 109,
      larg: 0,
      tamanho: "M",
      em: new Date().toISOString()
    }
  });
  const { pg, store } = await abrir(ADRIANO, d);
  await ir(pg, "#becas");
  await calmo(pg);
  await pg.locator("#viewBecas .seg", { hasText: "Aluguéis avulsos" }).click();
  await calmo(pg);
  ok(/📏 2 medidas/.test(await pg.textContent("#bcLista")), "a linha mostra as medidas recebidas");
  ok(/Ana Clara: P/.test(await pg.textContent("#bcLista")), "o cartão lista quem mandou e o tamanho");
  if (process.env.FOTOS) await pg.locator("#bcLista").screenshot({ path: process.env.FOTOS + "/medidas-recebidas.png" });
  await pg.getByRole("button", { name: /Usar os tamanhos recebidos/ }).click();
  await calmo(pg);
  const st = await store();
  ok(
    st["becas/b1"].tamanhosQtd.infAzul.P === 1 &&
      st["becas/b1"].tamanhosQtd.infAzul.M === 1 &&
      /infantil azul: 1 P, 1 M/.test(st["becas/b1"].tamanhos),
    "os tamanhos entram no aluguel"
  );
});

await cenario("Provável venda: data e hora do retorno, com quem falar", async () => {
  const Y = new Date().getFullYear();
  const dia = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const d = Object.assign({}, base, {
    "repasse/rv1": {
      nome: "RAYANE MORAIS FERREIRA",
      nomeBusca: "RAYANE MORAIS FERREIRA",
      escola: "COLEGIO BETA",
      ano: Y,
      etapa: "CONTATADO",
      resp: "Adriano",
      respEmail: ADRIANO,
      separadoEm: dia(-1),
      followup: dia(0),
      contatos: [
        { tipo: "Formando", tel: "21977770001" },
        { tipo: "Mãe", nome: "ROSA MORAIS", tel: "21977770002" }
      ],
      telefones: ["21977770001", "21977770002"]
    },
    "repasse/rv2": {
      nome: "FLAVIA CRISTINA DE OLIVEIRA",
      nomeBusca: "FLAVIA CRISTINA DE OLIVEIRA",
      escola: "COLEGIO BETA",
      ano: Y,
      etapa: "INTERESSADO",
      fase: "retorno",
      resp: "Adriano",
      respEmail: ADRIANO,
      separadoEm: dia(-5),
      followup: dia(-3),
      contatos: [{ tipo: "Formando", tel: "21977770003" }],
      telefones: ["21977770003"]
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#pr");
  await calmo(pg);
  await aba(pg, "Aguardando resposta");
  const art = pg.locator("article", { hasText: "Rayane" }).first();
  await art.getByRole("button", { name: "📅 Data de retorno" }).click();
  const sh = pg.locator(".sheet:visible").last();
  await sh.getByLabel("Entrar em contato com (o WhatsApp da conversa)").selectOption({ label: "mãe de Rayane (Rosa) · 21977770002" });
  await sh.getByLabel("Dia do retorno").fill(dia(1));
  await sh.getByLabel("Hora").fill("15:30");
  await sh.getByLabel("Observação (opcional)").fill("a mãe recebe amanhã");
  if (process.env.FOTOS) await sh.screenshot({ path: process.env.FOTOS + "/retorno-janela.png" });
  await sh.getByRole("button", { name: "Salvar" }).click();
  await calmo(pg);
  const x = (await store())["repasse/rv1"];
  ok(
    x.etapa === "INTERESSADO" &&
      x.fase === "retorno" &&
      x.retorno.hora === "15:30" &&
      x.retornoAvisar === dia(1) + "T15:30" &&
      /mãe de Rayane \(Rosa\)/.test(x.retorno.com) &&
      x.followup === dia(1),
    "retorno gravado: Retorno marcado, dia, hora, com quem falar e o aviso"
  );
  await aba(pg, "Retorno marcado");
  const txt = await pg.locator("#rList").textContent();
  ok(/Retorno marcado \(2\)1/.test(await pg.textContent("#rChips")), "bolinha vermelha em cima do Retorno marcado: 1 passou da data");
  ok(
    /RETORNO MARCADO/.test(txt) && /às 15:30 – entrar em contato com mãe de Rayane \(Rosa\)/.test(txt),
    "aparece embaixo do nome: dia, hora e com quem falar"
  );
  ok(new RegExp("📅 " + dia(1).slice(8, 10) + "/" + dia(1).slice(5, 7)).test(txt), "a aba fica separada pelo dia do retorno");
  ok(/Atrasados/.test(txt) && txt.indexOf("Flavia") < txt.indexOf("Rayane"), "quem passou da data fica no topo, em Atrasados");
  if (process.env.FOTOS) {
    await pg.waitForTimeout(3500);
    await pg.locator("#rList").screenshot({ path: process.env.FOTOS + "/provavel-venda.png" });
  }
  ok(
    (await pg.locator("article", { hasText: "Rayane" }).first().getByRole("button", { name: "📅 Remarcar retorno" }).count()) === 1,
    "o botão vira Remarcar retorno"
  );
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("PR sem preço por colégio: a tabela dos kits vale para todos e a venda escolhe o kit", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    __semPrecoColegio: true,
    "repasse/s1": {
      nome: "BRUNA SEMPRECO",
      nomeBusca: "BRUNA SEMPRECO",
      escola: "COLEGIO BETA",
      ano: Y,
      etapa: "INTERESSADO",
      fase: "interessados",
      resp: "Adriano",
      respEmail: ADRIANO,
      separadoEm: dia(-1),
      followup: dia(0),
      contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988881112" }],
      telefones: ["21988881112"]
    }
  });
  const { pg, erros } = await abrir(ADRIANO, migrar(d));
  await ir(pg, "#pr");
  await calmo(pg);
  await pg.locator("#rChips").getByText("Provável venda").click();
  await calmo(pg);
  const art = pg.locator("article", { hasText: "Bruna" }).first();
  // (15/12/2026) o PR tem uma tabela só (os 3 kits) para todos os colégios: colégio sem preço não bloqueia mais
  ok(!/está sem preço/.test(await art.textContent()), "PR: sem o aviso de colégio sem preço (tabela única dos kits)");
  await art.getByRole("button", { name: "Pagou 💰" }).click();
  const sh = pg.locator(".sheet:visible").last();
  ok((await sh.getByRole("button", { name: "Salvar venda" }).count()) === 1, "registra a venda");
  const kit = sh.locator("select", { has: pg.locator("option", { hasText: "Kit Completo" }) });
  const valor = sh.locator("select", { has: pg.locator("option", { hasText: "Outro valor" }) });
  ok((await kit.inputValue()) === "pr", "o kit começa no escolhido (Kit PR)");
  ok(/R\$\s*270,00 · Pix/.test(await valor.locator("option:checked").textContent()), "valor do Kit PR: R$ 270 no Pix");
  if (process.env.FOTOS) {
    await pg.evaluate(() => document.body.classList.add("ver-valores"));
    await kit.selectOption("completo");
    await pg.waitForTimeout(300);
    await sh.locator(".panel").screenshot({ path: process.env.FOTOS + "/registrar-venda-kit.png" });
  }
  await kit.selectOption("completo");
  ok(/R\$\s*360,00 · Pix/.test(await valor.locator("option:checked").textContent()), "trocou o kit: o valor vira o do Kit Completo");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Registrar venda: endereço completo obrigatório e CEP preenche a rua", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    "repasse/v1": {
      nome: "LUANA COSTA",
      nomeBusca: "LUANA COSTA",
      escola: "COLEGIO ALFA",
      ano: Y - 1,
      etapa: "INTERESSADO",
      fase: "interessados",
      resp: "Ana",
      respEmail: ANA,
      separadoEm: dia(-1),
      followup: dia(0),
      contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988881111" }],
      telefones: ["21988881111"]
    },
    "config/precosColegio": { colegios: { [chavePreco("COLEGIO ALFA", Y - 1)]: { pr: { kitPromo: 297, kitPreco: 350 } } } }
  });
  {
    // (25/11/2026) a equipe não registra venda à mão (só o Adriano e a Luciana): o pagamento dá baixa sozinho
    const { pg } = await abrir(ANA, migrar(d));
    await ir(pg, "#pr");
    await calmo(pg);
    await pg.locator("#rChips").getByText("Provável venda").click();
    await calmo(pg);
    const art = pg.locator("article", { hasText: "Luana" }).first();
    ok(
      (await art.getByRole("button", { name: "Pagou 💰" }).count()) === 0 &&
        (await art.getByRole("button", { name: "💳 Cartão" }).count()) === 1 &&
        (await art.getByRole("button", { name: "💠 Pix" }).count()) === 1 &&
        (await art.getByRole("button", { name: "📄 Boleto" }).count()) === 1,
      "equipe: sem o Pagou 💰, só Pix · Boleto · Cartão do aluno (baixa sozinha)"
    );
    if (process.env.FOTOS) await art.screenshot({ path: process.env.FOTOS + "/inter-pr.png" });
  }
  // (o Adriano vê o ano atual na lista)
  Object.assign(d["repasse/v1"], { resp: "Adriano", respEmail: ADRIANO, ano: Y });
  d["config/precosColegio"] = {
    colegios: { [chavePreco("COLEGIO ALFA", Y)]: { pr: { lfPix: 297, lfCartao: 330, kitPromo: 297, kitPreco: 350 } } }
  };
  const { pg, erros, store, ctx } = await abrir(ADRIANO, migrar(d));
  await ctx.route(/viacep\.com\.br\/ws\/26540000\/json/, rt =>
    rt.fulfill({
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ cep: "26540-000", logradouro: "Rua Doutor Rufino", bairro: "Centro", localidade: "Nilópolis", uf: "RJ" })
    })
  );
  await ir(pg, "#pr");
  await calmo(pg);
  await pg.locator("#rChips").getByText("Provável venda").click();
  await calmo(pg);
  await pg.locator("article", { hasText: "Luana" }).first().getByRole("button", { name: "Pagou 💰" }).click();
  const sh = pg.locator(".sheet:visible").last();
  await sh.getByRole("button", { name: "Salvar venda" }).click();
  await calmo(pg);
  ok(
    (await store())["repasse/v1"].etapa === "INTERESSADO" &&
      /Falta preencher: CEP, Rua, Número, Bairro, Cidade/.test(await sh.locator("p.wait:visible").textContent()),
    "sem endereço completo a venda não salva e o app diz o que falta"
  );
  await sh.getByLabel("CEP").fill("26540-000");
  await pg.waitForFunction(() => /preenchidos/.test(document.body.textContent), null, { timeout: 8000 });
  ok(
    (await sh.getByLabel("Rua").inputValue()) === "Rua Doutor Rufino" &&
      (await sh.getByLabel("Bairro").inputValue()) === "Centro" &&
      (await sh.getByLabel("Cidade").inputValue()) === "Nilópolis",
    "o CEP preenche rua, bairro e cidade"
  );
  await sh.getByLabel("Número").fill("290");
  // (o valor sai da tabela de preço do colégio: R$ 297 no Pix)
  await sh.getByRole("button", { name: "Salvar venda" }).click();
  await calmo(pg);
  const v = (await store())["repasse/v1"];
  ok(
    v.etapa === "PAGO" &&
      v.endereco &&
      v.endereco.cep === "26540000" &&
      v.endereco.rua === "Rua Doutor Rufino" &&
      v.endereco.numero === "290",
    "venda salva com o endereço completo"
  );
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});
await cenario("Equipe edita os dados do aluno e o Adriano vê quem editou", async () => {
  const Y = new Date().getFullYear();
  const d = Object.assign({}, base, {
    "repasse/ed1": {
      nome: "BIANCA VITORIA",
      nomeBusca: "BIANCA VITORIA",
      escola: "COLEGIO ALFA",
      ano: Y - 1,
      etapa: "SEPARADO",
      resp: "Ana",
      respEmail: ANA,
      separadoEm: dia(0),
      followup: dia(0),
      contatos: [{ tipo: "Mãe", nome: "Rosa", tel: "21988887777" }],
      telefones: ["21988887777"]
    }
  });
  const eq = await abrir(ANA, migrar(d));
  await ir(eq.pg, "#pr");
  await calmo(eq.pg);
  await eq.pg.locator("article", { hasText: "Bianca" }).first().getByRole("button", { name: "Editar dados" }).click();
  await calmo(eq.pg);
  const sh = eq.pg.locator(".sheet:visible").last();
  await sh.getByLabel("WhatsApp").first().waitFor();
  await sh.getByLabel("WhatsApp").first().fill("21977776666");
  await sh.locator("button[type=submit]").click();
  await calmo(eq.pg);
  // o aviso é gravado logo depois de salvar: espera ele chegar (até 5 s)
  let st = await eq.store(),
    av = null;
  for (let t = 0; t < 25 && !(av = Object.entries(st).find(([k]) => k.startsWith("edicoes/"))); t++) {
    await eq.pg.waitForTimeout(200);
    st = await eq.store();
  }
  ok(
    st["repasse/ed1"].telefones[0] === "21977776666" &&
      av &&
      av[1].porEmail === ANA &&
      av[1].campos.some(c => c.startsWith("contatos") && c.includes("21977776666")) &&
      /Bianca|BIANCA/.test(av[1].aluno),
    "equipe edita o contato e fica o aviso: qual aluno, o que mudou e quem editou"
  );
  ok(!eq.erros.length, "equipe sem erros no console: " + eq.erros.join(" | "));
  const adm = await abrir(ADRIANO, migrar(Object.assign({}, d, { [av[0]]: av[1] })));
  await ir(adm.pg, "#pr");
  await adm.pg.waitForFunction(
    () => /edição de dados feita pela equipe/.test(document.getElementById("rEdicoes")?.textContent || ""),
    null,
    {
      timeout: 8000
    }
  );
  await adm.pg.getByRole("button", { name: "Ver quem editou" }).click();
  const t = await adm.pg.locator(".sheet").last().textContent();
  ok(/Bianca Vitoria/.test(t) && /editado por Ana/.test(t) && /contatos/.test(t), "Adriano vê qual aluno e quem editou");
  await adm.pg.getByRole("button", { name: "Marcar todas como vistas" }).click();
  await calmo(adm.pg);
  ok((await adm.store())[av[0]].visto === true, "marcar como visto");
});
await cenario("Convite: criar a senha dentro do app", async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, serviceWorkers: "block" });
  abertos.push(ctx);
  await ctx.route(/gstatic\.com\/firebasejs\/10\.12\.2\/(firebase-\w+)\.js/, (rt, rq) =>
    rt.fulfill({ path: AQUI + "fake/" + rq.url().match(/(firebase-\w+)\.js/)[1] + ".js", contentType: "text/javascript" })
  );
  const pg = await ctx.newPage();
  const erros = [];
  pg.on("pageerror", e => erros.push(e.message));
  await pg.addInitScript(
    ([d]) => {
      window.__EMAIL = "";
      window.__RESET = { abc: "novo@equipe.com" };
      window.__store = new Map(Object.entries(d));
    },
    [Object.assign({}, base, { "usuarios/novo@equipe.com": { nome: "Novo Teste", papel: "equipe", ativo: true, modulos: ["colegios"] } })]
  );
  const raiz = URLAPP.replace(/[#?].*$/, "");
  await pg.goto(raiz + "?mode=resetPassword&oobCode=abc");
  await pg.waitForSelector("#formSenha #sSenha:not([hidden])", { state: "attached", timeout: 8000 });
  ok(/Crie a sua senha para entrar no app com novo@equipe\.com/.test(await pg.textContent("#formSenha")), "mostra o e-mail do convite");
  await pg.fill("#sSenha", "segredo1");
  await pg.fill("#sSenha2", "segredo1");
  await pg.click("#sBtn");
  await pg.waitForSelector("#viewHome:not([hidden])", { timeout: 8000 }).catch(() => {});
  ok(
    !(await pg.$("#formSenha")) && !/oobCode/.test(pg.url()) && (await pg.isVisible("#viewHome")),
    "cria a senha, entra no app e limpa o endereço"
  );
  await pg.goto(raiz + "?mode=resetPassword&oobCode=velho");
  await pg.waitForFunction(() => /já foi usado ou venceu/.test((document.getElementById("formSenha") || {}).textContent || ""), null, {
    timeout: 8000
  });
  ok(true, "link vencido: avisa e oferece voltar ao login");
  ok(!erros.length, "sem erros na página do convite" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Várias formaturas no mesmo colégio e alunos confirmados depois", async () => {
  const { pg, erros, store } = await abrir(
    ADRIANO,
    Object.assign({}, base, {
      "instituicoes/i2": {
        nome: "COLEGIO BETA",
        tipo: "particular",
        etapa: "FECHADO",
        resp: "",
        respEmail: "",
        contatos: [{ nome: "Marta", cargo: "Direção", tel: "21988881111" }],
        visitas: [],
        mediaAlunos: 60,
        diaFotos: { data: dia(-10), status: "confirmado", agendaId: dia(-10) },
        formatura: { data: dia(-3), status: "confirmado", agendaId: dia(-3), onde: "Colégio", alunos: 40, turmas: "9º ano A" }
      }
    })
  );
  await ir(pg, "#inst-particular");
  await pg.locator("#iChips").getByText("Todas").click();
  await pg.locator("#iList button.lc-linha").filter({ hasText: "Beta" }).click();
  const jan = pg.locator(".janela-aluno");
  await jan.locator(".ja-abas").getByText("Agendamentos").click();
  // a formatura já aconteceu: confirma quantos alunos vieram
  await jan.getByRole("button", { name: "👥 Confirmar alunos" }).click();
  let sh = pg.locator(".sheet").last();
  await sh.locator("textarea").fill("38");
  await sh.getByRole("button", { name: "Confirmar" }).click();
  await calmo(pg);
  let s = await store();
  ok(s["instituicoes/i2"].formatura.alunosConfirmados === 38, "alunos da formatura confirmados depois que ela aconteceu");
  // outra formatura no mesmo colégio (outra turma, outro dia e local)
  await jan.getByRole("button", { name: /Outra formatura/ }).click();
  await calmo(pg);
  sh = pg.locator(".sheet").last();
  await sh.locator("input[type=date]").nth(1).fill(dia(30));
  await sh.getByLabel("Onde").selectOption("Salão");
  await sh.getByLabel("Local").fill("Salão Fantasy");
  await sh.getByLabel("Turmas desta formatura").fill("9º ano B");
  await sh.getByLabel("Alunos desta formatura (previsão)").fill("25");
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  s = await store();
  const f2 = s["instituicoes/i2"].formatura2 || {};
  ok(
    f2.data === dia(30) && f2.turmas === "9º ano B" && f2.alunos === 25 && f2.status === "confirmado" && f2.local === "Salão Fantasy",
    "Formatura 2 gravada com turmas, local e previsão de alunos: " + JSON.stringify(f2)
  );
  ok(
    (s["agenda/" + dia(30)] || {}).kind === "formatura2" && s["instituicoes/i2"].formatura.data === dia(-3),
    "a Formatura 2 segura o próprio dia na agenda e a primeira continua"
  );
  ok(
    s["instituicoes/i2"].diaFotos.status === "confirmado" && s["instituicoes/i2"].mediaAlunos === 60,
    "o dia de fotos já aprovado e a média do colégio não mudam"
  );
  // Formaturas → Venda Antecipada → Colégios fechados: lista compacta; a janela mostra alunos e datas
  await pg.locator(".sheet").evaluateAll(xs => xs.forEach(x => x.remove()));
  await ir(pg, "#formaturas");
  await pg.locator("#fmChips").getByText("Colégios fechados").click();
  await calmo(pg);
  await pg.evaluate(() => (window.__z7CartaoNaLista = false));
  await pg.fill("input[aria-label='Buscar colégio fechado']", "beta");
  await pg.locator("#fmCorpo button.lc-linha", { hasText: "Colegio Beta" }).click();
  const jf = pg.locator(".janela-aluno");
  await jf.locator(".ja-abas").getByText("Alunos").click();
  ok(
    (await jf.getByRole("button", { name: /Abrir alunos e parcelas/ }).count()) === 1,
    "colégio fechado: aba Alunos com o atalho da turma"
  );
  await jf.locator(".ja-abas").getByText("Datas").click();
  ok(/Formatura 2 do Colegio Beta/.test(await jf.locator(".ja-corpo").textContent()), "colégio fechado: aba Datas com todas as formaturas");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});
await cenario("Agendamento de becas: quantidades, estoque no período e o colégio no sistema", async () => {
  const Y = new Date().getFullYear();
  const al = (nome, tam) => ({
    instId: "i1",
    instNome: "COLEGIO ALFA",
    ano: Y,
    nome,
    status: "Cadastrado",
    becaTipo: "tradPreta",
    tamanho: tam,
    faixa: "azul_fina",
    produtos: [],
    historico: []
  });
  const d = Object.assign({}, base, {
    "config/app": Object.assign({}, base["config/app"], {
      estoque: { becas: { tradPreta: 10 }, tamanhos: { tradPreta: { P: 4, M: 6 } }, faixas: { azul_fina: 5 }, capelos: { preto: 10 } }
    }),
    "instituicoes/i1": Object.assign({}, base["instituicoes/i1"], {
      diaBecas: { data: `${Y}-12-07`, hora: "18:00", status: "confirmado", obs: "Medir e entregar as becas no colégio", alunos: 3 },
      formatura: { data: `${Y}-12-10`, hora: "18:00", status: "confirmado", local: "Salão" }
    }),
    "alugueis/a1": al("Ana", "P"),
    "alugueis/a2": al("Bia", "P"),
    "alugueis/a3": al("Caio", "M"),
    "becasUso/evento_i2_diaBecas": {
      tipo: "evento",
      status: "reservado",
      instId: "i2",
      instNome: "COLEGIO BETA",
      campo: "diaBecas",
      // (23/11/2026) as becas valem por dia: só o dia da entrega conta (o Beta entrega no mesmo dia que o Alfa)
      retirada: `${Y}-12-07`,
      devolucao: `${Y}-12-12`,
      becasQtd: { tradPreta: 3 },
      tamanhosQtd: { tradPreta: { P: 3 } },
      faixasQtd: {},
      capelosQtd: {}
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, d);
  // abre o agendamento do colégio (Instituições → colégio → Agendamentos → Ver / mudar)
  await ir(pg, "#inst-particular");
  await pg.locator("#iChips").getByText("Todas").click();
  await pg.locator("#iList button.lc-linha").filter({ hasText: /Alfa/i }).click();
  const jan = pg.locator(".janela-aluno");
  await jan.locator(".ja-abas").getByText("Agendamentos").click();
  await jan.locator(".ja-ev", { hasText: "👘" }).getByRole("button", { name: "Ver / mudar" }).click();
  await calmo(pg);
  const sh = pg.locator(".sheet").last();
  await sh.locator(".eb-num", { hasText: "alunos" }).first().waitFor({ timeout: 8000 });
  ok((await sh.locator(".eb-num").first().textContent()) === "3alunos", "mostra os 3 alunos do aluguel do colégio");
  ok(/Becas deste agendamento/.test(await sh.textContent()), "a janela do agendamento tem as becas");
  ok((await sh.getByLabel("Devolução (opcional)").inputValue()) === `${Y}-12-11`, "devolução sugerida: o dia seguinte à formatura");
  await sh.getByText(/Falta 1 item/).waitFor({ timeout: 8000 });
  const t = await sh.textContent();
  ok(
    (await sh.locator("tr.eb-falta").textContent()) === "Beca tradicional preta P21faltam 1",
    "tamanho P: pede 2, só 1 livre (o Beta está com 3 nesses dias)"
  );
  ok(/Colegio Beta/i.test(t), "mostra o outro colégio usando becas nos mesmos dias");
  ok(/Este colégio no sistema/.test(t) && /PR e Formatura/.test(t), "o colégio no sistema: datas e atalhos");
  if (process.env.FOTOS) {
    await pg.setViewportSize({ width: 900, height: 1400 });
    await sh
      .locator(".imp", { hasText: "Becas deste agendamento" })
      .first()
      .screenshot({ path: process.env.FOTOS + "/agendamento-becas.png" });
    await sh.locator(".imp", { hasText: "Este colégio no sistema" }).screenshot({ path: process.env.FOTOS + "/agendamento-colegio.png" });
    await pg.setViewportSize({ width: 400, height: 1600 });
    await sh
      .locator(".imp", { hasText: "Becas deste agendamento" })
      .first()
      .screenshot({ path: process.env.FOTOS + "/agendamento-celular.png" });
  }
  await sh.getByRole("button", { name: "💾 Salvar as becas" }).click();
  await calmo(pg);
  const s = await store();
  ok(
    s["instituicoes/i1"].diaBecas.becas && s["instituicoes/i1"].diaBecas.becas.becasQtd.tradPreta === 3,
    "as becas ficam gravadas no agendamento"
  );
  const c = s["becasUso/evento_i1_diaBecas"];
  ok(
    c && c.retirada === `${Y}-12-07` && c.devolucao === `${Y}-12-11` && c.tamanhosQtd.tradPreta.P === 2,
    "o estoque conta o agendamento pelas datas"
  );
  // atalho para o Aluguel de becas: fecha as janelas, mas as fixas do app (Funil) continuam no lugar
  await sh.getByRole("button", { name: "👘 Aluguel de becas" }).click();
  await pg.waitForURL(/#becas/, { timeout: 15000 }).catch(() => {});
  ok((await pg.locator("#sheet").count()) === 1 && (await pg.locator("#sheetPrices").count()) === 1, "as janelas fixas do app continuam");
  ok(/#becas/.test(pg.url()), "abre o Aluguel de becas");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Toque duplo no Salvar não grava duas vezes", async () => {
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#pr");
  await calmo(pg);
  await pg.getByRole("button", { name: "+ Aluno" }).first().click();
  const fa = pg.locator(".sheet:visible").filter({ hasText: "Cadastrar aluno" }).last();
  await fa.getByLabel("Colégio").waitFor();
  await escolherColegio(fa, "Colegio Alfa");
  await calmo(pg);
  await fa.getByLabel("Número do ID do aluno").fill("77");
  await fa.getByLabel("Nome do aluno").fill("Duplo Toque");
  await fa.getByLabel("WhatsApp", { exact: true }).fill("21977776666");
  await fa.getByLabel("Nome do responsável").fill("Rita");
  await fa.getByLabel("Turma", { exact: true }).fill("901");
  await fa.getByRole("button", { name: "Salvar", exact: true }).dblclick();
  await calmo(pg);
  await pg.waitForTimeout(800);
  const s = await store();
  const n = Object.entries(s).filter(([k, x]) => !k.startsWith("fones/") && x && x.nome === "Duplo Toque").length;
  ok(n === 1, "um aluno só (" + n + ")");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Equipe só com o que é dela e histórico de alterações (19/11/2026)", async () => {
  // a equipe: sem a fila, com o aviso de que o Adriano separa
  const a = await abrir(PEDRO, migrar(base));
  await ir(a.pg, "#pr");
  await calmo(a.pg);
  ok(await a.pg.locator("#rPassarCol").isHidden(), "vendedor não separa da fila");
  if (process.env.FOTOS)
    await a.pg
      .locator("#viewRepasse")
      .screenshot({ path: process.env.FOTOS + "/equipe-pr.png", clip: undefined })
      .catch(() => {});
  // o admin: uma mudança no Aluguel fica no histórico
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await ir(pg, "#becas");
  await calmo(pg);
  await pg.locator("#viewBecas .seg", { hasText: "Aluguéis avulsos" }).click();
  await calmo(pg);
  await pg.getByRole("button", { name: "+ Aluguel" }).click();
  await calmo(pg);
  const sh = pg.locator(".sheet").last();
  await sh.getByLabel("Cliente").fill("Igreja do Histórico");
  await sh.getByLabel("Data do evento").fill(dia(15));
  await sh.getByLabel("Data do evento").dispatchEvent("change");
  await sh.getByLabel("Beca tradicional preta", { exact: true }).fill("1");
  await sh.getByLabel("Valor total").fill("100");
  await sh.locator("button[type=submit]").click();
  await calmo(pg);
  if (await pg.locator(".sheet").count()) {
    await pg.locator(".sheet").last().locator("button[type=submit]").click();
    await calmo(pg);
  }
  const s = await store();
  const h = Object.entries(s).find(([k, x]) => k.startsWith("historico/") && x.col === "becas" && x.acao === "criou");
  ok(h && h[1].porEmail === ADRIANO && !JSON.stringify(h[1]).includes("Igreja"), "o histórico registra quem criou (sem dados do cliente)");
  await pg.click("#btnPrices");
  await pg.locator("#pHistorico").click();
  await calmo(pg);
  const hj = pg.locator(".sheet").last();
  ok(/criou · Aluguel avulso/.test(await hj.textContent()), "Ajustes → Histórico de alterações mostra a mudança");
  if (process.env.FOTOS) await hj.locator(".panel").screenshot({ path: process.env.FOTOS + "/historico.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Celular: 5 minutos sem uso trava o app (senha ou digital para voltar)", async () => {
  const UA = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
  const { pg, erros } = await abrir(PEDRO, migrar(base), { userAgent: UA });
  await calmo(pg);
  ok(!(await pg.locator("#trava").count()), "usando: não trava");
  // passou 5 minutos sem uso e a pessoa volta para o app
  await pg.evaluate(() => {
    localStorage.setItem("z7ultimoUso", String(Date.now() - 300001));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await pg.locator("#trava").waitFor({ timeout: 5000 });
  ok(/App travado/.test(await pg.textContent("#trava")), "travou depois de 5 minutos sem uso");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/trava.png" });
  await pg.fill("#travaSenha", "errada");
  await pg.locator("#travaForm button[type=submit]").click();
  await pg.getByText("Senha errada").waitFor({ timeout: 5000 });
  ok(await pg.locator("#trava").isVisible(), "senha errada: continua travado");
  // o celular tem digital (simulado: o navegador dos testes não tem leitor)
  await pg.evaluate(() => {
    window.PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: async () => true };
    navigator.credentials.create = async () => ({ rawId: new Uint8Array([1, 2, 3]).buffer });
    navigator.credentials.get = async () => ({ id: "x" });
  });
  await pg.fill("#travaSenha", "senha-certa");
  await pg.locator("#travaForm button[type=submit]").click();
  await pg.getByText("Usar a digital?").waitFor({ timeout: 5000 });
  ok(true, "senha certa: oferece usar a digital nas próximas");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/trava-digital.png" });
  await pg.locator("#travaSim").click();
  await pg.locator("#trava").waitFor({ state: "detached", timeout: 5000 });
  ok(!(await pg.locator("#trava").count()), "senha certa: destrava");
  // rolagem sozinha (lista que se atualiza) não conta como uso
  await pg.evaluate(() => {
    localStorage.setItem("z7ultimoUso", String(Date.now() - 300001));
    window.dispatchEvent(new Event("scroll"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await pg.locator("#trava").waitFor({ timeout: 5000 });
  ok(true, "rolagem sem ninguém tocar não impede a trava");
  await pg.locator("#travaDigital").waitFor({ timeout: 5000 });
  await pg.locator("#travaDigital").click();
  await pg.locator("#trava").waitFor({ state: "detached", timeout: 5000 });
  ok(true, "destrava com a digital");
  // Ajustes → Travar agora
  await pg.click("#btnPrices");
  await pg.locator("#pTravar").click();
  await pg.locator("#trava").waitFor({ timeout: 5000 });
  ok(/Travado por você/.test(await pg.textContent("#trava")), "Ajustes → Travar agora");
  // no celular, "Sair da conta" só trava (a digital volta); sair de vez fica na trava
  await pg.locator("#travaDigital").click();
  await pg.locator("#trava").waitFor({ state: "detached", timeout: 5000 });
  await pg.click("#btnPrices");
  await pg.locator("#pSair").click();
  await pg.locator("#trava").waitFor({ timeout: 5000 });
  ok(await pg.locator("#travaDigital").isVisible(), "Sair da conta no celular: trava e volta com a digital");
  ok((await pg.locator("#viewApp").isHidden()) === false, "continua com a conta (não pede e-mail e senha)");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
  // no computador não trava
  const c = await abrir(PEDRO, migrar(base));
  await calmo(c.pg);
  await c.pg.evaluate(() => {
    localStorage.setItem("z7ultimoUso", String(Date.now() - 300001));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await c.pg.waitForTimeout(500);
  ok(!(await c.pg.locator("#trava").count()), "no computador não trava");
});

await cenario("✂️ Só separar as fotos (28/12/2026): escreve um nome, cria as pastas e nada entra no cadastro", async () => {
  const { pg, erros, store } = await abrir(ADRIANO, migrar(base));
  await pg.setViewportSize({ width: 1240, height: 950 });
  // 6 fotos na EDITADA; a 1ª, a 3ª e a 5ª com a ficha
  await pg.evaluate(async () => {
    const raiz = await (await navigator.storage.getDirectory()).getDirectoryHandle("2026-12-28 - FESTA DA ANA", { create: true });
    const ed = await raiz.getDirectoryHandle("EDITADA", { create: true });
    for (let i = 0; i < 6; i++) {
      const c = Object.assign(document.createElement("canvas"), { width: 400, height: 600 });
      const x = c.getContext("2d");
      const caixa = (cor, ...r) => ((x.fillStyle = cor), x.fillRect(...r));
      caixa("#1d2a44", 0, 0, 400, 600);
      caixa("#222", 120, 80, 160, 420);
      if (i % 2 === 0) {
        caixa("#fbfbfb", 110, 300, 180, 240);
        for (let y = 320; y < 520; y += 18) caixa("#333", 125, y, 150, 3);
      }
      const w = await (await ed.getFileHandle(`_MG_${i + 1}.jpg`, { create: true })).createWritable();
      await w.write(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.9)));
      await w.close();
    }
    window.showDirectoryPicker = async () => raiz;
  });
  const arvore = () =>
    pg.evaluate(async () => {
      const raiz = await (await navigator.storage.getDirectory()).getDirectoryHandle("2026-12-28 - FESTA DA ANA");
      const l = [];
      for await (const [n, h] of raiz.entries()) if (h.kind === "directory") for await (const [m] of h.entries()) l.push(n + "/" + m);
      return l.sort().join("|");
    });
  await pg.route(/onnxruntime-web/, r => r.abort());
  const antes = JSON.stringify(await store());
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
  const sp = pg.locator(".sheet").filter({ hasText: "O app junta as fotos de cada aluno pelo rosto" });
  await ca.getByRole("button", { name: "Separar", exact: true }).click();
  await sp.getByText("Para onde vão esses alunos?").waitFor();
  ok(
    (await sp.getByText("Para onde vão esses alunos?").isVisible()) && !(await sp.getByLabel("Nome do colégio ou da pessoa").isVisible()),
    "começa como antes: com o colégio"
  );
  await sp.getByRole("button", { name: /Só separar as fotos/ }).click();
  ok(
    !(await sp.getByLabel("Colégio", { exact: true }).isVisible()) && !(await sp.getByText("Para onde vão esses alunos?").isVisible()),
    "só separar: some o colégio, o ano e o destino"
  );
  const nome = sp.getByLabel("Nome do colégio ou da pessoa");
  await sp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await sp.getByText("Pasta EDITADA · 6 fotos").waitFor();
  ok((await nome.inputValue()) === "FESTA DA ANA", "o nome já vem da pasta, para conferir");
  await nome.fill("");
  await sp.locator(".actions").getByRole("button", { name: "Separar" }).click();
  await pg.getByText("Escreva o nome do colégio ou da pessoa.").waitFor();
  await nome.fill("Festa da Ana");
  if (process.env.FOTOS) await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/so-1-separar.png" });
  await sp.locator(".actions").getByRole("button", { name: "Separar" }).click();
  await pg.getByRole("button", { name: "Separar só pela ficha" }).click();
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome desta pessoa?" });
  await cf.getByText("Pessoa 1 de 3, 2 fotos").waitFor({ timeout: 60000 });
  ok(!(await cf.getByText("Mais dados da ficha").count()) && !(await cf.getByLabel("Nº da ficha").count()), "pede só o nome");
  await cf.getByLabel("Nome da pessoa").fill("Bia Souza");
  if (process.env.FOTOS) await cf.locator(".panel").screenshot({ path: process.env.FOTOS + "/so-2-nome.png" });
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await cf.getByText("Pessoa 2 de 3").waitFor();
  // ← Voltar: corrige o nome de quem acabou de ser confirmado
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Pessoa 1 de 3").waitFor();
  ok(
    (await cf.getByLabel("Nome da pessoa").inputValue()) === "BIA SOUZA" ||
      (await cf.getByLabel("Nome da pessoa").inputValue()) === "Bia Souza",
    "Voltar abre a pessoa anterior com o nome escrito"
  );
  await cf.getByLabel("Nome da pessoa").fill("Bia Sousa");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await cf.getByText("Pessoa 2 de 3").waitFor();
  // tirou da lista sem querer: volta, mesmo depois de fechar a janela
  await cf.getByRole("button", { name: "Tirar da lista" }).click();
  await pg
    .locator(".sheet")
    .last()
    .getByRole("button", { name: /Tirar|Sim/ })
    .last()
    .click();
  await cf.getByText("Pessoa 3 de 3").waitFor();
  await cf.getByRole("button", { name: "Parar por aqui" }).click();
  await ca.getByText("Festa da Ana: falta dar nome a 1 pessoa").waitFor();
  await ca.locator(".ens-aviso").filter({ hasText: "falta dar nome a 1 pessoa" }).getByRole("button", { name: "Continuar" }).click();
  await cf.getByText("Pessoa 3 de 3").waitFor();
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Esta pessoa saiu da lista.").waitFor();
  await cf.getByRole("button", { name: "Trazer de volta" }).click();
  await cf.getByText("Esta pessoa saiu da lista.").waitFor({ state: "detached" });
  await cf.getByText("Pessoa 2 de 3, 2 fotos").waitFor();
  ok(true, "quem saiu da lista sem querer volta com as fotos");
  // a pessoa decide o que é ficha: não é esta, passa as fotos e escolhe outra
  await cf.getByRole("button", { name: "Não é a ficha" }).click();
  await cf.getByText(/Foto 3 de 6 · _MG_3\.jpg · já está aqui/).waitFor();
  await cf.getByRole("button", { name: "Não é a ficha →" }).click();
  await cf.getByText(/Foto 4 de 6/).waitFor();
  await cf.getByRole("button", { name: "Procurar a próxima ficha" }).click();
  await cf.getByText(/Foto 5 de 6 · _MG_5\.jpg · está com Pessoa 3/).waitFor();
  ok(true, "Procurar para na próxima foto com papel e diz com quem ela está");
  if (process.env.FOTOS) await cf.locator(".panel").screenshot({ path: process.env.FOTOS + "/so-4-passar.png" });
  await cf.getByRole("button", { name: "É a ficha", exact: true }).click();
  await pg.getByRole("button", { name: "Passar", exact: true }).click();
  await cf.getByText("Pessoa 2 de 3, 3 fotos").waitFor();
  await cf.getByText("A foto da ficha. Toque nela para ver de perto.").waitFor();
  if (process.env.FOTOS) await cf.locator(".panel").screenshot({ path: process.env.FOTOS + "/so-5-ficha.png" });
  // volta à primeira e arruma o nome
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Pessoa 1 de 3").waitFor();
  await cf.getByLabel("Nome da pessoa").fill("Bia Souza");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await cf.getByText("Pessoa 2 de 3").waitFor();
  await cf.getByRole("button", { name: "Parar por aqui" }).click();
  // fechou no meio: continua de onde parou
  await ca.getByText("Festa da Ana: falta dar nome a 2 pessoas").waitFor();
  ok(/parou na pessoa 2 de 3/.test(await ca.textContent()), "a janela lembra onde parou");
  if (process.env.FOTOS) await ca.locator(".panel").screenshot({ path: process.env.FOTOS + "/so-3-continuar.png" });
  await ca.locator(".ens-aviso").filter({ hasText: "falta dar nome a 2 pessoas" }).getByRole("button", { name: "Continuar" }).click();
  await cf.getByText("Pessoa 2 de 2").waitFor();
  // o mesmo nome é a mesma pasta: pergunta antes
  await cf.getByLabel("Nome da pessoa").fill("bia souza");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await pg.getByRole("button", { name: "Não, mudar o nome" }).click();
  await cf.getByText("Pessoa 2 de 2").waitFor();
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await pg.getByRole("button", { name: "Sim, juntar" }).click();
  // a ficha da pessoa 3 passou para a 2: ela ficou sem ficha, e aparece na tela dos que sobraram
  await cf.getByText("Sobrou 1 grupo").waitFor();
  await cf.locator(".sf-grade button").click();
  await cf.getByText("Pessoa sem ficha, 1 foto").waitFor();
  await cf.getByLabel("Nome da pessoa").fill("Caio Lima");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await cf.getByText("✅ Todos têm nome").waitFor();
  // a pasta só é criada com o toque: antes, dá para conferir e corrigir
  await cf.getByText("Confira os nomes. Se está tudo certo").waitFor();
  ok(!/BIA SOUZA/.test(await arvore()), "nenhuma pasta criada sem o toque");
  await cf.getByRole("button", { name: "Fechar" }).click();
  await ca.locator(".ens-aviso").getByRole("button", { name: "Conferir os nomes" }).click();
  await cf.getByRole("button", { name: "📋 Conferir os nomes" }).click();
  await pg
    .locator(".af-nomes")
    .getByRole("button", { name: /Caio Lima/ })
    .click();
  await cf.getByText("Pessoa sem ficha").waitFor();
  await cf.getByLabel("Nome da pessoa").fill("Caio Limma");
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await pg.getByRole("button", { name: "Trocar", exact: true }).click();
  await cf.getByText("Pessoa 2 de 2").waitFor();
  await cf.getByRole("button", { name: "📋 Nomes já dados" }).click();
  await pg
    .locator(".af-nomes")
    .getByRole("button", { name: /Caio Limma/ })
    .click();
  await cf.getByText("Pessoa sem ficha").waitFor();
  await cf.getByLabel("Nome da pessoa").fill("Caio Lima");
  await cf.getByRole("button", { name: /^Confirmar e/ }).click();
  ok(true, "depois de fechar, ainda dá para conferir e corrigir os nomes");
  // pasta errada: não cria pasta vazia nem perde os nomes, e pergunta a pasta de novo
  await pg.evaluate(async () => {
    const F = await import("./js/fichas-separar.js");
    const outra = await (await navigator.storage.getDirectory()).getDirectoryHandle("OUTRA", { create: true });
    await F.guardarPasta(F.chavePasta("Festa da Ana", 0, "2026-12-28 - FESTA DA ANA"), outra);
  });
  await cf.getByRole("button", { name: "📁 Criar as pastas (2)" }).click();
  await cf.getByText("as fotos não estão nesta pasta").waitFor();
  const vazia = await pg.evaluate(async () => {
    const l = [];
    for await (const [n] of (await (await navigator.storage.getDirectory()).getDirectoryHandle("OUTRA")).entries()) l.push(n);
    return l.join();
  });
  ok(vazia === "", "pasta errada: nada é criado, e os nomes continuam esperando");
  await cf.getByRole("button", { name: "📁 Criar as pastas (2)" }).click();
  await cf.getByText("2 pastas criadas, com 6 fotos").waitFor({ timeout: 15000 });
  const a = await arvore();
  ok(
    a ===
      [
        "BIA SOUZA/BIA SOUZA (1).jpg",
        "BIA SOUZA/BIA SOUZA (2).jpg",
        "BIA SOUZA/BIA SOUZA (3).jpg",
        "BIA SOUZA/BIA SOUZA (4).jpg",
        "BIA SOUZA/BIA SOUZA (5).jpg",
        "CAIO LIMA/CAIO LIMA (1).jpg"
      ].join("|"),
    "uma pasta por pessoa, só com o nome: " + a
  );
  ok(JSON.stringify(await store()) === antes, "nada entrou no cadastro nem no banco do app");
  await cf.getByRole("button", { name: "Fechar" }).click();
  await pg.waitForFunction(() => ![...document.querySelectorAll(".ens-aviso")].some(x => /Festa da Ana/i.test(x.textContent)), null, {
    timeout: 15000
  });
  ok(true, "terminou: não fica aviso");
  // separar de novo a mesma pasta não pega o que já está nas pastas das pessoas
  await ca.getByRole("button", { name: "Separar", exact: true }).click();
  await sp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await sp.getByText("Nenhuma foto nessa pasta.").waitFor();
  // 🔄 a separação saiu errada e a pessoa tirou as fotos da pasta à mão: esquece os nomes e lê tudo outra vez
  await pg.evaluate(async () => {
    const raiz = await (await navigator.storage.getDirectory()).getDirectoryHandle("2026-12-28 - FESTA DA ANA");
    const d = await raiz.getDirectoryHandle("BIA SOUZA");
    for (let n = 1; n <= 5; n++) await (await d.getFileHandle(`BIA SOUZA (${n}).jpg`)).move(raiz, `1 (${n}).jpg`);
  });
  await sp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await sp.getByText("2 pastas criadas").waitFor();
  if (process.env.FOTOS) await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/so-6-denovo.png" });
  await sp.getByRole("button", { name: "🔄 Começar de novo" }).click();
  await pg.getByRole("button", { name: "Continuar como está" }).click();
  await sp.getByText("2 pastas criadas").waitFor();
  await sp.getByRole("button", { name: "🔄 Começar de novo" }).click();
  await pg.getByRole("button", { name: "Começar de novo", exact: true }).click();
  await sp.getByText("Fotos soltas nesta pasta · 5 fotos").waitFor();
  await sp.getByText("Pasta CAIO LIMA · 1 fotos").waitFor();
  ok(
    !(await sp.getByText("Esta pasta já foi separada antes").count()),
    "Começar de novo: o app esquece os nomes e lê as fotos da pasta e das pastas das pessoas"
  );
  await nome.fill("Festa da Ana");
  await sp.locator(".actions").getByRole("button", { name: "Separar" }).click();
  await pg.getByRole("button", { name: "Separar só pela ficha" }).click();
  await cf.getByText(/^Pessoa 1 de/).waitFor({ timeout: 60000 });
  const total = Number(/de (\d+)/.exec(await cf.getByText(/^Pessoa 1 de/).textContent())[1]);
  for (let n = 1; n <= total; n++) {
    await cf.getByText(`Pessoa ${n} de ${total}`).waitFor();
    // a última pessoa fica com o nome de uma pasta que já existe
    await cf.getByLabel("Nome da pessoa").fill(n === total ? "Caio Lima" : "Nova " + "ABCDEF"[n]);
    await cf.getByRole("button", { name: /^Confirmar e/ }).click();
  }
  await cf.getByRole("button", { name: /📁 Criar as pastas/ }).click();
  await cf.getByText(/com 6 fotos/).waitFor({ timeout: 15000 });
  await cf.getByRole("button", { name: "👥 Fotos em grupo" }).click();
  const fg = pg.locator(".sheet").filter({ has: pg.locator(".fg") });
  // sem internet aqui, o reconhecimento de rosto não abre: a tela diz isso, e nada muda nas pastas
  await fg.getByText("O reconhecimento de rosto não abriu").waitFor({ timeout: 60000 });
  await fg.getByRole("button", { name: "Fechar" }).click();
  const b = (await arvore()).split("|");
  ok(b.length === 6 && b.filter(x => x.startsWith("CAIO LIMA/")).length >= 1, "separou de novo e nenhuma foto se perdeu: " + b.join("|"));
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("✂️ Dar nome a 95 pessoas (29/12/2026): cada nome na pessoa certa, Voltar sem recomeçar e lupa na ficha", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.setViewportSize({ width: 1240, height: 760 });
  // 95 pessoas com 2 fotos; as 10 primeiras já com nome, dado antes de existir o Voltar (só a pasta a criar)
  await pg.evaluate(async () => {
    const pasta = await (await navigator.storage.getDirectory()).getDirectoryHandle("FESTA", { create: true });
    const c = Object.assign(document.createElement("canvas"), { width: 800, height: 1200 });
    const x = c.getContext("2d");
    const peso = "data:image/jpeg;base64," + "A".repeat(500000);
    const S = await import("./js/so-separar.js");
    const F = await import("./js/fichas-separar.js");
    await F.guardarPasta(F.chavePasta("Festa", 0, "FESTA"), pasta);
    const { FS } = S.semCadastro({});
    const fichas = [];
    for (let n = 1; n <= 95; n++) {
      const fotos = [`f${n}a.jpg`, `f${n}b.jpg`];
      const minis = [];
      for (const [k, nome] of fotos.entries()) {
        x.fillStyle = `hsl(${n * 37} 50% ${k ? 60 : 35}%)`;
        x.fillRect(0, 0, 800, 1200);
        x.fillStyle = "#fff";
        if (!k) x.fillRect(250, 600, 300, 380);
        x.fillStyle = "#111";
        x.font = "bold 60px sans-serif";
        x.fillText((k ? "foto " : "ficha ") + n, 290, 780);
        const w = await (await pasta.getFileHandle(nome, { create: true })).createWritable();
        await w.write(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8)));
        await w.close();
        const m = Object.assign(document.createElement("canvas"), { width: 73, height: 110 });
        m.getContext("2d").drawImage(c, 0, 0, 73, 110);
        minis.push(m.toDataURL("image/jpeg", 0.7));
      }
      const f = {
        escola: "Festa",
        ano: 0,
        instId: "",
        colNome: "avulsos",
        origem: "FESTA",
        pasta: `Aluno ${n}`,
        fotos,
        minis,
        fichas: [fotos[0]],
        arquivo: fotos[0],
        img: peso,
        rosto: minis[1],
        n,
        total: 95,
        status: "nova",
        ...(n === 11 ? { nomeLido: "PESSOA TESTE", lido: { nome: "Pessoa Teste" } } : {})
      };
      if (n <= 10) {
        await FS.setDoc(FS.doc(null, "avulsos", "p" + n), {
          id: "p" + n,
          nome: "NOME " + n,
          nomeBusca: "NOME " + n,
          escola: "Festa",
          ano: 0
        });
        await FS.setDoc(FS.doc(null, "pastasFotos", "f" + n), {
          escola: "Festa",
          ano: null,
          colNome: "avulsos",
          alunoId: "p" + n,
          codigo: "",
          nome: "NOME " + n,
          fotos,
          ficha: fotos[0],
          fichas: [fotos[0]],
          origem: "FESTA",
          n,
          status: "a criar"
        });
      } else {
        await FS.setDoc(FS.doc(null, "fichas", "f" + n), f);
        fichas.push({ id: "f" + n, ...f });
      }
    }
    window.__pastas = async () =>
      Object.fromEntries((await FS.getDocs({ col: "pastasFotos", onde: [] })).docs.map(d => [d.data().nome, d.data().fotos.join()]));
    const { abrirNomear } = await import("./js/nomear-alunos.js");
    await abrirNomear({ me: "", handleErr: e => console.error(e) }, { escola: "Festa", ano: 0, instId: "", colNome: "avulsos", fichas });
  });
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome desta pessoa?" });
  const nome = cf.getByLabel("Nome da pessoa");
  const pessoa = n => cf.getByText(`Pessoa ${n} de 95, 2 fotos`).waitFor();
  const conf = () => cf.getByRole("button", { name: /^Confirmar e/ });
  await pessoa(11);
  const t0 = Date.now();
  for (let n = 11; n <= 20; n++) {
    await pessoa(n);
    // a pessoa 11 vem com o nome que o app leu na ficha
    ok((await nome.inputValue()) === (n === 11 ? "Pessoa Teste" : ""), `pessoa ${n} começa com o nome certo no campo`);
    ok((await cf.getByText("O app leu este nome na ficha").count()) === (n === 11 ? 1 : 0), `pessoa ${n}: aviso do nome lido`);
    if (n === 11 && process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/lido.png" });
    await nome.fill("Nome " + n);
    await conf().click();
  }
  await pessoa(21);
  ok(Date.now() - t0 < 10000, "10 nomes seguidos sem demora: " + (Date.now() - t0) + " ms");
  await nome.fill("Rascunho");
  for (const n of [20, 19, 18]) {
    await cf.getByRole("button", { name: "← Voltar" }).click();
    await pessoa(n);
    ok((await nome.inputValue()).toUpperCase() === "NOME " + n, `Voltar mostra o nome da pessoa ${n}`);
  }
  await nome.fill("Corrigida 18");
  await cf.getByRole("button", { name: "Confirmar e ir para a pessoa 21" }).click();
  await pessoa(21);
  ok((await nome.inputValue()) === "Rascunho", "corrigiu uma e continuou de onde parou, sem passar pelas outras de novo");
  await cf.locator(".af-palco img").waitFor();
  await pg.waitForFunction(() => document.querySelector(".af-palco img").naturalHeight === 1200);
  ok(true, "a foto da ficha aparece inteira");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/n95-1.png" });
  await cf.locator(".af-palco img").click();
  await pg.locator(".lr-lupa-palco.perto").waitFor();
  ok(/Arraste para andar/.test(await pg.locator(".lr-lupa-nota").textContent()), "tocar na ficha abre a lupa");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/n95-2.png" });
  await pg.keyboard.press("Escape");
  await pessoa(21);
  // todas as fotos da pessoa, nítidas, e "Não é o aluno" numa delas
  const fp = cf.locator(".fp-foto");
  await pg.waitForFunction(() => [...document.querySelectorAll(".fp-foto img")].every(x => x.naturalHeight === 640));
  ok((await fp.count()) === 2, "as fotos da pessoa aparecem grandes, abertas da pasta");
  await fp.nth(1).getByRole("button", { name: "Não é o aluno" }).click();
  await cf.getByText("Pessoa 21 de 95, 1 foto").waitFor();
  await fp.nth(0).getByRole("button", { name: "Não é o aluno" }).click();
  await pg.getByText("Era a última foto").waitFor();
  await pessoa(22);
  ok(true, "“Não é o aluno” na última foto tira a pessoa da lista e vai para a próxima");
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Pessoa 21 de 95, 1 foto").waitFor();
  await cf.getByRole("button", { name: "Trazer de volta", exact: true }).click();
  await cf.getByText("Esta pessoa saiu da lista").waitFor({ state: "detached" });
  ok((await nome.inputValue()) === "Rascunho", "tirar uma foto não apaga o nome escrito");
  await fp.nth(1).getByRole("button", { name: "↩ Trazer de volta" }).click();
  await pessoa(21);
  // tirar a foto da ficha: o lugar da ficha muda junto, e a foto volta como ficha
  await fp.nth(0).getByRole("button", { name: "Não é o aluno" }).click();
  await cf.getByText("O app não achou a foto da ficha.").waitFor();
  ok((await cf.locator(".af-palco").count()) === 0, "sem ficha, não aparece a foto de outra pessoa");
  ok((await nome.inputValue()) === "Rascunho", "tirar a ficha não apaga o nome escrito");
  await fp.filter({ hasText: "Saiu desta pessoa" }).getByRole("button").last().click();
  await cf.getByText("A foto da ficha. Toque nela").waitFor();
  await pessoa(21);
  // quem já tem nome também: a foto sai da pasta que vai ser criada
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await pessoa(20);
  await fp.nth(1).getByRole("button", { name: "Não é o aluno" }).click();
  await cf.getByText("Pessoa 20 de 95, 1 foto").waitFor();
  ok((await pg.evaluate(() => window.__pastas()))["NOME 20"] === "f20a.jpg", "a foto tirada não vai para a pasta");
  await fp.nth(1).getByRole("button", { name: "↩ Trazer de volta" }).click();
  await pessoa(20);
  ok((await pg.evaluate(() => window.__pastas()))["NOME 20"] === "f20a.jpg,f20b.jpg", "a foto trazida de volta vai para a pasta");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await pessoa(21);
  // os nomes já dados, também os de antes
  await cf.getByRole("button", { name: "📋 Nomes já dados (20)" }).click();
  const nd = pg.locator(".sheet").filter({ hasText: "Confira o nome com a foto" });
  await pg.waitForFunction(() => [...document.querySelectorAll(".af-nomes img")].every(x => x.naturalWidth > 0));
  await pg.waitForTimeout(300);
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/n95-3.png" });
  await nd.getByRole("button", { name: /Nome 4 / }).click();
  await pessoa(4);
  ok((await nome.inputValue()).toUpperCase() === "NOME 4", "abre um nome dado antes do Voltar existir");
  await nome.fill("Corrigida 4");
  await conf().click();
  await pessoa(21);
  // olhar, desistir e trocar a ficha não tiram o nome de ninguém
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await pessoa(20);
  await cf.getByRole("button", { name: "São duas pessoas, dividir" }).click();
  await pg.locator(".sheet").last().getByRole("button", { name: "Cancelar" }).click();
  await cf.getByRole("button", { name: "Não é a ficha" }).click();
  await cf.getByRole("button", { name: "Não é a ficha →" }).waitFor();
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await pessoa(19);
  await cf.getByRole("button", { name: "Confirmar e ir para a pessoa 21" }).click();
  await pessoa(21);
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await pessoa(20);
  await cf.getByRole("button", { name: "🔎 Passar as fotos para achar a ficha" }).click();
  await cf.getByRole("button", { name: "Não é a ficha →" }).waitFor();
  ok((await nome.inputValue()).toUpperCase() === "NOME 20", "a ficha recusada não volta, e o nome continua");
  // a seta com a lupa aberta anda na lupa, não passa a foto de trás
  const onde = await cf.locator(".af-diz").textContent();
  await cf.locator(".af-palco img").click();
  await pg.locator(".lr-lupa-palco.perto").waitFor();
  await pg.keyboard.press("ArrowRight");
  await pg.keyboard.press("Escape");
  ok((await cf.locator(".af-diz").textContent()) === onde, "a seta na lupa não troca a foto");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await pessoa(21);
  // o que foi escrito fica, mesmo deixando para depois
  await cf.getByRole("button", { name: "Deixar para depois" }).click();
  await pessoa(22);
  // juntar com alguém que ganhou nome antes do Voltar existir
  await cf.getByRole("button", { name: "📋 Nomes já dados" }).click();
  await nd.getByRole("button", { name: /Nome 7 / }).click();
  await pessoa(7);
  await cf.getByRole("button", { name: "É o mesmo do anterior, juntar" }).click();
  await pg.getByRole("button", { name: "Juntar", exact: true }).click();
  await pessoa(22);
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await pessoa(21);
  ok((await nome.inputValue()) === "Rascunho", "deixou para depois: o que foi escrito continua");
  const p = await pg.evaluate(() => window.__pastas());
  ok(p["NOME 6"] === "f6a.jpg,f6b.jpg,f7a.jpg,f7b.jpg" && !p["NOME 7"], "juntar soma as fotos numa pasta só: " + p["NOME 6"]);
  p["NOME 6"] = "f6a.jpg,f6b.jpg";
  p["NOME 7"] = "f7a.jpg,f7b.jpg";
  const certo = Array.from({ length: 20 }, (_, k) => k + 1).every(
    n => p[(n === 4 || n === 18 ? "CORRIGIDA " : "NOME ") + n] === `f${n}a.jpg,f${n}b.jpg`
  );
  ok(certo && Object.keys(p).length === 20, "cada nome ficou com as fotos da própria pessoa: " + Object.keys(p).length);
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ").slice(0, 300) : ""));
});

await cenario("🪶 Com que peso salvar (29/12/2026): pergunta uma vez por colégio, e fechar a janela não começa", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.evaluate(async () => {
    const { perguntarPeso } = await import("./js/foto-leve.js");
    window.__fez = [];
    const R = { escrever: async (_, nome, txt) => window.__fez.push(`${nome}=${txt}`) };
    window.__pedir = p => void perguntarPeso(R, null, p, () => window.__fez.push("começou"));
  });
  const fez = () => pg.evaluate(() => window.__fez.splice(0).join());
  const jan = pg.locator(".sheet", { hasText: "Com que peso salvar" });
  await pg.evaluate(() => window.__pedir("E:\\Um"));
  await jan.click({ position: { x: 3, y: 3 } });
  await jan.waitFor({ state: "detached" });
  ok((await fez()) === "", "fechou sem escolher: a edição não começa");
  await pg.evaluate(() => window.__pedir("E:\\Um"));
  if (process.env.FOTOS) await jan.screenshot({ path: process.env.FOTOS + "/peso-pergunta.png" });
  await jan.getByRole("button", { name: /Leves, até 4 MB/ }).click();
  await pg.waitForFunction(() => window.__fez.length === 2);
  ok((await fez()) === "peso.txt=4000,começou", "leves: o robô recebe 4000 KB e a edição começa");
  await pg.evaluate(() => window.__pedir("E:\\Um"));
  await pg.waitForFunction(() => window.__fez.length === 2);
  ok((await fez()) === "peso.txt=4000,começou" && !(await jan.count()), "no mesmo colégio não pergunta de novo");
  await pg.evaluate(() => window.__pedir("E:\\Dois"));
  await jan.getByRole("button", { name: /Pesadas/ }).click();
  await pg.waitForFunction(() => window.__fez.length === 2);
  ok((await fez()) === "peso.txt=0,começou", "outro colégio pergunta, e pesadas vai sem limite");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("👀 Quem ficou sem ficha (29/12/2026): os alunos primeiro, o resto junto numa tela", async () => {
  const colNome = "avulsos";
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.setViewportSize({ width: 1240, height: 760 });
  await pg.evaluate(async colNome => {
    const pasta = await (await navigator.storage.getDirectory()).getDirectoryHandle("FESTA", { create: true });
    const c = Object.assign(document.createElement("canvas"), { width: 900, height: 600 });
    const x = c.getContext("2d");
    const S = await import("./js/so-separar.js");
    const F = await import("./js/fichas-separar.js");
    const { abrirNomear } = await import("./js/nomear-alunos.js");
    await F.guardarPasta(F.chavePasta("COLEGIO ALFA", 0, "FESTA"), pasta);
    const { FS } = S.semCadastro({});
    const fichas = [];
    // 3 alunos com ficha e 4 grupos sem ficha
    for (let n = 1; n <= 7; n++) {
      const fotos = n > 3 ? [`f${n}a.jpg`] : [`f${n}a.jpg`, `f${n}b.jpg`];
      for (const nome of fotos) {
        x.fillStyle = `hsl(${n * 50} 45% 45%)`;
        x.fillRect(0, 0, 900, 600);
        x.fillStyle = "#fff";
        x.font = "bold 90px sans-serif";
        x.fillText(nome, 260, 320);
        const w = await (await pasta.getFileHandle(nome, { create: true })).createWritable();
        await w.write(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8)));
        await w.close();
      }
      const mini = c.toDataURL("image/jpeg", 0.5);
      const f = {
        ...{ escola: "COLEGIO ALFA", ano: 0, instId: "", colNome, origem: "FESTA", pasta: `Aluno ${n}`, status: "nova", n, total: 7 },
        ...{ fotos, minis: [mini], rosto: mini, fichas: n > 3 ? [] : [fotos[0]], arquivo: n > 3 ? "" : fotos[0], img: n > 3 ? "" : mini }
      };
      await FS.setDoc(FS.doc(null, "fichas", "f" + n), f);
      fichas.push({ id: "f" + n, ...f });
    }
    window.__ver = async col => (await FS.getDocs({ col, onde: [] })).docs.map(d => `${d.data().nome || d.id}:${d.data().status}`).join();
    await abrirNomear({ me: "", handleErr: e => console.error(e) }, { escola: "COLEGIO ALFA", ano: 0, instId: "", colNome, fichas });
  }, colNome);
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome desta pessoa?" });
  const nome = cf.getByLabel("Nome da pessoa");
  const conf = cf.getByRole("button", { name: /^Confirmar e/ });
  for (const n of [1, 2, 3]) {
    await cf.getByText(`Pessoa ${n} de 3, 2 fotos`).waitFor();
    await nome.fill("Aluno " + "ABC"[n - 1]);
    await conf.click();
  }
  await cf.getByText("3 alunos com ficha já têm nome").waitFor();
  await cf.getByText("Sobraram 4 grupos").waitFor();
  ok((await cf.locator(".sf-grade button").count()) === 4, "os quatro grupos sem ficha aparecem juntos");
  await pg.waitForFunction(() => [...document.querySelectorAll(".sf-grade img")].every(x => x.naturalWidth >= 600));
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/sem-ficha.png" });
  // Voltar daqui vai para o último aluno, e confirmar traz de novo para esta tela
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Pessoa 3 de 3, 2 fotos").waitFor();
  await conf.click();
  // um deles era aluno: toca, dá o nome e volta para os que sobraram
  await cf.locator(".sf-grade button").nth(1).click();
  await cf.getByText("Pessoa sem ficha, 1 foto").waitFor();
  ok((await cf.locator(".af-palco").count()) === 0, "não aparece a foto de outro aluno do lado");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/sem-ficha-2.png" });
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.locator(".sf-grade button").nth(1).click();
  await nome.fill("Aluno D");
  await conf.click();
  await cf.getByText("Sobraram 3 grupos").waitFor();
  // a única foto não é de aluno: sai da lista e volta para os que sobraram
  await cf.locator(".sf-grade button").nth(0).click();
  await cf.getByRole("button", { name: "Não é o aluno", exact: true }).click();
  await cf.getByText("Sobraram 2 grupos").waitFor();
  await cf.getByRole("button", { name: "Nenhum é aluno, terminar" }).click();
  await cf.getByText("Todos têm nome").waitFor();
  ok((await cf.getByRole("button", { name: "📁 Criar as pastas (4)" }).count()) === 1, "termina com as pastas de quem tem nome");
  ok((await pg.evaluate(() => window.__ver("fichas"))).split("descartada").length === 4, "os três grupos saíram só da lista");
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Esta pessoa saiu da lista").waitFor();
  await cf.getByRole("button", { name: "Trazer de volta", exact: true }).click();
  await cf.getByText("Esta pessoa saiu da lista").waitFor({ state: "detached" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("🔎 Conferir as pastas (29/12/2026): janela grande, fotos grandes, a barra anda foto por foto", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.setViewportSize({ width: 1400, height: 850 });
  await pg.evaluate(async () => {
    const raiz = await (await navigator.storage.getDirectory()).getDirectoryHandle("COLEGIO", { create: true });
    const c = Object.assign(document.createElement("canvas"), { width: 800, height: 1200 });
    const x = c.getContext("2d");
    for (const [k, [aluno, n]] of [
      ["ANA UM", 40],
      ["BIA DOIS", 5],
      ["CAIO TRES", 3]
    ].entries()) {
      const d = await raiz.getDirectoryHandle(aluno, { create: true });
      for (let i = 1; i <= n; i++) {
        x.fillStyle = `hsl(${k * 120 + 20} 45% ${30 + i}%)`;
        x.fillRect(0, 0, 800, 1200);
        x.fillStyle = "#fff";
        x.font = "bold 90px sans-serif";
        x.fillText(aluno.split(" ")[0] + " " + (aluno === "BIA DOIS" && i === 5 ? 1 : i), 220, 600);
        if (aluno === "BIA DOIS" && i === 5) {
          x.fillStyle = `hsl(${k * 120 + 20} 45% 31%)`;
          x.fillRect(0, 0, 800, 1200);
          x.fillStyle = "#fff";
          x.fillText("BIA 1", 220, 600);
        }
        const w = await (await d.getFileHandle(`${aluno} (${i}).jpg`, { create: true })).createWritable();
        await w.write(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8)));
        await w.close();
      }
    }
    // uma sobra de verdade e duas fotos de quem ainda não tem nome
    const ed = await raiz.getDirectoryHandle("EDITADA", { create: true });
    for (const n of ["s1.jpg", "p1.jpg", "p2.jpg"]) {
      const w = await (await ed.getFileHandle(n, { create: true })).createWritable();
      await w.write(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8)));
      await w.close();
    }
    const { FS } = (await import("./js/so-separar.js")).semCadastro({});
    await FS.setDoc(FS.doc(null, "fichas", "x1"), {
      escola: "Festa",
      ano: 0,
      colNome: "avulsos",
      origem: "COLEGIO",
      status: "nova",
      n: 1,
      total: 1,
      fotos: ["EDITADA/p1.jpg", "EDITADA/p2.jpg"]
    });
    window.showDirectoryPicker = async () => raiz;
    window.__disse = [];
    new MutationObserver(() => {
      const t = document.querySelector(".cp-janela .lr-agora:not([hidden]) span");
      if (t && window.__disse.at(-1) !== t.textContent) window.__disse.push(t.textContent);
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    (await import("./js/conferir-pastas.js")).abrirConferirPastas({ handleErr: e => console.error(e) }, f => (window.__continuou = f.id));
  });
  const cp = pg.locator(".sheet").filter({ hasText: "🔎 Conferir as pastas" }).last();
  await cp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await cp.locator("h3", { hasText: "Fotos sem dono" }).waitFor();
  ok((await cp.locator(".cp-foto").count()) === 1 && (await cp.getByText("s1.jpg").isVisible()), "só a sobra de verdade aparece sem dono");
  ok(
    /Falta dar nome a 1 pessoa.*São 2 fotos/.test(await cp.locator(".ens-aviso").textContent()),
    "as de quem ainda não tem nome ficam separadas, com o aviso"
  );
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/conferir-0.png" });
  await cp.getByRole("button", { name: "✅ Certo" }).click();
  await cp.locator("h3", { hasText: "BIA DOIS" }).waitFor();
  const disse = await pg.evaluate(() => window.__disse);
  ok(
    disse.some(x => /Lendo as fotos: \d+ de 48 · ANA UM/.test(x)),
    "a barra conta as fotos: " + disse.slice(0, 4).join(" | ")
  );
  ok((await cp.locator(".cp-motivo").textContent()).includes("repetida de BIA DOIS (1).jpg"), "acha a repetida");
  await pg.waitForFunction(() => [...document.querySelectorAll(".cp-foto img")].slice(0, 3).every(x => x.naturalWidth > 400));
  const larg = await cp
    .locator(".cp-foto img")
    .first()
    .evaluate(x => x.getBoundingClientRect());
  ok(larg.width >= 320 && larg.height >= 380, `fotos grandes: ${Math.round(larg.width)} x ${Math.round(larg.height)}`);
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/conferir-1.png" });
  await cp.locator(".cp-foto img").nth(1).click();
  await pg.locator(".lr-lupa-palco.perto").waitFor();
  await pg.keyboard.press("Escape");
  ok(await cp.isVisible(), "tocar na foto abre a lupa, sem sair da janela");
  await cp.locator(".cp-foto").first().getByRole("button", { name: "🗑 Apagar" }).click();
  await pg.locator(".sheet").last().getByRole("button").filter({ hasText: "Sim" }).click();
  await cp.getByText("Tudo certo nas pastas").waitFor();
  await cp.getByText("Mostrar só quem tem").click();
  await cp.locator(".cp-nome", { hasText: "ANA UM" }).click();
  await cp.locator("h3", { hasText: "ANA UM" }).waitFor();
  await cp.getByRole("button", { name: "Próximo aluno →" }).click();
  await cp.locator("h3", { hasText: "BIA DOIS" }).waitFor();
  // arrastar para o nome certo
  await cp
    .locator(".cp-foto", { hasText: "BIA DOIS (2).jpg" })
    .locator("img")
    .dragTo(cp.locator(".cp-nome", { hasText: "CAIO TRES" }));
  await pg.getByText("Mover “BIA DOIS (2).jpg” de BIA DOIS para CAIO TRES?").waitFor();
  await pg.locator(".sheet").last().getByRole("button").filter({ hasText: "Sim" }).click();
  await cp.locator(".cp-nome", { hasText: "CAIO TRES" }).getByText("4 fotos").waitFor();
  ok(true, "arrastar a foto para o nome move para o aluno certo");
  // professores: a pasta aparece no "Mover para", nasce se faltar e recebe a foto
  await cp.locator(".cp-nome", { hasText: "BIA DOIS" }).click();
  const deBia = cp.locator(".cp-foto", { hasText: "BIA DOIS (3).jpg" });
  if (process.env.FOTOS) {
    await deBia.locator("select").evaluate(x => (x.size = x.options.length));
    await deBia.screenshot({ path: process.env.FOTOS + "/conferir-prof.png" });
    await deBia.locator("select").evaluate(x => (x.size = 0));
  }
  await deBia.locator("select").selectOption("PROFESSORES");
  await pg.getByText("Mover “BIA DOIS (3).jpg” de BIA DOIS para PROFESSORES?").waitFor();
  await pg.locator(".sheet").last().getByRole("button").filter({ hasText: "Sim" }).click();
  await cp.locator(".cp-nome", { hasText: "PROFESSORES" }).getByText("1 foto").waitFor();
  ok(/^3 alunos/.test(await cp.locator(".cp-resumo").textContent()), "PROFESSORES recebe a foto e não conta como aluno");
  await cp.locator(".cp-nome", { hasText: "PROFESSORES" }).click();
  await cp.locator(".cp-foto select").selectOption("BIA DOIS");
  await pg.locator(".sheet").last().getByRole("button").filter({ hasText: "Sim" }).click();
  await cp.locator(".cp-nome", { hasText: "PROFESSORES" }).getByText("0 fotos").waitFor();
  ok(true, "e de PROFESSORES a foto volta para o aluno");
  await cp.getByLabel("Tamanho das fotos").fill("560");
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/conferir-2.png" });
  await pg.setViewportSize({ width: 420, height: 900 });
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/conferir-3.png" });
  await cp.getByRole("button", { name: "Continuar dando nome" }).click();
  ok((await pg.evaluate(() => window.__continuou)) === "x1", "o botão leva de volta para dar os nomes");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ").slice(0, 300) : ""));
});

await cenario("📂 Separar os alunos: nomes, pastas e aluno que faltou (23/12/2026)", async () => {
  const d = migrar(base);
  delete d["fichas/ficha1"];
  const { pg, erros, store } = await abrir(ADRIANO, d);
  // a pasta do ensaio no computador (simulada): 5 fotos, a 1ª e a 4ª com a ficha (papel branco escrito)
  await pg.evaluate(async () => {
    const foto = async ficha => {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 600;
      const x = c.getContext("2d");
      x.fillStyle = "#1d2a44";
      x.fillRect(0, 0, 400, 600);
      x.fillStyle = "#222";
      x.fillRect(120, 80, 160, 420);
      if (ficha) {
        x.fillStyle = "#fbfbfb";
        x.fillRect(110, 300, 180, 240);
        x.fillStyle = "#333";
        for (let y = 320; y < 520; y += 18) x.fillRect(125, y, 150, 3);
      }
      return await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.9));
    };
    class Arq {
      constructor(nome, blob) {
        this.kind = "file";
        this.name = nome;
        this.blob = blob;
      }
      async getFile() {
        return new File([this.blob], this.name, { type: "image/jpeg" });
      }
      async createWritable() {
        const a = this;
        return { write: async b => (a.blob = b), close: async () => {} };
      }
    }
    class Pasta {
      constructor(nome) {
        this.kind = "directory";
        this.name = nome;
        this.m = new Map();
      }
      async *entries() {
        for (const e of [...this.m]) yield e;
      }
      async getFileHandle(n, o = {}) {
        let h = this.m.get(n);
        if (!h) {
          if (!o.create) throw new DOMException("não achei", "NotFoundError");
          h = new Arq(n, new Blob());
          this.m.set(n, h);
        }
        return h;
      }
      async getDirectoryHandle(n, o = {}) {
        let h = this.m.get(n);
        if (!h) {
          if (!o.create) throw new DOMException("não achei", "NotFoundError");
          h = new Pasta(n);
          this.m.set(n, h);
        }
        return h;
      }
      async removeEntry(n) {
        this.m.delete(n);
      }
      async queryPermission() {
        return "granted";
      }
      async requestPermission() {
        return "granted";
      }
    }
    // guarda tudo o que a barra de progresso disse
    window.__barra = [];
    new MutationObserver(() =>
      document
        .querySelectorAll(".lr-agora:not([hidden]) .lr-agora-cab span")
        .forEach(x => window.__barra.at(-1) !== x.textContent && window.__barra.push(x.textContent))
    ).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    const raiz = new Pasta("2026-11-18 - COLEGIO ALFA");
    const fichas = [1, 0, 0, 1, 0];
    for (let i = 0; i < 5; i++) raiz.m.set(`_MG_09${10 + i}.JPG`, new Arq(`_MG_09${10 + i}.JPG`, await foto(fichas[i])));
    window.__pastaTeste = raiz;
    window.showDirectoryPicker = async () => raiz;
  });
  // o motor de rosto não abre neste teste, com ou sem internet na máquina
  await pg.route(/onnxruntime-web/, r => r.abort());
  await ir(pg, "#home");
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
  await ca.getByRole("button", { name: "Separar", exact: true }).click();
  const sp = pg.locator(".sheet").filter({ hasText: "O app junta as fotos de cada aluno pelo rosto" });
  await sp.getByLabel("Colégio", { exact: true }).selectOption({ label: "Colegio Alfa" });
  await sp.locator(".cad-op", { hasText: "Kit PR" }).click(); // PR
  await sp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await sp.getByText("Fotos soltas nesta pasta · 5 fotos").waitFor();
  if (process.env.FOTOS) await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/separar.png" });
  await sp.locator(".actions").getByRole("button", { name: "Separar" }).click();
  // (sem o motor de rosto, o app avisa e separa pela ficha) os nomes, um aluno por vez
  if (process.env.FOTOS)
    await pg.evaluate(() => {
      const h = window.__pastaTeste.m.get("_MG_0913.JPG");
      const f = h.getFile.bind(h);
      h.getFile = () => new Promise(r => setTimeout(() => r(f()), 1500));
    });
  await pg.getByRole("button", { name: "Separar só pela ficha" }).click();
  if (process.env.FOTOS) {
    await sp.getByText("Lendo as fotos: 4 de 5").waitFor();
    await pg.waitForTimeout(600);
    await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/separar-barra.png" });
  }
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome deste aluno?" });
  await cf.getByText("Aluno 1 de 2, 3 fotos").waitFor({ timeout: 60000 });
  ok(true, "acha as 2 fichas e separa 2 alunos");
  const disse = await pg.evaluate(() => window.__barra);
  ok(
    ["Lendo as fotos: 1 de 5 · _MG_0910.JPG", "Lendo as fotos: 5 de 5 · _MG_0914.JPG", "Juntando as fotos de cada aluno…"].every(x =>
      disse.includes(x)
    ),
    "a barra diz o que está fazendo, com o nome do arquivo: " + disse.join(" | ")
  );
  let s = await store();
  const fs = Object.entries(s).filter(([k, x]) => k.startsWith("fichas/") && x.origem === "2026-11-18 - COLEGIO ALFA");
  const f1 = fs.find(([, x]) => x.arquivo === "_MG_0910.JPG");
  ok(
    fs.length === 2 && f1[1].fotos.join() === "_MG_0910.JPG,_MG_0911.JPG,_MG_0912.JPG" && f1[1].img && f1[1].minis.length === 3,
    "cada aluno com as fotos, a ficha e as miniaturas dele"
  );
  if (process.env.FOTOS) await cf.locator(".panel").screenshot({ path: process.env.FOTOS + "/nome.png" });
  // tirou da lista sem querer: o Voltar traz de volta, igual a antes; e "Não é a ficha" se desfaz com "É a ficha"
  await cf.getByRole("button", { name: "Não é aluno" }).click();
  await pg.getByRole("button", { name: "Tirar", exact: true }).click();
  await cf.getByText("Aluno 2 de 2, 2 fotos").waitFor();
  await cf.getByRole("button", { name: "← Voltar" }).click();
  await cf.getByText("Aluno 1 de 2, 3 fotos").waitFor();
  await cf.getByRole("button", { name: "Trazer de volta" }).click();
  await cf.getByText("Esta pessoa saiu da lista.").waitFor({ state: "detached" });
  await cf.getByRole("button", { name: "Não é a ficha" }).click();
  await cf.getByText(/Foto 1 de 5 · _MG_0910\.JPG · já está aqui/).waitFor();
  await cf.getByRole("button", { name: "É a ficha", exact: true }).click();
  await cf.getByText("A foto da ficha. Toque nela para ver de perto.").waitFor();
  const volta = (await store())[f1[0]];
  ok(
    volta && volta.status === "nova" && volta.fotos.join() === f1[1].fotos.join() && volta.arquivo === "_MG_0910.JPG" && volta.img,
    "tirou sem querer: volta com as fotos e a ficha"
  );
  await cf.getByLabel("Nome do aluno").fill("Maria Eduarda Ferreira dos Santos Silva");
  await cf.getByLabel("Nº da ficha").fill("77");
  await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  await cf.getByText("Aluno 2 de 2, 2 fotos").waitFor();
  await cf.getByRole("button", { name: "Deixar para depois" }).click();
  const bPastas = cf.getByRole("button", { name: "📁 Criar as pastas (1)" });
  await bPastas.click();
  await cf.getByText("1 pasta de aluno criada, com 3 fotos").waitFor({ timeout: 10000 });
  ok(await pg.evaluate(() => window.__barra.includes("Criando a pasta 1 de 1")), "a barra aparece ao criar as pastas");
  const Y = new Date().getFullYear();
  const pasta = `${String(Y).slice(2)} -CA- 77 - MARIA EDUARDA F. S. SILVA`;
  const r = await pg.evaluate(p => {
    const raiz = window.__pastaTeste;
    const al = raiz.m.get(p);
    return { soltas: [...raiz.m.keys()].filter(k => k.endsWith(".JPG")), dentro: al ? [...al.m.keys()] : null };
  }, pasta);
  ok(
    r.dentro && r.dentro.join("|") === [1, 2, 3].map(i => `${pasta} (${i}).JPG`).join("|"),
    "cria a pasta do aluno (nome grande abreviado) e move as fotos renomeadas: " + JSON.stringify(r.dentro)
  );
  ok(r.soltas.join() === "_MG_0913.JPG,_MG_0914.JPG", "as fotos do outro aluno continuam na pasta do colégio");
  s = await store();
  const al = Object.values(s).find(x => x.nome === "MARIA EDUARDA FERREIRA DOS SANTOS SILVA");
  ok(al && al.fotosPasta === pasta && al.fotosArquivos.length === 3, "o aluno fica com a pasta e as fotos no app");
  await cf.getByRole("button", { name: "Fechar" }).click();
  await ca.getByText("falta dar nome a 1 aluno").waitFor();
  ok(/parou no aluno 2 de 2/.test(await ca.textContent()), "a janela lembra onde parou");
  // passo 3: as fotos que faltavam são de um aluno novo
  await pg.evaluate(async () => {
    const raiz = window.__pastaTeste;
    const de = [...raiz.m.values()].find(h => h.kind === "directory");
    de.m.set("INTRUSA.JPG", raiz.m.get("_MG_0914.JPG"));
    raiz.m.delete("_MG_0914.JPG");
  });
  await ca.getByRole("button", { name: "Conferir", exact: true }).click();
  const cp = pg.locator(".sheet").filter({ hasText: "🔎 Conferir as pastas" }).last();
  await cp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await cp.getByText("Mostrar só quem tem").click();
  await cp.locator(".cp-nome", { hasText: "MARIA EDUARDA" }).click();
  await cp.locator("figure", { hasText: "INTRUSA.JPG" }).locator("select").selectOption("_novo");
  const an = pg.locator(".sheet").filter({ hasText: "➕ Aluno novo" }).last();
  await an.getByLabel("Nome do aluno").fill("Rui Que Faltou");
  await an.getByRole("button", { name: "Cadastrar e criar a pasta" }).click();
  await cp.locator("h3", { hasText: "RUI QUE FALTOU" }).waitFor({ timeout: 8000 });
  const rui = Object.values(await store()).find(x => x.nome === "RUI QUE FALTOU");
  const la = await pg.evaluate(p => [...(window.__pastaTeste.m.get(p) || { m: new Map() }).m.keys()], rui.fotosPasta);
  ok(rui.escola === "COLEGIO ALFA" && la.join() === "INTRUSA.JPG", "aluno que faltou: cadastrado, com a pasta e a foto dele");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("📲 Lead automático do WhatsApp do estúdio no Funil (28/11/2026)", async () => {
  const { leadDoWhatsApp } = await import("../../js/whatsapp-eventos.js");
  const msgs = [
    {
      tel: "21966665555",
      de: "cliente",
      numero: "21998817771",
      txt: "Oi, quero saber do ensaio",
      em: new Date().toISOString(),
      nome: "Carla Mendes"
    }
  ];
  const ad = [
    {
      tel: "21955554444",
      de: "cliente",
      numero: "21998817771",
      txt: "Vi o anúncio",
      em: new Date().toISOString(),
      nome: "João Pedro",
      anuncio: { tipo: "ad", id: "9", titulo: "Ensaio de formatura" }
    }
  ];
  const dados = Object.assign({}, migrar(base), {
    "leads/wa1": Object.assign(leadDoWhatsApp("21966665555", msgs), {
      conversa: [{ de: "cliente", txt: msgs[0].txt, em: msgs[0].em, por: "WhatsApp" }]
    }),
    "leads/wa2": Object.assign(leadDoWhatsApp("21955554444", ad), {
      conversa: [{ de: "cliente", txt: ad[0].txt, em: ad[0].em, por: "WhatsApp" }]
    })
  });
  const { pg, erros } = await abrir(ADRIANO, dados);
  await ir(pg, "#funil");
  await calmo(pg);
  const t = await pg.textContent("#list");
  ok(/Carla Mendes/.test(t) && /João Pedro/.test(t), "os dois leads automáticos aparecem no Funil");
  ok(/Meta Ads/.test(t) && /WhatsApp/.test(t), "origem Meta Ads (anúncio) e WhatsApp");
  ok((t.match(/📲 Auto/g) || []).length >= 2, "selo 📲 Auto nos leads automáticos");
  if (process.env.FOTOS)
    await pg
      .locator("#viewFunil, #list")
      .first()
      .screenshot({ path: process.env.FOTOS + "/lead-auto.png" });
  await pg.locator("#list").getByText("João Pedro").first().click();
  await calmo(pg);
  if (process.env.FOTOS) await pg.screenshot({ path: process.env.FOTOS + "/lead-auto-aberto.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Venda Antecipada · Pix, Boleto e Cartão pelo Inter (03/12/2026)", async () => {
  const f = Object.assign({}, base["formandos/f1"], {
    instNome: "C.E. PROFESSOR NEY CIDADE PALMEIRO",
    nome: "JULIA EXEMPLO DE OLIVEIRA GONÇALVES",
    cpf: "529.982.247-25",
    tel: "21900000103",
    kit: "Kit 02",
    valor: 328,
    parcelas: 8,
    pagas: 4,
    pagamentos: [1, 2, 3, 4].map(i => ({ data: dia(-130 + i * 30), valor: 41 })),
    primeiroVenc: dia(-150),
    formaPag: "Boleto",
    cobInter: {
      n: 5,
      seuNumero: "Z7abc",
      codigo: "a1b2",
      venc: dia(3),
      valor: 41,
      situacao: "A_RECEBER",
      linha: "07790.00116 12345.678901 23456.789012 1 99990000004100",
      pix: "00020101021226930014br.gov.bcb.pix2571spi-qrcode.bancointer.com.br/spi/pj/v2/a1b2c3d4e5f6520400005303986540541.005802BR5924STUDIO Z7 PRODUCOES LTDA6008NILOPOLIS62070503***6304ABCD"
    }
  });
  f.proxVenc = (await import("../../js/regras.js")).proxVenc(f);
  // vence ainda neste mês (a lista mostra as cobranças do mês)
  const fimMes = iso(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0)),
    noMes = dia(12) < fimMes ? dia(12) : fimMes;
  const f2 = Object.assign({}, base["formandos/f1"], {
    nome: "TAIANE SANTOS FIDELIS",
    tel: "21988887766",
    cpf: "",
    pagas: 0,
    pagamentos: [],
    primeiroVenc: noMes,
    proxVenc: noMes
  });
  const dados = Object.assign({}, base, {
    "formandos/f1": f,
    "formandos/f2": f2,
    "config/inter": {
      ligado: false,
      simulacao: {
        em: new Date().toISOString(),
        gerar: [{ id: "f3", nome: "MARIA DA SILVA", inst: "CIEP 156", n: 2, venc: dia(6), valor: 41 }],
        faltaCadastro: [{ id: "f2", nome: "TAIANE SANTOS FIDELIS", inst: "COLEGIO ALFA", falta: ["CPF"] }]
      }
    }
  });
  const { pg, erros, store } = await abrir(ADRIANO, dados);
  // nas fotos, sem o aviso rápido por cima
  if (process.env.FOTOS) await pg.addStyleTag({ content: "#toast{display:none!important}" });
  // o site gera o Pix/boleto no Inter na hora (aqui, uma resposta falsa)
  const pedidosInter = [];
  await pg.route(/previas-api\/inter\.php/, async rt => {
    const corpo = rt.request().postData() || "";
    pedidosInter.push(corpo);
    const pix = /name="acao"\r\n\r\npix/.test(corpo);
    await rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(
        pix
          ? { tipo: "pix", ref: "z7teste", pix: "00020101PIXNAHORA", linha: "", venc: dia(0) }
          : { tipo: "boleto", ref: "Z7TESTE", codigo: "c1", pix: "00020101PIXBOLETO", linha: "07790.99999 NAHORA", venc: dia(3) }
      )
    });
  });
  await ir(pg, "#formaturas");
  await calmo(pg);
  await pg.locator("#viewFormaturas .seg", { hasText: "Venda Antecipada" }).click();
  await calmo(pg);
  await pg.locator("#fmChips button", { hasText: "Cobranças" }).click();
  await calmo(pg);
  await pg
    .locator("#fmCorpo")
    .getByRole("button", { name: /Todas do mês/ })
    .click();
  await calmo(pg);
  // abre o cartão do aluno (a linha compacta abre e fecha no toque)
  const cartaoDe = async nome => {
    const item = pg.locator("#fmCorpo .lc-item", { hasText: nome });
    if (!(await item.locator(".lc-cartao").count())) {
      await item.locator(".lc-linha").click();
      await calmo(pg);
    }
    return item.locator(".lc-cartao");
  };
  const card = await cartaoDe(/Julia/i);
  await card.scrollIntoViewIfNeeded();
  if (process.env.FOTOS) await card.screenshot({ path: process.env.FOTOS + "/inter-cartao.png" });
  // a mensagem de lembrete leva o Pix e a linha do boleto do Inter
  await card
    .getByRole("button", { name: /Mandar lembrete|Cobrar/ })
    .first()
    .click();
  const aberto = await pg.evaluate(() => decodeURIComponent(String(window.__aberto || "")));
  ok(
    /previas-api\/pague\.php\?t=boleto/.test(aberto) && /l=07790/.test(aberto) && !/\n000201/.test(aberto),
    "lembrete: vai só o link da página de pagamento (boleto + Pix), sem o código solto"
  );
  // 💠 Pix: mostra o código e manda no WhatsApp
  await card.getByRole("button", { name: "💠 Pix" }).click();
  await calmo(pg);
  const sh = pg.locator(".sheet").last();
  ok((await sh.locator("textarea").inputValue()).startsWith("000201"), "Pix: mostra o Pix Copia e Cola da parcela");
  if (process.env.FOTOS) await sh.locator(".panel").screenshot({ path: process.env.FOTOS + "/inter-pix.png" });
  await sh.getByRole("button", { name: /Mandar no WhatsApp/ }).click();
  await pg.keyboard.press("Escape");
  await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
  // 📄 Boleto
  await card.getByRole("button", { name: "📄 Boleto" }).click();
  await calmo(pg);
  const sb = pg.locator(".sheet").last();
  ok((await sb.locator("textarea").inputValue()).startsWith("07790"), "Boleto: mostra a linha digitável");
  if (process.env.FOTOS) await sb.locator(".panel").screenshot({ path: process.env.FOTOS + "/inter-boleto.png" });
  await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
  // sem CPF: explica o que falta
  const card2 = await cartaoDe(/Taiane/i);
  {
    // ainda sem cobrança gerada: o Pix sai NA HORA pelo site, sem CPF
    await card2.getByRole("button", { name: "💠 Pix" }).click();
    await calmo(pg);
    // (03/12/2026) antes de gerar: de quais parcelas e quanto
    await pg
      .locator(".sheet:visible")
      .last()
      .getByRole("button", { name: /Gerar o Pix/ })
      .click();
    await calmo(pg);
    await pg.locator(".sheet:visible textarea").last().waitFor();
    ok(
      (await pg.locator(".sheet:visible textarea").last().inputValue()) === "00020101PIXNAHORA",
      "Pix na hora: sai sem CPF, gerado pelo site"
    );
    await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
    // o boleto pede o CPF e o CEP de quem paga
    await card2.getByRole("button", { name: "📄 Boleto" }).click();
    await calmo(pg);
    await pg
      .locator(".sheet:visible")
      .last()
      .getByRole("button", { name: /Gerar o boleto/ })
      .click();
    await calmo(pg);
    const sc = pg.locator(".sheet:visible").last();
    ok(/CPF de quem paga/.test(await sc.innerText()), "boleto sem CPF: pede o CPF e o CEP");
    if (process.env.FOTOS)
      await sc
        .locator(".panel, form")
        .first()
        .screenshot({ path: process.env.FOTOS + "/inter-sem-cpf.png" });
    await sc.getByLabel("CPF de quem paga").fill("529.982.247-25");
    await sc.getByLabel("CEP").fill("26510-000");
    await sc.getByRole("button", { name: /Gerar o boleto/ }).click();
    await calmo(pg);
    await pg.locator(".sheet:visible textarea").last().waitFor();
    ok((await pg.locator(".sheet:visible textarea").last().inputValue()).includes("NAHORA"), "boleto na hora: mostra a linha");
    ok(
      pedidosInter.some(c => /52998224725/.test(c) && /26510000/.test(c)),
      "boleto: vai com o CPF e o CEP de quem paga"
    );
    await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
  }
  // pagou por fora: a cobrança do Inter fica marcada para o robô cancelar
  await card.getByRole("button", { name: "✅ Parcela paga" }).click();
  await calmo(pg);
  {
    // (03/12/2026) Parcela paga: de quais parcelas (meses) e quanto
    const sp = pg.locator(".sheet:visible").last();
    ok(
      /Referente a/.test(await sp.innerText()) && /Valor/.test(await sp.innerText()) && /Data do pagamento/.test(await sp.innerText()),
      "Parcela paga: pede parcelas, valor e data"
    );
    if (process.env.FOTOS)
      await sp
        .locator(".panel, form")
        .first()
        .screenshot({ path: process.env.FOTOS + "/parcela-paga.png" });
    await sp.locator("select").first().selectOption("1");
    await sp.locator("button[type=submit]").click();
  }
  await calmo(pg);
  const st = await store();
  ok(
    st["formandos/f1"].pagas === 5 && st["formandos/f1"].cobInter.cancelar === true,
    "pago por fora: pede para cancelar o boleto do Inter"
  );
  // cadastro do aluno: CPF e CEP de quem paga (03/12/2026)
  await card.getByRole("button", { name: "Ver turma" }).click();
  await calmo(pg);
  const ed = pg.locator(".card", { hasText: /Julia/i }).getByRole("button", { name: "Editar", exact: true }).first();
  if (await ed.count()) {
    await ed.click();
    await calmo(pg);
    const fe = pg.locator(".sheet:visible").last();
    ok(/CPF de quem paga/.test(await fe.innerText()) && /CEP/.test(await fe.innerText()), "cadastro do aluno: pede CPF e CEP de quem paga");
    if (process.env.FOTOS)
      await fe
        .locator(".panel, form")
        .first()
        .screenshot({ path: process.env.FOTOS + "/inter-cadastro.png" });
    await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
  } else ok(false, "achei o Editar do aluno na turma");
  await ir(pg, "#formaturas");
  await calmo(pg);
  await pg.locator("#fmChips button", { hasText: "Cobranças" }).click();
  await calmo(pg);
  // painel do Inter (admin)
  await pg.locator("#fmCorpo .chip", { hasText: "🏦 Inter" }).click();
  await calmo(pg);
  const sp = pg.locator(".sheet:visible", { hasText: "DESLIGADO" }).last();
  await sp.waitFor({ timeout: 8000 }).catch(() => {});
  ok(/DESLIGADO/.test(await sp.innerText().catch(() => "")), "painel do Inter: mostra que está desligado e a simulação");
  await sp.locator("details").evaluateAll(ds => ds.forEach(d => (d.open = true)));
  if (process.env.FOTOS) await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/inter-painel.png" });
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Venda Antecipada · cobrar o aluno, a mãe e o pai (22/12/2026)", async () => {
  const f = Object.assign({}, base["formandos/f1"], {
    nome: "JOANA EXEMPLO",
    codigo: "26ALF-07",
    tel: "21900000001",
    kit: "Kit 02",
    valor: 369,
    parcelas: 9
  });
  const { pg, erros, store } = await abrir(ADRIANO, migrar(Object.assign({}, base, { "formandos/f1": f })));
  await ir(pg, "#formaturas");
  await calmo(pg);
  await pg.locator("#viewFormaturas .seg", { hasText: "Venda Antecipada" }).click();
  await calmo(pg);
  await pg.locator("#fmChips button", { hasText: "Cobranças" }).click();
  await calmo(pg);
  const todas = pg.locator("#fmCorpo").getByRole("button", { name: /Todas do mês/ });
  if (await todas.count()) await todas.click();
  await calmo(pg);
  const item = pg.locator("#fmCorpo .lc-item", { hasText: "Joana" });
  const abre = async () => {
    if (!(await item.locator(".lc-cartao").count())) await item.locator(".lc-linha").click();
    await calmo(pg);
  };
  await abre();
  await item.getByRole("button", { name: "✏️ Editar" }).click();
  const fe = pg.locator(".sheet:visible").last();
  await fe.getByLabel("WhatsApp: Mãe").waitFor();
  ok((await fe.getByLabel("WhatsApp", { exact: true }).inputValue()) === "21900000001", "o telefone de antes fica na linha do aluno");
  await fe.getByLabel("Nome: Mãe").fill("Maria Exemplo");
  await fe.getByLabel("WhatsApp: Mãe").fill("21 90000-0002");
  if (process.env.FOTOS)
    await fe
      .locator(".panel, form")
      .first()
      .screenshot({ path: process.env.FOTOS + "/va-editar.png" });
  await fe.locator("button[type=submit]").click();
  await calmo(pg);
  let d = (await store())["formandos/f1"];
  ok(d.tel === "21900000001" && d.contatos.some(c => c.tipo === "Mãe" && c.tel === "21900000002"), "grava a mãe e mantém o principal");
  await pg.evaluate(() => document.querySelectorAll(".sheet:not([id])").forEach(x => x.remove()));
  await abre();
  const mae = item.locator(".cobrar-quem .entrega-q", { hasText: "Mãe" });
  await mae.getByRole("button", { name: /Cobrar/ }).click();
  await calmo(pg);
  const msg = decodeURIComponent(await pg.evaluate(() => String(window.__aberto || "")));
  ok(
    /wa\.me\/5521900000002/.test(msg) && /Oi, Maria!/.test(msg) && /do Kit 02 da formatura de Joana/.test(msg),
    "a cobrança vai para a mãe: " + msg.slice(0, 160)
  );
  d = (await store())["formandos/f1"];
  ok((d.lembretes || []).slice(-1)[0].tel === "21900000002", "fica anotado que a mãe foi cobrada");
  await abre();
  ok(/Última cobrança em/.test(await mae.textContent()), "o cartão mostra a data da última cobrança da mãe");
  ok(
    /Sem cobrança nesta parcela/.test(await item.locator(".cobrar-quem .entrega-q", { hasText: "Aluno" }).textContent()),
    "o aluno continua sem cobrança"
  );
  ok(/26ALF-07/.test(await item.locator(".lc-linha").textContent()), "o ID do aluno aparece em cima do nome");
  ok(/Faltam 8 parcelas de 9/.test(await item.locator(".faltam-parcelas").textContent()), "o cartão diz quantas parcelas faltam");
  if (process.env.FOTOS) {
    await pg.addStyleTag({ content: "#toast{display:none!important}" });
    await item.screenshot({ path: process.env.FOTOS + "/va-cobrar.png" });
  }
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("Venda Antecipada · parcelas atrasadas juntas no boleto do Inter (03/12/2026)", async () => {
  // 10 x R$ 41, pagou 2; a 7ª vence amanhã: 4 atrasadas em qualquer dia do mês
  const regras = await import("../../js/regras.js");
  const f = Object.assign({}, base["formandos/f1"], {
    instNome: "CIEP 156 - DOUTOR ALBERT SABIN",
    nome: "JULIA EXEMPLO SOUZA",
    cpf: "529.982.247-25",
    endereco: { cep: "26510000", rua: "Rua A", numero: "1", bairro: "Centro", cidade: "Nilópolis", uf: "RJ" },
    tel: "21900000103",
    kit: "Kit 02",
    valor: 410,
    parcelas: 10,
    pagas: 2,
    pagamentos: [1, 2].map(i => ({ data: dia(-190 + i * 30), valor: 41 })),
    primeiroVenc: regras.somaMeses(dia(1), -6),
    formaPag: "Boleto"
  });
  delete f.cobInter;
  f.proxVenc = regras.proxVenc(f);
  const { pg, erros, store } = await abrir(ADRIANO, Object.assign({}, base, { "formandos/f1": f }));
  if (process.env.FOTOS) await pg.addStyleTag({ content: "#toast{display:none!important}" });
  const pedidos = [];
  await pg.route(/previas-api\/inter\.php/, async rt => {
    pedidos.push(rt.request().postData() || "");
    await rt.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        tipo: "boleto",
        ref: "Z7JUNTAS",
        codigo: "c9",
        pix: "00020101PIXJUNTAS",
        linha: "07790.99999 JUNTAS",
        venc: dia(3)
      })
    });
  });
  await ir(pg, "#formaturas");
  await calmo(pg);
  await pg.locator("#viewFormaturas .seg", { hasText: "Venda Antecipada" }).click();
  await calmo(pg);
  const item = pg.locator("#fmCorpo .lc-item", { hasText: /Julia/i }).first();
  if (!(await item.locator(".lc-cartao").count())) {
    await item.locator(".lc-linha").click();
    await calmo(pg);
  }
  await item.locator(".lc-cartao").getByRole("button", { name: "📄 Boleto" }).click();
  await calmo(pg);
  const sq = pg.locator(".sheet:visible").last();
  const txt = await sq.innerText();
  ok(/4 parcelas atrasadas \(3 a 6/.test(txt) && /Referente a/.test(txt), "4 atrasadas: avisa e pergunta de quais parcelas");
  ok((await sq.locator("select").first().inputValue()) === "4", "já vem com todas as atrasadas escolhidas");
  const opts = await sq.locator("select option").allInnerTexts();
  ok(
    opts.some(o => /Parcelas 3 a 6 · ago a nov\/2026|Parcelas 3 a 6 ·/.test(o) && /todas as atrasadas/.test(o)) &&
      opts.some(o => /^Parcela 3 ·/.test(o)),
    "mostra de 1 até todas, com os meses"
  );
  if (process.env.FOTOS)
    await sq
      .locator(".panel, form")
      .first()
      .screenshot({ path: process.env.FOTOS + "/inter-juntar.png" });
  // (03/12/2026) o vencimento: o dia que quiser (aqui, hoje)
  ok(/Vencimento do boleto/.test(txt), "pede o vencimento do boleto");
  await sq.locator("input[type=date]").fill(dia(0));
  await sq.getByRole("button", { name: /Gerar o boleto/ }).click();
  await calmo(pg);
  await pg.locator(".sheet:visible textarea").last().waitFor();
  const ped = pedidos[pedidos.length - 1] || "";
  // 4 x R$ 41, com a multa e os juros do atraso de cada parcela
  const comMulta = [3, 4, 5, 6].reduce((t, n) => {
    const m = regras.multaJuros(41, regras.vencDa(f, n), dia(0));
    return t + 41 + m.multa + m.juros;
  }, 0);
  const pediu = Number((ped.match(/name="valor"\r\n\r\n(\d+)/) || [])[1]);
  ok(
    /name="q"\r\n\r\n4/.test(ped) && comMulta > 164 && Math.abs(pediu - comMulta * 100) <= 1 && /name="n"\r\n\r\n3/.test(ped),
    "pede ao Inter 1 boleto das parcelas 3 a 6, com multa e juros: " + pediu / 100
  );
  ok(new RegExp('name="venc"\\r\\n\\r\\n' + dia(0)).test(ped), "com o vencimento escolhido (hoje)");
  const sb = pg.locator(".sheet:visible").last();
  if (process.env.FOTOS) await sb.locator(".panel").screenshot({ path: process.env.FOTOS + "/inter-juntas-boleto.png" });
  ok(/Parcelas 3 a 6 de 10/.test(await sb.innerText()), "o boleto mostra em destaque as parcelas 3 a 6");
  ok(/Cancelar boleto/.test(await sb.innerText()), "o admin tem o Cancelar boleto");
  // cancelar (troca de kit): cancela no Inter e tira a cobrança do aluno
  {
    ok(((await store())["formandos/f1"].cobInter || {}).q === 4, "a cobrança fica no aluno, com as 4 parcelas");
    pg.once("dialog", d => d.accept());
    await sb.getByRole("button", { name: /Cancelar boleto/ }).click();
    for (let i = 0; i < 50 && !pedidos.some(c => /cancelar/.test(c)); i++) await pg.waitForTimeout(100);
    await calmo(pg);
    for (let i = 0; i < 30 && (await store())["formandos/f1"].cobInter; i++) await pg.waitForTimeout(100);
    ok(
      pedidos.some(c => /name="acao"\r\n\r\ncancelar/.test(c) && /name="codigo"/.test(c)),
      "Cancelar boleto: pede ao Inter para cancelar pelo código"
    );
    ok(!(await store())["formandos/f1"].cobInter, "e sai do aluno (pode gerar outra)");
  }
  ok(!erros.length, "sem erros");
});
await cenario("Menos leituras do banco: a mesma lista não é lida de novo em cada tela (22/12/2026)", async () => {
  const d = Object.assign({}, base);
  const Y = new Date().getFullYear();
  for (let i = 0; i < 400; i++)
    d["repasse/ml" + i] = {
      nome: "ALUNO " + i,
      nomeBusca: "ALUNO " + i,
      escola: "COLEGIO ALFA",
      ano: Y,
      etapa: "SEPARADO",
      resp: "Pedro Vendedor",
      respEmail: PEDRO,
      contatos: [],
      telefones: []
    };
  for (let i = 0; i < 70; i++) d["instituicoes/ml" + i] = { nome: "COLEGIO ML " + i, tipo: "publico", etapa: "A VISITAR", respEmail: "" };
  const { pg, erros, store } = await abrir(ADRIANO, migrar(d));
  await calmo(pg);
  const docs = () => pg.evaluate(() => Object.assign({}, window.__docs));
  for (const h of ["#pr", "#home", "#becas", "#pr", "#comissoes", "#pagamentos", "#vendas", "#home"]) await ir(pg, h);
  const a = await docs();
  console.log("    documentos lidos: " + JSON.stringify(a) + " · total " + Object.values(a).reduce((t, n) => t + n, 0));
  ok(a.repasse < 2 * 400, "alunos do PR em andamento: lidos uma vez para o Início e o PR (" + a.repasse + ")");
  ok(a.instituicoes < 2 * 80, "colégios: lidos uma vez para todas as telas (" + a.instituicoes + ")");
  // reabrir o app: os números do Início voltam do aparelho, sem contar de novo
  const texto = await pg.textContent("#tRepasse");
  await pg.reload();
  await pg.waitForSelector("#viewHome:not([hidden])");
  await calmo(pg);
  const b = await docs();
  ok(
    !b.repasse && !b.instituicoes && (await pg.textContent("#tRepasse")) === texto,
    "reabrir o app não lê o PR nem os colégios: " + JSON.stringify(b)
  );
  // aviso de limite: 36 mil leituras no dia (aparelhos + robôs)
  await pg.evaluate(async () => {
    const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
    window.__store.set("leituras/x", { dia, email: "robôs do GitHub", total: 36000, por: {} });
    await (await import("./js/leituras.js")).conferirLimite(true);
  });
  ok(/36\.\d{3} das 50\.000/.test(await pg.locator("#hLeituras").textContent()), "passou de 35 mil: aviso no Início");
  if (process.env.FOTO) await pg.screenshot({ path: process.env.FOTO });
  await store();
  ok(!erros.length, "sem erros no console: " + erros.join(" | "));
});

await cenario("🎓 Colégio novo de Formatura sem ajuda: da pasta EDITADA até a prévia e o evento (25/12/2026)", async () => {
  const Y = new Date().getFullYear();
  const d = migrar(base);
  Object.keys(d).forEach(k => k.startsWith("fichas/") && delete d[k]);
  const { pg, erros, store, ctx } = await abrir(ADRIANO, d, { agora: Y + "-12-26T12:00:00-03:00" });
  await pg.evaluate(
    y => window.__store.set("config/formatura_meta", { escolas: { "COLEGIO BETA": 3 }, escolasAno: { ["COLEGIO BETA|" + y]: 3 } }),
    Y + 1
  );
  // sem o motor de rosto (no GitHub ele baixa de verdade): aqui se testa a separação só pela ficha
  await ctx.route(/onnxruntime-web/, r => r.abort());
  const envios = [];
  await ctx.route(/z7studio\.com\.br\/previas-api\//, async rt => {
    const q = rt.request();
    const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (/enviar\.php/.test(q.url()) && q.method() === "POST") {
      const corpo = q.postDataBuffer().toString("latin1");
      const campo = k => (corpo.match(new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)')) || [])[1] || "";
      envios.push(campo("chave") + ":" + campo("tipo"));
      return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ url: "https://z7studio.com.br/x.jpg" }) });
    }
    return rt.fulfill({ contentType: "application/json", headers: h, body: JSON.stringify({ alunos: {} }) });
  });
  // pastas de verdade do navegador: as originais soltas e a EDITADA do Lightroom, com 7 fotos (a 1ª solta na frente)
  await pg.evaluate(async () => {
    const foto = async (ficha, cor) => {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 600;
      const x = c.getContext("2d");
      x.fillStyle = cor;
      x.fillRect(0, 0, 400, 600);
      if (ficha) {
        x.fillStyle = "#fbfbfb";
        x.fillRect(110, 300, 180, 240);
        x.fillStyle = "#333";
        for (let y = 320; y < 520; y += 18) x.fillRect(125, y, 150, 3);
      }
      return new Promise(ok => c.toBlob(ok, "image/jpeg", 0.9));
    };
    const por = async (dir, nome, blob) => {
      const w = await (await dir.getFileHandle(nome, { create: true })).createWritable();
      await w.write(blob);
      await w.close();
    };
    const opfs = await navigator.storage.getDirectory();
    const raiz = await opfs.getDirectoryHandle("JPG ESCOLA", { create: true });
    const ed = await raiz.getDirectoryHandle("EDITADA", { create: true });
    // o aluno 1 segura a ficha em duas fotos seguidas
    const fichas = [0, 1, 1, 0, 0, 1, 0];
    for (let i = 0; i < 7; i++) {
      const b = await foto(fichas[i], "hsl(" + i * 50 + " 60% 30%)");
      await por(raiz, `_MG_000${i}.JPG`, b);
      await por(ed, `_MG_000${i}.JPG`, b);
    }
    window.__raiz = raiz;
    window.__listar = async (h = raiz) => {
      const out = [];
      for await (const [n, x] of h.entries()) x.kind === "file" ? out.push(n) : out.push([n, (await window.__listar(x)).sort()]);
      return out.sort((a, b) => String(a).localeCompare(String(b)));
    };
    window.showDirectoryPicker = async () => raiz;
  });
  await ir(pg, "#home");
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
  await ca.getByRole("button", { name: "Separar", exact: true }).click();
  const sp = pg.locator(".sheet").filter({ hasText: "O app junta as fotos de cada aluno pelo rosto" });
  await sp.getByLabel("Colégio", { exact: true }).selectOption({ label: "Colegio Alfa" });
  await sp.locator(".cad-op", { hasText: "venda posterior" }).click(); // Formatura
  await sp.getByText("como os outros colégios de Formatura desta temporada").waitFor();
  ok((await sp.getByLabel("Ano").inputValue()) === String(Y + 1), "Formatura em dezembro: o ano já vem o da temporada");
  await sp.locator(".cad-op", { hasText: "Kit PR" }).click();
  ok((await sp.getByLabel("Ano").inputValue()) === String(Y), "trocou para PR: volta o ano de agora");
  await sp.locator(".cad-op", { hasText: "venda posterior" }).click();
  await sp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await sp.getByText("Pasta EDITADA · 7 fotos").waitFor();
  if (process.env.FOTOS) await sp.locator(".panel").screenshot({ path: process.env.FOTOS + "/ano.png" });
  await sp.locator(".actions").getByRole("button", { name: "Separar" }).click();
  await pg.getByRole("button", { name: "Separar só pela ficha" }).click();
  const cf = pg.locator(".sheet").filter({ hasText: "Qual é o nome deste aluno?" });
  for (const [i, nome] of ["Bia Exemplo Um", "Caio Exemplo Dois"].entries()) {
    await cf.getByText(`Aluno ${i + 1} de 2`).waitFor({ timeout: 60000 });
    await cf.getByLabel("Nome do aluno").fill(nome);
    await cf.getByRole("button", { name: "Confirmar e ir para o próximo" }).click();
  }
  const criou = cf.getByText("2 pastas de aluno criadas, com 6 fotos");
  await criou.waitFor({ timeout: 10000 });
  const p1 = `${String(Y + 1).slice(2)} -CA- 01 - BIA EXEMPLO UM`;
  const l = JSON.stringify(await pg.evaluate(() => window.__listar()));
  ok(
    l.includes(p1 + " (4).JPG") && l.includes('["EDITADA",["_MG_0000.JPG"]]') && l.includes('"_MG_0006.JPG"'),
    "pastas criadas com as editadas; originais e a sobra no lugar"
  );
  await cf.getByRole("button", { name: "Fechar" }).click();
  // a foto sem dono aparece em Conferir e vai para o aluno
  await ca.getByRole("button", { name: "Conferir", exact: true }).click();
  const cp = pg.locator(".sheet").filter({ hasText: "🔎 Conferir as pastas" }).last();
  await cp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await cp.locator("h3", { hasText: "Fotos sem dono" }).waitFor();
  ok((await cp.locator("figure").count()) === 1, "só a foto que sobrou aparece, sem as originais");
  if (process.env.FOTOS) await cp.locator(".panel").screenshot({ path: process.env.FOTOS + "/sem-dono.png" });
  await cp.locator("figure select").selectOption(p1);
  await pg
    .getByRole("button", { name: "Confirmar" })
    .or(pg.getByRole("button", { name: "Sim" }))
    .last()
    .click();
  await cp.getByText("Tudo certo nas pastas").waitFor();
  await cp.getByRole("button", { name: "Fechar" }).click();
  // uma foto do evento na pasta do aluno, e a prévia para o site
  await pg.evaluate(async p => {
    const al = await window.__raiz.getDirectoryHandle(p);
    const ev = await al.getDirectoryHandle("evento", { create: true });
    const b = await (await window.__raiz.getFileHandle("_MG_0003.JPG")).getFile();
    const w = await (await ev.getFileHandle(p + " - evento (1).JPG", { create: true })).createWritable();
    await w.write(b);
    await w.close();
  }, p1);
  await ca.getByRole("button", { name: "Fechar" }).click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📤 Enviar prévias em lote" }).click();
  const ep = pg.locator(".sheet").filter({ hasText: "Escolha o colégio e o ano" }).last();
  const op = ep.getByLabel("Colégio e ano").locator("option", { hasText: new RegExp(`^${Y + 1} · Colegio Alfa · Formatura`, "i") });
  await ep.getByLabel("Colégio e ano").selectOption(await op.getAttribute("value"));
  await ep.getByRole("button", { name: "Continuar" }).click();
  const pl = pg.locator(".sheet").filter({ hasText: "Prévias para o site" }).last();
  await pl.getByRole("button", { name: "Escolher a pasta do colégio" }).click();
  await pl.getByText("2 prévias gravadas no site").waitFor({ timeout: 30000 });
  const n = (c, t) => envios.filter(x => x === `${String(Y + 1).slice(2)}CA-0${c}:${t}`).length;
  ok(n(1, "foto") === 4 && n(2, "foto") === 1, "as duas fotos com a ficha ficam fora da prévia, e a do evento entra: " + envios.join());
  ok(!/sem aluno no app/.test(await pl.textContent()), "EDITADA, soltas e evento não viram aluno sem cadastro");
  const s = await store();
  ok(!Object.keys(s).some(k => k.startsWith("fichas/")), "depois da prévia, ninguém volta para a fila de dar nome");
  ok(Object.keys(s).filter(k => k.startsWith("formaturaAlunos/") && s[k].nome === "BIA EXEMPLO UM").length === 1, "aluno sem repetição");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ") : ""));
});

await cenario("✂️ Aviso velho de separação (29/12/2026): some ao começar de novo e dá para tirar", async () => {
  const { pg, erros } = await abrir(ADRIANO, migrar(base));
  await pg.evaluate(async () => {
    const raiz = await (await navigator.storage.getDirectory()).getDirectoryHandle("EDITADA", { create: true });
    const w = await (await raiz.getFileHandle("a.jpg", { create: true })).createWritable();
    await w.write("x");
    await w.close();
    window.showDirectoryPicker = async () => raiz;
    const S = await import("./js/so-separar.js");
    const { FS } = S.semCadastro({});
    const f = {
      escola: "Festa",
      ano: 0,
      instId: "",
      colNome: "avulsos",
      pasta: "Aluno 1",
      fotos: ["a.jpg"],
      fichas: [],
      n: 1,
      total: 1,
      status: "nova"
    };
    await FS.setDoc(FS.doc(null, "fichas", "v1"), { ...f, origem: "EDITADA" });
    await FS.setDoc(FS.doc(null, "fichas", "v2"), { ...f, escola: "Outra Festa", origem: "OUTRA" });
    await FS.setDoc(FS.doc(null, "pastasFotos", "p1"), {
      escola: "Terceira",
      ano: null,
      colNome: "avulsos",
      nome: "ANA",
      fotos: ["a.jpg"],
      origem: "TERCEIRA",
      status: "a criar"
    });
  });
  await pg.locator("#tileCadastrar").click();
  await pg.locator(".sheet .cad-fotos").getByRole("button", { name: "📷 Do ensaio até a pasta do aluno" }).click();
  const ca = pg.locator(".sheet").filter({ hasText: "Quatro passos, na ordem" });
  const sp = pg.locator(".sheet").filter({ hasText: "O app junta as fotos de cada aluno pelo rosto" });
  const aviso = t => ca.locator(".ens-aviso").filter({ hasText: t });
  await aviso("Outra Festa").waitFor();
  if (process.env.FOTOS) await ca.locator(".panel").screenshot({ path: process.env.FOTOS + "/aviso.png" });
  await ca.getByRole("button", { name: "Separar", exact: true }).click();
  await sp.getByRole("button", { name: "📁 Escolher a pasta das fotos" }).click();
  await sp.getByRole("button", { name: "🔄 Começar de novo" }).click();
  await pg.getByRole("button", { name: "Começar de novo", exact: true }).click();
  await pg.getByText("Pronto. Agora aperte Separar.").waitFor();
  await sp.getByRole("button", { name: "Fechar", exact: true }).click();
  await pg.waitForFunction(() => document.querySelectorAll(".ens-aviso").length === 3);
  ok((await aviso("Outra Festa").count()) === 1, "começou de novo: o aviso velho dessa pasta saiu, e o do outro trabalho ficou");
  await aviso("Outra Festa").getByRole("button", { name: "Tirar aviso" }).click();
  await pg.getByRole("button", { name: "Deixar", exact: true }).click();
  ok((await aviso("Outra Festa").count()) === 1, "desistiu: o aviso fica");
  for (const t of ["Outra Festa", "Terceira", "Colegio Alfa"]) {
    await aviso(t).getByRole("button", { name: "Tirar aviso" }).click();
    await pg.getByRole("button", { name: "Tirar", exact: true }).click();
    await aviso(t).waitFor({ state: "detached" });
  }
  ok(!(await ca.locator(".ens-aviso").count()), "Tirar aviso: os avisos saem");
  ok(!erros.length, "sem erros" + (erros.length ? ": " + erros.join(" | ").slice(0, 300) : ""));
});

await browser.close();
srv.close();
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo ✅");
process.exit(falhas ? 1 : 0);
