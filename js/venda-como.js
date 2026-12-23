// O kit que a família escolheu (15/12/2026: PR e Paspatur viraram uma venda só, com as 3 opções juntas).
// A família recebe o link com Paspatur, Kit PR e Kit Completo; quando ela diz qual quer, qualquer pessoa da equipe
// marca aqui, e o preço, as mensagens e os botões de pagamento passam a seguir esse kit (campo vendaComo).
// Pagando pelo link do site, o kit já fica marcado sozinho. Depois de pago, só o admin troca.
import { el, title, comId } from "./ui.js";
import * as U from "./util.js";
import { C, vendaDe, NOME_VENDA, precoTxt, save, ehFormatura } from "./repasse-estado.js";
import { KITS, ICONE_KIT } from "./kits.js";

const PAGOS = ["PAGO", "ENTREGUE"];
export const podeTrocar = it => !ehFormatura() && (C.isAdmin || !PAGOS.includes(it.etapa));
// o valor gravado: o Kit PR é o padrão (campo vazio)
const valorCampo = k => (k === "pr" ? null : k);

// muda o kit do aluno; devolve true se trocou. Pago: pergunta antes (a venda registrada continua com o valor gravado)
export async function trocarVenda(it, para) {
  if (ehFormatura() || vendaDe(it) === para || !KITS.includes(para)) return false;
  if (!podeTrocar(it)) {
    U.toast("Já está pago: só o Adriano ou a Luciana podem trocar.");
    return false;
  }
  if (PAGOS.includes(it.etapa)) {
    const { confirmar } = await import("./confirmar.js");
    const texto =
      `${comId(it, U.first(title(it.nome)) || "O aluno")} passa de ${NOME_VENDA[vendaDe(it)]} para ${NOME_VENDA[para]}. ` +
      "A venda já registrada continua com o valor gravado.";
    if (!(await confirmar(`Trocar para ${NOME_VENDA[para]}?`, texto, { sim: "Sim, trocar", nao: "Não" }))) return false;
  }
  await save(it, { vendaComo: valorCampo(para) }, `Kit escolhido: ${NOME_VENDA[para]}`);
  return true;
}

// a escolha na tela: [🎞️ Paspatur R$ 155] [🖼️ Kit PR R$ 270] [⭐ Kit Completo R$ 360]
export function chaveVenda(it, aoTrocar) {
  const box = el("div", "chips venda-como");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Kit que a família escolheu");
  box.append(el("small", null, "Kit escolhido:"));
  const pode = podeTrocar(it);
  KITS.forEach(k => {
    const preco = precoTxt(Object.assign({}, it, { vendaComo: valorCampo(k) }));
    // nome em cima e o valor embaixo: os 3 cabem lado a lado no celular, sem quebrar torto
    const b = el("button", "chip chip-sm kit-chip");
    b.append(el("span", null, `${ICONE_KIT[k]} ${NOME_VENDA[k]}`), el("small", null, preco));
    b.type = "button";
    const sim = vendaDe(it) === k;
    b.setAttribute("aria-pressed", String(sim));
    if (!sim) {
      b.disabled = !pode;
      if (!pode) b.title = "Já está pago: só o Adriano ou a Luciana podem trocar";
      b.onclick = async () => {
        if ((await trocarVenda(it, k)) && aoTrocar) aoTrocar();
      };
    }
    box.append(b);
  });
  return box;
}
