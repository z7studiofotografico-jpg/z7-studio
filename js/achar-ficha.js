// 🔎 A foto da ficha embaixo do nome (28/12/2026, pedido do Adriano): a pessoa passa as fotos da pasta, na ordem em que foram
// tiradas, e diz o que é ficha e o que não é. O app também procura a próxima foto com um papel branco.
import { el } from "./ui.js";
import * as U from "./util.js";
import { barraDe } from "./lr-barra.js";
import { natural, chavePasta, guardarPasta, lerPasta, liberar } from "./fichas-separar.js";
import { lerFoto } from "./separar-alunos.js";

const IMG = /\.(jpe?g|png|webp)$/i;

// as pastas de dentro de onde vieram as fotos desta pessoa ("" = soltas) (puro)
export const pastasDe = fotos => [...new Set(fotos.map(n => n.split("/").slice(0, -1).join("/")))];
// onde começar: a foto logo antes da primeira desta pessoa, que é onde a ficha costuma estar (puro)
export const comecarEm = (nomes, fotos) => Math.max(0, nomes.findIndex(n => fotos.includes(n)) - 1);

async function pastaDasFotos(f) {
  const chave = chavePasta(f.escola, f.ano, f.origem);
  const dir = await lerPasta(chave);
  if (dir && typeof dir.entries === "function" && (await liberar(dir).catch(() => false))) return dir;
  U.toast(`Escolha a pasta “${f.origem}”.`);
  const nova = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" }).catch(() => null);
  if (nova && nova.name !== f.origem) return void U.toast(`Essa é a pasta “${nova.name}”. Escolha a “${f.origem}”.`);
  if (nova) await guardarPasta(chave, nova);
  return nova;
}
async function fotosDaPasta(dir, quais) {
  const l = [];
  for (const p of quais) {
    let d = dir;
    for (const x of p.split("/").filter(Boolean)) d = await d.getDirectoryHandle(x);
    for await (const [n, h] of d.entries()) if (h.kind === "file" && IMG.test(n)) l.push({ nome: p ? `${p}/${n}` : n, h });
  }
  return l.sort((a, b) => natural(a.nome, b.nome));
}

let guardada = null; // { chave, fotos }: a pasta já aberta serve para as próximas pessoas
export const esquecerPasta = () => (guardada = null);
const chaveDe = f => chavePasta(f.escola, f.ano, f.origem) + "|" + pastasDe(f.fotos).join("|");
// a pasta que já está liberada, sem perguntar nada
async function semPerguntar(f) {
  if (guardada && guardada.chave === chaveDe(f)) return true;
  const dir = await lerPasta(chavePasta(f.escola, f.ano, f.origem)).catch(() => null);
  if (!dir || typeof dir.entries !== "function") return false;
  return !dir.queryPermission || (await dir.queryPermission({ mode: "readwrite" })) === "granted";
}
async function fotosDe(f) {
  const chave = chaveDe(f);
  if (guardada && guardada.chave === chave) return guardada.fotos;
  const dir = await pastaDasFotos(f);
  if (!dir) return null;
  const fotos = await fotosDaPasta(dir, pastasDe(f.fotos));
  guardada = { chave, fotos };
  return fotos;
}

// O lugar da ficha, embaixo do nome: mostra a que o app achou, ou as fotos para passar. Quem decide é a pessoa.
// deQuem(nome) diz com quem a foto está; ficha(nome, arquivo, mini) guarda; naoE() tira a que está. As duas devolvem true se mudou.
export function lugarDaFicha(C, f, { deQuem, ficha, naoE }) {
  const no = el("div", "af");
  let viva = true;
  let url = "";
  let tecla = null;
  let procurando = false;
  const limpar = () => {
    if (tecla) document.removeEventListener("keydown", tecla);
    tecla = null;
    procurando = false;
    URL.revokeObjectURL(url);
    no.replaceChildren();
  };
  const tentar = fn => fn().catch(e => C.handleErr(e));

  function achada() {
    limpar();
    const im = el("img", "ficha-foto");
    im.src = f.img;
    im.alt = "Foto da ficha";
    im.onclick = () => im.classList.toggle("grande");
    const nao = U.mkBtn("Não é a ficha", "", () =>
      tentar(async () => {
        const era = f.arquivo;
        nao.disabled = true;
        if (await naoE()) await passar(era);
        nao.disabled = false;
      })
    );
    no.append(el("small", null, "A foto da ficha. Toque para ver grande."), im, nao);
  }
  function convite() {
    limpar();
    no.append(
      el("div", "na-semficha", "O app não achou a foto da ficha."),
      U.mkBtn("🔎 Passar as fotos para achar a ficha", "na-achar", () => void tentar(() => passar()))
    );
  }
  async function passar(desde) {
    const fotos = await fotosDe(f);
    if (!viva) return;
    if (!fotos || !fotos.length) {
      if (fotos) U.toast("Não achei fotos nessa pasta.");
      return convite();
    }
    limpar();
    const nomes = fotos.map(x => x.nome);
    let i = nomes.includes(desde) ? nomes.indexOf(desde) : comecarEm(nomes, f.fotos);
    const ultima = fotos.length - 1;
    const diz = el("small", "af-diz");
    diz.setAttribute("role", "status");
    const palco = el("div", "af-palco");
    const img = el("img");
    palco.append(img);
    const corre = el("input", "af-corre");
    Object.assign(corre, { type: "range", min: 0, max: ultima });
    corre.setAttribute("aria-label", "Passar rápido");
    corre.oninput = () => void ir(Number(corre.value));
    const barra = barraDe();
    const antes = U.mkBtn("← Foto anterior", "", () => void ir(i - 1));
    const nao = U.mkBtn("Não é a ficha →", "", () => void ir(i + 1));
    const sim = U.mkBtn("É a ficha", "btn-primary", () => void tentar(escolher));
    const procurar = U.mkBtn("Procurar a próxima ficha", "btn-sm", () => (procurando ? (procurando = false) : void tentar(achar)));
    const linha = el("div", "af-linha");
    linha.append(antes, nao, sim);
    const rapido = el("div", "af-rapido");
    rapido.append(corre, procurar);
    no.append(diz, palco, linha, rapido, barra.no);

    async function ir(n) {
      if (n < 0 || n > ultima) return;
      i = n;
      const x = fotos[n];
      corre.value = n;
      antes.disabled = procurando || !n;
      nao.disabled = procurando || n === ultima;
      diz.textContent = `Foto ${n + 1} de ${fotos.length} · ${x.nome.split("/").pop()} · ${deQuem(x.nome)}`;
      const arq = await x.h.getFile().catch(() => null);
      if (i !== n || !viva) return;
      URL.revokeObjectURL(url);
      url = arq ? URL.createObjectURL(arq) : "";
      img.alt = arq ? x.nome.split("/").pop() : "Esta foto não abriu";
      img.src = url;
    }
    const ocupar = v => {
      procurando = v;
      sim.disabled = corre.disabled = antes.disabled = nao.disabled = v;
      procurar.textContent = v ? "Parar" : "Procurar a próxima ficha";
      if (!v) barra.esconder();
    };
    async function achar() {
      ocupar(true);
      const de = i;
      let k = i + 1;
      for (; k <= ultima && procurando && viva; k++) {
        barra.mostrar(`Procurando o papel: foto ${k + 1} de ${fotos.length}`, k - de, ultima - de + 1);
        const { papel } = await lerFoto(fotos[k], false).catch(() => ({}));
        if (papel) break;
      }
      if (!viva) return;
      const parou = !procurando;
      ocupar(false);
      await ir(Math.min(k, ultima));
      if (k > ultima) U.toast("Não achei outra ficha até o fim da pasta.");
      else if (!parou) U.toast("Achei um papel nesta foto. É a ficha?");
    }
    async function escolher() {
      const x = fotos[i];
      sim.disabled = true;
      try {
        const { mini } = await lerFoto(x, false);
        await ficha(x.nome, await x.h.getFile(), mini);
      } finally {
        sim.disabled = false;
      }
    }
    tecla = ev => {
      const passo = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
      if (!passo || procurando || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
      ev.preventDefault();
      void ir(i + passo);
    };
    document.addEventListener("keydown", tecla);
    await ir(i);
  }

  if (f.img) achada();
  else {
    convite();
    void semPerguntar(f).then(
      pode => pode && viva && !f.img && passar(),
      () => {}
    );
  }
  return {
    no,
    fechar: () => {
      viva = false;
      limpar();
    }
  };
}
