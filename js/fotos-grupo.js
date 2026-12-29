// 👥 Fotos em grupo (29/12/2026, pedido do Adriano): a foto com dois ou mais alunos vai, em cópia, para a pasta de cada um.
// Funciona com as pastas já separadas. O que o app tem certeza ele copia sozinho; na dúvida ele mostra o rosto e pergunta,
// e cada resposta ensina o rosto daquele aluno: as fotos que faltam são refeitas e a pergunta vai sumindo.
// A foto original não muda de lugar nem é apagada.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { barraDe } from "./lr-barra.js";
import { abrirLupa } from "./lr-lupa.js";
import { liberar, natural } from "./fichas-separar.js";
import { rostosDaFoto } from "./rostos-motor.js";
import { chaveDoArquivo } from "./conferir-pastas.js";
import { pastaDeFora } from "./separar-alunos.js";
import { miniDe, vitrine } from "./grupo-vitrine.js";
import { ehCopia, moldesDoAluno, nomeDaCopia, quemEsta } from "./quem-esta.js";

const FOTO = /\.(jpe?g|png|webp)$/i;
const conta = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

async function arquivos(h) {
  const l = [];
  for await (const [nome, x] of h.entries()) if (x.kind === "file" && FOTO.test(nome)) l.push({ nome, h: x });
  return l.sort((a, b) => natural(a.nome, b.nome));
}
// { alunos: [{ nome, h, fotos, copias }], soltas }. A pasta do colégio com os alunos dentro da EDITADA também serve
async function lerPastas(dir) {
  const alunos = [];
  let editada = null;
  for await (const [nome, h] of dir.entries()) {
    if (h.kind !== "directory") continue;
    if (/^editada/i.test(nome)) editada = editada || h;
    else if (!pastaDeFora(nome) && !nome.startsWith("_") && !/^(professores|evento)$/i.test(nome)) {
      const l = await arquivos(h);
      const fotos = l.filter(x => !ehCopia(x.nome));
      if (fotos.length) alunos.push({ nome, h, fotos, copias: l.filter(x => ehCopia(x.nome)) });
    }
  }
  if (editada) {
    const d = await lerPastas(editada);
    if (d.alunos.length) return d;
    return { alunos: alunos.sort((a, b) => natural(a.nome, b.nome)), soltas: d.soltas };
  }
  return { alunos: alunos.sort((a, b) => natural(a.nome, b.nome)), soltas: await arquivos(dir) };
}
function recorte(canvas, b, lado = 120) {
  const w = Math.max(b.w, b.h) * 1.5;
  const c = Object.assign(document.createElement("canvas"), { width: lado, height: lado });
  c.getContext("2d").drawImage(canvas, b.x + b.w / 2 - w / 2, b.y + b.h / 2 - w / 2, w, w, 0, 0, lado, lado);
  return c.toDataURL("image/jpeg", 0.85);
}

// jaDir: a pasta que a tela de trás já tem aberta
export function abrirFotosEmGrupo(C, jaDir) {
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador.");
  let viva = true;
  sheet(
    "👥 Fotos em grupo",
    (p, close) => {
      p.classList.add("cp-janela", "fg");
      const barra = barraDe();
      const corpo = el("div", "fg-corpo");
      const pe = el("div", "panel-actions");
      pe.append(U.mkBtn("Fechar", "", close));
      p.append(barra.no, corpo, pe);
      let alunos = [];
      let lista = []; // { foto, dono, quem, caixas, sim: Set, resposta: Map, copias: Map, feita }
      let url = "";
      let fila = Promise.resolve(); // as cópias saem uma por vez, sem travar a próxima pergunta
      let faltam = 0;
      const mural = vitrine();
      // a foto na vitrine, com quem o app sabe agora. abrir = tocar para conferir (só depois de ler tudo)
      const mostrarNoMural = (x, abrir) => {
        const certos = x.sim || new Set(x.quem.filter(q => q.certo).map(q => q.k));
        const duvidas = x.quem.filter(q => !q.certo && !certos.has(q.k) && !(x.resposta && x.resposta.has(q.k)));
        const como = (k, certo) => ({ nome: alunos[k].nome, cara: alunos[k].cara, certo });
        mural.por({
          foto: x.foto,
          mini: x.mini,
          dono: x.dono >= 0 ? alunos[x.dono].nome : "",
          destinos: [...[...certos].map(k => como(k, true)), ...duvidas.map(q => como(q.k, false))],
          feita: !!abrir && certos.size > 0 && !duvidas.length && [...certos].every(k => x.copias.has(k)),
          lendo: !abrir,
          abrir
        });
      };

      const escolher = async () => {
        const dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" }).catch(() => null);
        if (dir) await comecar(dir);
      };
      const inicio = txt => {
        corpo.replaceChildren(
          el(
            "p",
            "hint",
            txt || "Escolha a pasta que tem uma pasta por aluno. O app acha as fotos com mais de um aluno e pergunta na dúvida."
          ),
          U.mkBtn("📁 Escolher a pasta dos alunos", "btn-primary", () => void escolher().catch(C.handleErr))
        );
      };
      async function comecar(dir) {
        if (!(await liberar(dir).catch(() => false))) return inicio("Falta liberar a pasta. Escolha de novo e toque em permitir.");
        corpo.replaceChildren(el("p", "hint", "Deixe esta janela aberta. As cópias são feitas depois que a barra terminar."), mural.no);
        barra.mostrar("Contando as fotos…");
        const d = await lerPastas(dir);
        alunos = d.alunos;
        if (alunos.length < 2) return barra.esconder(), inicio("Não achei pastas de alunos aqui. Primeiro aperte “Criar as pastas”.");
        barra.mostrar("Abrindo o reconhecimento de rosto…");
        const total = d.soltas.length + alunos.reduce((t, a) => t + a.fotos.length, 0);
        const t0 = Date.now();
        let n = 0;
        let falhas = 0;
        const ler = async (foto, dono) => {
          const min = n > 9 ? Math.ceil(((Date.now() - t0) / n / 60000) * (total - n)) : 0;
          barra.mostrar(
            `Vendo quem está em cada foto: ${n + 1} de ${total}${min ? ` · falta${min > 1 ? "m" : ""} ${min} min` : ""}`,
            n++,
            total
          );
          const x = { foto, dono, caras: [] };
          try {
            const r = await rostosDaFoto(await foto.h.getFile());
            x.caras = [...r.rostos, ...r.longe];
            x.w = r.canvas.width;
            x.a = r.canvas.height;
            x.mini = miniDe(r.canvas);
            mural.olhando(x.mini, foto.nome, dono >= 0 ? `Pasta ${alunos[dono].nome}` : "Foto solta na EDITADA");
            // o rosto que aparece ao lado do nome do aluno
            if (dono >= 0 && !alunos[dono].cara && r.rostos.length)
              alunos[dono].cara = recorte(r.canvas, r.rostos.reduce((q, y) => (q.box.w * q.box.h >= y.box.w * y.box.h ? q : y)).box);
          } catch (e) {
            falhas++;
            console.warn("[Z7] foto em grupo", foto.nome, e);
          }
          return x;
        };
        const lidas = [];
        alunos.forEach(a => (a.moldes = []));
        const aoVivo = l =>
          l.forEach(x => {
            x.quem = quemEsta(x.caras, alunos).filter(q => q.k !== x.dono);
            mostrarNoMural(x);
          });
        for (const [k, a] of alunos.entries()) {
          const dele = [];
          for (const f of a.fotos) {
            if (!viva) return;
            dele.push(await ler(f, k));
          }
          a.moldes = a.base = moldesDoAluno(dele.map(x => x.caras));
          lidas.push(...dele);
          // conheceu mais um aluno: ele pode estar nas fotos que já passaram
          aoVivo(lidas);
        }
        for (const f of d.soltas) {
          if (!viva) return;
          lidas.push(await ler(f, -1));
          aoVivo(lidas.slice(-1));
        }
        mural.olhando("");
        if (falhas === total) return barra.esconder(), inicio("O reconhecimento de rosto não abriu. Confira a internet e tente de novo.");
        barra.mostrar("Vendo quais cópias já existem…");
        lista = [];
        for (const x of lidas) {
          const y = { ...x, sim: new Set(), resposta: new Map(), ensina: [], copias: new Map(), feita: false };
          olhar(y);
          if (!y.quem.length) continue;
          for (const [k, a] of alunos.entries()) {
            const ja = k !== x.dono && (await copiaDe(a, x.foto));
            if (ja) y.copias.set(k, ja), y.resposta.set(k, true);
          }
          olhar(y);
          y.feita = !y.duvida && [...y.sim].every(k => y.copias.has(k));
          lista.push(y);
        }
        copiarCertas();
        barra.esconder();
        if (viva) resumo();
      }
      // quem está na foto, com o que o app sabe agora. O que a pessoa respondeu vale sempre
      function olhar(x) {
        x.quem = quemEsta(x.caras, alunos).filter(q => q.k !== x.dono);
        x.sim = new Set(x.quem.filter(q => q.certo).map(q => q.k));
        x.resposta.forEach((sim, k) => x.sim[sim ? "add" : "delete"](k));
        x.duvida = x.quem.some(q => !q.certo && !x.resposta.has(q.k));
      }
      const copiarCertas = () => lista.filter(x => !x.feita && !x.duvida).forEach(guardar);
      // cada resposta ensina: o rosto entra para o aluno, ou deixa de ser confundido com ele
      function aprender(x) {
        x.ensina = x.quem.filter(q => x.resposta.has(q.k)).map(q => ({ k: q.k, emb: q.emb, sim: x.resposta.get(q.k) }));
        const tudo = lista.flatMap(y => y.ensina);
        alunos.forEach((a, k) => {
          a.moldes = [...a.base, ...tudo.filter(e => e.k === k && e.sim).map(e => e.emb)];
          a.nao = tudo.filter(e => e.k === k && !e.sim).map(e => e.emb);
        });
        lista.filter(y => !y.feita && y !== x).forEach(olhar);
        copiarCertas();
      }
      // a cópia desta foto que já está na pasta do aluno (abriu a tela duas vezes: não copia de novo)
      async function copiaDe(a, foto) {
        if (!a.copias.length) return null;
        const file = await foto.h.getFile();
        for (const c of a.copias) {
          const g = await c.h.getFile();
          if (g.size === file.size && (await chaveDoArquivo(g)) === (await chaveDoArquivo(file))) return c.nome;
        }
        return null;
      }

      function resumo() {
        URL.revokeObjectURL(url);
        const duvida = lista.filter(x => x.duvida && !x.feita);
        const no = el("div", "fg-resumo");
        if (!lista.length) no.append(el("h3", null, "Não achei foto com mais de um aluno."));
        else if (!duvida.length) no.append(el("h3", null, "✅ Fotos em grupo prontas"));
        else no.append(el("h3", null, `Achei ${conta(lista.length, "foto em grupo", "fotos em grupo")}`));
        no.append(
          el(
            "p",
            "hint",
            "Cada aluno ganha uma cópia na pasta dele. A foto original fica no mesmo lugar. Toque numa foto para conferir ou mudar."
          )
        );
        const passo = (txt, sub, ...bts) => {
          const a = el("div", "ens-aviso");
          const t = el("div");
          t.append(el("b", null, txt), el("span", null, sub));
          a.append(t, ...bts);
          no.append(a);
        };
        if (duvida.length)
          passo(
            `${conta(duvida.length, "foto", "fotos")} com dúvida`,
            "O app mostra o rosto e pergunta. Cada resposta ensina, e ele pergunta menos.",
            U.mkBtn("Responder", "btn-primary", () => andar(duvida, 0, true))
          );
        const prontas = lista.filter(x => x.feita);
        if (prontas.length)
          passo(
            `${conta(prontas.length, "foto resolvida", "fotos resolvidas")}`,
            `São ${conta(
              prontas.reduce((t, x) => t + x.sim.size, 0),
              "cópia",
              "cópias"
            )} nas pastas dos alunos. Tem alguma errada? Dá para mudar.`,
            U.mkBtn("Ver uma por uma", "", () => andar(prontas, 0))
          );
        corpo.replaceChildren(no, mural.no);
        lista.forEach(noMural);
      }
      const noMural = x => mostrarNoMural(x, () => andar([x], 0));

      // uma foto por vez: quem está nela, e as perguntas na dúvida
      // soDuvida: as que o app resolveu sozinho, com o que aprendeu, não aparecem mais
      function andar(l, i, soDuvida) {
        while (soDuvida && l[i] && l[i].feita) i++;
        const x = l[i];
        if (!x) return resumo();
        const no = el("div", "fg-foto");
        const palco = el("div", "fg-palco");
        const quadro = el("div", "fg-quadro");
        const im = el("img");
        im.alt = x.foto.nome;
        quadro.append(im);
        palco.append(quadro);
        const lado = el("div", "fg-lado");
        no.append(palco, lado);
        void x.foto.h.getFile().then(
          f => {
            if (!no.isConnected && corpo.firstChild !== no) return;
            URL.revokeObjectURL(url);
            im.src = url = URL.createObjectURL(f);
            im.onclick = ev => {
              const r = im.getBoundingClientRect();
              abrirLupa({ nome: x.foto.nome, reduzida: f, ponto: [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height] });
            };
          },
          () => (im.alt = "Esta foto não abriu")
        );
        const pintar = () => {
          quadro.querySelectorAll(".fg-caixa").forEach(b => b.remove());
          for (const q of x.quem) {
            const b = el("span", "fg-caixa" + (aberta(q) ? " duvida" : x.sim.has(q.k) ? "" : " nao"));
            Object.assign(b.style, {
              left: (100 * q.box.x) / x.w + "%",
              top: (100 * q.box.y) / x.a + "%",
              width: (100 * q.box.w) / x.w + "%",
              height: (100 * q.box.h) / x.a + "%"
            });
            b.append(el("i", null, aberta(q) ? alunos[q.k].nome + "?" : alunos[q.k].nome));
            quadro.append(b);
          }
          const falta = x.quem.filter(aberta);
          const rolou = lado.scrollTop;
          lado.replaceChildren(
            el(
              "small",
              null,
              (soDuvida
                ? `Falta${l.filter(y => !y.feita).length > 1 ? "m" : ""} ${conta(l.filter(y => !y.feita).length, "foto", "fotos")}`
                : `Foto ${i + 1} de ${l.length}`) + ` · ${x.foto.nome}`
            )
          );
          if (x.dono >= 0) lado.append(el("p", "hint", `Esta foto já está na pasta ${alunos[x.dono].nome}.`));
          if (falta.length) lado.append(el("h3", null, "Quem está nesta foto?"));
          for (const q of falta) {
            const c = el("div", "fg-pergunta");
            const bts = el("div", "fg-simnao");
            bts.append(
              U.mkBtn("Sim", "btn-primary", () => responder(q.k, true)),
              U.mkBtn("Não", "", () => responder(q.k, false))
            );
            c.append(cara(q.k), el("b", null, `É ${alunos[q.k].nome}?`), bts);
            lado.append(c);
          }
          // uma caixinha por aluno: marcar e desmarcar vários, sem abrir lista
          const n = x.sim.size;
          const topo = el("div", "fg-topo");
          topo.append(
            el("h3", null, n ? `Vai para a pasta de ${conta(n, "aluno", "alunos")}` : "Marque quem está na foto"),
            U.mkBtn(antes ? "↩ Desfazer" : "Marcar todos", "btn-sm", todos)
          );
          lado.append(topo);
          const caixas = el("div", "fg-caixinhas");
          for (const k of ordem) {
            if (falta.some(q => q.k === k)) continue;
            const c = el("label", "fg-marca");
            const m = el("input");
            m.type = "checkbox";
            m.checked = x.sim.has(k);
            m.dataset.k = k;
            m.onchange = () => {
              antes = null;
              responder(k, m.checked);
              lado.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true });
            };
            c.append(m, cara(k), el("span", null, alunos[k].nome));
            caixas.append(c);
          }
          lado.append(caixas);
          const bts = el("div", "fg-bts");
          const volta = U.mkBtn("← Voltar", "", () => (i ? andar(l, i - 1) : resumo()));
          const vai = U.mkBtn(
            l.slice(i + 1).some(y => !soDuvida || !y.feita) ? "Confirmar e ir para a próxima" : "Confirmar e terminar",
            "btn-primary",
            () => {
              const q = x.quem.find(aberta);
              if (q) return U.toast(`Falta responder: é ${alunos[q.k].nome}?`);
              guardar(x);
              aprender(x);
              andar(l, i + 1, soDuvida);
            }
          );
          bts.append(
            volta,
            U.mkBtn("Pular", "", () => andar(l, i + 1, soDuvida)),
            vai
          );
          lado.append(bts);
          lado.scrollTop = rolou;
        };
        // quem o app achou vem primeiro; a ordem não muda enquanto a pessoa marca
        const ordem = [...new Set([...x.sim, ...x.quem.map(q => q.k), ...alunos.keys()])].filter(k => k !== x.dono);
        let antes = null; // como estava antes de "Marcar todos"
        const todos = () => {
          const volta = antes;
          antes = volta ? null : { sim: new Set(x.sim), resposta: new Map(x.resposta) };
          if (volta) Object.assign(x, volta);
          else ordem.forEach(k => (x.sim.add(k), x.resposta.set(k, true)));
          pintar();
        };
        const aberta = q => !q.certo && !x.resposta.has(q.k);
        const responder = (k, sim) => {
          x.resposta.set(k, sim);
          x.sim[sim ? "add" : "delete"](k);
          pintar();
        };
        pintar();
        corpo.replaceChildren(no);
      }
      const cara = k => {
        const im = el("img");
        im.alt = "";
        if (alunos[k].cara) im.src = alunos[k].cara;
        return im;
      };

      // deixa nas pastas só as cópias marcadas. Tirar vale só para a cópia que este app fez, nunca para a original
      function guardar(x) {
        x.feita = true;
        const quer = new Set(x.sim);
        faltam++;
        fila = fila.then(async () => {
          barra.mostrar(`Copiando ${x.foto.nome} · ${faltam > 1 ? `faltam ${faltam} fotos` : "última foto"}`);
          try {
            for (const [k, nome] of [...x.copias])
              if (!quer.has(k)) {
                await alunos[k].h.removeEntry(nome);
                alunos[k].copias = alunos[k].copias.filter(c => c.nome !== nome);
                x.copias.delete(k);
              }
            const file = await x.foto.h.getFile();
            for (const k of quer) {
              if (x.copias.has(k)) continue;
              const a = alunos[k];
              const usados = new Set(a.copias.map(c => c.nome.toUpperCase().replace(/\.[^.]+$/, "")));
              let n = 1;
              while (
                usados.has(
                  nomeDaCopia(a.nome, n, ".x")
                    .toUpperCase()
                    .replace(/\.[^.]+$/, "")
                )
              )
                n++;
              const nome = nomeDaCopia(a.nome, n, x.foto.nome);
              const h = await a.h.getFileHandle(nome, { create: true });
              const w = await h.createWritable();
              await w.write(file);
              await w.close();
              a.copias.push({ nome, h });
              x.copias.set(k, nome);
            }
          } catch (e) {
            x.feita = false;
            C.handleErr(e);
          }
          noMural(x);
          if (!--faltam) {
            barra.esconder();
            U.toast("✅ Cópias prontas nas pastas.");
          }
        });
      }
      const segurar = ev => (faltam || !barra.no.hidden) && ev.preventDefault();
      window.addEventListener("beforeunload", segurar);
      if (jaDir) void comecar(jaDir).catch(C.handleErr);
      else inicio();
    },
    { div: true, wide: true, fixa: true, onClose: () => (viva = false) }
  );
}
