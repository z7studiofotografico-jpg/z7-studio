// 2️⃣ Separar os alunos (23/12/2026, pedido do Adriano): um botão só, no lugar de "Separar pela ficha" e "Separar por
// rosto". O app lê as fotos do ensaio, junta as do mesmo aluno pelo rosto e usa a foto da ficha (o papel branco) para
// saber onde cada aluno começa. Depois a tela "Qual é o nome deste aluno?" (nomear-alunos.js) mostra o rosto e a ficha,
// vocês confirmam o nome, e o app cria a pasta de cada um. Tudo roda no computador: sem o Claude e sem custo.
import { el, title, sheet, field, sel } from "./ui.js";
import * as U from "./util.js";
import { lerColegios } from "./leitura-unica.js";
import { acharPapel, fotoDaFicha, idFicha } from "./fichas.js";
import { confirmar, escolher } from "./confirmar.js";
import { barraDe } from "./lr-barra.js";
import { rostosDaFoto, abrirImagem, carregar } from "./rostos-motor.js";
import { montarAlunos } from "./rostos-separar.js";
import { ehCopia } from "./quem-esta.js";
import { juntarPelaFicha } from "./juntar-pela-ficha.js";
import { horaDaFoto, naOrdem } from "./hora-da-foto.js";
import { ligarLeitura, desligarLeitura, lerFicha, podeSerFicha, sozinho } from "./ler-ficha.js";
import {
  AVULSO,
  semCadastro,
  nomeDoTrabalho,
  pastasJaFeitas,
  fotosComNome,
  numerosComNome,
  oQueTem,
  esquecerTrabalho
} from "./so-separar.js";
import { separarPorFicha, chavePasta, guardarPasta, arquivoDaPasta, natural, liberar, anoDaPasta, enderecoDe } from "./fichas-separar.js";

const FOTO = /\.(jpe?g|png|webp|heic|cr2|cr3|nef|arw)$/i;
const IMG = /\.(jpe?g|png|webp)$/i; // as que o navegador abre
const p2 = n => String(n).padStart(2, "0");
const maiorRosto = f => (f.rostos || []).filter(r => r.emb).sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0];

// fotos = [{ nome, papel, rostos }] na ordem dos nomes → { grupos: [{ fotos, fichas, duasFichas }], sobras: [nomes] } (puro)
export function juntarAlunos(fotos) {
  const { alunos } = montarAlunos(fotos);
  // nenhum rosto lido (motor fora do ar ou fotos só de papel): separa só pela ficha, como antes
  if (!alunos.length) {
    const { grupos, antes } = separarPorFicha(fotos.map(f => ({ name: f.nome, papel: f.papel })));
    return { grupos: grupos.map(g => ({ ...g, duasFichas: false })), sobras: antes };
  }
  const n = fotos.length;
  const dono = new Array(n).fill(-1);
  alunos.forEach((a, g) => a.fotos.forEach(i => (dono[i] = g)));
  const firme = dono.slice();
  // a ficha que tapou o rosto é do aluno da foto seguinte
  for (let i = n - 1; i >= 0; i--)
    if (fotos[i].papel && dono[i] < 0) {
      let j = i + 1;
      while (j < n && dono[j] < 0 && !fotos[j].papel) j++;
      if (j < n && dono[j] >= 0 && (!fotos[j].papel || j === i + 1)) dono[i] = dono[j];
    }
  // a mesma foto em RAW e em JPG fica junto
  const semExt = s => s.replace(/\.[^.]+$/, "").toUpperCase();
  const porNome = new Map();
  fotos.forEach((f, i) => dono[i] >= 0 && porNome.set(semExt(f.nome), dono[i]));
  fotos.forEach((f, i) => dono[i] < 0 && porNome.has(semExt(f.nome)) && (dono[i] = porNome.get(semExt(f.nome))));
  // foto sem rosto (de costas, tremida) no meio das fotos do mesmo aluno: é dele; na dúvida, sobra
  for (let i = 0; i < n; i++) {
    if (dono[i] >= 0) continue;
    let a = i - 1,
      b = i + 1;
    while (a >= 0 && firme[a] < 0) a--;
    while (b < n && firme[b] < 0) b++;
    if (a >= 0 && b < n && firme[a] === firme[b]) dono[i] = firme[a];
  }
  const grupos = alunos
    .map((_, g) => {
      const idx = fotos.map((_, i) => i).filter(i => dono[i] === g);
      const fic = idx.filter(i => fotos[i].papel);
      return {
        ini: idx[0],
        fotos: idx.map(i => fotos[i].nome),
        fichas: fic.map(i => fotos[i].nome),
        // duas fichas longe uma da outra: podem ser dois alunos parecidos (irmãos)
        duasFichas: fic.some((x, k) => k > 0 && x - fic[k - 1] > 1)
      };
    })
    .sort((a, b) => a.ini - b.ini);
  grupos.forEach(g => delete g.ini);
  return { grupos, sobras: fotos.filter((_, i) => dono[i] < 0).map(f => f.nome) };
}

// pasta que já é de um aluno ("26 -CIEP336- 01 - DAVI SIQUEIRA") ou que não é do ensaio: não entra na leitura
export const pastaDeFora = nome =>
  /^\d{0,2}\s*-.+-\s*\d+\s*-\s*\S/.test(nome) ||
  /^_/.test(nome) ||
  /^(quadro|boleto|certificado|calend[aá]rios?|professores|evento)$/i.test(nome);

// as fotos da pasta: as soltas e as de cada subpasta (uma por câmera, ou a EDITADA do Lightroom)
async function partesDaPasta(dir) {
  const soltas = [];
  const partes = [];
  for await (const [nome, h] of dir.entries()) {
    if (h.kind === "file") FOTO.test(nome) && soltas.push({ nome, h });
    else if (!pastaDeFora(nome)) {
      const fotos = [];
      for await (const [n2, h2] of h.entries())
        if (h2.kind === "file" && FOTO.test(n2) && !ehCopia(n2)) fotos.push({ nome: nome + "/" + n2, h: h2 });
      if (fotos.length) partes.push({ rotulo: "Pasta " + nome, editada: /^editada/i.test(nome), fotos });
    }
  }
  partes.sort((a, b) => natural(a.rotulo, b.rotulo));
  if (soltas.length) partes.unshift({ rotulo: "Fotos soltas nesta pasta", editada: false, fotos: soltas });
  // com as fotos editadas prontas, as da câmera ficam de fora (senão cada foto entraria duas vezes)
  const temEditada = partes.some(x => x.editada);
  partes.forEach(x => (x.usar = !temEditada || x.editada));
  return partes;
}

const paraMini = (canvas, lado, q = 0.7, corte) => {
  const [x, y, w, h] = corte || [0, 0, canvas.width, canvas.height];
  const r = Math.min(1, lado / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * r));
  c.height = Math.max(1, Math.round(h * r));
  c.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height);
  return c;
};
// o reconhecimento de rosto baixa um arquivo da internet: se não abrir, a pessoa decide (separar só pela ficha erra mais)
async function motorPronto(diz) {
  for (;;) {
    diz("Abrindo o reconhecimento de rosto…");
    try {
      await carregar();
      return true;
    } catch (e) {
      console.warn("[Z7] rosto", e);
    }
    diz("");
    const r = await escolher(
      "O reconhecimento de rosto não abriu",
      "Confira a internet e tente de novo. Só pela ficha, um aluno sem ficha fica junto com o anterior.",
      [
        { txt: "Tentar de novo", v: "de novo", cls: "btn-primary" },
        { txt: "Separar só pela ficha", v: "ficha" },
        { txt: "Cancelar", v: null }
      ]
    );
    if (r !== "de novo") return r === "ficha" ? false : null;
  }
}
// lê uma foto: tem ficha? que rostos tem? e uma miniatura
// comFicha: lê também a escrita da ficha (ficha: true/false, e o nome impresso nela)
export async function lerFoto(f, comRosto, comFicha) {
  const out = { nome: f.nome, papel: false, ficha: false, nomeLido: "", rostos: [], mini: "" };
  if (!IMG.test(f.nome)) return out;
  const file = await f.h.getFile();
  let canvas;
  try {
    if (comRosto) {
      const r = await rostosDaFoto(file);
      canvas = r.canvas;
      out.rostos = r.rostos.map(x => ({ emb: x.emb, box: x.box }));
      out.longe = r.longe;
    } else canvas = await abrirImagem(file);
  } catch (e) {
    console.warn("[Z7] rosto", e);
    canvas = await abrirImagem(file).catch(() => null);
    if (!canvas) return out;
  }
  const W = 200,
    H = Math.max(1, Math.round((canvas.height * W) / canvas.width));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(canvas, 0, 0, W, H);
  // a ficha é a foto de uma pessoa só: roupa branca numa foto de família não é papel
  out.papel = (!out.rostos.length || !!sozinho(out.rostos)) && !!acharPapel(x.getImageData(0, 0, W, H).data, W, H);
  const segura = comFicha && podeSerFicha(out.rostos, canvas.width, canvas.height);
  if (segura) {
    const r = await lerFicha(file, segura, canvas.width).catch(e => (console.warn("[Z7] ler a ficha", e), null));
    if (r) Object.assign(out, { ficha: r.ficha, nomeLido: r.nome });
  }
  out.mini = paraMini(canvas, 110).toDataURL("image/jpeg", 0.7);
  return out;
}
// o retrato do aluno (busto) para a tela do nome
async function retrato(h, rosto) {
  try {
    const canvas = await abrirImagem(await h.getFile());
    if (!rosto) return paraMini(canvas, 480).toDataURL("image/jpeg", 0.8);
    const b = rosto.box;
    const w = Math.min(canvas.width, b.w * 3.2),
      alt = Math.min(canvas.height, w * 1.18);
    const x = Math.min(Math.max(0, b.x + b.w / 2 - w / 2), canvas.width - w),
      y = Math.min(Math.max(0, b.y + b.h / 2 - alt * 0.42), canvas.height - alt);
    return paraMini(canvas, 480, 0.8, [x, y, w, alt]).toDataURL("image/jpeg", 0.8);
  } catch (_) {
    return "";
  }
}

const DESTINOS = [
  ["alugueis", "📄 Contrato do colégio", "aluguel de becas, certificado, canudo, kits"],
  ["formaturaAlunos", "🎓 Formatura", "venda posterior · Linha de Frente (depois das fotos)"],
  ["repasse", "🖼️ PR", "Paspatur, Kit PR e Kit Completo (a família escolhe)"]
];

// o ano que a Formatura usa agora: de outubro em diante, o ano que vem, se já houver colégio cadastrado nele (puro)
export function anoDaFormatura(meta, ano, mes = new Date().getMonth() + 1) {
  const anos = Object.keys((meta && meta.escolasAno) || {})
    .filter(k => Number(meta.escolasAno[k]) > 0)
    .map(k => Number(k.slice(k.lastIndexOf("|") + 1)));
  return mes >= 10 && anos.includes(ano + 1) ? ano + 1 : ano;
}

// o colégio que tem o nome na pasta das fotos; só quando não há dúvida (puro)
export function colegioDaPasta(insts, caminho) {
  const p = ` ${U.chave(caminho.split(/[\\/]/).pop())} `;
  const l = insts.filter(i => p.includes(` ${U.chave(i.nome)} `));
  const maior = Math.max(0, ...l.map(i => i.nome.length));
  const m = l.filter(i => i.nome.length === maior);
  return m.length === 1 ? m[0] : null;
}

// os campos "de que colégio, de que ano e para onde vão" → { box, ler() } (ler avisa o que falta e devolve null)
export async function escolhaDoColegio(C) {
  let insts = (await lerColegios(C)).slice();
  // só colégios ativos e sem nome repetido
  const vistos = new Set();
  insts = insts.filter(i => {
    const k = U.chave(i.nome || "");
    if (i.arquivado || (i.excluido && i.excluido.em) || !k || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  insts.sort((a, b) => natural(a.nome, b.nome));
  const sInst = sel(
    insts.map(i => [i.id, title(i.nome)]),
    "",
    "escolha o colégio"
  );
  const ano = el("input");
  ano.inputMode = "numeric";
  ano.value = String(new Date().getFullYear());
  const r = el("div", "row2");
  r.append(field("Colégio", sInst), field("Ano", ano));
  // Formatura no fim do ano: a turma entra no ano que vem, como os outros colégios desta temporada (25/12/2026)
  const dicaAno = el("p", "notice");
  dicaAno.hidden = true;
  let anoMexido = false;
  let metaForm = null;
  let anoPasta = 0; // o ano da pasta das fotos vale mais do que o palpite
  const sugerirAno = async () => {
    if (anoMexido) return;
    const Y = new Date().getFullYear();
    if (destino === "formaturaAlunos" && !metaForm) {
      const s = await C.FS.getDoc(C.FS.doc(C.db, "config", "formatura_meta")).catch(() => null);
      metaForm = (s && s.exists() && s.data()) || {};
      if (anoMexido) return;
    }
    const novo = anoPasta || (destino === "formaturaAlunos" ? anoDaFormatura(metaForm, Y) : Y);
    dicaAno.hidden = novo === Y;
    dicaAno.textContent = anoPasta
      ? `O ano ficou em ${novo}, como está na pasta das fotos. Confira.`
      : `O ano ficou em ${novo}, como os outros colégios de Formatura desta temporada. Se este for de ${Y}, troque aqui em cima.`;
    if (String(novo) === ano.value) return;
    ano.value = String(novo);
    sugerir();
  };
  ano.addEventListener("input", () => {
    anoMexido = true;
    dicaAno.hidden = true;
  });
  let destino = "";
  const dest = el("div", "cad-ops");
  const bts = DESTINOS.map(([k, t, sub]) => {
    const b = el("button", "cad-op");
    b.type = "button";
    b.setAttribute("aria-pressed", "false");
    const [ico, ...nm] = t.split(" ");
    b.append(el("span", "cad-op-ico", ico), el("b", null, nm.join(" ")), el("small", null, sub));
    b.onclick = () => {
      destino = k;
      bts.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      void sugerirAno();
    };
    dest.append(b);
    return b;
  });
  const dica = el("p", "notice");
  dica.hidden = true;
  // colégio com contrato no ano: lembra que os alunos vão para o Contrato do colégio
  const sugerir = async () => {
    dica.hidden = true;
    if (!sInst.value) return;
    const c = await C.FS.getDoc(C.FS.doc(C.db, "contratosColegio", `${sInst.value}_${Number(ano.value) || ""}`)).catch(() => null);
    if (c && c.exists()) {
      const R = await import("./contrato-colegio-regras.js");
      dica.textContent = `📄 Este colégio tem contrato em ${ano.value} (${R.textoPacote(c.data().pacotePadrao) || "kit"}). Os alunos vão para o Contrato do colégio?`;
      dica.hidden = false;
    }
  };
  sInst.addEventListener("change", sugerir);
  ano.addEventListener("change", sugerir);
  const fDest = el("div", "field");
  fDest.append(el("label", null, "Para onde vão esses alunos?"), dest, dica);
  const box = el("div");
  box.append(r, dicaAno, fDest);
  return {
    box,
    // o ano e o colégio que o endereço da pasta diz; a pessoa confere e pode trocar
    pelaPasta: caminho => {
      anoPasta = anoDaPasta(caminho);
      void sugerirAno();
      if (sInst.value) return;
      const i = colegioDaPasta(insts, caminho);
      if (!i) return;
      sInst.value = i.id;
      sInst.dispatchEvent(new Event("change"));
    },
    ler: () => {
      const inst = insts.find(i => i.id === sInst.value);
      const a = Number(ano.value) || 0;
      if (!inst) return void U.toast("Escolha o colégio.");
      if (a < 2000) return void U.toast("Confira o ano.");
      if (!destino) return void U.toast("Escolha para onde vão esses alunos (Contrato, Formatura ou PR).");
      return { inst, ano: a, destino };
    }
  };
}

// aoGuardar(grupo) abre a tela dos nomes com os alunos que acabaram de ser separados
// ja = { pasta: endereço, dir } quando vem do "Editar no Lightroom": abre com a pasta, o ano e o colégio já escolhidos
// aoFechar: a janela de trás atualiza os avisos (quem começou de novo não vê mais o aviso velho)
export function abrirSepararAlunos(C, aoGuardar, ja, aoFechar) {
  sheet(
    "2️⃣ Separar os alunos",
    async (p, close) => {
      p.classList.add("cad");
      p.append(
        el(
          "p",
          "hint",
          "O app junta as fotos de cada aluno pelo rosto e acha a foto da ficha. Depois você confirma o nome de cada um, e ele cria as pastas."
        )
      );
      if (!window.showDirectoryPicker) {
        p.append(el("p", "err", "Use o Chrome ou o Edge no computador (este navegador não abre pastas)."), U.mkBtn("Fechar", "", close));
        return;
      }
      let esc;
      try {
        esc = await escolhaDoColegio(C);
      } catch (e) {
        return C.handleErr(e);
      }
      // ✂️ trabalho para alguém de fora: só um nome escrito, sem cadastrar colégio nem aluno (28/12/2026)
      const nomeT = el("input");
      nomeT.maxLength = 60;
      nomeT.autocomplete = "off";
      nomeT.placeholder = "Ex.: Festa da Ana";
      const fNomeT = field("Nome do colégio ou da pessoa", nomeT);
      fNomeT.append(el("p", "hint", "Só para você achar este trabalho depois. O que faltar fica guardado neste computador."));
      let so = false;
      const modos = el("div", "cad-ops");
      [
        ["🎓", "Cadastrar os alunos", "de um colégio que já está no app"],
        ["✂️", "Só separar as fotos", "não cadastra colégio nem aluno"]
      ].forEach(([ico, t, sub], i) => {
        const b = el("button", "cad-op");
        b.type = "button";
        b.append(el("span", "cad-op-ico", ico), el("b", null, t), el("small", null, sub));
        b.onclick = () => {
          so = i === 1;
          pintarModo();
          if (so && !nomeT.value) nomeT.focus();
        };
        modos.append(b);
      });
      const pintarModo = () => {
        [...modos.children].forEach((b, i) => b.setAttribute("aria-pressed", String(so === (i === 1))));
        esc.box.hidden = so;
        fNomeT.hidden = !so;
      };
      pintarModo();
      const lerTudo = () => {
        if (!so) return esc.ler();
        const nome = nomeT.value.trim();
        if (nome) return { inst: { id: "", nome }, ano: 0, destino: AVULSO };
        U.toast("Escreva o nome do colégio ou da pessoa.");
        nomeT.focus();
      };
      const listaPartes = el("div", "sa-partes");
      const prog = el("p", "rr-prog");
      prog.setAttribute("role", "status");
      const barra = barraDe();
      let dir = null,
        partes = [],
        parar = false,
        rodando = false;
      const bPasta = U.mkBtn("📁 Escolher a pasta das fotos", "", async () => {
        try {
          dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" });
        } catch (_) {
          return;
        }
        await usarPasta(enderecoDe(dir.name) || dir.name);
      });
      async function usarPasta(caminho) {
        prog.textContent = "";
        barra.mostrar("Contando as fotos…");
        try {
          const feitas = await pastasJaFeitas(dir).catch(() => new Set());
          partes = (await partesDaPasta(dir)).filter(x => !feitas.has(x.rotulo.replace("Pasta ", "")));
        } catch (e) {
          return C.handleErr(e);
        } finally {
          barra.esconder();
        }
        prog.textContent = partes.length ? "" : "Nenhuma foto nessa pasta.";
        listaPartes.replaceChildren(el("b", null, "📁 " + dir.name));
        const antes = await oQueTem(dir).catch(() => null);
        if (antes) {
          listaPartes.append(avisoDeNovo(antes, caminho));
          // era um trabalho "só separar": volta para o mesmo jeito e o mesmo nome
          so = true;
          pintarModo();
          if (!nomeT.value) nomeT.value = title(antes.escola);
        }
        partes.forEach(x => {
          const l = el("label", "chk");
          const c = el("input");
          c.type = "checkbox";
          c.checked = x.usar;
          c.onchange = () => (x.usar = c.checked);
          l.append(c, document.createTextNode(` ${x.rotulo} · ${x.fotos.length} fotos`));
          listaPartes.append(l);
        });
        esc.pelaPasta(caminho);
        if (!nomeT.value) nomeT.value = nomeDoTrabalho(caminho).slice(0, 60);
      }
      // esta pasta já foi separada antes: continua de onde parou, ou começa tudo de novo
      function avisoDeNovo({ semNome, comNome, feitas }, caminho) {
        const q = (n, um, mais) => (n ? `${n} ${n > 1 ? mais : um}` : "");
        const no = el("div", "ens-aviso");
        const t = el("div");
        t.append(
          el("b", null, "Esta pasta já foi separada antes"),
          el(
            "span",
            null,
            [
              q(comNome, "nome dado", "nomes dados"),
              q(feitas, "pasta criada", "pastas criadas"),
              q(semNome, "pessoa sem nome", "pessoas sem nome")
            ]
              .filter(Boolean)
              .join(" · ")
          )
        );
        const b = U.mkBtn("🔄 Começar de novo", "", async () => {
          const sim = await confirmar(
            "Começar de novo?",
            "O app esquece os nomes e as pessoas desta pasta e separa tudo outra vez. Nenhuma foto é apagada nem muda de lugar agora.",
            { sim: "Começar de novo", nao: "Continuar como está" }
          );
          if (!sim) return;
          b.disabled = true;
          try {
            await esquecerTrabalho(dir);
            await usarPasta(caminho);
            U.toast("Pronto. Agora aperte Separar.");
          } catch (e) {
            b.disabled = false;
            C.handleErr(e);
          }
        });
        no.append(t, b);
        return no;
      }
      const bIr = U.mkBtn("Separar", "btn-primary", () => void separar());
      const bFechar = U.mkBtn("Fechar", "", () => {
        parar = true;
        close();
      });
      async function separar() {
        const e = lerTudo();
        if (!e) return;
        let arqs = partes.filter(x => x.usar).flatMap(x => x.fotos);
        if (!dir || !arqs.length) return U.toast("Escolha a pasta das fotos.");
        if (so) {
          const ja = await fotosComNome(dir);
          arqs = arqs.filter(x => !ja.has(x.nome));
          if (!arqs.length) return U.toast("Todas essas fotos já têm nome. Falta só criar as pastas.");
        }
        if (rodando) return;
        rodando = true;
        bIr.disabled = bPasta.disabled = true;
        // colégio grande demora: o computador não dorme no meio, e fechar a aba pede confirmação
        const acordado = navigator.wakeLock ? await navigator.wakeLock.request("screen").catch(() => null) : null;
        const segurar = ev => ev.preventDefault();
        window.addEventListener("beforeunload", segurar);
        const inicio = Date.now();
        try {
          const { perguntarSeArruma } = await import("./foto-leve.js");
          await perguntarSeArruma(C, dir, false, barra);
          if (parar) return;
          const comRosto = await motorPronto(t => (t ? barra.mostrar(t) : barra.esconder()));
          if (comRosto === null) return;
          barra.mostrar("Abrindo a leitura da ficha…");
          // sem ela o app separa como antes, só pelo rosto e pelo papel branco
          const comFicha =
            comRosto &&
            (await ligarLeitura().then(
              () => true,
              e => (console.warn("[Z7] ler a ficha", e), false)
            ));
          for (const [k, f] of arqs.entries()) {
            if (parar) return;
            if (!(k % 10)) barra.mostrar(`Vendo a hora de cada foto: ${k + 1} de ${arqs.length}`, k, arqs.length);
            f.hora = await f.h.getFile().then(horaDaFoto, () => 0);
          }
          arqs = naOrdem(arqs, natural);
          const fotos = [];
          for (const f of arqs) {
            if (parar) return;
            const k = fotos.length;
            const min = k > 9 ? Math.ceil((((Date.now() - inicio) / k) * (arqs.length - k)) / 60000) : 0;
            barra.mostrar(`Lendo as fotos: ${k + 1} de ${arqs.length} · ${f.nome.split("/").pop()}`, k, arqs.length);
            prog.textContent = (min ? `Falta${min > 1 ? "m" : ""} cerca de ${min} min. ` : "") + "Deixe esta janela aberta.";
            fotos.push({ ...(await lerFoto(f, comRosto, comFicha)), hora: f.hora });
          }
          prog.textContent = "";
          barra.mostrar("Juntando as fotos de cada aluno…");
          await new Promise(r => setTimeout(r, 30)); // a conta trava a tela: deixa a barra aparecer antes
          const { grupos, sobras } = fotos.some(f => f.ficha) ? juntarPelaFicha(fotos) : juntarAlunos(fotos);
          if (!grupos.length) return (prog.textContent = "Não achei nenhum aluno nessas fotos. Confira se escolheu a pasta certa.");
          const g = await guardar(e, fotos, arqs, grupos);
          await guardarPasta(chavePasta(e.inst.nome, e.ano, dir.name), dir);
          U.toast(
            `✅ ${grupos.length} ${so ? "pessoas separadas" : "alunos separados"}.` +
              (sobras.length ? ` ${sobras.length} fotos sem dono certo ficam na pasta, no mesmo lugar.` : "")
          );
          if (parar) return;
          close();
          aoGuardar && aoGuardar(g);
        } catch (e) {
          prog.textContent = "";
          C.handleErr(e);
        } finally {
          window.removeEventListener("beforeunload", segurar);
          barra.esconder();
          void desligarLeitura().catch(() => {});
          if (acordado) acordado.release().catch(() => {});
          rodando = false;
          bIr.disabled = bPasta.disabled = false;
        }
      }
      async function guardar({ inst, ano: a, destino }, fotos, arqs, grupos) {
        const { FS, db } = destino === AVULSO ? semCadastro(C) : C;
        const alu = destino === "alugueis";
        // separou de novo a mesma pasta: os que ainda não tinham nome saem, para não ficar em dobro
        const velhas = await FS.getDocs(
          FS.query(FS.collection(db, "fichas"), FS.where("escola", "==", inst.nome), FS.where("ano", "==", a))
        );
        // só separando, quem já tem nome fica, e os novos continuam a numeração dele
        const daqui = velhas.docs.filter(d => d.data().origem === dir.name && d.data().colNome === destino);
        const ficam = daqui.filter(d => destino === AVULSO && d.data().status === "confirmada");
        const jaTem = destino === AVULSO ? Math.max(0, ...(await numerosComNome(inst.nome, dir.name))) : 0;
        for (const d of daqui) if (!ficam.includes(d)) await FS.deleteDoc(d.ref || FS.doc(db, "fichas", d.id));
        const porNome = new Map(fotos.map(f => [f.nome, f]));
        const handle = new Map(arqs.map(f => [f.nome, f.h]));
        const agora = new Date().toISOString();
        const docs = [];
        for (const [i, g] of grupos.entries()) {
          barra.mostrar(`Guardando o aluno ${i + 1} de ${grupos.length}`, i, grupos.length);
          // o rosto de quem segura a ficha; nas outras fotos o maior rosto pode ser o de um parente
          const caras = l => l.map(n => porNome.get(n)).map(f => ({ f, r: maiorRosto(f) }));
          const segura = caras(g.fichas).filter(x => x.r);
          const melhor = (segura.length ? segura : caras([...g.fotos.filter(n => !g.fichas.includes(n)), ...g.fichas])).sort(
            (x, y) => (y.r ? y.r.box.w * y.r.box.h : 0) - (x.r ? x.r.box.w * x.r.box.h : 0)
          )[0];
          const pasta = `Aluno ${p2(jaTem + i + 1)} (${(g.fichas[0] || g.fotos[0])
            .split("/")
            .pop()
            .replace(/\.[^.]+$/, "")})`;
          const ficha = g.fichas[0] ? await fotoDaFicha(await handle.get(g.fichas[0]).getFile()) : null;
          const doc = {
            escola: inst.nome,
            instId: inst.id,
            ano: a,
            colNome: destino,
            pasta,
            arquivo: g.fichas[0] || "",
            fichas: g.fichas,
            img: ficha ? ficha.img : "",
            semPapel: !ficha || !ficha.achou,
            rosto: await retrato(handle.get(melhor.f.nome), melhor.r),
            minis: g.fotos.slice(0, 24).map(n => porNome.get(n).mini),
            duasFichas: g.duasFichas,
            ...(g.nomeLido ? { nomeLido: g.nomeLido, lido: { nome: title(g.nomeLido) } } : {}),
            n: jaTem + i + 1,
            total: jaTem + grupos.length,
            status: "nova",
            fotos: g.fotos,
            origem: dir.name,
            criadoEm: agora,
            por: C.me || ""
          };
          // o documento do Firebase cabe até 1 MB
          if (doc.img.length + doc.rosto.length + doc.minis.join("").length > 1000000) doc.minis = [];
          const id = idFicha(inst.nome, a, `${pasta}${alu ? " ALU" : ""} ${dir.name}`);
          await FS.setDoc(FS.doc(db, "fichas", id), doc);
          docs.push({ id, ...doc });
        }
        return { escola: inst.nome, instId: inst.id, ano: a, colNome: destino, fichas: docs };
      }
      const ac = el("div", "actions");
      ac.append(bIr, bFechar);
      p.append(modos, esc.box, fNomeT, bPasta, listaPartes, barra.no, prog, ac);
      if (!ja) return;
      const nome = ja.pasta.split("\\").pop();
      if (ja.dir && (await liberar(ja.dir).catch(() => false))) {
        dir = ja.dir;
        await usarPasta(ja.pasta);
      } else {
        esc.pelaPasta(ja.pasta);
        nomeT.value = nomeDoTrabalho(ja.pasta).slice(0, 60);
        prog.textContent = `Toque em “Escolher a pasta das fotos” e escolha a pasta “${nome}”.`;
      }
    },
    { div: true, wide: true, fixa: true, onClose: () => aoFechar && aoFechar() }
  );
}

// a foto da ficha de um aluno dividido, lida da pasta do computador (se ela estiver liberada)
export async function fichaDaPasta(dir, nome) {
  try {
    return (await fotoDaFicha(await (await arquivoDaPasta(dir, nome)).getFile())).img;
  } catch (_) {
    return "";
  }
}
// o retrato de um aluno dividido: abre a foto, acha o maior rosto e corta
export async function retratoDaPasta(dir, nome) {
  try {
    const h = await arquivoDaPasta(dir, nome);
    const { rostos } = await rostosDaFoto(await h.getFile()).catch(() => ({ rostos: [] }));
    return await retrato(h, maiorRosto({ rostos }));
  } catch (_) {
    return "";
  }
}
