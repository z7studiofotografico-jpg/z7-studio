// 🔍 Ver de perto (28/12/2026, pedido do Adriano): tocar na foto aproxima no tamanho real, para ver se está granulada.
// A tela só tem a foto reduzida, e nela o granulado some: o Lightroom manda a foto pronta sem reduzir.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { barraDe } from "./lr-barra.js";
import { nomeFoto } from "./lr-fotos.js";
import { naMemoria } from "./lr-cartao.js";

const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const PALPITE = 5400; // o lado maior da foto, enquanto a de verdade não chega
const guardadas = new WeakMap(); // foto reduzida → a mesma no tamanho real: abrir de novo é na hora
let vez = Promise.resolve();

// Quanto a foto aparece deslocada. tela e img: [largura, altura]; centro: o ponto da foto (0 a 1) que fica no meio.
// Não deixa sobrar vazio de um lado; se a foto é menor que a tela, fica no meio.
export function lugarDaFoto(tela, img, centro) {
  return [0, 1].map(i => (img[i] <= tela[i] ? (tela[i] - img[i]) / 2 : lim(tela[i] / 2 - centro[i] * img[i], tela[i] - img[i], 0)));
}

// O app estava aberto quando saiu uma versão nova: esta tela chega nova e o desenho da página é o velho, sem a maozinha
// (visto em 28/12/2026). Busca o desenho de novo, sem a pessoa precisar apertar F5.
function desenhoNovo(palco) {
  if (getComputedStyle(palco).overflow === "hidden") return;
  const velho = document.querySelector('link[rel="stylesheet"][href*="css/app.css"]');
  if (!velho) return;
  const novo = velho.cloneNode();
  novo.href = "css/app.css?v=" + Date.now();
  novo.onload = () => velho.remove();
  velho.after(novo);
}

function buscar(d, f, reduzida, mostrar, serve) {
  const p = vez.then(async () => {
    if (guardadas.has(reduzida)) return guardadas.get(reduzida);
    if (!serve()) return null;
    if (!(await R.vivo(d)))
      throw new Error("Para ver no tamanho real, abra o Lightroom e clique em Biblioteca. Depois toque na foto de novo.");
    const texto = "Buscando a foto no tamanho real…";
    await R.limpar(d, "app-ver");
    await R.escrever(d, "app-ver.txt", f.uuid + "\n");
    await R.pedir(
      d,
      [["EXPORTAR", "app-ver.txt", "app-ver", 0, 95]],
      () => mostrar(texto),
      () => mostrar("O robô está terminando uma parte. A sua foto é a próxima…")
    );
    const x = (await R.exportadas(d, "app-ver")).get(f.uuid);
    if (!x) throw new Error("O Lightroom não conseguiu mandar esta foto no tamanho real.");
    const [b] = await naMemoria([x]);
    await R.limpar(d, "app-ver");
    guardadas.set(reduzida, b);
    return b;
  });
  vez = p.catch(() => {});
  return p;
}

// sem d (a pasta do robô), a foto que chega já é a de verdade: a da ficha, na janela dos nomes.
// ponto: onde a pessoa tocou, [u, v] de 0 a 1. acao: { texto, faz }, o botão que leva ao conserto
// marcas: ver lr-marcas.js; com elas, tocar na foto marca em vez de aproximar
export function abrirLupa({ d, f, nome = nomeFoto(f), reduzida, ponto = [0.5, 0.4], acao, marcas }) {
  const urls = [];
  const url = b => (urls.push(URL.createObjectURL(b)), urls.at(-1));
  let aberta = true;
  let vezes = 1; // 0 = a foto inteira na tela; 1 = tamanho real; 2 = o dobro
  let centro = ponto;
  let lado = PALPITE;
  const palco = el("div", "lr-lupa-palco");
  palco.tabIndex = 0;
  palco.setAttribute("role", "group");
  palco.setAttribute("aria-label", "Foto de perto. Use as setas para andar.");
  const img = el("img");
  img.alt = nome + " de perto";
  img.draggable = false;
  palco.append(img);
  if (marcas) palco.append(marcas.camada);
  palco.classList.toggle("marcando", !!marcas);
  const barra = barraDe();
  const nota = el("p", "lr-lupa-nota");
  nota.setAttribute("role", "status");
  const niveis = el("div", "lr-lupa-niveis");
  const bts = ["Foto inteira", "Tamanho real", "Bem de perto"].map((t, i) => U.mkBtn(t, "", () => por(i)));
  niveis.append(...bts);
  const olho = new ResizeObserver(() => arrumar());
  const tecla = ev => ev.key === "Escape" && fechar();
  document.addEventListener("keydown", tecla);
  const fechar = sheet(
    "",
    p => {
      const corpo = el("div", "lr-lupa");
      const cab = el("div", "lr-lupa-cab");
      cab.append(el("b", "", nome), niveis);
      corpo.append(cab, palco, barra.no, nota);
      const pe = el("div", "panel-actions");
      if (marcas) pe.append(...marcas.botoes);
      if (acao) pe.append(U.mkBtn(acao.texto, "", () => (fechar(), acao.faz())));
      pe.append(U.mkBtn("Fechar", "", () => fechar()));
      p.append(corpo, pe);
    },
    {
      div: true,
      wide: true,
      onClose: () => {
        aberta = false;
        olho.disconnect();
        document.removeEventListener("keydown", tecla);
        urls.forEach(u => URL.revokeObjectURL(u));
      }
    }
  );
  const tela = () => [palco.clientWidth, palco.clientHeight];
  function tamanho() {
    const [w, h] = [img.naturalWidth || 3, img.naturalHeight || 2];
    const [tw, th] = tela();
    // um ponto da foto em cada ponto do monitor
    const k = vezes ? (vezes * lado) / Math.max(w, h) / (window.devicePixelRatio || 1) : Math.min(tw / w, th / h);
    return [w * k, h * k];
  }
  function arrumar() {
    const t = tamanho();
    const [x, y] = lugarDaFoto(tela(), t, centro);
    Object.assign(img.style, { width: t[0] + "px", height: t[1] + "px", transform: `translate(${x}px, ${y}px)` });
    palco.classList.toggle("perto", vezes > 0);
    if (marcas) marcas.arrumar(t, [x, y]);
  }
  function por(n, onde) {
    vezes = n;
    if (onde) centro = onde;
    bts.forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
    arrumar();
  }
  // anda na foto, sem passar da beirada
  function andar(dx, dy, de = centro) {
    const t = tamanho();
    centro = [dx, dy].map((q, i) => {
      const meia = Math.min(0.5, tela()[i] / 2 / t[i]);
      return lim(de[i] - q / t[i], meia, 1 - meia);
    });
    arrumar();
  }
  palco.onpointerdown = ev => {
    if (ev.button) return;
    const [x, y, de] = [ev.clientX, ev.clientY, centro];
    let andou = false;
    palco.setPointerCapture(ev.pointerId);
    palco.onpointermove = m => {
      andou ||= Math.hypot(m.clientX - x, m.clientY - y) > 5;
      if (andou && vezes) andar(m.clientX - x, m.clientY - y, de);
    };
    palco.onpointercancel = () => (palco.onpointermove = palco.onpointerup = null);
    palco.onpointerup = () => {
      palco.onpointermove = palco.onpointerup = null;
      if (andou) return;
      const r = img.getBoundingClientRect();
      const onde = [lim((x - r.left) / r.width, 0, 1), lim((y - r.top) / r.height, 0, 1)];
      if (marcas) marcas.tocar(onde);
      else por(vezes ? 0 : 1, onde);
    };
  };
  // a rodinha do mouse aproxima e afasta, no lugar para onde a pessoa aponta
  let girou = 0;
  palco.onwheel = ev => {
    ev.preventDefault();
    const n = lim(vezes - Math.sign(ev.deltaY), 0, 2);
    if (n === vezes || Date.now() - girou < 250) return;
    girou = Date.now();
    const r = img.getBoundingClientRect();
    por(n, [lim((ev.clientX - r.left) / r.width, 0, 1), lim((ev.clientY - r.top) / r.height, 0, 1)]);
  };
  palco.onkeydown = ev => {
    const p = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[ev.key];
    if (!p) return;
    ev.preventDefault();
    if (vezes) andar(...p);
  };
  img.onload = () => {
    if (!d) lado = Math.max(img.naturalWidth, img.naturalHeight);
    arrumar();
  };
  img.src = url(reduzida);
  olho.observe(palco);
  desenhoNovo(palco);
  if (marcas) marcas.ligar({ fechar: () => fechar(), ir: onde => por(vezes || 1, onde) });
  por(1);
  palco.focus({ preventScroll: true });

  if (!d) return void (nota.textContent = "Arraste para andar. Toque na foto para ver inteira.");
  nota.textContent = marcas
    ? "Espere a barra: eu procuro as espinhas e marco para você."
    : "Por enquanto é a foto reduzida: espere a barra para ver o granulado.";
  barra.mostrar("Buscando a foto no tamanho real…");
  void buscar(d, f, reduzida, barra.mostrar, () => aberta)
    .then(async b => {
      if (!b || !aberta) return;
      const u = url(b);
      const nova = Object.assign(new Image(), { src: u });
      await nova.decode();
      if (!aberta) return;
      lado = Math.max(nova.naturalWidth, nova.naturalHeight);
      img.src = u;
      palco.classList.add("real");
      nota.textContent = "Foto no tamanho real. Arraste para andar. Toque nela para ver inteira.";
      if (marcas) nota.textContent = await marcas.olhar(b, barra.mostrar);
    })
    .catch(e => {
      console.warn("[Z7] ver de perto", e);
      nota.textContent = (e && e.message) || "Não deu certo. Tente de novo.";
      nota.classList.add("err");
    })
    .finally(() => barra.esconder());
}
