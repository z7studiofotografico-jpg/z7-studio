// Funil (15/12/2026): o banco grátis estourou o limite de leituras, então o Funil não escuta mais o servidor o tempo
// todo. A tela escuta a cópia do aparelho e os leads são buscados no servidor 3 vezes por dia (ou no "🔄 Atualizar").
import * as U from "./util.js";

// (15/12/2026) os horários em que o Funil busca os leads no servidor (o resto do tempo usa a cópia do aparelho)
export const HORAS_BUSCA = [7, 12, 17];
// o último horário de busca que já passou (antes das 7h, o das 17h de ontem)
export function ultimaJanela(agora = new Date()) {
  const d = new Date(agora);
  const h = HORAS_BUSCA.filter(x => x <= d.getHours()).pop();
  if (h == null) {
    d.setDate(d.getDate() - 1);
    d.setHours(HORAS_BUSCA[HORAS_BUSCA.length - 1], 0, 0, 0);
  } else d.setHours(h, 0, 0, 0);
  return d;
}
export const precisaBuscar = (ultimaIso, agora = new Date()) => !ultimaIso || new Date(ultimaIso) < ultimaJanela(agora);
export async function buscarDoServidor(C, consultas, forcar) {
  let ultima = "";
  try {
    ultima = localStorage.getItem("z7funilBusca") || "";
  } catch (_) {}
  if (!forcar && !precisaBuscar(ultima)) return;
  try {
    // getDocs vai ao servidor e atualiza a cópia do aparelho: a tela (que escuta a cópia) se atualiza sozinha
    await Promise.all(consultas.map(q => C.FS.getDocs(q)));
    try {
      localStorage.setItem("z7funilBusca", new Date().toISOString());
    } catch (_) {}
    if (forcar) U.toast("Funil atualizado ✅");
  } catch (e) {
    if (forcar) C.handleErr(e);
    else console.warn("[Z7] funil: buscar no servidor", e && e.code);
  }
}
