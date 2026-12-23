// 🆔 (23/12/2026) O código do aluno nas entregas que já estão no site: o site só guarda o nome, e o código fica no
// cadastro (ensaio, PR, Formatura, Venda Antecipada). Lê cada cadastro uma vez só e guarda neste aparelho, porque o
// código não muda. h.ref = "coleção/id"; envio avulso, sem cadastro, não tem código.
const CHAVE = "z7codigosEntrega",
  COLECOES = ["ensaios", "repasse", "formaturaAlunos", "formandos"];
let mapa = null;
function ler() {
  if (mapa) return mapa;
  try {
    mapa = JSON.parse(localStorage.getItem(CHAVE)) || {};
  } catch (_) {
    mapa = {};
  }
  return mapa;
}
export const codigoDaEntrega = h => ler()[String((h && h.ref) || "")] || "";
// conhecidos = [{ id: ref, codigo }] que a tela já leu; o resto é lido agora. Devolve true se apareceu código novo.
export async function buscarCodigos(C, FS, db, entregas, conhecidos = []) {
  const m = ler();
  let novo = false;
  const por = (ref, c) => {
    if (c && m[ref] !== c) {
      m[ref] = c;
      novo = true;
    }
  };
  conhecidos.forEach(i => por(i.id, i.codigo));
  const faltam = [...new Set((entregas || []).map(h => String(h.ref || "")))].filter(r => {
    const [col, id] = r.split("/");
    return COLECOES.includes(col) && id && !m[r];
  });
  await Promise.all(
    faltam.slice(0, 60).map(async r => {
      try {
        const s = await FS.getDoc(FS.doc(db, ...r.split("/")));
        if (s.exists()) por(r, s.data().codigo);
      } catch (e) {
        console.warn("[Z7] código da entrega", r, e);
      }
    })
  );
  if (novo)
    try {
      localStorage.setItem(CHAVE, JSON.stringify(m));
    } catch (_) {}
  return novo;
}
