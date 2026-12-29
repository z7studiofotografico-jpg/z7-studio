// 🔎 Conferir as pastas dos alunos (16/12/2026, pedido do Adriano): depois de separar, confere à mão (sem gastar
// créditos do Claude) se cada pasta tem só as fotos daquele aluno. Roda no computador; as fotos não saem de lá.
//   1) Repetidas: a mesma foto duas ou mais vezes na pasta do aluno (mesmo tamanho e mesmo começo do arquivo).
//   2) Rostos: compara o rosto de cada foto com o rosto do aluno (a "média" das fotos dele). Foto que não parece o
//      aluno fica marcada, e se parecer outro aluno da turma o app diz quem.
//   3) Faltou um aluno (23/12/2026): em "Mover para…", "➕ Aluno novo" cadastra e cria a pasta dele.
// (29/12/2026, pedido do Adriano) janela da tela inteira: os alunos de um lado e as fotos grandes do outro, um aluno por
// vez. Tocar na foto abre a lupa; arrastar a foto para o nome de outro aluno também move.
// Para cada foto marcada: ✅ Está certo · ➡ Mover para outro aluno (ou _conferir) · 🗑 Apagar a repetida.
// Mover = copia para a outra pasta e tira desta. Nada muda sem você tocar e confirmar.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { confirmar } from "./confirmar.js";
import { barraDe } from "./lr-barra.js";
import { abrirLupa } from "./lr-lupa.js";
import { liberar } from "./fichas-separar.js";
import { semCadastro } from "./so-separar.js";
import { rostosDaFoto, abrirImagem } from "./rostos-motor.js";
import { ehCopia } from "./quem-esta.js";
import { centro, parecido, maisParecido } from "./rostos-separar.js";

// a foto com outros alunos: do evento, ou a cópia da foto em grupo
const deGrupo = nome => nome.startsWith("evento/") || ehCopia(nome);
const FOTO = /\.(jpe?g|png|webp)$/i;
const PROF = /^professor(es|as)?$/i;
export const LIMIAR = 0.42; // abaixo disso: não parece o aluno
export const OUTRO = 0.5; // parece outro aluno quando passa disso e fica bem acima do próprio

// as repetidas de uma lista [{ nome, chave }]: a 1ª fica, as outras com a mesma chave são repetidas (puro)
export function acharRepetidas(fotos) {
  const visto = new Map(),
    rep = [];
  fotos.forEach(f => {
    if (visto.has(f.chave)) rep.push({ nome: f.nome, igualA: visto.get(f.chave) });
    else visto.set(f.chave, f.nome);
  });
  return rep;
}
// o rosto do aluno: a média das fotos, refeita só com as que combinam com a 1ª média (uma foto errada não estraga) (puro)
export function rostoDoAluno(embs) {
  if (!embs.length) return null;
  const c0 = centro(embs);
  const bons = embs.filter(e => parecido(e, c0) >= LIMIAR);
  return centro(bons.length >= 2 ? bons : embs);
}
// as fotos que não parecem o aluno, e com quem parecem (puro). alunos = [{ nome, centro, fotos: [{ nome, emb }] }]
export function acharEstranhas(alunos) {
  const out = [];
  alunos.forEach((a, i) => {
    if (!a.centro) return;
    a.fotos.forEach(f => {
      if (!f.emb) return;
      const meu = parecido(f.emb, a.centro);
      if (meu >= LIMIAR) return;
      let melhor = null;
      alunos.forEach((b, j) => {
        if (j === i || !b.centro) return;
        const n = parecido(f.emb, b.centro);
        if (n >= OUTRO && n > meu + 0.08 && (!melhor || n > melhor.nota)) melhor = { nome: b.nome, nota: n };
      });
      out.push({ aluno: a.nome, foto: f.nome, nota: meu, pareceCom: melhor && melhor.nome });
    });
  });
  return out;
}

// a chave de cada foto. Só lê por dentro as que têm o mesmo tamanho de outra: as demais não podem ser repetidas
async function darChaves(fotos, passo) {
  const porTamanho = new Map();
  for (const f of fotos) {
    passo();
    const file = await f.fh.getFile();
    f.chave = file.size + ":" + f.nome;
    (porTamanho.get(file.size) || porTamanho.set(file.size, []).get(file.size)).push([f, file]);
  }
  for (const l of porTamanho.values()) if (l.length > 1) for (const [f, file] of l) f.chave = await chaveDoArquivo(file);
}
export async function chaveDoArquivo(file) {
  const pedaco = await file.slice(0, 65536).arrayBuffer();
  const h = await crypto.subtle.digest("SHA-1", pedaco);
  return file.size + ":" + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function miniatura(file, lado = 700) {
  try {
    return (await abrirImagem(file, lado)).toDataURL("image/jpeg", 0.75);
  } catch (_) {
    return "";
  }
}
// a foto solta que já tem cópia na pasta de alguém (foto em grupo) não está sem dono
async function semCopia(soltas, nasPastas, passo) {
  // pela marca, e não pelo tamanho: a cópia pode estar leve e a solta não
  const { marcaDaFoto } = await import("./foto-leve.js");
  const copias = new Set();
  for (const f of nasPastas.filter(x => ehCopia(x.nome))) copias.add(await marcaDaFoto(await f.fh.getFile()));
  const fica = [];
  for (const f of soltas) {
    passo();
    if (!copias.size || !copias.has(await marcaDaFoto(await f.fh.getFile()))) fica.push(f);
  }
  return fica;
}
// as fotos de uma pasta de aluno (a pasta e a subpasta "evento")
async function fotosDoAluno(h) {
  const out = [];
  for await (const [nome, fh] of h.entries()) {
    if (fh.kind === "file" && FOTO.test(nome)) out.push({ nome, dir: h, fh });
    else if (fh.kind === "directory" && nome.toLowerCase() === "evento")
      for await (const [n2, f2] of fh.entries())
        if (f2.kind === "file" && FOTO.test(n2)) out.push({ nome: "evento/" + n2, dir: fh, fh: f2, base: n2 });
  }
  out.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  return out;
}

// quem já foi separado nesta pasta e ainda não tem nome (passo 2): as fotos dele têm dono, só falta o nome
async function semNome(C, origem) {
  const ler = async ({ FS, db }) =>
    (await FS.getDocs(FS.query(FS.collection(db, "fichas"), FS.where("origem", "==", origem)))).docs.map(d => ({ ...d.data(), id: d.id }));
  const l = await Promise.all([ler(semCadastro(C)).catch(() => []), C.FS ? ler(C).catch(() => []) : []]);
  return l.flat().filter(f => f.status === "nova" || f.status === "lida");
}

// continuar(ficha): volta para o passo 2, no trabalho dessa pessoa. jaDir: a pasta que a tela de antes já tinha aberta
export function abrirConferirPastas(C, continuar, jaDir) {
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador para conferir as pastas.");
  sheet(
    "🔎 Conferir as pastas",
    (p, close) => {
      p.classList.add("cp-janela", "cp-inicio");
      const diz = el("p", "rr-prog");
      diz.setAttribute("role", "status");
      const barra = barraDe();
      const resumo = el("span", "cp-resumo");
      const soProblemas = el("label", "cp-filtro");
      const cx = el("input");
      cx.type = "checkbox";
      cx.checked = true;
      soProblemas.append(cx, document.createTextNode(" Mostrar só quem tem algo para conferir"));
      cx.onchange = () => desenhar();
      const bPasta = U.mkBtn("📁 Escolher a pasta das fotos", "btn-primary", () => escolher());
      const bRostos = U.mkBtn("🙂 Conferir os rostos", "", () => rostos());
      const bGrupo = U.mkBtn("👥 Fotos em grupo", "", () =>
        import("./fotos-grupo.js").then(m => m.abrirFotosEmGrupo(C, E.dir, () => void abrirPasta(E.dir))).catch(C.handleErr)
      );
      const bLeve = U.mkBtn("🪶 Peso e ordem", "", () =>
        import("./foto-leve.js")
          .then(m => m.abrirArrumar(C, E.dir, true, null, mudou => mudou && void abrirPasta(E.dir)))
          .catch(C.handleErr)
      );
      const tam = el("label", "cp-tam");
      const regua = el("input");
      Object.assign(regua, { type: "range", min: 200, max: 700, step: 20 });
      regua.value = localStorage.getItem("z7-cp-tamanho") || 340;
      regua.oninput = () => {
        corpo.style.setProperty("--cp-lado", regua.value + "px");
        localStorage.setItem("z7-cp-tamanho", regua.value);
      };
      tam.append(document.createTextNode("Tamanho das fotos "), regua);
      const acoes = el("div", "cp-topo");
      acoes.append(bPasta, bRostos, bGrupo, bLeve, tam, soProblemas, resumo);
      // de um lado os alunos, do outro as fotos do aluno escolhido
      const corpo = el("div", "cp-corpo");
      const falta = el("div", "ens-aviso");
      falta.hidden = true;
      const nomes = el("nav", "cp-nomes");
      nomes.setAttribute("aria-label", "Alunos");
      const lista = el("div", "cp-lista");
      corpo.append(nomes, lista);
      regua.oninput();
      const comeco = el(
        "p",
        "hint",
        "Escolha a pasta das fotos, a que tem uma pasta para cada pessoa. Serve para colégio e para qualquer outro trabalho. Nada muda sem você tocar."
      );
      const pe = el("div", "panel-actions");
      // sempre um botão só para seguir: conferir os rostos e, depois, terminar
      const bSeguir = U.mkBtn("Continuar: conferir os rostos →", "btn-primary fg-seguir", () => (E.rostosFeitos ? close() : void rostos()));
      pe.append(U.mkBtn("Fechar", "", close), bSeguir);
      p.append(acoes, comeco, barra.no, diz, falta, corpo, pe);
      const depois = [bSeguir, bRostos, bGrupo, bLeve, tam, soProblemas, corpo];
      depois.forEach(x => (x.hidden = true));
      const SOBRA = "📷 Fotos sem dono";
      const E = {
        dir: null,
        alunos: [],
        rep: new Map(),
        estranhas: new Map(),
        ok: new Set(),
        perguntou: new Set(),
        rostosFeitos: false,
        sel: ""
      };

      // as fotos abrem uma por vez, e só as que estão na tela: abrir todas juntas travava a janela
      const fila = [];
      let abrindo = false;
      const olho = new IntersectionObserver(
        l =>
          l.forEach(x => {
            if (!x.isIntersecting) return;
            olho.unobserve(x.target);
            fila.push(x.target);
            void abrirFila();
          }),
        { root: lista, rootMargin: "400px" }
      );
      async function abrirFila() {
        if (abrindo) return;
        abrindo = true;
        while (fila.length) {
          const im = fila.shift();
          if (!im.isConnected) continue;
          im.foto.mini ||= await im.foto.fh.getFile().then(miniatura, () => "");
          if (im.foto.mini) im.src = im.foto.mini;
          else im.alt = "Esta foto não abriu: " + im.foto.nome;
        }
        abrindo = false;
      }

      async function escolher() {
        let dir;
        try {
          dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" });
        } catch (_) {
          return;
        }
        await abrirPasta(dir);
      }
      async function abrirPasta(dir) {
        p.classList.remove("cp-inicio");
        if (!(await liberar(dir).catch(() => false))) return U.toast("Sem permissão para mexer nesta pasta.");
        bPasta.disabled = true;
        try {
          await ler(dir);
          // pergunta sozinho, uma vez por pasta: a pessoa não precisa lembrar do botão
          if (E.alunos.length && !E.perguntou.has(dir.name)) {
            E.perguntou.add(dir.name);
            const { perguntarSeArruma } = await import("./foto-leve.js");
            if (await perguntarSeArruma(C, dir, true, barra)) await ler(dir);
          }
        } catch (e) {
          diz.textContent = "Não consegui ler esta pasta. Confira se o disco está ligado e escolha de novo.";
          console.warn("[Z7] conferir pastas", e);
        } finally {
          barra.esconder();
          bPasta.disabled = false;
        }
      }
      async function ler(dir) {
        E.dir = dir;
        E.sel = "";
        E.ok = new Set();
        depois.forEach(x => (x.hidden = true));
        falta.hidden = true;
        E.alunos = [];
        E.rep = new Map();
        E.estranhas = new Map();
        E.rostosFeitos = false;
        diz.textContent = "";
        barra.mostrar("Contando as fotos…");
        const subs = [];
        const profs = [];
        let editada = null;
        const nasPastas = [];
        for await (const [nome, h] of dir.entries())
          if (h.kind === "directory" && !nome.startsWith("_") && !/^evento$/i.test(nome))
            /^editada/i.test(nome) ? (editada = editada || h) : (PROF.test(nome) ? profs : subs).push({ nome, h });
        subs.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
        if (!subs.length)
          return (diz.textContent =
            "Ainda não há pastas de alunos aqui. Se faltou criar, volte ao passo 2 e aperte “Criar as pastas”. Se já criou, escolha a pasta das fotos.");
        // PROFESSORES é pasta como as outras, mas tem gente misturada: não entra na conferência dos rostos
        for (const s of [...subs, ...profs])
          E.alunos.push({ nome: s.nome, h: s.h, fotos: await fotosDoAluno(s.h), prof: PROF.test(s.nome) });
        // o que sobrou depois de separar (na EDITADA ou solto na pasta) aparece aqui para ir para o aluno certo
        // (com a EDITADA, as fotos soltas são as originais da câmera: ficam de fora)
        // as de quem ainda não tem nome não são sobra: esperam o passo 2
        const esperam = await semNome(C, dir.name);
        const deQuem = new Set(esperam.flatMap(f => f.fotos || []));
        const todas = await fotosDoAluno(editada || dir);
        const semNomes = todas.filter(f => !deQuem.has(editada ? `${editada.name}/${f.nome}` : f.nome));
        falta.hidden = !esperam.length;
        if (esperam.length) {
          const t = el("div");
          t.append(
            el("b", null, `Falta dar nome a ${conta(esperam.length, "pessoa", "pessoas")}`),
            el(
              "span",
              null,
              `São ${conta(todas.length - semNomes.length, "foto", "fotos")}. Elas aparecem aqui depois que a pasta for criada.`
            )
          );
          falta.replaceChildren(t);
          if (continuar) falta.append(U.mkBtn("Continuar dando nome", "btn-primary", () => (close(), continuar(esperam[0]))));
        }
        const total = E.alunos.reduce((t, a) => t + a.fotos.length, 0);
        let n = 0;
        for (const a of E.alunos) {
          await darChaves(a.fotos, () => barra.mostrar(`Lendo as fotos: ${++n} de ${total} · ${a.nome}`, n - 1, total));
          acharRepetidas(a.fotos).forEach(r => E.rep.set(a.nome + "|" + r.nome, r));
        }
        E.alunos.forEach(a => nasPastas.push(...a.fotos));
        let k = 0;
        const sobra = await semCopia(semNomes, nasPastas, () =>
          barra.mostrar(`Vendo as fotos soltas: ${++k} de ${semNomes.length}`, k - 1, semNomes.length)
        );
        if (sobra.length) E.alunos.unshift({ nome: SOBRA, h: editada || dir, fotos: sobra, sobra: true });
        diz.textContent = "";
        barra.esconder();
        depois.forEach(x => (x.hidden = false));
        bPasta.classList.remove("btn-primary");
        bPasta.textContent = "📁 Trocar de pasta";
        comeco.textContent = "Toque na foto para ver de perto. Está no aluno errado? Arraste para o nome certo, ou use “Mover para”.";
        desenhar();
      }
      async function rostos() {
        bRostos.disabled = bSeguir.disabled = true;
        const comRosto = E.alunos.filter(a => !a.prof);
        const total = comRosto.reduce((t, a) => t + a.fotos.length, 0);
        let n = 0,
          falhas = 0;
        barra.mostrar("Abrindo o reconhecimento de rosto…");
        for (const a of comRosto) {
          const embs = [];
          for (const f of a.fotos) {
            if (!p.isConnected) return;
            if (n++) barra.mostrar(`Conferindo os rostos: ${n} de ${total} · ${a.nome}`, n - 1, total);
            if (f.emb === undefined) {
              try {
                const { rostos: rs } = await rostosDaFoto(await f.fh.getFile());
                const bons = (rs || []).filter(r => r.emb);
                f.emb = bons.length ? bons.reduce((x, y) => (x.box.w * x.box.h >= y.box.w * y.box.h ? x : y)).emb : null;
              } catch (e) {
                falhas++;
                console.warn("[Z7] rosto", e);
              }
            }
            // a foto do evento (com outros alunos) não entra na média do aluno
            if (f.emb && !deGrupo(f.nome)) embs.push(f.emb);
          }
          a.centro = a.sobra ? null : rostoDoAluno(embs);
        }
        barra.esconder();
        bRostos.disabled = bSeguir.disabled = false;
        if (total && falhas === total)
          return (diz.textContent = "O reconhecimento de rosto não abriu. Confira a internet e toque de novo em “Conferir os rostos”.");
        compararRostos();
        E.rostosFeitos = true;
        diz.textContent = "";
        bRostos.textContent = "🙂 Conferir os rostos de novo";
        desenhar();
      }
      function compararRostos() {
        E.estranhas = new Map(
          acharEstranhas(
            E.alunos
              .filter(a => !a.sobra && !a.prof)
              .map(a => ({ nome: a.nome, centro: a.centro, fotos: a.fotos.filter(f => !deGrupo(f.nome)) }))
          ).map(x => [x.aluno + "|" + x.foto, x])
        );
        const com = E.alunos.filter(a => a.centro);
        E.alunos
          .filter(a => a.sobra)
          .forEach(a =>
            a.fotos.forEach(f => {
              const m = f.emb
                ? maisParecido(
                    f.emb,
                    com.map(b => b.centro)
                  )
                : { qual: -1 };
              if (m.qual >= 0 && m.nota >= LIMIAR)
                E.estranhas.set(a.nome + "|" + f.nome, { aluno: a.nome, foto: f.nome, nota: 0, pareceCom: com[m.qual].nome });
            })
          );
      }
      function problemas(a) {
        if (a.sobra) return a.fotos.filter(f => !E.ok.has(a.nome + "|" + f.nome));
        return a.fotos.filter(
          f => !E.ok.has(a.nome + "|" + f.nome) && (E.rep.has(a.nome + "|" + f.nome) || E.estranhas.has(a.nome + "|" + f.nome))
        );
      }
      const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
      function desenhar() {
        const falta = m => [...m.keys()].filter(k => !E.ok.has(k)).length;
        const alunos = E.alunos.filter(a => !a.sobra && !a.prof);
        resumo.textContent = [
          conta(alunos.length, "aluno", "alunos"),
          conta(
            E.alunos.reduce((t, a) => t + a.fotos.length, 0),
            "foto",
            "fotos"
          ),
          conta(falta(E.rep), "repetida", "repetidas"),
          ...(E.rostosFeitos ? [conta(falta(E.estranhas), "não parece o aluno", "não parecem o aluno")] : [])
        ].join(" · ");
        bSeguir.textContent = E.rostosFeitos ? "✅ Terminei este trabalho" : "Continuar: conferir os rostos →";
        const vis = cx.checked ? E.alunos.filter(a => problemas(a).length) : E.alunos;
        // terminou um aluno: abre o que vem depois dele
        const de = E.alunos.findIndex(a => a.nome === E.sel);
        const a = vis.find(x => x.nome === E.sel) || vis.find(x => E.alunos.indexOf(x) > de) || vis[0];
        const mudou = a && a.nome !== E.sel;
        E.sel = a ? a.nome : "";
        pintarNomes(vis);
        nomes.hidden = !vis.length;
        olho.disconnect();
        lista.replaceChildren();
        if (!a) {
          lista.append(
            el("div", "empty", "Tudo certo nas pastas ✓"),
            el("p", "hint", E.rostosFeitos ? "Este trabalho está pronto." : "Falta só ver se tem foto de um aluno na pasta de outro.")
          );
          return;
        }
        lista.append(cartaoAluno(a, vis));
        if (mudou) {
          lista.scrollTop = 0;
          nomes.querySelector("[aria-current]").scrollIntoView({ block: "nearest" });
        }
      }
      function pintarNomes(l) {
        const rolou = nomes.scrollTop;
        nomes.replaceChildren(...l.map(x => nomeAluno(x, x.nome === E.sel)));
        nomes.scrollTop = rolou;
      }
      const abrir = a => ((E.sel = a.nome), desenhar(), (lista.scrollTop = 0));
      function nomeAluno(a, atual) {
        const n = problemas(a).length;
        const b = el("button", "cp-nome" + (n ? " cp-tem" : ""));
        b.type = "button";
        if (atual) b.setAttribute("aria-current", "true");
        b.append(el("b", null, a.nome), el("small", null, conta(a.fotos.length, "foto", "fotos") + (n ? ` · ${n} para conferir` : "")));
        b.onclick = () => abrir(a);
        // soltar uma foto aqui: ela vem para este aluno
        if (!a.sobra) {
          b.ondragover = ev => E.puxa && E.puxa.a !== a && (ev.preventDefault(), b.classList.add("cp-solta"));
          b.ondragleave = () => b.classList.remove("cp-solta");
          b.ondrop = ev => {
            ev.preventDefault();
            b.classList.remove("cp-solta");
            const { a: de, f } = E.puxa || {};
            if (f) void perguntarEMover(de, f, a.nome);
          };
        }
        return b;
      }
      async function perguntarEMover(a, f, alvo) {
        if (!(await confirmar("Mover a foto?", `Mover “${f.nome}” de ${a.nome} para ${alvo}?`))) return false;
        await mover(a, f, alvo);
        desenhar();
        return true;
      }
      function cartaoAluno(a, vis) {
        const c = el("article", "cp-aluno");
        const probs = problemas(a);
        const top = el("div", "cp-cab");
        const k = vis.indexOf(a);
        const antes = U.mkBtn("← Aluno anterior", "", () => abrir(vis[k - 1]));
        const prox = U.mkBtn("Próximo aluno →", "", () => abrir(vis[k + 1]));
        antes.disabled = !k;
        prox.disabled = k === vis.length - 1;
        top.append(el("h3", "name", a.nome), antes, prox);
        c.append(top);
        const reps = probs.filter(f => E.rep.has(a.nome + "|" + f.nome));
        if (reps.length > 1)
          c.append(
            U.mkBtn(`🗑 Apagar as ${reps.length} repetidas deste aluno`, "btn-danger", async () => {
              if (
                !(await confirmar(
                  "Apagar as repetidas?",
                  `Apagar ${reps.length} fotos repetidas de ${a.nome}? A original de cada uma fica.`,
                  { perigo: true }
                ))
              )
                return;
              for (const f of reps) await apagar(a, f);
              desenhar();
            })
          );
        const g = el("div", "cp-grade");
        // todas as fotos do aluno ficam à vista, as que têm algo primeiro: dá para comparar o rosto
        const outras = a.fotos.filter(f => !probs.includes(f));
        (a.sobra ? probs : [...probs, ...outras]).forEach(f => g.append(cartaoFoto(a, f)));
        c.append(g);
        return c;
      }
      function cartaoFoto(a, f) {
        const k = a.nome + "|" + f.nome;
        const rep = E.rep.get(k),
          est = E.estranhas.get(k);
        const box = el("figure", "cp-foto" + (rep || est ? " cp-alerta" : ""));
        const im = el("img");
        im.alt = f.nome;
        im.foto = f;
        if (f.mini) im.src = f.mini;
        else olho.observe(im);
        im.title = "Toque para ver de perto";
        im.onclick = async ev => {
          const q = im.getBoundingClientRect();
          const ponto = [(ev.clientX - q.left) / q.width, (ev.clientY - q.top) / q.height];
          try {
            abrirLupa({ nome: f.nome, reduzida: await f.fh.getFile(), ponto });
          } catch (_) {
            U.toast("Esta foto não abriu.");
          }
        };
        // enquanto arrasta, todos os alunos aparecem do lado
        im.ondragstart = () => {
          E.puxa = { a, f };
          setTimeout(() => E.puxa && pintarNomes(E.alunos));
        };
        im.ondragend = () => {
          E.puxa = null;
          pintarNomes(cx.checked ? E.alunos.filter(x => problemas(x).length) : E.alunos);
        };
        box.append(im, el("figcaption", "", f.nome));
        if (rep) box.append(el("small", "cp-motivo", "🔁 repetida de " + rep.igualA));
        if (est)
          box.append(
            el(
              "small",
              "cp-motivo",
              est.pareceCom ? `🙂 parece ser ${est.pareceCom}` : `🙂 não parece ser este aluno (${Math.round(est.nota * 100)}%)`
            )
          );
        // qualquer foto pode mudar de aluno
        const bts = el("div", "cp-bts");
        if (rep || est || a.sobra)
          bts.append(
            U.mkBtn("✅ Certo", "btn-sm", () => {
              E.ok.add(k);
              desenhar();
            })
          );
        const destino = el("select");
        destino.setAttribute("aria-label", "Mover para");
        destino.append(new Option("➡ Mover para…", ""), new Option("➕ Aluno novo…", "_novo"), new Option("📂 _conferir", "_conferir"));
        // professores em cima, para achar sem rolar a lista; a pasta nasce aqui se ainda não existe
        const prof = E.alunos.find(b => b.prof);
        if (!a.prof) destino.append(new Option("👩‍🏫 PROFESSORES", prof ? prof.nome : "PROFESSORES"));
        E.alunos.filter(b => b !== a && !b.sobra && !b.prof).forEach(b => destino.append(new Option(b.nome, b.nome)));
        if (est && est.pareceCom) {
          destino.value = est.pareceCom;
          bts.append(U.mkBtn("➡ Mover para este aluno", "btn-sm", () => void levar(est.pareceCom)));
        }
        const levar = async alvo => {
          if (!alvo) return;
          if (alvo === "_novo") {
            const novo = await (await import("./aluno-novo-pasta.js")).alunoNovo(C, E.dir);
            if (!novo) return (destino.value = "");
            alvo = novo.nome;
            if (!E.alunos.some(b => b.nome === alvo)) E.alunos.push({ nome: alvo, h: novo.h, fotos: [] });
            await mover(a, f, alvo);
            // as outras fotos dele, na mesma pasta, passam a aparecer com o nome certo
            const b = E.alunos.find(x => x.nome === alvo);
            if (!b.centro && f.emb) b.centro = f.emb;
            if (E.rostosFeitos) compararRostos();
            E.sel = alvo;
            if (!problemas(b).length) cx.checked = false;
            return desenhar();
          }
          if (!(await perguntarEMover(a, f, alvo))) destino.value = "";
        };
        destino.onchange = () => void levar(destino.value);
        bts.append(destino);
        if (rep)
          bts.append(
            U.mkBtn("🗑 Apagar", "btn-sm btn-danger", async () => {
              if (!(await confirmar("Apagar a repetida?", `Apagar “${f.nome}”? A igual (${rep.igualA}) fica.`, { perigo: true }))) return;
              await apagar(a, f);
              desenhar();
            })
          );
        box.append(bts);
        return box;
      }
      async function apagar(a, f) {
        try {
          await f.dir.removeEntry(f.base || f.nome);
          a.fotos = a.fotos.filter(x => x !== f);
          E.rep.delete(a.nome + "|" + f.nome);
          E.estranhas.delete(a.nome + "|" + f.nome);
        } catch (e) {
          U.toast("Não consegui apagar: " + (e.message || e));
        }
      }
      async function mover(a, f, alvo) {
        try {
          if (PROF.test(alvo) && !E.alunos.some(b => b.nome === alvo))
            E.alunos.push({ nome: alvo, h: await E.dir.getDirectoryHandle(alvo, { create: true }), fotos: [], prof: true });
          const destino =
            alvo === "_conferir" ? await E.dir.getDirectoryHandle("_conferir", { create: true }) : E.alunos.find(b => b.nome === alvo).h;
          const file = await f.fh.getFile();
          let nome = f.base || f.nome;
          // não sobrescreve: se já existe uma foto com esse nome lá, acrescenta "(movida)"
          try {
            await destino.getFileHandle(nome);
            nome = nome.replace(/(\.[^.]+)$/, " (movida)$1");
          } catch (_) {
            /* não existe: usa o nome */
          }
          const nh = await destino.getFileHandle(nome, { create: true });
          const w = await nh.createWritable();
          await w.write(file);
          await w.close();
          await f.dir.removeEntry(f.base || f.nome);
          a.fotos = a.fotos.filter(x => x !== f);
          E.rep.delete(a.nome + "|" + f.nome);
          E.estranhas.delete(a.nome + "|" + f.nome);
          const b = E.alunos.find(x => x.nome === alvo);
          if (b) b.fotos.push({ nome, dir: destino, fh: nh, emb: f.emb, chave: f.chave, mini: f.mini });
          U.toast("Foto movida para " + alvo);
        } catch (e) {
          U.toast("Não consegui mover: " + (e.message || e));
        }
      }
      if (jaDir) void abrirPasta(jaDir);
    },
    { div: true, wide: true, fixa: true }
  );
}
