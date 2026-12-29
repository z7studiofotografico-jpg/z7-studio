// Ler a ficha na mão do aluno (29/12/2026): acha a ficha pela escrita dela, em pé ou deitada, e lê o nome impresso.
// Antes o app só procurava um papel branco em pé: a ficha deitada passava batida e roupa branca virava "ficha".
// Tesseract (Apache 2.0), gratuito, no próprio computador: a foto não sai dele.
const CDN = "https://cdn.jsdelivr.net/npm/";
let base = {
  js: CDN + "tesseract.js@5.1.1/dist/",
  nucleo: CDN + "tesseract.js-core@5.1.1",
  lingua: CDN + "@tesseract.js-data/por@1.0.0/4.0.0"
};
export function configurar(o) {
  base = { ...base, ...o };
}
let pronto = null;
export function ligarLeitura() {
  pronto ||= (async () => {
    const m = await import(base.js + "tesseract.esm.min.js");
    const w = await (m.createWorker || m.default.createWorker)("por", 1, {
      workerPath: base.js + "worker.min.js",
      corePath: base.nucleo,
      langPath: base.lingua,
      errorHandler: e => console.warn("[Z7] ler a ficha", e)
    });
    await w.setParameters({ tessedit_pageseg_mode: "11" }); // palavras soltas, em qualquer lugar
    return w;
  })();
  pronto.catch(() => (pronto = null));
  return pronto;
}
export async function desligarLeitura() {
  const p = pronto;
  pronto = null;
  const w = p && (await p.catch(() => null));
  if (w) await w.terminate();
}

const area = r => r.box.w * r.box.h;
// quem segura a ficha está sozinho na foto (alguém pequeno lá atrás não conta) (puro)
export function sozinho(rostos) {
  const l = [...rostos].sort((a, b) => area(b) - area(a));
  return l[0] && (!l[1] || l[1].box.w < l[0].box.w * 0.6) ? l[0] : null;
}
// e perto, para a ficha dar para ler (puro)
export function podeSerFicha(rostos, largura, altura) {
  const r = sozinho(rostos);
  return r && r.box.w > Math.max(largura, altura) * 0.06 ? r : null;
}

const ROTULO =
  /^(resp|w?hats|zap|app$|e-?m|mail|telefone|celular|endere|nascimento|data|turma|aluno|aluna|ficha|bairro|cidade|m[aã]e|pai|cpf|cep|nome)/i;
// palavras = [{ text, confidence, bbox }] → { rotulos, nome }: o nome é a linha de letra grande, em cima dos rótulos (puro)
export function lerPalavras(palavras) {
  const alt = p => p.bbox.y1 - p.bbox.y0;
  const limpo = p => p.text.replace(/[^\p{L}-]/gu, "").replace(/^-+|-+$/g, "");
  const boas = palavras.filter(p => p.confidence >= 75 && limpo(p).length > 1);
  const rotulos = boas.filter(p => limpo(p).length > 2 && ROTULO.test(limpo(p)));
  if (!rotulos.length) {
    // com a ficha torta às vezes só o nome dá para ler: fica guardado para o caso de outro ângulo mostrar os rótulos
    const n = boas.filter(p => p.confidence >= 90 && limpo(p).length > 2 && limpo(p) === limpo(p).toUpperCase());
    return { rotulos: 0, nome: "", talvez: n.map(limpo).join(" ") };
  }
  const altRotulo = rotulos.map(alt).sort((a, b) => a - b)[rotulos.length >> 1];
  const topo = Math.min(...rotulos.map(p => p.bbox.y0));
  const grandes = boas.filter(
    p => alt(p) > altRotulo * 1.5 && p.bbox.y0 < topo && !rotulos.includes(p) && limpo(p) === limpo(p).toUpperCase()
  );
  if (!grandes.length || !grandes.some(p => limpo(p).length > 2)) return { rotulos: rotulos.length, nome: "" };
  // só a linha do nome, da esquerda para a direita
  const meio = p => (p.bbox.y0 + p.bbox.y1) / 2;
  const maior = grandes.reduce((a, b) => (limpo(b).length > limpo(a).length ? b : a));
  const linha = grandes.filter(p => Math.abs(meio(p) - meio(maior)) < alt(maior)).sort((a, b) => a.bbox.x0 - b.bbox.x0);
  return { rotulos: rotulos.length, nome: linha.map(limpo).join(" ") };
}

// o pedaço da foto embaixo do queixo, em tamanho bom para ler, girado
function pedaco(bmp, rosto, escala, graus) {
  const b = rosto.box;
  const w = b.w * escala;
  const cx = (b.x + b.w / 2) * escala;
  const y = (b.y + b.h) * escala + w * 0.2;
  const x0 = Math.max(0, cx - 1.4 * w);
  const lw = Math.min(bmp.width, cx + 1.4 * w) - x0;
  const lh = Math.min(bmp.height, y + 2.8 * w) - y;
  if (lh < w * 0.5) return null;
  const k = 1100 / lw;
  const a = (graus * Math.PI) / 180;
  const c = document.createElement("canvas");
  c.width = Math.ceil(1100 * Math.cos(a) + lh * k * Math.abs(Math.sin(a)));
  c.height = Math.ceil(lh * k * Math.cos(a) + 1100 * Math.abs(Math.sin(a)));
  const x = c.getContext("2d");
  x.fillStyle = "#808080";
  x.fillRect(0, 0, c.width, c.height);
  x.filter = "grayscale(1) contrast(1.15)";
  x.imageSmoothingQuality = "high";
  x.translate(c.width / 2, c.height / 2);
  x.rotate(a);
  x.drawImage(bmp, x0, y, lw, lh, -550, (-lh * k) / 2, 1100, lh * k);
  return c;
}

// file = a foto; rosto = o de quem segura, medido numa cópia com `largura` pixels → { ficha, nome }
export async function lerFicha(file, rosto, largura) {
  const w = await ligarLeitura();
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    let melhor = { rotulos: 0, nome: "", n: 0 };
    let talvez = "";
    // a ficha costuma vir torta na mão; só insiste nos outros ângulos quando já viu que é uma ficha
    for (const g of [0, 10, -10, 20, -20, 15, -15, 25, -25, 5, -5]) {
      if (Math.abs(g) % 10 && !melhor.rotulos) break;
      const c = pedaco(bmp, rosto, bmp.width / largura, g);
      if (!c) break;
      const { data } = await w.recognize(c);
      const r = lerPalavras(data.words || []);
      r.n = r.rotulos * 2 + (r.nome ? 3 : 0) + Math.min(r.nome.length, 20) / 20;
      if (r.n > melhor.n) melhor = r;
      if ((r.talvez || "").length > talvez.length) talvez = r.talvez;
      if (melhor.rotulos > 1 && (melhor.nome || talvez)) break;
    }
    // um rótulo só pode ser a letra da parede: precisa de dois, ou de um com o nome em cima
    return { ficha: melhor.rotulos > 1 || !!melhor.nome, nome: melhor.nome || (melhor.rotulos > 1 ? talvez : "") };
  } finally {
    bmp.close();
  }
}
