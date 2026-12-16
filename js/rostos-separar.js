// Separar fotos por rosto (01/12/2026): lê as pastas de fotos, acha os rostos (js/rostos-motor.js) e agrupa as fotos
// de cada aluno numa pasta só, mesmo em câmeras e cenários diferentes. Não depende da ordem nem de a 1ª foto ser a ficha.
// Esta parte é só a conta (agrupar e ler as pastas); a tela e o cadastro ficam em outros arquivos.
import { rostosDaFoto } from "./rostos-motor.js";

// Agrupa rostos por pessoa SEM encadear: cada rosto entra no aluno (o centro do grupo) mais parecido, se passar do
// limiar; senão abre um aluno novo. Assim A~B~C não junta A e C quando eles não se parecem — era o defeito do
// encadeamento (ligação simples), que fundia dois alunos parecidos por causa de uma foto "quase igual" no meio.
// SFace: mesma pessoa ~0,5–0,9; pessoas diferentes ~0–0,3 — então 0,42 separa com folga.
export function agrupar(itens, limiar = 0.42) {
  return nucleo(itens, limiar, 0, false).grupos.map(g => g.ids);
}
export function parecido(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
// o núcleo do agrupamento por centro, sem encadeamento. Com duvidar=true, um rosto que fica ENTRE dois alunos
// (parecido com os dois, diferença menor que a margem) não é chutado para nenhum: entra na lista "duvidas" (→ _conferir).
function nucleo(itens, limiar, margem, duvidar) {
  const grupos = [];
  const duvidas = [];
  for (const it of itens) {
    let s1 = -1,
      c1 = -1,
      s2 = -1,
      c2 = -1;
    for (let i = 0; i < grupos.length; i++) {
      const s = parecido(it.emb, grupos[i].centro);
      if (s > s1) (s2 = s1), (c2 = c1), (s1 = s), (c1 = i);
      else if (s > s2) (s2 = s), (c2 = i);
    }
    if (c1 >= 0 && s1 >= limiar) {
      if (duvidar && c2 >= 0 && s2 >= limiar && s1 - s2 < margem) {
        duvidas.push(it.id);
        continue;
      }
      juntar(grupos[c1], it);
    } else grupos.push(abrir(it));
  }
  return { grupos, duvidas };
}
function abrir(it) {
  const soma = Float32Array.from(it.emb);
  return { ids: [it.id], soma, centro: unitario(soma) };
}
function juntar(g, it) {
  for (let i = 0; i < g.soma.length; i++) g.soma[i] += it.emb[i];
  g.centro = unitario(g.soma);
  g.ids.push(it.id);
}
function unitario(v) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  const o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) o[i] = v[i] / n;
  return o;
}
// o rosto mais perto de um grupo já formado (para encaixar uma foto de formatura em cada aluno do ensaio)
export function maisParecido(emb, centros) {
  let melhor = -1,
    qual = -1;
  for (let i = 0; i < centros.length; i++) {
    const s = parecido(emb, centros[i]);
    if (s > melhor) (melhor = s), (qual = i);
  }
  return { qual, nota: melhor };
}
// a "média" dos rostos de um grupo (centro), normalizada: representa o aluno
export function centro(embs) {
  const d = embs[0].length,
    m = new Float32Array(d);
  for (const e of embs) for (let i = 0; i < d; i++) m[i] += e[i];
  let n = 0;
  for (let i = 0; i < d; i++) n += m[i] * m[i];
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < d; i++) m[i] /= n;
  return m;
}

// percorre uma pasta (File System Access): devolve os arquivos de imagem, com o caminho relativo
async function* imagens(dir, prefixo = "") {
  for await (const [nome, h] of dir.entries()) {
    if (h.kind === "file") {
      if (/\.(jpe?g|png)$/i.test(nome) && !/^thumbs\.db$/i.test(nome)) yield { nome, caminho: prefixo + nome, handle: h };
    } else if (h.kind === "directory" && !nome.startsWith("_") && !/^quadro$|^boleto$|^certificado$/i.test(nome)) {
      yield* imagens(h, prefixo + nome + "/");
    }
  }
}

// Lê uma ou mais pastas (câmeras) e acha os rostos de cada foto. aviso(feito, total, nome) mostra o progresso.
// Devolve [{ caminho, handle, largura, altura, rostos: [{ emb, box, nota }] }] (as fotos sem rosto também, para separar depois).
export async function lerPastas(dirs, aviso) {
  const fotos = [];
  for (const dir of dirs) for await (const img of imagens(dir)) fotos.push(img);
  fotos.sort((a, b) => a.caminho.localeCompare(b.caminho, "pt-BR", { numeric: true }));
  const saida = [];
  for (let i = 0; i < fotos.length; i++) {
    aviso && aviso(i, fotos.length, fotos[i].nome);
    try {
      const file = await fotos[i].handle.getFile();
      const { canvas, rostos } = await rostosDaFoto(file);
      saida.push({ ...fotos[i], largura: canvas.width, altura: canvas.height, rostos });
    } catch (e) {
      saida.push({ ...fotos[i], erro: String((e && e.message) || e), rostos: [] });
    }
  }
  aviso && aviso(fotos.length, fotos.length, "");
  return saida;
}

// Monta os alunos a partir das fotos lidas (modo ensaio: cada foto é de um aluno).
// Cada foto entra no aluno do seu rosto maior. Fotos sem rosto vão para "semRosto"; fotos cujo rosto fica entre dois
// alunos parecidos vão para "conferir" (em vez de serem chutadas para o aluno errado). As duas viram o monte _conferir.
export function montarAlunos(fotos, limiar = 0.42, margem = 0.08) {
  // um "rosto principal" por foto que tem rosto (o maior); as fotos sem rosto ficam de lado
  const principais = [];
  const semRosto = [];
  fotos.forEach((f, idx) => {
    const bons = (f.rostos || []).filter(r => r.emb);
    if (!bons.length) return semRosto.push(idx);
    const maior = bons.reduce((a, b) => (a.box.w * a.box.h >= b.box.w * b.box.h ? a : b));
    principais.push({ id: idx, emb: maior.emb, area: maior.box.w * maior.box.h });
  });
  // os rostos maiores (mais nítidos) primeiro: eles ancoram cada aluno antes das fotos mais difíceis
  principais.sort((a, b) => b.area - a.area);
  const { grupos, duvidas } = nucleo(principais, limiar, margem, true);
  const alunos = grupos
    .map(g => ({ fotos: g.ids.slice().sort((a, b) => a - b), centro: g.centro }))
    .sort((a, b) => b.fotos.length - a.fotos.length);
  return { alunos, semRosto, conferir: duvidas.slice().sort((a, b) => a - b) };
}
