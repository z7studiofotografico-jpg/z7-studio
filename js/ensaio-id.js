// ID do ensaio: número em sequência + tipo + ano (001-EST-26), jeito escolhido pelo Adriano em 22/12/2026.
// EST = estúdio, EXT = externo, COP = corporativo. No Funil, a venda fechada ganha o ID ("Turma" e "Outro" não têm);
// na Agenda, todo ensaio marcado ganha (o da venda do Funil, quando veio de lá).
// O número segue por ano e por tipo (001-EST-26, 002-EST-26…; 001-EXT-26…) e nunca repete:
// o último número usado fica em ids/ensaio_<aa><tipo>, reservado numa transação (igual ao ID do aluno).
// O ano é o do fechamento da venda. Depois de dado, o ID não muda (nem se o serviço for corrigido).
export const TIPOS_ID = { EST: "Estúdio", EXT: "Externo", COP: "Corporativo" };
const sem = s =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
export function tipoIdEnsaio(servico) {
  const s = sem(servico);
  if (/corporativ/.test(s)) return "COP";
  if (/extern/.test(s)) return "EXT";
  if (/estudio|retrato/.test(s)) return "EST";
  return "";
}
export const fmtCodigoEnsaio = (ano, tipo, n) => `${String(n).padStart(3, "0")}-${tipo}-${String(ano).slice(-2)}`;
export function lerCodigoEnsaio(c) {
  const m = /^(\d+)-(EST|EXT|COP)-(\d{2})$/.exec(
    String(c || "")
      .toUpperCase()
      .trim()
  );
  return m ? { aa: m[3], tipo: m[2], n: Number(m[1]) } : null;
}
export const anoDoFechamento = l => Number(String((l && l.fechadoEm) || "").slice(0, 4)) || new Date().getFullYear();
// venda fechada que ainda não tem ID (e é de um tipo que tem ID)
export const precisaCodigo = l => !!l && l.etapa === "FECHADO" && !l.codigoEnsaio && !!tipoIdEnsaio(l.servico);
// maior número já usado neste ano e tipo, entre os leads e os ensaios que o aparelho tem (proteção extra do contador)
export function maiorEnsaio(ano, tipo, leads) {
  const aa = String(ano).slice(-2);
  return (leads || []).reduce((m, l) => {
    const c = lerCodigoEnsaio(l && (l.codigoEnsaio || l.codigo));
    return c && c.aa === aa && c.tipo === tipo ? Math.max(m, c.n) : m;
  }, 0);
}
// Dá o ID a uma venda fechada, numa transação só: lê o lead (se já tem ID, devolve o mesmo), sobe o contador
// e grava o ID no lead. Dois aparelhos ao mesmo tempo nunca pegam o mesmo número nem dão dois IDs ao mesmo lead.
// Sem internet a transação falha: devolve "" e o app tenta de novo depois (nunca chuta um número).
export async function darCodigoEnsaio(FS, db, leadId, leads) {
  const leadRef = FS.doc(db, "leads", leadId);
  try {
    return await FS.runTransaction(db, async tx => {
      const ls = await tx.get(leadRef);
      if (!ls.exists()) return "";
      const l = ls.data();
      if (l.codigoEnsaio) return l.codigoEnsaio;
      if (!precisaCodigo(l)) return "";
      const ano = anoDoFechamento(l),
        tipo = tipoIdEnsaio(l.servico);
      const ref = FS.doc(db, "ids", `ensaio_${String(ano).slice(-2)}${tipo}`);
      const s = await tx.get(ref);
      const n = Math.max(s.exists() ? Number(s.data().ultimo) || 0 : 0, maiorEnsaio(ano, tipo, leads)) + 1;
      const codigo = fmtCodigoEnsaio(ano, tipo, n);
      tx.set(ref, { ultimo: n });
      tx.update(leadRef, { codigoEnsaio: codigo });
      return codigo;
    });
  } catch (e) {
    console.warn("[Z7] ID do ensaio", e);
    return "";
  }
}

// ——— ensaio marcado na Agenda ———
// o tipo do ID pelo que está marcado: corporativo, externo (campo "Onde vai ser") ou estúdio
export const tipoIdAgenda = x => (/corporativ/.test(sem(x && x.tipo)) ? "COP" : x && x.local === "externo" ? "EXT" : "EST");
export const anoDoEnsaio = x => Number(String((x && x.data) || "").slice(0, 4)) || new Date().getFullYear();
export const ensaioSemCodigo = x => !!x && x.kind !== "pessoal" && !x.excluido && !!x.data && !x.codigo;
// Dá o ID ao ensaio da Agenda (só o admin grava ali). Se veio de uma venda do Funil que já tem ID, usa o mesmo; se a
// venda ainda não tem, ela fica com o deste ensaio, para a pessoa nunca ter dois. Trocou o lugar (estúdio ou externo)
// ou o tipo: ganha o número da outra sequência. Sem internet devolve "" e o app tenta de novo quando abrir a Agenda.
export async function darCodigoAgenda(FS, db, ensaioId, lista) {
  const ref = FS.doc(db, "ensaios", ensaioId);
  try {
    return await FS.runTransaction(db, async tx => {
      const s = await tx.get(ref);
      if (!s.exists()) return "";
      const x = s.data();
      if (x.kind === "pessoal") return "";
      const tipo = tipoIdAgenda(x),
        ano = anoDoEnsaio(x);
      const serve = c => (lerCodigoEnsaio(c) || {}).tipo === tipo;
      if (serve(x.codigo)) return x.codigo;
      const leadRef = x.leadId ? FS.doc(db, "leads", x.leadId) : null;
      const ls = leadRef ? await tx.get(leadRef) : null;
      const doLead = ls && ls.exists() ? ls.data().codigoEnsaio || "" : null; // null = sem venda no Funil
      if (doLead && serve(doLead)) {
        tx.update(ref, { codigo: doLead });
        return doLead;
      }
      const cont = FS.doc(db, "ids", `ensaio_${String(ano).slice(-2)}${tipo}`);
      const c = await tx.get(cont);
      const n = Math.max(c.exists() ? Number(c.data().ultimo) || 0 : 0, maiorEnsaio(ano, tipo, lista)) + 1;
      const codigo = fmtCodigoEnsaio(ano, tipo, n);
      tx.set(cont, { ultimo: n });
      tx.update(ref, { codigo });
      if (doLead !== null && (!doLead || doLead === x.codigo)) tx.update(leadRef, { codigoEnsaio: codigo });
      return codigo;
    });
  } catch (e) {
    console.warn("[Z7] ID do ensaio da Agenda", e);
    return "";
  }
}
