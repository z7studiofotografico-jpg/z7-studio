// 2️⃣ Separar os alunos, segunda parte (23/12/2026): "Qual é o nome deste aluno?". Um aluno por vez: o rosto e as fotos
// dele de um lado, a foto da ficha do outro, e o nome. Digitou um pedaço do nome, o app mostra quem já está cadastrado
// neste colégio (o aluno nunca fica em dobro); quem não está é cadastrado aqui. No fim, o app cria as pastas sozinho.
import { el, title, sheet, field } from "./ui.js";
import * as U from "./util.js";
import { confirmar as perguntar, escolher } from "./confirmar.js";
import { barraDe } from "./lr-barra.js";
import { lerCodigo } from "./aluno-id.js";
import { siglaDoColegio } from "./cadastro-regras.js";
import { CAMPOS, ORDEM_CONF, acharExistente, resumoAntecipado, dadosDaPasta, confirmar, fotoDaFicha, idFicha } from "./fichas.js";
import { esquecerPasta, lugarDaFicha, nomesDados } from "./achar-ficha.js";
import { fotosDaPessoa, tirarFoto, voltarFoto } from "./fotos-pessoa.js";
import { soSobrouSemFicha, telaSemFicha, temFicha } from "./sem-ficha.js";
import { AVULSO, anotarPessoa, jaVistas, desfazerNome, mudarFicha, mudarFoto, semCadastro, semPasta } from "./so-separar.js";
import { COLECAO, pastasACriar, criarPastas, chavePasta, lerPasta, liberar } from "./fichas-separar.js";

const NA_FRENTE = ["turma", "numero", "mae", "celMae"]; // os outros ficam em "Mais dados da ficha"

// os alunos que combinam com o que foi digitado: cada pedaço tem que estar no nome ou no código (puro)
export function sugerirAlunos(lista, texto, max = 5) {
  const partes = U.chave(texto || "")
    .split(/\s+/)
    .filter(Boolean);
  if (!partes.length) return [];
  const comeca = x => (U.chave(x.nome || "").startsWith(partes[0]) ? 0 : 1);
  return lista
    .filter(x => {
      const alvo = " " + U.chave((x.nome || "") + " " + (x.codigo || ""));
      return partes.every(t => alvo.includes(" " + t) || (/\d/.test(t) && alvo.includes(t)));
    })
    .sort((a, b) => comeca(a) - comeca(b) || String(a.nome).localeCompare(String(b.nome), "pt-BR"))
    .slice(0, max);
}
// tira algumas fotos de um aluno e devolve os dois pedaços da ficha (puro)
export function dividirFicha(f, marcadas) {
  const tira = new Set(marcadas);
  const parte = sim => {
    const idx = f.fotos.map((_, i) => i).filter(i => tira.has(f.fotos[i]) === sim);
    const fotos = idx.map(i => f.fotos[i]);
    const fichas = (f.fichas || []).filter(n => fotos.includes(n));
    return { fotos, fichas, arquivo: fichas[0] || "", minis: idx.map(i => (f.minis || [])[i] || "") };
  };
  return [parte(false), parte(true)];
}

// junta f com quem veio antes. As miniaturas andam com as fotos pela posição, e só as primeiras têm: completa antes (puro)
export function somarFotos(ant, f) {
  const minis = Array.from(ant.fotos, (_, k) => (ant.minis || [])[k] || "");
  return {
    fotos: [...ant.fotos, ...f.fotos],
    fichas: [...(ant.fichas || []), ...(f.fichas || [])],
    minis: [...minis, ...(f.minis || [])]
  };
}

// tudo o que a gravação precisa saber do colégio: quem já está no app, os números usados, a sigla e o contrato
export async function dadosDoColegio(C, g) {
  const { FS, db } = C;
  const alu = g.colNome === "alugueis" ? await import("./fichas-aluguel.js") : null;
  const existentes = alu
    ? await alu.existentesAluguel(C, g)
    : (await FS.getDocs(FS.query(FS.collection(db, g.colNome), FS.where("escola", "==", g.escola), FS.where("ano", "==", g.ano)))).docs.map(
        d => ({ id: d.id, ...d.data() })
      );
  // Formatura: os alunos da venda antecipada do mesmo colégio também servem de sugestão (nome, telefone e endereço)
  let antecipados = [];
  if (g.colNome === "formaturaAlunos")
    try {
      const s = await FS.getDocs(FS.query(FS.collection(db, "formandos"), FS.where("instNome", "==", g.escola)));
      antecipados = s.docs.map(d => ({ id: d.id, ...d.data(), antecipado: true })).filter(x => x.venda === "ant");
    } catch (e) {
      console.warn("[Z7] antecipados", e);
    }
  const codigos = existentes.map(x => lerCodigo(x.codigo || "")).filter(Boolean);
  return {
    alu,
    avulso: g.colNome === AVULSO,
    existentes,
    antecipados,
    contrato: alu ? await alu.contratoAluguel(C, g) : null,
    usados: new Set(codigos.map(x => x.n).filter(Boolean)),
    sigla: (codigos.find(x => x.sigla) || {}).sigla || siglaDoColegio({ nome: g.escola })
  };
}
// grava o aluno pelo destino certo (Contrato do colégio ou PR/Formatura) → { codigo, novo }
export async function gravarAluno(C, D, g, { f, lido, extra, achado }) {
  if (D.avulso) {
    const r = await anotarPessoa(C, { f, nome: lido.nome, achado });
    if (r.novo) D.existentes.push(r.aluno);
    return r;
  }
  const base = { f, lido, achado, existentes: D.existentes, usados: D.usados, sigla: D.sigla };
  return D.alu ? D.alu.confirmarAluguel(C, { ...base, extra, contrato: D.contrato }) : confirmar(C, { ...base, colNome: g.colNome });
}
// achou alguém com nome parecido ou com o mesmo número: pergunta antes de criar outro (aluno nunca em dobro)
export async function ehOMesmo(D, f, lido) {
  if (D.avulso) {
    // só separar: a pasta leva o nome, então o mesmo nome é a mesma pasta
    const p = D.existentes.find(x => x.nomeBusca === U.chave(lido.nome));
    if (!p) return { achado: null };
    const sim = await perguntar("É a mesma pessoa?", `Já tem uma pasta com o nome ${title(p.nome)}. As fotos vão juntas para ela.`, {
      sim: "Sim, juntar",
      nao: "Não, mudar o nome"
    });
    return sim ? { achado: p } : null;
  }
  const p = acharExistente(D.existentes, f, lido);
  if (!p) return { achado: null };
  const r = await escolher(
    "Este aluno já está cadastrado?",
    `${p.codigo || "sem código"} · ${title(p.nome)}${p.turma || p.serie ? " · " + (p.turma || p.serie) : ""}`,
    [
      { txt: "Sim, é o mesmo aluno", v: "sim", cls: "btn-primary" },
      { txt: "Não, é outro aluno: cadastrar", v: "nao" },
      { txt: "Voltar", v: null }
    ]
  );
  return r ? { achado: r === "sim" ? p : null } : null;
}

// g = { escola, ano, instId, colNome, fichas: [...] }. Só separar: fichas vazia e origens = conferir os nomes de quem já tem
export async function abrirNomear(C, g, depois) {
  const avulso = g.colNome === AVULSO;
  if (avulso) C = semCadastro(C);
  const { FS, db } = C;
  // no toque de "Continuar" o navegador deixa pedir a pasta das fotos: assim a foto da ficha já aparece inteira
  if (avulso) {
    g.origens ||= [...new Set(g.fichas.map(f => f.origem))];
    const dir = await lerPasta(chavePasta(g.escola, g.ano, g.origens[0])).catch(() => null);
    if (dir) await liberar(dir).catch(() => false);
  }
  let D, pendentes;
  try {
    [D, pendentes] = await Promise.all([dadosDoColegio(C, g), pastasACriar(C)]);
  } catch (e) {
    return C.handleErr(e);
  }
  const doGrupo = x =>
    x.escola === g.escola && Number(x.ano) === Number(g.ano) && x.colNome === g.colNome && (!avulso || g.origens.includes(x.origem));
  const antigas = avulso ? await jaVistas(g).catch(() => []) : [];
  const fila = [...g.fichas, ...antigas].sort(
    (a, b) =>
      (avulso ? a.origem.localeCompare(b.origem) : 0) ||
      (a.n || 0) - (b.n || 0) ||
      a.pasta.localeCompare(b.pasta, "pt-BR", { numeric: true })
  );
  const aberta = f => f.status === "nova" || f.status === "lida";
  const comFicha = new Set(fila.filter(temFicha));
  const eAluno = f => comFicha.has(f) || temFicha(f);
  let i = 0;
  let lugar = null; // onde fica a foto da ficha
  let galeria = null; // todas as fotos da pessoa
  esquecerPasta();

  sheet(
    avulso ? "2️⃣ Qual é o nome desta pessoa?" : "2️⃣ Qual é o nome deste aluno?",
    (p, close) => {
      p.classList.add("cad", "na-janela");
      const corpo = el("div");
      p.append(corpo);
      const sair = () => (close(), depois && depois());
      // o próximo é sempre o primeiro que falta: quem volta para corrigir um nome continua de onde parou
      const paraDepois = new Set();
      let naTela = false; // a tela dos grupos sem ficha está aberta
      const queFalta = f => fila.findIndex(x => x !== f && aberta(x) && !paraDepois.has(x));
      const semFicha = () =>
        soSobrouSemFicha(
          fila.filter(x => aberta(x) && !paraDepois.has(x)),
          fila.some(eAluno),
          eAluno
        );
      const proximo = f => {
        if (semFicha().length) return sobraram();
        i = queFalta(f);
        if (i >= 0) return mostrar(fila[i]);
        i = fila.length;
        void fim();
      };
      // o aluno anterior: o que acabou de ser confirmado, um que ficou para depois, ou o da vez passada
      const anterior = f => {
        for (let k = i - 1; k >= 0; k--)
          if (!["descartada", "juntada", "com pasta"].includes(fila[k].status)) return fila[k].origem === f.origem ? fila[k] : null;
        const x = f.n && pendentes.find(q => doGrupo(q) && q.origem === f.origem && q.n === f.n - 1);
        return x ? { status: "confirmada", pastaId: x.id, nomeFinal: x.nome } : null;
      };
      // ← Voltar: a pessoa anterior. Quem já foi cadastrado no app não volta para cá: o nome se corrige no cadastro dele
      const deAntes = () =>
        fila.findLastIndex((x, k) => k < i && (aberta(x) || (avulso && x.status === "confirmada") || x.status === "descartada"));
      const dono = n => fila.find(x => x.fotos.includes(n) && x.status !== "juntada" && x.status !== "descartada");
      async function voltar() {
        if (fila[i] && !naTela && semFicha().includes(fila[i])) return sobraram();
        const k = deAntes();
        if (k < 0) return U.toast("As pastas de antes já foram criadas.");
        await irPara(k, voltar);
      }
      const verNomes = l => nomesDados(l, x => void irPara(fila.indexOf(x)).catch(C.handleErr));
      // abre alguém já visto. Só olhar não muda nada: o nome dado continua valendo
      async function irPara(k, senao) {
        const x = fila[k];
        if (x.status === "confirmada" && !(await semPasta(x))) {
          x.status = "com pasta";
          return senao ? senao() : U.toast("A pasta dessa pessoa já foi criada.");
        }
        i = k;
        mostrar(x);
      }
      // vai mudar alguém que já tinha nome, ou que saiu da lista: volta a ficar aberto. false = não dá mais
      async function reabrir(f) {
        if (aberta(f)) return true;
        if (f.status === "confirmada") {
          if (!(await desfazerNome(f, fila))) return U.toast("A pasta dessa pessoa já foi criada."), false;
          D = await dadosDoColegio(C, g);
          return true;
        }
        // as fotos que outra pessoa pegou ficam com ela
        const pegas = f.fotos.filter(n => dono(n));
        if (pegas.length === f.fotos.length) return U.toast("As fotos já estão com outra pessoa."), false;
        if (pegas.includes(f.arquivo)) f.img = "";
        Object.assign(f, dividirFicha(f, pegas)[0], { status: "nova" });
        const { id, ...d } = f;
        await FS.setDoc(FS.doc(db, "fichas", id), d);
        return true;
      }
      const ocupado = fn => async ev => {
        const bts = [...corpo.querySelectorAll("button")];
        bts.forEach(b => (b.disabled = true));
        try {
          await fn(ev);
        } catch (e) {
          C.handleErr(e);
        } finally {
          bts.forEach(b => (b.disabled = false));
        }
      };

      // os alunos com ficha acabaram: os outros grupos aparecem juntos, para não passar um por um
      function sobraram() {
        fecharFotos();
        const faltam = semFicha();
        i = fila.indexOf(faltam[0]);
        naTela = true;
        corpo.replaceChildren(
          telaSemFicha(C, {
            faltam,
            avulso,
            prontos: fila.filter(x => x.status === "confirmada" && eAluno(x)).length,
            abrir: x => void irPara(fila.indexOf(x)).catch(C.handleErr),
            voltar: ocupado(() => voltar()),
            terminar: async () => {
              for (const x of faltam) await sairDaLista(x);
              i = fila.length;
              await fim();
            }
          })
        );
        p.scrollTop = 0;
      }
      const fecharFotos = () => (lugar && lugar.fechar(), galeria && galeria.fechar());
      // sai só da lista: as fotos continuam na pasta, e Voltar traz de volta
      async function sairDaLista(f) {
        const ref = FS.doc(db, "fichas", f.id);
        await (avulso ? FS.updateDoc(ref, { status: "descartada" }) : FS.deleteDoc(ref));
        f.status = "descartada";
      }

      function mostrar(f) {
        naTela = false;
        const nFotos = (f.fotos || []).length;
        corpo.replaceChildren();
        const nome = title(g.escola) + (g.colNome === "alugueis" ? " · Aluguel de becas" : "");
        corpo.append(el("p", "hint", avulso ? `${nome} · só separar, sem cadastro` : `${nome} · ${g.ano || ""}`));
        const barra = el("progress", "na-barra");
        // quem não tem ficha não entra na conta dos alunos
        const total = (f.total || fila.length) - fila.filter(x => x.origem === f.origem && x.total && !eAluno(x) && comFicha.size).length;
        barra.max = total;
        barra.value = (f.n || i + 1) - 1;
        barra.setAttribute("aria-label", "Alunos já confirmados");
        corpo.append(barra);
        if (f.duasFichas)
          corpo.append(
            el("p", "notice", "⚠️ O app achou duas fichas nessas fotos. Se forem dois alunos, toque em “São dois alunos, dividir”.")
          );
        const al = el("div", "na-grade");

        // 1) o rosto e as outras fotos
        const c1 = el("div");
        const cara = f.rosto || (f.minis || []).find(Boolean) || "";
        const conta = el("small", null, "");
        const contar = () => {
          const q = f.fotos ? f.fotos.length : 0;
          const quem = avulso ? "Pessoa" : "Aluno";
          const pos = f.n || i + 1;
          const qual = comFicha.size && (!eAluno(f) || pos > total) ? quem + (eAluno(f) ? "" : " sem ficha") : `${quem} ${pos} de ${total}`;
          conta.textContent = qual + (q ? `, ${q} foto${q > 1 ? "s" : ""}` : "");
        };
        contar();
        if (galeria) galeria.fechar();
        galeria = nFotos ? fotosDaPessoa(C, f, { mudar: (n, tira) => mudarUma(f, n, tira, guardarDigitado, contar) }) : null;
        if (galeria) {
          c1.append(conta, el("small", null, ". Toque na foto para ver de perto."), galeria.no);
          al.classList.add("com-fotos");
        } else if (cara) {
          const im = el("img", "na-rosto");
          im.src = cara;
          im.alt = "Rosto do aluno";
          c1.append(im);
          const fs = el("div", "na-fotos");
          (f.minis || [])
            .filter(Boolean)
            .slice(0, 6)
            .forEach(m => {
              const x = el("img");
              x.src = m;
              x.alt = "";
              fs.append(x);
            });
          c1.append(fs);
        }
        if (!galeria) c1.append(conta);

        // 2) a ficha: a que o app achou, ou as fotos para passar. Só separando, ela fica embaixo do nome
        const c2 = el("div");
        if (lugar) lugar.fechar();
        lugar = nFotos
          ? lugarDaFicha(
              C,
              f,
              daFicha(f, () => guardarDigitado())
            )
          : null;
        if (lugar) c2.append(lugar.no);
        else if (f.img) {
          const im = el("img", "ficha-foto");
          im.src = f.img;
          im.alt = "Foto da ficha";
          im.onclick = () => im.classList.toggle("grande");
          c2.append(im, el("small", null, "A foto da ficha. Toque para ver grande."));
        } else c2.append(el("div", "na-semficha", "O app não achou a foto da ficha deste aluno. Use a ficha de papel."));

        // 3) o nome
        const c3 = el("div");
        const ins = {};
        const lido = f.lido || {};
        const ROT = Object.fromEntries(CAMPOS);
        CAMPOS.forEach(([k]) => {
          ins[k] = el("input");
          ins[k].autocomplete = "off";
          ins[k].value = lido[k] || "";
        });
        if (f.status === "confirmada") ins.nome.value = f.nomeFinal;
        if (!ins.nome.value) ins.nome.value = title(dadosDaPasta(f.pasta).nome || "");
        ["celAluno", "celMae", "celPai", "numero", "cep"].forEach(k => (ins[k].inputMode = "numeric"));
        // o que já foi escrito não se perde ao voltar ou ao procurar a ficha
        const guardarDigitado = () => (f.lido = Object.fromEntries(Object.entries(ins).map(([k, x]) => [k, x.value.trim()])));
        const sug = el("div", "na-sug");
        sug.setAttribute("aria-live", "polite");
        const novo = el("div", "ficha-campos");
        const largura = Object.fromEntries(ORDEM_CONF);
        const campo = (k, larg) => {
          const d = field(ROT[k], ins[k]);
          d.classList.add("fc-" + (larg || largura[k]));
          return d;
        };
        NA_FRENTE.forEach(k => novo.append(campo(k, 3)));
        const mais = el("details", "na-mais");
        const maisCampos = el("div", "ficha-campos");
        ORDEM_CONF.filter(([k]) => k !== "nome" && !NA_FRENTE.includes(k)).forEach(([k]) => maisCampos.append(campo(k)));
        mais.append(el("summary", null, "Mais dados da ficha"), maisCampos);
        ins.cep.addEventListener("change", () => void import("./cep.js").then(m => m.olharCep(ins)));

        let escolhido = null;
        const aluBox = el("div");
        let extra = null;
        const montarExtra = () => {
          if (!D.alu) return;
          extra = D.alu.camposAluguel(escolhido, D.contrato);
          aluBox.replaceChildren(el("h4", null, "👘 Aluguel de becas"), extra.box);
        };
        const preencher = x => {
          const pre = (k, v) => String(v || "").trim() && !ins[k].value.trim() && (ins[k].value = String(v).trim());
          const e = x.endereco || {};
          pre("turma", x.turma || x.serie);
          [
            ["rua", e.rua],
            ["numeroCasa", e.numero],
            ["bairro", title(e.bairro || "")],
            ["cidade", title(e.cidade || "")],
            ["cep", e.cep]
          ].forEach(([k, v]) => pre(k, v));
          (x.contatos || []).forEach(c => {
            if (!c || !c.tel) return;
            if (c.tipo === "Formando") pre("celAluno", c.tel);
            else if (c.tipo === "Mãe") pre("mae", c.nome), pre("celMae", c.tel);
            else if (c.tipo === "Pai") pre("pai", c.nome), pre("celPai", c.tel);
          });
        };
        const cartao = (x, marcado) => {
          if (avulso) x = { ...x, codigo: "📁" };
          const b = el("button", "na-aluno" + (marcado ? " marcado" : ""));
          b.type = "button";
          b.setAttribute("aria-pressed", String(!!marcado));
          const l = el("span");
          l.append(el("b", null, x.codigo || "sem código"), " " + title(x.nome || ""));
          const mae = (x.contatos || []).find(c => c && c.tipo === "Mãe" && c.tel);
          const tem = [
            x.antecipado ? "Venda Antecipada" : "",
            x.turma || x.serie ? "Turma " + (x.turma || x.serie) : "",
            mae ? "telefone da mãe já preenchido" : "",
            x.fotosPasta ? "já tem pasta de fotos" : ""
          ].filter(Boolean);
          b.append(l, el("small", null, tem.join(", ") || (avulso ? "as fotos vão juntas" : "sem telefone")));
          if (x.antecipado && resumoAntecipado(x)) b.append(el("small", null, resumoAntecipado(x)));
          return b;
        };
        const sugerir = () => {
          sug.replaceChildren();
          if (escolhido) {
            const b = cartao(escolhido, true);
            sug.append(
              el("label", null, avulso ? "Já separado neste trabalho" : "Já cadastrado neste colégio"),
              b,
              U.mkBtn(avulso ? "Não é esta pessoa" : "Não é este aluno", "btn-sm", () => {
                escolhido = null;
                montarExtra();
                sugerir();
                ins.nome.focus();
              })
            );
          } else {
            const eu = f.status === "confirmada" ? U.chave(f.nomeFinal) : "";
            const l = [
              ...sugerirAlunos(
                D.existentes.filter(x => !eu || x.nomeBusca !== eu),
                ins.nome.value
              ),
              ...sugerirAlunos(D.antecipados, ins.nome.value, 3)
            ];
            if (l.length) sug.append(el("label", null, avulso ? "É a mesma pessoa? Toque no nome" : "Já cadastrado? Toque no nome"));
            l.forEach(x => {
              const b = cartao(x, false);
              b.onclick = () => {
                ins.nome.value = title(x.nome || "");
                preencher(x);
                // o da Venda Antecipada só empresta os dados: na Formatura ele é cadastrado agora
                if (!x.antecipado) escolhido = x;
                montarExtra();
                sugerir();
              };
              sug.append(b);
            });
            if (!l.length && !avulso && ins.nome.value.trim())
              sug.append(el("p", "hint", "Não está na lista: vai ser cadastrado como aluno novo."));
          }
        };
        ins.nome.addEventListener("input", () => {
          escolhido = null;
          sugerir();
        });
        const fNome = field(avulso ? "Nome da pessoa" : "Nome do aluno", ins.nome);
        ins.nome.placeholder = avulso ? "Vai ser o nome da pasta" : "Digite o começo do nome";
        c3.append(fNome, sug);
        // o nome que o app leu na ficha é só um começo: quem confirma é a pessoa
        const soLido = () => !!f.nomeLido && f.status !== "confirmada" && ins.nome.value === title(f.nomeLido);
        if (soLido()) sug.before(el("p", "hint", "O app leu este nome na ficha. Confira e complete, se faltar."));
        if (!avulso) c3.append(novo, mais, aluBox);
        // a ficha já dizia quem é (pasta com o nome, ou lida antes)
        if (ins.nome.value && !avulso && !soLido()) escolhido = acharExistente(D.existentes, f, { ...lido, nome: ins.nome.value });
        if (escolhido) preencher(escolhido);
        montarExtra();
        sugerir();

        if (avulso) {
          c3.append(c2);
          al.classList.add("so-nome");
        }
        al.append(...[(cara || avulso || galeria) && c1, !avulso && c2, c3].filter(Boolean));
        if (!cara && !avulso && !galeria) {
          al.classList.add("sem-rosto");
          c2.append(c1);
        }
        corpo.append(al);

        // os botões
        const ant = anterior(f);
        const bDiv = U.mkBtn(avulso ? "São duas pessoas, dividir" : "São dois alunos, dividir", "", () => dividir(f));
        bDiv.hidden = nFotos < 2;
        const bJun = U.mkBtn(
          "É o mesmo do anterior, juntar",
          "",
          ocupado(() => juntar(f, ant))
        );
        bJun.hidden = !ant || !nFotos;
        const falta = fila[queFalta(f)];
        const longe = !!falta && (eAluno(falta) || !comFicha.size) && fila.indexOf(falta) !== i + 1;
        // grava o nome escrito. false = a pessoa desistiu, e nada mudou
        const gravarNome = async () => {
          const dados = Object.fromEntries(Object.entries(ins).map(([k, x]) => [k, x.value.trim()]));
          if (!dados.nome) return U.toast(avulso ? "Digite o nome da pessoa." : "Digite o nome do aluno."), false;
          if (!mudouNome()) return true;
          const eu = f.status === "confirmada" ? U.chave(f.nomeFinal) : "";
          const outros = eu ? { ...D, existentes: D.existentes.filter(x => x.nomeBusca !== eu) } : D;
          const quem = escolhido ? { achado: escolhido } : await ehOMesmo(outros, f, dados);
          if (!quem || !(await reabrir(f))) return false;
          const r = await gravarAluno(C, D, g, { f, lido: dados, extra: extra && extra.ler(), achado: quem.achado });
          f.nomeFinal = dados.nome;
          U.toast(`✅ ${r.codigo ? r.codigo + " · " : ""}${title(dados.nome)}`);
          return true;
        };
        const mudouNome = () => f.status !== "confirmada" || ins.nome.value.trim().toUpperCase() !== f.nomeFinal.toUpperCase();
        // vai sair daqui sem confirmar: o que foi escrito não se perde
        const antesDeSair = async () => {
          if (f.status === "confirmada") {
            const novo = ins.nome.value.trim();
            if (!novo || !mudouNome()) return true;
            const sim = await perguntar("Trocar o nome?", `De ${title(f.nomeFinal)} para ${title(novo)}.`, {
              sim: "Trocar",
              nao: "Deixar como estava"
            });
            return !sim || gravarNome();
          }
          guardarDigitado();
          if (avulso && aberta(f) && f.lido.nome) await FS.updateDoc(FS.doc(db, "fichas", f.id), { lido: f.lido });
          return true;
        };
        const bOk = U.mkBtn(
          longe
            ? `Confirmar e ir para ${avulso ? "a pessoa" : "o aluno"} ${falta.n || fila.indexOf(falta) + 1}`
            : "Confirmar e ir para o próximo",
          "btn-primary",
          ocupado(async () => (await gravarNome()) && proximo(f))
        );
        const bVoltar = U.mkBtn(
          "← Voltar",
          "",
          ocupado(async () => (await antesDeSair()) && voltar())
        );
        bVoltar.hidden = deAntes() < 0;
        const linha = el("div", "na-linha");
        linha.append(bVoltar, bDiv, bJun, bOk);
        const fora = f.status === "descartada";
        if (fora) corpo.append(el("p", "notice", "Esta pessoa saiu da lista. Dê o nome e confirme, ou aperte “Trazer de volta”."));
        const comNome = fila.filter(x => x.status === "confirmada");
        const outras = el("div", "na-outras");
        outras.append(
          U.mkBtn(
            "Deixar para depois",
            "btn-sm",
            ocupado(async () => (await antesDeSair()) && (paraDepois.add(f), proximo(f)))
          ),
          U.mkBtn(
            fora ? "Trazer de volta" : avulso ? "Tirar da lista" : "Não é aluno",
            "btn-sm",
            ocupado(async () => {
              if (fora) return (await reabrir(f)) && (U.toast("Voltou para a lista."), mostrar(f));
              if (
                !(await perguntar("Tirar da lista?", "Este grupo de fotos sai da lista. As fotos continuam na pasta, no mesmo lugar.", {
                  sim: "Tirar"
                }))
              )
                return;
              if (!(await reabrir(f))) return;
              await sairDaLista(f);
              U.toast("Saiu da lista. Se foi sem querer, aperte Voltar.");
              proximo(f);
            })
          ),
          U.mkBtn(
            "Parar por aqui",
            "btn-sm",
            ocupado(async () => (await antesDeSair()) && sair())
          )
        );
        if (avulso && comNome.length)
          outras.append(
            U.mkBtn(
              `📋 Nomes já dados (${comNome.length})`,
              "btn-sm",
              ocupado(async () => (await antesDeSair()) && verNomes(comNome))
            )
          );
        corpo.append(linha, outras);
        p.scrollTop = 0;
        if (!ins.nome.value) ins.nome.focus();
      }

      async function juntar(f, ant) {
        const de = title(ant.nomeFinal || ant.pasta || "");
        if (!(await perguntar("Juntar com o anterior?", `As ${f.fotos.length} fotos deste vão para ${de}.`, { sim: "Juntar" }))) return;
        if (!["confirmada", "nova", "lida"].includes(ant.status)) return U.toast("A pasta do anterior já foi criada.");
        if (!(await reabrir(f))) return;
        if (ant.status === "confirmada") {
          const ref = FS.doc(db, COLECAO, ant.pastaId || ant.id);
          const x = await FS.getDoc(ref);
          if (!x.exists() || x.data().status !== "a criar")
            return U.toast("A pasta do anterior já foi criada. Use o passo 3 para mover as fotos.");
          await FS.updateDoc(ref, {
            fotos: [...new Set([...(x.data().fotos || []), ...f.fotos])],
            fichas: [...new Set([...(x.data().fichas || []), ...(f.fichas || [])])]
          });
          if (ant.fotos) {
            const j = somarFotos(ant, f);
            if (avulso) await FS.updateDoc(FS.doc(db, "fichas", ant.id), j);
            Object.assign(ant, j);
          }
        } else {
          const j = { ...somarFotos(ant, f), duasFichas: false };
          if (!ant.img && f.img) (j.img = f.img), (j.arquivo = f.arquivo || "");
          await FS.updateDoc(FS.doc(db, "fichas", ant.id), j);
          Object.assign(ant, j);
        }
        await FS.deleteDoc(FS.doc(db, "fichas", f.id));
        f.status = "juntada";
        proximo(f);
      }

      // quem diz o que é ficha é a pessoa. A foto vem para este aluno, mesmo que estivesse com outro
      const daFicha = (f, antes) => {
        const nomeDe = x => (x.status === "confirmada" && x.nomeFinal ? title(x.nomeFinal) : `${avulso ? "Pessoa" : "Aluno"} ${x.n}`);
        const gravar = async novo => {
          antes();
          // quem já tem nome continua com ele: muda só a foto da ficha
          if (f.status === "confirmada" && !(await mudarFicha(f, novo))) return U.toast("A pasta dessa pessoa já foi criada."), false;
          await FS.updateDoc(FS.doc(db, "fichas", f.id), novo);
          Object.assign(f, novo);
          return true;
        };
        return {
          deQuem: n => {
            const x = dono(n);
            return x === f ? "já está aqui" : x ? "está com " + nomeDe(x) : "sem dono";
          },
          naoE: async () =>
            (f.status === "confirmada" || (await reabrir(f))) &&
            gravar({ img: "", arquivo: "", semPapel: true, fichas: (f.fichas || []).filter(x => x !== f.arquivo) }),
          ficha: async (n, arq, mini) => {
            const o = dono(n);
            if (o && o !== f) {
              const txt = `Ela está com ${nomeDe(o)}. Vai passar para ${nomeDe(f)}.`;
              if (!(await perguntar("Passar esta foto?", txt, { sim: "Passar" }))) return false;
            }
            if (f.status === "confirmada" ? !(await semPasta(f)) : !(await reabrir(f))) return false;
            const { img } = await fotoDaFicha(arq);
            await tirarDosOutros(n, f);
            const tem = f.fotos.includes(n);
            await gravar({
              fora: (f.fora || []).filter(x => x.n !== n),
              fotos: tem ? f.fotos : [n, ...f.fotos],
              minis: tem ? f.minis || [] : [mini, ...(f.minis || [])],
              fichas: [n, ...(f.fichas || []).filter(x => x !== n)],
              arquivo: n,
              img,
              semPapel: false
            });
            mostrar(f);
            return true;
          }
        };
      };
      // "Não é o aluno" numa foto: ela sai só desta pessoa e continua na pasta. tira = false traz de volta
      async function mudarUma(f, n, tira, antes, contar) {
        // era a última foto: não sobra ninguém aqui, então a pessoa sai da lista e vem a próxima
        if (tira && f.fotos.length < 2) {
          if (f.status !== "descartada") {
            antes();
            if (!(await reabrir(f))) return false;
            await sairDaLista(f);
          }
          U.toast("Era a última foto: a pessoa saiu da lista. Se foi sem querer, aperte Voltar.");
          proximo(f);
          return false;
        }
        const o = !tira && dono(n);
        if (o && o !== f) return U.toast("Esta foto já está com outra pessoa."), false;
        if (f.status !== "confirmada" && !(await reabrir(f))) return false;
        const era = f.arquivo;
        const novo = tira ? tirarFoto(f, n) : voltarFoto(f, n);
        if (!novo) return false;
        if (novo.arquivo && novo.arquivo !== era) {
          const dir = await lerPasta(chavePasta(f.escola, f.ano, f.origem)).catch(() => null);
          const { fichaDaPasta } = await import("./separar-alunos.js");
          novo.img = (dir && (await fichaDaPasta(dir, n).catch(() => ""))) || "";
        }
        if (f.status === "confirmada" && !(await mudarFoto(f, n, novo))) return U.toast("A pasta dessa pessoa já foi criada."), false;
        await FS.updateDoc(FS.doc(db, "fichas", f.id), novo);
        Object.assign(f, novo);
        contar();
        U.toast(tira ? "Saiu desta pessoa. A foto continua na pasta." : "A foto voltou.");
        // era a foto da ficha: o lugar da ficha muda junto
        if (f.arquivo !== era) antes(), mostrar(f);
        return true;
      }
      async function tirarDosOutros(n, f) {
        for (const o of fila.filter(x => x !== f && x.fotos.includes(n) && (aberta(x) || x.status === "confirmada"))) {
          const [fica] = dividirFicha(o, [n]);
          if (o.arquivo === n) fica.img = "";
          Object.assign(o, fica);
          if (!o.fotos.length && aberta(o)) {
            o.status = "juntada";
            await FS.deleteDoc(FS.doc(db, "fichas", o.id));
          } else if (aberta(o) || avulso) await FS.updateDoc(FS.doc(db, "fichas", o.id), fica);
        }
        for (const x of (await pastasACriar(C)).filter(q => doGrupo(q) && q.origem === f.origem && (q.fotos || []).includes(n)))
          await (x.fotos.length < 2
            ? FS.deleteDoc(FS.doc(db, COLECAO, x.id))
            : FS.updateDoc(FS.doc(db, COLECAO, x.id), {
                fotos: x.fotos.filter(q => q !== n),
                fichas: (x.fichas || []).filter(q => q !== n),
                ficha: x.ficha === n ? "" : x.ficha || ""
              }));
      }

      function dividir(f) {
        sheet(
          "São dois alunos",
          (q, fechar) => {
            q.append(el("p", "hint", "Toque nas fotos do outro aluno. Elas viram um aluno separado, o próximo da lista."));
            const marcadas = new Set();
            const gr = el("div", "faltou-grade");
            f.fotos.forEach((n, k) => {
              const b = el("button", "faltou-foto");
              b.type = "button";
              b.setAttribute("aria-pressed", "false");
              if ((f.minis || [])[k]) {
                const im = el("img");
                im.src = f.minis[k];
                im.alt = "";
                b.append(im);
              }
              b.append(el("small", null, n.split("/").pop()));
              b.onclick = () => {
                marcadas.has(n) ? marcadas.delete(n) : marcadas.add(n);
                b.setAttribute("aria-pressed", String(marcadas.has(n)));
              };
              gr.append(b);
            });
            const ok = U.mkBtn("Dividir", "btn-primary", async () => {
              if (!marcadas.size) return U.toast("Toque nas fotos do outro aluno.");
              if (marcadas.size === f.fotos.length) return U.toast("Deixe pelo menos uma foto para cada aluno.");
              ok.disabled = true;
              try {
                await gravarDivisao(f, [...marcadas]);
                fechar();
                mostrar(f);
              } catch (e) {
                ok.disabled = false;
                C.handleErr(e);
              }
            });
            const a = el("div", "actions");
            a.append(ok, U.mkBtn("Cancelar", "", fechar));
            q.append(gr, a);
          },
          { div: true }
        );
      }
      async function gravarDivisao(f, marcadas) {
        if (!(await reabrir(f))) return;
        const [fica, vai] = dividirFicha(f, marcadas);
        const dir = await lerPasta(chavePasta(f.escola, f.ano, f.origem));
        const { fichaDaPasta, retratoDaPasta } = await import("./separar-alunos.js");
        const foto = async x => {
          const semFicha = x.fotos.find(n => !x.fichas.includes(n)) || x.fotos[0];
          return {
            img: x.arquivo === f.arquivo ? f.img : (x.arquivo && dir && (await fichaDaPasta(dir, x.arquivo))) || "",
            rosto: (dir && (await retratoDaPasta(dir, semFicha))) || ""
          };
        };
        Object.assign(fica, await foto(fica), { duasFichas: false });
        Object.assign(vai, await foto(vai), { duasFichas: false });
        const pasta = `${f.pasta} · ${vai.fotos[0].split("/").pop()}`;
        const id = idFicha(f.escola, f.ano, pasta + (f.colNome === "alugueis" ? " ALU" : ""));
        const novo = { ...f, ...vai, fora: [], pasta, lido: null, status: "nova" };
        delete novo.id;
        await FS.setDoc(FS.doc(db, "fichas", id), novo);
        await FS.updateDoc(FS.doc(db, "fichas", f.id), fica);
        Object.assign(f, fica);
        fila.splice(i + 1, 0, { id, ...novo });
        if (eAluno(f)) comFicha.add(fila[i + 1]);
      }

      // acabou: cria as pastas sozinho (se o navegador já tem a permissão) ou com um toque
      async function fim() {
        fecharFotos();
        naTela = false;
        const faltam = fila.filter(aberta).length;
        corpo.replaceChildren(el("h3", null, faltam ? "Terminou por agora" : avulso ? "✅ Todos têm nome" : "✅ Todos os alunos têm nome"));
        if (faltam) corpo.append(el("p", "hint", `${faltam} ficaram para depois. Eles continuam no passo 2.`));
        const diz = el("p", "rr-prog", "");
        diz.setAttribute("role", "status");
        const linha = el("div", "na-linha");
        const anda = barraDe();
        corpo.append(anda.no, diz, linha);
        const bFim = U.mkBtn("Fechar", "", sair);
        const bVolta = U.mkBtn(
          "← Voltar",
          "",
          ocupado(() => voltar())
        );
        if (deAntes() >= 0) linha.append(bVolta);
        const comNome = fila.filter(x => x.status === "confirmada");
        if (avulso && comNome.length) linha.append(U.mkBtn(`📋 Conferir os nomes (${comNome.length})`, "", () => verNomes(comNome)));
        const itens = (await pastasACriar(C).catch(() => [])).filter(doGrupo);
        if (!itens.length) return linha.append(bFim);
        const criar = async () => {
          bCriar.disabled = bVolta.disabled = true;
          diz.textContent = "";
          await criarPastas(
            C,
            r => {
              diz.textContent =
                `📁 ${r.feitas} pasta${r.feitas === 1 ? "" : "s"}${avulso ? "" : " de aluno"} criada${r.feitas === 1 ? "" : "s"}, com ${r.fotos} fotos.` +
                (r.erros.length ? ` Atenção: ${r.erros.slice(0, 3).join("; ")}` : "");
              bCriar.hidden = r.feitas >= itens.length;
              if (bCriar.hidden) bGrupo.hidden = false;
            },
            (k, n) => anda.mostrar(`Criando a pasta ${k} de ${n}`, k - 1, n),
            doGrupo
          );
          anda.esconder();
          bCriar.disabled = bVolta.disabled = false;
          esquecerPasta();
        };
        const bCriar = U.mkBtn(`📁 Criar as pastas (${itens.length})`, "btn-primary", () => void criar());
        // a foto com dois alunos ou a da turma: uma cópia para a pasta de cada um
        const conferir = d => (sair(), import("./conferir-pastas.js").then(m => m.abrirConferirPastas(C, null, d)).catch(C.handleErr));
        const bGrupo = U.mkBtn("👥 Fotos em grupo", "btn-primary", async () => {
          const dir = await lerPasta(chavePasta(g.escola, g.ano, itens[0].origem)).catch(() => null);
          import("./fotos-grupo.js").then(m => m.abrirFotosEmGrupo(C, dir, conferir)).catch(C.handleErr);
        });
        bGrupo.hidden = true;
        linha.append(bFim, bCriar, bGrupo);
        // só separando, os nomes se conferem antes: depois da pasta criada não tem mais volta
        if (avulso) return void (diz.textContent = "Confira os nomes. Se está tudo certo, aperte “Criar as pastas”.");
        const dirs = await Promise.all([...new Set(itens.map(x => x.origem))].map(o => lerPasta(chavePasta(g.escola, g.ano, o))));
        const livres = await Promise.all(
          dirs.map(async d => !!d && !!d.queryPermission && (await d.queryPermission({ mode: "readwrite" })) === "granted")
        );
        if (livres.length && livres.every(Boolean)) await criar();
        else diz.textContent = "Falta só criar as pastas. O navegador vai pedir para liberar a pasta das fotos.";
      }

      proximo();
    },
    { div: true, wide: true, fixa: true, onClose: () => (lugar && lugar.fechar(), galeria && galeria.fechar()) }
  );
}
