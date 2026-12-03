// Os três botões de pagamento da parcela (03/12/2026): 💠 Pix · 📄 Boleto · 💳 Cartão.
// Pix e Boleto = a cobrança do Banco Inter que o robô gera sozinho até 10 dias antes de vencer (js/inter-regras.js);
// Cartão = link da InfinitePay só desta parcela (o código fica no formando em "linkParcela").
// Todos dão baixa sozinhos: ninguém precisa marcar a parcela como paga.
import { pagasDe, nParcelas, valorParcela, vencDa, quitado, brl } from "./regras.js";
import { cobrancaAtual, faltaParaEmitir, textoPagarInter, JANELA_DIAS } from "./inter-regras.js";
import { API_SITE } from "./site-previas.js";
import { codigoNovo } from "./link-previa.js";
import { noComputador, abrirWhatsAppWeb } from "./enviar-computador.js";
import { el, sheet, title, field } from "./ui.js";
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

// cabeçalho comum: a parcela atual, o valor e o vencimento
function infoParcela(f) {
  const n = pagasDe(f) + 1;
  return { n, total: nParcelas(f), valor: valorParcela(f, n), venc: vencDa(f, n) };
}

// a cobrança ainda não foi gerada: explica e (admin) "Gerar agora"
function aindaNao(C, f, p, b) {
  const c = f.cobInter || {};
  const falta = faltaParaEmitir(f);
  if (falta.length)
    b.append(el("p", "hint", `Não dá para gerar o Pix e o boleto do Inter: falta ${falta.join(" e ")} no cadastro do aluno.`));
  else if (c.pedido && c.n === p.n)
    b.append(el("p", "hint", c.erro ? `O Inter recusou: ${c.erro}` : "⏳ Pedido feito. O Pix e o boleto chegam em até 10 minutos."));
  else
    b.append(
      el(
        "p",
        "hint",
        `O Pix e o boleto desta parcela ainda não foram gerados. O app gera sozinho até ${JANELA_DIAS} dias antes do vencimento (${U.fmtDate(p.venc)}).`
      )
    );
  if (C.isAdmin && !falta.length && !(c.pedido && c.n === p.n && !c.erro))
    b.append(
      U.mkBtn("⚡ Gerar agora", "btn-primary", async () => {
        await C.FS.updateDoc(C.FS.doc(C.db, "formandos", f.id), {
          "cobInter.pedido": true,
          "cobInter.n": p.n,
          "cobInter.erro": null,
          atualizadoEm: new Date().toISOString()
        });
        U.toast("Pedido feito: o Pix e o boleto chegam em até 10 minutos ✅");
        b.closest(".sheet") && b.closest(".sheet").remove();
      })
    );
}

// 💠 Pix e 📄 Boleto: mostra o código, copia e manda no WhatsApp
export function abrirInter(C, f, tipo) {
  if (quitado(f)) return U.toast("Este aluno já está quitado ✓");
  const p = infoParcela(f),
    c = cobrancaAtual(f),
    pix = tipo === "pix";
  sheet(
    `${pix ? "💠 Pix" : "📄 Boleto"} · ${primeiro(f)} · parcela ${p.n}/${p.total}`,
    b => {
      b.append(el("p", "hint", `${brl(p.valor)} · vence ${U.fmtDate(c ? c.venc : p.venc)} · pelo Banco Inter, com baixa automática`));
      const codigo = c && (pix ? c.pix : c.linha);
      if (!codigo) return aindaNao(C, f, p, b);
      const caixa = el("textarea");
      caixa.readOnly = true;
      caixa.rows = pix ? 5 : 3;
      caixa.value = codigo;
      b.append(field(pix ? "Pix Copia e Cola" : "Linha digitável do boleto", caixa));
      const texto =
        `Oi, ${primeiro(f)}! Aqui é do Z7 Studio 📸 Segue ${pix ? "o Pix" : "o boleto"} da parcela ${p.n}/${p.total} ` +
        `(${brl(p.valor)}, vence ${U.fmtDate(c.venc)}).` +
        textoPagarInter(c, { pix, boleto: !pix }) +
        "\n\nA confirmação chega para a gente sozinha 😊";
      const act = el("div", "actions");
      act.append(
        U.mkBtn("💬 Mandar no WhatsApp", "btn-primary", () => {
          abrirZap(f.tel, texto);
          copiar(texto, "Mensagem copiada ✅");
        }),
        U.mkBtn(pix ? "📋 Copiar o Pix" : "📋 Copiar a linha", "", () => copiar(codigo))
      );
      b.append(act);
    },
    { div: true }
  );
}

// 💳 Cartão: link da InfinitePay com o valor desta parcela (o código do formando fica em linkParcela)
export async function pagarCartao(C, f) {
  if (quitado(f)) return U.toast("Este aluno já está quitado ✓");
  const p = infoParcela(f);
  const codigo = f.linkParcela || codigoNovo();
  const fd = new FormData();
  fd.append("c", codigo);
  fd.append("valor", String(Math.round(Number(p.valor) * 100)));
  fd.append("desc", `Formatura · parcela ${p.n}/${p.total} · ${title(f.nome || "")}`.slice(0, 120));
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + "/cobrar.php", { method: "POST", body: fd, headers: { Authorization: "Bearer " + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.erro || "Não consegui criar o link do cartão (" + r.status + ").");
  if (!f.linkParcela) await C.FS.updateDoc(C.FS.doc(C.db, "formandos", f.id), { linkParcela: codigo });
  const texto =
    `Oi, ${primeiro(f)}! Aqui é do Z7 Studio 📸 Para pagar a parcela ${p.n}/${p.total} (${brl(p.valor)}) no cartão, ` +
    `é só abrir este link:\n${j.url}\nO pagamento é pela InfinitePay, seguro, e a confirmação chega para a gente na hora 😊`;
  abrirZap(f.tel, texto);
  copiar(texto, "Link do cartão na mensagem do WhatsApp (e copiado) ✅");
}
