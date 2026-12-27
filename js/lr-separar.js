// Separar uma foto do lote (ou juntar de novo). O arquivo original nunca sai do lugar.
import * as R from "./lr-robo.js";
import { chave } from "./lr-fotos.js";

export function marcar(separadas, f, ficou, dia) {
  const antes = separadas[chave(f)] || {};
  // o Lightroom só precisa saber quando a foto sai, ou quando volta depois de ele já ter tirado
  const avisar = ficou === "fora" || (antes.ficou === "fora" && !antes.avisar);
  separadas[chave(f)] = { uuid: f.uuid, dia, ficou, ...(avisar ? { avisar } : null) };
}

// marca no Lightroom (bandeira de rejeitada) e tira a cópia pronta da EDITADA, que vai para a Lixeira
export async function avisarSeparadas(d, separadas, mostrar) {
  const l = Object.values(separadas).filter(x => x.avisar);
  if (!l.length) return;
  const t = "Separando a foto do lote…";
  mostrar(t);
  await R.escrever(d, "app-separar.txt", l.map(x => `${x.uuid}\t${x.ficou === "fora" ? -1 : 0}`).join("\n") + "\n");
  await R.pedir(d, [["SEPARAR", "app-separar.txt"]], () => mostrar(t));
  l.forEach(x => delete x.avisar);
  await R.escrever(d, "separadas.json", JSON.stringify(separadas));
}
