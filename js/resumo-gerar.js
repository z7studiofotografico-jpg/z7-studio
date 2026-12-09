// Gera o resumo do Dashboard/Comissões sob demanda (lê todas as fontes, recalcula e grava em resumos/dashboard e nas
// fatias por pessoa). Usado pelo Dashboard ("Atualizar agora") e pela aba Comissões (recalcular na hora, pra a
// comissão conferida aparecer sem esperar a madrugada). Só o admin chama (as telas que usam já são só-admin).
import { lerFontes } from "./fontes-resumo.js";
import { resumir, pessoasDoResumo, fatiaDaPessoa, idResumoPessoa, compactarResumo } from "./calc.js";
import * as U from "./util.js";

// só calcula (lê as fontes e recalcula), sem gravar: a aba Comissões usa isto para mostrar o número certo na hora,
// mesmo que a gravação do resumo falhe (rede/tamanho). Assim a comissão conferida aparece e nunca fica o aviso "Não salvou".
export async function calcularResumo(C) {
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
  return resumir(fontes, U.todayStr(), porNome);
}

// grava o resumo calculado em resumos/dashboard e nas fatias por pessoa (Dashboard e madrugada)
export async function gravarResumo(C, resumo) {
  const { FS, db } = C;
  // embrulha os itens (array dentro de array) para o Firestore aceitar; quem lê desembrulha (descompactarResumo)
  await FS.setDoc(FS.doc(db, "resumos", "dashboard"), compactarResumo(resumo));
  const b = FS.writeBatch(db);
  pessoasDoResumo(resumo).forEach(e => b.set(FS.doc(db, "resumos", idResumoPessoa(e)), compactarResumo(fatiaDaPessoa(resumo, e))));
  await b.commit();
}

export async function gerarResumo(C) {
  const resumo = await calcularResumo(C);
  await gravarResumo(C, resumo);
  return resumo;
}
