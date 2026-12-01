// Separar fotos por rosto (01/12/2026): lê as pastas de fotos, acha os rostos (js/rostos-motor.js) e agrupa as fotos
// de cada aluno numa pasta só, mesmo em câmeras e cenários diferentes. Não depende da ordem nem de a 1ª foto ser a ficha.
// Esta parte é só a conta (agrupar e ler as pastas); a tela e o cadastro ficam em outros arquivos.
import { rostosDaFoto } from "./rostos-motor.js";

// Agrupa rostos parecidos (um grupo por pessoa). itens = [{ id, emb }]; emb já vem normalizado (tamanho 1).
// Liga dois rostos quando a semelhança passa do limiar; segue as ligações (A~B e B~C ficam juntos).
// SFace: mesma pessoa ~0,5–0,9; pessoas diferentes ~0–0,3 — então 0,42 separa com folga.
export function agrupar(itens, limiar = 0.42) {
  const n = itens.length;
  const pai = itens.map((_, i) => i);
  const achar = i => {
    while (pai[i] !== i) (pai[i] = pai[pai[i]]), (i = pai[i]);
    return i;
  };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (parecido(itens[i].emb, itens[j].emb) >= limiar) pai[achar(i)] = achar(j);
  const grupos = new Map();
  for (let i = 0; i < n; i++) {
    const r = achar(i);
    (grupos.get(r) || grupos.set(r, []).get(r)).push(itens[i].id);
  }
  return [...grupos.values()];
}
export function parecido(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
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
// Cada foto entra no aluno do seu rosto maior; fotos sem rosto, ou com rosto que não casou com ninguém, vão para "conferir".
export function montarAlunos(fotos, limiar = 0.42) {
  // um "rosto principal" por foto que tem rosto (o maior); as fotos sem rosto ficam de lado
  const principais = [];
  const semRosto = [];
  fotos.forEach((f, idx) => {
    const bons = (f.rostos || []).filter(r => r.emb);
    if (!bons.length) return semRosto.push(idx);
    const maior = bons.reduce((a, b) => (a.box.w * a.box.h >= b.box.w * b.box.h ? a : b));
    principais.push({ id: idx, emb: maior.emb });
  });
  const porId = new Map(principais.map(p => [p.id, p.emb]));
  const grupos = agrupar(principais, limiar); // cada grupo é uma lista de índices de foto
  const alunos = grupos
    .map(ids => ({ fotos: ids.slice().sort((a, b) => a - b), centro: centro(ids.map(id => porId.get(id))) }))
    .sort((a, b) => b.fotos.length - a.fotos.length);
  return { alunos, semRosto };
}
