// Aluguel de becas (03/12/2026): o que falta receber em 💠 Pix · 📄 Boleto (Banco Inter, na hora) · 💳 Cartão
// (link da InfinitePay com o código no aluguel em "linkPag"). Todos dão baixa sozinhos.
import { botoesInter } from "./inter-cobrar.js";
import { API_SITE } from "./site-previas.js";
import { codigoNovo } from "./link-previa.js";
import { ESTUDIO } from "./mensagens.js";
import { title } from "./ui.js";
import { brl } from "./regras.js";
import * as U from "./util.js";

async function cartaoBecas(C, x, valor, salvar, wa) {
  const codigo = x.linkPag || codigoNovo();
  if (!x.linkPag) await salvar(x, { linkPag: codigo }, "Link do cartão criado");
  const fd = new FormData();
  fd.append("c", codigo);
  fd.append("valor", String(Math.round(Number(valor) * 100)));
  fd.append("desc", ("Aluguel de becas · " + (x.cliente || "")).slice(0, 120));
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + "/cobrar.php", { method: "POST", body: fd, headers: { Authorization: "Bearer " + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.erro || "Não consegui criar o link do cartão (" + r.status + ").");
  wa(
    x,
    `Oi, ${U.first(title(x.cliente))}! Aqui é do ${ESTUDIO.nome} 📸 Para pagar o aluguel das becas (${brl(valor)}) no cartão, é só abrir este link:\n${j.url}\nA confirmação chega para a gente na hora 😊`
  );
}

export function botoesPagarBecas(C, x, pend, salvar, wa) {
  return botoesInter(
    C,
    () => ({
      col: "becas",
      id: x.id,
      nome: x.cliente,
      tel: x.tel,
      valor: pend,
      desc: "Aluguel de becas - " + (x.cliente || ""),
      oque: "do aluguel das becas",
      cpf: x.cpf,
      endereco: x.endereco,
      salvar: patch => salvar(x, patch, "Dados do pagamento anotados")
    }),
    () => cartaoBecas(C, x, pend, salvar, wa)
  );
}
