// 🖼️ Todas as fotos da pessoa, na tela do nome (29/12/2026, pedido do Adriano): grandes e nítidas, abertas da pasta.
// "Não é o aluno" tira a foto só desta pessoa: ela não é apagada nem sai da pasta, e "Trazer de volta" desfaz.
import { el } from "./ui.js";
import * as U from "./util.js";
import { abrirLupa } from "./lr-lupa.js";
import { abrirImagem } from "./rostos-motor.js";
import { fotosDe, semPerguntar } from "./achar-ficha.js";

export const nitida = async h => (await abrirImagem(await h.getFile(), 640)).toDataURL("image/jpeg", 0.8);

// tira a foto n desta pessoa e guarda em "fora", para poder voltar (puro)
export function tirarFoto(f, n) {
  const k = f.fotos.indexOf(n);
  if (k < 0 || f.fotos.length < 2) return null;
  const sem = l => l.filter((_, i) => i !== k);
  const minis = f.fotos.map((_, i) => (f.minis || [])[i] || "");
  const fichas = (f.fichas || []).filter(x => x !== n);
  const novo = { fotos: sem(f.fotos), minis: sem(minis), fichas, fora: [...(f.fora || []), { n, mini: minis[k], ficha: f.arquivo === n }] };
  return f.arquivo === n ? { ...novo, arquivo: "", img: "" } : novo;
}
// a foto volta para o fim da lista desta pessoa. Se era a ficha dela, e ela está sem ficha, volta a ser (puro)
export function voltarFoto(f, n) {
  const x = (f.fora || []).find(q => q.n === n);
  if (!x) return null;
  const minis = f.fotos.map((_, i) => (f.minis || [])[i] || "");
  const novo = { fotos: [...f.fotos, n], minis: [...minis, x.mini], fichas: f.fichas || [], fora: f.fora.filter(q => q.n !== n) };
  return x.ficha && !f.arquivo ? { ...novo, fichas: [n, ...novo.fichas], arquivo: n } : novo;
}

// mudar(n, tira) grava e devolve true se mudou.
export function fotosDaPessoa(C, f, { mudar }) {
  const no = el("div", "fp");
  const quadros = new Map(); // nome da foto → { cartao, im, bt, h }
  let viva = true;
  let abrindo = false;
  const fila = [];
  const olho = new IntersectionObserver(
    l =>
      l.forEach(x => {
        if (!x.isIntersecting) return;
        olho.unobserve(x.target);
        fila.push(x.target.dataset.foto);
        void abrir();
      }),
    { root: no, rootMargin: "300px" }
  );
  // uma por vez, e só as que estão na tela: abrir todas juntas trava a janela
  async function abrir() {
    if (abrindo) return;
    abrindo = true;
    while (fila.length && viva) {
      const q = quadros.get(fila.shift());
      const src = await nitida(q.h).catch(() => "");
      if (src) q.im.src = src;
      q.cartao.classList.remove("abrindo");
    }
    abrindo = false;
  }
  const pintar = () => {
    const fora = new Set((f.fora || []).map(x => x.n));
    for (const [n, q] of quadros) {
      const saiu = fora.has(n);
      q.cartao.classList.toggle("fora", saiu);
      q.bt.textContent = saiu ? "↩ Trazer de volta" : "Não é o aluno";
      q.marca.textContent = saiu ? "Saiu desta pessoa" : f.arquivo === n ? "Ficha" : "";
    }
  };
  const todas = [...f.fotos.map((n, i) => [n, (f.minis || [])[i]]), ...(f.fora || []).map(x => [x.n, x.mini])];
  for (const [n, mini] of todas) {
    const cartao = el("div", "fp-foto abrindo");
    const ver = el("button", "fp-ver");
    ver.type = "button";
    ver.setAttribute("aria-label", "Ver de perto " + n.split("/").pop());
    const im = el("img");
    im.alt = "";
    if (mini) im.src = mini;
    const marca = el("span", "fp-marca");
    ver.append(im, marca);
    const bt = U.mkBtn("", "btn-sm", async () => {
      bt.disabled = true;
      try {
        if (await mudar(n, !cartao.classList.contains("fora"))) pintar();
      } catch (e) {
        C.handleErr(e);
      }
      bt.disabled = false;
    });
    cartao.dataset.foto = n;
    cartao.append(ver, bt);
    no.append(cartao);
    const q = { cartao, im, bt, marca, h: null };
    ver.onclick = async ev => {
      if (!q.h) return U.toast("A pasta das fotos não está aberta.");
      const r = im.getBoundingClientRect();
      const ponto = ev.detail ? [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height] : [0.5, 0.4];
      const reduzida = await q.h.getFile().catch(() => null);
      if (!reduzida) return U.toast("Esta foto não abriu.");
      abrirLupa({ nome: n.split("/").pop(), reduzida, ponto });
    };
    quadros.set(n, q);
  }
  pintar();
  void (async () => {
    const fotos = (await semPerguntar(f)) && (await fotosDe(f));
    if (!viva) return;
    const por = new Map((fotos || []).map(x => [x.nome, x.h]));
    for (const [n, q] of quadros) {
      q.h = por.get(n) || null;
      if (q.h) olho.observe(q.cartao);
      else q.cartao.classList.remove("abrindo");
    }
  })().catch(e => {
    console.warn("[Z7] fotos da pessoa", e);
    quadros.forEach(q => q.cartao.classList.remove("abrindo"));
  });
  return { no, fechar: () => ((viva = false), olho.disconnect()) };
}
