// As contas da Central de Entregas e o "Já entregue" (24/12/2026, pedido do Adriano): quando a pessoa já recebeu as
// fotos de outro jeito, o admin marca à mão e ela sai de "Aguardando baixar". O link do cliente continua valendo até
// o prazo. No ensaio a Agenda vira Entregue (entrega-sync.js); a venda do PR e da Formatura não muda, porque o kit
// impresso ainda pode estar na fila de Impressões.
import * as U from "./util.js";
import { api } from "./entrega-site.js";

// baixou, disse que recebeu ou foi marcada à mão
export const saiuDaEspera = h => !!(h.baixouTudoEm || h.recebidoEm || h.entregueEm);
// marcada à mão, sem o cliente ter baixado
export const naMao = h => !!(h.entregueEm && !h.baixouTudoEm && !h.recebidoEm);
// marca (ou desfaz) no site; muda a própria entrega da lista para a tela não precisar buscar tudo de novo
export async function marcarEntregue(C, h, sim) {
  const r = await api(C, { acao: sim ? "entregue" : "naoEntregue", codigo: h.codigo });
  h.entregueEm = (r.relatorio && r.relatorio.entregueEm) || "";
}
// as entregas do site separadas nas abas
export function separarSite(lista, dia) {
  const lim = U.addDays(3);
  const ab = { site: [], lembrar: [], entregues: [] };
  (lista || []).forEach(h => {
    if (saiuDaEspera(h) || h.apagadaEm) ab.entregues.push(h);
    else {
      ab.site.push(h);
      if (h.expira <= lim && h.expira >= dia) ab.lembrar.push(h);
    }
  });
  return ab;
}
// o resumo do relatório num período (puro)
export function contarPeriodo(lista, de, ate) {
  const no = (lista || []).filter(h => {
    const d = String(h.criada || "").slice(0, 10);
    return d >= de && d <= ate;
  });
  const r = {
    enviadas: no.length,
    baixaram: 0,
    naMao: 0,
    pendentes: 0,
    perdidas: 0,
    fotosExtras: 0,
    valorExtras: 0,
    pix: 0,
    cartao: 0,
    lista: no
  };
  no.forEach(h => {
    if (h.baixouTudoEm || h.recebidoEm) r.baixaram++;
    else if (h.entregueEm) r.naMao++;
    else if (h.apagadaEm) r.perdidas++;
    else r.pendentes++;
    (h.compras || []).forEach(c => {
      r.fotosExtras += (c.fotos || []).length;
      r.valorExtras += (c.valor || 0) / 100;
      if (c.forma === "pix") r.pix += (c.valor || 0) / 100;
      else r.cartao += (c.valor || 0) / 100;
    });
  });
  return r;
}
