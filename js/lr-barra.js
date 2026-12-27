import { el } from "./ui.js";

// A barra que diz o que está acontecendo. mostrar(texto, feitas, total): sem total, ela corre sem número.
export function barraDe() {
  const no = el("div", "lr-agora");
  const cab = el("div", "lr-agora-cab");
  const txt = el("span");
  txt.setAttribute("role", "status");
  const pct = el("b");
  const barra = el("div", "lr-barra");
  const cheio = el("i");
  barra.setAttribute("role", "progressbar");
  barra.setAttribute("aria-valuemin", "0");
  barra.setAttribute("aria-valuemax", "100");
  cab.append(txt, pct);
  barra.append(cheio);
  no.append(cab, barra);
  no.hidden = true;
  const mostrar = (texto, feitas, total) => {
    no.hidden = false;
    if (txt.textContent !== texto) txt.textContent = texto;
    barra.setAttribute("aria-label", texto);
    barra.classList.toggle("sem-fim", !total);
    const p = total ? Math.floor((100 * feitas) / total) : 0;
    pct.textContent = total ? p + "%" : "";
    cheio.style.width = total ? p + "%" : "";
    if (total) barra.setAttribute("aria-valuenow", String(p));
    else barra.removeAttribute("aria-valuenow");
  };
  return { no, mostrar, esconder: () => (no.hidden = true) };
}
