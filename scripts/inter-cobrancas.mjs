// 🏦 Cobranças pelo Banco Inter (03/12/2026): boleto com Pix, gerado sozinho e com baixa automática.
// Roda no GitHub a cada 10 minutos (inter-cobrancas.yml). Três passos:
//  1. BAIXA: pergunta ao Inter o que foi pago nos últimos dias e registra a parcela no formando (Pix ou Boleto),
//     com aviso no celular do Adriano, da Luciana e de quem atende o aluno.
//  2. CANCELA: parcela que alguém registrou à mão (pagou por fora) tem a cobrança do Inter cancelada, para a
//     família não pagar duas vezes.
//  3. GERA: a próxima parcela de cada formando, quando vence em até 10 dias (ou já venceu), ou quando o admin tocou
//     em "Gerar agora". O Pix Copia e Cola e a linha digitável ficam no formando (cobInter) para os botões do app.
// Chave geral: config/inter.ligado. Desligado = SIMULAÇÃO: não gera, não cancela e não dá baixa; só grava em
// config/inter.simulacao o que faria (o app mostra para conferir antes de ligar).
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { DONOS } from "./config.mjs";
import { conectar, seuNumero, ambiente } from "./inter-api.mjs";
import { pagasDe, vencsDe, valorParcela, nParcelas, somaDias, brl } from "../js/regras.js";
import {
  parcelaParaEmitir,
  faltaParaEmitir,
  corpoCobranca,
  cobInterDe,
  formaInter,
  aberta,
  patchPagoInter,
  pagoDeNovo,
  diaDoPagamento,
  JANELA_DIAS,
  registrarParcelas,
  vencsDaCobranca,
  cobrancaJaPaga
} from "../js/inter-regras.js";
import { contarLeituras } from "./leituras.mjs";

const APP_URL = (process.env.APP_URL || "").replace(/\/?$/, "/");
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const agora = () => new Date().toISOString();
const primeiro = s =>
  String(s || "")
    .trim()
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/^./, c => c.toUpperCase());

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Falta o segredo FIREBASE_SERVICE_ACCOUNT no GitHub.");
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
contarLeituras(db, "inter-cobrancas");
const cfgRef = db.collection("config").doc("inter");
const cfg = (await cfgRef.get()).data() || {};
const LIGADO = cfg.ligado === true;
// (22/12/2026) o site chamou porque um pagamento chegou: só a baixa, sem varrer os formandos
const SO_BAIXA = process.env.SO_BAIXA === "1";
console.log(`Inter ${ambiente} · ${LIGADO ? "LIGADO (gera, cancela e dá baixa)" : "DESLIGADO (só simulação)"}`);

const api = await conectar();
const avisos = [];
const resumo = { em: agora(), ambiente, ligado: LIGADO, gerar: [], faltaCadastro: [], baixas: [], canceladas: [], erros: [] };

// ---------- 1. BAIXA: o que o Inter recebeu nos últimos 3 dias ----------
// (03/12/2026) a baixa roda SEMPRE (mesmo com a chave geral desligada): os Pix e boletos gerados na hora pelo site
// (inter.php) já são de verdade. A chave geral vale só para o robô GERAR as parcelas sozinho.
// as cobranças feitas na hora pelo site (quem é cada uma)
const SITE = "https://z7studio.com.br/previas-api/inter.php";
const tokenSite = (await cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)).getAccessToken()).access_token;
let doSite = new Map();
try {
  const r = await fetch(SITE, { headers: { Authorization: "Bearer " + tokenSite } });
  const j = r.ok ? await r.json() : { cobrancas: [] };
  doSite = new Map((j.cobrancas || []).map(c => [String(c.ref), c]));
  console.log(`${doSite.size} cobrança(s) feitas na hora pelo site em aberto.`);
} catch (e) {
  console.warn("Lista do site:", e.message);
}
const feitoNoSite = ref => {
  const f = new FormData();
  f.append("feito", ref);
  return fetch(SITE, { method: "POST", body: f, headers: { Authorization: "Bearer " + tokenSite } }).catch(() => {});
};

// registra a parcela n do formando (venda antecipada)
// (03/12/2026) c.q > 1: as parcelas atrasadas pagas juntas numa cobrança só (n, n+1, ... n+q-1)
// (22/12/2026) c.vs = os vencimentos que a cobrança paga: pode ser um mês fora da ordem
async function baixaParcela(id, c, valorPago, forma, data) {
  const ref = db.collection("formandos").doc(id),
    n = Number(c.n) || 0;
  const res = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists) return { sem: true };
    const f = Object.assign({ id: s.id }, s.data());
    const vs = vencsDaCobranca(f, c),
      valor = Number(valorPago) > 0 ? Number(valorPago) : 0;
    // sem as datas (aluno sem 1º vencimento): só a próxima, pela posição
    const r =
      !vs.length && pagasDe(f) + 1 !== n
        ? { ja: true }
        : registrarParcelas(f, { vs, q: c.q, valor, pago: { data, por: "Inter (automático)", forma } });
    if (r.ja) {
      if (f.cobInter && f.cobInter.n <= pagasDe(f)) tx.update(ref, { "cobInter.situacao": "RECEBIDO", atualizadoEm: agora() });
      return { f, dobro: true, nums: vs.map(v => vencsDe(f).filter(x => x < v).length + 1).join(", ") || n };
    }
    // a cobrança guardada no aluno era desta parcela: recebida, não precisa cancelar aqui (cancelarIrmas cuida da outra)
    const minha = r.patch["cobInter.cancelar"];
    delete r.patch["cobInter.cancelar"];
    tx.update(ref, Object.assign(r.patch, minha ? { "cobInter.situacao": "RECEBIDO" } : {}, { atualizadoEm: agora() }));
    return { f, valor: valor || valorParcela(f, n), forma, qq: r.q, nums: r.nums };
  });
  if (res.sem) return;
  const quem = [...DONOS, String(res.f.respEmail || "").toLowerCase()].filter(Boolean);
  if (res.dobro)
    avisos.push({
      para: DONOS,
      title: `⚠️ ${primeiro(res.f.nome)}: parcela ${res.nums} paga no Inter, mas já estava registrada`,
      body: "Pode ter pago duas vezes. Confira na Venda Antecipada."
    });
  else if (res.valor) {
    avisos.push({
      para: quem,
      title:
        res.qq > 1
          ? `🏦 ${primeiro(res.f.nome)} pagou as parcelas ${res.nums} de ${nParcelas(res.f)} (${res.forma} ${brl(res.valor)})`
          : `🏦 ${primeiro(res.f.nome)} pagou a parcela ${res.nums}/${nParcelas(res.f)} (${res.forma} ${brl(res.valor)})`,
      body: `${res.f.instNome || ""}. Já está registrada no app.`
    });
    resumo.baixas.push({ id, n, forma: res.forma, valor: res.valor });
  }
  console.log("Baixa:", id, "parcela", n, res.forma || "(já registrada)");
}

// PR, Paspatur, Formatura, sinal do ensaio e becas: marca como pago
async function baixaVenda(c, forma, valor, data) {
  const ref = db.collection(c.col).doc(c.id);
  const pg = { forma, valor, ref: c.ref, data };
  const r = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists) return null;
    const it = s.data();
    const patch = patchPagoInter(c.col, it, pg);
    if (patch) tx.update(ref, Object.assign(patch, { atualizadoEm: agora() }));
    return patch ? it : pagoDeNovo(c.col, it, c.ref) ? { dobro: true, nome: it.nome || it.cliente } : null;
  });
  if (!r) return;
  if (r.dobro) {
    avisos.push({
      para: DONOS,
      title: `⚠️ ${primeiro(r.nome)}: chegou outro pagamento no Inter (${forma} ${brl(valor)})`,
      body: "Já estava como pago no app. Pode ter pago duas vezes: confira no extrato."
    });
    console.log("Pago de novo:", c.col, c.id);
    return;
  }
  const nome = primeiro(r.nome || r.cliente);
  const oque = c.col === "leads" ? "o sinal do ensaio" : c.col === "becas" ? "o aluguel de becas" : "o kit";
  avisos.push({
    para: [...DONOS, String(r.respEmail || "").toLowerCase()].filter(Boolean),
    title: `🏦 ${nome} pagou ${oque} (${forma} ${brl(valor)})`,
    body: `${r.escola || r.instNome || ""}${c.col === "leads" ? "A venda já está como Fechado no Funil." : " Já está como pago no app."}`.trim()
  });
  if (["repasse", "paspatur", "formaturaAlunos"].includes(c.col))
    await db
      .collection("atividades")
      .add({
        tipo: "venda",
        texto: `vendeu para ${String(r.nome || "")
          .toLowerCase()
          .replace(/(^|\s)\S/g, x => x.toUpperCase())} · pago no ${forma} (Inter)`.slice(0, 200),
        n: 1,
        lista: c.col === "formaturaAlunos" ? "formatura" : r.vendaComo === "paspatur" ? "paspatur" : "pr",
        por: String(r.resp || "Pelo Inter").slice(0, 80),
        email: String(r.respEmail || "").toLowerCase(),
        dia: hoje,
        em: agora()
      })
      .catch(() => {});
  resumo.baixas.push({ id: c.id, col: c.col, forma, valor });
  console.log("Pago:", c.col, c.id, forma);
}

// um pagamento que o Inter confirmou: acha de quem é e registra (uma vez só)
async function baixa(refInter, forma, valor, data) {
  const mRef = db.collection("interCobrancas").doc(refInter);
  const m = (await mRef.get()).data();
  if (m && m.baixado) return;
  const site = doSite.get(refInter);
  if (!m && !site) return; // não é do app
  if (m && (m.col || "formandos") === "formandos") await baixaParcela(m.id, m, valor, forma, data);
  else if (site && site.col === "formandos") await baixaParcela(site.id, site, valor, forma, data);
  else if (site) await baixaVenda(site, forma, valor, data);
  await mRef.set(
    { baixado: true, situacao: "RECEBIDO", baixadoEm: agora(), col: (m || site).col || "formandos", id: (m || site).id },
    { merge: true }
  );
  if (site) {
    await feitoNoSite(refInter);
    pagasAgora.add(refInter);
    irmas.push(site);
  }
}
// (03/12/2026) paga uma, as outras da MESMA venda/parcela feitas pelo site (o boleto quando pagou o Pix, e o
// contrário) saem do ar no Inter, para a família não pagar duas vezes
const pagasAgora = new Set();
const irmas = [];
async function cancelarIrmas() {
  const alvo = [];
  for (const s of irmas)
    for (const [ref, c] of doSite)
      if (!pagasAgora.has(ref) && c.col === s.col && c.id === s.id && c.col !== "formandos" && Number(c.n || 0) === Number(s.n || 0))
        alvo.push(c);
  // e as de parcelas que já estão pagas no app (pagas antes, por qualquer meio)
  const deAgora = new Set(resumo.baixas.map(b => String(b.id)));
  for (const [ref, c] of doSite) {
    if (SO_BAIXA && !deAgora.has(String(c.id))) continue; // as outras ficam para a rodada normal
    if (pagasAgora.has(ref) || c.col !== "formandos" || !(Number(c.n) > 0) || alvo.includes(c)) continue;
    const d = await db.collection("formandos").doc(String(c.id)).get();
    if (d.exists && cobrancaJaPaga(Object.assign({ id: d.id }, d.data()), c)) alvo.push(c);
  }
  if (!alvo.length) return;
  let apiPix = null;
  for (const c of alvo) {
    try {
      if (c.tipo === "boleto" && c.codigo) await api.cancelar(c.codigo, "pago por outro meio");
      else if (c.tipo === "pix") {
        apiPix = apiPix || (await conectar("cob.write cob.read"));
        await apiPix.cancelarPix(c.ref);
      }
      await feitoNoSite(c.ref);
      doSite.delete(c.ref);
      resumo.canceladas.push({ id: c.id, n: c.n, ref: c.ref, porque: "a outra forma foi paga" });
      console.log("Cancelada (já pago de outro jeito):", c.col, c.id, "parcela", c.n, c.tipo);
    } catch (e) {
      console.warn("Cancelar", c.ref, e.message.slice(0, 200));
    }
  }
}

// boletos (e o Pix que vem dentro do boleto)
const recebidas = await api.listar({ dataInicial: somaDias(hoje, -3), dataFinal: hoje, situacao: "RECEBIDO" });
for (const r of recebidas) {
  const c = r.cobranca || r;
  const sn = String(c.seuNumero || "");
  if (!sn.startsWith("Z7")) continue;
  try {
    await baixa(sn, formaInter(c.origemRecebimento), Number(c.valorTotalRecebido) || 0, String(c.dataSituacao || hoje).slice(0, 10));
  } catch (e) {
    console.error("Baixa", sn, e.message);
    resumo.erros.push("baixa " + sn + ": " + e.message);
    process.exitCode = 1;
  }
}
// Pix na hora (API Pix): só se a permissão "API Pix" estiver ligada no Inter
try {
  const apiPix = await conectar("cob.write cob.read");
  const fim = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  // (22/12/2026) o Inter busca pela data em que o Pix foi CRIADO: começa no mais antigo em aberto (o Pix com dia
  // escolhido vale até 60 dias, e com 3 dias fixos o pagamento dele nunca era achado)
  const criados = [...doSite.values()].filter(c => c.tipo === "pix" && Number(c.t) > 0).map(c => Number(c.t) * 1000);
  const inicio = new Date(Math.min(Date.now() - 3 * 864e5, ...criados.map(t => t - 36e5))).toISOString().replace(/\.\d+Z$/, "Z");
  const pix = await apiPix.listarPix({ inicio, fim });
  for (const p of pix) {
    const txid = String(p.txid || "");
    if (!doSite.has(txid)) continue; // não é do app, ou já teve baixa
    const pago = (p.pix && p.pix[0]) || {};
    try {
      await baixa(txid, "Pix", Number(pago.valor || (p.valor && p.valor.original)) || 0, diaDoPagamento(pago.horario, hoje));
    } catch (e) {
      console.error("Baixa Pix", txid, e.message);
      resumo.erros.push("baixa pix " + txid + ": " + e.message);
      process.exitCode = 1;
    }
  }
} catch (e) {
  console.warn("Pix do Inter (API Pix):", e.message.slice(0, 200));
}

await cancelarIrmas();

// ---------- 2. CANCELA: parcela registrada à mão com cobrança do Inter em aberto ----------
const paraCancelar = await db.collection("formandos").where("cobInter.cancelar", "==", true).get();
for (const d of paraCancelar.docs) {
  const f = Object.assign({ id: d.id }, d.data()),
    c = f.cobInter || {};
  if (!LIGADO) {
    resumo.canceladas.push({ id: f.id, n: c.n, simulado: true });
    continue;
  }
  try {
    if (c.codigo && aberta(c.situacao)) await api.cancelar(c.codigo, "pago por outro meio");
    await d.ref.update({ "cobInter.situacao": "CANCELADO", "cobInter.cancelar": FieldValue.delete(), atualizadoEm: agora() });
    if (c.seuNumero) await db.collection("interCobrancas").doc(c.seuNumero).set({ situacao: "CANCELADO" }, { merge: true });
    resumo.canceladas.push({ id: f.id, n: c.n });
    console.log("Cancelada:", f.id, "parcela", c.n);
  } catch (e) {
    console.error("Cancelar", f.id, e.message);
    resumo.erros.push("cancelar " + f.id + ": " + e.message);
    process.exitCode = 1;
  }
}

// ---------- 3. GERA: parcelas que vencem em até JANELA_DIAS dias (ou já venceram) e pedidos "Gerar agora" ----------
// para não gastar leitura do banco à toa, a varredura completa roda 1 vez por hora; os pedidos, sempre
const varrer = !SO_BAIXA && (new Date().getUTCMinutes() < 10 || process.env.VARRER === "1");
const candidatos = new Map();
const pedidos = await db.collection("formandos").where("cobInter.pedido", "==", true).get();
pedidos.docs.forEach(d => candidatos.set(d.id, d));
if (varrer) {
  const s = await db
    .collection("formandos")
    .where("proxVenc", ">=", "2000-01-01")
    .where("proxVenc", "<=", somaDias(hoje, JANELA_DIAS))
    .get();
  s.docs.forEach(d => candidatos.set(d.id, d));
}
const insts = new Map();
// colégio sem CEP mas com rua e cidade: procura o CEP pelo endereço (ViaCEP) e grava no cadastro do colégio
async function acharCep(e) {
  const rua = String(e.rua || "").trim(),
    cid = String(e.cidade || "").trim();
  if (rua.length < 3 || cid.length < 3) return "";
  try {
    const r = await fetch(`https://viacep.com.br/ws/${e.uf || "RJ"}/${encodeURIComponent(cid)}/${encodeURIComponent(rua)}/json/`);
    const l = r.ok ? await r.json() : [];
    if (!Array.isArray(l) || !l.length) return "";
    const b = String(e.bairro || "").toLowerCase();
    const x = l.find(c => b && String(c.bairro || "").toLowerCase() === b) || l[0];
    return String(x.cep || "").replace(/\D/g, "");
  } catch (_) {
    return "";
  }
}
const instDe = async id => {
  if (!id) return null;
  if (!insts.has(id)) {
    const ref = db.collection("instituicoes").doc(id);
    const it = (await ref.get()).data() || null;
    const e = (it && it.endereco) || null;
    if (e && String(e.cep || "").replace(/\D/g, "").length !== 8) {
      const cep = await acharCep(e);
      if (cep.length === 8) {
        e.cep = cep;
        if (LIGADO) await ref.update({ "endereco.cep": cep }).catch(() => {});
        console.log("CEP do colégio achado pelo endereço.");
      }
    }
    insts.set(id, it);
  }
  return insts.get(id);
};
for (const d of candidatos.values()) {
  const f = Object.assign({ id: d.id }, d.data());
  const p = parcelaParaEmitir(f, hoje);
  if (!p) {
    if (f.cobInter && f.cobInter.pedido && LIGADO) await d.ref.update({ "cobInter.pedido": FieldValue.delete() });
    continue;
  }
  // aluno com endereço (da planilha) mas sem CEP: procura o CEP pelo endereço dele e grava no aluno
  if (f.endereco && String(f.endereco.cep || "").replace(/\D/g, "").length !== 8 && f.endereco.rua) {
    const cep = await acharCep(f.endereco);
    if (cep.length === 8) {
      f.endereco = Object.assign({}, f.endereco, { cep });
      if (LIGADO) await d.ref.update({ "endereco.cep": cep }).catch(() => {});
    }
  }
  const falta = faltaParaEmitir(f, await instDe(f.instId));
  if (falta.length) {
    resumo.faltaCadastro.push({ id: f.id, nome: f.nome, codigo: f.codigo || "", inst: f.instNome || "", falta });
    continue;
  }
  const sn = seuNumero(`formandos:${f.id}:${p.n}`);
  if (!LIGADO) {
    resumo.gerar.push({ id: f.id, nome: f.nome, codigo: f.codigo || "", inst: f.instNome || "", n: p.n, venc: p.venc, valor: p.valor });
    continue;
  }
  try {
    // aluno que passou só o CEP (sem internet na hora): completa rua, bairro e cidade pelo CEP
    const ea = f.endereco;
    if (ea && String(ea.cep || "").length === 8 && !ea.rua) {
      try {
        const r = await fetch(`https://viacep.com.br/ws/${ea.cep}/json/`);
        const j = r.ok ? await r.json() : null;
        if (j && !j.erro)
          f.endereco = Object.assign({}, ea, {
            rua: j.logradouro || "",
            bairro: j.bairro || "",
            cidade: j.localidade || "",
            uf: j.uf || ""
          });
      } catch (_) {
        // sem resposta do ViaCEP: segue com o CEP do aluno
      }
    }
    const corpo = corpoCobranca(f, await instDe(f.instId), p, sn);
    const nova = await api.emitir(corpo);
    const cod = nova && nova.codigoSolicitacao;
    if (!cod) throw new Error("o Inter não devolveu o código da cobrança");
    const det = await api.esperarEmitido(cod);
    const cob = cobInterDe(det, p, sn, agora());
    await db
      .collection("interCobrancas")
      .doc(sn)
      .set({ col: "formandos", id: f.id, n: p.n, vs: [p.vencOriginal], codigo: cod, situacao: cob.situacao, baixado: false, em: agora() });
    await d.ref.update({ cobInter: cob, atualizadoEm: agora() });
    resumo.gerar.push({ id: f.id, nome: f.nome, codigo: f.codigo || "", inst: f.instNome || "", n: p.n, venc: p.venc, valor: p.valor });
    console.log("Gerada:", f.id, "parcela", p.n, "vence", p.venc, cob.pix ? "com Pix" : "sem Pix ainda");
  } catch (e) {
    console.error("Gerar", f.id, e.message);
    resumo.erros.push("gerar " + (f.nome || f.id) + ": " + e.message);
    if (f.cobInter && f.cobInter.pedido) await d.ref.update({ "cobInter.erro": e.message.slice(0, 200) }).catch(() => {});
    process.exitCode = 1;
  }
}

// ---------- resumo para o app (Ajustes → Inter) ----------
const corta = l => l.slice(0, 200);
await cfgRef.set(
  {
    [LIGADO ? "ultimaRodada" : "simulacao"]: Object.assign({}, resumo, {
      gerar: corta(resumo.gerar),
      faltaCadastro: corta(resumo.faltaCadastro),
      varreu: varrer
    })
  },
  { merge: true }
);
console.log(
  `Resumo: ${resumo.gerar.length} a gerar/geradas · ${resumo.faltaCadastro.length} sem CPF/cadastro · ${resumo.baixas.length} baixas · ${resumo.canceladas.length} canceladas · ${resumo.erros.length} erros`
);

if (avisos.length) {
  const messaging = getMessaging();
  const tokens = (await db.collection("tokens").get()).docs;
  for (const a of avisos)
    for (const t of tokens.filter(t => a.para.includes(String(t.get("email") || "").toLowerCase())))
      await messaging
        .send({
          token: t.id,
          webpush: {
            headers: { Urgency: "high", TTL: "86400" },
            notification: { title: a.title, body: a.body, icon: APP_URL + "icons/icon-192.png", tag: "inter-" + a.title },
            fcmOptions: APP_URL ? { link: APP_URL } : undefined
          }
        })
        .catch(e => console.warn("Aviso não foi:", e.code || e.message));
}
