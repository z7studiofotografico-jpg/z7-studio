// 🖼️ As fotos em grupo aparecendo, com o nome de quem vai ganhar a cópia (29/12/2026, pedido do Adriano).
// Enquanto o app lê as pastas, cada foto em grupo entra aqui na hora. No fim, tocar numa foto abre para conferir.
import { el } from "./ui.js";

const plural = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

// a frase de cima dos nomes: já foi, vai, ou falta a pessoa responder (puro)
export function dizerDestino({ dono, destinos, feita, lendo }) {
  const tambem = dono ? "também " : "";
  if (feita) return `✅ Copiada ${tambem}para`;
  if (!lendo && destinos.some(d => !d.certo)) return "❓ Falta você responder";
  if (!destinos.some(d => d.certo)) return "Talvez vá para";
  return `Vai ${tambem}para`;
}
export function miniDe(canvas, largura = 640) {
  const k = Math.min(1, largura / canvas.width);
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(canvas.width * k), height: Math.round(canvas.height * k) });
  c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

export function vitrine() {
  const no = el("div", "fgv");
  const agora = el("div", "fgv-agora");
  const imAgora = el("img");
  imAgora.alt = "";
  const txAgora = el("div");
  agora.append(imAgora, txAgora);
  agora.hidden = true;
  const titulo = el("h3");
  const vazio = el("p", "hint", "As fotos com mais de um aluno vão aparecer aqui, com o nome de quem vai receber.");
  const grade = el("div", "fgv-grade");
  const lado = el("div");
  lado.append(titulo, vazio, grade);
  no.append(agora, lado);
  const cartoes = new Map(); // foto → { b, sinal }

  // x = { foto, mini, dono, destinos: [{ nome, cara, certo }], feita, lendo, abrir }. Sem destino, sai da tela
  function por(x) {
    let c = cartoes.get(x.foto);
    if (!x.destinos.length) {
      if (c) c.b.remove(), cartoes.delete(x.foto);
      return contar();
    }
    const sinal = JSON.stringify([x.dono, x.feita, x.lendo, x.destinos.map(d => [d.nome, d.certo])]);
    if (!c) {
      c = { b: el("button", "fgv-foto") };
      c.b.type = "button";
      cartoes.set(x.foto, c);
      grade.prepend(c.b);
    }
    c.b.disabled = !x.abrir;
    c.b.onclick = x.abrir || null;
    if (c.sinal === sinal) return;
    c.sinal = sinal;
    const im = el("img", "fgv-img");
    im.alt = x.foto.nome;
    im.src = x.mini || "";
    const l = el("div", "fgv-nomes");
    for (const d of x.destinos) {
      const n = el("span", "fgv-nome" + (d.certo ? "" : " duvida"));
      if (d.cara) {
        const r = el("img");
        r.alt = "";
        r.src = d.cara;
        n.append(r);
      }
      n.append(d.certo ? d.nome : d.nome + "?");
      l.append(n);
    }
    c.b.replaceChildren(im, el("b", null, dizerDestino(x)), l);
    if (x.dono) c.b.append(el("small", null, `Já está na pasta ${x.dono}`));
    contar();
  }
  function contar() {
    const n = cartoes.size;
    vazio.hidden = n > 0;
    titulo.textContent = n ? plural(n, "foto em grupo", "fotos em grupo") : "";
  }
  return {
    no,
    por,
    // a foto que está sendo lida neste momento
    olhando(mini, nome, pasta) {
      agora.hidden = !mini;
      no.classList.toggle("lendo", !!mini);
      if (!mini) return;
      imAgora.src = mini;
      txAgora.replaceChildren(el("b", null, "Olhando agora"), el("span", null, nome), el("small", null, pasta));
    }
  };
}
