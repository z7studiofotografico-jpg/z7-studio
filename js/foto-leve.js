// 🪶 Fotos mais leves (29/12/2026, pedido do Adriano): a foto editada sai do Lightroom com uns 12 MB. Aqui ela fica com
// até 4 MB, com todos os pixels, na mesma pasta e com o mesmo nome. Só mexe em foto que o Lightroom salvou: a original
// da câmera nunca é tocada. Se parar no meio, é só apertar de novo: as que já estão leves são puladas.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { barraDe } from "./lr-barra.js";

export const LIMITE = 4e6;
// da melhor para a menor qualidade: fica a primeira que cabe no limite. Abaixo da última começa a aparecer no papel
const QUALIDADES = [0.92, 0.88, 0.85, 0.82, 0.79, 0.76];
const FOTO = /\.jpe?g$/i;
const mega = n => (n / 1e6).toFixed(1).replace(".", ",") + " MB";
const giga = n => (n >= 1e9 ? (n / 1e9).toFixed(1).replace(".", ",") + " GB" : mega(n));

// os pedaços do começo do JPG: data da foto, câmera, cor (tudo que não é a imagem)
export function dadosDoJpg(b) {
  const l = [];
  if (b[0] !== 0xff || b[1] !== 0xd8) return l;
  for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda; ) {
    const fim = i + 2 + b[i + 2] * 256 + b[i + 3];
    l.push({ tipo: b[i + 1], bytes: b.subarray(i, fim) });
    i = fim;
  }
  return l;
}
// data, câmera, perfil de cor e textos passam para a foto leve. O resto quem escreve é o navegador
const GUARDA = new Set([0xe1, 0xe2, 0xed]);
export function comOsDados(novo, dados) {
  const corpo = [];
  let i = 2;
  for (const s of dadosDoJpg(novo)) {
    if (!GUARDA.has(s.tipo)) corpo.push(s.bytes);
    i += s.bytes.length;
  }
  return new Blob(
    [
      novo.subarray(0, 2),
      ...corpo.slice(0, 1),
      ...dados.filter(s => GUARDA.has(s.tipo)).map(s => s.bytes),
      ...corpo.slice(1),
      novo.subarray(i)
    ],
    {
      type: "image/jpeg"
    }
  );
}
export const doLightroom = dados => dados.some(s => s.tipo === 0xe1 && new TextDecoder("latin1").decode(s.bytes).includes("Lightroom"));

const comeco = async file => dadosDoJpg(new Uint8Array(await file.slice(0, 1 << 20).arrayBuffer()));
// a foto como está no arquivo: sem girar nem converter a cor
const abrirCrua = f => createImageBitmap(f, { imageOrientation: "none", colorSpaceConversion: "none", premultiplyAlpha: "none" });

// a foto leve, ou null se não valeu a pena
export async function aliviar(file, limite = LIMITE) {
  const dados = await comeco(file);
  const im = await abrirCrua(file);
  const { width, height } = im;
  const c = new OffscreenCanvas(width, height);
  c.getContext("2d", { alpha: false }).drawImage(im, 0, 0);
  im.close();
  let leve;
  for (const quality of QUALIDADES) {
    leve = comOsDados(new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality })).arrayBuffer()), dados);
    if (leve.size <= limite) break;
  }
  c.width = c.height = 1;
  if (leve.size > file.size * 0.8) return null;
  // confere antes de trocar: a leve abre e tem o mesmo tamanho
  const prova = await abrirCrua(leve);
  const igual = prova.width === width && prova.height === height;
  prova.close();
  if (!igual) throw new Error("a foto leve não abriu direito");
  return leve;
}

// as fotos de dentro da pasta, em todas as pastas dos alunos
async function fotosDe(dir, onde = "") {
  const l = [];
  for await (const [nome, h] of dir.entries())
    if (h.kind === "directory") l.push(...(await fotosDe(h, nome)));
    else if (FOTO.test(nome)) l.push({ nome, h, onde });
  return l;
}
// o que a pessoa respondeu nas fotos em grupo fica guardado pelo nome e pelo peso: acompanha o peso novo
function levarResposta(nome, de, para) {
  const l = JSON.parse(localStorage.getItem("z7-fotos-grupo") || "{}");
  if (!l[`${nome}|${de}`]) return;
  l[`${nome}|${para}`] = l[`${nome}|${de}`];
  localStorage.setItem("z7-fotos-grupo", JSON.stringify(l));
}

// aoMudar: a tela de trás lê a pasta outra vez
export function abrirFotoLeve(C, dir, aoMudar) {
  let viva = true;
  let mudou = false;
  sheet(
    "🪶 Deixar as fotos mais leves",
    (p, close) => {
      p.classList.add("cp-janela", "leve");
      const barra = barraDe();
      const corpo = el("div", "leve-corpo");
      const pe = el("div", "panel-actions");
      const bSair = U.mkBtn("Fechar", "", close);
      const bVai = U.mkBtn("", "btn-primary fg-seguir", () => {});
      bVai.hidden = true;
      pe.append(bSair, bVai);
      p.append(barra.no, corpo, pe);
      const diz = (tit, txt) => corpo.replaceChildren(el("h3", null, tit), el("p", "hint", txt));

      async function contar() {
        barra.mostrar("Procurando as fotos…");
        const todas = await fotosDe(dir);
        const pesadas = [];
        let camera = 0;
        for (const [i, f] of todas.entries()) {
          if (!viva) return;
          barra.mostrar(`Vendo o peso: ${i + 1} de ${todas.length}`, i, todas.length);
          const file = await f.h.getFile();
          if (file.size <= LIMITE * 1.05) continue;
          if (!doLightroom(await comeco(file))) camera++;
          else pesadas.push({ ...f, peso: file.size });
        }
        if (!pesadas.length) {
          barra.esconder();
          return diz(
            "✅ As fotos já estão leves",
            camera
              ? `${camera === 1 ? "1 foto é original" : `${camera} fotos são originais`} da câmera. Nessas o app não mexe.`
              : "Não há nada para fazer nesta pasta."
          );
        }
        barra.mostrar("Preparando um exemplo para você comparar…");
        // o exemplo é a mais pesada: se nela está bom, nas outras também
        const x = pesadas.reduce((a, b) => (b.peso > a.peso ? b : a));
        const file = await x.h.getFile();
        const leve = await aliviar(file);
        barra.esconder();
        if (!viva) return;
        await comparar(file, leve || file, x);
        const n = pesadas.length;
        const total = pesadas.reduce((t, f) => t + f.peso, 0);
        corpo.prepend(
          el("h3", null, `${n} ${n === 1 ? "foto pesada" : "fotos pesadas"}, ${giga(total)} no total`),
          el("p", "hint", "Cada uma fica com até 4 MB, na mesma pasta, com o mesmo nome e o mesmo tamanho para imprimir.")
        );
        bVai.hidden = false;
        bVai.textContent = `Deixar ${n === 1 ? "a foto leve" : `as ${n} fotos leves`} →`;
        bVai.onclick = () => void fazer(pesadas).catch(C.handleErr);
      }

      // o mesmo pedaço das duas, no tamanho real
      async function comparar(antes, depois, x) {
        const [w, h] = [760, 460];
        const g = el("div", "leve-par");
        for (const [txt, f] of [
          ["Como está hoje", antes],
          ["Mais leve", depois]
        ]) {
          const im = await createImageBitmap(f);
          const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
          const [cx, cy] = [im.width / 2 - w / 2, im.height * 0.42 - h / 2];
          c.getContext("2d").drawImage(im, cx, cy, w, h, 0, 0, w, h);
          im.close();
          const fig = el("figure");
          fig.append(c, el("figcaption", null, `${txt}: ${mega(f.size)}`));
          g.append(fig);
        }
        corpo.replaceChildren(g, el("p", "hint", `Pedaço em tamanho real de ${x.nome}, a mais pesada de todas.`));
      }

      async function fazer(l) {
        bVai.disabled = true;
        bVai.textContent = "Trabalhando…";
        bSair.textContent = "Parar";
        // cópias da mesma foto (grupo) têm o mesmo peso: a conta é feita uma vez só para todas
        const { chaveDoArquivo } = await import("./conferir-pastas.js");
        const iguais = new Map();
        for (const [i, f] of l.entries()) {
          if (!viva) return;
          if (i % 20 === 0) barra.mostrar(`Juntando as fotos iguais: ${i} de ${l.length}`, i, l.length);
          const k = await chaveDoArquivo(await f.h.getFile());
          (iguais.get(k) || iguais.set(k, []).get(k)).push(f);
        }
        const t0 = Date.now();
        const erros = [];
        let n = 0,
          antes = 0,
          depois = 0;
        for (const grupo of iguais.values()) {
          let leve = null;
          for (const f of grupo) {
            if (!viva) return;
            const min = n > 8 ? Math.ceil(((Date.now() - t0) / n) * ((l.length - n) / 60000)) : 0;
            barra.mostrar(
              `Deixando leve: ${n + 1} de ${l.length} · ${f.onde || f.nome}${min ? ` · falta${min > 1 ? "m" : ""} uns ${min} min` : ""}`,
              n,
              l.length
            );
            n++;
            try {
              leve ||= await aliviar(await f.h.getFile());
              if (!leve) continue;
              // o navegador grava ao lado e só troca no fim: se faltar luz, a foto de antes continua inteira
              const w = await f.h.createWritable();
              await w.write(leve);
              await w.close();
              mudou = true;
              if ((await f.h.getFile()).size !== leve.size) throw new Error("a foto não foi gravada inteira");
              levarResposta(f.nome, f.peso, leve.size);
              antes += f.peso;
              depois += leve.size;
            } catch (e) {
              console.warn("[Z7] foto leve", f.nome, e);
              erros.push(`${f.onde ? f.onde + " / " : ""}${f.nome}`);
            }
          }
        }
        barra.esconder();
        bSair.textContent = "Fechar";
        diz("✅ Fotos leves", `Eram ${giga(antes)} e agora são ${giga(depois)}. As pastas e os nomes continuam iguais.`);
        if (erros.length)
          corpo.append(
            el("p", "warn", `${erros.length} ficaram como estavam: ${erros.slice(0, 5).join("; ")}. Aperte de novo para tentar nelas.`)
          );
        bVai.disabled = false;
        bVai.textContent = "Continuar →";
        bVai.onclick = close;
      }
      contar().catch(e => (barra.esconder(), C.handleErr(e)));
    },
    { div: true, wide: true, fixa: true, onClose: () => ((viva = false), mudou && aoMudar && aoMudar()) }
  );
}
