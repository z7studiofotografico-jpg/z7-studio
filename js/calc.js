// Cálculo do Dashboard de vendas, sem tela: usado pelo app ("Atualizar agora") e pelo
// script noturno do GitHub, que grava o resumo pronto em resumos/dashboard.
// Assim o Dashboard abre lendo 1 documento em vez de milhares.
import {
  centavos,
  reais,
  pagamentosDe,
  quitado,
  formaDe,
  ehKit01,
  emAberto,
  atrasado,
  ativo,
  LEAD,
  PR,
  INST,
  BECA,
  ENSAIO
} from "./regras.js";
import { ondeEsta, baseItens } from "./contrato-colegio-regras.js";
import { faseDe, contarFases } from "./pr-fases.js";
import { somaDias } from "./regras.js";

const mes = d => {
  const m = String(d || "").slice(0, 7);
  return /^\d{4}-\d{2}$/.test(m) ? m : "";
};
// soma num mapa de objetos: soma(mapa, "chave", "campo", valor)
const soma = (o, k, campo, v) => {
  const x = (o[k] = o[k] || {});
  x[campo] = (x[campo] || 0) + v;
};
// Números de cada card, por mês (valores em centavos)
const novoPR = () => ({ v: 0, n: 0, separados: 0, trab: 0, lf: {}, rep: {}, forma: {}, pessoas: {} });
const novoForm = () => ({
  vendCol: {},
  vendAlb: {},
  vendAnt: {},
  vendPos: {},
  vendRep: {},
  recCol: 0,
  recAlb: 0,
  devolvido: 0,
  devolvidoN: 0,
  colegios: 0,
  pessoas: {}
});
const novoFunil = () => ({ criados: 0, fechados: 0, perdidos: 0, v: 0, origem: {}, servico: {}, pessoas: {} });
// fontes = { leads, prs, forms, insts, ens, becas, contratos } (listas de documentos); hoje = "AAAA-MM-DD"
// contratos = Contrato do colégio, cada um com os seus pagamentos ({ ..., pagamentos: [...] })
// emailPorNome: { "Pedro Vendedor": "pedro@..." } para juntar registros antigos (só com o nome) na mesma pessoa
// forma da comissão da Formatura. A venda antecipada (contrato com o colégio / boletos da Cora) tem taxa própria
// por forma ("<forma> antecipada": tudo 20%, Link 18%), qualquer que seja a forma de pagamento (Boleto, Pix, Cartão…).
// A venda posterior (depois das fotos / Linha de Frente) e o repasse usam a forma normal (Pix/Cartão 15%, Link 14%,
// Boleto 9,5%…). O rótulo "<forma> antecipada" volta a virar a forma simples na tela de Pagamentos (passa por formaDe).
export function formaForm(f) {
  const fp = formaDe(f.formaPag);
  if (!fp) return fp;
  const antecip = f.venda !== "pos" && f.venda !== "rep";
  // venda posterior (depois das fotos) no Cartão/Link: venda até R$500 usa a taxa da antecipada (20%/18%);
  // acima de R$500 usa a do pós (15%/14%). Pix/Dinheiro/Boleto do pós não têm essa faixa.
  const posAteQuinhentos = f.venda === "pos" && (fp === "Cartão" || fp === "Link") && centavos(f.valor) <= 50000;
  return antecip || posAteQuinhentos ? fp + " antecipada" : fp;
}
export function resumir(fontes, hoje, emailPorNome) {
  const mapa = emailPorNome || {};
  // Quem é a pessoa: e-mail quando tiver (não muda), senão o e-mail achado pelo nome, senão o nome
  const quem = (email, nome) => String(email || "").toLowerCase() || mapa[nome] || String(nome || "");
  const { leads = [], prs = [], forms = [], insts = [], ens = [], becas = [], contratos = [] } = fontes;
  const meses = {};
  const M = m =>
    (meses[m] = meses[m] || { total: 0, n: 0, origem: {}, produto: {}, pessoas: {}, pr: novoPR(), form: novoForm(), funil: novoFunil() });
  const P = (m, k) => {
    const b = M(m).pessoas;
    return (b[k] = b[k] || { vend: 0, visitas: 0, fechados: 0, com: {} });
  };
  const venda = (data, valor, produto, origem, pessoa) => {
    const m = mes(data);
    if (!m) return;
    const c = centavos(valor),
      b = M(m);
    b.total += c;
    b.n++;
    const o = (b.origem[origem] = b.origem[origem] || { v: 0, n: 0 });
    o.v += c;
    o.n++;
    const p = (b.produto[produto] = b.produto[produto] || { v: 0, n: 0 });
    p.v += c;
    p.n++;
    if (pessoa) P(m, pessoa).vend += c;
  };
  // base de comissão: soma por "linha|forma" (a taxa é aplicada na tela, com os percentuais de Ajustes)
  // paga = já foi paga à pessoa (só o Contrato do colégio marca isso): vai também para comPaga
  // desc = de onde veio (aluno · colégio): vai para a lista itens, que a aba Comissões abre ao tocar no valor
  // (29/11/2026). Cada item: [linha, forma, base em centavos, data, descrição, 1 se a comissão já foi paga, kit do PR]
  const comissao = (data, base, linha, forma, pessoa, paga, desc, kit) => {
    const m = mes(data);
    if (!m || !pessoa) return;
    const k = linha + "|" + (forma || ""),
      x = P(m, pessoa),
      c = x.com;
    c[k] = (c[k] || 0) + centavos(base);
    (x.itens = x.itens || []).push([
      linha,
      forma || "",
      centavos(base),
      String(data).slice(0, 10),
      String(desc || "").slice(0, 80),
      paga ? 1 : 0,
      ...(kit ? [kit] : [])
    ]);
    if (paga) {
      const cp = (x.comPaga = x.comPaga || {});
      cp[k] = (cp[k] || 0) + centavos(base);
    }
  };
  const instPorId = Object.fromEntries(insts.map(i => [i.id, i]));

  // Funil: entradas (criados), vendas (fechados) e perdidos, por mês, origem e pessoa
  const agoraFunil = { abertos: 0, atrasados: 0, emNegociacao: 0 };
  let aConferirFunil = 0;
  leads.forEach(l => {
    const pessoa = quem(l.respEmail, l.resp),
      origem = l.origem || "Sem origem";
    const mc = mes(l.criadoEm);
    if (mc) {
      const F = M(mc).funil;
      F.criados++;
      soma(F.origem, origem, "criados", 1);
    }
    // venda fechada pela equipe entra "a conferir": só conta depois que o admin confere
    if (l.etapa === LEAD.FECHADO && l.conferido === false) aConferirFunil++;
    else if (l.etapa === LEAD.FECHADO) {
      const d = l.fechadoEm || String(l.criadoEm || "").slice(0, 10),
        mf = mes(d);
      venda(d, l.valor, l.servico || "Ensaio", "Funil", pessoa);
      if (mf) {
        const F = M(mf).funil,
          c = centavos(l.valor);
        F.fechados++;
        F.v += c;
        soma(F.origem, origem, "fechados", 1);
        soma(F.origem, origem, "v", c);
        soma(F.servico, l.servico || "Outro", "v", c);
        soma(F.servico, l.servico || "Outro", "n", 1);
        if (pessoa) {
          soma(F.pessoas, pessoa, "fechados", 1);
          soma(F.pessoas, pessoa, "v", c);
        }
      }
    } else if (l.etapa === LEAD.PERDIDO) {
      const mp = mes(l.atualizadoEm || l.criadoEm);
      if (mp) M(mp).funil.perdidos++;
    } else {
      agoraFunil.abertos++;
      agoraFunil.emNegociacao += centavos(l.valor);
      if (l.followup && l.followup < hoje) agoraFunil.atrasados++;
    }
  });
  let aConferir = 0;
  prs
    .filter(r => r.etapa === PR.PAGO || r.etapa === PR.ENTREGUE)
    .forEach(r => {
      const d = r.pagoEm || "",
        pessoa = quem(r.respEmail, r.resp);
      const lf = Number(r.ano) >= Number(d.slice(0, 4)),
        c = centavos(r.valor),
        mp = mes(d);
      // (15/12/2026) venda única do PR: o kit que a família escolheu (mesma comissão para os 3)
      const kit = r.vendaComo === "paspatur" ? "Paspatur" : r.vendaComo === "completo" ? "Kit Completo" : "Kit PR";
      venda(d, r.valor, kit + (lf ? " · Linha de Frente" : " · Repasse"), "PR", pessoa);
      if (mp) {
        const R = M(mp).pr;
        R.v += c;
        R.n++;
        soma(R, lf ? "lf" : "rep", "v", c);
        soma(R, lf ? "lf" : "rep", "n", 1);
        soma(R.forma, formaDe(r.formaPag) || "Sem forma", "v", c);
        soma(R.forma, formaDe(r.formaPag) || "Sem forma", "n", 1);
        if (pessoa) {
          soma(R.pessoas, pessoa, "v", c);
          soma(R.pessoas, pessoa, "n", 1);
        }
      }
      // comissão só depois da conferência do comprovante (vendas antigas, sem o campo, contam)
      if (r.conferido !== false)
        comissao(d, r.valor, "pr", formaDe(r.formaPag), pessoa, false, [r.nome, r.escola, r.codigo].filter(Boolean).join(" · "), kit);
      else aConferir++;
    });
  // PR: contatos separados no mês (para a taxa de conversão)
  (fontes.separados || []).forEach(r => {
    const m = mes(r.separadoEm);
    if (!m) return;
    const R = M(m).pr,
      pessoa = quem(r.respEmail, r.resp);
    R.separados++;
    soma(R, r.separadoSeg === "rep" ? "rep" : "lf", "sep", 1);
    if (pessoa) soma(R.pessoas, pessoa, "sep", 1);
    // (28/11/2026) trabalhado = já saiu de "A trabalhar" (recebeu mensagem): a conversão é vendas ÷ trabalhados
    if (faseDe(r) !== "trabalhar") {
      R.trab++;
      soma(R, r.separadoSeg === "rep" ? "rep" : "lf", "trab", 1);
      if (pessoa) soma(R.pessoas, pessoa, "trab", 1);
    }
  });
  // PR agora: quantos alunos em cada etapa da equipe (e parados) e entregas que passaram do prazo (pago + 20 dias)
  const agoraPR = {
    fases: contarFases(fontes.separados || [], hoje),
    entregasAtrasadas: prs.filter(
      r => r.etapa === PR.PAGO && /^\d{4}-\d{2}-\d{2}/.test(r.pagoEm || "") && somaDias(r.pagoEm.slice(0, 10), 20) < hoje
    ).length
  };
  let aReceber = 0;
  const agoraForm = { aReceberCol: 0, aReceberAlb: 0, atrasados: 0, atrasadoValor: 0, alunos: 0 };
  forms.filter(ativo).forEach(f => {
    const inst = instPorId[f.instId] || {},
      pessoa = quem(f.respEmail || inst.respEmail, f.resp || inst.resp),
      col = ehKit01(f);
    const dv = f.vendidoEm || String(f.criadoEm || "").slice(0, 10),
      cv = centavos(f.valor),
      ab = centavos(emAberto(f));
    venda(dv, f.valor, col ? "Kit 01 (adesão)" : f.kit || "Álbum de formatura", "Formaturas", pessoa);
    aReceber += ab;
    agoraForm[col ? "aReceberCol" : "aReceberAlb"] += ab;
    agoraForm.alunos++;
    if (atrasado(f, hoje)) {
      agoraForm.atrasados++;
      agoraForm.atrasadoValor += ab;
    }
    if (mes(dv)) {
      const Fo = M(mes(dv)).form;
      soma(Fo, col ? "vendCol" : "vendAlb", "v", cv);
      soma(Fo, col ? "vendCol" : "vendAlb", "n", 1);
      // venda antecipada (contrato) × depois das fotos (preço maior)
      const tipoVenda = f.venda === "pos" ? "vendPos" : f.venda === "rep" ? "vendRep" : "vendAnt";
      soma(Fo, tipoVenda, "v", cv);
      soma(Fo, tipoVenda, "n", 1);
      if (pessoa) soma(Fo.pessoas, pessoa, "vend", cv);
    }
    const fQuit = quitado(f);
    pagamentosDe(f).forEach(p => {
      const dPg = p.data || f.vendidoEm;
      // (02/12/2026) Formando QUITADO (verde em tudo na planilha): recebeu todas as parcelas, inclusive as de meses
      // à frente, e a comissão do representante já foi paga — conta tudo agora e já entra como paga (dá baixa).
      // Quem ainda não quitou: cada parcela só entra na comissão quando a data dela chega, e segue como não paga.
      // O recebido continua somando o que foi lançado, em qualquer caso.
      if (fQuit || (dPg && dPg <= hoje))
        comissao(
          dPg,
          p.valor,
          col ? "adesao" : "form",
          col ? "Boleto" : formaForm(f),
          pessoa,
          fQuit,
          [f.nome, inst.nome || f.instNome, f.codigo].filter(Boolean).join(" · ")
        );
      const mpg = mes(dPg);
      if (mpg) {
        const Fo = M(mpg).form,
          c = centavos(p.valor);
        Fo[col ? "recCol" : "recAlb"] += c;
        if (pessoa) soma(Fo.pessoas, pessoa, "rec", c);
      }
    });
  });
  // Desistência e reprovação: o dinheiro que entrou continua no "recebido" (entrou no caixa)
  // e a devolução aparece como saída no mês em que foi registrada. Não entram em venda, a receber nem comissão.
  forms
    .filter(f => f.status === "desistiu" || f.status === "reprovou")
    .forEach(f => {
      const col = ehKit01(f),
        inst = instPorId[f.instId] || {},
        pessoa = quem(f.respEmail || inst.respEmail, f.resp || inst.resp);
      pagamentosDe(f).forEach(p => {
        const mpg = mes(p.data || f.vendidoEm);
        if (!mpg) return;
        const Fo = M(mpg).form,
          c = centavos(p.valor);
        Fo[col ? "recCol" : "recAlb"] += c;
        if (pessoa) soma(Fo.pessoas, pessoa, "rec", c);
      });
      const dv = f.devolucao,
        md = dv && mes(dv.em);
      if (md && centavos(dv.valor)) {
        M(md).form.devolvido += centavos(dv.valor);
        M(md).form.devolvidoN++;
      }
    });
  ens
    .filter(e => e.kind !== "pessoal" && !e.leadId && centavos(e.valor) && e.status !== ENSAIO.FALTOU && e.data <= hoje)
    .forEach(e => venda(e.data, e.valor, e.tipo || "Ensaio", "Estúdio", quem(e.marcadoEmail, e.marcadoPor)));
  becas
    .filter(b => b.status !== BECA.CANCELADO && centavos(b.valor))
    .forEach(b =>
      venda(b.retirada || String(b.criadoEm || "").slice(0, 10), b.valor, "Aluguel de becas", "Becas", quem(b.porEmail, b.por))
    );

  // Contrato do colégio: entra como venda quando o dinheiro chega ao estúdio (pago direto ou repassado);
  // a comissão de quem fechou é item por item e só conta depois de conferido
  // (28/11/2026) a mesma conta do Aluguel de becas: a porcentagem do contrato (ex.: 20% do Roberto) vale primeiro;
  // sem ela, item por item (Ajustes); pagamento antigo sem itens: a taxa do Álbum. Pagamento ainda não conferido
  // fica em aConferirContrato (a comissão entra depois)
  let aConferirContrato = 0;
  contratos.forEach(c => {
    const pessoa = quem(c.respEmail, c.respNome),
      pct = Number(c.comissaoPct) || 0;
    (c.pagamentos || [])
      .filter(p => p && !p.excluido && ondeEsta(p) === "caixa")
      .forEach(p => {
        const d = p.repassadoEm || p.data,
          paga = !!p.comissaoPagaEm,
          desc = [c.instNome, p.alunoNome || (p.tipo === "antecipacao" ? "antecipação do colégio" : "pagamento do colégio")]
            .filter(Boolean)
            .join(" · ");
        venda(d, p.valor, "Contrato do colégio", "Becas", pessoa);
        if (!p.conferido) return void aConferirContrato++;
        if (pct > 0) return comissao(d, p.valor, "pct", String(pct), pessoa, paga, desc);
        const b = baseItens(p);
        if (b) Object.entries(b).forEach(([k, c]) => comissao(d, reais(c), "contrato", k, pessoa, paga, desc));
        else comissao(d, p.valor, "aluguel", formaDe(p.forma) || "Dinheiro", pessoa, paga, desc);
      });
  });

  const marcadas = [];
  insts.forEach(i => {
    (i.visitas || []).forEach(v => {
      if (v.data && /visita/i.test(v.como || "Visita")) P(mes(v.data), quem(v.porEmail, v.por)).visitas++;
    });
    if (i.etapa === INST.FECHADO && i.fechadoEm) {
      const pe = quem(i.respEmail, i.resp);
      P(mes(i.fechadoEm), pe).fechados++;
      const Fo = M(mes(i.fechadoEm)).form;
      Fo.colegios++;
      if (pe) soma(Fo.pessoas, pe, "colegios", 1);
    }
    if (
      i.followup &&
      i.followup >= hoje &&
      i.etapa !== INST.FECHADO &&
      i.etapa !== INST.NAO_FECHOU &&
      (i.proximoPasso === "Voltar para visita" || i.etapa === INST.AGENDAR_VISITA || i.followupHora)
    )
      marcadas.push({ data: i.followup, hora: i.followupHora || "", por: quem(i.respEmail, i.resp), inst: i.nome || "" });
  });
  marcadas.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  // guarda só os últimos 24 meses
  const corte = mes(hoje).replace(/^(\d{4})/, y => String(Number(y) - 2));
  Object.keys(meses).forEach(m => {
    if (m < corte) delete meses[m];
  });
  return {
    meses,
    aReceber: reais(aReceber),
    aConferir,
    aConferirFunil,
    aConferirContrato,
    marcadas: marcadas.slice(0, 40),
    agora: { funil: agoraFunil, form: agoraForm, pr: agoraPR },
    geradoEm: new Date().toISOString(),
    hoje
  };
}

// Soma os meses de um período (lista de "AAAA-MM")
export function periodo(resumo, listaMeses) {
  const out = { total: 0, n: 0, origem: {}, produto: {}, pessoas: {} };
  listaMeses.forEach(m => {
    const b = resumo.meses[m];
    if (!b) return;
    out.total += b.total;
    out.n += b.n;
    for (const [k, v] of Object.entries(b.origem)) {
      const o = (out.origem[k] = out.origem[k] || { v: 0, n: 0 });
      o.v += v.v;
      o.n += v.n;
    }
    for (const [k, v] of Object.entries(b.produto)) {
      const o = (out.produto[k] = out.produto[k] || { v: 0, n: 0 });
      o.v += v.v;
      o.n += v.n;
    }
    for (const [k, v] of Object.entries(b.pessoas)) {
      const o = (out.pessoas[k] = out.pessoas[k] || { vend: 0, visitas: 0, fechados: 0, com: {}, comPaga: {}, itens: [] });
      if (v.itens) o.itens.push(...v.itens);
      o.vend += v.vend;
      o.visitas += v.visitas;
      o.fechados += v.fechados;
      for (const [kk, c] of Object.entries(v.com)) o.com[kk] = (o.com[kk] || 0) + c;
      for (const [kk, c] of Object.entries(v.comPaga || {})) o.comPaga[kk] = (o.comPaga[kk] || 0) + c;
    }
  });
  out.pr = juntar(listaMeses.map(m => (resumo.meses[m] || {}).pr).filter(Boolean));
  out.form = juntar(listaMeses.map(m => (resumo.meses[m] || {}).form).filter(Boolean));
  out.funil = juntar(listaMeses.map(m => (resumo.meses[m] || {}).funil).filter(Boolean));
  return out; // valores em centavos
}
// Soma objetos de mesma forma (números somam, objetos somam por dentro)
export function juntar(lista) {
  const out = {};
  const add = (dst, src) => {
    for (const [k, v] of Object.entries(src || {})) {
      if (typeof v === "number") dst[k] = (dst[k] || 0) + v;
      else if (v && typeof v === "object") add((dst[k] = dst[k] || {}), v);
    }
  };
  lista.forEach(x => add(out, x));
  return out;
}
// Comissão em centavos de uma pessoa, aplicando as taxas (linha|forma → %)
export function comissaoDe(pessoa, taxaFn) {
  let total = 0,
    semForma = 0;
  for (const [k, base] of Object.entries(pessoa.com || {})) {
    const [linha, forma] = k.split("|");
    if (!forma && linha !== "adesao") {
      semForma++;
      continue;
    }
    total += Math.round((base * taxaFn(linha, forma)) / 100);
  }
  return { total, semForma };
}

// ---------- Desempenho de cada pessoa (o que a equipe vê no Dashboard: só os próprios números) ----------
// Pessoas com e-mail que aparecem no resumo (vendas, comissão, PR, formaturas, funil ou visitas)
export function pessoasDoResumo(resumo) {
  const s = new Set();
  Object.values(resumo.meses || {}).forEach(b => {
    [b.pessoas, (b.pr || {}).pessoas, (b.form || {}).pessoas, (b.funil || {}).pessoas].forEach(x =>
      Object.keys(x || {}).forEach(k => k.includes("@") && s.add(k))
    );
  });
  (resumo.marcadas || []).forEach(x => x.por && String(x.por).includes("@") && s.add(x.por));
  return [...s].sort();
}
// Só os números dessa pessoa, mês a mês (centavos), e as visitas marcadas dela
export function fatiaDaPessoa(resumo, chave) {
  const meses = {};
  Object.entries(resumo.meses || {}).forEach(([m, b]) => {
    const x = {
      pessoa: (b.pessoas || {})[chave] || null,
      pr: ((b.pr || {}).pessoas || {})[chave] || null,
      form: ((b.form || {}).pessoas || {})[chave] || null,
      funil: ((b.funil || {}).pessoas || {})[chave] || null
    };
    if (x.pessoa || x.pr || x.form || x.funil) meses[m] = x;
  });
  return {
    email: chave,
    meses,
    marcadas: (resumo.marcadas || []).filter(x => x.por === chave),
    hoje: resumo.hoje || "",
    geradoEm: resumo.geradoEm || ""
  };
}
// Soma os meses do período da fatia de uma pessoa
export function periodoDaPessoa(fatia, listaMeses) {
  const ms = listaMeses.map(m => (fatia.meses || {})[m]).filter(Boolean);
  return {
    pessoa: juntar(ms.map(x => x.pessoa).filter(Boolean)),
    pr: juntar(ms.map(x => x.pr).filter(Boolean)),
    form: juntar(ms.map(x => x.form).filter(Boolean)),
    funil: juntar(ms.map(x => x.funil).filter(Boolean))
  };
}
// Identificador do documento da pessoa (resumos/pessoa_...): as regras conferem com o e-mail de quem lê
export const idResumoPessoa = email =>
  "pessoa_" +
  String(email || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// O Firestore (SDK do navegador) recusa array dentro de array. Os itens da comissão são listas
// ([linha, forma, base, data, desc, paga]); ao GRAVAR, embrulhamos cada item em { v: [...] }, e ao LER,
// desembrulhamos. (A gravação da madrugada, pelo SDK Admin, aceitava o array cru; isto faz o "Atualizar agora"
// do app gravar igual, em vez de falhar calado com "Nested arrays are not supported".)
// descompactar aceita os dois formatos (item cru e embrulhado), então os resumos antigos continuam sendo lidos.
function mapearItens(r, fn) {
  const ms = r && r.meses;
  if (ms)
    for (const m in ms) {
      const mm = ms[m];
      if (!mm) continue;
      if (mm.pessoa && Array.isArray(mm.pessoa.itens)) mm.pessoa.itens = fn(mm.pessoa.itens);
      if (mm.pessoas)
        for (const k in mm.pessoas) if (mm.pessoas[k] && Array.isArray(mm.pessoas[k].itens)) mm.pessoas[k].itens = fn(mm.pessoas[k].itens);
    }
  return r;
}
export const compactarResumo = r =>
  mapearItens(JSON.parse(JSON.stringify(r || {})), its => its.map(it => (Array.isArray(it) ? { v: it } : it)));
export const descompactarResumo = r => mapearItens(r || {}, its => its.map(it => (Array.isArray(it) ? it : (it && it.v) || [])));
