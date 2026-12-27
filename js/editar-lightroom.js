// 1️⃣ Editar no Lightroom (23/12/2026, pedido do Adriano; tomou o lugar do "Editar em lote (Photoshop)").
// Um clique: o app escolhe a pasta, o robô dentro do Lightroom aplica o estilo do estúdio, o app olha cada foto
// (rosto, corpo e parede), faz a conta (lr-conta.js) e devolve cor, corte e alinhamento para o Lightroom gravar.
// Os originais nunca mudam, e cada foto guarda no Lightroom um retrato de "Antes do robo Z7" para poder desfazer.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { barraDe } from "./lr-barra.js";
import {
  ajusteCor,
  corte,
  geometria,
  linhaPedido,
  aprender,
  alturaDoCorte,
  oQueMudou,
  APRENDE,
  APRENDE_CORTE,
  CAMPOS_CORTE,
  SEM_CORTE
} from "./lr-conta.js";

const ESTILO = "Z7 Evento";
const LOTE = 24;
const COR = ["IncrementalTemperature", "SaturationAdjustmentOrange", "SaturationAdjustmentYellow", "Vibrance"];
const DIZER = {
  Exposure2012: ["mais escuro", "mais claro"],
  Highlights2012: ["menos brilho no claro", "mais brilho no claro"],
  Contrast2012: ["menos contraste", "mais contraste"],
  Clarity2012: ["mais suave", "mais marcado"],
  Texture: ["pele mais lisa", "mais textura"],
  Vibrance: ["cor mais calma", "cor mais viva"],
  IncrementalTemperature: ["mais frio", "mais quente"],
  SaturationAdjustmentOrange: ["menos laranja", "mais laranja"],
  Sharpness: ["menos nitidez", "mais nitidez"],
  CorteY: ["corte um pouco mais para cima", "corte um pouco mais para baixo"]
};
const nomeFoto = f =>
  f.arquivo
    .split(/[\\/]/)
    .pop()
    .replace(/\.\w+$/, "");
const ehCopia = c => / - c[oó]pia/i.test(c);
const num = v => (v == null || v === "nil" || v === "" ? 0 : Number(v));
const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

// quais fotos entram: fora cópia virtual, sem o arquivo original e as que o robô já editou
export function separarFotos(lista, editadas) {
  const r = { novas: [], prontas: [], semOriginal: 0 };
  for (const f of lista) {
    if (f.copia === "true" || /[\\/]EDITADA[^\\/]*[\\/]/i.test(f.arquivo || "")) continue;
    if (f.existe !== "sim") r.semOriginal++;
    else (editadas[f.uuid] ? r.prontas : r.novas).push(f);
  }
  return r;
}
// como a foto está agora no Lightroom, em números: cor, corte e quantas manchas foram tiradas
export const comoEsta = f =>
  Object.fromEntries([...Object.keys(APRENDE), ...CAMPOS_CORTE, "manchas"].filter(c => f[c] !== undefined).map(c => [c, num(f[c])]));
// a pessoa corrigiu esta foto depois que ela foi salva em alta?
export function corrigidaDepois(f, e) {
  const m = oQueMudou(e.alta || e.feito || {}, comoEsta(f));
  return m.cor || m.corte || m.manchas;
}
// 12 fotos espalhadas pela pasta, para o teste mostrar de tudo um pouco
export const espalhadas = (l, n) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(((i + 0.5) * l.length) / n)]));

// a conta de uma foto: do que o app viu para o que o Lightroom grava
export function contaDaFoto(foto, visto, op, aprendido) {
  const cor = ajusteCor(visto.pele, num(foto.Exposure2012), num(foto.Highlights2012), aprendido);
  // foto em RAW tem a temperatura em graus Kelvin: o ajuste relativo só vale para JPG
  if (num(foto.Temperature)) delete cor.IncrementalTemperature;
  for (const c of Object.keys(cor)) if (COR.includes(c) ? !op.pele : !op.rosto) delete cor[c];
  return { ...(op.reto ? geometria(corte(visto, (aprendido || {}).CorteY), foto.orientation, num(foto.focal)) : null), ...cor };
}

// o corte que a foto já tinha: volta quando o robô não acha como cortar melhor
export const corteDeAntes = f =>
  Object.fromEntries(
    ["CropLeft", "CropTop", "CropRight", "CropBottom", "CropAngle"].map(c => [
      c,
      f[c] === undefined || f[c] === "nil" ? SEM_CORTE[c] : num(f[c])
    ])
  );

// quanto falta, em palavras; vazio enquanto ainda não dá para calcular
export function quantoFalta(parte, passouMs) {
  if (parte < 0.03 || parte >= 1 || passouMs < 15000) return "";
  const min = Math.round((passouMs * (1 - parte)) / parte / 60000);
  if (min < 1) return "falta menos de 1 minuto";
  if (min < 60) return min === 1 ? "falta cerca de 1 minuto" : `faltam cerca de ${min} minutos`;
  return `faltam cerca de ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

export function abrirEditarLightroom() {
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

      // ---- 1ª vez: um botão só; a janela do navegador já abre no lugar certo ----
      async function comecar() {
        const d = await R.lembrarPasta();
        if (d && (await R.podeUsar(d))) return painel(d);
        corpo.replaceChildren();
        const agora = barraDe();
        const falta = el("p", "err");
        falta.setAttribute("role", "alert");
        const ligar = async () => {
          falta.textContent = "";
          bLigar.disabled = true;
          agora.mostrar("Esperando você confirmar na janela do navegador…");
          try {
            const x = d || (await R.escolherPasta());
            if (!x) falta.textContent = "Não achei o robô. Abra o Lightroom, clique em Biblioteca, no alto, e toque de novo.";
            else if (!(await R.podeUsar(x, true))) falta.textContent = "Faltou permitir. Toque de novo e escolha “Permitir”.";
            else return painel(x);
          } catch (e) {
            erro(e);
          }
          agora.esconder();
          bLigar.disabled = false;
        };
        const bLigar = U.mkBtn("Ligar ao Lightroom", "btn-primary", () => void ligar());
        const cliques = el("div", "lr-cliques");
        (d ? ["Permitir em todas as visitas"] : ["Selecionar pasta", "Permitir"]).forEach((t, i) => {
          if (i) cliques.append(el("span", "", "depois"));
          cliques.append(el("b", "", t));
        });
        corpo.append(
          el("b", "", d ? "Ligar de novo ao Lightroom" : "Só na primeira vez: ligar o app ao Lightroom"),
          el("p", "", "Deixe o Lightroom aberto e toque no botão."),
          bLigar,
          agora.no,
          falta,
          el("p", "hint", d ? "O navegador pergunta. Clique em:" : "O navegador pergunta duas vezes. Só clique em:"),
          cliques
        );
        if (!d) corpo.append(el("p", "hint", "A janela já abre no lugar certo. Não precisa procurar nem escrever nada."));
      }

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
        const nome = el("p", "lr-nome");
        const quais = el("div", "lr-quais");
        const conta = el("p", "hint");
        const agora = barraDe();
        const caixas = {};
        const ops = el("div", "lr-ops");
        const opcao = (k, t, sub) => {
          const l = el("label", "lr-op");
          const c = el("input");
          c.type = "checkbox";
          c.checked = true;
          caixas[k] = c;
          l.append(c, el("b", "", t), el("span", "", sub));
          return l;
        };
        const bTeste = U.mkBtn("Testar em 12 fotos", "btn-primary", () => void trabalhar(true));
        const bTudo = U.mkBtn("▶ Editar todas", "btn-primary", () => void trabalhar(false));
        // um botão vermelho por vez: quem já conhece pode pular o teste
        const bPular = U.mkBtn("Pular o teste", "", () => {
          testado = true;
          botoes();
        });
        const bts = el("div", "lr-bts");
        bts.append(bTeste, bPular, bTudo);
        const trilha = el("ol", "lr-trilha");
        const etapas = ["Pasta", "Fotos", "Editar"].map(x => el("li", "", x));
        trilha.append(...etapas);
        const passoTit = el("h3", "lr-passo");
        passoTit.setAttribute("aria-live", "polite");
        const passoTxt = el("p", "lr-passo-txt");
        const mais = el("details", "lr-mais");
        esq.append(lig, trilha, passoTit, passoTxt, nome, conta, agora.no, quais, bts, bPasta, mais);
        ops.append(
          opcao("reto", "Endireitar e centralizar a pessoa", "Sem cortar o capelo, as mãos nem os pés."),
          opcao("rosto", "Corrigir rosto claro demais", "Só nas fotos que precisam."),
          opcao("pele", "Pele natural", "Não deixa a pele laranja nem vermelha."),
          opcao("alta", "Salvar em alta na pasta EDITADA", "Os originais nunca são alterados.")
        );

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
        const pares = el("div", "lr-pares");
        const ens = el("div", "lr-ensinar");
        const resp = el("p");
        resp.setAttribute("role", "status");
        const bEns = U.mkBtn("Aprender com as minhas correções", "", () => void ensinar().catch(erro));
        ens.append(
          el("b", "", "🎓 Ensinar o robô"),
          el(
            "p",
            "",
            "No Lightroom, corrija a cor ou o corte de pelo menos 3 fotos que ele já editou e toque aqui. Ele compara e usa o seu jeito nas próximas."
          ),
          bEns,
          resp
        );
        // antes de começar, o lado direito diz o que vai aparecer ali
        const vazio = el("div", "lr-vazio");
        const quadros = el("div", "lr-quadros");
        quadros.setAttribute("aria-hidden", "true");
        quadros.append(el("span", "", "Antes"), el("span", "", "Depois"));
        vazio.append(quadros, el("b", "", "O antes e depois aparece aqui"));
        [tit, quantas, aviso, ens].forEach(x => (x.hidden = true));
        dir.append(tit, quantas, barra.no, aviso, bParar, vazio, pares);
        mais.append(el("summary", "", "Mais opções"), ops, ens);

        let fotos = { novas: [], prontas: [], semOriginal: 0 };
        let editadas = {};
        let corrigidas = []; // as que a pessoa corrigiu no Lightroom depois de salvas em alta
        let ligado = false;
        let velho = false;
        let testado = false; // já fez (ou pulou) o teste nesta pasta
        let salvo = false; // já salvou em alta nesta abertura
        // O trabalho fica anotado na pasta do robô: se faltar luz ou alguma janela fechar, o app abre e continua dali.
        // etapa (abrir, pasta, editar), pasta, op, so (as 12 do teste), total, testado, grupo (fotos no meio da edição), parado
        let trab = {};
        let abrindo = false; // ainda na escolha da pasta: nada foi editado, então o Parar larga tudo na hora
        let voltando = false; // está continuando esse trabalho agora
        let volta = false; // há um trabalho anotado esperando o Lightroom abrir
        const anotar = x => R.escrever(d, "trabalho.json", JSON.stringify((trab = x)));
        const fim = () => anotar(trab.grupo ? { grupo: trab.grupo } : {});
        // o passo em que a pessoa está: [número, título, o que fazer, botão]
        const passo = () => {
          if (ocupado && voltando) return [trab.etapa === "editar" ? 3 : 1, "Continuando de onde parou", "", null];
          if (quais.childElementCount) return [2, "Toque em uma opção", "", null];
          if (volta)
            return [
              trab.etapa === "editar" ? 3 : 1,
              "Abra o Lightroom",
              "Clique em Biblioteca, no alto dele. Assim que ligar, continua sozinho de onde parou.",
              null
            ];
          if (!pasta) return [1, "Escolha a pasta", "Toque no botão e escolha a pasta do colégio.", bPasta];
          const alta = caixas.alta.checked && !salvo && fotos.prontas.length;
          if (fotos.novas.length > 12 && !testado) return [3, "Teste primeiro", "Ele edita só 12 fotos, para você ver se gosta.", bTeste];
          if (fotos.novas.length)
            return [
              3,
              "Edite todas",
              caixas.alta.checked ? "Ele edita e já salva em alta na pasta EDITADA." : "Ele edita as fotos no Lightroom.",
              bTudo
            ];
          if (caixas.alta.checked && corrigidas.length)
            return [3, "Salve as corrigidas", "São as fotos que você corrigiu no Lightroom. Só elas são salvas de novo.", bTudo];
          if (alta) return [3, "Salve em alta", "As fotos já estão editadas. Falta só salvar.", bTudo];
          if (salvo) return [4, "Pronto", "As fotos em alta estão na pasta EDITADA, ao lado das originais.", bPasta];
          return fotos.prontas.length
            ? [4, "Pronto", "As fotos desta pasta já estão editadas no Lightroom.", bPasta]
            : [1, "Nenhuma foto aqui", "Não há fotos para editar nesta pasta. Escolha outra.", bPasta];
        };
        const mostrarPasso = () => {
          const [n, t, x, b] = passo();
          if (passoTit.textContent !== t) passoTit.textContent = t;
          passoTxt.textContent = ocupado ? "Espere a barra terminar." : x;
          passoTxt.hidden = !passoTxt.textContent;
          etapas.forEach((e, i) => {
            e.className = i + 1 < n ? "feito" : i + 1 === n ? "agora" : "";
            if (i + 1 === n) e.setAttribute("aria-current", "step");
            else e.removeAttribute("aria-current");
          });
          bTeste.hidden = b !== bTeste || ocupado;
          bPular.hidden = bTeste.hidden;
          bTudo.hidden = b !== bTudo || ocupado;
          bts.hidden = bTeste.hidden && bTudo.hidden;
          bPasta.hidden = ocupado || volta;
          bPasta.classList.toggle("btn-primary", b === bPasta);
          bPasta.textContent = pasta || n === 2 ? "Escolher outra pasta" : "📁 Escolher a pasta do colégio";
          nome.hidden = n === 1 && !ocupado && !pasta;
        };
        const botoes = () => {
          const pode = ligado && !ocupado && !!pasta;
          bTeste.disabled = !pode || !fotos.novas.length;
          bTudo.disabled = !pode || !(fotos.novas.length || (caixas.alta.checked && fotos.prontas.length));
          const segue = "▶ Continuar de onde parou";
          bTeste.textContent = trab.parado && trab.so ? segue : "Testar em 12 fotos";
          bTudo.textContent =
            trab.parado && !trab.so
              ? segue
              : fotos.novas.length || !fotos.prontas.length
                ? "▶ Editar todas"
                : corrigidas.length
                  ? `Salvar as corrigidas (${corrigidas.length.toLocaleString("pt-BR")})`
                  : `Salvar em alta (${fotos.prontas.length.toLocaleString("pt-BR")})`;
          bEns.disabled = !pode || !fotos.prontas.length;
          bPasta.disabled = ocupado || !ligado || velho;
          bParar.hidden = !ocupado;
          Object.values(caixas).forEach(c => (c.disabled = ocupado));
          mostrarPasso();
        };
        caixas.alta.onchange = botoes;

        const travar = async f => {
          ocupado = true;
          botoes();
          try {
            return await f();
          } finally {
            ocupado = voltando = false;
            agora.esconder();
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
        // o Lightroom fechou no meio: espera ele voltar e refaz só o que faltava
        async function ateOFim(f, mostrar) {
          for (let caiu = false; ; ) {
            try {
              if (caiu) await R.esperarLivre(d, (a, b) => mostrar("O Lightroom está terminando o que já tinha começado…", a, b));
              return await f(caiu);
            } catch (e) {
              if (!e.caiu) throw e;
              caiu = true;
              while (!(await R.vivo(d))) {
                if (parar) throw new Error("Parado.");
                mostrar("O Lightroom fechou. Abra de novo e clique em Biblioteca: continua sozinho de onde parou…");
                await R.esperar(1000);
              }
            }
          }
        }
        // abriu esta tela com um trabalho pela metade: continua sozinho
        async function continuar() {
          volta = false;
          voltando = true;
          const t = trab;
          nome.textContent = t.pasta;
          testado = !!t.testado;
          parar = false;
          Object.keys(t.op || {}).forEach(k => caixas[k] && (caixas[k].checked = t.op[k]));
          if (t.etapa === "editar" && !t.parado) {
            pasta = t.pasta;
            return trabalhar(!!t.so, true);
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
        async function listar() {
          if (!pasta) return;
          conta.textContent = "";
          andar("Contando as fotos da pasta…");
          await R.pedir(d, [["LISTAR", "app-lista.tsv", pasta]], (a, b) => andar("Contando as fotos da pasta…", a, b));
          editadas = await R.lerJson(d, "editadas.json");
          fotos = separarFotos(R.tabela(await R.ler(d, "app-lista.tsv")), editadas);
          corrigidas = fotos.prontas.filter(f => corrigidaDepois(f, editadas[f.uuid]));
          const t = [plural(fotos.novas.length, "foto para editar", "fotos para editar")];
          if (fotos.prontas.length) t.push(plural(fotos.prontas.length, "já editada", "já editadas"));
          if (corrigidas.length) t.push(plural(corrigidas.length, "corrigida por você", "corrigidas por você"));
          if (fotos.semOriginal) t.push(plural(fotos.semOriginal, "sem o arquivo original", "sem o arquivo original"));
          conta.textContent = t.join(" · ");
          ens.hidden = !fotos.prontas.length;
          if (!pares.childElementCount) [tit, quantas, barra.no, aviso].forEach(x => (x.hidden = true));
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
          testado = salvo = parar = false;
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
            const qual = c => (partes.length > 1 && R.pastaDasOriginais(c) === c ? perguntarParte(c, partes, total) : abrirPasta(c));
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
          const bt = (t, n, onde) =>
            U.mkBtn(`${t} · ${plural(n, "foto", "fotos")}`, "", () => void travarAbrir(() => abrirPasta(onde)).catch(erro));
          quais.replaceChildren(
            el("b", "", "Quais fotos você quer editar?"),
            ...partes.filter(([p]) => p).map(([p, n]) => bt(`📁 ${p}`, n, `${c}\\${p}`)),
            bt("Todas as pastas juntas", total, c)
          );
        }
        async function abrirPasta(escolhida) {
          const c = R.pastaDasOriginais(escolhida);
          if (!c) throw new Error("Esta é a pasta das fotos prontas. Escolha a pasta das fotos originais.");
          quais.replaceChildren();
          nome.textContent = c;
          const t = "Colocando as fotos no Lightroom…";
          andar(t);
          await anotar({ etapa: "abrir", pasta: c, grupo: trab.grupo });
          const r = await ateOFim(async () => {
            const inicio = Date.now();
            const [r] = await R.pedir(d, [["IMPORTAR", c]], (a, b) => {
              const falta = quantoFalta(b ? a / b : 0, Date.now() - inicio);
              andar(falta ? `${t} ${a} de ${b}, ${falta}` : t, a, b);
            });
            pasta = c;
            await listar();
            return r;
          }, andar);
          await anotar({ ...trab, etapa: "pasta" });
          if (c !== escolhida) conta.textContent += " · Você escolheu a EDITADA (fotos prontas): abri a pasta das originais";
          const ruins = Number((r.match(/(\d+) com erro/) || [])[1] || 0);
          if (ruins) conta.textContent += ` · ${plural(ruins, "o Lightroom não aceitou", "o Lightroom não aceitou")}`;
        }
        const olharVida = async () => {
          ligado = await R.vivo(d);
          velho = ligado && (await R.versao(d)) < 1.9;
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
          if ((await R.ler(d, "trabalho.json")) !== null) trab = await R.lerJson(d, "trabalho.json");
          else {
            const c = R.salvamentoCortado((await R.ler(d, "registro.txt")) || "");
            if (c) trab = { etapa: "editar", pasta: c, testado: true };
          }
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
        // o que está fazendo agora, na barra; quantas já foram e quanto falta, em cima
        const anda = (feitas, total, t) => {
          const falta = quantoFalta(total > jaIam ? (feitas - jaIam) / (total - jaIam) : 0, Date.now() - comeco);
          quantas.textContent = `${Math.floor(feitas).toLocaleString("pt-BR")} de ${plural(total, "foto", "fotos")}${falta ? " · " + falta : ""}`;
          barra.mostrar(t, feitas, total);
        };
        const imagem = (arq, alt) => {
          const i = el("img");
          i.alt = alt;
          i.src = URL.createObjectURL(arq);
          urls.push(i.src);
          return i;
        };
        async function par(f, antes, depois) {
          // copia para a memória: o arquivo da prévia é apagado logo depois
          const [a, b] = await Promise.all([antes, depois].map(async x => new Blob([await x.arrayBuffer()], { type: "image/jpeg" })));
          const c = el("div", "lr-par");
          const fs = el("div", "lr-fs");
          const nome = nomeFoto(f);
          fs.append(imagem(a, `${nome} antes`), imagem(b, `${nome} depois`));
          const des = U.mkBtn(
            "Desfazer nesta foto",
            "btn-sm",
            () =>
              void travar(async () => {
                agora.mostrar("Desfazendo nesta foto…");
                await R.escrever(d, "app-desfazer.txt", f.uuid + "\n");
                const [r] = await R.pedir(d, [["DESFAZER", "app-desfazer.txt"]]);
                if (!/: 1 desfeitas/.test(r)) throw new Error("O Lightroom não guardou o antes desta foto.");
                delete editadas[f.uuid];
                await R.escrever(d, "editadas.json", JSON.stringify(editadas));
                des.textContent = "Desfeita";
                des.dataset.fim = "1";
                await listar();
              })
                .then(() => (des.disabled = true))
                .catch(erro)
          );
          c.append(fs, el("small", "", nome), des);
          pares.prepend(c);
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
            [["LISTAR", "app-lista.tsv", pasta], 0.28, 0.3, "Lendo os ajustes das fotos"],
            [["EXPORTAR", "app-grupo.txt", "app-previa", 1400, 88], 0.3, 0.7, "Preparando as fotos para olhar"]
          ];
          aoAndar(0, passos[0][3]);
          await R.pedir(
            d,
            passos.map(p => p[0]),
            (a, b, k) => {
              const [, de, ate, t] = passos[k];
              aoAndar(de + (b ? ((ate - de) * a) / b : 0), t);
            }
          );
          const agora = new Map(R.tabela(await R.ler(d, "app-lista.tsv")).map(f => [f.uuid, f]));
          const previas = await R.exportadas(d, "app-previa");
          const feitas = {};
          let i = 0;
          for (const f of l) {
            const arq = previas.get(f.uuid);
            if (arq) feitas[f.uuid] = contaDaFoto(agora.get(f.uuid) || f, await olharFoto(arq), op, aprendido);
            if (arq && op.reto && !("CropLeft" in feitas[f.uuid])) Object.assign(feitas[f.uuid], corteDeAntes(f));
            aoAndar(0.7 + (0.2 * ++i) / l.length, "Olhando o rosto e a posição de cada pessoa");
          }
          const ks = Object.keys(feitas);
          if (!ks.length) throw new Error("O Lightroom não conseguiu abrir estas fotos.");
          await R.escrever(d, "app-ajustes.txt", ks.map(k => linhaPedido(k, feitas[k])).join("\n") + "\n");
          const fim = ["Gravando a cor e o corte no Lightroom", "Montando o antes e depois"];
          aoAndar(0.9, fim[0]);
          await R.pedir(
            d,
            [
              ["AJUSTAR", "app-ajustes.txt", "Robo Z7"],
              ["EXPORTAR", "app-amostra.txt", "app-depois", 900, 85]
            ],
            (a, b, k) => aoAndar(0.9 + 0.05 * (k + (b ? a / b : 0)), fim[k])
          );
          ks.forEach(k => (editadas[k] = { dia: U.todayStr(), feito: feitas[k] }));
          await R.escrever(d, "editadas.json", JSON.stringify(editadas));
          await anotar({ ...trab, grupo: undefined });
          const [antes, depois] = [await R.exportadas(d, "app-antes"), await R.exportadas(d, "app-depois")];
          for (const f of amostras)
            if (feitas[f.uuid] && antes.get(f.uuid) && depois.get(f.uuid)) await par(f, antes.get(f.uuid), depois.get(f.uuid));
          await Promise.all(["app-previa", "app-antes", "app-depois"].map(s => R.limpar(d, s)));
          return ks.length;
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
          partida(PODE_USAR, ja);
          anda(ja, ja + l.length, ja ? "Continuando de onde parou" : "Começando");
          for (let i = 0; i < l.length && !parar; i += LOTE) {
            const g = l.slice(i, i + LOTE);
            await anotar({ ...trab, grupo: g.map(f => f.uuid) });
            await grupo(g, op, so ? g : espalhadas(g, 2), aprendido, (x, t) => anda(ja + i + x * g.length, ja + l.length, t));
            anda(ja + Math.min(i + LOTE, l.length), ja + l.length, "Grupo de fotos pronto");
            while (pares.childElementCount > 12) pares.lastElementChild.remove();
          }
        }
        async function salvarEmAlta() {
          const salvando = "Salvando em alta na pasta EDITADA";
          tit.textContent = salvando;
          const ids = [...fotos.prontas, ...fotos.novas].filter(f => editadas[f.uuid]).map(f => f.uuid);
          await R.escrever(d, "app-editada.txt", ids.join("\n") + "\n");
          const vendo = "Vendo quais já estão salvas";
          partida(PODE_USAR);
          quantas.textContent = "";
          barra.mostrar(vendo);
          await R.pedir(d, [["FALTAM", "app-editada.txt", "app-faltam.txt"]], (a, b) => barra.mostrar(vendo, a, b));
          const trocar = new Set(corrigidas.map(f => f.uuid));
          const semArquivo = ((await R.ler(d, "app-faltam.txt")) || "").split(/\r?\n/).filter(Boolean);
          const faltam = [...new Set([...semArquivo, ...trocar])];
          const agoraEsta = new Map(fotos.prontas.map(f => [f.uuid, f]));
          const ja = ids.length - faltam.length;
          partida(PODE_USAR, ja);
          anda(ja, ids.length, salvando);
          let ruins = 0;
          // em grupos, para o “Parar” não ter que esperar todas
          for (let i = 0; i < faltam.length && !parar; i += LOTE) {
            const g = faltam.slice(i, i + LOTE);
            const velhas = g.filter(u => trocar.has(u));
            if (velhas.length) {
              await R.escrever(d, "app-trocar.txt", velhas.join("\n") + "\n");
              await R.pedir(d, [["TROCAR", "app-trocar.txt"]], () => anda(ja + i, ids.length, salvando));
            }
            await R.escrever(d, "app-editada.txt", g.join("\n") + "\n");
            const [r] = await R.pedir(d, [["EDITADA", "app-editada.txt", "editada.tsv"]], a => anda(ja + i + a, ids.length, salvando));
            ruins += (r.match(/(\d+) com erro/g) || []).reduce((s, x) => s + parseInt(x), 0);
            // guarda como cada foto estava ao ser salva: se a pessoa corrigir depois, o app percebe
            for (const u of g)
              if (agoraEsta.has(u)) editadas[u].alta = comoEsta(agoraEsta.get(u));
              else delete editadas[u].alta;
            await R.escrever(d, "editadas.json", JSON.stringify(editadas));
          }
          if (parar) return;
          anda(ids.length, ids.length, "Tudo salvo");
          salvo = true;
          aviso.textContent =
            "Pronto. As fotos em alta estão na pasta EDITADA, ao lado das originais." +
            (ja ? ` ${plural(ja, "já estava lá e ficou como estava", "já estavam lá e ficaram como estavam")}.` : "") +
            (ruins ? ` ${plural(ruins, "não pôde ser salva", "não puderam ser salvas")}.` : "");
        }

        // continuando: este trabalho já tinha começado antes de a janela abrir
        function trabalhar(teste, continuando) {
          const op = Object.fromEntries(Object.entries(caixas).map(([k, c]) => [k, c.checked]));
          parar = false;
          [tit, quantas, aviso].forEach(x => (x.hidden = false));
          tit.textContent = teste ? "Testando em 12 fotos" : "Editando as fotos";
          quantas.textContent = aviso.textContent = "";
          pares.replaceChildren();
          return travar(async () => {
            if (!continuando) {
              const segue = trab.parado && teste === !!trab.so;
              await anotar({
                etapa: "editar",
                pasta,
                op,
                so: segue ? trab.so : teste ? espalhadas(fotos.novas, 12).map(f => f.uuid) : undefined,
                total: segue ? trab.total : teste ? Math.min(12, fotos.novas.length) : fotos.novas.length,
                testado,
                grupo: trab.grupo
              });
            }
            await ateOFim(async caiu => {
              // sem foto nova, olha de novo: a pessoa pode ter corrigido mais alguma com esta tela aberta
              if (continuando || caiu || trab.grupo || !fotos.novas.length) {
                barra.mostrar(continuando || caiu ? "Vendo onde parou…" : "Olhando as fotos no Lightroom…");
                if (continuando && !caiu)
                  await R.esperarLivre(d, (a, b) => barra.mostrar("O Lightroom está terminando o que já tinha começado…", a, b));
                editadas = await R.lerJson(d, "editadas.json");
                await refazerGrupo();
                await listar();
                [tit, quantas, barra.no, aviso].forEach(x => (x.hidden = false));
                agora.esconder();
              }
              await editar(op, (await R.lerJson(d, "aprendido.json")).ajustes || {});
              if (!teste && op.alta && !parar && fotos.prontas.length + fotos.novas.length) await salvarEmAlta();
            }, barra.mostrar);
            if (parar) aviso.textContent = "Parado. Toque em “Continuar de onde parou” quando quiser.";
            else if (teste) aviso.textContent = "Teste pronto. Se gostou, toque em ▶ Editar todas.";
            else if (!salvo) aviso.textContent = "Pronto. As fotos já estão editadas no Lightroom.";
            tit.textContent = parar ? "Parado" : "Pronto";
            if (teste && !parar) testado = true;
            if (parar) await anotar({ ...trab, parado: true });
            else if (teste) await anotar({ etapa: "pasta", pasta, testado });
            else await fim();
            barra.esconder();
            await listar();
          }).catch(async e => {
            tit.textContent = "Parou";
            barra.esconder();
            aviso.textContent = `${(e && e.message) || "Não deu certo."} O que já foi feito está guardado.`;
            await anotar({ ...trab, parado: true }).catch(() => {});
            botoes();
            erro(e);
          });
        }

        const ensinar = () =>
          travar(async () => {
            resp.textContent = "Comparando com as suas correções…";
            try {
              await listar();
              const l = fotos.prontas.filter(f => (editadas[f.uuid] || {}).feito);
              const guardado = (await R.lerJson(d, "aprendido.json")).ajustes || {};
              const conta = { corte: 0, cor: 0, manchas: 0 };
              const mexidas = new Set();
              const pares = l.map(f => {
                const feito = editadas[f.uuid].feito;
                const agora = comoEsta(f);
                const m = oQueMudou(feito, agora);
                Object.keys(conta).forEach(k => m[k] && (conta[k]++, mexidas.add(f.uuid)));
                const y = o => ({ ...o, CorteY: alturaDoCorte(o, f.orientation) });
                return "CropLeft" in feito && alturaDoCorte(feito, f.orientation) !== undefined
                  ? { feito: y(feito), agora: y(agora) }
                  : { feito, agora };
              });
              if (!mexidas.size) {
                resp.textContent = "Não achei nenhuma foto corrigida. Corrija no Lightroom e toque aqui de novo.";
                return;
              }
              const cor = aprender(pares, guardado);
              const corte = aprender(pares, cor.novo, APRENDE_CORTE);
              const mudou = [...cor.mudou, ...corte.mudou];
              const novo = corte.novo;
              if (mudou.length) {
                // o que ele já aprendeu não conta duas vezes
                const usados = [...(cor.mudou.length ? Object.keys(APRENDE) : []), ...(corte.mudou.length ? CAMPOS_CORTE : [])];
                for (const f of l) {
                  const e = editadas[f.uuid];
                  if (!e.alta) e.alta = { ...e.feito };
                  for (const c of usados) if (c in e.feito) e.feito[c] = num(f[c]);
                }
                await R.escrever(d, "aprendido.json", JSON.stringify({ dia: U.todayStr(), ajustes: novo }));
                await R.escrever(d, "editadas.json", JSON.stringify(editadas));
              }
              const partes = [
                conta.corte && `${conta.corte} no corte`,
                conta.cor && `${conta.cor} na cor`,
                conta.manchas && `${conta.manchas} com espinha ou mancha tirada`
              ].filter(Boolean);
              resp.textContent =
                `Achei ${plural(mexidas.size, "foto corrigida", "fotos corrigidas")}: ${partes.join(", ")}. ` +
                (mudou.length
                  ? `Aprendi: ${mudou.map(c => DIZER[c][novo[c] > (guardado[c] || 0) ? 1 : 0]).join(", ")}. Vale para as próximas.`
                  : "Para ele aprender, corrija pelo menos 3 fotos para o mesmo lado.") +
                (conta.manchas ? " Espinha ele não tira sozinho, mas guarda as que você tirou." : "");
            } catch (e) {
              resp.textContent = "";
              throw e;
            }
          });
      }
      comecar().catch(erro);
    },
    { div: true, wide: true, fixa: true, onClose: fechar }
  );
}
