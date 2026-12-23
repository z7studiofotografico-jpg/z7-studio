// 🖨️ Impressões → Tamanhos e preços (23/12/2026, desenho aprovado pelo Adriano): todos os tamanhos da folha A3 e do rolo
// numa tela só. Não é uma segunda tabela: lê e grava o mesmo produto do card "Produtos e estoque" (e do Aluguel).
import { el, sheet, inpReais } from "./ui.js";
import * as U from "./util.js";
import { lerReais, campoReais } from "./regras.js";
import { custoReal } from "./catalogo.js";
import { carregarCatalogo } from "./estoque.js";
import { TAMANHOS, cabeNaFolha } from "./impressoes-medidas.js";
import { produtoDoTamanho } from "./impressoes-regras.js";
import { mandarPrecos } from "./loja-site.js";

const n0 = v => Number(v) || 0;
const semReais = v => campoReais(n0(v).toFixed(2).replace(".", ","));
const PRODUTO_PRONTO = { "39x29": "com moldura", porta10x15: "com o porta-retrato" };
const ordem = t => t.w * t.h;

export async function abrirPrecos(C) {
  const cat = await carregarCatalogo(C);
  sheet(
    "Tamanhos e preços",
    (p, close) => {
      p.classList.add("imp-precos");
      p.append(
        el(
          "p",
          "hint",
          "Valores em reais, por unidade. É o mesmo preço de Produtos e estoque e do Aluguel: mudou aqui, muda lá. De 40×60 a 60×120 no rolo, o preço também vai para a loja do site."
        ),
        el("p", "hint", "O custo aparece quando o papel e a tinta têm custo em Produtos e estoque. O lucro é o preço menos o custo.")
      );
      const linhas = [];
      const grade = el("div", "imp-pr-grade");
      [
        ["Folha A3", TAMANHOS.filter(t => !t.rolo).sort((a, b) => ordem(a) - ordem(b))],
        ["Rolo de 61 cm", TAMANHOS.filter(t => t.rolo)]
      ].forEach(([nome, lista]) => {
        const q = el("div"),
          tit = el("div", "imp-pr imp-pr-titulos");
        ["Tamanho", "Custo", "Preço", "Mínimo", "Lucro"].forEach(x => tit.append(el("span", null, x)));
        q.append(el("h3", null, nome), tit);
        lista.forEach(t => {
          const prod = cat.find(x => x.id === produtoDoTamanho(t.id));
          if (prod) q.append(linha(t, prod));
        });
        grade.append(q);
      });
      function linha(t, prod) {
        const custo = custoReal(prod, cat),
          l = el("div", "imp-pr"),
          quem = el("span"),
          lucro = el("span"),
          campo = (v, o) => {
            const i = inpReais(n0(v) || "", " ");
            i.setAttribute("aria-label", `${o}: ${t.nome}${t.rolo ? " no rolo" : ""}`);
            i.addEventListener("change", () => (i.value = campoReais(i.value)));
            return i;
          },
          preco = campo(prod.preco, "Preço"),
          min = campo(prod.precoMin, "Preço mínimo");
        quem.append(el("b", null, t.nome));
        const obs = [t.rolo ? "" : `${cabeNaFolha(t)} na folha`, PRODUTO_PRONTO[t.id]].filter(Boolean).join(", ");
        if (obs) quem.append(el("small", null, obs));
        const conta = () => {
          const v = lerReais(preco.value),
            g = v - custo;
          lucro.textContent = v && custo ? (g < 0 ? "-" : "") + semReais(Math.abs(g)) : "—";
          lucro.className = v && custo ? (g < 0 ? "perde" : "ganha") : "";
        };
        preco.addEventListener("input", conta);
        conta();
        l.append(quem, el("span", null, custo ? semReais(custo) : "—"), preco, min, lucro);
        linhas.push({ t, prod, preco, min });
        return l;
      }
      const a = el("div", "panel-actions"),
        ok = el("button", "btn btn-primary", "Salvar os preços"),
        vao = el("span");
      ok.type = "submit";
      vao.style.flex = "1";
      a.append(vao, U.mkBtn("Fechar", "", close), ok);
      p.append(grade, a);
      p.addEventListener("submit", async ev => {
        ev.preventDefault();
        const mudou = [];
        for (const { t, prod, preco, min } of linhas) {
          const v = lerReais(preco.value),
            m = lerReais(min.value);
          if (!(v >= 0 && m >= 0) || (preco.value.trim() && !/\d/.test(preco.value)) || (min.value.trim() && !/\d/.test(min.value))) {
            preco.focus();
            return U.toast(`Confira o valor do ${t.nome}.`);
          }
          if (m && m > v) {
            min.focus();
            return U.toast(`${t.nome}: o preço mínimo não pode ser maior que o preço.`);
          }
          if (v !== n0(prod.preco) || m !== n0(prod.precoMin)) mudou.push({ id: prod.id, preco: v, precoMin: m });
        }
        ok.disabled = true;
        try {
          if (!mudou.length) {
            await mandarPrecos(C, cat);
            U.toast("Nenhum preço mudou.");
            return close();
          }
          const b = C.FS.writeBatch(C.db),
            atualizadoEm = new Date().toISOString();
          mudou.forEach(({ id, preco, precoMin }) =>
            b.set(C.FS.doc(C.db, "produtos", id), { preco, precoMin, atualizadoEm }, { merge: true })
          );
          await b.commit();
          mudou.forEach(({ id, preco, precoMin }) =>
            Object.assign(
              cat.find(x => x.id === id),
              { preco, precoMin }
            )
          );
          // a loja do site usa estes preços; se o site não responder, o preço já está salvo no app
          await mandarPrecos(C, cat).catch(() => {
            throw new Error("Os preços foram salvos no app, mas o site não respondeu. Toque em Salvar de novo para a loja ficar igual.");
          });
          U.toast(mudou.length === 1 ? "1 preço salvo ✅" : `${mudou.length} preços salvos ✅`);
          close();
        } catch (e) {
          ok.disabled = false;
          C.handleErr(e);
        }
      });
    },
    { wide: true }
  );
}
