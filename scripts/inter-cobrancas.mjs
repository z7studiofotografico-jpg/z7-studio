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
import { pagamentosDe, pagasDe, valorParcela, proxVenc, quitado, nParcelas, somaDias, brl } from "../js/regras.js";
import {
  parcelaParaEmitir,
  faltaParaEmitir,
  corpoCobranca,
  cobInterDe,
  formaInter,
  aberta,
  JANELA_DIAS
} from "../js/inter-regras.js";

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
const cfgRef = db.collection("config").doc("inter");
const cfg = (await cfgRef.get()).data() || {};
const LIGADO = cfg.ligado === true;
console.log(`Inter ${ambiente} · ${LIGADO ? "LIGADO (gera, cancela e dá baixa)" : "DESLIGADO (só simulação)"}`);

const api = await conectar();
const avisos = [];
const resumo = { em: agora(), ambiente, ligado: LIGADO, gerar: [], faltaCadastro: [], baixas: [], canceladas: [], erros: [] };

// ---------- 1. BAIXA: o que o Inter recebeu nos últimos 3 dias ----------
const recebidas = await api.listar({ dataInicial: somaDias(hoje, -3), dataFinal: hoje, situacao: "RECEBIDO" });
for (const r of recebidas) {
  const c = r.cobranca || r;
  const sn = String(c.seuNumero || "");
  if (!sn.startsWith("Z7")) continue;
  try {
    const mRef = db.collection("interCobrancas").doc(sn);
    const m = (await mRef.get()).data();
    if (!m || m.baixado) continue;
    if (!LIGADO) {
      resumo.baixas.push({ id: m.id, n: m.n, simulado: true });
      continue;
    }
    const ref = db.collection(m.col || "formandos").doc(m.id);
    const forma = formaInter(c.origemRecebimento);
    const data = String(c.dataSituacao || hoje).slice(0, 10);
    const res = await db.runTransaction(async tx => {
      const s = await tx.get(ref);
      if (!s.exists) return { sem: true };
      const f = Object.assign({ id: s.id }, s.data());
      const patchCob = { "cobInter.situacao": "RECEBIDO" };
      if (pagasDe(f) + 1 !== m.n || quitado(f)) {
        // a parcela já estava registrada (pagou por fora também?): só marca, e avisa o admin
        tx.update(ref, Object.assign(patchCob, { atualizadoEm: agora() }));
        return { f, dobro: pagasDe(f) >= m.n };
      }
      const lst = pagamentosDe(f).slice();
      const valor = Number(c.valorTotalRecebido) > 0 ? Number(c.valorTotalRecebido) : valorParcela(f, m.n);
      lst.push({ data, valor, por: "Inter (automático)", forma });
      const novo = Object.assign({}, f, { pagamentos: lst });
      tx.update(
        ref,
        Object.assign(patchCob, {
          pagamentos: lst,
          pagas: lst.length,
          proxVenc: proxVenc(novo),
          ultimoPag: data,
          atualizadoEm: agora()
        })
      );
      return { f, valor, forma };
    });
    await mRef.update({ baixado: true, situacao: "RECEBIDO", baixadoEm: agora() });
    if (res.sem) continue;
    const quem = [...DONOS, String(res.f.respEmail || "").toLowerCase()].filter(Boolean);
    if (res.dobro)
      avisos.push({
        para: DONOS,
        title: `⚠️ ${primeiro(res.f.nome)}: parcela ${m.n} paga no Inter, mas já estava registrada`,
        body: "Pode ter pago duas vezes. Confira na Venda Antecipada."
      });
    else if (res.valor) {
      avisos.push({
        para: quem,
        title: `🏦 ${primeiro(res.f.nome)} pagou a parcela ${m.n}/${nParcelas(res.f)} (${res.forma} ${brl(res.valor)})`,
        body: `${res.f.instNome || ""}. Já está registrada no app.`
      });
      resumo.baixas.push({ id: m.id, n: m.n, forma: res.forma, valor: res.valor });
    }
    console.log("Baixa:", m.id, "parcela", m.n, res.forma || "(já registrada)");
  } catch (e) {
    console.error("Baixa", sn, e.message);
    resumo.erros.push("baixa " + sn + ": " + e.message);
    process.exitCode = 1;
  }
}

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
const varrer = new Date().getUTCMinutes() < 10 || process.env.VARRER === "1";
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
        console.log("CEP do colégio achado pelo endereço:", it.nome, cep);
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
    resumo.faltaCadastro.push({ id: f.id, nome: f.nome, inst: f.instNome || "", falta });
    continue;
  }
  const sn = seuNumero(`formandos:${f.id}:${p.n}`);
  if (!LIGADO) {
    resumo.gerar.push({ id: f.id, nome: f.nome, inst: f.instNome || "", n: p.n, venc: p.venc, valor: p.valor });
    continue;
  }
  try {
    // aluno que passou só o CEP (sem internet na hora): completa rua, bairro e cidade pelo CEP
    const ea = f.endereco;
    if (ea && String(ea.cep || "").length === 8 && !ea.rua) {
      try {
        const r = await fetch(`https://viacep.com.br/ws/${ea.cep}/json/`);
        const j = r.ok ? await r.json() : null;
        if (j && !j.erro) f.endereco = Object.assign({}, ea, { rua: j.logradouro || "", bairro: j.bairro || "", cidade: j.localidade || "", uf: j.uf || "" });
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
    await db.collection("interCobrancas").doc(sn).set({ col: "formandos", id: f.id, n: p.n, codigo: cod, situacao: cob.situacao, baixado: false, em: agora() });
    await d.ref.update({ cobInter: cob, atualizadoEm: agora() });
    resumo.gerar.push({ id: f.id, nome: f.nome, inst: f.instNome || "", n: p.n, venc: p.venc, valor: p.valor });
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
