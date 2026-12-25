// As fichas dos alunos (12/11/2026; desde 23/12/2026 sem a leitura do Claude): a foto da ficha fica numa área fechada
// (coleção "fichas", só o admin) até a equipe confirmar o nome do aluno em nomear-alunos.js; aí a ficha é apagada.
// Aqui ficam só as contas e a gravação; a janela é ensaio-passos.js.
import * as U from "./util.js";
import { title } from "./ui.js";
import { lerCodigo, fmtCodigo } from "./aluno-id.js";

export const CAMPOS = [
  ["numero", "Nº da ficha"],
  ["turma", "Turma"],
  ["nome", "Aluno"],
  ["nasc", "Nascimento"],
  ["celAluno", "Celular do aluno"],
  ["mae", "Mãe"],
  ["celMae", "Celular da mãe"],
  ["pai", "Pai"],
  ["celPai", "Celular do pai"],
  ["rua", "Endereço"],
  ["numeroCasa", "Nº"],
  ["bairro", "Bairro"],
  ["cidade", "Cidade"],
  ["cep", "CEP"],
  ["email", "E-mail"]
];
const LADO = 1600; // tamanho em que a letra da ficha dá para ler (testado em 12/11/2026)

// a tela de conferência, em linhas de 6 colunas: [campo, largura]
export const ORDEM_CONF = [
  ["numero", 2],
  ["turma", 2],
  ["nasc", 2],
  ["nome", 4],
  ["celAluno", 2],
  ["mae", 4],
  ["celMae", 2],
  ["pai", 4],
  ["celPai", 2],
  ["rua", 6],
  ["numeroCasa", 1],
  ["bairro", 3],
  ["cidade", 2],
  ["cep", 2],
  ["email", 4]
];
export const chaveGrupo = (escola, ano) => U.chave(escola).replace(/[^A-Z0-9]+/g, "-") + "_" + (ano || "");
// o grupo da tela (e o pedido de leitura): o Aluguel de becas fica separado do PR e da Formatura do mesmo colégio
export const chaveGrupoCol = (escola, ano, colNome) => chaveGrupo(escola, ano) + (colNome === "alugueis" ? "_ALU" : "");
export const idFicha = (escola, ano, pasta) => (chaveGrupo(escola, ano) + "_" + U.chave(pasta).replace(/[^A-Z0-9]+/g, "-")).slice(0, 140);

// ---------- 1. Prévias de um colégio: guarda a foto da ficha ----------
// A ficha ocupa só um pedaço da foto (o aluno segura o papel na frente do corpo): o app acha o papel branco e guarda
// só ele, em alta resolução (12/11/2026: guardando a foto inteira em 1600 px, os telefones ficavam ilegíveis).
// data = pixels RGBA de uma miniatura w × h; devolve a caixa do papel (em pixels da miniatura) ou null
export function acharPapel(data, w, h) {
  const branco = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2];
    const mn = Math.min(r, g, b),
      mx = Math.max(r, g, b);
    branco[i] = mn > 150 && mx - mn < 45 ? 1 : 0;
  }
  const visto = new Uint8Array(w * h);
  let melhor = null;
  for (let s0 = 0; s0 < w * h; s0++) {
    if (!branco[s0] || visto[s0]) continue;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      n = 0;
    const pilha = [s0];
    visto[s0] = 1;
    while (pilha.length) {
      const p = pilha.pop();
      n++;
      const x = p % w,
        y = (p / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < w * h && branco[q] && !visto[q]) {
          visto[q] = 1;
          pilha.push(q);
        }
    }
    const bw = x1 - x0 + 1,
      bh = y1 - y0 + 1,
      cheio = n / (bw * bh),
      prop = bh / bw;
    // papel: grande, quase todo branco (a renda da beca é branca mas vazada) e em pé
    // (20/11/2026: 0.55 em vez de 0.6 — o papel inclinado na mão ficava de fora; testado em 60 fotos do Manoel Gomes:
    // as 20 fichas achadas e nenhuma foto de beca confundida)
    if (n < w * h * 0.02 || cheio < 0.55 || prop < 0.9 || prop > 2.2) continue;
    // tem que ter escrita dentro (a luz clara do fundo é branca e lisa)
    let escuro = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = (y * w + x) * 4;
        if (Math.max(data[i], data[i + 1], data[i + 2]) < 110) escuro++;
      }
    if (escuro / (bw * bh) < 0.005) continue;
    if (!melhor || n * cheio > melhor.nota) melhor = { x0, y0, x1, y1, nota: n * cheio };
  }
  return melhor;
}
// ordem para procurar a ficha: o arquivo sem número, depois (1), (2)… ou _1, _2…
export function ordemFicha(nomes) {
  const num = n => {
    const m = String(n).match(/(?:\((\d+)\)|_(\d+))\s*\.[a-z]+$/i);
    return m ? Number(m[1] || m[2]) : 0;
  };
  return nomes
    .map((n, i) => [n, i])
    .sort((a, b) => num(a[0]) - num(b[0]) || a[1] - b[1])
    .map(x => x[1]);
}
async function abrirImagem(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
const paraTexto = c => {
  // o documento do Firebase cabe até 1 MB: baixa a qualidade se precisar
  for (const q of [0.85, 0.75, 0.6]) {
    const d = c.toDataURL("image/jpeg", q);
    if (d.length < 900000) return d;
  }
  return c.toDataURL("image/jpeg", 0.5);
};
// { img (dataURL), achou } da foto: só o papel (com margem), até 1800 px; sem papel, a foto inteira em 1600 px
export async function fotoDaFicha(file) {
  const img = await abrirImagem(file);
  const W = 200,
    H = Math.round((img.height * W) / img.width);
  const mini = document.createElement("canvas");
  mini.width = W;
  mini.height = H;
  const mx = mini.getContext("2d", { willReadFrequently: true });
  mx.drawImage(img, 0, 0, W, H);
  const p = acharPapel(mx.getImageData(0, 0, W, H).data, W, H);
  const k = img.width / W;
  const box = p
    ? (() => {
        const m = 0.04 * Math.max(p.x1 - p.x0, p.y1 - p.y0);
        const x0 = Math.max(0, (p.x0 - m) * k),
          y0 = Math.max(0, (p.y0 - m) * k);
        return [x0, y0, Math.min(img.width, (p.x1 + 1 + m) * k) - x0, Math.min(img.height, (p.y1 + 1 + m) * k) - y0];
      })()
    : [0, 0, img.width, img.height];
  const lado = p ? 1800 : LADO;
  const r = Math.min(1, lado / Math.max(box[2], box[3]));
  const c = document.createElement("canvas");
  c.width = Math.round(box[2] * r);
  c.height = Math.round(box[3] * r);
  c.getContext("2d").drawImage(img, box[0], box[1], box[2], box[3], 0, 0, c.width, c.height);
  return { img: paraTexto(c), achou: !!p };
}
// o aluno já está no app: a ficha não precisa ser guardada, só não pode ir para a prévia (tem telefone e endereço).
// Devolve as fotos com a ficha entre as 3 primeiras; se o app não achar o papel, a 1ª (como sempre foi)
export async function fotosComFicha(arquivos, ler = fotoDaFicha) {
  const ordem = ordemFicha(arquivos.map(h => h.name)).slice(0, 3);
  const com = [];
  for (const i of ordem) if ((await ler(await arquivos[i].getFile())).achou) com.push(arquivos[i]);
  return com.length ? com : [arquivos[ordem[0]]];
}
// guarda a ficha do aluno: procura o papel nas 3 primeiras fotos (pela ordem dos nomes); devolve o arquivo usado
export async function guardarFicha(C, { escola, ano, colNome, pasta, arquivos }) {
  const { FS, db } = C;
  const ordem = ordemFicha(arquivos.map(h => h.name)).slice(0, 3);
  let escolhida = null,
    foto = null;
  for (const i of ordem) {
    const f = await fotoDaFicha(await arquivos[i].getFile());
    if (f.achou || !foto) {
      escolhida = arquivos[i];
      foto = f;
    }
    if (f.achou) break;
  }
  await FS.setDoc(FS.doc(db, "fichas", idFicha(escola, ano, pasta)), {
    escola,
    ano: Number(ano) || null,
    colNome,
    pasta,
    arquivo: escolhida.name,
    img: foto.img,
    semPapel: !foto.achou,
    status: "nova",
    criadoEm: new Date().toISOString(),
    por: C.me || ""
  });
  return escolhida;
}

// ---------- 3. Número do ID: o da ficha, ou o menor livre a partir do 1 ----------
export function menorLivre(usados) {
  let n = 1;
  while (usados.has(n)) n++;
  return n;
}
// só dígitos (o U.digits põe o 55 do WhatsApp na frente)
const so = t => String(t || "").replace(/\D/g, "");
// o número do aluno no quadro "Nº identificação"; se lá estiver o colégio ("CIEP 433"), não é o número do aluno
export const soNumero = t => {
  const x = String(t || "")
    .replace(/^\s*n[º°o.]?\s*/i, "")
    .trim();
  if (!/^\d{1,4}$/.test(x)) return null;
  const n = Number(x);
  return n > 0 ? n : null;
};
// telefone da ficha: só dígitos, DDD 21 quando vier sem
export function telDaFicha(t) {
  let d = so(t);
  if (d.length === 8 || d.length === 9) d = "21" + d;
  return d.length === 10 || d.length === 11 ? d : "";
}
export function contatosDaFicha(l) {
  return [
    ["Formando", l.nome, l.celAluno],
    ["Mãe", l.mae, l.celMae],
    ["Pai", l.pai, l.celPai]
  ]
    .map(([tipo, nome, tel]) => ({ tipo, nome: String(nome || "").trim(), tel: telDaFicha(tel) }))
    .filter(c => c.tel);
}

// ---------- 4. Confirmar o aluno (a tela é nomear-alunos.js) ----------
// "26 -CIEP433- 002 - NATALY BRENDA" → { num: 2, nome: "NATALY BRENDA" }
export function dadosDaPasta(pasta) {
  const m = String(pasta || "").match(/-\s*(\d{1,4})\s*-\s*(.+)$/);
  return m ? { num: Number(m[1]), nome: m[2].trim() } : { num: null, nome: "" };
}
const LIGA = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);
const palavras = n =>
  U.chave(n)
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !LIGA.has(w));
const contem = (maior, menor) => {
  const m = new Set(palavras(maior)),
    p = palavras(menor);
  return p.length > 0 && p.every(w => m.has(w));
};
// candidatos na venda antecipada pelo NOME (o número da ficha é diferente entre as coleções formandos e
// formaturaAlunos). Retorna todos os que batem: 1 = reaproveita; vários (nome igual) = o usuário escolhe à mão.
export function candidatosPorNome(lista, f, lido) {
  const dp = dadosDaPasta(f.pasta);
  const alvo = (lido && lido.nome) || dp.nome || "";
  if (!alvo && !dp.nome) return [];
  const exato = lista.filter(
    x =>
      (dp.nome && (x.nomeBusca === U.chave(dp.nome) || U.chave(x.nome || "") === U.chave(dp.nome))) ||
      (alvo && U.chave(x.nome || "") === U.chave(alvo))
  );
  if (exato.length) return [...new Set(exato)];
  const dentro = lista.filter(x => (alvo && contem(alvo, x.nome)) || (dp.nome && contem(x.nome, dp.nome)));
  return [...new Set(dentro)];
}
// resumo para conferir um candidato da antecipada (mãe, pai e endereço) — ajuda quando há nomes iguais
export function resumoAntecipado(a) {
  const acha = t => (a.contatos || []).find(x => x && x.tipo === t);
  const mae = acha("Mãe"),
    pai = acha("Pai");
  const e = a.endereco || {};
  const end = [title(e.rua || ""), e.numero, title(e.bairro || ""), title(e.cidade || "")].filter(Boolean).join(", ");
  const p = [];
  if (mae && mae.nome) p.push("Mãe: " + title(mae.nome));
  if (pai && pai.nome) p.push("Pai: " + title(pai.nome));
  if (end) p.push(end);
  return p.join(" · ");
}

// o aluno que já está no app: pelo nome da pasta (como ele foi cadastrado), pelo nome curto dentro do nome da
// ficha ("NATALY BRENDA" ⊂ "Nataly Brenda A. da Silva"), pelo número da pasta com o mesmo primeiro nome, ou pelo nº da ficha
export function acharExistente(existentes, f, lido) {
  const dp = dadosDaPasta(f.pasta);
  const n1 = palavras(lido.nome)[0];
  const porPasta = dp.nome && existentes.find(x => x.nomeBusca === U.chave(dp.nome));
  if (porPasta) return porPasta;
  const dentro = existentes.filter(x => contem(lido.nome, x.nome) || (dp.nome && contem(dp.nome, x.nome) && contem(x.nome, dp.nome)));
  if (dentro.length === 1) return dentro[0];
  const porNumPasta = dp.num && existentes.find(x => (lerCodigo(x.codigo || "") || {}).n === dp.num && palavras(x.nome)[0] === n1);
  if (porNumPasta) return porNumPasta;
  const nFicha = soNumero(lido.numero);
  return (nFicha && existentes.find(x => (lerCodigo(x.codigo || "") || {}).n === nFicha)) || null;
}

// o número do ID: o do cadastro que já existe, o da ficha (se ninguém usa) ou o menor livre
export function numeroDoAluno(achado, nFicha, usados) {
  const c = achado && lerCodigo(achado.codigo || "");
  return c ? c.n : nFicha && !usados.has(nFicha) ? nFicha : menorLivre(usados);
}
// grava o aluno (junta com o que já existe pelo ID ou pelo nome) e apaga a foto da ficha
// achado: o aluno escolhido na tela; null = é aluno novo mesmo; sem dizer nada, o app procura pelo nome e pelo número
export async function confirmar(C, { f, lido, colNome, existentes, usados, sigla, achado = acharExistente(existentes, f, lido) }) {
  const { FS, db } = C;
  if (!lido.nome) throw Object.assign(new Error("Falta o nome do aluno."), { aviso: true });
  const nFicha = soNumero(lido.numero);
  const n = numeroDoAluno(achado, nFicha, usados);
  usados.add(n);
  const codigo = (achado && achado.codigo) || fmtCodigo(Number(f.ano), sigla, n);
  const contatos = contatosDaFicha(lido);
  const endereco = { rua: lido.rua, numero: lido.numeroCasa, bairro: lido.bairro, cidade: lido.cidade, cep: so(lido.cep) };
  const agora = new Date().toISOString();
  const { indexarFones } = await import("./pedidos.js");
  let novo = false;
  if (achado) {
    const tels = new Set((achado.contatos || []).map(c => so(c.tel)));
    const juntos = [...(achado.contatos || []), ...contatos.filter(c => !tels.has(c.tel))];
    const patch = {
      contatos: juntos,
      telefones: [...new Set(juntos.map(c => so(c.tel)).filter(Boolean))],
      codigo,
      atualizadoEm: agora,
      fichaLidaEm: agora
    };
    if (lido.turma) patch.turma = lido.turma;
    // o nome completo da ficha no lugar do curto ("NATALY BRENDA" → "NATALY BRENDA A. DA SILVA")
    if (contem(lido.nome, achado.nome) && palavras(lido.nome).length > palavras(achado.nome).length) {
      patch.nome = lido.nome.toUpperCase();
      patch.nomeBusca = U.chave(lido.nome);
    }
    if (lido.nasc) patch.nascimento = lido.nasc;
    if (lido.email) patch.email = lido.email.toLowerCase();
    const temEnd = Object.values(endereco).some(Boolean);
    if (temEnd)
      patch.endereco = Object.assign({}, achado.endereco || {}, Object.fromEntries(Object.entries(endereco).filter(([, v]) => v)));
    if (achado.etapa === "INCOMPLETO" && juntos.length) patch.etapa = "NA FILA";
    const ref = FS.doc(db, colNome, achado.id);
    await FS.runTransaction(db, async tx => {
      tx.update(ref, patch);
      if (colNome === "repasse") indexarFones(FS, db, tx, achado.id, { ...achado, ...patch });
    });
    Object.assign(achado, patch);
  } else {
    novo = true;
    const { docId } = await import("./repasse-dados.js");
    const { codigoBusca } = await import("./aluno-id.js");
    const ano = Number(f.ano);
    const doc = {
      nome: lido.nome.toUpperCase(),
      nomeBusca: U.chave(lido.nome),
      escola: f.escola,
      ano,
      codigo,
      codigoBusca: codigoBusca(codigo),
      turma: lido.turma || "",
      nascimento: lido.nasc || "",
      email: (lido.email || "").toLowerCase(),
      contatos,
      telefones: contatos.map(c => c.tel),
      endereco,
      obs: "",
      etapa: contatos.length ? "NA FILA" : "INCOMPLETO",
      followup: null,
      tentativas: 0,
      tentInteresse: 0,
      resp: "",
      respEmail: "",
      ...(colNome === "formaturaAlunos" ? { seg: ano >= new Date().getFullYear() ? "lf" : "rep" } : {}),
      ...(colNome === "repasse" && f.vendaComo === "paspatur" ? { vendaComo: "paspatur" } : {}), // (24/11/2026)
      manual: true,
      daFicha: true,
      incluidoPor: C.email || "",
      importadoEm: agora,
      atualizadoEm: agora,
      fichaLidaEm: agora
    };
    const ref = FS.doc(db, colNome, docId(doc, Date.now()));
    await FS.runTransaction(db, async tx => {
      tx.set(ref, doc);
      if (colNome === "repasse") indexarFones(FS, db, tx, ref.id, doc);
    });
    existentes.push({ id: ref.id, ...doc });
    if (colNome !== "alugueis") (await import("./juntar-colegio.js")).somarNaLista(C, colNome, doc.escola, doc.ano);
  }
  // 📂 fotos numa pasta só: guarda a pasta a criar do aluno (com as fotos dele)
  if (f.fotos && f.fotos.length) {
    const al = achado || existentes[existentes.length - 1];
    const { guardarPastaPendente } = await import("./fichas-separar.js");
    await guardarPastaPendente(C, f, { id: al.id, codigo, nome: al.nome });
  }
  await FS.deleteDoc(FS.doc(db, "fichas", f.id)); // a foto da ficha não é mais usada
  f.status = "confirmada";
  // colégio todo conferido: destrava
  const resta = await FS.getDocs(
    FS.query(FS.collection(db, "fichas"), FS.where("escola", "==", f.escola), FS.where("ano", "==", f.ano), FS.limit(1))
  );
  if (resta.empty) await FS.deleteDoc(FS.doc(db, "fichasPedidos", chaveGrupo(f.escola, f.ano))).catch(() => {});
  return { codigo, novo };
}
