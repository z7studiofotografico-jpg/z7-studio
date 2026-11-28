// Mensagens com variações (28/11/2026): o mesmo texto para muita gente parece robô e o WhatsApp bloqueia.
// No texto, {Oi|Olá|Oi, tudo bem} = uma das opções. A escolha é fixa por aluno e contato (a mesma pessoa vê sempre
// a mesma versão; mãe e pai podem receber versões diferentes). {oi}, {aluno}… (sem a barra) não são variações.
export function semente(s) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function girar(texto, chave) {
  let n = 0;
  return String(texto || "").replace(/\{([^{}]*\|[^{}]*)\}/g, (m, corpo) => {
    const op = corpo.split("|");
    return op[semente(chave + "#" + n++) % op.length];
  });
}
// quantas versões diferentes o texto tem (para mostrar na tela de editar)
export const versoes = texto =>
  (String(texto || "").match(/\{([^{}]*\|[^{}]*)\}/g) || []).reduce((a, m) => a * m.slice(1, -1).split("|").length, 1);
