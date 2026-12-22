// Fotos do aluno pelas prévias antigas (as que vieram do Google Drive e hoje estão todas em z7studio.com.br).
// (22/12/2026) o app não fala mais com o Google Drive: a lista das pastas e as fotos vêm só do site (drive-site.js).
// Organização: Prévias PR / "Prévias - 2022 - C.E. YONNE MARIA SIQUEIRA" / "CEYMS 02 - DOMINGOS JOSE.jpg" (folha)
//                                                                       / "CEYMS 02 - DOMINGOS JOSE/" (fotos separadas)
// As prévias novas são gravadas direto no site, já no aluno (site-previas.js).
import { chaveColegio } from "./historico-dados.js";
import { chave } from "./util.js";
import { lerCodigo } from "./aluno-id.js";

const PASTA = "application/vnd.google-apps.folder";

// link (ou id) da pasta do Drive → id
export function idDaPasta(link) {
  const s = String(link || "").trim();
  const m = s.match(/\/folders\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/^([\w-]{20,})$/);
  return m ? m[1] : "";
}
// "Prévias - 2022 - C.E. YONNE MARIA SIQUEIRA" → { ano: 2022, chave: "YONNE MARIA SIQUEIRA" }
export function lerPastaColegio(nome) {
  let s = String(nome || "").replace(/^Pr[ée]vias\s*-\s*/i, "");
  let ano = Number((s.match(/^(20\d\d)\s*-\s*/) || [])[1]) || null;
  s = s
    .replace(/^20\d\d\s*-\s*/, "")
    // formaturas: "Formatura (1) - C.E JOÃO PAULO II", "01 - FORMATURA - 2022-08-04 - C.E JOAO PAULO II", "… 2023"
    .replace(/^\d{1,2}\s*-\s*/, "")
    .replace(/^formatura\s*(\(\d+\))?\s*-\s*/i, "")
    .replace(/^(20\d\d)-\d\d-\d\d\s*-\s*/, (x, a) => ((ano = ano || Number(a)), ""));
  const fim = s.match(/\s+(20\d\d)$/);
  if (fim) (ano = ano || Number(fim[1])), (s = s.slice(0, fim.index));
  return { ano, chave: chaveColegio(s) };
}
// "CEYMS 02 - DOMINGOS JOSE" → { cod: "CEYMS 02", num: 2, nome: "DOMINGOS JOSE" }
// também: "CIEP 384 - 07 - MARIA", "CIEP384 07 - MARIA", "EEMZC - 12 - JOAO", "21EEMZC-12 - JOAO"
export function lerNomeAluno(nome) {
  const s = String(nome || "")
    .replace(/\.(jpe?g|png)$/i, "")
    .replace(/\s*-\s*pagina\s*\d+$/i, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .trim();
  const m = s.match(/^(?:\d{2}(?=[A-Za-z]))?([A-Za-z.]*(?:\s*\d{2,4})?)\s*[-–]?\s*(\d{1,4})\s*[-–]\s*(.*\p{L}.*)$/u);
  const r = m ? { cod: `${m[1].trim()} ${m[2]}`.trim(), num: Number(m[2]), nome: m[3].trim() } : { cod: "", num: null, nome: s.trim() };
  // "01 - CIEP 225 - LORENA", "26 -CIEP336- 01 - DAVI", "01 - CIEP 460-2022- JAMILLE", "01-CEPD2025- GRACIELLY":
  // o nome é o último pedaço e o número do aluno é o último número curto antes dele
  if (/-/.test(r.nome)) {
    const partes = s
      .replace(/-\d{1,2}$/, "")
      .split(/\s*-\s*/)
      .filter(Boolean);
    const nome = partes.pop();
    let nums = partes.filter(x => /^\d{1,3}$/.test(x));
    // "2024 - CEPD 08 - NOME": o número vem colado na sigla
    if (!nums.length) nums = partes.map(x => (x.match(/[A-Za-z.]\s*(\d{1,3})$/) || [])[1]).filter(Boolean);
    if (nome && /\p{L}/u.test(nome) && nums.length) return { cod: partes.join(" "), num: Number(nums[nums.length - 1]), nome: nome.trim() };
  }
  return r;
}
const parecido = (a, b) => {
  const x = chave(a),
    y = chave(b);
  if (!x || !y) return 0;
  if (x === y) return 3;
  const px = x.split(" "),
    py = y.split(" ");
  // nome da pasta abreviado ("TUPIARA C. DE OLIVEIRA") ou o do app mais curto: todas as palavras de um estão no outro
  const curto = px.length <= py.length ? px : py,
    longo = curto === px ? py : px;
  const ok = curto.filter(w => w.length > 2 || /^\w$/.test(w)).every(w => longo.some(l => l === w || (w.length === 1 && l.startsWith(w))));
  return ok && curto[0] === longo[0] ? 2 : 0;
};
// a pasta (ou folha) do aluno entre as do colégio: pelo nome; empate, pelo número do ID
export function acharAluno(itens, it) {
  const num = Number(String(it.codigoOrig || it.codigo || "").match(/(\d+)\s*$/)?.[1]) || null;
  const pont = itens
    .map(f => {
      const a = lerNomeAluno(f.name);
      return { f, p: parecido(a.nome, it.nome) + (num && a.num === num ? 1 : 0) };
    })
    .filter(x => x.p >= 2)
    .sort((a, b) => b.p - a.p);
  return pont.length ? pont[0].f : null;
}

// 0 a 1: quanto dois nomes de colégio se parecem (palavras iguais; inicial "S" vale por "SOUZA"; números têm de bater)
export function parecidoColegio(a, b) {
  const norm = x =>
    chaveColegio(x)
      .replace(/([A-Z])\1+/g, "$1")
      .replace(/([BCDFGJKLMNPQRSTVWXZ])H/g, "$1")
      .split(" ")
      .filter(Boolean);
  const A = norm(a),
    B = norm(b);
  if (!A.length || !B.length) return 0;
  const numA = A.filter(w => /\d/.test(w)).join(),
    numB = B.filter(w => /\d/.test(w)).join();
  if (numA !== numB) return 0;
  const bate = (w, v) => w === v || (w.length === 1 && v.startsWith(w)) || (v.length === 1 && w.startsWith(v));
  const [cur, lon] = A.length <= B.length ? [A, B] : [B, A];
  const usados = new Set();
  let n = 0,
    inteiras = 0;
  cur.forEach(w => {
    const j = lon.findIndex((v, i) => !usados.has(i) && bate(w, v));
    if (j >= 0) usados.add(j), n++, w.length > 1 && lon[j].length > 1 && inteiras++;
  });
  return inteiras >= 2 ? n / lon.length : 0;
}
// pasta que agrupa os colégios de um ano: "Prévias 2026", "PRÉVIAS", "Previas"
export const ehPastaAno = nome => /^pr[ée]vias(\s+20\d\d)?$/i.test(String(nome || "").trim());
// nome do arquivo/pasta do aluno no Drive, no formato do gerador de prévias: "CEPNCP 01 - MARIA SILVA"
// (o "acharAluno" acha de volta pelo nome e pelo número do ID)
export function nomeArquivoAluno(it) {
  const nome =
    chave((it && it.nome) || "")
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/-/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "ALUNO";
  const c = lerCodigo((it && (it.codigo || it.codigoOrig)) || "");
  return (c ? `${c.sigla} ${String(c.n).padStart(2, "0")} - ` : "") + nome;
}
// a pasta "Prévias - …" do colégio do aluno (mesmo ano), entre as pastas de colégio do Drive; null se não houver
export function pastaDoColegio(colegios, it) {
  // letras dobradas não contam ("YONE" e "YONNE"); uma chave pode ser o começo da outra ("… SIQUEIRA" e "… SIQUEIRA ANDRADE")
  const simples = c => String(c || "").replace(/([A-Z])\1+/g, "$1");
  const k = simples(chaveColegio(it.escola || ""));
  const mesmo = c0 => {
    const c = simples(c0);
    return !!k && !!c && (c === k || k.startsWith(c + " ") || c.startsWith(k + " "));
  };
  const col = colegios.find(f => {
    const c = lerPastaColegio(f.name);
    return mesmo(c.chave) && (!it.ano || !c.ano || c.ano === Number(it.ano));
  });
  // sem nome igual: o colégio do mesmo ano com o nome mais parecido ("NUTHA" e "NUTA", "S. C." e "SOUZA COELHO")
  return (
    col ||
    colegios
      .map(f => ({ f, c: lerPastaColegio(f.name) }))
      .filter(x => !it.ano || !x.c.ano || x.c.ano === Number(it.ano))
      .map(x => ({ f: x.f, n: parecidoColegio(it.escola || "", x.c.chave) }))
      .filter(x => x.n >= 0.75)
      .sort((a, b) => b.n - a.n)
      .reduce((acc, x, i, arr) => (i === 0 && (arr.length < 2 || arr[1].n < x.n) ? x.f : acc), null)
  );
}
// o aluno tem prévia nessa lista (itens da pasta do colégio): a pasta das fotos separadas ou a folha
export function temFoto(itens, it) {
  return !!(
    acharAluno(
      itens.filter(f => f.mimeType === PASTA),
      it
    ) ||
    acharAluno(
      itens.filter(f => f.mimeType !== PASTA),
      it
    )
  );
}
// ---------- leitura no site ----------
// as fotos antigas: z7studio.com.br/previas/<id>.jpg
export const SITE_PREVIAS = "https://z7studio.com.br/previas";
// site = { listar(id), nome(id) }: a lista das pastas guardada no site
export function criarDrive(site, buscar = fetch) {
  const cache = {};
  async function listar(pai) {
    if (!cache[pai]) cache[pai] = (await site.listar(pai)) || [];
    return cache[pai];
  }
  const nomeDe = async id => site.nome(id) || "";
  async function baixar(id) {
    // prévia gravada direto no site (17/11/2026): o "id" já é o endereço da foto
    const r = await buscar(/^https:\/\//.test(id) ? id : `${SITE_PREVIAS}/${id}.jpg`);
    if (!r.ok) throw new Error("Não consegui baixar a foto do site (" + r.status + ").");
    return r.blob();
  }
  // pastas "Prévias - …" de cada colégio: direto na raiz ou dentro das pastas por ano ("Prévias 2026", "PREVIAS")
  async function pastasColegios(raiz) {
    const itens = (await listar(raiz)).filter(f => f.mimeType === PASTA);
    const anos = itens.filter(f => ehPastaAno(f.name));
    const dentro = (await Promise.all(anos.map(a => listar(a.id)))).flat().filter(f => f.mimeType === PASTA);
    return itens.concat(dentro).filter(f => /^Pr[ée]vias\s*-/i.test(f.name));
  }
  // folha (e as páginas dela) e fotos de uma pasta de colégio, a partir da folha e da pasta escolhidas
  async function montarFotos(itens, folha, pasta) {
    const base = folha && lerNomeAluno(folha.name);
    const folhas = base
      ? itens.filter(f => f.mimeType !== PASTA && lerNomeAluno(f.name).nome === base.nome && lerNomeAluno(f.name).cod === base.cod)
      : [];
    const fotos = pasta ? (await listar(pasta.id)).filter(f => /image\//.test(f.mimeType) || /\.(jpe?g|png)$/i.test(f.name)) : [];
    return { folhas, fotos };
  }
  // { folhas: [arquivo], fotos: [arquivo] } do aluno, ou { erro }
  // it.fotosDrive = { colegioId, colegio, folhaId, pastaId }: fotos escolhidas à mão (alunos antigos); vale antes da busca
  async function fotosDoAluno(raiz, it) {
    const fx = it && it.fotosDrive;
    if (fx && fx.colegioId && (fx.folhaId || fx.pastaId)) {
      const itens = await listar(fx.colegioId);
      const r = await montarFotos(
        itens,
        itens.find(f => f.id === fx.folhaId),
        itens.find(f => f.id === fx.pastaId)
      );
      if (r.folhas.length || r.fotos.length)
        return Object.assign({ colegio: fx.colegio || "", colegioId: fx.colegioId, escolhida: true }, r);
    }
    // a pasta do link pode ser a geral ("Z7 – Prévias PR", com uma pasta por colégio) ou já a de um colégio
    let colegios = await pastasColegios(raiz);
    if (!colegios.length) colegios = [{ id: raiz, name: await nomeDe(raiz) }];
    const col2 = pastaDoColegio(colegios, it);
    if (!col2) return { erro: `As prévias de ${it.escola || "este colégio"}${it.ano ? " (" + it.ano + ")" : ""} ainda não estão no site.` };
    const itens = await listar(col2.id);
    const pasta = acharAluno(
      itens.filter(f => f.mimeType === PASTA),
      it
    );
    const folha = acharAluno(
      itens.filter(f => f.mimeType !== PASTA),
      it
    );
    const { folhas, fotos } = await montarFotos(itens, folha, pasta);
    if (!folhas.length && !fotos.length)
      return {
        erro: `Não achei as fotos de ${it.nome} nas prévias de ${col2.name.replace(/^Pr[ée]vias\s*-\s*/i, "")}.`,
        colegioId: col2.id,
        colegio: col2.name
      };
    return { colegio: col2.name, colegioId: col2.id, folhas, fotos };
  }
  const esquecer = id => (id ? delete cache[id] : Object.keys(cache).forEach(k => delete cache[k]));
  return { listar, baixar, fotosDoAluno, pastasColegios, nomeDe, esquecer };
}
