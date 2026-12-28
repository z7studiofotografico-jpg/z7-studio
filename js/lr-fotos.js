// As contas de cada foto da tela "Editar no Lightroom": quais entram, quais a pessoa corrigiu ou separou, quanto falta.
import { ajusteCor, corte, geometria, medidas, oQueMudou, APRENDE, CAMPOS_CORTE, SEM_CORTE } from "./lr-conta.js";

const COR = ["IncrementalTemperature", "SaturationAdjustmentOrange", "SaturationAdjustmentYellow", "Vibrance"];

export const nomeFoto = f =>
  f.arquivo
    .split(/[\\/]/)
    .pop()
    .replace(/\.\w+$/, "");
export const ehCopia = c => / - c[oó]pia/i.test(c);
export const num = v => (v == null || v === "nil" || v === "" ? 0 : Number(v));
export const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

// Fotos que a pessoa separou (ou o app, quando o flash não bateu): separadas.json, pelo caminho do arquivo, porque a foto
// tirada do Lightroom volta com outro número. ficou: "fora", "espera" (a pessoa ainda não disse) ou "manter".
export const chave = f => (f.arquivo || "").toLowerCase();
export const estaFora = (separadas, f) => ["fora", "espera"].includes((separadas[chave(f)] || {}).ficou);
// flash que não bateu: quase tudo preto. Medido em 27/12/2026: a sem flash deu média 5; as boas, mesmo com fundo escuro, mais de 60.
export const semFlash = luz => !!luz && luz.media < 20 && luz.p95 < 80;

// quais fotos entram: fora cópia virtual, sem o arquivo original e as que o robô já editou
export function separarFotos(lista, editadas, separadas = {}) {
  const r = { novas: [], prontas: [], semOriginal: 0, separadas: 0 };
  for (const f of lista) {
    if (f.copia === "true" || /[\\/]EDITADA[^\\/]*[\\/]/i.test(f.arquivo || "")) continue;
    if (f.existe !== "sim") r.semOriginal++;
    else if (estaFora(separadas, f)) r.separadas++;
    else (editadas[f.uuid] ? r.prontas : r.novas).push(f);
  }
  // na ordem do nome: quem escolhe 50 recebe as 50 primeiras
  r.novas.sort((a, b) => a.arquivo.localeCompare(b.arquivo, "pt-BR", { numeric: true }));
  return r;
}
// como a foto está agora no Lightroom, em números: cor, corte e quantas manchas foram tiradas
export const comoEsta = f =>
  Object.fromEntries([...Object.keys(APRENDE), ...CAMPOS_CORTE, "manchas"].filter(c => f[c] !== undefined).map(c => [c, num(f[c])]));
// a pessoa corrigiu esta foto depois que ela foi salva em alta?
export function corrigidaDepois(f, e) {
  const m = oQueMudou(e.alta || e.feito || {}, comoEsta(f));
  return m.cor || m.corte || m.manchas;
}
// n fotos espalhadas pelo grupo, para o antes e depois mostrar de tudo um pouco
export const espalhadas = (l, n) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(((i + 0.5) * l.length) / n)]));

// a conta de uma foto: do que o app viu para o que o Lightroom grava
export function contaDaFoto(foto, visto, op, aprendido) {
  const { RostoLuz = 0, ...sabe } = aprendido || {};
  const cor = ajusteCor(visto.pele, num(foto.Exposure2012), num(foto.Highlights2012), sabe);
  for (const c of ["Shadows2012", "Whites2012", "Blacks2012"])
    if (sabe[c]) cor[c] = Math.round(Math.min(100, Math.max(-100, num(foto[c]) + sabe[c])));
  // o rosto que ele aprendeu a clarear não passa do que já fica claro demais
  const m = medidas(visto.pele);
  if (m && RostoLuz)
    cor.RostoLuz = Math.round((RostoLuz > 0 ? Math.max(0, Math.min(RostoLuz, (76 - m.claro) / 180)) : RostoLuz) * 1000) / 1000;
  // foto em RAW tem a temperatura em graus Kelvin: o ajuste relativo só vale para JPG
  if (num(foto.Temperature)) delete cor.IncrementalTemperature;
  for (const c of Object.keys(cor)) if (COR.includes(c) ? !op.pele : !op.rosto) delete cor[c];
  return { ...(op.reto ? geometria(corte(visto, sabe.CorteY, 1, 6, sabe.CorteFecha), foto.orientation, num(foto.focal)) : null), ...cor };
}

// o corte que a foto já tinha: volta quando o robô não acha como cortar melhor
export const corteDeAntes = f =>
  Object.fromEntries(
    ["CropLeft", "CropTop", "CropRight", "CropBottom", "CropAngle"].map(c => [
      c,
      f[c] === undefined || f[c] === "nil" ? SEM_CORTE[c] : num(f[c])
    ])
  );

// quanto falta, em palavras; vazio enquanto ainda não dá para calcular
export function quantoFalta(parte, passouMs) {
  if (parte < 0.03 || parte >= 1 || passouMs < 15000) return "";
  const min = Math.round((passouMs * (1 - parte)) / parte / 60000);
  if (min < 1) return "falta menos de 1 minuto";
  if (min < 60) return min === 1 ? "falta cerca de 1 minuto" : `faltam cerca de ${min} minutos`;
  return `faltam cerca de ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

// o texto da barra: "Comparando: 250 de 579 fotos · _MG_4565"; lista: as fotos na ordem em que o Lightroom conta
export const quantasJa = (t, a, b, lista) =>
  `${t}: ${a} de ${plural(b, "foto", "fotos")}${lista.length === b && lista[a - 1] ? " · " + nomeFoto(lista[a - 1]) : ""}`;

// o que a pasta tem, numa linha: "579 já editadas · 3 corrigidas, falta salvar". O que falta editar já está no passo da tela.
export function resumo(fotos, falta, corrigidas, editadas) {
  const t = falta ? [] : [plural(0, "foto para editar", "fotos para editar")];
  if (fotos.prontas.length && !falta) t.push(plural(fotos.prontas.length, "já editada", "já editadas"));
  if (corrigidas.length)
    t.push(
      plural(corrigidas.length, "corrigida", "corrigidas") +
        (corrigidas.some(f => editadas[f.uuid].trocar) ? ", falta salvar" : " por você")
    );
  if (fotos.separadas) t.push(plural(fotos.separadas, "separada", "separadas"));
  if (fotos.semOriginal) t.push(plural(fotos.semOriginal, "sem o arquivo original", "sem o arquivo original"));
  return t.join(" · ");
}

// o fim do salvamento. ja: as que já estavam na pasta; ruins: as que não deu para salvar
export const salvasEmAlta = (ja, ruins) =>
  "Pronto. As fotos em alta estão na pasta EDITADA, ao lado das originais." +
  (ja ? ` ${plural(ja, "já estava lá e ficou como estava", "já estavam lá e ficaram como estavam")}.` : "") +
  (ruins ? ` ${plural(ruins, "não pôde ser salva", "não puderam ser salvas")}.` : "");
