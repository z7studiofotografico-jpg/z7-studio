// Cobrança pelo Banco Inter (03/12/2026): boleto com QR Code Pix, com baixa automática.
// Decisão do Adriano: Pix e Boleto pelo Inter (o Inter zerou a tarifa de boleto pago para empresas), Cartão pela
// InfinitePay. O robô do GitHub (scripts/inter-cobrancas.mjs) gera a cobrança de cada parcela sozinho, alguns dias
// antes de vencer, e dá baixa quando o Inter diz que foi paga. Funções puras: usadas pelo app e pelo robô.
//
// No formando fica "cobInter" = { n, seuNumero, codigo, venc, valor, linha, pix, situacao, emitidoEm, pedido?, cancelar? }
//   n = número da parcela · linha = linha digitável do boleto · pix = Pix Copia e Cola · situacao = a do Inter
// e na coleção "interCobrancas/{seuNumero}" = { col, id, n, codigo, situacao, baixado } (para achar o aluno na baixa).
import {
  pagamentosDe,
  pagasDe,
  proxVenc,
  vencsDe,
  vencsPagando,
  numeroDa,
  nParcelas,
  quitado,
  ativo,
  vencDa,
  valorParcela,
  somaDias,
  esperadas,
  multaJuros,
  MULTA_PCT,
  JUROS_MES_PCT
} from "./regras.js";

// quantos dias antes do vencimento o robô gera a cobrança (o lembrete de 3 dias antes já vai com o Pix e o boleto)
export const JANELA_DIAS = 10;
// dias que o boleto aceita pagamento depois de vencido (depois disso o Inter dá baixa por decurso)
export const DIAS_APOS_VENC = 60;

const ABERTAS = ["A_RECEBER", "ATRASADO", "EM_PROCESSAMENTO", "PEDIDO"];
export const PAGAS = ["RECEBIDO", "MARCADO_RECEBIDO"];
export const aberta = s => ABERTAS.includes(String(s || ""));
export const paga = s => PAGAS.includes(String(s || ""));

export const soDigitos = s => String(s || "").replace(/\D/g, "");
// CPF válido (dígitos verificadores): o Inter recusa a cobrança com CPF errado
export function cpfValido(c) {
  const d = soDigitos(c);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = n => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

// a cobrança do Inter guardada no formando vale para a parcela que ele deve agora?
export function cobrancaAtual(f) {
  const c = f && f.cobInter;
  if (!c || !c.n || quitado(f)) return null;
  return c.n === pagasDe(f) + 1 && aberta(c.situacao) && (c.pix || c.linha) ? c : null;
}

// (03/12/2026) de quais parcelas é o pagamento (Pix, boleto ou "Parcela paga"): de 1 até todas as que faltam, a partir
// da mais antiga. Devolve { atras, ops: [{ q, de, ate, valor, meses }] }; atras = quantas já venceram e não foram pagas.
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesAno = iso => (iso ? `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}` : "");
// os números do carnê das parcelas nas posições de..ate; seguidos = um depois do outro
const numerosDe = (f, de, ate) => Array.from({ length: (ate || de) - de + 1 }, (_, i) => numeroDa(f, de + i));
const seguidos = l => l.every((n, i) => !i || n === l[i - 1] + 1);
const emLista = l => (l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : String(l[0]));
// "5", "5 a 7" ou "5, 6 e 9"
export function numerosRef(f, de, ate) {
  const l = numerosDe(f, de, ate);
  return l.length > 1 && seguidos(l) ? `${l[0]} a ${l[l.length - 1]}` : emLista(l);
}
export function mesesRef(f, de, ate) {
  const a = vencDa(f, de),
    b = vencDa(f, ate || de);
  if (!a) return "";
  if (!b || b.slice(0, 7) === a.slice(0, 7)) return mesAno(a);
  if (!seguidos(numerosDe(f, de, ate))) return emLista(Array.from({ length: ate - de + 1 }, (_, i) => mesAno(vencDa(f, de + i))));
  return a.slice(0, 4) === b.slice(0, 4) ? `${MESES[Number(a.slice(5, 7)) - 1]} a ${mesAno(b)}` : `${mesAno(a)} a ${mesAno(b)}`;
}
// "Parcela 3 de 10 · ago/2026" ou "Parcelas 3 a 6 de 10 · ago a nov/2026" (vai na página de pagamento, em destaque)
export function refParcelas(f, de, ate) {
  const m = mesesRef(f, de, ate);
  return `Parcela${ate > de ? "s" : ""} ${numerosRef(f, de, ate)} de ${nParcelas(f)}` + (m ? ` · ${m}` : "");
}
// ops = as próximas, em ordem (1, 2, 3… de uma vez); soltas = um mês só, fora da ordem (22/12/2026). Em cada opção:
// f = o aluno com a ordem daquele pagamento, vs = os vencimentos pagos (a baixa automática acha as parcelas por eles)
export function opcoesParcelas(f, hoje) {
  const n = pagasDe(f) + 1,
    total = nParcelas(f),
    atras = Math.max(0, Math.min(total - n + 1, esperadas(f, hoje) - pagasDe(f)));
  const opcao = (g, q, valor) => ({
    q,
    de: n,
    ate: n + q - 1,
    valor,
    nums: numerosRef(g, n, n + q - 1),
    meses: mesesRef(g, n, n + q - 1),
    f: g,
    vs: vencsDe(g).slice(n - 1, n - 1 + q)
  });
  const ops = [];
  let soma = 0;
  for (let q = 1; q <= Math.min(total - n + 1, 36); q++) {
    soma = Math.round((soma + valorParcela(f, n + q - 1)) * 100) / 100;
    ops.push(opcao(f, q, soma));
  }
  const soltas = vencsDe(f)
    .slice(n)
    .map(v => Object.assign(opcao(Object.assign({}, f, { vencs: vencsPagando(f, [v]) }), 1, valorParcela(f, n)), { fora: true }));
  return { atras, ops, soltas };
}
// (22/12/2026) quantas parcelas o cartão pagou de uma vez. "ref" = o que foi pedido no último link ({ q, valor });
// o cliente pode parcelar no cartão e pagar os juros, então o valor recebido pode vir até 35% maior. Sem o ref, ou se
// foi pago um link antigo, procura quantas parcelas da tabela somam o valor.
export function parcelasDoCartao(f, valor, ref) {
  const n = pagasDe(f) + 1,
    max = Math.max(1, Math.min(nParcelas(f) - n + 1, 36)),
    v = Number(valor) || 0;
  const pedidas = Math.min(Number(ref && ref.q) || 0, max),
    pedido = Number(ref && ref.valor) || 0;
  if (pedidas && Math.abs(pedido - v) < 0.01) return pedidas;
  let soma = 0;
  for (let q = 1; q <= max; q++) {
    soma += valorParcela(f, n + q - 1);
    if (Math.abs(soma - v) < 0.01) return q;
  }
  return pedidas && pedido > 0 && v > pedido && v <= pedido * 1.35 ? pedidas : 1;
}
// quanto fica em cada parcela quando paga q de uma vez: o valor certo de cada uma; se pagou outro valor (negociação),
// divide igual e a última fica com os centavos que sobrarem
export function dividirValor(f, n, q, valor) {
  const certos = [];
  for (let i = 0; i < q; i++) certos.push(valorParcela(f, n + i));
  const soma = certos.reduce((x, y) => x + y, 0);
  if (!(Number(valor) > 0) || Math.abs(Number(valor) - soma) < 0.005) return certos;
  const cent = Math.round(Number(valor) * 100),
    cada = Math.floor(cent / q);
  return certos.map((_, i) => (i === q - 1 ? cent - cada * (q - 1) : cada) / 100);
}

// (22/12/2026) registra o pagamento de uma ou mais parcelas: a única conta das três baixas (à mão, Inter e cartão).
// o = { vs: vencimentos pagos (fora da ordem ou não), q: quantas em ordem (sem o vs), valor, pago: { data, por, … } }
// Devolve { n, q, nums, patch } ou { ja: true } se essas parcelas já estavam pagas.
export function registrarParcelas(f, o) {
  const p = pagasDe(f),
    n = p + 1,
    antes = vencsDe(f);
  if (quitado(f)) return { ja: true };
  let g = f,
    q = Math.max(1, Math.min(Number(o.q) || 1, nParcelas(f) - p));
  const vs = Array.isArray(o.vs) ? o.vs : [];
  // vencimento que não existe mais (mudaram o 1º vencimento): vale a ordem
  if (vs.length && vs.every(v => antes.includes(v))) {
    const ordem = vencsPagando(f, vs);
    if (!ordem) return { ja: true };
    q = vs.length;
    if (ordem.join() !== antes.join()) g = Object.assign({}, f, { vencs: ordem });
  }
  const valores = dividirValor(f, n, q, o.valor),
    lst = [...pagamentosDe(f), ...valores.map(valor => Object.assign({ valor }, o.pago))],
    novo = Object.assign({}, g, { pagamentos: lst });
  const patch = { pagamentos: lst, pagas: lst.length, proxVenc: proxVenc(novo), ultimoPag: o.pago.data };
  // a cobrança do Inter desta parcela sai do ar (não paga duas vezes); a de outra parcela continua valendo
  const c = f.cobInter,
    pagos = vencsDe(g).slice(p, p + q);
  if (c && c.n >= n && aberta(c.situacao)) {
    const dela = antes.slice(c.n - 1, c.n - 1 + (Number(c.q) || 1));
    if (dela.length ? dela.some(v => pagos.includes(v)) : c.n < n + q) patch["cobInter.cancelar"] = true;
  }
  if (g !== f) Object.assign(patch, { vencs: g.vencs }, f.vencsAntes ? {} : { vencsAntes: antes }, mudarOrdem(f, g));
  return { n, q, nums: numerosRef(g, n, n + q - 1), patch };
}
// a ordem mudou: a cobrança do Inter em aberto e os lembretes já mandados acompanham a parcela deles
export function mudarOrdem(f, g) {
  const antes = vencsDe(f),
    depois = vencsDe(g),
    nova = n => (antes[n - 1] ? depois.indexOf(antes[n - 1]) + 1 || n : n),
    c = f.cobInter;
  return Object.assign(
    c && c.n && nova(c.n) !== c.n ? { "cobInter.n": nova(c.n) } : {},
    (f.lembretes || []).length ? { lembretes: f.lembretes.map(l => Object.assign({}, l, { parcela: nova(l.parcela) })) } : {}
  );
}
// os vencimentos que uma cobrança feita na hora cobre. As de antes de 22/12/2026 só têm a posição (n, q): vale a ordem
// que o aluno tinha quando elas foram feitas (vencsAntes)
export function vencsDaCobranca(f, c) {
  if (Array.isArray(c.vs) && c.vs.length) return c.vs;
  const n = Number(c.n) || 0;
  return n > 0 ? (f.vencsAntes || vencsDe(f)).slice(n - 1, n - 1 + (Number(c.q) || 1)) : [];
}
// alguma parcela desta cobrança já está paga?
export function cobrancaJaPaga(f, c) {
  const pagos = vencsDe(f).slice(0, pagasDe(f)),
    vs = vencsDaCobranca(f, c);
  return quitado(f) || (vs.length ? vs.some(v => pagos.includes(v)) : pagasDe(f) >= Number(c.n));
}

// a parcela que o robô deve gerar agora (ou null): a próxima não paga, quando vence em até JANELA_DIAS dias
// (ou já venceu), ou quando o admin pediu "Gerar agora"
export function parcelaParaEmitir(f, hoje) {
  if (!f || !ativo(f) || quitado(f) || !f.primeiroVenc || !(Number(f.valor) > 0)) return null;
  const n = pagasDe(f) + 1,
    c = f.cobInter || {};
  if (c.n === n && (aberta(c.situacao) || paga(c.situacao))) return null; // já gerada (ou paga, esperando a baixa)
  const venc = vencDa(f, n);
  if (!c.pedido && venc > somaDias(hoje, JANELA_DIAS)) return null;
  // o Inter não aceita vencimento no passado: parcela atrasada vence hoje + 3 dias e o valor já leva a multa de 2%
  // e os juros de 1%/mês do atraso que já correu (do vencimento original até hoje). O banco segue cobrando multa e
  // juros a partir do novo vencimento, se atrasar de novo.
  const principal = valorParcela(f, n);
  const atrasada = venc < hoje;
  const mj = atrasada ? multaJuros(principal, venc, hoje) : null;
  return {
    n,
    num: numeroDa(f, n),
    venc: atrasada ? somaDias(hoje, 3) : venc,
    vencOriginal: venc,
    valor: mj ? mj.total : principal,
    principal,
    multa: mj ? mj.multa : 0,
    juros: mj ? mj.juros : 0,
    diasAtraso: mj ? mj.dias : 0
  };
}

// endereço do pagador (03/12/2026, regra do Adriano): o do aluno (o CEP que ele passou); só quando o aluno não
// passou o CEP (poucos casos), o do colégio, com o CEP do colégio. Nunca o do estúdio.
export function enderecoPagador(f, inst) {
  const a = f && f.endereco;
  if (a && soDigitos(a.cep).length === 8) return a;
  return (inst && inst.endereco) || {};
}

// o que falta no cadastro para gerar a cobrança (vazio = pode gerar). inst = o colégio do aluno (opcional no app)
export function faltaParaEmitir(f, inst) {
  const falta = [];
  if (!cpfValido(f.cpf)) falta.push(f.cpf ? "CPF inválido" : "CPF");
  if (!String(f.nome || "").trim()) falta.push("nome");
  if (inst !== undefined && soDigitos(enderecoPagador(f, inst).cep).length !== 8) falta.push("CEP (do aluno ou do colégio)");
  return falta;
}

const limpa = (s, max) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w\s.,\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

// corpo da cobrança na API v3 do Inter (valor em reais). Endereço: o do aluno; sem ele, o do colégio (com o CEP dele).
export function corpoCobranca(f, inst, p, seuNumero) {
  const e = enderecoPagador(f, inst);
  return {
    seuNumero,
    valorNominal: Number(p.valor),
    dataVencimento: p.venc,
    numDiasAgenda: DIAS_APOS_VENC,
    pagador: {
      cpfCnpj: soDigitos(f.cpf),
      tipoPessoa: "FISICA",
      nome: limpa(f.nome, 100),
      endereco: limpa(e.rua, 90) || "Nao informado",
      numero: limpa(e.numero, 10) || "S/N",
      bairro: limpa(e.bairro, 60) || "Centro",
      cidade: limpa(e.cidade, 60) || "Nilopolis",
      uf: (String(e.uf || "RJ")
        .toUpperCase()
        .match(/^[A-Z]{2}$/) || ["RJ"])[0],
      cep: soDigitos(e.cep)
    },
    mensagem: { linha1: limpa(`Z7 Studio - formatura - parcela ${p.num || p.n}/${nParcelas(f)}`, 78) },
    // multa de 2% uma vez e juros de 1% ao mês depois do vencimento (regra jurídica); o banco cobra sozinho
    multa: { codigo: "PERCENTUAL", taxa: MULTA_PCT },
    mora: { codigo: "TAXAMENSAL", taxa: JUROS_MES_PCT },
    formasRecebimento: ["BOLETO", "PIX"]
  };
}

// o que gravar no formando quando o Inter devolve a cobrança emitida (detalhes da API v3)
export function cobInterDe(d, p, seuNumero, agoraIso) {
  const c = (d && d.cobranca) || d || {},
    b = (d && d.boleto) || {},
    x = (d && d.pix) || {};
  return {
    n: p.n,
    seuNumero,
    codigo: String(c.codigoSolicitacao || ""),
    venc: p.venc,
    valor: Number(p.valor),
    linha: String(b.linhaDigitavel || ""),
    pix: String(x.pixCopiaECola || ""),
    situacao: String(c.situacao || "A_RECEBER"),
    emitidoEm: agoraIso
  };
}

// forma do pagamento que o Inter recebeu ("PIX" ou "BOLETO")
export const formaInter = origem => (/pix/i.test(String(origem || "")) ? "Pix" : "Boleto");

// (03/12/2026) a família recebe só um LINK para a página de pagamento (botão "Copiar código Pix", QR Code, PDF do
// boleto): o código colado direto do WhatsApp vinha com "https://" na frente e leigo não sabia apagar.
export const PAGINA_PAGAR = "https://z7studio.com.br/previas-api/pague.php";
export function linkPagar(o = {}) {
  const q = new URLSearchParams();
  const boleto = !!o.linha && o.tipo !== "pix";
  q.set("t", boleto ? "boleto" : "pix");
  if (Number(o.valor) > 0) q.set("v", String(Math.round(Number(o.valor) * 100)));
  if (o.venc) q.set("d", String(o.venc).slice(0, 10));
  if (o.nome) {
    const n = String(o.nome).trim().split(/\s+/)[0].toLowerCase();
    q.set("n", n.charAt(0).toUpperCase() + n.slice(1));
  }
  if (o.ref) q.set("r", String(o.ref).slice(0, 90));
  if (o.pix) q.set("p", o.pix);
  if (boleto) q.set("l", soDigitos(o.linha));
  if (boleto && o.codigo) q.set("c", o.codigo);
  return PAGINA_PAGAR + "?" + q.toString();
}

// texto para o WhatsApp: o link da página de pagamento (Pix e/ou boleto)
export function textoPagarInter(c, o = {}) {
  if (!c || (!c.pix && !c.linha)) return "";
  const soPix = o.boleto === false || !c.linha;
  if (soPix && !c.pix) return "";
  const link = linkPagar({ ...c, tipo: soPix ? "pix" : "boleto", nome: o.nome, ref: o.ref || c.ref });
  return soPix
    ? `\n\n👉 *Toque no link para pagar por Pix* (lá tem o botão para copiar o código):\n${link}`
    : `\n\n👉 *Toque no link para abrir o boleto* (PDF, código de barras e também Pix):\n${link}`;
}

// ---------- baixa das cobranças feitas NA HORA pelo site (03/12/2026) ----------
// pg = { forma: "Pix" | "Boleto", valor (reais), ref (txid ou seuNumero), data (AAAA-MM-DD) }
// Devolve o que gravar no documento, ou null se já estava pago (o robô pode ver o mesmo pagamento duas vezes).
const COMPROU = ["PAGO", "ENTREGUE"];
// (24/12/2026) chegou OUTRO pagamento de algo que já estava pago (a família pode ter pago duas vezes)? O mesmo pagamento
// visto de novo (o app e o robô leem a mesma lista) não conta.
export function pagoDeNovo(col, it, ref) {
  const r = String(ref || "");
  if (!r) return false;
  if (["repasse", "paspatur", "formaturaAlunos"].includes(col))
    return COMPROU.includes(it.etapa) && (it.pagoPeloSite || {}).transacao !== r && !String(it.comprovante || "").includes(r.slice(0, 40));
  if (col === "leads") return !!it.sinalPago && it.sinalPago.transacao !== r;
  if (col === "becas") return Number(it.pago) > 0 && Number(it.pago) >= Number(it.valor) && it.refPag !== r;
  if (col === "formandos") return quitado(it) && !pagamentosDe(it).some(x => x.transacao === r);
  return false;
}
// o dia de Brasília de uma hora do banco (o Pix vem na hora de Londres: às 21h daqui já é o dia seguinte lá)
export function diaDoPagamento(quando, hoje) {
  const s = String(quando || "");
  if (!s) return hoje;
  const d = new Date(s);
  if (!s.includes("T") || isNaN(d)) return s.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}
export function patchPagoInter(col, it, pg) {
  const conf = { conferido: true, conferidoPor: "Banco Inter (automático)", conferidoEm: pg.data };
  if (["repasse", "paspatur", "formaturaAlunos"].includes(col)) {
    if (COMPROU.includes(it.etapa)) return null;
    return Object.assign(
      {
        etapa: "PAGO",
        valor: Number(pg.valor),
        formaPag: pg.forma,
        comprovante: `Inter ${pg.forma} ${pg.ref}`.slice(0, 80),
        valorForaTabela: false,
        pagoEm: pg.data,
        followup: null,
        atendendo: null,
        "cobInter.situacao": "PAGO"
      },
      conf
    );
  }
  if (col === "leads") {
    if (it.sinalPago) return null;
    const sinal = { valor: Number(pg.valor), forma: pg.forma, transacao: pg.ref, recibo: "", em: pg.data };
    return it.etapa === "FECHADO"
      ? { sinalPago: sinal }
      : { etapa: "FECHADO", fechadoEm: pg.data, conferido: true, sinalPago: sinal, followup: "", atendendo: null };
  }
  if (col === "becas") {
    const valor = Number(it.valor) || 0,
      pago = Number(it.pago) || 0;
    if ((valor && pago >= valor) || (pg.ref && it.refPag === pg.ref)) return null; // já pago, ou este mesmo pagamento de novo
    const novo = Math.round((pago + Number(pg.valor)) * 100) / 100;
    return { pago: valor ? Math.min(valor, novo) : novo, formaPag: pg.forma, refPag: pg.ref || "", "cobInter.situacao": "PAGO" };
  }
  return null;
}
