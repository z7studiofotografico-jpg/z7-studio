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
// a pasta dos professores tem vários rostos: o app não escolhe por ela, quem marca é a pessoa
const PROF = /^professor(es|as)?$/i;
const emOrdem = (a, b) => a.prof - b.prof || natural(a.nome, b.nome);
const conta = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

// o que já foi decidido em cada foto, neste computador: { "nome|tamanho": [pastas em que a pessoa disse não] }
const DECIDIDAS = "z7-fotos-grupo";
function decididas() {
  try {
    return JSON.parse(localStorage.getItem(DECIDIDAS)) || {};
  } catch (_) {
    return {};
  }
}
function decidir(chave, nao) {
  const l = { ...decididas(), [chave]: nao };
  try {
    localStorage.setItem(DECIDIDAS, JSON.stringify(Object.fromEntries(Object.entries(l).slice(-5000))));
  } catch (e) {
    console.warn("[Z7] fotos em grupo", e);
  }
}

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
    else if ((PROF.test(nome) || !pastaDeFora(nome)) && !nome.startsWith("_")) {
      const l = await arquivos(h);
      const fotos = l.filter(x => !ehCopia(x.nome));
      if (fotos.length) alunos.push({ nome, h, fotos, copias: l.filter(x => ehCopia(x.nome)), prof: PROF.test(nome) });
    }
  }
  if (editada) {
    const d = await lerPastas(editada);
    if (d.alunos.length) return d;
    return { alunos: alunos.sort(emOrdem), soltas: d.soltas, raiz: d.raiz };
  }
  return { alunos: alunos.sort(emOrdem), soltas: await arquivos(dir), raiz: dir };
}
// leva a foto original para outra pasta, com um número livre. Só tira de onde estava depois de conferir a que chegou
async function levarFoto(foto, de, para, nome) {
  const tem = new Set((await arquivos(para)).map(x => x.nome.toUpperCase().replace(/\.[^.]+$/, "")));
  let n = 1;
  while (tem.has(`${nome} (${n})`.toUpperCase())) n++;
  const file = await foto.h.getFile();
  const novo = `${nome} (${n})${(foto.nome.match(/\.[^.]+$/) || [".jpg"])[0]}`;
  const h = await para.getFileHandle(novo, { create: true });
  const w = await h.createWritable();
  await w.write(file);
  await w.close();
  if ((await h.getFile()).size !== file.size) throw new Error("A foto não chegou inteira na outra pasta. Ela continua onde estava.");
  await de.removeEntry(foto.nome);
  Object.assign(foto, { nome: novo, h });
}
function recorte(canvas, b, lado = 120) {
  const w = Math.max(b.w, b.h) * 1.5;
  const c = Object.assign(document.createElement("canvas"), { width: lado, height: lado });
  c.getContext("2d").drawImage(canvas, b.x + b.w / 2 - w / 2, b.y + b.h / 2 - w / 2, w, w, 0, 0, lado, lado);
  return c.toDataURL("image/jpeg", 0.85);
}

// jaDir: a pasta que a tela de trás já tem aberta. seguir(pasta): o próximo passo, conferir as pastas
export function abrirFotosEmGrupo(C, jaDir, seguir) {
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador.");
  let viva = true;
  sheet(
    "👥 Fotos em grupo",
    (p, close) => {
      p.classList.add("cp-janela", "fg");
      const barra = barraDe();
      const corpo = el("div", "fg-corpo");
      const pe = el("div", "panel-actions");
      const bSeguir = U.mkBtn("", "btn-primary fg-seguir", () => {});
      bSeguir.hidden = true;
      pe.append(U.mkBtn("Fechar", "", close), bSeguir);
      p.append(barra.no, corpo, pe);
      let alunos = [];
      let raiz = null; // a pasta que tem as pastas dos alunos
      let lista = []; // { foto, dono, quem, caixas, sim: Set, resposta: Map, copias: Map, feita }
      let semAluno = []; // fotos soltas em que o app não reconheceu ninguém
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
        raiz = d.raiz;
        if (alunos.filter(a => !a.prof).length < 2)
          return barra.esconder(), inicio("Não achei pastas de alunos aqui. Primeiro aperte “Criar as pastas”.");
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
            mural.olhando(miniDe(r.canvas, 1300), foto.nome, dono >= 0 ? `Pasta ${alunos[dono].nome}` : "Foto solta na EDITADA");
            // o rosto que aparece ao lado do nome do aluno
            if (dono >= 0 && !alunos[dono].prof && !alunos[dono].cara && r.rostos.length)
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
          a.moldes = a.base = a.prof ? [] : moldesDoAluno(dele.map(x => x.caras));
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
        lista = [];
        semAluno = [];
        const jaDito = decididas();
        for (const [i, x] of lidas.entries()) {
          if (!viva) return;
          barra.mostrar(`Vendo quais cópias já existem: ${i + 1} de ${lidas.length}`, i, lidas.length);
          const y = { ...x, sim: new Set(), resposta: new Map(), ensina: [], copias: new Map(), feita: false };
          olhar(y);
          if (!y.quem.length && y.dono >= 0) continue;
          await copiasDe(y, jaDito);
          olhar(y);
          if (!y.quem.length && !y.copias.size) {
            semAluno.push(y);
            continue;
          }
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
      // as cópias desta foto que já estão nas pastas (abriu a tela duas vezes: não copia de novo)
      async function copiasDe(y, jaDito) {
        const file = await y.foto.h.getFile();
        for (const [k, a] of alunos.entries()) {
          if (k === y.dono) continue;
          for (const c of a.copias) {
            c.peso ??= (await c.h.getFile()).size;
            if (c.peso !== file.size || (await chaveDoArquivo(await c.h.getFile())) !== (await chaveDoArquivo(file))) continue;
            y.copias.set(k, c.nome);
            y.resposta.set(k, true);
            break;
          }
        }
        y.chave = `${y.foto.nome}|${file.size}`;
        const nao = jaDito[y.chave];
        // já passou por aqui: quem a pessoa tirou não volta sozinho
        for (const q of y.quem)
          if (!y.copias.has(q.k) && (nao ? nao.includes(alunos[q.k].nome) : y.copias.size)) y.resposta.set(q.k, false);
      }

      function resumo() {
        URL.revokeObjectURL(url);
        const duvida = lista.filter(x => x.duvida && !x.feita);
        const no = el("div", "fg-resumo");
        if (!lista.length) no.append(el("h3", null, "Não achei foto com mais de um aluno."));
        else if (!duvida.length) no.append(el("h3", null, "✅ Fotos em grupo prontas"));
        else no.append(el("h3", null, `Achei ${conta(lista.length, "foto em grupo", "fotos em grupo")}`));
        // sempre um botão só para seguir: responder o que falta ou ir para o próximo passo
        bSeguir.hidden = !lista.length && !semAluno.length;
        bSeguir.disabled = false;
        bSeguir.textContent = duvida.length ? `Responder ${conta(duvida.length, "foto", "fotos")} →` : "Continuar: conferir as pastas →";
        bSeguir.onclick = async () => {
          if (duvida.length) return andar(duvida, 0, true);
          bSeguir.disabled = true;
          bSeguir.textContent = "Terminando as cópias…";
          await fila;
          if (!viva) return;
          // as cópias entram no lugar da hora em que a foto foi tirada
          const { foraDeOrdem, porNaOrdem } = await import("./ordem-da-hora.js");
          const erros = await porNaOrdem(await foraDeOrdem(raiz, barra.mostrar), barra.mostrar);
          if (erros.length) U.toast(`Não consegui pôr na ordem: ${erros.join(", ")}`, true);
          close();
          seguir(raiz);
        };
        if (lista.length && !duvida.length) no.append(el("p", "fg-fim", "Esta parte acabou. Aperte “Continuar” embaixo."));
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
        if (semAluno.length)
          passo(
            `${conta(semAluno.length, "foto solta", "fotos soltas")} sem aluno reconhecido`,
            "Parentes, professores, festa. Tem alguém ali? Marque a pasta para onde ela vai.",
            U.mkBtn("Ver uma por uma", "", () => andar([...semAluno], 0))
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
        bSeguir.hidden = true;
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
            el("h3", null, n ? `Vai para ${conta(n, "pasta", "pastas")}` : "Marque quem está na foto"),
            U.mkBtn(antes ? "↩ Desfazer" : "Marcar todos", "btn-sm", todos)
          );
          lado.append(topo);
          const caixas = el("div", "fg-caixinhas");
          if (x.dono >= 0) {
            // a separação errou a pasta: desmarcar o dono tira a foto de lá
            const c = caixinha(x.dono, !x.sai);
            c.querySelector("input").onchange = ev => {
              x.sai = !ev.target.checked;
              pintar();
              lado.querySelector(`[data-k="${x.dono}"]`)?.focus({ preventScroll: true });
            };
            caixas.append(c);
            if (x.sai)
              lado.append(
                el(
                  "p",
                  "hint",
                  n
                    ? `A foto sai da pasta ${alunos[x.dono].nome} e vai para quem está marcado.`
                    : `A foto sai da pasta ${alunos[x.dono].nome} e fica solta na EDITADA.`
                )
              );
          }
          for (const k of ordem) {
            if (falta.some(q => q.k === k)) continue;
            const c = caixinha(k, x.sim.has(k));
            const m = c.querySelector("input");
            m.onchange = () => {
              antes = null;
              responder(k, m.checked);
              lado.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true });
            };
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
          else ordem.filter(k => !alunos[k].prof).forEach(k => (x.sim.add(k), x.resposta.set(k, true)));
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
      const caixinha = (k, marcada) => {
        const c = el("label", "fg-marca");
        const m = el("input");
        Object.assign(m, { type: "checkbox", checked: marcada });
        m.dataset.k = k;
        const nome = el("span", null, alunos[k].nome);
        c.append(m, cara(k), nome);
        return c;
      };
      const cara = k => {
        if (alunos[k].prof) return el("i", "fg-prof", "👩‍🏫");
        const im = el("img");
        im.alt = "";
        if (alunos[k].cara) im.src = alunos[k].cara;
        return im;
      };

      // deixa nas pastas só as cópias marcadas. Tirar vale só para a cópia que este app fez, nunca para a original
      function guardar(x) {
        x.feita = true;
        if (x.sim.size && semAluno.includes(x)) {
          semAluno = semAluno.filter(y => y !== x);
          lista.push(x);
        }
        const quer = new Set(x.sim);
        const nao = x.quem.filter(q => !quer.has(q.k)).map(q => alunos[q.k].nome);
        const sai = x.sai;
        x.sai = false;
        if (!sai) decidir(x.chave, nao);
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
            if (sai) {
              const era = x.dono;
              const vai = [...quer].find(k => !alunos[k].prof) ?? [...quer][0] ?? -1;
              await levarFoto(x.foto, alunos[era].h, vai < 0 ? raiz : alunos[vai].h, vai < 0 ? "Solta" : alunos[vai].nome);
              x.dono = vai;
              x.resposta.set(era, false);
              // quem ficou com a original não precisa mais da cópia
              if (x.copias.has(vai)) await alunos[vai].h.removeEntry(x.copias.get(vai));
              if (vai >= 0) alunos[vai].copias = alunos[vai].copias.filter(c => c.nome !== x.copias.get(vai));
              x.copias.delete(vai);
              x.resposta.delete(vai);
              x.sim.delete(vai);
              quer.delete(vai);
              x.quem = x.quem.filter(q => q.k !== vai);
              x.chave = `${x.foto.nome}|${(await x.foto.h.getFile()).size}`;
              decidir(x.chave, [...nao, alunos[era].nome]);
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
            x.sai = sai;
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
