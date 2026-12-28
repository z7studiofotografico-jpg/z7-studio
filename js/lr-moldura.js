// 🖼️ Cortar em pé ou deitada (28/12/2026, pedido do Adriano): a foto inteira com uma moldura por cima. A pessoa arrasta a
// moldura até a parte que fica. Só a tela: quem corta é o Lightroom, pela janela "Consertar a foto".
import { el } from "./ui.js";
import * as U from "./util.js";
import { papelDoCorte } from "./lr-ajustes.js";

const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const FORMA = { "-1": 2 / 3, 1: 3 / 2 }; // largura dividida pela altura: em pé e deitada
const MENOR = 0.2; // a moldura não fica menor que isto

// onde a moldura começa: do tamanho do corte de agora, com o rosto inteiro dentro. pontos: [largura, altura] da foto inteira
export function comecar(lado, agora, pontos, rostos = []) {
  const forma = (FORMA[lado] * pontos[1]) / pontos[0];
  const a = Math.min(1, agora.a, 1 / forma);
  const l = a * forma;
  const g = rostos.filter(q => q.alto && q.h > 0.68 * rostos[0].h);
  const meio = g.length ? g.reduce((s, q) => s + q.u, 0) / g.length : agora.u + agora.l / 2;
  let v = agora.v + (agora.a - a) / 2;
  // espaço em cima do rosto para o cabelo e o capelo
  if (g.length) v = Math.min(v, Math.min(...g.map(q => q.v - 1.4 * q.alto)));
  return { u: lim(meio - l / 2, 0, 1 - l), v: lim(v, 0, 1 - a), l, a };
}

// aoCortar(moldura, lado) e aoVoltar(); devolve { camada, painel, abrir }
export function criarMoldura({ aoCortar, aoVoltar }) {
  let m, lado, dados;
  const camada = el("div", "lr-mold");
  const img = el("img");
  img.alt = "A foto inteira";
  const caixa = el("div", "lr-mold-caixa");
  caixa.tabIndex = 0;
  caixa.setAttribute("role", "group");
  caixa.setAttribute("aria-label", "Parte que fica. Use as setas para mudar de lugar.");
  const cantos = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1]
  ].map(([x, y]) => {
    const c = el("i");
    c.style.left = x * 100 + "%";
    c.style.top = y * 100 + "%";
    c.style.cursor = x === y ? "nwse-resize" : "nesw-resize";
    c.onpointerdown = ev => segurar(ev, (u, v) => esticar(x, y, u, v));
    return c;
  });
  caixa.append(...cantos);
  caixa.onpointerdown = ev => {
    const de = { ...m };
    segurar(ev, (u, v, u0, v0) => por({ ...de, u: de.u + u - u0, v: de.v + v - v0 }));
  };
  caixa.onkeydown = ev => {
    const p = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!p) return;
    ev.preventDefault();
    por({ ...m, u: m.u + p[0] * 0.01, v: m.v + p[1] * 0.01 });
  };
  camada.append(img, caixa);
  camada.hidden = true;

  const formas = el("div", "lr-mold-par");
  const [emPe, deitada] = [
    ["Em pé", -1],
    ["Deitada", 1]
  ].map(([t, n]) => U.mkBtn(t, "", () => virar(n)));
  formas.append(emPe, deitada);
  const tamanho = el("div", "lr-mold-par");
  const menor = U.mkBtn("Moldura menor", "", () => crescer(0.93));
  const maior = U.mkBtn("Moldura maior", "", () => crescer(1 / 0.93));
  tamanho.append(menor, maior);
  const aviso = el("p", "lr-mold-aviso");
  aviso.setAttribute("role", "status");
  const painel = el("div");
  painel.append(
    el("p", "lr-passo-txt", "1. Arraste a moldura até a parte que fica.\n2. Depois aperte Cortar."),
    formas,
    tamanho,
    aviso,
    U.mkBtn("Cortar", "btn-primary lr-cons-boa", () => aoCortar({ ...m }, lado)),
    U.mkBtn("Voltar", "", () => aoVoltar())
  );
  painel.hidden = true;

  // arrastar: faz(u, v, u0, v0) recebe onde o dedo está e onde começou, de 0 a 1 na foto
  function segurar(ev, faz) {
    ev.preventDefault();
    ev.stopPropagation();
    caixa.focus({ preventScroll: true });
    const r = img.getBoundingClientRect();
    const em = x => [(x.clientX - r.left) / r.width, (x.clientY - r.top) / r.height];
    const inicio = em(ev);
    const quem = ev.currentTarget;
    quem.setPointerCapture(ev.pointerId);
    quem.onpointermove = x => faz(...em(x), ...inicio);
    quem.onpointerup = quem.onpointercancel = () => (quem.onpointermove = null);
  }
  const forma = () => (FORMA[lado] * dados.pontos[1]) / dados.pontos[0];
  const teto = () => Math.min(1, 1 / forma());
  // puxar um canto: o canto do outro lado fica parado
  function esticar(x, y, u, v) {
    const [pu, pv] = [x ? m.u : m.u + m.l, y ? m.v : m.v + m.a];
    const cabe = Math.min(y ? 1 - pv : pv, (x ? 1 - pu : pu) / forma());
    const a = lim(Math.max(y ? v - pv : pv - v, (x ? u - pu : pu - u) / forma()), Math.min(MENOR, cabe), cabe);
    const l = a * forma();
    por({ u: x ? pu : pu - l, v: y ? pv : pv - a, l, a });
  }
  function crescer(k) {
    const a = lim(m.a * k, MENOR, teto());
    const l = a * forma();
    por({ u: m.u + (m.l - l) / 2, v: m.v + (m.a - a) / 2, l, a });
  }
  function virar(n) {
    lado = n;
    emPe.setAttribute("aria-pressed", String(n < 0));
    deitada.setAttribute("aria-pressed", String(n > 0));
    por(comecar(n, dados.agora, dados.pontos, dados.rostos));
  }
  function por(nova) {
    m = { ...nova, u: lim(nova.u, 0, 1 - nova.l), v: lim(nova.v, 0, 1 - nova.a) };
    Object.assign(caixa.style, { left: m.u * 100 + "%", top: m.v * 100 + "%", width: m.l * 100 + "%", height: m.a * 100 + "%" });
    maior.disabled = m.a >= teto() - 1e-6;
    menor.disabled = m.a <= MENOR + 1e-6;
    const papel = papelDoCorte(m.l * dados.pontos[0], m.a * dados.pontos[1]);
    aviso.textContent =
      papel === "20x30" ? "" : papel ? `Assim a foto imprime bem só até ${papel}.` : "Assim a foto fica pequena demais para imprimir.";
  }
  return {
    camada,
    painel,
    // d: { url, pontos, agora: a moldura do corte de hoje, rostos }
    abrir(n, d) {
      dados = d;
      img.src = d.url;
      virar(n);
    }
  };
}
