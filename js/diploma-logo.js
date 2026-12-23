// 🏛️ (23/12/2026) O emblema do município ou o logo do colégio nas artes, com um clique: "Colégio público" mostra os municípios
// que o app já tem; "Colégio particular" usa o logo do próprio colégio. O que a pessoa envia fica guardado e entra sozinho depois:
// dentro do app, no cadastro (js/diploma-abrir.js); fora dele, neste navegador.
import { LOGOS, CID, DISTRITO } from "./diploma-modelos.js";
import { s, embl, logoP, porLogo } from "./diploma-arte.js";
const $ = i => document.getElementById(i);
const CHAVE = "z7-emblema-"; // no navegador: o nome do município ou "#" + o nome do colégio
let T = null, // o que a tela entrega: { le, diz, mostra, marca, ver, imagem, escola }
  aba = "escola",
  mexeu = false, // a pessoa já escolheu público ou particular?
  escolha = null; // o que a pessoa clicou vale também quando ela troca de modelo
export const logoEscolhido = () => escolha;
const extras = new Set(); // municípios escritos pela pessoa
const municipios = () => {
  const mais = [...Object.keys(embl).filter(k => k[0] !== "#"), ...extras].filter(k => !CID.includes(k));
  return [...CID.slice(0, -1), ...new Set(mais), CID.at(-1)]; // o Governo do Estado fica por último
};
const comDistrito = c => {
  const d = Object.keys(DISTRITO).find(k => DISTRITO[k] === c);
  return d ? `${c} (e ${d})` : c;
};
const chaveColegio = () => "#" + s.colegio.trim();
const temEmblema = c => !!(embl[c] || LOGOS[c]);
const logoDoColegio = () => embl[chaveColegio()] || logoP;

function poe(logo, cidade = s.cidade) {
  escolha = { logo, cidade };
  Object.assign(s, escolha);
}
// a cidade da data acompanha o município (o Governo do Estado não é cidade)
function cidadeNaData(c) {
  if (c !== "Governo do Estado" && /^[^,]+,/.test(s.data) && /20\d\d/.test(s.data)) s.data = s.data.replace(/^[^,]+/, () => c);
}
// os botões desta parte; devolve false se o botão não é daqui
export function cliqueLogo(b) {
  const d = b.dataset;
  if (d.rede) {
    mexeu = true;
    aba = d.rede;
    if (aba === "escola") poe("escola");
    else {
      // já conhece o município pelo cadastro: um clique basta (CIEP e colégio estadual usam o do Governo do Estado)
      const doEstado = /^(ciep|c\.? ?e\.? |col[eé]gio estadual)/i.test(s.colegio),
        c = s.cidade || (doEstado ? "Governo do Estado" : T.escola()?.cidade);
      if (c) poe("cidade", c);
    }
  } else if (d.cid) {
    poe("cidade", d.cid);
    cidadeNaData(d.cid);
    T.diz(
      temEmblema(d.cid)
        ? "Emblema colocado: " + d.cid + "."
        : "Ainda não tenho o emblema de " + d.cid + ". Envie uma vez e ele fica guardado."
    );
  } else if (d.salvo) {
    s.colegio = d.salvo;
    poe("escola");
  } else if (b.id === "maisMunicipio") {
    const t = $("outroMunicipio").value.trim(),
      igual = municipios().find(c => c.localeCompare(t, "pt-BR", { sensitivity: "base" }) === 0),
      c = igual || DISTRITO[t] || t;
    if (!t) return T.diz("Escreva o nome do município."), true;
    if (!igual && c === t) extras.add(c);
    $("outroMunicipio").value = "";
    return cliqueLogo({ dataset: { cid: c } });
  } else if (b.id === "semLogo") poe("");
  else return false;
  return true;
}
// ao abrir um colégio do cadastro: público abre nos municípios, particular no logo
export function abreColegio(e) {
  escolha = null;
  aba = e.publico ? "cidade" : "escola";
}
function botao(texto, img, dados) {
  const b = document.createElement("button"),
    n = document.createElement("span");
  Object.assign(b.dataset, dados);
  n.textContent = texto;
  if (img) {
    const i = new Image();
    i.alt = "";
    i.src = img;
    b.append(i);
  } else {
    const v = document.createElement("i");
    v.textContent = "Enviar emblema";
    b.append(v);
  }
  b.append(n);
  return b;
}
const figura = c => (embl[c] ? embl[c].src || embl[c].toDataURL() : LOGOS[c] || "");
export function mostraLogo() {
  if (s.logo && s.logo !== aba && !mexeu && (s.logo === "escola" || s.cidade) && !T.escola()) aba = s.logo;
  document.querySelectorAll("[data-rede]").forEach(b => b.setAttribute("aria-pressed", b.dataset.rede === aba));
  const pub = aba === "cidade";
  $("municipios").hidden = $("novoMunicipio").hidden = !pub;
  if (pub) $("municipios").replaceChildren(...municipios().map(c => botao(comDistrito(c), figura(c), { cid: c })));
  $("municipios")
    .querySelectorAll("[data-cid]")
    .forEach(b => b.setAttribute("aria-pressed", s.logo === "cidade" && b.dataset.cid === s.cidade));
  const falta = pub && s.logo === "cidade" && s.cidade && !temEmblema(s.cidade),
    tem = logoDoColegio();
  $("enviaLogo").hidden = pub && !falta;
  $("enviaLogo").firstChild.nodeValue = pub
    ? "Enviar o emblema de " + s.cidade
    : (tem ? "Trocar o logo" : "Enviar o logo") + " do colégio (PNG com fundo transparente fica melhor)";
  $("qualLogo").hidden = pub;
  $("qualLogo").textContent = tem
    ? "O logo de " + (s.colegio.trim() || "seu colégio") + " está guardado e entra sozinho."
    : "Envie uma vez: o logo fica guardado neste colégio e entra sozinho nas próximas artes.";
  // fora do app não há cadastro: os logos já enviados ficam numa lista
  const salvos = pub || T.escola() ? [] : Object.keys(embl).filter(k => k[0] === "#" && k.length > 1);
  $("logosSalvos").hidden = !salvos.length;
  $("logosSalvos").replaceChildren(...salvos.map(k => botao(k.slice(1), figura(k), { salvo: k.slice(1) })));
  $("logosSalvos")
    .querySelectorAll("[data-salvo]")
    .forEach(b => b.setAttribute("aria-pressed", s.logo === "escola" && b.dataset.salvo === s.colegio.trim()));
  $("semLogo").setAttribute("aria-pressed", !s.logo);
}
async function guarda(k, c, nome) {
  const e = T.escola();
  try {
    if (e?.guardarLogo) await e.guardarLogo(k[0] === "#" ? "" : k, T.imagem(c));
    else localStorage.setItem(CHAVE + k, c.toDataURL());
    T.diz(nome + " guardado. Da próxima vez ele já aparece aqui.");
  } catch {
    T.diz(nome + " colocado, mas não ficou guardado.");
  }
}
function recebe(i) {
  const c = document.createElement("canvas"),
    z = Math.min(1, 900 / i.width);
  c.width = i.width * z;
  c.height = i.height * z;
  c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
  T.marca();
  const pub = aba === "cidade",
    k = pub ? s.cidade : chaveColegio();
  poe(aba);
  if (k === "#") {
    porLogo(c);
    T.diz("Logo colocado. Escreva o nome do colégio antes de enviar para ele ficar guardado.");
  } else {
    embl[k] = c;
    guarda(k, c, pub ? "Emblema de " + k : "Logo de " + s.colegio.trim());
  }
  $("lg").value = "";
  T.mostra();
}
// imagens guardadas: { "Mesquita": dataURL, "#Colégio Tal": dataURL }
export function carregaLogos(mapa) {
  for (const [k, v] of Object.entries(mapa))
    if (k && v) {
      const i = new Image();
      i.onload = () => {
        embl[k] = i;
        mostraLogo();
        T.ver();
      };
      i.src = v;
    }
}
export function iniciaLogo(tela) {
  T = tela;
  $("lg").addEventListener("change", e => T.le(e.target.files[0], recebe));
  try {
    carregaLogos(
      Object.fromEntries(
        Object.keys(localStorage)
          .filter(k => k.startsWith(CHAVE))
          .map(k => [k.slice(CHAVE.length), localStorage.getItem(k)])
      )
    );
  } catch {}
}
