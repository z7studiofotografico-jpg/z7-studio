// 🖨️ A loja de fotos impressas do site, do lado do app (23/12/2026, só o admin): manda os preços para o site, traz os
// pedidos pagos para a Fila de impressão e entrega a foto pronta, do jeito que o cliente montou (loja-arte.js).
import { el, sheet, title, wa } from "./ui.js";
import * as U from "./util.js";
import { somaDias } from "./regras.js";
import { api } from "./entrega-site.js";
import { API_SITE } from "./site-previas.js";
import { buscarCodigos, codigoDaEntrega } from "./entrega-codigos.js";
import { produtoDoTamanho } from "./impressoes-regras.js";
import { jpgNoTamanho } from "./folha-desenho.js";
import { LOJA_TAMANHOS, medidas, desenharArte, resumoDoItem } from "./loja-arte.js";

const DPI = 200, // o mesmo do rolo
  PRAZO = 7; // dias depois de pago, só para a ordem da fila
const VISTOS = "z7_loja_vistos";
const reais = cent => "R$ " + (cent / 100).toFixed(2).replace(".", ",");
const nomeDoTam = id => (LOJA_TAMANHOS.find(t => t[0] === id) || [])[1] || id;

// catálogo → { rolo40x60: centavos }. Sem preço (ou com o produto desligado) não vai, e o tamanho não aparece na loja.
export function precosDaLoja(cat) {
  const r = {};
  LOJA_TAMANHOS.forEach(([id]) => {
    const p = cat.find(x => x.id === produtoDoTamanho(id)),
      v = Math.round((Number(p && p.preco) || 0) * 100);
    if (v >= 100) r[id] = v;
  });
  return r;
}
export const mandarPrecos = (C, cat) => api(C, { acao: "precos", precos: JSON.stringify(precosDaLoja(cat)) });

// pedido do site → linha da fila
export function linhaDaLoja(p, codigo = "") {
  const m = new Map();
  p.itens.forEach(i => m.set(i.tam, (m.get(i.tam) || 0) + i.qtd));
  return {
    k: "loja_" + p.nsu,
    col: "loja",
    id: p.nsu,
    doc: p,
    nome: p.cliente || p.quem || "",
    codigo,
    colegio: "",
    ano: "",
    itens: [...m].map(([id, qtd]) => ({ id, qtd })),
    prazo: somaDias(String(p.pagoEm).slice(0, 10), PRAZO)
  };
}
const pagos = async C => (await api(C, { acao: "impressos" })).pedidos || [];
export async function pedidosDaLoja(C) {
  const l = await pagos(C);
  await buscarCodigos(C, C.FS, C.db, l);
  try {
    localStorage.setItem(VISTOS, JSON.stringify(l.map(p => p.nsu)));
  } catch (_) {
    /* sem espaço no aparelho */
  }
  return l.map(p => linhaDaLoja(p, codigoDaEntrega(p)));
}
// quantos pedidos pagos ainda não foram vistos neste aparelho (o aviso no card do Início)
export async function pedidosNovos(C) {
  let v = [];
  try {
    v = JSON.parse(localStorage.getItem(VISTOS)) || [];
  } catch (_) {
    /* nada guardado */
  }
  return (await pagos(C)).filter(p => !v.includes(p.nsu)).length;
}
export const lojaEntregue = (C, nsu) => api(C, { acao: "impressoEntregue", nsu });

async function fotoEmAlta(C, nsu, foto) {
  const f = new FormData();
  f.append("acao", "impressoFoto");
  f.append("nsu", nsu);
  f.append("foto", foto);
  const r = await fetch(API_SITE + "/entrega.php", { method: "POST", body: f, headers: { Authorization: "Bearer " + (await C.token()) } });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) || {}).erro || "A foto não veio do site. Tente de novo.");
  return createImageBitmap(await r.blob());
}
// a letra do texto é a mesma da página do cliente
let letra = null;
const carregarLetra = () =>
  (letra =
    letra ||
    new Promise(ok => {
      const l = el("link");
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600&display=swap";
      l.onload = () =>
        document.fonts.load('600 40px "Playfair Display"').then(
          () => ok(true),
          () => ok(false)
        );
      l.onerror = () => ok(false);
      document.head.append(l);
    }));

export function msgPronta(p) {
  const n = U.first(title(p.quem || p.cliente || "")),
    uma = p.itens.reduce((s, i) => s + i.qtd, 0) === 1;
  return (
    `Oi${n ? ", " + n : ""}! ${uma ? "Sua foto impressa está pronta" : "Suas fotos impressas estão prontas"} 🎉\n\n` +
    "Pode retirar no estúdio: Estrada Dr. Rufino Gonçalves Ferreira, 290, Centro, Nilópolis/RJ. Qual dia fica bom para você?"
  );
}
export const avisarPronta = l => wa(l.doc && l.doc.tel, msgPronta(l.doc), U.toast);

// o pedido aberto: cada foto como o cliente montou, para conferir e baixar no tamanho certo
export function abrirPedidoDaLoja(C, l) {
  const p = l.doc;
  sheet(
    `Pedido da loja: ${title(l.nome)}`,
    (box, close) => {
      box.classList.add("loja-pedido");
      box.append(
        el(
          "p",
          "hint",
          `${l.codigo ? l.codigo + ". " : ""}Pago ${reais(p.valor)} no ${p.forma === "pix" ? "Pix" : "cartão"} em ${U.fmtDate(String(p.pagoEm).slice(0, 10))}. ` +
            `${p.quem ? `Quem comprou: ${title(p.quem)}. ` : ""}Retirada no estúdio.`
        )
      );
      p.itens.forEach((i, n) => {
        const q = el("div", "loja-item"),
          cv = el("canvas"),
          t = el("div");
        t.append(
          el("b", null, `Foto ${nomeDoTam(i.tam)}, ${i.qtd} ${i.qtd > 1 ? "cópias" : "cópia"}`),
          el("span", null, resumoDoItem(i)),
          i.texto ? el("span", null, `Texto: ${i.texto}`) : "",
          el("small", null, i.nome)
        );
        const bt = U.mkBtn("Baixar pronta para imprimir", "btn-primary", async () => {
          bt.disabled = true;
          try {
            const img = await foto,
              m = medidas(i),
              e = DPI / 25.4,
              c = el("canvas");
            c.width = Math.round(m.W * e);
            c.height = Math.round(m.H * e);
            desenharArte(c.getContext("2d"), i, img, img.width, img.height, e);
            const a = el("a");
            a.href = URL.createObjectURL(await jpgNoTamanho(c, DPI));
            a.download = `${[l.codigo, title(l.nome), nomeDoTam(i.tam).replace("×", "x"), `foto ${n + 1}`, `${i.qtd}x`].filter(Boolean).join(" - ")}.jpg`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          } catch (e) {
            C.handleErr(e);
          }
          bt.disabled = false;
        });
        bt.disabled = true;
        t.append(bt);
        q.append(cv, t);
        box.append(q);
        const foto = Promise.all([fotoEmAlta(C, p.nsu, i.foto), i.texto && carregarLetra()]).then(([img, letraOk]) => {
          if (i.texto && !letraOk) throw new Error("A letra do texto não carregou. Confira a internet e abra o pedido de novo.");
          return img;
        });
        foto
          .then(img => {
            const m = medidas(i),
              e = 440 / Math.max(m.W, m.H);
            cv.width = m.W * e;
            cv.height = m.H * e;
            desenharArte(cv.getContext("2d"), i, img, img.width, img.height, e);
            bt.disabled = false;
          })
          .catch(e => C.handleErr(e));
      });
      const a = el("div", "panel-actions"),
        vao = el("span");
      vao.style.flex = "1";
      a.append(vao, U.mkBtn("Fechar", "", close));
      box.append(a);
    },
    { wide: true }
  );
}
