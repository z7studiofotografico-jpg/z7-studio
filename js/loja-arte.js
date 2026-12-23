// 🖨️ A arte da foto impressa que o cliente monta na loja (23/12/2026), sem tela: tamanhos, recorte, borda, cor e texto.
// O MESMO arquivo está em dois lugares, e um teste confere que são iguais: site/publico/fotos/arte.js (o que o cliente vê)
// e js/loja-arte.js (o que sai na impressora). Assim o que ele aprovou na tela é o que é impresso. Medidas em milímetros.

// [id do tamanho na impressora, nome, largura, altura], em pé. Menor que 40×60 é orçamento pelo WhatsApp.
export const LOJA_TAMANHOS = [
  ["rolo40x60", "40×60", 400, 600],
  ["rolo50x60", "50×60", 500, 600],
  ["rolo50x70", "50×70", 500, 700],
  ["rolo60x80", "60×80", 600, 800],
  ["rolo60x90", "60×90", 600, 900],
  ["rolo60x120", "60×120", 600, 1200]
];
export const tamanhoDaLoja = id => LOJA_TAMANHOS.find(t => t[0] === id) || null;
// o rolo tem 60 cm e a impressora precisa de borda: foto com 60 de largura sai sempre com borda branca
export const soBordaBranca = id => (tamanhoDaLoja(id) || [])[2] >= 600;
// pontos da foto por centímetro impresso: menos que isso a foto grande perde a nitidez
export const NITIDEZ_MINIMA = 28;

// item = { tam, deitada, borda ("sem"|"branca"|"preta"), pb, texto, x, y, w, h (o recorte, de 0 a 1 da foto) }
export function medidas(item) {
  const t = tamanhoDaLoja(item.tam);
  const W = item.deitada ? t[3] : t[2],
    H = item.deitada ? t[2] : t[3];
  const borda = soBordaBranca(item.tam) ? "branca" : item.borda || "sem";
  const curto = Math.min(W, H),
    b = borda === "sem" ? 0 : curto * 0.04,
    baixo = borda !== "sem" && item.texto ? curto * 0.16 : b;
  return { W, H, borda, foto: { x: b, y: b, w: W - 2 * b, h: H - b - baixo }, baixo, letra: curto * 0.055 };
}
// o recorte da foto (larg × alt em pontos) com o centro pedido; zoom 1 = o maior pedaço que cabe
export function recortar(item, larg, alt, centro, zoom) {
  const f = medidas(item).foto,
    prop = f.w / f.h;
  const cheia = Math.min(larg, alt * prop),
    cw = cheia / Math.max(1, zoom || 1),
    ch = cw / prop;
  const prende = (v, tam, max) => Math.max(0, Math.min(max - tam, v));
  const x = prende(centro.x * larg - cw / 2, cw, larg),
    y = prende(centro.y * alt - ch / 2, ch, alt);
  return { x: x / larg, y: y / alt, w: cw / larg, h: ch / alt };
}
// pontos da foto por centímetro no papel, com este recorte (larg = largura da foto em alta)
export const nitidezDoItem = (item, larg) => (item.w * larg) / (medidas(item).foto.w / 10);

// desenha no papel inteiro. img = a foto; larg/alt = o tamanho dela; e = pontos do desenho por milímetro
export function desenharArte(ctx, item, img, larg, alt, e) {
  const m = medidas(item),
    f = m.foto,
    p = v => Math.round(v * e);
  ctx.save();
  ctx.fillStyle = m.borda === "preta" ? "#111" : "#fff";
  ctx.fillRect(0, 0, p(m.W), p(m.H));
  const caixa = [p(f.x), p(f.y), p(f.x + f.w) - p(f.x), p(f.y + f.h) - p(f.y)];
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, item.x * larg, item.y * alt, item.w * larg, item.h * alt, ...caixa);
  if (item.pb) {
    // tira a cor sem mexer na luz (funciona também no iPhone antigo, que não aceita filtro no desenho)
    ctx.globalCompositeOperation = "saturation";
    ctx.fillStyle = "#808080";
    ctx.fillRect(...caixa);
    ctx.globalCompositeOperation = "source-over";
  }
  if (item.texto) {
    let letra = m.letra;
    const fonte = () => (ctx.font = `600 ${letra * e}px "Playfair Display", Georgia, serif`);
    fonte();
    while (letra > 6 && ctx.measureText(item.texto).width > f.w * 0.94 * e) {
      letra *= 0.95;
      fonte();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (m.borda === "sem") {
      ctx.shadowColor = "rgba(0,0,0,.65)";
      ctx.shadowBlur = letra * e * 0.4;
    }
    ctx.fillStyle = m.borda === "branca" ? "#1c1b1d" : "#fff";
    ctx.fillText(item.texto, p(m.W / 2), p(m.borda === "sem" ? m.H - letra * 1.5 : m.H - m.baixo / 2));
  }
  ctx.restore();
}
// "borda branca, preto e branco, com texto"
export function resumoDoItem(item) {
  const b = medidas(item).borda;
  return [
    item.deitada ? "deitada" : "",
    b === "sem" ? "sem borda" : "borda " + b,
    item.pb ? "preto e branco" : "",
    item.texto ? "com texto" : ""
  ]
    .filter(Boolean)
    .join(", ");
}
