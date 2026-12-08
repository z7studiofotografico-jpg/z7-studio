// 🧑‍🤝‍🧑 Reconhecer as fotos do EVENTO (08/12/2026). Usa o motor local YuNet+SFace (js/rostos-motor.js), grátis e no
// próprio computador (as fotos não saem do PC). Fluxo do Adriano:
//   1) Cadastrar: lê as pastas já separadas de cada aluno (do "Criar as pastas dos alunos") e guarda o rosto de cada um.
//   2) Reconhecer: as fotos do evento (sem ficha) são comparadas com os alunos cadastrados.
//   3) Conferir: referência × foto do evento, com confiança alta/média/baixa (você pode trocar o aluno).
//   4) Gravar: COPIA (nunca move/apaga) para "pasta do aluno/evento", em sequência. As duvidosas vão para "_conferir".
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { lerPasta, chavePasta, liberar } from "./fichas-separar.js";
import { rostosDaFoto, abrirImagem } from "./rostos-motor.js";
import { centro, maisParecido } from "./rostos-separar.js";

const FOTO = /\.(jpe?g|png|webp)$/i;
// SFace: mesma pessoa ~0,5–0,9; pessoas diferentes ~0–0,3. Para o evento: alta ≥ 0,50, média ≥ 0,42, abaixo = baixa.
const N_ALTA = 0.5,
  N_MEDIA = 0.42;
const MAX_REF = 5; // fotos por aluno para montar a referência

// o rosto maior (principal) de uma foto; null se não achar rosto
async function rostoPrincipal(file) {
  const { rostos } = await rostosDaFoto(file);
  const bons = (rostos || []).filter(r => r.emb);
  if (!bons.length) return null;
  return bons.reduce((a, b) => (a.box.w * a.box.h >= b.box.w * b.box.h ? a : b)).emb;
}

async function subpastasDeAlunos(dir) {
  const out = [];
  for await (const [nome, h] of dir.entries())
    if (h.kind === "directory" && !nome.startsWith("_") && nome !== "evento") out.push({ nome, h });
  out.sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  return out;
}
async function fotosDaPasta(h, limite) {
  const fs = [];
  for await (const [nome, fh] of h.entries()) if (fh.kind === "file" && FOTO.test(nome)) fs.push({ nome, fh });
  fs.sort((a, b) => a.nome.localeCompare(b.nome, "pt", { numeric: true }));
  return limite ? fs.slice(0, limite) : fs;
}

async function escolherPastaColegio(inst) {
  const k = inst && inst.nome ? chavePasta(inst.nome, inst.ano || "", "evento") : "z7|evento|evento";
  let dir = await lerPasta(k);
  if (dir && typeof dir.getDirectoryHandle === "function" && (await liberar(dir).catch(() => false))) return dir;
  try {
    dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" });
  } catch (_) {
    return null;
  }
  await liberar(dir).catch(() => false);
  return dir;
}

// miniatura (dataURL) de uma File, para a conferência
async function mini(file, lado = 120) {
  try {
    const canvas = await abrirImagem(file, lado);
    return canvas.toDataURL("image/jpeg", 0.7);
  } catch (_) {
    return "";
  }
}
async function copiarPara(destinoDir, nomeNovo, file) {
  const nh = await destinoDir.getFileHandle(nomeNovo, { create: true });
  const w = await nh.createWritable();
  await w.write(file);
  await w.close();
}

export function abrirReconhecimento(C, inst) {
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador para o reconhecimento.");
  sheet(
    "🧑‍🤝‍🧑 Reconhecer fotos do evento",
    (fp, fechar) => {
      const estado = { dir: null, alunos: [], centros: [], eventos: [], resultados: [] };
      const diz = el("p", "hint", "Roda no Chrome do computador. As fotos não saem do seu PC.");
      fp.append(diz);
      const aviso = t => (diz.textContent = t);

      const p1 = el("div", "card");
      const b1 = U.mkBtn("📁 1. Cadastrar os rostos (pasta do colégio)", "btn-primary", () => cadastrar());
      p1.append(b1, el("p", "hint", "Lê as pastas já separadas de cada aluno e guarda o rosto de referência."));
      const p2 = el("div", "card");
      const inpEv = el("input");
      inpEv.type = "file";
      inpEv.accept = "image/*";
      inpEv.multiple = true;
      inpEv.style.display = "none";
      const b2 = U.mkBtn("📸 2. Escolher as fotos do evento", "", () => inpEv.click());
      b2.disabled = true;
      p2.append(b2, inpEv, el("p", "hint", "Depois do cadastro. As fotos do evento (sem ficha)."));
      const lista = el("div");
      const rodape = el("div", "actions");
      const bGravar = U.mkBtn("📁 4. Copiar para a pasta de cada aluno (/evento)", "btn-ok", () => gravar());
      bGravar.disabled = true;
      rodape.append(bGravar, U.mkBtn("Fechar", "", fechar));
      fp.append(p1, p2, lista, rodape);

      async function cadastrar() {
        try {
          b1.disabled = true;
          const dir = await escolherPastaColegio(inst);
          if (!dir) return (b1.disabled = false);
          estado.dir = dir;
          estado.alunos = [];
          estado.centros = [];
          const subs = await subpastasDeAlunos(dir);
          if (!subs.length) {
            aviso("Não achei pastas de alunos aqui. Rode antes o “Criar as pastas dos alunos”.");
            return (b1.disabled = false);
          }
          let i = 0;
          for (const s of subs) {
            i++;
            aviso(`Lendo rostos: ${i} de ${subs.length}… (${s.nome})`);
            await new Promise(r => setTimeout(r));
            const fotos = await fotosDaPasta(s.h, MAX_REF + 3);
            const embs = [];
            let capa = "";
            for (const f of fotos) {
              const file = await f.fh.getFile();
              const emb = await rostoPrincipal(file);
              if (emb) {
                embs.push(emb);
                if (!capa) capa = await mini(file, 120);
              }
              if (embs.length >= MAX_REF) break;
            }
            if (embs.length) {
              estado.alunos.push({ nome: s.nome, h: s.h, capa });
              estado.centros.push(centro(embs));
            }
          }
          if (!estado.alunos.length) {
            aviso("Não consegui achar rostos nas pastas. As fotos têm o rosto visível?");
            return (b1.disabled = false);
          }
          aviso(`Rostos cadastrados: ${estado.alunos.length} alunos. Agora escolha as fotos do evento.`);
          b2.disabled = false;
          b1.textContent = "📁 1. Rostos cadastrados ✓ (refazer)";
          b1.disabled = false;
        } catch (e) {
          C.handleErr(e);
          b1.disabled = false;
        }
      }

      inpEv.addEventListener("change", () => {
        estado.eventos = [...inpEv.files].filter(f => FOTO.test(f.name));
        if (estado.eventos.length) reconhecer();
      });

      async function reconhecer() {
        try {
          b2.disabled = true;
          estado.resultados = [];
          lista.innerHTML = "";
          let i = 0;
          for (const file of estado.eventos) {
            i++;
            aviso(`Reconhecendo: ${i} de ${estado.eventos.length}…`);
            await new Promise(r => setTimeout(r));
            const { rostos } = await rostosDaFoto(file);
            let best = { qual: -1, nota: -1 };
            for (const r of rostos || [])
              if (r.emb) {
                const m = maisParecido(r.emb, estado.centros);
                if (m.nota > best.nota) best = m;
              }
            const conf = best.nota >= N_ALTA ? "alta" : best.nota >= N_MEDIA ? "media" : "baixa";
            const nome = conf === "baixa" || best.qual < 0 ? "" : estado.alunos[best.qual].nome;
            estado.resultados.push({ file, nome, conf, nota: best.nota, capa: await mini(file, 120) });
          }
          desenharResultados();
          aviso(`Pronto: ${estado.resultados.length} fotos. Confira e grave.`);
          bGravar.disabled = false;
          b2.disabled = false;
        } catch (e) {
          C.handleErr(e);
          b2.disabled = false;
        }
      }

      function desenharResultados() {
        lista.innerHTML = "";
        const nomes = estado.alunos.map(a => a.nome);
        estado.resultados.forEach(r => {
          const linha = el("div", "match");
          const capaAluno = (estado.alunos.find(a => a.nome === r.nome) || {}).capa || "";
          const ref = el("img", "thumb-img");
          if (capaAluno) ref.src = capaAluno;
          const ev = el("img", "thumb-img");
          if (r.capa) ev.src = r.capa;
          const info = el("div", "info");
          const sel = el("select");
          sel.append(new Option("— pular (vai pra _conferir) —", ""));
          nomes.forEach(n => sel.append(new Option(n, n)));
          sel.value = r.nome;
          sel.addEventListener("change", () => (r.nome = sel.value));
          const tag = el("span", "conf " + r.conf, r.conf);
          info.append(el("div", "nm", r.file.name), sel, tag);
          linha.append(ref, el("span", "vs", "×"), ev, info);
          lista.append(linha);
        });
      }

      async function gravar() {
        try {
          bGravar.disabled = true;
          const porAluno = new Map();
          const conferir = [];
          estado.resultados.forEach(r => {
            if (r.nome) (porAluno.get(r.nome) || porAluno.set(r.nome, []).get(r.nome)).push(r);
            else conferir.push(r);
          });
          let copiadas = 0;
          for (const [nome, rs] of porAluno) {
            const aluno = estado.alunos.find(a => a.nome === nome);
            if (!aluno) continue;
            const destino = await aluno.h.getDirectoryHandle("evento", { create: true });
            let n = (await fotosDaPasta(destino)).length;
            for (const r of rs) {
              n++;
              const ext = (r.file.name.match(/\.[a-z0-9]+$/i) || [".jpg"])[0];
              await copiarPara(destino, `${nome} - evento (${n})${ext}`, r.file);
              copiadas++;
            }
          }
          if (conferir.length) {
            const conf = await estado.dir.getDirectoryHandle("_conferir", { create: true });
            for (const r of conferir) await copiarPara(conf, r.file.name, r.file);
          }
          U.toast(`${copiadas} foto(s) copiada(s)` + (conferir.length ? ` · ${conferir.length} em _conferir` : ""));
          aviso(`Pronto! ${copiadas} copiadas para /evento` + (conferir.length ? ` e ${conferir.length} em _conferir.` : "."));
          bGravar.disabled = false;
        } catch (e) {
          C.handleErr(e);
          bGravar.disabled = false;
        }
      }
    },
    { div: true, wide: true }
  );
}
