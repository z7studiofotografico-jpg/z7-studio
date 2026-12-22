// Os três botões de pagamento da parcela (03/12/2026): 💠 Pix · 📄 Boleto · 💳 Cartão.
// Pix e Boleto = a cobrança do Banco Inter que o robô gera sozinho até 10 dias antes de vencer (js/inter-regras.js);
// Cartão = link da InfinitePay só desta parcela (o código fica no formando em "linkParcela").
// Todos dão baixa sozinhos: ninguém precisa marcar a parcela como paga.
import { pagasDe, nParcelas, valorParcela, vencDa, quitado, brl, lerReais, somaDias, multaJuros } from "./regras.js";
import { cobrancaAtual, textoPagarInter, opcoesParcelas, refParcelas, numerosRef } from "./inter-regras.js";
import { lerCep } from "./cep.js";
import { API_SITE } from "./site-previas.js";
import { codigoNovo } from "./link-previa.js";
import { noComputador, abrirWhatsAppWeb } from "./enviar-computador.js";
import { el, sheet, title, field, sel, inpReais } from "./ui.js";
import { quemCobrar, escolherQuem, deQuem, oi } from "./va-quem.js";
import * as U from "./util.js";

const primeiro = f => U.first(title(f.nome || ""));

function abrirZap(tel, texto) {
  const d = String(tel || "").replace(/\D/g, "");
  if (!d) return U.toast("Sem WhatsApp cadastrado");
  if (noComputador()) abrirWhatsAppWeb(d, texto);
  else window.open(`https://wa.me/${d.length <= 11 ? "55" + d : d}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
}
async function copiar(txt, msg) {
  try {
    await navigator.clipboard.writeText(txt);
    U.toast(msg || "Copiado ✅");
  } catch (_) {
    U.toast("Não consegui copiar. Segure o texto para copiar.");
  }
}

// o Pix e o boleto do Inter vencem em até 60 dias; o link do cartão vai até R$ 5.000 (limites do site)
const MAX_DIAS = 60,
  MAX_CARTAO = 5000;

const quaisParc = (f, de, ate) => `${ate > de ? "das parcelas" : "da parcela"} ${numerosRef(f, de, ate)}`;

// (03/12/2026) de quais parcelas e quanto: para o Pix, o boleto e o "Parcela paga". Começa nas atrasadas (todas) ou
// na do mês; (22/12/2026) no fim da lista, um mês só, fora da ordem. O valor muda sozinho com as parcelas e dá para mudar à mão (negociação). Com comData, pede a data também.
export function pedirParcelasValor(f, o = {}) {
  const hojeS = U.todayStr();
  const { atras, ops, soltas } = opcoesParcelas(f, hojeS);
  if (!ops.length) return Promise.resolve(null);
  // ao gerar boleto/Pix (o.comVenc), o valor já leva a multa de 2% e os juros de 1%/mês das parcelas em atraso
  // (regra jurídica). No registro de dinheiro recebido (o.comData) fica o valor da tabela, pra digitar o que entrou.
  const acrescimo = x => {
    if (!o.comVenc) return 0;
    let extra = 0;
    for (let n = x.de; n <= x.ate; n++) {
      const vc = vencDa(x.f, n);
      if (vc && vc < hojeS) {
        const m = multaJuros(valorParcela(f, n), vc, hojeS);
        extra += m.multa + m.juros;
      }
    }
    return Math.round(extra * 100) / 100;
  };
  const valorCom = x => Math.round((x.valor + acrescimo(x)) * 100) / 100;
  return new Promise(res => {
    let feito = false;
    sheet(
      o.titulo || `Pagamento · ${primeiro(f)}`,
      (fp, fechar) => {
        if (atras)
          fp.append(
            el(
              "p",
              "aviso-atraso",
              `⚠️ ${atras === 1 ? "1 parcela atrasada" : atras + " parcelas atrasadas"} (${
                atras === 1 ? "a " + ops[0].nums : ops[atras - 1].nums
              } · ${ops[atras - 1].meses})`
            )
          );
        const s = sel(
          ops.map(x => [
            String(x.q),
            `${x.q === 1 ? "Parcela " : "Parcelas "}${x.nums} · ${x.meses} · ${brl(valorCom(x))}` +
              (acrescimo(x) > 0 ? " (c/ multa e juros)" : "") +
              (atras > 1 && x.q === atras ? " · todas as atrasadas" : "")
          ]),
          String(Math.max(1, atras))
        );
        // um mês específico, sem pagar os que vêm antes (ex.: a família achou só o boleto de outubro)
        if (soltas.length) {
          const g = el("optgroup");
          g.label = "Só um mês, pulando os outros";
          soltas.forEach((x, i) => {
            const m = acrescimo(x) > 0 ? " (c/ multa e juros)" : "";
            g.append(new Option(`Só a parcela ${x.nums} · ${x.meses} · ${brl(valorCom(x))}${m}`, "so" + i));
          });
          s.append(g);
        }
        const escolhida = () => (s.value.startsWith("so") ? soltas[Number(s.value.slice(2))] : ops[Number(s.value) - 1]);
        const v = inpReais(valorCom(ops[Math.max(1, atras) - 1]));
        const notaMj = el("p", "hint");
        const mostrarNota = x => {
          const a = acrescimo(x);
          notaMj.textContent = a > 0 ? `Inclui multa de 2% e juros de 1%/mês do atraso: +${brl(a)}.` : "";
          notaMj.hidden = !a;
        };
        s.addEventListener("change", () => {
          const x = escolhida();
          if (x) {
            v.value = inpReais(valorCom(x)).value;
            mostrarNota(x);
          }
        });
        fp.append(field("Referente a", s), field("Valor (R$) — dá para mudar para negociar", v));
        mostrarNota(ops[Math.max(1, atras) - 1]);
        fp.append(notaMj);
        // (03/12/2026) o vencimento do Pix/boleto: o dia que quiser (hoje até 60 dias)
        let vc = null;
        if (o.comVenc) {
          vc = el("input");
          vc.type = "date";
          vc.min = U.todayStr();
          vc.max = somaDias(U.todayStr(), MAX_DIAS);
          // (09/12/2026) o Pix não vale mais só "hoje": vale até o vencimento da parcela (ou +5 dias, se já venceu),
          // para não expirar no mesmo dia. Mesmo assim dá para encurtar/alongar na mão (até 60 dias).
          const vencParcela = vencDa(f, pagasDe(f) + 1);
          // (22/12/2026) parcela adiantada, que vence daqui a mais de 60 dias: fica no máximo (antes a tela não deixava gerar)
          const padraoPix =
            !vencParcela || vencParcela <= U.todayStr() ? somaDias(U.todayStr(), 5) : vencParcela > vc.max ? vc.max : vencParcela;
          vc.value = o.comVenc === "pix" ? padraoPix : somaDias(U.todayStr(), 3);
          fp.append(field(o.comVenc === "pix" ? "Pix vale até" : "Vencimento do boleto", vc));
        }
        let d = null;
        if (o.comData) {
          d = el("input");
          d.type = "date";
          d.value = U.todayStr();
          fp.append(field("Data do pagamento", d));
        }
        const err = el("p", "err");
        err.hidden = true;
        fp.append(err);
        const act = el("div", "actions");
        const ok = el("button", "btn btn-primary", o.ok || "Continuar");
        ok.type = "submit";
        act.append(ok);
        fp.append(act);
        fp.addEventListener("submit", ev => {
          ev.preventDefault();
          const x = escolhida(),
            valor = lerReais(v.value);
          if (!(valor > 0)) {
            err.textContent = "Coloque o valor.";
            err.hidden = false;
            return;
          }
          if (o.max && valor > o.max) {
            err.textContent = `O link do cartão vai até ${brl(o.max)}. Escolha menos parcelas ou use o Pix.`;
            err.hidden = false;
            return;
          }
          if (o.comData && !d.value) {
            err.textContent = "Coloque a data.";
            err.hidden = false;
            return;
          }
          if (vc && (!vc.value || vc.value < U.todayStr())) {
            err.textContent = "Escolha um vencimento de hoje em diante.";
            err.hidden = false;
            return;
          }
          feito = true;
          fechar();
          res(Object.assign({}, x, { valor, data: d ? d.value : "", venc: vc ? vc.value : "" }));
        });
      },
      { onClose: () => !feito && res(null) }
    );
  });
}

const soNoInter = (C, c) => import("./inter-cobrar.js").then(m => m.cancelarNoInter(C, c));
async function cancelarDoAluno(C, f, c) {
  const { cancelarNoInter } = await import("./inter-cobrar.js");
  await cancelarNoInter(C, c);
  await C.FS.updateDoc(C.FS.doc(C.db, "formandos", f.id), { cobInter: C.FS.deleteField(), atualizadoEm: new Date().toISOString() });
  f.cobInter = null;
}

// 💠 Pix e 📄 Boleto: mostra a cobrança que já existe (mandar, copiar, cancelar) ou gera outra na hora
export async function abrirInter(C, f, tipo) {
  if (quitado(f)) return U.toast("Este aluno já está quitado ✓");
  const pix = tipo === "pix",
    c = cobrancaAtual(f);
  // (09/12/2026) Pix vencido: se a validade já passou, não reaproveita o antigo (a família não consegue pagar) —
  // gera um Pix novo na hora. Assim, ao reenviar, sempre sai um Pix que dá para pagar.
  const vencido = pix && c && c.venc && c.venc < U.todayStr();
  if (c && (pix ? c.pix : c.linha) && !vencido) return mostrarDoAluno(C, f, c, tipo);
  return gerarDoAluno(C, f, tipo);
}

async function gerarDoAluno(C, f, tipo) {
  const pix = tipo === "pix";
  const e = await pedirParcelasValor(f, {
    titulo: `${pix ? "💠 Pix" : "📄 Boleto"} · ${primeiro(f)}`,
    ok: pix ? "💠 Gerar o Pix" : "📄 Gerar o boleto",
    comVenc: pix ? "pix" : "boleto"
  });
  if (!e) return;
  const total = nParcelas(f),
    q = e.q,
    ref = refParcelas(e.f, e.de, e.ate),
    nums = e.nums;
  let inst = null;
  try {
    const s = f.instId ? await C.FS.getDoc(C.FS.doc(C.db, "instituicoes", f.instId)) : null;
    inst = s && s.exists() ? s.data() : null;
  } catch (_) {
    // sem acesso ao colégio: o boleto pede o CEP
  }
  const ec = inst && inst.endereco && lerCep(inst.endereco.cep) ? inst.endereco : null;
  const { cobrarInter } = await import("./inter-cobrar.js");
  return cobrarInter(
    C,
    {
      col: "formandos",
      id: f.id,
      n: e.de,
      q,
      venc: e.venc,
      nome: f.nome,
      tel: f.tel,
      // a mãe, o pai ou o aluno: pergunta na hora de mandar
      escolher: fazer =>
        escolherQuem(quemCobrar(f, C.P), p => fazer({ tel: p.tel, oi: oi(p), de: p.q === "aluno" ? "" : " da formatura" + deQuem(f, p) })),
      valor: e.valor,
      ref,
      desc: q > 1 ? `Formatura - parcelas ${nums} de ${total}` : `Formatura - parcela ${nums}/${total}`,
      oque: q > 1 ? `das parcelas ${nums} (${e.meses})` : `da parcela ${nums}/${total} (${e.meses})`,
      vs: e.vs,
      fora: e.fora,
      cpf: f.cpf,
      endereco: f.endereco,
      cepColegio: ec,
      // a de um mês fora da ordem não ocupa o lugar da cobrança da próxima parcela (cobInter)
      cancelar: C.isAdmin ? c => (e.fora ? soNoInter(C, c) : cancelarDoAluno(C, f, c)) : null,
      salvar: patch => {
        const x = Object.assign({}, patch);
        if (!C.isAdmin || e.fora) delete x.cobInter; // a cobrança no aluno, só o admin grava (regra do banco)
        if (x.cobInter)
          x.cobInter = Object.assign({ n: e.de }, x.cobInter, q > 1 ? { q } : {}, { ref: x.cobInter.ref || "", referente: ref });
        return Object.keys(x).length
          ? C.FS.updateDoc(C.FS.doc(C.db, "formandos", f.id), Object.assign(x, { atualizadoEm: new Date().toISOString() }))
          : null;
      }
    },
    tipo
  );
}

function mostrarDoAluno(C, f, c, tipo) {
  const pix = tipo === "pix",
    q = Number(c.q) || 1,
    de = c.n,
    ate = c.n + q - 1,
    ref = c.referente || refParcelas(f, de, ate),
    valor = Number(c.valor) || valorParcela(f, de);
  sheet(
    `${pix ? "💠 Pix" : "📄 Boleto"} · ${primeiro(f)}`,
    (b, fechar) => {
      b.append(el("p", "aviso-ref", `📌 ${ref}`));
      b.append(el("p", "hint", `${brl(valor)} · vence ${U.fmtDate(c.venc)} · pelo Banco Inter, com baixa automática`));
      const codigo = pix ? c.pix : c.linha;
      const caixa = el("textarea");
      caixa.readOnly = true;
      caixa.rows = pix ? 5 : 3;
      caixa.value = codigo;
      b.append(field(pix ? "Pix Copia e Cola" : "Linha digitável do boleto", caixa));
      const textoPara = p =>
        `${oi(p)} Aqui é do Z7 Studio 📸 Segue ${pix ? "o Pix" : "o boleto"} ${quaisParc(f, de, ate)}${p.q === "aluno" ? "" : " da formatura" + deQuem(f, p)} ` +
        `(${brl(valor)}, vence ${U.fmtDate(c.venc)}).` +
        textoPagarInter(c, { nome: f.nome, boleto: !pix, ref }) +
        "\n\nDepois é só nos enviar o comprovante, por favor 😊";
      const act = el("div", "actions");
      act.append(
        U.mkBtn("💬 Mandar no WhatsApp", "btn-primary", () => {
          escolherQuem(quemCobrar(f, C.P), p => {
            abrirZap(p.tel, textoPara(p));
            copiar(textoPara(p), "Mensagem copiada ✅");
          });
        }),
        U.mkBtn(pix ? "📋 Copiar o Pix" : "📋 Copiar a linha", "", () => copiar(codigo))
      );
      // (03/12/2026) troca de kit, outro valor ou outras parcelas: cancela esta e gera outra
      if (C.isAdmin)
        act.append(
          U.mkBtn("✏️ Pagar mais parcelas ou mudar o valor", "", async () => {
            if (!confirm("Cancelar esta cobrança no Inter e gerar outra?")) return;
            try {
              await cancelarDoAluno(C, f, c);
              fechar();
              U.toast("Cobrança cancelada no Inter");
              await gerarDoAluno(C, f, tipo);
            } catch (e) {
              C.handleErr(e);
            }
          }),
          U.mkBtn(`🚫 Cancelar ${c.linha ? "boleto" : "Pix"}`, "btn-danger", async () => {
            if (
              !confirm(`Cancelar ${c.linha ? "este boleto" : "este Pix"} no Banco Inter? A família não vai mais conseguir pagar por ele.`)
            )
              return;
            try {
              await cancelarDoAluno(C, f, c);
              fechar();
              U.toast(`${c.linha ? "Boleto" : "Pix"} cancelado no Inter ✅`);
            } catch (e) {
              C.handleErr(e);
            }
          })
        );
      b.append(act);
    },
    { div: true }
  );
}

// 💳 Cartão: link da InfinitePay (o código do formando fica em linkParcela). (22/12/2026) pergunta de quais parcelas:
// dá para pagar várias de uma vez, também as que ainda vão vencer. "linkParcelaRef" guarda o que o link cobre, para a
// baixa automática registrar todas.
export async function pagarCartao(C, f) {
  if (quitado(f)) return U.toast("Este aluno já está quitado ✓");
  const e = await pedirParcelasValor(f, { titulo: `💳 Cartão · ${primeiro(f)}`, ok: "💳 Criar o link do cartão", max: MAX_CARTAO });
  if (!e) return;
  const total = nParcelas(f),
    codigo = f.linkParcela || codigoNovo();
  const fd = new FormData();
  fd.append("c", codigo);
  fd.append("valor", String(Math.round(Number(e.valor) * 100)));
  const quais = e.q > 1 ? `parcelas ${e.nums} de ${total}` : `parcela ${e.nums}/${total}`;
  fd.append("desc", `Formatura · ${quais} · ${title(f.nome || "")}`.slice(0, 120));
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + "/cobrar.php", { method: "POST", body: fd, headers: { Authorization: "Bearer " + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.erro || "Não consegui criar o link do cartão (" + r.status + ").");
  const ref = { n: e.de, q: e.q, valor: e.valor, vs: e.vs };
  await C.FS.updateDoc(C.FS.doc(C.db, "formandos", f.id), { linkParcela: codigo, linkParcelaRef: ref });
  Object.assign(f, { linkParcela: codigo, linkParcelaRef: ref });
  const textoPara = x =>
    `${oi(x)} Aqui é do Z7 Studio 📸 Para pagar ${e.q > 1 ? "as" : "a"} ${quais}${x.q === "aluno" ? "" : " da formatura" + deQuem(f, x)} (${brl(e.valor)}) no cartão, ` +
    `é só abrir este link:\n${j.url}\nO pagamento é pela InfinitePay, seguro, e a confirmação chega para a gente na hora 😊`;
  escolherQuem(quemCobrar(f, C.P), x => {
    abrirZap(x.tel, textoPara(x));
    copiar(textoPara(x), "Link do cartão na mensagem do WhatsApp (e copiado) ✅");
  });
}
