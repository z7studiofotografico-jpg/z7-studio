// Quem recebe as fotos (22/12/2026, pedido do Adriano): o aluno, a mãe e o pai. As fotos sobem uma vez só; cada
// pessoa tem o seu link (&q=mae, &q=pai; sem q = o aluno) com a mesma senha, e o site guarda quem abriu e quem
// baixou. Os nomes e telefones vêm dos contatos do aluno, e o que for corrigido na entrega volta para o cadastro.

export const PESSOAS = [
  ["aluno", "Aluno", "Formando"],
  ["mae", "Mãe", "Mãe"],
  ["pai", "Pai", "Pai"]
];
export const rotulo = (q, ensaio) => (q === "aluno" && ensaio ? "Cliente" : (PESSOAS.find(p => p[0] === q) || [])[1] || "");
export const soTel = t =>
  String(t || "")
    .replace(/\D/g, "")
    .replace(/^55(?=\d{10,11}$)/, "");
export const limpaEmail = e =>
  String(e || "")
    .trim()
    .toLowerCase();
export const telOk = t => /^\d{10,11}$/.test(soTel(t));
const dia = d =>
  String(d || "")
    .slice(0, 10)
    .split("-")
    .reverse()
    .slice(0, 2)
    .join("/");

// aluno, mãe e pai pelo cadastro (doc pode ser o ensaio, que só tem um telefone)
export function pessoasDoAluno(doc, nome, tel) {
  const cs = (doc && doc.contatos) || [];
  const acha = tipo => cs.find(c => c && c.tipo === tipo && soTel(c.tel)) || cs.find(c => c && c.tipo === tipo) || {};
  const r = {};
  PESSOAS.forEach(([q, , tipo]) => (r[q] = { nome: acha(tipo).nome || "", tel: soTel(acha(tipo).tel) }));
  r.aluno.nome = nome || "";
  // o e-mail de cada um (o do aluno pode estar direto no cadastro: ensaio da Agenda e formaturas importadas)
  PESSOAS.forEach(([q, , tipo]) => {
    const e = limpaEmail((cs.find(c => c && c.tipo === tipo && c.email) || {}).email || (q === "aluno" && doc && doc.email));
    if (e) r[q].email = e;
  });
  if (!r.aluno.tel) {
    // o telefone principal do cadastro pode ser o da mãe ou o do pai: aí não é do aluno
    const t = soTel(tel);
    if (t && t !== r.mae.tel && t !== r.pai.tel) r.aluno.tel = t;
    else if (!r.mae.tel && !r.pai.tel) r.aluno.tel = soTel((cs.find(c => c && soTel(c.tel)) || {}).tel);
  }
  return r;
}
// o que muda no cadastro (null = nada): só o que foi trocado na tela (antes = o que a tela mostrou). Telefone apagado aqui só tira a pessoa da entrega: o cadastro continua com ele
export function patchContatos(col, doc, antes, novas) {
  const contatos = ((doc && doc.contatos) || []).map(c => Object.assign({}, c));
  const patch = {};
  let mudou = false;
  PESSOAS.forEach(([q, , tipo]) => {
    const n = { nome: String(novas[q].nome || "").trim(), tel: soTel(novas[q].tel) };
    const a = antes[q];
    // o e-mail digitado na entrega fica no cadastro (apagado aqui, o cadastro continua com ele)
    const email = limpaEmail(novas[q].email);
    if (email && email !== limpaEmail(a.email)) {
      if (q === "aluno" && (col === "ensaios" || (doc && doc.email))) patch.email = email;
      if (q !== "aluno" || col !== "ensaios") {
        const c = contatos.find(x => x.tipo === tipo && soTel(x.tel) === soTel(a.tel)) || contatos.find(x => x.tipo === tipo);
        if (c) c.email = email;
        else contatos.push({ tipo, nome: n.nome, tel: n.tel, email });
        mudou = true;
      }
    }
    if (!n.tel || (n.tel === soTel(a.tel) && (q === "aluno" || n.nome.toLowerCase() === String(a.nome || "").toLowerCase()))) return;
    if (q === "aluno" && (col === "ensaios" || col === "formandos")) patch.tel = n.tel;
    if (q === "aluno" && col === "ensaios") return;
    const c = contatos.find(x => x.tipo === tipo && soTel(x.tel) === soTel(a.tel)) || contatos.find(x => x.tipo === tipo);
    if (c) Object.assign(c, n);
    else contatos.push(Object.assign({ tipo }, n));
    mudou = true;
    // o telefone principal do cadastro era o dessa pessoa: acompanha a troca
    if (q !== "aluno" && !patch.tel && soTel(a.tel) && doc && soTel(doc.tel) === soTel(a.tel)) patch.tel = n.tel;
  });
  if (mudou) {
    patch.contatos = contatos;
    if (doc.telefones || col === "repasse" || col === "formaturaAlunos")
      patch.telefones = [...new Set(contatos.map(c => soTel(c.tel)).filter(Boolean))];
  }
  if (!Object.keys(patch).length) return null;
  if (col !== "ensaios") patch.atualizadoEm = new Date().toISOString();
  return patch;
}
// o ✏️ Editar aluno: aqui o que está na tela é o cadastro (apagou o telefone, apaga de verdade).
// tel = o principal (o do aluno; sem ele, o da mãe ou o do pai), usado na busca e nas listas
export function contatosEditados(doc, novas) {
  const contatos = ((doc && doc.contatos) || []).map(c => Object.assign({}, c));
  PESSOAS.forEach(([q, , tipo]) => {
    const n = { nome: String(novas[q].nome || "").trim(), tel: soTel(novas[q].tel) };
    const i = contatos.findIndex(c => c.tipo === tipo && soTel(c.tel));
    const j = i >= 0 ? i : contatos.findIndex(c => c.tipo === tipo);
    if (novas[q].email !== undefined) n.email = limpaEmail(novas[q].email);
    const vazio = !n.tel && !(n.email === undefined ? (contatos[j] || {}).email : n.email) && (q === "aluno" || !n.nome);
    if (!n.email && !(contatos[j] || {}).email) delete n.email;
    if (j >= 0 && vazio) contatos.splice(j, 1);
    else if (j >= 0) Object.assign(contatos[j], n);
    else if (!vazio) contatos.push(Object.assign({ tipo }, n));
  });
  const tel = soTel(novas.aluno.tel) || soTel(novas.mae.tel) || soTel(novas.pai.tel) || soTel((contatos.find(c => soTel(c.tel)) || {}).tel);
  const r = { tel, contatos };
  if (doc && doc.telefones) r.telefones = [...new Set(contatos.map(c => soTel(c.tel)).filter(Boolean))];
  return r;
}
export async function gravarContatos(C, FS, db, col, doc, antes, novas) {
  const patch = patchContatos(col, doc, antes, novas);
  if (!patch) return false;
  await FS.updateDoc(FS.doc(db, col, doc.id), patch);
  if (col === "repasse" && patch.telefones) {
    // telefone novo entra no índice (é por ele que o app acha a família depois)
    const novos = patch.telefones.filter(t => !(doc.telefones || []).includes(t));
    if (novos.length) {
      const { indexarFones } = await import("./pedidos.js");
      const b = FS.writeBatch(db);
      indexarFones(FS, db, b, doc.id, Object.assign({}, doc, { telefones: novos, contatos: [] }));
      await b.commit().catch(e => console.warn("[Z7] índice de telefones", e));
    }
  }
  Object.assign(doc, patch);
  return true;
}

// ——— o que aconteceu com cada pessoa ———
export const pronta = p => !!(p && (p.baixouTudoEm || p.recebidoEm));
export const temPessoas = ps => !!ps && PESSOAS.some(([q]) => ps[q]);
export function statusPessoa(p) {
  if (!p) return "Sem telefone nem e-mail: fica de fora";
  const abriu = p.acessos ? `abriu ${p.acessos} ${p.acessos > 1 ? "vezes" : "vez"}` : "ainda não abriu";
  const l = [p.enviadoEm ? `enviado ${dia(p.enviadoEm)}` : "ainda não enviado"];
  if (p.lembradoEm) l.push(`mandado de novo ${dia(p.lembradoEm)}`);
  if (p.enviadoEm || p.acessos) l.push(abriu);
  if (p.baixouTudoEm) l.push(`baixou ${p.baixadas > 1 ? "as " + p.baixadas + " fotos" : "a foto"} em ${dia(p.baixouTudoEm)}`);
  else if (p.baixadas) l.push(`baixou ${p.baixadas} foto${p.baixadas > 1 ? "s" : ""}, falta o resto`);
  else if (p.acessos) l.push("ainda não baixou");
  if (p.recebidoEm) l.push(`confirmou que recebeu em ${dia(p.recebidoEm)}`);
  const t = l.join(" · ");
  return (pronta(p) ? "✅ " : p.acessos ? "👀 " : "") + t.replace(/^./, x => x.toUpperCase());
}
// a coluna do relatório: curtinho
export const situacao = p =>
  !p
    ? "—"
    : pronta(p)
      ? "Baixou " + dia(p.baixouTudoEm || p.recebidoEm)
      : p.acessos
        ? "Abriu, não baixou"
        : p.enviadoEm
          ? "Enviado " + dia(p.enviadoEm)
          : "Não enviado";
// quem lembrar: recebeu o link e não baixou (se ninguém recebeu ainda, todos)
export function faltamBaixar(h) {
  const ps = h.pessoas;
  if (!temPessoas(ps)) return [{ q: "aluno", nome: h.cliente, tel: h.tel }];
  const l = PESSOAS.filter(([q]) => ps[q] && !pronta(ps[q])).map(([q]) => Object.assign({ q }, ps[q]));
  const receberam = l.filter(p => p.enviadoEm || p.acessos);
  return receberam.length ? receberam : l;
}
