// Gera o resumo do Dashboard/Comissões sob demanda (lê todas as fontes, recalcula e grava em resumos/dashboard e nas
// fatias por pessoa). Usado pelo Dashboard ("Atualizar agora") e pela aba Comissões (recalcular na hora, pra a
// comissão conferida aparecer sem esperar a madrugada). Só o admin chama (as telas que usam já são só-admin).
import { lerFontes } from "./fontes-resumo.js";
import { resumir, pessoasDoResumo, fatiaDaPessoa, idResumoPessoa, compactarResumo } from "./calc.js";
import * as U from "./util.js";
import { caminho } from "./historico-alteracoes.js";
import { lerColegios, gravacoes } from "./leitura-unica.js";

// (22/12/2026) Dashboard, Comissões, Recebimentos e "Conferir" usam a mesma leitura das vendas: ela vale por 30 minutos
// neste aparelho e perde a validade quando alguém grava por aqui (as gravações passam por avisarGravacao).
// novo = true ("Atualizar agora"): lê de novo do banco.
const VALE_MS = 30 * 60000;
let guardada = null; // { quem, em, gravacoes, promessa }
export function fontesDoResumo(C, novo) {
  const g = gravacoes();
  if (!novo && guardada && guardada.quem === C.email && guardada.gravacoes === g && Date.now() - guardada.em < VALE_MS)
    return guardada.promessa;
  const { FS, db } = C;
  const ler = async (c, filtros) =>
    c === "instituicoes" && !filtros.length
      ? lerColegios(C)
      : (await FS.getDocs(FS.query(FS.collection(db, c), ...filtros.map(([a, o, v]) => FS.where(a, o, v))))).docs.map(d =>
          Object.assign({ id: d.id }, d.data())
        );
  const esta = { quem: C.email, em: Date.now(), gravacoes: g };
  esta.promessa = lerFontes(ler, U.todayStr(), Number((C.P || {}).versaoDados) || 0);
  guardada = esta;
  esta.promessa.catch(() => guardada === esta && (guardada = null));
  return esta.promessa;
}
// "Conferir": as vendas conferidas agora já entram na leitura guardada, sem ler tudo de novo.
// itens = [{ ref, patch }] · antes = gravacoes() de antes de gravar
export async function conferidosNaLeitura(itens, antes) {
  const g = guardada;
  if (!g || g.gravacoes !== antes) return;
  const f = await g.promessa.catch(() => null);
  if (!f || guardada !== g) return;
  itens.forEach(({ ref, patch }) => {
    const p = caminho(ref).split("/");
    const alvo =
      p[0] === "repasse"
        ? f.prs.find(x => x.id === p[1])
        : p[0] === "contratosColegio" && ((f.contratos.find(c => c.id === p[1]) || {}).pagamentos || []).find(x => x.id === p[3]);
    if (alvo) Object.assign(alvo, patch);
    else guardada = null; // não estava na leitura: a próxima lê do banco
  });
  if (guardada) guardada.gravacoes = gravacoes();
}

// só calcula (lê as fontes e recalcula), sem gravar: a aba Comissões usa isto para mostrar o número certo na hora,
// mesmo que a gravação do resumo falhe (rede/tamanho). Assim a comissão conferida aparece e nunca fica o aviso "Não salvou".
export async function calcularResumo(C, novo) {
  const fontes = await fontesDoResumo(C, novo);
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

export async function gerarResumo(C, novo) {
  const resumo = await calcularResumo(C, novo);
  await gravarResumo(C, resumo);
  return resumo;
}
