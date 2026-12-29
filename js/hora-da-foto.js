// A hora em que a foto foi tirada (29/12/2026). Quando a pessoa tira as fotos de dentro das pastas e o Windows põe outro
// nome nelas ("1 (12).jpg"), o número da câmera se perde, mas a hora continua gravada dentro da foto.
// Lê só o começo do arquivo → milissegundos, ou 0 se a foto não diz.
export async function horaDaFoto(file) {
  try {
    return horaNosBytes(new DataView(await file.slice(0, 131072).arrayBuffer()));
  } catch (_) {
    return 0;
  }
}
// (puro)
export function horaNosBytes(v) {
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return 0;
  let p = 2;
  while (p + 10 < v.byteLength && v.getUint8(p) === 0xff) {
    const tam = v.getUint16(p + 2);
    if (v.getUint16(p) === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return lerExif(v, p + 10);
    p += 2 + tam;
  }
  return 0;
}
function lerExif(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = o => v.getUint16(t + o, le);
  const u32 = o => v.getUint32(t + o, le);
  // procura uma etiqueta numa lista de etiquetas → onde ela está
  const achar = (lista, qual) => {
    for (let i = 0, n = u16(lista); i < n; i++) if (u16(lista + 2 + i * 12) === qual) return lista + 2 + i * 12;
    return 0;
  };
  const texto = e => {
    const n = u32(e + 4);
    const o = n > 4 ? u32(e + 8) : e + 8;
    let s = "";
    for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint8(t + o + i));
    return s.replace(/\0.*$/, "").trim();
  };
  const sub = achar(u32(4), 0x8769);
  if (!sub) return 0;
  const exif = u32(sub + 8);
  const e = achar(exif, 0x9003);
  const m = e && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(texto(e));
  if (!m) return 0;
  const c = achar(exif, 0x9291); // centésimos
  return Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) + (c ? Math.round(Number("0." + (texto(c) || 0)) * 1000) || 0 : 0);
}

const pasta = n => n.split("/").slice(0, -1).join("/");
// a ordem em que as fotos foram tiradas, uma pasta de cada vez (cada câmera tem o seu relógio) (puro)
export function naOrdem(fotos, natural) {
  const semHora = new Set(fotos.filter(f => !f.hora).map(f => pasta(f.nome)));
  return [...fotos].sort(
    (a, b) => natural(pasta(a.nome), pasta(b.nome)) || (semHora.has(pasta(a.nome)) ? 0 : a.hora - b.hora) || natural(a.nome, b.nome)
  );
}
