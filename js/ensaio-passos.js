// 📷 Do ensaio até a pasta do aluno (23/12/2026, no lugar da janela "Cadastro automático"; desenho aprovado pelo
// Adriano). Quatro passos, na ordem: editar no Lightroom, separar os alunos, conferir as pastas, fotos do evento.
// Em cima, o app mostra onde a pessoa parou (alunos sem nome, pastas para criar), com um botão para continuar.
import { el, title, sheet } from "./ui.js";
import * as U from "./util.js";
import { barraDe } from "./lr-barra.js";
import { confirmar } from "./confirmar.js";
import { chaveGrupoCol } from "./fichas.js";
import { AVULSO, semCadastro } from "./so-separar.js";

const PASSOS = [
  ["editar", "Editar as fotos", "O Lightroom corrige a cor, corta e endireita.", "Editar no Lightroom"],
  ["separar", "Separar os alunos", "O app junta as fotos pelo rosto, você confirma o nome e ele cria as pastas.", "Separar"],
  ["conferir", "Conferir as pastas", "Acha foto repetida ou de outra pessoa e inclui quem faltou.", "Conferir"],
  ["evento", "Fotos do evento", "Depois da formatura, acha cada aluno nas fotos do evento.", "Reconhecer"]
];

// os alunos que ainda não têm nome, por colégio, ano e destino (puro)
export function gruposSemNome(fichas) {
  const m = new Map();
  fichas
    .filter(f => f.status === "nova" || f.status === "lida")
    .forEach(f => {
      const k = chaveGrupoCol(f.escola, f.ano, f.colNome) + "|" + (f.colNome || "repasse");
      if (!m.has(k)) m.set(k, { escola: f.escola, ano: f.ano, instId: f.instId || "", colNome: f.colNome || "repasse", fichas: [] });
      m.get(k).fichas.push(f);
    });
  return [...m.values()].map(g => {
    const n = g.fichas.map(f => f.n).filter(Boolean);
    const total = Math.max(0, ...g.fichas.map(f => f.total || 0));
    return { ...g, proximo: n.length ? Math.min(...n) : 0, total };
  });
}

export function abrirEnsaio(C) {
  const abrir = (arq, fn) => () => import(arq).then(fn).catch(e => C.handleErr(e));
  sheet(
    "📷 Do ensaio até a pasta do aluno",
    (p, close) => {
      p.classList.add("cad", "ens");
      p.append(el("p", "hint", "Quatro passos, na ordem. O app mostra onde você parou."));
      const avisos = el("div", "ens-avisos");
      avisos.setAttribute("aria-live", "polite");
      const barra = barraDe();
      const nomear = g => abrir("./nomear-alunos.js", m => m.abrirNomear(C, g, montar))();
      let grupos = [];
      const acao = {
        editar: abrir("./editar-lightroom.js", m =>
          m.abrirEditarLightroom(ja =>
            import("./separar-alunos.js").then(s => s.abrirSepararAlunos(C, nomear, ja, montar)).catch(e => C.handleErr(e))
          )
        ),
        separar: abrir("./separar-alunos.js", m => m.abrirSepararAlunos(C, nomear, null, montar)),
        conferir: abrir("./conferir-pastas.js", m =>
          m.abrirConferirPastas(C, f => {
            const g = grupos.find(x => x.fichas.some(y => y.id === f.id));
            if (g) nomear(g);
          })
        ),
        evento: abrir("./reconhecimento-rosto.js", m => m.abrirReconhecimento(C))
      };
      const grade = el("div", "ens-passos");
      const bts = {};
      PASSOS.forEach(([k, nome, txt, bt], i) => {
        const c = el("div", "ens-passo");
        const im = el("img");
        im.src = `icons/passos/${k}.svg`;
        im.alt = "";
        const t = el("div", "ens-tx");
        const h = el("b");
        h.append(el("span", "ens-n", String(i + 1)), nome);
        bts[k] = U.mkBtn(bt, "", acao[k]);
        t.append(h, el("p", null, txt), bts[k]);
        c.append(im, t);
        grade.append(c);
      });
      const pe = el("div", "ens-pe");
      const l1 = el("div");
      l1.append(
        el("span", null, "Só para colégio com aluguel de becas:"),
        U.mkBtn(
          "Enviar fichas do aluguel",
          "btn-sm",
          abrir("./fichas-aluguel.js", m => m.enviarFichasAluguel(C, montar))
        )
      );
      pe.append(l1);
      p.append(barra.no, avisos, grade, pe, U.mkBtn("Fechar", "", close));

      function aviso(tit, sub, bt, fn, ...outros) {
        const a = el("div", "ens-aviso");
        const t = el("div");
        t.append(el("b", null, tit), el("span", null, sub));
        a.append(t, ...outros, U.mkBtn(bt, "btn-primary", fn));
        avisos.append(a);
      }
      // o aviso sai só quando a pessoa quer: apaga as anotações, nunca as fotos nem os alunos cadastrados
      const tirar = (col, itens, avulso, txt) =>
        U.mkBtn("Tirar aviso", "", async ev => {
          const bt = ev.currentTarget;
          if (!(await confirmar("Tirar este aviso?", txt, { sim: "Tirar", nao: "Deixar" }))) return;
          bt.disabled = true;
          const { FS, db } = avulso ? semCadastro(C) : C;
          try {
            for (const x of itens) await FS.deleteDoc(FS.doc(db, col, x.id));
            U.toast("Aviso tirado. As fotos continuam na pasta.");
          } catch (e) {
            C.handleErr(e);
          }
          await montar();
        });
      async function montar() {
        const { FS, db } = C;
        let pastas;
        try {
          const { pastasACriar } = await import("./fichas-separar.js");
          // os trabalhos "só separar" ficam neste computador; se não abrir, os do app aparecem do mesmo jeito
          const L = semCadastro(C);
          const [s, l, s2, l2] = await Promise.all([
            FS.getDocs(FS.collection(db, "fichas")),
            pastasACriar(C),
            L.FS.getDocs(L.FS.collection(null, "fichas")).catch(() => ({ docs: [] })),
            pastasACriar(L).catch(() => [])
          ]);
          grupos = gruposSemNome([...s.docs, ...s2.docs].map(d => ({ id: d.id, ...d.data() })));
          pastas = [...l, ...l2];
        } catch (e) {
          return C.handleErr(e);
        }
        avisos.replaceChildren();
        const colegio = x => title(x.escola) + (x.ano && x.ano !== new Date().getFullYear() ? ` ${x.ano}` : "");
        grupos.forEach(g => {
          const n = g.fichas.length;
          aviso(
            `${colegio(g)}: falta dar nome a ${n} ${g.colNome === AVULSO ? "pessoa" : "aluno"}${n > 1 ? "s" : ""}`,
            g.proximo && g.total
              ? `Passo 2, parou ${g.colNome === AVULSO ? "na pessoa" : "no aluno"} ${g.proximo} de ${g.total}`
              : g.colNome === "alugueis"
                ? "Aluguel de becas"
                : "Passo 2",
            "Continuar",
            () => nomear(g),
            tirar(
              "fichas",
              g.fichas,
              g.colNome === AVULSO,
              `O app esquece ${n > 1 ? `as ${n} pessoas` : "a pessoa"} sem nome deste trabalho. Nenhuma foto é apagada. Para dar os nomes depois, é só separar a pasta de novo.`
            )
          );
        });
        const porColegio = new Map();
        pastas.forEach(x => {
          const k = [x.escola, x.ano, x.origem].join("|");
          (porColegio.get(k) || porColegio.set(k, []).get(k)).push(x);
        });
        porColegio.forEach(l => {
          const n = l.length,
            x = l[0];
          aviso(
            `${colegio(x)}: falta criar ${n} pasta${n > 1 ? "s" : ""}${x.colNome === AVULSO ? "" : " de aluno"}`,
            "Os nomes já estão confirmados",
            "Criar as pastas",
            () =>
              import("./fichas-separar.js")
                .then(m =>
                  m.criarPastas(
                    x.colNome === AVULSO ? semCadastro(C) : C,
                    montar,
                    (k, t) => barra.mostrar(`Criando a pasta ${k} de ${t}`, k - 1, t),
                    y => l.some(z => z.id === y.id)
                  )
                )
                .catch(e => C.handleErr(e))
                .finally(() => barra.esconder()),
            // antes de criar ainda dá para corrigir um nome
            ...(x.colNome === AVULSO
              ? [
                  U.mkBtn("Conferir os nomes", "", () =>
                    nomear({ escola: x.escola, ano: Number(x.ano) || 0, instId: "", colNome: AVULSO, fichas: [], origens: [x.origem] })
                  ),
                  tirar("pastasFotos", l, true, "O app esquece os nomes já dados e não cria essas pastas. Nenhuma foto é apagada.")
                ]
              : [])
          );
        });
        // sem nada parado, o destaque é do passo 1; com aluno sem nome, é do aviso de cima
        bts.editar.classList.toggle("btn-primary", !avisos.childElementCount);
      }
      montar();
    },
    { div: true, wide: true }
  );
}
