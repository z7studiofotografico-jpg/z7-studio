// 🖨️ O desenho da folha de impressão (23/12/2026): linhas de corte só no papel branco, fotos por cima, nome do aluno.
// O mesmo desenho serve para a tela (pequeno) e para o arquivo (300 dpi na A3, 200 dpi no rolo).
const FINA = 0.17; // mm

// a parte da foto que aparece na vaga: enche a vaga sem esticar. a = { zoom, dx, dy } (dx/dy de 0 a 1: qual lado aparece)
export function recorte(vaga, foto, a = {}) {
  // foto em pé numa vaga deitada: a foto gira, como nas folhas que ele já imprime
  const gira = vaga.w !== vaga.h && foto.width !== foto.height && vaga.w > vaga.h !== foto.width > foto.height;
  const w = gira ? vaga.h : vaga.w,
    h = gira ? vaga.w : vaga.h;
  const e = Math.max(w / foto.width, h / foto.height) * Math.max(1, a.zoom || 1);
  const cw = w / e,
    ch = h / e;
  return { gira, w, h, cw, ch, cx: (foto.width - cw) * (a.dx ?? 0.5), cy: (foto.height - ch) * (a.dy ?? 0.2) };
}
// quantos pontos por polegada a foto tem naquele tamanho (menos de 150 começa a perder a nitidez)
export const nitidez = (vaga, largura, altura, a) => {
  const r = recorte(vaga, { width: largura, height: altura }, a);
  return Math.round((r.cw / r.w) * 25.4);
};

// folha = { w, h, vagas, nome }; e = pontos por mm; fotoDe(vaga) = { img, ajuste } ou null
export function desenhar(ctx, folha, e, fotoDe, legenda, marcada) {
  const r = (x, y, w, h) =>
    ctx.fillRect(Math.round(x * e), Math.round(y * e), Math.max(1, Math.round(w * e)), Math.max(1, Math.round(h * e)));
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // linhas de corte até a borda da folha; as fotos entram por cima, então a linha só fica no branco
  ctx.fillStyle = "#5a5a5a";
  folha.vagas.forEach(v => {
    r(v.x - FINA, 0, FINA, folha.h);
    r(v.x + v.w, 0, FINA, folha.h);
    r(0, v.y - FINA, folha.w, FINA);
    r(0, v.y + v.h, folha.w, FINA);
  });
  const n = folha.nome;
  if (n && legenda) {
    ctx.save();
    ctx.translate(n.x * e, n.y * e);
    if (n.deLado) ctx.rotate(-Math.PI / 2);
    let t = 5.4;
    const fonte = () => (ctx.font = `italic ${t * e}px "Liberation Sans", Arial, sans-serif`);
    fonte();
    while (t > 2.5 && ctx.measureText(legenda).width > n.larg * e) {
      t -= 0.2;
      fonte();
    }
    const larg = ctx.measureText(legenda).width + 3 * e;
    ctx.fillStyle = "#fff";
    ctx.fillRect(-larg / 2, -3.3 * e, larg, 6.6 * e);
    ctx.fillStyle = "#141414";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(legenda, 0, 0);
    ctx.restore();
  }
  folha.vagas.forEach(v => {
    const f = fotoDe(v);
    if (!f) {
      ctx.fillStyle = "#e9e6e2";
      return r(v.x + 0.6, v.y + 0.6, v.w - 1.2, v.h - 1.2);
    }
    const c = recorte(v, f.img, f.ajuste);
    const X = Math.round(v.x * e),
      Y = Math.round(v.y * e),
      W = Math.round((v.x + v.w) * e) - X,
      H = Math.round((v.y + v.h) * e) - Y;
    ctx.save();
    ctx.beginPath();
    ctx.rect(X, Y, W, H);
    ctx.clip();
    ctx.imageSmoothingQuality = "high";
    if (c.gira) {
      ctx.translate(X + W, Y);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(f.img, c.cx, c.cy, c.cw, c.ch, 0, 0, H, W);
    } else ctx.drawImage(f.img, c.cx, c.cy, c.cw, c.ch, X, Y, W, H);
    ctx.restore();
  });
  if (marcada) {
    ctx.strokeStyle = "#b3202a";
    ctx.lineWidth = Math.max(3, e);
    folha.vagas.filter(v => v.peca === marcada).forEach(v => ctx.strokeRect(v.x * e + 2, v.y * e + 2, v.w * e - 4, v.h * e - 4));
  }
}

// JPG com o tamanho certo gravado no arquivo (a impressora abre no tamanho real)
export async function jpgNoTamanho(canvas, dpi) {
  const b = await new Promise(ok => canvas.toBlob(ok, "image/jpeg", 0.95));
  if (!b) throw new Error("O navegador não conseguiu montar a folha. Feche outras abas e tente de novo.");
  const u = new Uint8Array(await b.arrayBuffer());
  if (u[2] === 255 && u[3] === 224) {
    u[13] = 1;
    u[14] = u[16] = dpi >> 8;
    u[15] = u[17] = dpi & 255;
  }
  return new Blob([u], { type: "image/jpeg" });
}
