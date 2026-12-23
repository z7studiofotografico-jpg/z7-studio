// 🎓 (23/12/2026) Cadastro automático → "Artes para imprimir" (diploma, calendário e quadro da turma): a tela diploma.html aberta dentro do app, com o colégio
// e a turma do cadastro. O nome do aluno vem do sistema (pelo código da foto) e o modelo escolhido fica FIXADO no
// colégio para os próximos anos (config/diploma_<id do colégio>), até alguém fixar outro.
import { el, title, sheet } from "./ui.js";
import * as U from "./util.js";
import { lerColegios } from "./leitura-unica.js";
import { alunosDoColegio } from "./previas-lote.js";
import { acharAluno } from "./drive-fotos.js";

const so = t => U.chave(t).replace(/[^A-Z0-9]+/g, "");
// "26-ESCOLA-32- NOME (4).png" → o aluno do cadastro: primeiro pelo código, depois pelo nome (só se for um só)
export function alunoDaFoto(arquivo, alunos) {
  const n = String(arquivo || "").replace(/\.\w+$/, ""),
    limpo = so(n);
  const porCodigo = alunos.filter(a => {
    const c = so(a.codigo);
    return c.length > 3 && limpo.startsWith(c) && !/^\d/.test(limpo.slice(c.length));
  });
  if (porCodigo.length === 1) return porCodigo[0];
  const porNome = alunos.filter(a => acharAluno([{ name: n }], { nome: a.nome, codigo: a.codigo }));
  if (porNome.length === 1) return porNome[0];
  const igual = porNome.filter(a => limpo.endsWith(so(a.nome)));
  return igual.length === 1 ? igual[0] : null;
}
// PR, Formatura e Aluguel da mesma turma: cada aluno uma vez só (pelo código; sem código, pelo nome)
export function juntarAlunos(listas) {
  const m = new Map(),
    nomes = new Set();
  for (const a of listas.flat()) {
    const nome = String(a.nome || "").trim();
    if (!nome) continue;
    const cod = so(a.codigo),
      kn = so(nome);
    if ((cod && m.has(cod)) || (nomes.has(kn) && (!cod || [...m.values()].some(x => so(x.nome) === kn && !x.codigo)))) continue;
    nomes.add(kn);
    m.set(cod || "n:" + kn, { id: cod || "n:" + kn, codigo: a.codigo || "", nome: title(nome) });
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
async function alunosDaTurma(C, colegio, ano) {
  const { FS, db } = C;
  const [pr, fo, al] = await Promise.all([
    alunosDoColegio(C, "repasse", { nome: colegio.nome, ano }),
    alunosDoColegio(C, "formaturaAlunos", { nome: colegio.nome, ano }),
    FS.getDocs(FS.query(FS.collection(db, "alugueis"), FS.where("instId", "==", colegio.id), FS.where("ano", "==", ano)))
  ]);
  return juntarAlunos([pr, fo, al.docs.map(d => d.data())]);
}

// tipo (opcional) = já abre em "turma", "calendario" ou "diploma"
export async function abrirDiploma(C, tipo = "") {
  const { FS, db } = C;
  const colegios = (await lerColegios(C))
    .filter(c => c.nome && !c.juntadoEm)
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  const Y = new Date().getFullYear();
  sheet(
    "🖨️ Artes para imprimir",
    (p, close) => {
      p.classList.add("dip-janela");
      const topo = el("div", "dip-topo");
      const sC = el("select"),
        sA = el("select");
      sC.setAttribute("aria-label", "Colégio");
      sA.setAttribute("aria-label", "Turma");
      sC.append(new Option("Escolha o colégio", ""), ...colegios.map(c => new Option(title(c.nome), c.id)));
      sA.append(...[Y - 1, Y, Y + 1].map(a => new Option("Turma de " + a, a, a === Y, a === Y)));
      const diz = el("p", "hint", "Escolha o colégio: os alunos e o modelo fixado abrem sozinhos.");
      diz.setAttribute("role", "status");
      topo.append(sC, sA, U.mkBtn("Fechar", "btn-sm", close));
      const fr = el("iframe", "dip-quadro");
      fr.title = "Artes para imprimir";
      const pronta = new Promise(r => fr.addEventListener("load", r, { once: true }));
      fr.src = "diploma.html" + (tipo ? "#" + tipo : "");
      let vez = 0,
        emblemas = null; // os emblemas que a equipe enviou (lidos uma vez só)
      const refEmblemas = FS.doc(db, "config", "diploma_emblemas");
      const lerEmblemas = async () => (emblemas ??= (await FS.getDoc(refEmblemas)).data()?.emblemas || {});
      const abrir = async () => {
        const c = colegios.find(x => x.id === sC.value);
        if (!c) return;
        const eu = ++vez;
        diz.textContent = "Lendo os alunos da turma...";
        try {
          const ref = FS.doc(db, "config", "diploma_" + c.id);
          const [alunos, d, em] = await Promise.all([alunosDaTurma(C, c, Number(sA.value)), FS.getDoc(ref), lerEmblemas(), pronta]);
          if (eu !== vez) return;
          const g = (d.exists() && d.data()) || {};
          fr.contentWindow.z7Diploma({
            nome: title(c.nome),
            cidade: title(c.endereco?.cidade || ""),
            publico: c.tipo === "publico",
            alunos,
            fixos: Object.assign({}, g.fixos),
            logo: g.logo || "",
            emblemas: { ...em, ...(g.emblema && g.fixos?.diploma?.cidade ? { [g.fixos.diploma.cidade]: g.emblema } : {}) },
            fundo: g.fundo || "",
            achar: arquivo => alunoDaFoto(arquivo, alunos),
            // o logo fica no colégio; o emblema do município serve para todos os colégios de lá
            guardarLogo: async (municipio, img) => {
              const o = municipio ? { emblemas: { [municipio]: img } } : { colegio: c.nome, logo: img };
              await FS.setDoc(municipio ? refEmblemas : ref, o, { merge: true });
              if (municipio) emblemas = { ...emblemas, [municipio]: img };
            },
            guardar: (qual, modelo, img) =>
              FS.setDoc(
                ref,
                Object.assign(
                  { colegio: c.nome, fixos: { [qual]: modelo }, em: new Date().toISOString(), por: C.me || "" },
                  qual === "turma" ? { fundo: img.fundo } : {}
                ),
                { merge: true }
              )
          });
          diz.textContent = alunos.length
            ? `${alunos.length} aluno(s) do cadastro nesta turma.`
            : "Nenhum aluno desta turma no cadastro. Cadastre os alunos ou escolha outro ano.";
        } catch (e) {
          diz.textContent = "Não consegui abrir este colégio.";
          C.handleErr(e);
        }
      };
      sC.addEventListener("change", abrir);
      sA.addEventListener("change", abrir);
      p.append(topo, diz, fr);
    },
    { div: true, wide: true, fixa: true }
  );
}
