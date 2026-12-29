// 🪶 Peso das fotos (29/12/2026, pedido do Adriano): a foto editada sai do Lightroom com uns 12 MB. Aqui ela fica com
// até 4 MB, com todos os pixels, na mesma pasta e com o mesmo nome. Só mexe em foto que o Lightroom salvou: a original
// da câmera nunca é tocada. Se parar no meio, é só apertar de novo: as que já estão leves são puladas.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { escolher } from "./confirmar.js";
import { barraDe } from "./lr-barra.js";
import { chaveDoArquivo } from "./conferir-pastas.js";
import { foraDeOrdem, levarRespostas, pastasDasPessoas, porNaOrdem } from "./ordem-da-hora.js";

export const LIMITE = 4e6;
// da melhor para a menor qualidade: fica a primeira que cabe no limite. Abaixo da última começa a aparecer no papel
const QUALIDADES = [0.92, 0.88, 0.85, 0.82, 0.79, 0.76];
const FOTO = /\.jpe?g$/i;
const mega = n => (n / 1e6).toFixed(1).replace(".", ",") + " MB";
const fotos = n => (n === 1 ? "1 foto" : `${n} fotos`);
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

const comeco = async (file, ate = 1 << 20) => dadosDoJpg(new Uint8Array(await file.slice(0, ate).arrayBuffer()));
// a marca da foto: a mesma na pesada e na leve, porque os dados que o Lightroom gravou passam iguais de uma para a outra
export async function marcaDaFoto(file) {
  const dados = await comeco(file, 1 << 18);
  if (!doLightroom(dados)) return chaveDoArquivo(file);
  const h = await crypto.subtle.digest(
    "SHA-1",
    await new Blob(dados.filter(s => s.tipo === 0xe1 || s.tipo === 0xed).map(s => s.bytes)).arrayBuffer()
  );
  return "lr:" + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}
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
// só vê se tem o que arrumar → { pesadas, camera, ordem }. comOrdem: só as pastas já separadas, sem as fotos soltas (29/12/2026,
// pedido do Adriano). Sem ela, antes de separar, valem todas as fotos da pasta
export async function oQueArrumar(dir, comOrdem, andar = () => {}, segue = () => true) {
  andar("Vendo o peso das fotos…");
  const todas = [];
  if (comOrdem) for (const p of await pastasDasPessoas(dir)) todas.push(...(await fotosDe(p.h, p.nome)));
  else todas.push(...(await fotosDe(dir)));
  const pesadas = [];
  let camera = 0;
  for (const [i, f] of todas.entries()) {
    if (!segue()) break;
    andar(`Vendo o peso: ${i + 1} de ${todas.length}`, i, todas.length);
    const file = await f.h.getFile();
    if (file.size <= LIMITE * 1.05) continue;
    if (doLightroom(await comeco(file))) pesadas.push({ ...f, peso: file.size });
    else camera++;
  }
  return { pesadas, camera, ordem: comOrdem ? await foraDeOrdem(dir, andar, segue) : [] };
}
// abre a pergunta sozinha, só se houver o que arrumar. Resolve quando a pessoa arrumou ou disse agora não
export async function perguntarSeArruma(C, dir, comOrdem, barra) {
  const x = await oQueArrumar(dir, comOrdem, barra.mostrar);
  barra.esconder();
  return (x.pesadas.length || x.ordem.length) && (await new Promise(ok => abrirArrumar(C, dir, comOrdem, x, ok)));
}

// x: o que oQueArrumar já achou (vazio: olha agora). aoFechar(mudou)
export function abrirArrumar(C, dir, comOrdem, x, aoFechar) {
  let viva = true;
  let mudou = false;
  const segue = () => viva;
  sheet(
    comOrdem ? "🪶 Peso e ordem das fotos" : "🪶 Peso das fotos",
    (p, close) => {
      p.classList.add("cp-janela", "leve");
      const barra = barraDe();
      const corpo = el("div", "leve-corpo");
      const pe = el("div", "panel-actions");
      const bSair = U.mkBtn("Agora não", "", close);
      const bVai = U.mkBtn("", "btn-primary fg-seguir", () => {});
      bVai.hidden = true;
      pe.append(bSair, bVai);
      p.append(barra.no, corpo, pe);
      const fechar = () => {
        bVai.hidden = false;
        bVai.disabled = false;
        bVai.textContent = "Continuar →";
        bVai.onclick = close;
        bSair.hidden = true;
      };

      async function perguntar() {
        x ||= await oQueArrumar(dir, comOrdem, barra.mostrar, segue);
        if (!viva) return;
        const { pesadas, camera, ordem } = x;
        const n = pesadas.length;
        const trocas = ordem.reduce((t, o) => t + o.troca.size, 0);
        if (!n && !trocas) {
          barra.esconder();
          corpo.append(
            el("h3", null, comOrdem ? "✅ As fotos já estão leves e na ordem" : "✅ As fotos já estão leves"),
            el(
              "p",
              "hint",
              camera ? `${fotos(camera)} da câmera, sem edição. Nessas o app não mexe no peso.` : "Não há nada para fazer nesta pasta."
            )
          );
          return fechar();
        }
        const caixa = (tem, txt, sub) => {
          const l = el("label", "leve-op");
          const c = el("input");
          Object.assign(c, { type: "checkbox", checked: tem });
          c.onchange = () => (bVai.disabled = !cPeso.checked && !cOrdem.checked);
          const t = el("span");
          t.append(el("b", null, txt), el("small", null, sub));
          l.append(c, t);
          if (tem) corpo.append(l);
          return c;
        };
        const cOrdem = caixa(
          trocas > 0,
          "Pôr na ordem em que foram tiradas",
          `${trocas === 1 ? "1 foto muda" : `${trocas} fotos mudam`} de número dentro da pasta. A da ficha continua na frente, e as de grupo entram no lugar da hora delas.`
        );
        const cPeso = caixa(
          n > 0,
          "Deixar leves, com até 4 MB",
          `${fotos(n)} com ${giga(pesadas.reduce((t, f) => t + f.peso, 0))}. O tamanho para imprimir continua o mesmo.`
        );
        if (comOrdem)
          corpo.append(
            el("p", null, "✅ Arruma todas as pastas: alunos, SEM ID e PROFESSORES."),
            el("p", null, "🔒 Não mexe nas originais da câmera nem nas fotos soltas.")
          );
        if (n) {
          barra.mostrar("Preparando um exemplo para você comparar…");
          // o exemplo é a mais pesada: se nela está bom, nas outras também
          const y = pesadas.reduce((a, b) => (b.peso > a.peso ? b : a));
          const file = await y.h.getFile();
          const leve = await aliviar(file);
          if (!viva) return;
          await comparar(file, leve || file, y);
        }
        barra.esconder();
        bVai.hidden = false;
        bVai.textContent = "Arrumar agora →";
        bVai.onclick = () =>
          void fazer(cPeso.checked ? pesadas : [], cOrdem.checked).catch(e => (barra.esconder(), fechar(), C.handleErr(e)));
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
          fig.append(el("figcaption", null, `${txt}: ${mega(f.size)}`), c);
          g.append(fig);
        }
        corpo.append(g, el("p", "hint", `Pedaço em tamanho real de ${x.nome}, a mais pesada de todas.`));
      }

      async function fazer(l, arrumarOrdem) {
        bVai.disabled = true;
        bVai.textContent = "Trabalhando…";
        bSair.textContent = "Parar";
        const erros = [];
        const linhas = [];
        // o peso primeiro: a ordem muda os nomes
        if (l.length) linhas.push(await deixarLeves(l, erros));
        if (arrumarOrdem && viva) {
          mudou = true;
          const ordem = await foraDeOrdem(dir, barra.mostrar, segue);
          erros.push(...(await porNaOrdem(ordem, barra.mostrar, segue)));
          linhas.push("As fotos seguem a hora em que foram tiradas.");
        }
        if (!viva) return;
        barra.esconder();
        corpo.replaceChildren(el("h3", null, "✅ Fotos arrumadas"), ...linhas.map(t => el("p", null, t)));
        if (erros.length)
          corpo.append(
            el("p", "warn", `Ficou como estava: ${erros.slice(0, 5).join("; ")}${erros.length > 5 ? ` e mais ${erros.length - 5}` : ""}.`)
          );
        fechar();
      }
      async function deixarLeves(l, erros) {
        // cópias da mesma foto (grupo) têm o mesmo peso: a conta é feita uma vez só para todas
        const iguais = new Map();
        for (const [i, f] of l.entries()) {
          if (!viva) return "";
          if (i % 20 === 0) barra.mostrar(`Juntando as fotos iguais: ${i} de ${l.length}`, i, l.length);
          const k = await chaveDoArquivo(await f.h.getFile());
          (iguais.get(k) || iguais.set(k, []).get(k)).push(f);
        }
        const t0 = Date.now();
        let n = 0,
          antes = 0,
          depois = 0;
        for (const grupo of iguais.values()) {
          let leve = null;
          for (const f of grupo) {
            if (!viva) return "";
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
              levarRespostas([[`${f.nome}|${f.peso}`, `${f.nome}|${leve.size}`]]);
              antes += f.peso;
              depois += leve.size;
            } catch (e) {
              console.warn("[Z7] foto leve", f.nome, e);
              erros.push(`${f.onde ? f.onde + " / " : ""}${f.nome}`);
            }
          }
        }
        return `Eram ${giga(antes)} e agora são ${giga(depois)}, com o mesmo tamanho para imprimir.`;
      }
      perguntar().catch(e => (barra.esconder(), fechar(), C.handleErr(e)));
    },
    { div: true, wide: true, fixa: true, onClose: () => ((viva = false), aoFechar && aoFechar(mudou)) }
  );
}

// ---------- ao começar a edição: com quanto as fotos prontas saem do Lightroom ----------
// Pergunta uma vez por colégio e deixa a resposta para o robô em peso.txt (em KB; 0 = sem limite). Fechar a janela não começa
export async function perguntarPeso(R, d, pasta, comecar) {
  const l = JSON.parse(localStorage.getItem("z7-peso") || "{}");
  if (!(pasta in l)) {
    const v = await escolher(
      "🪶 Com que peso salvar as fotos prontas?",
      "As duas têm o mesmo tamanho para imprimir. As leves abrem e sobem mais rápido.",
      [
        { txt: "Leves, até 4 MB (indicado)", v: LIMITE / 1000, cls: "btn-primary" },
        { txt: "Pesadas, uns 12 MB cada", v: 0 }
      ]
    );
    if (v === null) return;
    localStorage.setItem("z7-peso", JSON.stringify({ ...l, [pasta]: v }));
    l[pasta] = v;
  }
  await R.escrever(d, "peso.txt", String(l[pasta]));
  return comecar();
}
