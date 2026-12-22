// PR · aba Provável venda (24/11/2026): uma agenda pela data e hora do retorno marcado (📅 Data de retorno),
// o mais perto primeiro, separada por dia (atrasados, hoje, próximos). Quem ainda não tem o retorno marcado fica no
// topo, para o representante marcar.
import { el } from "./ui.js";
import * as U from "./util.js";

const quandoAntigo = it => (it.retorno && it.retorno.data && it.retorno.hora ? `${it.retorno.data}T${it.retorno.hora}` : "");

// (28/11/2026) a mesma agenda serve ao Retorno marcado (pela data do retorno) e à Provável venda (pelo dia
// previsto do pagamento): o = { quando(it) → "AAAA-MM-DD…", sem: título de quem não tem data }
export const quandoRetorno = it => (it.followup ? `${it.followup}T${(it.retorno && it.retorno.hora) || "00:00"}` : "");
export const quandoPagar = it => (it.previsto && it.previsto.data) || "";
export function renderProvavel(list, arr, linha, ordem, o = {}) {
  const quando = o.quando || quandoAntigo;
  arr.sort((a, b) => (quando(a) || "0").localeCompare(quando(b) || "0") || ordem(a, b));
  const hoje = U.todayStr();
  const grp = it => {
    const q = quando(it);
    if (!q) return o.sem || "⚠️ Sem data de retorno: toque no aluno e marque o dia e a hora";
    const d = q.slice(0, 10);
    const dia = `${U.fmtDiaMes(d)}/${d.slice(0, 4)}`;
    return d < hoje ? `🔴 Atrasados · ${dia}` : d === hoje ? `📅 Hoje · ${dia}` : `📅 ${dia}`;
  };
  let last = null;
  arr.forEach(it => {
    const g = grp(it);
    if (g !== last) {
      const h = el("h3", "grp", g);
      h.style.gridColumn = "1/-1";
      list.append(h);
      last = g;
    }
    list.append(linha(it));
  });
}
