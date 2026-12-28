// Os cartões da tela "Editar no Lightroom": o antes e depois de cada foto e, à parte, as que têm erro, com o erro embaixo.
import { el } from "./ui.js";
import * as U from "./util.js";
import { chave, nomeFoto } from "./lr-fotos.js";
import { ERROS } from "./lr-erros.js";

// copia para a memória: o arquivo da prévia é apagado logo depois
export const naMemoria = imagens => Promise.all(imagens.map(async x => new Blob([await x.arrayBuffer()], { type: "image/jpeg" })));
export const oErro = e => ((e && e.erros) || []).map(k => ERROS[k].texto).join(" · ");

// onde a pessoa tocou nesta imagem, de 0 a 1
export function ondeTocou(ev, no) {
  const r = no.getBoundingClientRect();
  return [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height];
}

// o cartão de uma foto: antes e depois (ou só como saiu, quando o flash não bateu) e o que dá para fazer com ela.
// com: { separadas, editada(f), url(blob), ficar(f, ficou), corrigir(f), consertar(f), ver(f, imagem, ponto, acao), desfazer(f), faltaSalvar(f), erro(e) }
export function cartao(f, blobs, com) {
  const c = el("div", "lr-par");
  const uma = blobs.length === 1;
  const fs = el("div", "lr-fs" + (uma ? " uma" : ""));
  const nome = nomeFoto(f);
  fs.append(
    ...blobs.map((b, i) => {
      const img = el("img");
      img.alt = uma ? nome : `${nome} ${i ? "depois" : "antes"}`;
      img.src = com.url(b);
      img.title = "Toque para ver de perto";
      img.onclick = ev => perto(ondeTocou(ev, img));
      return img;
    })
  );
  // de perto é sempre a foto como está agora no Lightroom, no lugar em que a pessoa tocou
  const perto = ponto =>
    com.ver(f, blobs.at(-1), ponto, com.editada(f) ? { texto: "🔧 Consertar", faz: () => com.consertar(f) } : undefined);
  const nota = el("p", "lr-nota");
  const bs = el("div", "lr-par-bts");
  const bt = (t, k, faz) => U.mkBtn(t, "btn-sm" + k, faz);
  const ficar = ficou => void com.ficar(f, ficou).then(pintar).catch(com.erro);
  const des = bt(
    "Desfazer nesta foto",
    " lr-desfaz",
    () =>
      void com
        .desfazer(f)
        .then(() => ((des.textContent = "Desfeita"), (des.disabled = true)))
        .catch(com.erro)
  );
  function pintarNota() {
    const { ficou } = com.separadas()[chave(f)] || {};
    const semLuz = uma && !com.editada(f);
    c.classList.toggle("espera", ficou === "espera");
    nota.textContent =
      ficou === "espera"
        ? "Parece que o flash não bateu. O robô não editou esta foto."
        : ficou === "fora"
          ? "Separada: saiu do lote. O original continua na pasta."
          : semLuz
            ? "Ela entra na próxima vez que você tocar em Editar."
            : (com.editada(f) || {}).mexida
              ? com.faltaSalvar(f)
                ? "✓ Consertada. Falta salvar na pasta EDITADA."
                : "✓ Consertada e salva na pasta EDITADA."
              : "";
    c.classList.toggle("boa", nota.textContent.startsWith("✓"));
    nota.hidden = !nota.textContent;
    return { ficou, semLuz };
  }
  function pintar() {
    const { ficou, semLuz } = pintarNota();
    bs.replaceChildren(
      ...(ficou === "espera"
        ? [bt("✕ Separar esta", " btn-primary", () => ficar("fora")), bt("Manter", "", () => ficar("manter"))]
        : ficou === "fora"
          ? [bt("Juntar de novo", "", () => ficar("manter"))]
          : semLuz
            ? []
            : [
                bt("🔍 Ver de perto", "", () => perto()),
                bt("🔧 Consertar", "", () => void com.consertar(f)),
                bt("✏️ Corrigir no Lightroom", "", () => void com.corrigir(f).catch(com.erro)),
                bt("✕ Separar esta", "", () => ficar("fora")),
                des
              ])
    );
  }
  pintar();
  c.append(nota, fs, el("small", "", nome), bs);
  c.dataset.uuid = f.uuid;
  c.pintarNota = pintarNota;
  c.nome = nome;
  return c;
}

// põe os cartões novos sem trocar os que já estavam: a página não pula enquanto a pessoa olha uma foto
export function trocarCartoes(no, novos) {
  const antes = new Map([...no.children].map(c => [c.dataset.igual, c]));
  porOrdem(
    no,
    novos.map(c => antes.get(c.dataset.igual) || c)
  );
}
export function porOrdem(no, ficam) {
  const quais = new Set(ficam);
  [...no.children].forEach(c => quais.has(c) || c.remove());
  ficam.forEach((c, i) => no.children[i] !== c && no.insertBefore(c, no.children[i] || null));
}

// a foto com erro: a foto, o erro que o robô achou e o nome. Tocar nela abre o conserto.
export function cartaoErro(f, e, url, abrir) {
  const c = el("button", "lr-erro");
  c.type = "button";
  c.dataset.uuid = f.uuid;
  if (url) {
    const img = el("img");
    img.alt = "";
    img.src = url;
    c.append(img);
  }
  c.append(el("b", "", oErro(e)), el("small", "", nomeFoto(f)));
  c.dataset.igual = [f.uuid, url || "", oErro(e)].join("|");
  c.onclick = () => abrir(f);
  return c;
}

// antes de começar, o lado direito diz o que vai aparecer ali
export function quadroVazio() {
  const no = el("div", "lr-vazio");
  const quadros = el("div", "lr-quadros");
  quadros.setAttribute("aria-hidden", "true");
  quadros.append(el("span", "", "Antes"), el("span", "", "Depois"));
  no.append(quadros, el("b", "", "O antes e depois aparece aqui"));
  return no;
}
