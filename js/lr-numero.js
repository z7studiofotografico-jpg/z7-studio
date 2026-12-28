// 🔎 Consertar pelo número (28/12/2026, pedido do Adriano): quem revisa as fotos na pasta e acha uma ruim digita o número dela
// (ou várias, com vírgula) e elas abrem uma por uma na janela "Consertar a foto".
import { el } from "./ui.js";
import * as U from "./util.js";
import { nomeFoto } from "./lr-fotos.js";

const limpo = t =>
  t
    .trim()
    .toLowerCase()
    .replace(/\.(jpe?g|cr[23]|png|tiff?)$/, "");
const numero = t => (t.match(/(\d+)$/) || [])[1];

// texto: "4230, _MG_4231.jpg 4300". Devolve { achadas: fotos na ordem em que foram escritas, faltam: o que não existe }
export function acharPorNumero(texto, fotos) {
  const nomes = fotos.map(f => limpo(nomeFoto(f)));
  const quais = t => {
    const so = /^\d+$/.test(t) && Number(t);
    return fotos.filter((f, i) => nomes[i] === t || (so !== false && Number(numero(nomes[i])) === so));
  };
  const achadas = new Set();
  const faltam = new Set();
  const ver = t => {
    const l = quais(limpo(t));
    l.forEach(f => achadas.add(f));
    return l.length > 0;
  };
  for (const parte of texto.split(/[,;\n]+/).filter(t => t.trim())) {
    if (ver(parte)) continue; // o nome pode ter espaço
    for (const t of parte.trim().split(/\s+/)) if (!ver(t)) faltam.add(t);
  }
  return { achadas: [...achadas], faltam: [...faltam] };
}

// com(): [erros (lr-pendentes.js, abre a janela), as já editadas, as da pasta inteira]
export function caixaPorNumero(com) {
  const no = el("div", "lr-ensinar");
  const campo = el("input");
  Object.assign(campo, { type: "text", maxLength: 2000, placeholder: "Ex.: 4230, 4231, 4300", autocomplete: "off" });
  const rotulo = el("label", "", "Número da foto");
  rotulo.append(campo);
  const resp = el("p");
  resp.setAttribute("role", "status");
  const form = el("form", "lr-escrever");
  const ir = () => {
    if (!campo.value.trim()) return void (resp.textContent = "Escreva o número da foto.");
    const [erros, prontas, todas] = com();
    const { achadas, faltam } = acharPorNumero(campo.value, prontas);
    const cruas = acharPorNumero(faltam.join(","), todas);
    const diz = [
      cruas.faltam.length && `Não achei nesta pasta: ${cruas.faltam.join(", ")}.`,
      cruas.achadas.length && `Ainda não foi editada: ${cruas.achadas.map(nomeFoto).join(", ")}.`
    ]
      .filter(Boolean)
      .join(" ");
    resp.textContent = diz;
    if (!achadas.length) return;
    campo.value = faltam.join(", ");
    if (diz) U.toast(diz);
    erros.abrir(achadas);
  };
  form.append(rotulo, U.mkBtn("Abrir", "", ir));
  form.onsubmit = ev => {
    ev.preventDefault();
    ir();
  };
  no.append(
    el("b", "", "🔎 Consertar pelo número"),
    el("p", "", "Achou uma foto ruim na pasta? Escreva o número dela e aperte Abrir. Para várias, separe com vírgula."),
    form,
    resp
  );
  return no;
}
