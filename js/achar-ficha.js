// 🔎 A foto da ficha embaixo do nome (28/12/2026, pedido do Adriano): a pessoa passa as fotos da pasta, na ordem em que foram
// tiradas, e diz o que é ficha e o que não é. O app também procura a próxima foto com um papel branco.
import { el, sheet, title } from "./ui.js";
import * as U from "./util.js";
import { barraDe } from "./lr-barra.js";
import { abrirLupa } from "./lr-lupa.js";
import { natural, chavePasta, arquivoDaPasta, guardarPasta, lerPasta, liberar, pastaViva } from "./fichas-separar.js";
import { lerFoto } from "./separar-alunos.js";
import { carregar, parecido } from "./rostos-motor.js";
import { ligarLeitura } from "./ler-ficha.js";

const IMG = /\.(jpe?g|png|webp)$/i;

// as pastas de dentro de onde vieram as fotos desta pessoa ("" = soltas) (puro)
export const pastasDe = fotos => [...new Set(fotos.map(n => n.split("/").slice(0, -1).join("/")))];
// onde começar: a foto logo antes da primeira desta pessoa, que é onde a ficha costuma estar (puro)
export const comecarEm = (nomes, fotos) => Math.max(0, nomes.findIndex(n => fotos.includes(n)) - 1);

async function pastaDasFotos(f) {
  const chave = chavePasta(f.escola, f.ano, f.origem);
  const dir = await lerPasta(chave);
  if (dir && typeof dir.entries === "function" && (await liberar(dir).catch(() => false)) && (await pastaViva(dir))) return dir;
  U.toast(`Escolha a pasta “${f.origem}”.`);
  const nova = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" }).catch(() => null);
  // a pasta pode ter mudado de nome: o que vale é ter as fotos desta pessoa
  if (nova && !(await arquivoDaPasta(nova, f.fotos[0]).catch(() => null)))
    return void U.toast(`As fotos não estão na pasta “${nova.name}”. Escolha a “${f.origem}”.`);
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

// o que já foi lido de cada foto: procurar a ficha da próxima pessoa não lê tudo outra vez
let lidas = { chave: "", fotos: new Map() };
async function ler(chave, x, le) {
  if (lidas.chave !== chave + le) lidas = { chave: chave + le, fotos: new Map() };
  const guarda = lidas.fotos;
  if (!guarda.has(x.nome)) {
    const { papel, ficha, rostos } = await lerFoto(x, le, le).catch(() => ({ rostos: [] }));
    guarda.set(x.nome, { papel, ficha, rostos });
  }
  return guarda.get(x.nome);
}
// o rosto de quem segura a ficha aparece nas fotos desta pessoa? fotos = [[rosto…]…] (puro)
export function ehDaPessoa(ficha, fotos) {
  const maior = [...ficha].sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0];
  const com = fotos.filter(l => l.length);
  if (!maior || !com.length) return false;
  return com.filter(l => l.some(r => parecido(r.emb, maior.emb) >= 0.54)).length >= Math.ceil(com.length / 3);
}

let guardada = null; // { chave, fotos }: a pasta já aberta serve para as próximas pessoas
export const esquecerPasta = () => (guardada = null);
const chaveDe = f => chavePasta(f.escola, f.ano, f.origem) + "|" + pastasDe(f.fotos).join("|");
// a pasta que já está liberada, sem perguntar nada
async function semPerguntar(f) {
  if (guardada && guardada.chave === chaveDe(f)) return true;
  const dir = await lerPasta(chavePasta(f.escola, f.ano, f.origem)).catch(() => null);
  if (!dir || typeof dir.entries !== "function") return false;
  return (!dir.queryPermission || (await dir.queryPermission({ mode: "readwrite" })) === "granted") && pastaViva(dir);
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
// inteira() avisa que a foto da ficha apareceu inteira. deQuem(nome) diz com quem a foto está; ficha(nome, arquivo, mini) guarda; naoE() tira a que está. As duas devolvem true se mudou.
export function lugarDaFicha(C, f, { deQuem, ficha, naoE, inteira }) {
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

  // tocar abre a lupa no ponto tocado
  const comLupa = (img, arq, nome) => {
    img.onclick = ev => {
      const r = img.getBoundingClientRect();
      const ponto = [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height];
      void tentar(async () => abrirLupa({ nome, reduzida: await arq(), ponto }));
    };
  };
  // A foto inteira, com a pessoa segurando a ficha: o recorte guardado às vezes pega um pedaço branco do cenário.
  async function achada() {
    limpar();
    const palco = el("div", "af-palco");
    const im = el("img");
    im.alt = "Foto da ficha";
    palco.append(im);
    // a pasta não abre mais? Fica o recorte guardado
    const fotos = f.arquivo && (await semPerguntar(f)) ? await fotosDe(f).catch(() => null) : null;
    const x = (fotos || []).find(y => y.nome === f.arquivo);
    const arq = x && (await x.h.getFile().catch(() => null));
    if (!viva) return;
    if (arq) {
      url = URL.createObjectURL(arq);
      inteira();
    } else if (!f.img) return convite();
    im.src = arq ? url : f.img;
    comLupa(im, async () => arq || (await (await fetch(f.img)).blob()), "Foto da ficha");
    const nao = U.mkBtn("Não é a ficha", "", () =>
      tentar(async () => {
        const era = f.arquivo;
        nao.disabled = true;
        if (await naoE()) await passar(era);
        nao.disabled = false;
      })
    );
    no.append(el("small", null, "🔍 A foto da ficha. Toque nela para ver de perto."), palco, nao);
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
    comLupa(img, () => fotos[i].h.getFile(), "Foto");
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
      barra.mostrar("Abrindo a leitura da ficha…");
      // sem internet, procura só o papel branco
      const le = await Promise.all([carregar(), ligarLeitura()]).then(
        () => true,
        () => false
      );
      if (le) {
        // sabe ler: procura na pasta toda a ficha que tem o rosto desta pessoa, começando pela próxima foto
        const dela = [];
        const algumas = fotos.filter(x => f.fotos.includes(x.nome)).slice(0, 8);
        for (const [n, x] of algumas.entries()) {
          if (!procurando || !viva) break;
          barra.mostrar(`Vendo o rosto desta pessoa: foto ${n + 1} de ${algumas.length}`, n, algumas.length);
          dela.push((await ler(chaveDe(f), x, le)).rostos);
        }
        let outra = -1;
        k = ultima + 1;
        for (let n = 1; n <= fotos.length && procurando && viva; n++) {
          const j = (de + n) % fotos.length;
          barra.mostrar(`Procurando a ficha: foto ${j + 1} · ${n} de ${fotos.length}`, n - 1, fotos.length);
          const x = await ler(chaveDe(f), fotos[j], le);
          if (!x.ficha) continue;
          if (ehDaPessoa(x.rostos, dela)) {
            k = j;
            break;
          }
          if (outra < 0) outra = j;
        }
        if (!viva) return;
        const parou = !procurando;
        ocupar(false);
        const achou = k <= ultima;
        await ir(achou ? k : outra >= 0 && !parou ? outra : de);
        if (achou) U.toast("Achei a ficha com o rosto desta pessoa.");
        else if (!parou)
          U.toast(
            outra >= 0 ? "Nenhuma ficha tem o rosto desta pessoa. Esta é a próxima ficha da pasta." : "Não achei nenhuma ficha nesta pasta."
          );
        return;
      }
      for (; k <= ultima && procurando && viva; k++) {
        barra.mostrar(`Procurando a ficha: foto ${k + 1} de ${fotos.length}`, k - de, ultima - de + 1);
        if ((await ler(chaveDe(f), fotos[k], le)).papel) break;
      }
      if (!viva) return;
      const parou = !procurando;
      ocupar(false);
      await ir(Math.min(k, ultima));
      if (k > ultima) U.toast("Não achei outra ficha até o fim da pasta.");
      else if (!parou) U.toast("Achei uma ficha nesta foto. É a desta pessoa?");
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
      // com a lupa ou uma pergunta aberta na frente, a seta é dela
      if (no.closest(".sheet") !== [...document.querySelectorAll(".sheet")].at(-1)) return;
      if (!passo || procurando || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
      ev.preventDefault();
      void ir(i + passo);
    };
    document.addEventListener("keydown", tecla);
    await ir(i);
  }

  if (f.img || f.arquivo) void tentar(achada);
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

// 📋 Nomes já dados: cada nome com a foto da ficha dele, para conferir de uma vez. Tocar abre a pessoa para corrigir.
export function nomesDados(pessoas, abrir) {
  sheet(
    "📋 Nomes já dados",
    (p, close) => {
      p.append(el("p", "hint", "Confira o nome com a foto. Está errado? Toque nele para corrigir."));
      const grade = el("div", "af-nomes");
      const semFoto = [];
      for (const f of pessoas) {
        const b = el("button", "faltou-foto");
        b.type = "button";
        const im = el("img");
        im.alt = "";
        const n = f.arquivo || f.fotos[0];
        const mini = (f.minis || [])[f.fotos.indexOf(n)];
        if (mini) im.src = mini;
        else semFoto.push([f, n, im]);
        b.append(im, el("b", null, title(f.nomeFinal)), el("small", null, `Pessoa ${f.n || "?"}`));
        b.onclick = () => (close(), abrir(f));
        grade.append(b);
      }
      const pe = el("div", "panel-actions");
      pe.append(U.mkBtn("Fechar", "", close));
      const barra = barraDe();
      p.append(barra.no, grade, pe);
      // os nomes dados antes de hoje não têm a miniatura guardada: lê da pasta, uma por vez
      void (async () => {
        for (const [k, [f, n, im]] of semFoto.entries()) {
          if (!p.isConnected && k) return;
          if (!(await semPerguntar(f))) return;
          barra.mostrar(`Abrindo a foto ${k + 1} de ${semFoto.length}`, k, semFoto.length);
          const x = ((await fotosDe(f)) || []).find(y => y.nome === n);
          if (x) im.src = (await lerFoto(x, false)).mini;
        }
      })()
        .catch(e => console.warn("[Z7] nomes dados", e))
        .finally(() => barra.esconder());
    },
    { div: true, wide: true }
  );
}
