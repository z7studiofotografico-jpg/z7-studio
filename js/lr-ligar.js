// 1ª vez na tela "Editar no Lightroom": um botão só; a janela do navegador já abre no lugar certo.
import { el } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { barraDe } from "./lr-barra.js";

export async function ligarLightroom(corpo, painel, erro) {
  const d = await R.lembrarPasta();
  if (d && (await R.podeUsar(d))) return painel(d);
  corpo.replaceChildren();
  const agora = barraDe();
  const falta = el("p", "err");
  falta.setAttribute("role", "alert");
  const ligar = async () => {
    falta.textContent = "";
    bLigar.disabled = true;
    agora.mostrar("Esperando você confirmar na janela do navegador…");
    try {
      const x = d || (await R.escolherPasta());
      if (!x) falta.textContent = "Não achei o robô. Abra o Lightroom, clique em Biblioteca, no alto, e toque de novo.";
      else if (!(await R.podeUsar(x, true))) falta.textContent = "Faltou permitir. Toque de novo e escolha “Permitir”.";
      else return painel(x);
    } catch (e) {
      erro(e);
    }
    agora.esconder();
    bLigar.disabled = false;
  };
  const bLigar = U.mkBtn("Ligar ao Lightroom", "btn-primary", () => void ligar());
  const cliques = el("div", "lr-cliques");
  (d ? ["Permitir em todas as visitas"] : ["Selecionar pasta", "Permitir"]).forEach((t, i) => {
    if (i) cliques.append(el("span", "", "depois"));
    cliques.append(el("b", "", t));
  });
  corpo.append(
    el("b", "", d ? "Ligar de novo ao Lightroom" : "Só na primeira vez: ligar o app ao Lightroom"),
    el("p", "", "Deixe o Lightroom aberto e toque no botão."),
    bLigar,
    agora.no,
    falta,
    el("p", "hint", d ? "O navegador pergunta. Clique em:" : "O navegador pergunta duas vezes. Só clique em:"),
    cliques
  );
  if (!d) corpo.append(el("p", "hint", "A janela já abre no lugar certo. Não precisa procurar nem escrever nada."));
}
