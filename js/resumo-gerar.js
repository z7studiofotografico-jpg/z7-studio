// Gera o resumo do Dashboard/Comissões sob demanda (lê todas as fontes, recalcula e grava em resumos/dashboard e nas
// fatias por pessoa). Usado pelo Dashboard ("Atualizar agora") e pela aba Comissões (recalcular na hora, pra a
// comissão conferida aparecer sem esperar a madrugada). Só o admin chama (as telas que usam já são só-admin).
import { lerFontes } from "./fontes-resumo.js";
import { resumir, pessoasDoResumo, fatiaDaPessoa, idResumoPessoa } from "./calc.js";
import * as U from "./util.js";

export async function gerarResumo(C) {
  const { FS, db } = C;
  const ler = async (c, filtros) =>
    (await FS.getDocs(FS.query(FS.collection(db, c), ...filtros.map(([a, o, v]) => FS.where(a, o, v))))).docs.map(d =>
      Object.assign({ id: d.id }, d.data())
    );
  const fontes = await lerFontes(ler, U.todayStr(), Number((C.P || {}).versaoDados) || 0);
  const porNome = Object.fromEntries(
    Object.entries(C.usuarios || {})
      .filter(([, u]) => u.nome)
      .map(([em, u]) => [u.nome, em])
  );
  const resumo = resumir(fontes, U.todayStr(), porNome);
  await FS.setDoc(FS.doc(db, "resumos", "dashboard"), resumo);
  const b = FS.writeBatch(db);
  pessoasDoResumo(resumo).forEach(e => b.set(FS.doc(db, "resumos", idResumoPessoa(e)), fatiaDaPessoa(resumo, e)));
  await b.commit();
  return resumo;
}
