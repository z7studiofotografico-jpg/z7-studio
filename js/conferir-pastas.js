// 🔎 Conferir as pastas dos alunos (16/12/2026, pedido do Adriano): depois de separar, confere à mão (sem gastar
// créditos do Claude) se cada pasta tem só as fotos daquele aluno. Roda no computador; as fotos não saem de lá.
//   1) Repetidas: a mesma foto duas ou mais vezes na pasta do aluno (mesmo tamanho e mesmo começo do arquivo).
//   2) Rostos: compara o rosto de cada foto com o rosto do aluno (a "média" das fotos dele). Foto que não parece o
//      aluno fica marcada, e se parecer outro aluno da turma o app diz quem.
//   3) Faltou um aluno (23/12/2026): em "Mover para…", "➕ Aluno novo" cadastra e cria a pasta dele.
// Para cada foto marcada: ✅ Está certo · ➡ Mover para outro aluno (ou _conferir) · 🗑 Apagar a repetida.
// Mover = copia para a outra pasta e tira desta. Nada muda sem você tocar e confirmar.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { confirmar } from "./confirmar.js";
import { barraDe } from "./lr-barra.js";
import { liberar } from "./fichas-separar.js";
import { rostosDaFoto, abrirImagem } from "./rostos-motor.js";
import { centro, parecido, maisParecido } from "./rostos-separar.js";

const FOTO = /\.(jpe?g|png|webp)$/i;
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

async function chaveDoArquivo(file) {
  const pedaco = await file.slice(0, 65536).arrayBuffer();
  const h = await crypto.subtle.digest("SHA-1", pedaco);
  return file.size + ":" + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function miniatura(file, lado = 160) {
  try {
    return (await abrirImagem(file, lado)).toDataURL("image/jpeg", 0.75);
  } catch (_) {
    return "";
  }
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

export function abrirConferirPastas(C) {
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador para conferir as pastas.");
  sheet(
    "🔎 Conferir as pastas dos alunos",
    (p, close) => {
      p.append(
        el(
          "p",
          "hint",
          "Escolha a pasta do colégio (a que tem uma pasta por aluno). O app acha as fotos repetidas e as que não parecem ser do aluno. Você decide cada uma: está certo, mover para o aluno certo ou apagar a repetida. Faltou um aluno? Em “Mover para…”, escolha “Aluno novo”."
        )
      );
      const diz = el("p", "rr-prog");
      const barra = barraDe();
      const resumo = el("div");
      const lista = el("div", "cp-lista");
      const soProblemas = el("label", "cp-filtro");
      const cx = el("input");
      cx.type = "checkbox";
      cx.checked = true;
      soProblemas.append(cx, document.createTextNode(" Mostrar só os alunos com algo para conferir"));
      cx.onchange = () => desenhar();
      const bPasta = U.mkBtn("📁 Escolher a pasta do colégio", "btn-primary", () => escolher());
      const bRostos = U.mkBtn("🙂 Conferir os rostos também (demora mais)", "", () => rostos());
      bRostos.hidden = true;
      const acoes = el("div", "actions");
      acoes.append(bPasta, bRostos);
      p.append(acoes, barra.no, diz, resumo, soProblemas, lista, U.mkBtn("Fechar", "", close));
      soProblemas.hidden = true;
      const SOBRA = "📷 Fotos sem dono";
      const E = { dir: null, alunos: [], rep: new Map(), estranhas: new Map(), ok: new Set(), rostosFeitos: false };

      async function escolher() {
        let dir;
        try {
          dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" });
        } catch (_) {
          return;
        }
        if (!(await liberar(dir).catch(() => false))) return U.toast("Sem permissão para mexer nesta pasta.");
        E.dir = dir;
        E.alunos = [];
        E.rep = new Map();
        E.estranhas = new Map();
        E.rostosFeitos = false;
        diz.textContent = "";
        const subs = [];
        let editada = null;
        for await (const [nome, h] of dir.entries())
          if (h.kind === "directory" && !nome.startsWith("_") && !/^(professores|evento)$/i.test(nome))
            /^editada/i.test(nome) ? (editada = editada || h) : subs.push({ nome, h });
        subs.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
        if (!subs.length)
          return (diz.textContent = "Não achei pastas de alunos aqui. Escolha a pasta do colégio, a que tem uma pasta por aluno.");
        let i = 0;
        for (const s of subs) {
          barra.mostrar(`Lendo as pastas: ${++i} de ${subs.length} · ${s.nome}`, i - 1, subs.length);
          const fotos = await fotosDoAluno(s.h);
          for (const f of fotos) f.chave = await chaveDoArquivo(await f.fh.getFile());
          const a = { nome: s.nome, h: s.h, fotos };
          E.alunos.push(a);
          acharRepetidas(fotos).forEach(r => E.rep.set(a.nome + "|" + r.nome, r));
        }
        // o que sobrou depois de separar (na EDITADA ou solto na pasta) aparece aqui para ir para o aluno certo
        // (com a EDITADA, as fotos soltas são as originais da câmera: ficam de fora)
        const sobra = await fotosDoAluno(editada || dir);
        if (sobra.length) E.alunos.unshift({ nome: SOBRA, h: editada || dir, fotos: sobra, sobra: true });
        diz.textContent = "";
        barra.esconder();
        bRostos.hidden = false;
        soProblemas.hidden = false;
        desenhar();
      }
      async function rostos() {
        bRostos.disabled = true;
        const total = E.alunos.reduce((t, a) => t + a.fotos.length, 0);
        let n = 0;
        for (const a of E.alunos) {
          const embs = [];
          for (const f of a.fotos) {
            barra.mostrar(`Conferindo os rostos: ${++n} de ${total} · ${a.nome}`, n - 1, total);
            if (f.emb === undefined) {
              try {
                const { rostos: rs } = await rostosDaFoto(await f.fh.getFile());
                const bons = (rs || []).filter(r => r.emb);
                f.emb = bons.length ? bons.reduce((x, y) => (x.box.w * x.box.h >= y.box.w * y.box.h ? x : y)).emb : null;
              } catch (_) {
                f.emb = null;
              }
            }
            // a foto do evento (com outros alunos) não entra na média do aluno
            if (f.emb && !f.nome.startsWith("evento/")) embs.push(f.emb);
          }
          a.centro = a.sobra ? null : rostoDoAluno(embs);
        }
        compararRostos();
        E.rostosFeitos = true;
        diz.textContent = "";
        barra.esconder();
        bRostos.disabled = false;
        bRostos.textContent = "🙂 Conferir os rostos de novo";
        desenhar();
      }
      function compararRostos() {
        E.estranhas = new Map(
          acharEstranhas(
            E.alunos
              .filter(a => !a.sobra)
              .map(a => ({ nome: a.nome, centro: a.centro, fotos: a.fotos.filter(f => !f.nome.startsWith("evento/")) }))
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
      function desenhar() {
        lista.textContent = "";
        resumo.textContent = "";
        const nRep = [...E.rep.keys()].filter(k => !E.ok.has(k)).length,
          nEst = [...E.estranhas.keys()].filter(k => !E.ok.has(k)).length;
        const k = el("div", "stats central-kpis");
        [
          ["Alunos", E.alunos.filter(a => !a.sobra).length],
          ["Fotos", E.alunos.reduce((t, a) => t + a.fotos.length, 0)],
          ["Repetidas", nRep],
          ["Não parecem o aluno", E.rostosFeitos ? nEst : "—"]
        ].forEach(([t, v]) => {
          const d = el("div", "kpi");
          d.append(el("b", "", String(v)), el("small", "", t));
          k.append(d);
        });
        resumo.append(k);
        if (!E.rostosFeitos)
          resumo.append(
            el("p", "hint", "As repetidas já estão abaixo. Para achar foto de outro aluno, toque em “🙂 Conferir os rostos também”.")
          );
        const vis = cx.checked ? E.alunos.filter(a => problemas(a).length) : E.alunos;
        if (!vis.length) lista.append(el("div", "empty", "Tudo certo nas pastas ✓"));
        vis.forEach(a => lista.append(cartaoAluno(a)));
      }
      function cartaoAluno(a) {
        const c = el("article", "card cp-aluno");
        const probs = problemas(a);
        const top = el("div", "card-top");
        top.append(
          el("h3", "name", a.nome),
          el("span", "stage", `${a.fotos.length} fotos${probs.length ? " · " + probs.length + " para conferir" : ""}`)
        );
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
        (cx.checked ? probs : a.fotos).forEach(f => g.append(cartaoFoto(a, f)));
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
        im.loading = "lazy";
        f.fh
          .getFile()
          .then(miniatura)
          .then(src => src && (im.src = src));
        im.onclick = async () => {
          const u = URL.createObjectURL(await f.fh.getFile());
          window.open(u, "_blank");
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
        // (vendo todas as fotos, qualquer uma pode mudar de aluno)
        if (rep || est || a.sobra || !cx.checked) {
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
          E.alunos.filter(b => b !== a && !b.sobra).forEach(b => destino.append(new Option(b.nome, b.nome)));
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
              return desenhar();
            }
            if (!(await confirmar("Mover a foto?", `Mover “${f.nome}” de ${a.nome} para ${alvo}?`))) return (destino.value = "");
            await mover(a, f, alvo);
            desenhar();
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
        }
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
          if (b) b.fotos.push({ nome, dir: destino, fh: nh, emb: f.emb, chave: f.chave });
          U.toast("Foto movida para " + alvo);
        } catch (e) {
          U.toast("Não consegui mover: " + (e.message || e));
        }
      }
    },
    { div: true, wide: true }
  );
}
