// 👥 Quem está na foto em grupo (29/12/2026, pedido do Adriano): compara cada rosto com o de cada aluno já separado.
// Só a conta, sem tela (testada em tests/quem-esta.test.mjs).
import { parecido } from "./rostos-separar.js";

export const CERTO = 0.6;
export const DUVIDA = 0.5; // crianças diferentes chegam perto disso: daqui até CERTO o app pergunta
const FOLGA = 0.06;
const area = r => r.box.w * r.box.h;

// o rosto do aluno, tirado das fotos da pasta dele. fotos = [[rosto…]…], a primeira é a da ficha (puro)
export function moldesDoAluno(fotos) {
  const com = fotos.map(l => l.filter(r => r.emb));
  const conta = emb => com.filter(l => l.some(r => parecido(r.emb, emb) >= CERTO)).length;
  let molde = null;
  const p = [...(com[0] || [])].sort((a, b) => area(b) - area(a));
  // na foto da ficha ele está sozinho, ou é o rosto bem maior
  if (p.length && (p.length === 1 || area(p[0]) > area(p[1]) * 3)) molde = p[0].emb;
  else {
    // sem ficha: o rosto que mais aparece na pasta
    let mais = 0;
    for (const r of com.flat()) {
      const n = conta(r.emb);
      if (n > mais) (mais = n), (molde = r.emb);
    }
  }
  if (!molde) return [];
  const outros = com
    .flatMap(l => l.map(r => ({ emb: r.emb, nota: parecido(r.emb, molde) })).sort((a, b) => b.nota - a.nota)[0] || [])
    .filter(x => x.nota >= CERTO && x.nota < 0.999)
    .sort((a, b) => b.nota - a.nota)
    .slice(0, 8);
  return [molde, ...outros.map(x => x.emb)];
}

// caras = os rostos de uma foto; alunos = [{ moldes, nao }] (nao = rostos que a pessoa já disse que não são dele) → [{ k, nota, certo }], do mais certo para a dúvida (puro)
export function quemEsta(caras, alunos) {
  const maior = Math.max(0, ...caras.map(area));
  const m = new Map();
  for (const r of caras) {
    // quem passou lá no fundo não faz parte da foto
    if (!r.emb || area(r) * 6 < maior) continue;
    const l = alunos
      .map(({ moldes, nao = [] }, k) => {
        if (!moldes.length || nao.some(x => parecido(x, r.emb) >= CERTO)) return { k, nota: 0 };
        const f = parecido(moldes[0], r.emb);
        return { k, nota: Math.max(f, (f + Math.max(...moldes.map(x => parecido(x, r.emb)))) / 2) };
      })
      .sort((a, b) => b.nota - a.nota);
    if (!l.length || l[0].nota < DUVIDA) continue;
    const x = { ...l[0], box: r.box, emb: r.emb, certo: l[0].nota >= CERTO && (!l[1] || l[0].nota - l[1].nota >= FOLGA) };
    const ja = m.get(x.k);
    if (!ja || ja.nota < x.nota) m.set(x.k, x);
  }
  return [...m.values()].sort((a, b) => b.nota - a.nota);
}
// a cópia que o app faz da foto em grupo: "ANA - grupo (1).jpg" e, depois de posta na ordem da hora, "ANA (7) - grupo.jpg" (puro)
export const ehCopia = nome => /( - grupo \(\d+\)|\(\d+\) - grupo)\.[^.]+$/i.test(nome);
export const nomeDaCopia = (pasta, n, foto) => `${pasta} - grupo (${n})${(String(foto).match(/\.[^.]+$/) || [".JPG"])[0]}`;
