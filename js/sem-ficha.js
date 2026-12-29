// 👀 Quem ficou sem ficha (29/12/2026, pedido do Adriano): depois do último aluno com ficha, os outros grupos de fotos
// aparecem juntos numa tela só. Quase sempre são parentes, professores e a turma. Quem for aluno, um toque dá o nome.
import { el } from "./ui.js";
import * as U from "./util.js";
import { nitida } from "./fotos-pessoa.js";
import { fotosDe, semPerguntar } from "./achar-ficha.js";

export const temFicha = f => !!(f.arquivo || (f.fichas || []).length);

// os grupos que ainda faltam, se já é hora de mostrar: há alunos com ficha e nenhum deles falta (puro)
export function soSobrouSemFicha(faltam, houveFicha, eAluno) {
  return houveFicha && faltam.length > 0 && !faltam.some(eAluno) ? faltam : [];
}

export function telaSemFicha(C, { faltam, prontos, avulso, abrir, terminar, voltar }) {
  const no = el("div", "sf");
  const q = faltam.length;
  no.append(
    el(
      "h3",
      null,
      prontos
        ? `✅ ${prontos} ${prontos > 1 ? "alunos com ficha já têm" : "aluno com ficha já tem"} nome`
        : "✅ Os alunos com ficha já têm nome"
    ),
    el(
      "p",
      null,
      `${q > 1 ? `Sobraram ${q} grupos` : "Sobrou 1 grupo"} de fotos sem ficha. Quase sempre são parentes, professores ou a turma.`
    ),
    el("p", "hint", "Algum é aluno? Toque na foto e dê o nome. Se não, aperte o botão vermelho.")
  );
  const grade = el("div", "af-nomes sf-grade");
  const quadros = faltam.map(f => {
    const b = el("button", "faltou-foto");
    b.type = "button";
    const im = el("img");
    im.alt = "Grupo de fotos sem ficha";
    im.src = (f.minis || []).find(Boolean) || f.rosto || "";
    b.append(im, el("b", null, `${f.fotos.length} foto${f.fotos.length > 1 ? "s" : ""}`));
    b.onclick = () => abrir(f);
    grade.append(b);
    return [f, im];
  });
  const linha = el("div", "na-linha");
  const fim = U.mkBtn("Nenhum é aluno, terminar", "btn-primary", () => {
    fim.disabled = true;
    terminar().catch(e => ((fim.disabled = false), C.handleErr(e)));
  });
  linha.append(U.mkBtn("← Voltar", "", voltar), fim);
  no.append(grade, el("p", "hint", avulso ? "As fotos deles continuam na pasta EDITADA." : "As fotos deles continuam na pasta."), linha);
  // a miniatura guardada é pequena: troca pela foto da pasta, uma por vez
  void (async () => {
    for (const [f, im] of quadros) {
      if (!(await semPerguntar(f))) return;
      const x = ((await fotosDe(f)) || []).find(y => y.nome === f.fotos[0]);
      if (!no.isConnected) return;
      const src = x && (await nitida(x.h).catch(() => ""));
      if (src) im.src = src;
    }
  })().catch(e => console.warn("[Z7] sem ficha", e));
  return no;
}
