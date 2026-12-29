// 1️⃣ Editar no Lightroom (23/12/2026, pedido do Adriano; tomou o lugar do "Editar em lote (Photoshop)").
// Um clique: o app escolhe a pasta, o robô dentro do Lightroom aplica o estilo do estúdio, o app olha cada foto
// (rosto, corpo e parede), faz a conta (lr-conta.js) e devolve cor, corte e alinhamento para o Lightroom gravar.
// Os originais nunca mudam, e cada foto guarda no Lightroom um retrato de "Antes do robo Z7" para poder desfazer.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { barraDe } from "./lr-barra.js";
import { ligarLightroom } from "./lr-ligar.js";
import { escolhaDe, opcoesDe, respostaImportar, qualParte } from "./lr-quantas.js";
import { aprenderEGuardar, caixaDeEnsinar } from "./lr-ensinar.js";
import { telaEmDia, arrumar, comoFicou, semAnotacao } from "./lr-atual.js";
import { abrirLupa } from "./lr-lupa.js";
import { perguntarPeso } from "./foto-leve.js";
import { guardarVista, vistasDe, porNaTela, primeira } from "./lr-vistas.js";
import { cartao, naMemoria, quadroVazio } from "./lr-cartao.js";
import { errosDe, temErro, consertando } from "./lr-pendentes.js";
import { marcar, avisarSeparadas } from "./lr-separar.js";
import { lembrarEndereco, pastaDoEndereco } from "./fichas-separar.js";
import { linhaPedido, SEM_CORTE } from "./lr-conta.js";
import {
  nomeFoto,
  ehCopia,
  plural,
  chave,
  estaFora,
  semFlash,
  separarFotos,
  resumo,
  comoEsta,
  corrigidaDepois,
  espalhadas,
  contaDaFoto,
  corteDeAntes,
  quantoFalta,
  quantasJa,
  salvasEmAlta
} from "./lr-fotos.js";

const ESTILO = "Z7 Evento";
const LOTE = 24;
const ESPERE = ["Espere a barra terminar.", "Já pode ir consertando as que apareceram."];
// separarAlunos({ pasta, dir }): o passo 2, com a mesma pasta
export function abrirEditarLightroom(separarAlunos) {
  let vigia = 0;
  let parar = false;
  let ocupado = false;
  let aberta = true;
  const urls = [];
  const fechar = () => {
    aberta = false;
    parar = true;
    clearInterval(vigia);
    urls.forEach(u => URL.revokeObjectURL(u));
  };
  sheet(
    "1️⃣ Editar no Lightroom",
    (p, close) => {
      const sair = U.mkBtn("Fechar", "", () => {
        if (ocupado) return U.toast("Toque em “Parar” e espere este grupo de fotos terminar.");
        close();
      });
      if (!window.showDirectoryPicker) {
        p.append(el("p", "err", "Use o Chrome ou o Edge no computador onde o Lightroom está instalado."), sair);
        return;
      }
      const corpo = el("div", "lr-corpo");
      const pe = el("div", "panel-actions");
      pe.append(sair);
      p.append(corpo, pe);
      const erro = e => {
        if (e && e.name === "AbortError") return;
        console.warn("[Z7] Lightroom", e);
        U.toast((e && e.message) || "Não deu certo. Tente de novo.", true);
      };

      // ---- a tela de sempre ----
      function painel(d) {
        const esq = el("div", "lr-lado");
        const dir = el("div", "lr-lado lr-palco");
        const grade = el("div", "lr-grade");
        grade.append(esq, dir);
        corpo.replaceChildren(grade);

        const lig = el("div", "lr-lig");
        const ligTxt = el("span", "", "Procurando o Lightroom…");
        lig.append(el("i"), ligTxt);
        let pasta = ""; // o endereço no computador, como o robô achou
        const bPasta = U.mkBtn("📁 Escolher a pasta do colégio", "btn-primary lr-pasta", () => void escolher());
        const [nome, quais] = [el("p", "lr-nome"), el("div", "lr-quais")];
        const conta = el("p", "hint");
        const agora = barraDe();
        const { no: ops, caixas } = opcoesDe();
        // um botão vermelho por vez: ele continua o que parou, edita a quantidade escolhida ou salva em alta
        const daVez = q => (trab.parado ? null : resta() ? { quantas: q, salvar: q >= resta() } : { so: [], salvar: true });
        const bTudo = U.mkBtn("▶ Editar", "btn-primary", () => comecar(daVez(escolha.valor())));
        const bSalvar = U.mkBtn("", "", () => comecar({ so: [], salvar: true }));
        const comecar = x => void perguntarPeso(R, d, pasta, () => trabalhar(x)).catch(erro);
        const bOutra = U.mkBtn(
          "Escolher outra quantidade",
          "",
          () => void anotar({ etapa: "pasta", pasta, grupo: trab.grupo }).then(botoes).catch(erro)
        );
        const escolha = escolhaDe(() => botoes());
        const bts = el("div", "lr-bts");
        const bCorrigi = U.mkBtn("▶ Já corrigi, continuar", "btn-primary", () => void continuarCorrigida().catch(erro));
        // as fotos em que o robô achou erro: uma por uma, ou procurar nas que já estavam prontas
        const bUma = U.mkBtn("🔧 Ver uma por uma", "btn-primary", () => erros.abrir());
        const bProcurar = U.mkBtn("", "", () => void procurarErros().catch(erro));
        const bVer = U.mkBtn("", "", () => ((verOutras = !verOutras), botoes()));
        const bSeparar = U.mkBtn("👥 Separar os alunos", "btn-primary", async () => {
          const ja = { pasta, dir: await pastaDoEndereco(pasta).catch(() => null) };
          close();
          separarAlunos(ja);
        });
        bts.append(bUma, bSeparar, bTudo, bSalvar, bOutra, bCorrigi, bProcurar);
        const trilha = el("ol", "lr-trilha");
        const etapas = ["Pasta", "Fotos", "Editar"].map(x => el("li", "", x));
        trilha.append(...etapas);
        const passoTit = el("h3", "lr-passo");
        passoTit.setAttribute("aria-live", "polite");
        const passoTxt = el("p", "lr-passo-txt");
        const mais = el("details", "lr-mais");
        const bJuntar = U.mkBtn("", "", () => {
          const dentro = pasta.toLowerCase() + "\\";
          const l = Object.entries(separadas).filter(([c, x]) => c.startsWith(dentro) && x.ficou !== "manter");
          void separar(
            l.map(([arquivo, x]) => ({ arquivo, uuid: x.uuid })),
            "manter"
          ).catch(erro);
        });
        esq.append(lig, trilha, passoTit, passoTxt, nome, conta, agora.no, quais, escolha.no, bts, bPasta, mais);
        // o andamento e o antes e depois
        const tit = el("h3", "", "Editando as fotos");
        const quantas = el("b", "lr-quantas");
        const barra = barraDe();
        const aviso = el("p", "hint");
        const bParar = U.mkBtn("Parar", "btn-sm", () => {
          parar = true;
          if (abrindo) return void R.escrever(d, "parar.txt", "parar").catch(erro);
          aviso.textContent = "Parando depois deste grupo de fotos…";
        });
        const [pares, vazio] = [el("div", "lr-pares"), quadroVazio()];
        const paraConsertar = () => [erros, fotos.prontas, lista];
        const { no: ens, resp, botao: bEns } = caixaDeEnsinar(() => void ensinar(resp).catch(erro), paraConsertar);
        // antes de começar, o lado direito diz o que vai aparecer ali
        [tit, quantas, aviso, ens].forEach(x => (x.hidden = true));
        dir.append(tit, quantas, barra.no, aviso, bParar, vazio, pares);
        mais.append(el("summary", "", "Mais opções"), ens, ops, bJuntar);
        mais.open = true;

        let fotos = { novas: [], prontas: [], semOriginal: 0 };
        let lista = []; // todas as fotos da pasta, na ordem em que o Lightroom conta
        let editadas = {};
        let corrigidas = []; // as que a pessoa corrigiu no Lightroom depois de salvas em alta
        let separadas = {}; // as que saíram do lote (lr-fotos.js)
        let corrigindo = null; // a foto que a pessoa está corrigindo no Lightroom; o robô espera
        let [procurando, verOutras] = [false, false]; // olhando as que já estavam prontas; as sem erro também na tela
        let [ligado, velho] = [false, false];
        let fora = 0; // fotos da pasta que ainda não entraram no Lightroom
        let salvo = false; // já salvou em alta nesta abertura
        // O trabalho fica anotado na pasta do robô: se faltar luz ou alguma janela fechar, o app abre e continua dali.
        // etapa (abrir, pasta, editar), pasta, op, quantas (a pessoa pediu), so (quais são), total,
        // salvar (em alta no fim), fora, grupo (fotos no meio da edição), parado
        let trab = {};
        let abrindo = false; // ainda na escolha da pasta: nada foi editado, então o Parar larga tudo na hora
        let voltando = false; // está continuando esse trabalho agora
        let volta = false; // há um trabalho anotado esperando o Lightroom abrir
        const anotar = x => R.escrever(d, "trabalho.json", JSON.stringify((trab = x.pasta ? { ...x, fora } : x)));
        const resta = () => fotos.novas.length + fora;
        const fim = () => anotar(trab.grupo ? { grupo: trab.grupo } : {});
        // o passo em que a pessoa está: [número, título, o que fazer, botão]
        const passo = () => {
          const x = passoDoLote();
          const n = erros.pendentes().length;
          if (procurando) return [3, "Procurando erros", "", null];
          if (!n || ocupado || corrigindo || ![bTudo, bPasta, bSeparar, bProcurar].includes(x[3])) return x;
          const boas = fotos.prontas.length - n;
          return [
            3,
            n === 1 ? "1 foto precisa de você" : `${plural(n, "", "fotos precisam de você")}`,
            boas ? (boas === 1 ? "A outra ficou boa." : `As outras ${boas.toLocaleString("pt-BR")} ficaram boas.`) : "",
            bUma,
            x[3]
          ];
        };
        const passoDoLote = () => {
          if (corrigindo)
            return [
              3,
              "Corrija no Lightroom",
              `1. A foto ${nomeFoto(corrigindo)} está aberta no Lightroom, em Revelação.\n2. Corrija do seu jeito.\n3. Volte aqui e toque no botão.`,
              bCorrigi
            ];
          if (ocupado && voltando) return [trab.etapa === "editar" ? 3 : 1, "Continuando de onde parou", "", null];
          if (quais.childElementCount) return [2, "Toque em uma opção", "", null];
          if (ocupado && trab.etapa === "editar" && !trab.parado)
            return [3, trab.so && !trab.so.length ? "Salvando em alta" : "Editando as fotos", "", null];
          if (volta)
            return [
              trab.etapa === "editar" ? 3 : 1,
              "Abra o Lightroom",
              "Clique em Biblioteca, no alto dele. Assim que ligar, continua sozinho de onde parou.",
              null
            ];
          if (!pasta) return [1, "Escolha a pasta", "Toque no botão e escolha a pasta do colégio.", bPasta];
          const alta = caixas.alta.checked && !salvo && semAnotacao(fotos.prontas, editadas).length > 0;
          if (trab.parado) return [3, "Parado", "Continue de onde parou ou escolha outra quantidade.", bTudo];
          if (resta())
            return fotos.prontas.length
              ? [
                  3,
                  `Faltam ${plural(resta(), "foto", "fotos")}`,
                  `${plural(fotos.prontas.length, "já editada", "já editadas")}. Quantas agora?`,
                  bTudo
                ]
              : [2, "Quantas fotos agora?", `${plural(resta(), "foto", "fotos")} para editar. O robô faz só as que você escolher.`, bTudo];
          if (caixas.alta.checked && corrigidas.length)
            return [3, "Salve as corrigidas", "São as fotos que você corrigiu no Lightroom. Só elas são salvas de novo.", bTudo];
          if (alta) return [3, "Salve em alta", "As fotos já estão editadas. Falta só salvar.", bTudo];
          if (fotos.prontas.length && erros.porOlhar().length)
            return [3, "Procure os erros", "O robô olha as fotos prontas, sem editar de novo.", bProcurar];
          return fotos.prontas.length
            ? [4, "Pronto", `${caixas.alta.checked ? "As fotos em alta estão na pasta EDITADA. " : ""}Agora separe por aluno.`, bSeparar]
            : [1, "Nenhuma foto aqui", "Não há fotos para editar nesta pasta. Escolha outra.", bPasta];
        };
        const juntos = () => ocupado && !abrindo && !corrigindo && !!pasta && erros.pendentes().length > 0; // conserta com ele trabalhando
        const mostrarPasso = () => {
          const [n, t, x, b, depois] = passo();
          const p = depois || b;
          if (passoTit.textContent !== t) passoTit.textContent = t;
          passoTxt.textContent = !ocupado
            ? x
            : corrigindo
              ? "Pode corrigir: a foto está abrindo no Lightroom. O robô termina este grupo e espera você."
              : ESPERE[Number(juntos())];
          passoTxt.hidden = !passoTxt.textContent;
          etapas.forEach((e, i) => {
            e.className = i + 1 < n ? "feito" : i + 1 === n ? "agora" : "";
            if (i + 1 === n) e.setAttribute("aria-current", "step");
            else e.removeAttribute("aria-current");
          });
          bTudo.hidden = p !== bTudo || ocupado;
          bTudo.classList.toggle("btn-primary", b === bTudo);
          bUma.hidden = b !== bUma && !juntos();
          bUma.classList.toggle("btn-primary", b === bUma);
          bOutra.hidden = bTudo.hidden || !trab.parado;
          const falta = !bTudo.hidden && !trab.parado && resta() > 0;
          escolha.no.hidden = !falta || b === bUma;
          bSeparar.hidden = b !== bSeparar;
          bProcurar.classList.toggle("btn-primary", b === bProcurar);
          const tudoSalvo = !corrigidas.length && (salvo || !semAnotacao(fotos.prontas, editadas).length);
          bSalvar.hidden = !(falta || b === bSeparar || b === bProcurar) || !caixas.alta.checked || !fotos.prontas.length || tudoSalvo;
          bCorrigi.hidden = !corrigindo || ocupado;
          const olhar = ocupado || corrigindo || !pasta ? 0 : erros.porOlhar().length;
          bProcurar.hidden = !olhar;
          bProcurar.textContent = `🔎 Procurar erros nas prontas (${olhar.toLocaleString("pt-BR")})`;
          bts.hidden = [...bts.children].every(b => b.hidden);
          const so = b === bUma; // só as com erro ficam na tela; as outras aparecem se a pessoa quiser
          erros.no.hidden = !erros.no.childElementCount;
          bVer.hidden = !so || !pares.childElementCount;
          bVer.textContent = verOutras ? "Esconder as outras fotos" : "Ver as outras fotos";
          pares.hidden = so && !verOutras;
          vazio.hidden = !!(erros.no.childElementCount || pares.childElementCount);
          bPasta.hidden = ocupado || volta;
          bPasta.classList.toggle("btn-primary", b === bPasta);
          bPasta.textContent = pasta || n === 2 ? "Escolher outra pasta" : "📁 Escolher a pasta do colégio";
          nome.hidden = n === 1 && !ocupado && !pasta;
        };
        const botoes = () => {
          const pode = ligado && !ocupado && !!pasta;
          escolha.ha(resta());
          const q = escolha.valor();
          bTudo.disabled = !pode || !(trab.parado || (resta() ? q : caixas.alta.checked && fotos.prontas.length));
          bSalvar.disabled = bOutra.disabled = bProcurar.disabled = !pode;
          bUma.disabled = !ligado || !pasta;
          const n = x => x.length.toLocaleString("pt-BR");
          const salvar = corrigidas.length ? `Salvar as corrigidas (${n(corrigidas)})` : `Salvar em alta (${n(fotos.prontas)})`;
          bSalvar.textContent = salvar;
          bTudo.textContent = trab.parado
            ? "▶ Continuar de onde parou"
            : resta()
              ? `▶ Editar ${fotos.prontas.length ? "mais " : ""}${plural(q, "foto", "fotos")}`
              : salvar;
          bEns.disabled = !pode || !fotos.prontas.length;
          bPasta.disabled = ocupado || !ligado || velho;
          bCorrigi.disabled = !ligado;
          bJuntar.hidden = !pode || !fotos.separadas;
          bJuntar.textContent = `Juntar de novo as separadas (${fotos.separadas || 0})`;
          pares.classList.toggle("ocupado", ocupado);
          bParar.hidden = !ocupado;
          Object.values(caixas).forEach(c => (c.disabled = ocupado));
          mostrarPasso();
        };
        caixas.alta.onchange = botoes;

        // onde: a barra aparece logo acima disto, perto do botão em que a pessoa tocou
        const travar = async (f, onde = quais) => {
          ocupado = true;
          onde.before(agora.no);
          botoes();
          try {
            return await f();
          } finally {
            ocupado = voltando = false;
            agora.esconder();
            quais.before(agora.no);
            if (aberta) botoes();
          }
        };
        const andar = (...x) => {
          if (parar && abrindo) throw new Error("Parado.");
          agora.mostrar(...x);
        };
        // abrir a pasta: se tocar em Parar, volta para a escolha e o robô larga o que estava fazendo
        const travarAbrir = f =>
          travar(async () => {
            abrindo = true;
            parar = false;
            try {
              return await f();
            } catch (e) {
              if (!parar || !aberta) throw e;
              pasta = nome.textContent = "";
              quais.replaceChildren();
              if (trab.etapa !== "editar") await fim();
              conta.textContent = "Parado. Nenhuma foto foi apagada nem editada.";
            } finally {
              abrindo = false;
            }
          });
        const ateOFim = (f, mostrar) => R.ateOFim(d, f, mostrar, () => parar);
        // abriu esta tela com um trabalho pela metade: continua sozinho
        async function continuar() {
          volta = false;
          voltando = true;
          const t = trab;
          nome.textContent = t.pasta;
          parar = false;
          Object.keys(t.op || {}).forEach(k => caixas[k] && (caixas[k].checked = t.op[k]));
          if (t.etapa === "editar" && !t.parado) {
            pasta = t.pasta;
            return trabalhar(null, true);
          }
          const livre = () => R.esperarLivre(d, (a, b) => andar("O Lightroom está terminando o que já tinha começado…", a, b));
          return travarAbrir(async () => {
            andar("Voltando para onde você parou…");
            await ateOFim(livre, andar);
            if (t.etapa === "abrir") return abrirPasta(t.pasta);
            pasta = t.pasta;
            await ateOFim(listar, andar);
          }).catch(e => {
            pasta = "";
            nome.textContent = "";
            botoes();
            erro(e);
          });
        }
        async function listar(t = "Contando as fotos da pasta") {
          if (!pasta) return;
          conta.textContent = "";
          andar(t + "…");
          await R.pedir(d, [["LISTAR", "app-lista.tsv", pasta]], (a, b) => andar(b ? quantasJa(t, a, b, lista) : t + "…", a, b));
          editadas = await R.lerJson(d, "editadas.json");
          await lembrarEndereco(pasta);
          lista = R.tabela(await R.ler(d, "app-lista.tsv"));
          fotos = separarFotos(lista, editadas, separadas);
          corrigidas = fotos.prontas.filter(f => editadas[f.uuid].trocar || corrigidaDepois(f, editadas[f.uuid]));
          conta.textContent = resumo(fotos, resta(), corrigidas, editadas);
          ens.hidden = !fotos.prontas.length;
          if (!pares.childElementCount) [tit, quantas, barra.no, aviso].forEach(x => (x.hidden = true));
          if (!pares.childElementCount) await mostrarVistas();
          if (trab.etapa !== "editar" || trab.parado)
            await telaEmDia({ d, pasta, pares, prontas: fotos.prontas, editadas, mostrar: andar, temErro, par });
          arrumar(pares, editadas);
          erros.pintar();
        }
        // a janela do Windows escolhe a pasta; o robô acha onde ela fica e coloca no Lightroom as fotos que faltam
        async function escolher() {
          let dir;
          try {
            dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "read" });
          } catch (e) {
            return erro(e);
          }
          pasta = "";
          salvo = parar = false;
          fora = 0;
          corrigindo = null;
          fotos = { novas: [], prontas: [], semOriginal: 0 };
          corrigidas = [];
          pares.replaceChildren();
          quais.replaceChildren();
          conta.textContent = "";
          nome.textContent = dir.name;
          travarAbrir(async () => {
            andar("Olhando a pasta escolhida…");
            const { total, provas, partes } = await R.olharPasta(dir);
            if (!total) throw new Error("Não achei fotos nesta pasta. Escolha a pasta onde estão as fotos do colégio.");
            if (total > R.MUITAS) throw new Error("Esta pasta tem fotos demais. Escolha a pasta de um colégio só.");
            await R.escrever(d, "app-achar.txt", [dir.name, ...provas].join("\n") + "\n");
            const t = "Achando a pasta no computador…";
            andar(t);
            await R.pedir(d, [["ACHAR", "app-achar.txt", "app-achada.txt"]], () => andar(t));
            const l = ((await R.ler(d, "app-achada.txt")) || "").split(/\r?\n/).filter(Boolean);
            if (!l.length) throw new Error("O robô não achou esta pasta nos discos deste computador.");
            const qual = async c => {
              await lembrarEndereco(c, dir);
              return partes.length > 1 && R.pastaDasOriginais(c) === c ? perguntarParte(c, partes, total) : abrirPasta(c);
            };
            if (l.length === 1) return qual(l[0]);
            // duas pastas iguais (uma é cópia da outra): só a pessoa sabe qual é
            quais.append(
              el("b", "", "Há mais de uma pasta igual a esta. Qual é a certa?"),
              ...l
                .sort((a, b) => ehCopia(a) - ehCopia(b))
                .map(c => U.mkBtn(c + (ehCopia(c) ? " (é uma cópia)" : ""), "", () => void travarAbrir(async () => qual(c)).catch(erro)))
            );
          }).catch(erro);
        }
        // a pasta do colégio tem várias dentro: só entram no Lightroom as fotos que a pessoa quer editar
        function perguntarParte(c, partes, total) {
          nome.textContent = c;
          quais.replaceChildren(...qualParte(c, partes, total, onde => void travarAbrir(() => abrirPasta(onde)).catch(erro)));
        }
        async function abrirPasta(escolhida) {
          const c = R.pastaDasOriginais(escolhida);
          if (!c) throw new Error("Esta é a pasta das fotos prontas. Escolha a pasta das fotos originais.");
          quais.replaceChildren();
          nome.textContent = c;
          fora = 0;
          await anotar({ etapa: "abrir", pasta: c, grupo: trab.grupo });
          await ateOFim(async () => {
            await colocar(c, 0, andar);
            pasta = c;
            await listar();
          }, andar);
          await anotar({ ...trab, etapa: "pasta" });
          if (c !== escolhida) conta.textContent += " · Você escolheu a EDITADA (fotos prontas): abri a pasta das originais";
        }
        // põe no Lightroom até n fotos da pasta que ainda não estão lá (0 = só conta) e anota quantas ficaram de fora
        async function colocar(c, n, mostrar) {
          const t = n ? "Colocando as fotos no Lightroom…" : "Vendo quantas fotos a pasta tem…";
          const inicio = Date.now();
          mostrar(t);
          const [r] = await R.pedir(d, [["IMPORTAR", c, n]], (a, b) => {
            const falta = quantoFalta(b ? a / b : 0, Date.now() - inicio);
            mostrar(n && b ? `${t} ${a} de ${b}${falta ? ", " + falta : ""}` : t, a, b);
          });
          const x = respostaImportar(r);
          fora = x.fora;
          if (x.ruins) U.toast(plural(x.ruins, "foto o Lightroom não aceitou", "fotos o Lightroom não aceitou"), true);
        }
        // a quantidade que a pessoa pediu vira a lista das fotos deste trabalho; se faltar foto no Lightroom, coloca antes
        async function reunir() {
          const falta = trab.quantas - fotos.novas.length;
          if (falta > 0 && fora) {
            abrindo = true;
            try {
              await colocar(pasta, falta, (...x) => {
                if (parar) throw new Error("Parado.");
                barra.mostrar(...x);
              });
            } finally {
              abrindo = false;
            }
            await listar();
            mostrarAndamento();
          }
          const so = fotos.novas.slice(0, trab.quantas).map(f => f.uuid);
          await anotar({ ...trab, quantas: undefined, so, total: so.length });
        }
        const olharVida = async () => {
          ligado = await R.vivo(d);
          velho = ligado && (await R.versao(d)) < 2.6;
          lig.className = "lr-lig" + (ligado && !velho ? " on" : "");
          // o robô só acorda na tela Biblioteca: se o Lightroom abrir em Revelação, ele não liga (visto em 27/12/2026)
          ligTxt.textContent = velho
            ? "Feche e abra o Lightroom uma vez, para o robô se atualizar"
            : ligado
              ? "Lightroom ligado neste computador"
              : "Abra o Lightroom e clique em Biblioteca, no alto";
          if (!ocupado) {
            if (ligado) agora.esconder();
            else agora.mostrar("Esperando o Lightroom ligar…");
          }
          if (volta && ligado && !velho && !ocupado) void continuar();
          botoes();
        };
        const lembrar = async () => {
          separadas = await R.lerJson(d, "separadas.json");
          if ((await R.ler(d, "trabalho.json")) !== null) trab = await R.lerJson(d, "trabalho.json");
          else {
            const c = R.salvamentoCortado((await R.ler(d, "registro.txt")) || "");
            if (c) trab = { etapa: "editar", pasta: c, so: [], salvar: true };
          }
          fora = trab.fora || 0;
          volta = !!trab.pasta;
          if (volta) nome.textContent = trab.pasta;
        };
        lembrar()
          .catch(erro)
          .then(() => {
            if (!aberta) return;
            vigia = setInterval(() => olharVida().catch(() => {}), 4000);
            return olharVida();
          })
          .catch(erro);

        let comeco = 0;
        let jaIam = 0; // as que já estavam prontas antes de começar não contam no tempo que falta
        const partida = (t, ja = 0) => {
          comeco = Date.now();
          jaIam = ja;
          aviso.textContent = t;
        };
        // o que está fazendo agora, na barra; quantas já foram, o nome da foto da vez e quanto falta, em cima
        const anda = (feitas, total, t, f) => {
          const falta = quantoFalta(total > jaIam ? (feitas - jaIam) / (total - jaIam) : 0, Date.now() - comeco);
          quantas.textContent = `${Math.floor(feitas).toLocaleString("pt-BR")} de ${plural(total, "foto", "fotos")}${f ? " · " + nomeFoto(f) : ""}${falta ? " · " + falta : ""}`;
          barra.mostrar(t, feitas, total);
        };
        const url = b => {
          urls.push(URL.createObjectURL(b));
          return urls.at(-1);
        };
        const erros = errosDe({
          d,
          url,
          pasta: () => pasta,
          editadas: () => editadas,
          separadas: () => separadas,
          prontas: () => fotos.prontas,
          travar,
          usar: f => (ocupado ? f() : travar(f)),
          corrigir,
          separar,
          espera: x => esperaPessoa(x),
          mudou: f => corrigidas.some(x => x.uuid === f.uuid) || corrigidas.push(f),
          // consertou: a foto do cartão troca na hora
          nova: (f, [antes, depois]) => par(f, [antes || primeira(pares, f), depois].filter(Boolean)).then(() => arrumar(pares, editadas)),
          fim: () => botoes(),
          mostrar: (...x) => agora.mostrar(...x),
          parou: () => parar,
          erro
        });
        pares.before(erros.no, bVer);
        const procurarErros = async () => {
          parar = false;
          procurando = true;
          await erros.procurar().finally(() => (procurando = false));
          await travar(listar);
        };
        // como: a foto quando a imagem foi feita; guardar: falso para as que já estavam guardadas
        async function par(f, imagens, como = comoFicou(editadas[f.uuid]), guardar = true) {
          const l = await naMemoria(imagens);
          const c = cartao(f, l, {
            url,
            erro,
            corrigir,
            desfazer,
            separadas: () => separadas,
            editada: f => editadas[f.uuid],
            ficar: (f, ficou) => separar([f], ficou),
            consertar: f => erros.abrir([f]),
            ver: (f, reduzida, ponto, acao) => abrirLupa({ d, f, reduzida, ponto, acao }),
            faltaSalvar: f => corrigidas.some(x => x.uuid === f.uuid) || !!editadas[f.uuid].trocar
          });
          c.vista = { imagens: l, como };
          porNaTela(pares, c);
          if (guardar) await guardarVista(d, pasta, f, l, esperaPessoa, como);
        }
        const esperaPessoa = x => (separadas[chave(x)] || {}).ficou === "espera" || temErro(editadas[x.uuid]);
        // a página recarregou ou o trabalho parou: as fotos que já tinham aparecido voltam para a tela
        async function mostrarVistas() {
          for (const { f, imagens, como } of await vistasDe(d, pasta)) {
            if (temErro(editadas[f.uuid])) await erros.por(f, imagens);
            else if (editadas[f.uuid] || separadas[chave(f)]) await par(f, imagens, como || null, false);
          }
          erros.pintar();
          if (!pares.childElementCount || (trab.etapa === "editar" && !trab.parado)) return;
          tit.textContent = "Fotos para você olhar";
          tit.hidden = false;
        }
        const desfazer = f =>
          travar(async () => {
            agora.mostrar("Desfazendo nesta foto…");
            await R.escrever(d, "app-desfazer.txt", f.uuid + "\n");
            const [r] = await R.pedir(d, [["DESFAZER", "app-desfazer.txt"]]);
            if (!/: 1 desfeitas/.test(r)) throw new Error("O Lightroom não guardou o antes desta foto.");
            delete editadas[f.uuid];
            await R.escrever(d, "editadas.json", JSON.stringify(editadas));
            await listar();
          }, aviso);
        // tira do lote ou junta de novo. O arquivo original nunca sai do lugar.
        async function separar(l, ficou) {
          l.forEach(f => marcar(separadas, f, ficou, U.todayStr()));
          await R.escrever(d, "separadas.json", JSON.stringify(separadas));
          if (!ocupado && ligado)
            await travar(async () => {
              await avisarSeparadas(d, separadas, agora.mostrar);
              await listar();
            }, aviso);
        }
        // abre a foto em Revelação na hora; o robô para no fim do grupo e espera
        async function corrigir(f) {
          corrigindo = f;
          if (ocupado) {
            parar = true;
            aviso.textContent = "O robô termina este grupo de fotos e espera você.";
          }
          botoes();
          passoTit.scrollIntoView({ block: "nearest" });
          if (!ocupado) agora.mostrar(`Abrindo a ${nomeFoto(f)} no Lightroom…`);
          if (!(await R.abrirFoto(d, f.uuid).finally(() => ocupado || agora.esconder())))
            throw new Error(`Não consegui abrir a foto sozinho. No Lightroom, abra a ${nomeFoto(f)} em Revelação.`);
        }
        async function continuarCorrigida() {
          const f = corrigindo;
          corrigindo = null;
          try {
            await ensinar();
          } catch (e) {
            corrigindo = f;
            botoes();
            throw e;
          }
          erros.resolvida(f);
          await erros.gravar();
          if (trab.parado) await trabalhar(null);
        }

        // um grupo de fotos: estilo → prévia → olhar → conta → gravar
        async function grupo(l, op, amostras, aprendido, aoAndar) {
          const { olharFoto } = await import("./lr-olhar.js");
          const ids = l.map(f => f.uuid).join("\n") + "\n";
          await Promise.all(["app-previa", "app-antes", "app-depois"].map(s => R.limpar(d, s)));
          await R.escrever(d, "app-grupo.txt", ids);
          await R.escrever(d, "app-amostra.txt", amostras.map(f => f.uuid).join("\n") + "\n");
          if (op.reto) await R.escrever(d, "app-inteira.txt", l.map(f => linhaPedido(f.uuid, SEM_CORTE)).join("\n") + "\n");
          // cada passo: o pedido, onde a barra começa, até onde vai e o que ela diz
          const passos = [
            [["EXPORTAR", "app-amostra.txt", "app-antes", 900, 85], 0, 0.05, "Guardando como as fotos estavam"],
            [["ESTILO", "app-grupo.txt", ESTILO], 0.05, 0.25, "Aplicando o estilo do estúdio"],
            ...(op.reto ? [[["AJUSTAR", "app-inteira.txt", "Robo Z7"], 0.25, 0.28, "Abrindo as fotos inteiras"]] : []),
            [["LISTAR", "app-lista.tsv", pasta], 0.28, 0.3, "Lendo os ajustes das fotos"]
          ];
          aoAndar(0, passos[0][3]);
          await R.pedir(
            d,
            passos.map(p => p[0]),
            (a, b, k) => {
              const [, de, ate, t] = passos[k];
              aoAndar(de + (b ? ((ate - de) * a) / b : 0), t, b === l.length ? l[Math.min(a, b - 1)] : null);
            }
          );
          const previas = await R.exportarAosPoucos(d, l, "app-previa", (a, f) =>
            aoAndar(0.3 + (0.4 * a) / l.length, "Preparando as fotos para olhar", f)
          );
          const agora = new Map(R.tabela(await R.ler(d, "app-lista.tsv")).map(f => [f.uuid, f]));
          const feitas = {};
          const escuras = [];
          const olhadas = [];
          let i = 0;
          for (const f of l) {
            const arq = previas.get(f.uuid);
            const visto = arq && (await olharFoto(arq));
            const escura = visto && semFlash(visto.luz) && !separadas[chave(f)];
            if (escura) escuras.push(f);
            else if (visto) feitas[f.uuid] = contaDaFoto(agora.get(f.uuid) || f, visto, op, aprendido);
            if (feitas[f.uuid] && op.reto && !("CropLeft" in feitas[f.uuid])) Object.assign(feitas[f.uuid], corteDeAntes(f));
            if (feitas[f.uuid]) olhadas.push([agora.get(f.uuid) || f, visto]);
            aoAndar(0.7 + (0.2 * ++i) / l.length, "Olhando o rosto e a posição de cada pessoa", f);
          }
          const ks = Object.keys(feitas);
          if (!ks.length && !escuras.length) throw new Error("O Lightroom não conseguiu abrir estas fotos.");
          // sem flash: a foto volta para como estava e espera a pessoa dizer se fica
          if (escuras.length) await R.escrever(d, "app-desfazer.txt", escuras.map(f => f.uuid).join("\n") + "\n");
          const comErro = await erros.doGrupo(olhadas, feitas, op);
          await R.escrever(d, "app-ajustes.txt", ks.map(k => linhaPedido(k, feitas[k])).join("\n") + "\n");
          const fim = [
            [["AJUSTAR", "app-ajustes.txt", "Robo Z7"], "Gravando a cor e o corte no Lightroom"],
            [["EXPORTAR", "app-amostra.txt", "app-depois", 900, 85], "Montando o antes e depois"],
            ...(escuras.length ? [[["DESFAZER", "app-desfazer.txt"], "Montando o antes e depois"]] : []),
            ...comErro.pedidos.map(p => [p, "Consertando as fotos com erro"])
          ];
          aoAndar(0.9, fim[0][1]);
          await R.pedir(
            d,
            fim.map(x => x[0]),
            (a, b, k) => aoAndar(0.9 + (0.1 * (k + (b ? a / b : 0))) / fim.length, fim[Math.min(k, fim.length - 1)][1])
          );
          if (escuras.length) await separar(escuras, "espera");
          ks.forEach(k => (editadas[k] = { dia: U.todayStr(), sabendo: aprendido, ...comErro.ficha(k) }));
          await R.escrever(d, "editadas.json", JSON.stringify(editadas));
          await anotar({ ...trab, grupo: undefined });
          const [antes, depois] = [await R.exportadas(d, "app-antes"), await R.exportadas(d, "app-depois")];
          for (const f of amostras)
            if (feitas[f.uuid] && !comErro.tem(f) && antes.get(f.uuid) && depois.get(f.uuid))
              await par(f, [antes.get(f.uuid), depois.get(f.uuid)]);
          for (const f of escuras) await par(f, [previas.get(f.uuid)]);
          await comErro.mostrar();
          await Promise.all(["app-previa", "app-antes", "app-depois"].map(s => R.limpar(d, s)));
        }

        // o grupo que ficou pela metade volta para como estava antes, senão a cor seria somada duas vezes
        async function refazerGrupo() {
          if (!(trab.grupo || []).length) return;
          const meio = trab.grupo.filter(u => !editadas[u]);
          if (meio.length) {
            await R.escrever(d, "app-desfazer.txt", meio.join("\n") + "\n");
            await R.pedir(d, [["DESFAZER", "app-desfazer.txt"]], () => barra.mostrar("Voltando as fotos que ficaram pela metade…"));
          }
          await anotar({ ...trab, grupo: undefined });
        }

        const PODE_USAR = "Pode usar o computador. Se fechar o Lightroom ou faltar luz, continua de onde parou.";
        async function editar(op, aprendido) {
          const { so, total } = trab;
          const l = so ? fotos.novas.filter(f => so.includes(f.uuid)) : fotos.novas;
          if (!l.length) return;
          const ja = Math.max(0, total - l.length);
          const amostras = Math.max(2, Math.ceil(12 / Math.ceil(l.length / LOTE)));
          partida(PODE_USAR, ja);
          anda(ja, ja + l.length, ja ? "Continuando de onde parou" : "Começando");
          for (let i = 0; i < l.length && !parar; i += LOTE) {
            const g = l.slice(i, i + LOTE);
            await anotar({ ...trab, grupo: g.map(f => f.uuid) });
            await grupo(g, op, espalhadas(g, amostras), aprendido, (x, t, f) => anda(ja + i + x * g.length, ja + l.length, t, f));
            anda(ja + Math.min(i + LOTE, l.length), ja + l.length, "Grupo de fotos pronto");
          }
        }
        async function salvarEmAlta() {
          const salvando = "Salvando em alta na pasta EDITADA";
          tit.textContent = salvando;
          const ids = [...fotos.prontas, ...fotos.novas].filter(f => editadas[f.uuid] && !estaFora(separadas, f)).map(f => f.uuid);
          await R.escrever(d, "app-editada.txt", ids.join("\n") + "\n");
          const vendo = "Vendo quais já estão salvas";
          partida(PODE_USAR);
          quantas.textContent = "";
          barra.mostrar(vendo);
          await R.pedir(d, [["FALTAM", "app-editada.txt", "app-faltam.txt"]], (a, b) => barra.mostrar(vendo, a, b));
          const quem = new Map([...fotos.prontas, ...fotos.novas].map(f => [f.uuid, f]));
          const trocar = new Set(corrigidas.map(f => f.uuid));
          const semArquivo = ((await R.ler(d, "app-faltam.txt")) || "").split(/\r?\n/).filter(Boolean);
          const faltam = [...new Set([...semArquivo, ...trocar])];
          ids.filter(u => !faltam.includes(u)).forEach(u => (editadas[u].salva = true)); // o arquivo está lá
          await R.escrever(d, "editadas.json", JSON.stringify(editadas));
          const agoraEsta = new Map(fotos.prontas.map(f => [f.uuid, f]));
          const ja = ids.length - faltam.length;
          partida(PODE_USAR, ja);
          anda(ja, ids.length, salvando);
          let ruins = 0;
          // em grupos, para o “Parar” não ter que esperar todas
          for (let i = 0, n; i < faltam.length && !parar; i += n) {
            n = consertando() ? 3 : 8;
            const g = faltam.slice(i, i + n).filter(u => !agoraEsta.has(u) || !estaFora(separadas, agoraEsta.get(u)));
            if (!g.length) continue;
            const velhas = g.filter(u => trocar.has(u));
            if (velhas.length) {
              await R.escrever(d, "app-trocar.txt", velhas.join("\n") + "\n");
              await R.pedir(d, [["TROCAR", "app-trocar.txt"]], () => anda(ja + i, ids.length, salvando));
            }
            await R.escrever(d, "app-editada.txt", g.join("\n") + "\n");
            const [r] = await R.pedir(d, [["EDITADA", "app-editada.txt", "editada.tsv"]], a =>
              anda(ja + i + a, ids.length, salvando, quem.get(g[Math.min(a, g.length - 1)]))
            );
            ruins += (r.match(/(\d+) com erro/g) || []).reduce((s, x) => s + parseInt(x), 0);
            // guarda como cada foto estava ao ser salva: se a pessoa corrigir depois, o app percebe
            for (const u of g) {
              const { alta: _, trocar: __, ...e } = editadas[u];
              editadas[u] = { ...e, salva: true, ...(agoraEsta.has(u) ? { alta: comoEsta(agoraEsta.get(u)) } : null) };
            }
            await R.escrever(d, "editadas.json", JSON.stringify(editadas));
          }
          if (parar) return;
          anda(ids.length, ids.length, "Tudo salvo");
          salvo = true;
          aviso.textContent = salvasEmAlta(ja, ruins);
        }

        // continuando: este trabalho já tinha começado antes de a janela abrir
        const mostrarAndamento = () => {
          [tit, quantas, barra.no, aviso].forEach(x => (x.hidden = false));
          agora.esconder();
        };
        // novo: { quantas } para editar, { so: [] } só para salvar; vazio segue o que estava anotado
        function trabalhar(novo, continuando) {
          const op = Object.fromEntries(Object.entries(caixas).map(([k, c]) => [k, c.checked]));
          parar = salvo = false;
          [tit, quantas, aviso].forEach(x => (x.hidden = false));
          tit.textContent = "Editando as fotos";
          quantas.textContent = aviso.textContent = "";
          return travar(async () => {
            if (!continuando)
              await anotar(novo ? { etapa: "editar", pasta, op, ...novo, grupo: trab.grupo } : { ...trab, op, parado: undefined });
            const salvar = trab.salvar ?? !trab.so; // o trabalho anotado pela versão antiga não dizia
            botoes();
            await ateOFim(async caiu => {
              // sem foto nova, olha de novo: a pessoa pode ter corrigido mais alguma com esta tela aberta
              if (continuando || caiu || trab.grupo || !trab.quantas) {
                barra.mostrar(continuando || caiu ? "Vendo onde parou…" : "Olhando as fotos no Lightroom…");
                if (continuando && !caiu)
                  await R.esperarLivre(d, (a, b) => barra.mostrar("O Lightroom está terminando o que já tinha começado…", a, b));
                editadas = await R.lerJson(d, "editadas.json");
                await refazerGrupo();
                await listar();
                mostrarAndamento();
              }
              if (trab.quantas) await reunir();
              // o que a pessoa corrigiu até aqui já vale para estas
              const { texto, aprendeu } = await aprenderEGuardar(d, fotos.prontas, editadas);
              if (aprendeu) U.toast(texto);
              await editar(op, (await R.lerJson(d, "aprendido.json")).ajustes || {});
              await avisarSeparadas(d, separadas, barra.mostrar);
              if (salvar && op.alta && !parar && fotos.prontas.length + fotos.novas.length) await salvarEmAlta();
            }, barra.mostrar);
            if (corrigindo) aviso.textContent = "O robô espera você. Ele guarda a sua correção e aprende a partir de 3 fotos corrigidas.";
            else if (parar) aviso.textContent = "Parado. Toque em “Continuar de onde parou” quando quiser.";
            else if (!salvo) aviso.textContent = "Olhe, corrija ou separe. Depois salve em alta ou siga para as próximas.";
            tit.textContent = corrigindo ? "Parado para você corrigir" : parar ? "Parado" : "Pronto";
            if (parar) await anotar({ ...trab, parado: true });
            else if (salvo && !fora && !fotos.novas.some(f => !editadas[f.uuid] && !estaFora(separadas, f))) await fim();
            else await anotar({ etapa: "pasta", pasta });
            await avisarSeparadas(d, separadas, barra.mostrar);
            barra.esconder();
            await listar();
          }).catch(async e => {
            tit.textContent = "Parou";
            barra.esconder();
            aviso.textContent = `${(e && e.message) || "Não deu certo."} O que já foi feito está guardado.`;
            await anotar({ ...trab, parado: true }).catch(() => {});
            botoes();
            if (!parar) erro(e);
          });
        }
        const ensinar = onde =>
          travar(async () => {
            resp.textContent = "";
            await listar("Comparando com as suas correções");
            resp.textContent = (await aprenderEGuardar(d, fotos.prontas, editadas)).texto;
          }, onde);
      }
      ligarLightroom(corpo, painel, erro).catch(erro);
    },
    { div: true, wide: true, fixa: true, onClose: fechar }
  );
}
