// Códigos de barras em SVG, sem biblioteca de fora (funciona offline, como o resto do app).
// Só o necessário para a etiqueta dos Correios: Code128-B (código do objeto) e Intercalado 2 de 5 / ITF (CEP).
// As funções de padrão são puras (devolvem as larguras barra/espaço) e têm teste; barrasSvg desenha no navegador.

// Tabela do Code128 (valores 0..106): cada item são 6 larguras (barra,espaço,...), menos o stop (7), somando módulos.
// prettier-ignore
const C128 = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112"
];
const INICIO_B = 104;
const STOP = 106;

// Code128-B do texto → larguras (barra,espaço,...). Aceita ASCII 32..126 (o resto vira espaço).
export function code128B(txt) {
  const s = String(txt || "");
  const codigos = [INICIO_B];
  for (const ch of s) {
    const v = ch.charCodeAt(0) - 32;
    codigos.push(v >= 0 && v < 95 ? v : 0);
  }
  let soma = INICIO_B; // peso 1 para o início; depois 1,2,3…
  for (let i = 1; i < codigos.length; i++) soma += i * codigos[i];
  codigos.push(soma % 103); // dígito verificador
  codigos.push(STOP);
  return codigos.map(c => C128[c]).join("");
}

// Intercalado 2 de 5 (ITF): pares de dígitos, N=1 e W=3 módulos. CEP tem 8 dígitos (par).
// prettier-ignore
const ITF = { "0":"NNWWN","1":"WNNNW","2":"NWNNW","3":"WWNNN","4":"NNWNW","5":"WNWNN","6":"NWWNN","7":"NNNWW","8":"WNNWN","9":"NWNWN" };
export function itf(digitos) {
  let d = String(digitos || "").replace(/\D/g, "");
  if (d.length % 2) d = "0" + d; // número ímpar de dígitos: completa com zero na frente
  const w = x => (x === "W" ? "3" : "1");
  let out = "1111"; // início: barra-espaço-barra-espaço estreitos
  for (let i = 0; i < d.length; i += 2) {
    const a = ITF[d[i]],
      b = ITF[d[i + 1]];
    for (let k = 0; k < 5; k++) out += w(a[k]) + w(b[k]); // barra do 1º dígito, espaço do 2º
  }
  out += "311"; // fim: barra larga, espaço estreito, barra estreita
  return out;
}

// desenha as larguras num <svg> (começa com barra e alterna barra/espaço). Só no navegador.
export function barrasSvg(larguras, o = {}) {
  const altura = o.altura || 60;
  const total = [...larguras].reduce((t, c) => t + Number(c), 0) || 1;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${total} ${altura}`);
  svg.setAttribute("preserveAspectRatio", "none");
  let x = 0,
    barra = true;
  for (const c of larguras) {
    const wd = Number(c);
    if (barra && wd > 0) {
      const r = document.createElementNS(ns, "rect");
      r.setAttribute("x", x);
      r.setAttribute("y", 0);
      r.setAttribute("width", wd);
      r.setAttribute("height", altura);
      r.setAttribute("fill", "#000");
      svg.append(r);
    }
    x += wd;
    barra = !barra;
  }
  return svg;
}
