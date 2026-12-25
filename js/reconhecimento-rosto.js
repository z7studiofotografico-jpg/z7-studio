// 🧑‍🤝‍🧑 Reconhecer as fotos do EVENTO (08/12/2026). Usa o motor local YuNet+SFace (js/rostos-motor.js), grátis e no
// próprio computador (as fotos não saem do PC). Fluxo do Adriano:
//   1) Cadastrar: lê as pastas já separadas de cada aluno (do "Criar as pastas dos alunos") e guarda o rosto de cada um.
//   2) Reconhecer: as fotos do evento (sem ficha) são comparadas com os alunos cadastrados.
//   3) Conferir: referência × foto do evento, com confiança alta/média/baixa (você pode trocar o aluno).
//   4) Gravar: COPIA (nunca move/apaga) para "pasta do aluno/evento", em sequência. As duvidosas vão para "_conferir".
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { lerPasta, chavePasta, liberar, abreviarNome } from "./fichas-separar.js";
import { rostosDaFoto, abrirImagem } from "./rostos-motor.js";
import { centro, maisParecido } from "./rostos-separar.js";

const FOTO = /\.(jpe?g|png|webp)$/i;
// SFace: mesma pessoa ~0,5–0,9; pessoas diferentes ~0–0,3. Para o evento: alta ≥ 0,50, média ≥ 0,42, abaixo = baixa.
const N_ALTA = 0.5,
  N_MEDIA = 0.42;
const MAX_REF = 5; // fotos por aluno para montar a referência

// (16/12/2026) só os rostos do primeiro plano: quem aparece pequeno no fundo da foto de outro aluno não ganha a foto
// (rosto com menos de 1/4 da área do maior rosto da foto fica de fora). Foto de turma: os rostos têm tamanho parecido.
export function rostosDaFrente(rostos, prop = 0.25) {
  const bons = (rostos || []).filter(r => r.emb && r.box);
  if (!bons.length) return [];
  const maior = Math.max(...bons.map(r => r.box.w * r.box.h));
  return bons.filter(r => r.box.w * r.box.h >= maior * prop);
}
// (16/12/2026) a mesma foto não é copiada duas vezes para o mesmo aluno, mesmo rodando de novo: cada pasta guarda a
// lista do que já recebeu (arquivo ".copiadas-evento.txt", com o nome e o tamanho da foto original)
export const chaveCopia = file => `${file.name}|${file.size}`;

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
    if (h.kind === "directory" && !nome.startsWith("_") && !/^(evento|editada.*|professores)$/i.test(nome)) out.push({ nome, h });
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
async function lerCopiadas(dir) {
  try {
    const f = await (await dir.getFileHandle(".copiadas-evento.txt")).getFile();
    return new Set((await f.text()).split("\n").filter(Boolean));
  } catch (_) {
    return new Set();
  }
}
async function gravarCopiadas(dir, set) {
  const h = await dir.getFileHandle(".copiadas-evento.txt", { create: true });
  const w = await h.createWritable();
  await w.write([...set].join("\n"));
  await w.close();
}
const temArquivo = (dir, nome) =>
  dir.getFileHandle(nome).then(
    () => true,
    () => false
  );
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
          // professores: pasta "Professores" com uma foto por professor. O nome do arquivo vira o rótulo
          // ("Diretor 1", "Coordenador"…); se o nome for genérico de câmera (IMG_1234) ou vazio, numera "Professor N".
          let profs = 0,
            genericos = 0;
          try {
            const profDir = await dir.getDirectoryHandle("Professores");
            estado.profDir = profDir;
            for (const f of await fotosDaPasta(profDir)) {
              const file = await f.fh.getFile();
              const emb = await rostoPrincipal(file);
              if (emb) {
                const base = f.nome.replace(/\.[a-z0-9]+$/i, "").trim();
                const generico = !base || /^(img|dsc|dscf|foto|pic|image|p)[\s_-]?\d+$/i.test(base) || /^\d+$/.test(base);
                estado.alunos.push({ nome: generico ? "Professor " + ++genericos : base, capa: await mini(file, 120), professor: true });
                estado.centros.push(centro([emb]));
                profs++;
              }
            }
          } catch (_) {
            /* sem pasta "Professores": tudo bem */
          }
          if (!estado.alunos.length) {
            aviso("Não consegui achar rostos nas pastas. As fotos têm o rosto visível?");
            return (b1.disabled = false);
          }
          aviso(
            `Cadastrados: ${estado.alunos.length - profs} alunos${profs ? ` e ${profs} professores` : ""}. Agora escolha as fotos do evento.`
          );
          b2.disabled = false;
          b1.textContent = "📁 1. Rostos cadastrados ✓ (refazer)";
          b1.disabled = false;
        } catch (e) {
          C.handleErr(e);
          b1.disabled = false;
        }
      }

      inpEv.addEventListener("change", () => {
        // a mesma foto escolhida duas vezes conta uma vez só
        const vistas = new Set();
        estado.eventos = [...inpEv.files].filter(f => FOTO.test(f.name) && !vistas.has(chaveCopia(f)) && vistas.add(chaveCopia(f)));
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
            // cada rosto da foto vira um aluno: foto de turma/dupla entra na pasta de TODOS os reconhecidos
            const melhorPorAluno = new Map();
            for (const r of rostosDaFrente(rostos))
              if (r.emb) {
                const m = maisParecido(r.emb, estado.centros);
                if (m.qual >= 0 && (!melhorPorAluno.has(m.qual) || m.nota > melhorPorAluno.get(m.qual))) melhorPorAluno.set(m.qual, m.nota);
              }
            const matches = [...melhorPorAluno.entries()]
              .filter(([, nota]) => nota >= N_MEDIA)
              .map(([qual, nota]) => ({ nome: estado.alunos[qual].nome, nota, conf: nota >= N_ALTA ? "alta" : "media" }))
              .sort((a, b) => b.nota - a.nota);
            estado.resultados.push({ file, matches, rostos: (rostos || []).length, capa: await mini(file, 120) });
          }
          desenharResultados();
          const vazias = estado.resultados.filter(r => !r.matches.length).length;
          aviso(`Pronto: ${estado.resultados.length} fotos · ${vazias} sem certeza. Confira e grave.`);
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
          const ev = el("img", "thumb-img");
          if (r.capa) ev.src = r.capa;
          const info = el("div", "info");
          info.append(el("div", "nm", r.file.name + (r.rostos > 1 ? ` · ${r.rostos} rostos` : "")));
          const chips = el("div", "chips-rec");
          const pintar = () => {
            chips.replaceChildren();
            if (!r.matches.length) chips.append(el("span", "conf baixa", "sem certeza → _conferir"));
            r.matches.forEach(m => {
              const c = el("span", "chip-rec conf " + m.conf);
              c.append(document.createTextNode(m.nome + " "));
              const x = el("button", "chip-x", "✕");
              x.type = "button";
              x.onclick = () => {
                r.matches = r.matches.filter(y => y !== m);
                pintar();
              };
              c.append(x);
              chips.append(c);
            });
          };
          pintar();
          const add = el("select");
          add.append(new Option("+ incluir aluno", ""));
          nomes.forEach(n => add.append(new Option(n, n)));
          add.onchange = () => {
            if (add.value && !r.matches.some(m => m.nome === add.value)) {
              r.matches.push({ nome: add.value, conf: "media", nota: 0 });
              pintar();
            }
            add.value = "";
          };
          info.append(chips, add);
          linha.append(ev, info);
          lista.append(linha);
        });
      }

      async function gravar() {
        try {
          bGravar.disabled = true;
          const porAluno = new Map();
          const conferir = [];
          estado.resultados.forEach(r => {
            if (r.matches.length) r.matches.forEach(m => (porAluno.get(m.nome) || porAluno.set(m.nome, []).get(m.nome)).push(r));
            else conferir.push(r);
          });
          let copiadas = 0,
            repetidas = 0;
          for (const [nome, rs] of porAluno) {
            const aluno = estado.alunos.find(a => a.nome === nome);
            if (!aluno) continue;
            // professor vai para a pasta "Professores" (todos juntos, nomeados); aluno vai para a sua pasta/evento
            const destino = aluno.professor
              ? estado.profDir || (await estado.dir.getDirectoryHandle("Professores", { create: true }))
              : await aluno.h.getDirectoryHandle("evento", { create: true });
            let n = (await fotosDaPasta(destino)).length;
            const ja = await lerCopiadas(destino);
            const novas = [];
            for (const r of rs) {
              if (ja.has(chaveCopia(r.file))) {
                repetidas++;
                continue;
              }
              n++;
              const ext = (r.file.name.match(/\.[a-z0-9]+$/i) || [".jpg"])[0];
              await copiarPara(destino, `${nome} - evento (${n})${ext}`, r.file);
              ja.add(chaveCopia(r.file));
              novas.push(chaveCopia(r.file));
              copiadas++;
            }
            if (novas.length) await gravarCopiadas(destino, ja);
          }
          if (conferir.length) {
            const conf = await estado.dir.getDirectoryHandle("_conferir", { create: true });
            const ja = await lerCopiadas(conf);
            for (const r of conferir)
              if (!ja.has(chaveCopia(r.file))) {
                // dois fotógrafos podem ter fotos com o mesmo nome: a segunda não apaga a primeira
                let nome = r.file.name;
                for (let k = 2; await temArquivo(conf, nome); k++) nome = r.file.name.replace(/(\.[^.]+)$/, ` (${k})$1`);
                await copiarPara(conf, nome, r.file);
                ja.add(chaveCopia(r.file));
              }
            await gravarCopiadas(conf, ja);
          }
          U.toast(`${copiadas} foto(s) copiada(s)` + (conferir.length ? ` · ${conferir.length} em _conferir` : ""));
          aviso(
            `Pronto! ${copiadas} copiadas para /evento` +
              (repetidas ? ` · ${repetidas} já estavam lá (não copiei de novo)` : "") +
              (conferir.length ? ` e ${conferir.length} em _conferir.` : ".")
          );
          // fica desligado até reconhecer outras fotos (dois toques não copiam duas vezes)
        } catch (e) {
          C.handleErr(e);
          bGravar.disabled = false;
        }
      }
    },
    { div: true, wide: true }
  );
}

// ---------- Passo 6: conferir quem ficou SEM foto do evento ----------
// Trabalha em cima das pastas (o que de fato tem/não tem foto no "/evento"). Cruza com o marcador
// "🚷 não foi à formatura" por nome; quando não casa, usa uma marca local do próprio colégio. Nunca quebra.
const chaveNaoFoi = inst =>
  "z7naoFoi:" + U.slug((inst && inst.escola) || "evento") + "|" + ((inst && inst.ano) || "") + "|" + ((inst && inst.colNome) || "");
function lerLocal(inst) {
  try {
    return new Set(JSON.parse(localStorage.getItem(chaveNaoFoi(inst)) || "[]") || []);
  } catch (_) {
    return new Set();
  }
}
function gravarLocal(inst, set) {
  try {
    localStorage.setItem(chaveNaoFoi(inst), JSON.stringify([...set]));
  } catch (_) {
    /* sem espaço: segue */
  }
}
async function contarEvento(h) {
  try {
    const e = await h.getDirectoryHandle("evento");
    return (await fotosDaPasta(e)).length;
  } catch (_) {
    return 0;
  }
}
// marcadores "não foi" vindos do cadastro (coleção formandos), por nome — melhor esforço
async function flagsDoColegio(C, inst) {
  const m = new Map();
  if (!inst || !inst.escola) return m;
  try {
    const s = await C.FS.getDocs(C.FS.query(C.FS.collection(C.db, "formandos"), C.FS.limit(5000)));
    s.forEach(d => {
      const f = d.data();
      if (U.chave(f.instNome || "") !== U.chave(inst.escola)) return;
      const reg = { id: d.id, nao: !!f.naoFoiFormatura };
      m.set(U.chave(f.nome || ""), reg);
      m.set(U.chave(abreviarNome(f.nome || "")), reg);
    });
  } catch (_) {
    /* sem acesso aos formandos: usa só a marca local */
  }
  return m;
}
const nomeDaPasta = p => {
  const i = p.lastIndexOf(" - ");
  return U.chave(i >= 0 ? p.slice(i + 3) : p);
};

export function conferirEvento(C, inst) {
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador para conferir.");
  sheet(
    "🔎 Conferir fotos do evento",
    (fp, fechar) => {
      fp.append(
        el("p", "hint", "Confere quem ficou sem foto do evento. Quem você marcar como “não foi à formatura” não entra como pendência.")
      );
      const b = U.mkBtn("📁 Escolher a pasta do colégio e conferir", "btn-primary", () => rodar());
      const lista = el("div");
      const rodape = el("div", "actions");
      rodape.append(U.mkBtn("Fechar", "", fechar));
      fp.append(b, lista, rodape);

      async function rodar() {
        b.disabled = true;
        try {
          const dir = await escolherPastaColegio(inst);
          if (!dir) return (b.disabled = false);
          lista.textContent = "Lendo as pastas…";
          const subs = await subpastasDeAlunos(dir);
          const flags = await flagsDoColegio(C, inst);
          const local = lerLocal(inst);
          const alunos = [];
          for (const s of subs) {
            const n = await contarEvento(s.h);
            const reg = flags.get(nomeDaPasta(s.nome)) || null;
            const naoFoi = local.has(s.nome) || (reg && reg.nao);
            alunos.push({ nome: s.nome, fotos: n, reg, naoFoi });
          }
          desenhar(alunos, local);
        } catch (e) {
          C.handleErr(e);
        }
        b.disabled = false;
      }

      function desenhar(alunos, local) {
        lista.textContent = "";
        const com = alunos.filter(a => a.fotos > 0);
        const ok = alunos.filter(a => a.fotos === 0 && a.naoFoi);
        const falta = alunos.filter(a => a.fotos === 0 && !a.naoFoi);
        const grupo = (titulo, itens, cls, acao) => {
          if (!itens.length) return;
          lista.append(el("h4", "rec-grupo " + cls, `${titulo} (${itens.length})`));
          itens.forEach(a => {
            const linha = el("div", "rec-linha");
            linha.append(el("span", "rec-nome", a.nome + (a.fotos ? ` · ${a.fotos} foto(s)` : "")));
            if (acao) linha.append(acao(a));
            lista.append(linha);
          });
        };
        const marcar = (a, v) => {
          if (a.reg && a.reg.id) {
            C.FS.updateDoc(C.FS.doc(C.db, "formandos", a.reg.id), { naoFoiFormatura: v, atualizadoEm: U.todayStr() }).catch(e =>
              C.handleErr(e)
            );
            a.reg.nao = v;
          }
          if (v) local.add(a.nome);
          else local.delete(a.nome);
          gravarLocal(inst, local);
          a.naoFoi = v;
          desenhar(alunos, local);
        };
        grupo("✅ Com foto do evento", com, "ok");
        grupo("🚷 Não foi à formatura", ok, "espera", a => U.mkBtn("↩ Desfazer", "btn-sm", () => marcar(a, false)));
        grupo("⚠️ Sem foto do evento", falta, "falta", a => U.mkBtn("🚷 Não foi à formatura", "btn-sm", () => marcar(a, true)));
        if (!alunos.length) lista.append(el("p", "hint", "Nenhuma pasta de aluno aqui. Rode antes o reconhecimento do evento."));
      }
    },
    { div: true, wide: true }
  );
}
