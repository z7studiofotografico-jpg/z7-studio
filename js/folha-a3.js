// 🖨️ Montar a folha (23/12/2026, card Impressões): a folha A3 do Kit Paspatur e os quadros e fotos avulsas em todos os
// tamanhos. As fotos são as editadas, do computador (as do site são pequenas). A folha fica sempre à vista ao lado.
import { el, title, sheet, inp, field, sel } from "./ui.js";
import * as U from "./util.js";
import { TAMANHOS, encaixar, folhaKit } from "./impressoes-medidas.js";
import { desenhar, nitidez, jpgNoTamanho, recorte } from "./folha-desenho.js";
import { lerColegios } from "./leitura-unica.js";
import { alunoDaFoto, alunosDaTurma } from "./diploma-abrir.js";
import { fotosDaPasta, temComoLer } from "./fotos-no-pc.js";

const PECAS_KIT = ["a4", "f1", "f2", "f57", "f34"];

// de quem é a folha: aluno do cadastro (pelo colégio) ou o nome de um cliente de fora
function deQuem(C, aoMudar) {
  const box = el("div", "row3"),
    ano = new Date().getFullYear();
  const sC = el("select"),
    sA = sel(
      [ano - 1, ano, ano + 1].map(a => [String(a), String(a)]),
      String(ano)
    ),
    sN = el("select"),
    fora = inp("", "nome do cliente", 80);
  sC.append(new Option("Escolha o colégio", ""), new Option("Cliente de fora", "fora"));
  sN.append(new Option("Escolha o aluno", ""));
  const fN = field("Aluno", sN),
    fF = field("Nome", fora),
    fA = field("Turma", sA);
  fF.hidden = true;
  box.append(field("Colégio", sC), fA, fN, fF);
  let alunos = [],
    colegios = [],
    vez = 0;
  lerColegios(C)
    .then(l => {
      colegios = l.filter(c => c.nome && !c.juntadoEm).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      sC.append(...colegios.map(c => new Option(title(c.nome), c.id)));
    })
    .catch(e => C.handleErr(e));
  async function ler() {
    const eu = ++vez,
      deFora = sC.value === "fora";
    fF.hidden = !deFora;
    fN.hidden = fA.hidden = deFora;
    alunos = [];
    aoMudar(deFora ? { codigo: "", nome: fora.value.trim() } : null);
    const c = colegios.find(x => x.id === sC.value);
    if (!c) return;
    sN.replaceChildren(new Option("Lendo os alunos...", ""));
    try {
      const l = await alunosDaTurma(C, c, Number(sA.value));
      if (eu !== vez) return;
      alunos = l;
      sN.replaceChildren(
        new Option(l.length ? "Escolha o aluno" : "Nenhum aluno nesta turma", ""),
        ...l.map(a => new Option([a.nome, a.codigo].filter(Boolean).join(" · "), a.id))
      );
      aoMudar(null, true);
    } catch (e) {
      C.handleErr(e);
    }
  }
  const aluno = () => alunos.find(a => a.id === sN.value) || null;
  sC.addEventListener("change", ler);
  sA.addEventListener("change", ler);
  sN.addEventListener("change", () => aoMudar(aluno()));
  fora.addEventListener("input", () => aoMudar({ codigo: "", nome: fora.value.trim() }));
  return {
    box,
    // a foto traz o código do aluno no nome do arquivo: escolhe sozinho
    pelaFoto(arquivo) {
      const a = !sN.value && alunoDaFoto(arquivo, alunos);
      if (!a) return;
      sN.value = a.id;
      aoMudar(a);
    }
  };
}

// opcoes: { modo: "kit" | "avulsas", aluno: { codigo, nome }, qtds: { "10x15": 2 }, trocaModo: true, depois }
export function abrirFolha(C, opcoes = {}) {
  let modo = opcoes.modo || "kit",
    aluno = opcoes.aluno || null,
    comArte = false,
    arte = null,
    folhas = [],
    atual = 0,
    marcada = "",
    gerando = false,
    trouxe = "", // de quem são as fotos que vieram sozinhas da pasta
    fichaFora = null;
  const fotos = [], // { arq, img (pequena), larg, alt }
    qtds = Object.assign({}, opcoes.qtds),
    pecas = {}; // peça → { foto, zoom, dx, dy }
  const legenda = () => (aluno ? [aluno.codigo, title(aluno.nome)].filter(Boolean).join(" - ") : "");

  sheet(
    modo === "kit" && !opcoes.trocaModo
      ? "🖨️ Folha A3 do Kit Paspatur"
      : opcoes.trocaModo
        ? "🖨️ Montar a folha"
        : "🖨️ Quadros e fotos avulsas",
    (p, close) => {
      p.classList.add("fa3");
      const lado = el("div", "fa3-lado"),
        palco = el("div", "fa3-palco");
      // 1. de quem é
      let quem = null;
      if (aluno) lado.append(el("p", "fa3-dono", legenda()));
      else {
        quem = deQuem(C, (a, tentar) => {
          aluno = a;
          soltar(); // as fotos do aluno de antes saem
          if (a && a.codigo) trazer();
          if (tentar) fotos.some(f => (quem.pelaFoto(f.arq.name), aluno));
          pintar();
        });
        lado.append(quem.box);
      }
      // 2. as fotos
      const arq = el("input");
      arq.type = "file";
      arq.multiple = true;
      arq.accept = "image/jpeg,image/png";
      arq.hidden = true;
      arq.setAttribute("aria-label", "Fotos do aluno");
      const minis = el("div", "fa3-minis");
      const bPasta = U.mkBtn("Trazer as fotos do aluno", "btn-primary", () => trazer(true)),
        bFotos = U.mkBtn("Escolher as fotos", "", () => arq.click()),
        dizPasta = el("p", "hint"),
        bFicha = U.mkBtn("Usar também a foto da ficha", "", async () => {
          const f = fichaFora;
          fichaFora = null;
          await colocar([f]);
        });
      dizPasta.setAttribute("role", "status");
      const linhaFotos = el("div", "fa3-botoes");
      linhaFotos.append(bPasta, bFotos);
      lado.append(linhaFotos, arq, dizPasta, minis, bFicha);
      arq.addEventListener("change", () => {
        const l = [...arq.files];
        arq.value = "";
        colocar(l);
      });
      async function colocar(l, vale = () => true) {
        for (const f of l) {
          try {
            const g = await createImageBitmap(f);
            const q = Math.min(1, 1100 / Math.max(g.width, g.height));
            const img = await createImageBitmap(g, {
              resizeWidth: Math.round(g.width * q),
              resizeHeight: Math.round(g.height * q),
              resizeQuality: "high"
            });
            const nova = { arq: f, img, larg: g.width, alt: g.height };
            g.close();
            if (!vale()) return;
            fotos.push(nova);
            if (quem && !aluno) quem.pelaFoto(f.name);
          } catch (_) {
            U.toast(`Não consegui abrir a foto ${f.name}.`);
          }
          pintar();
        }
      }
      // todas as fotos da pasta do aluno, menos a da ficha. clicou = pode abrir a janela de escolher a pasta
      let vezPasta = 0;
      // trocou de aluno: nunca duas pessoas na mesma folha
      function soltar() {
        vezPasta++;
        dizPasta.textContent = "";
        if (!trouxe) return;
        fotos.length = 0;
        Object.keys(pecas).forEach(k => delete pecas[k]);
        fichaFora = null;
        trouxe = marcada = "";
      }
      async function trazer(clicou) {
        if (!temComoLer() || !aluno || !aluno.nome) return;
        const de = aluno,
          eu = ++vezPasta,
          vale = () => eu === vezPasta && aluno === de;
        dizPasta.textContent = "Procurando a pasta do aluno...";
        try {
          let nova = null;
          if (clicou && bPasta.dataset.escolher)
            nova = await window.showDirectoryPicker({ id: "z7-impressao", mode: "read" }).catch(() => null);
          if (clicou && bPasta.dataset.escolher && !nova) return (dizPasta.textContent = bPasta.dataset.dica || "");
          const r = await fotosDaPasta(de, { pedir: true, nova });
          if (!vale()) return;
          delete bPasta.dataset.escolher;
          bPasta.textContent = "Trazer as fotos do aluno";
          if (r.falta) {
            const dica = {
              raiz: "Só na primeira vez: escolha a pasta onde ficam os colégios. O app guarda e depois traz as fotos sozinho.",
              permissao: "Toque em Trazer as fotos do aluno e deixe o navegador ver a pasta.",
              pasta: "Não achei a pasta deste aluno. Escolha a pasta dele ou outra pasta de colégios."
            }[r.falta];
            if (r.falta !== "permissao") {
              bPasta.dataset.escolher = "1";
              bPasta.dataset.dica = dica;
              bPasta.textContent = r.falta === "raiz" ? "Escolher a pasta dos colégios" : "Escolher outra pasta";
            }
            dizPasta.textContent = dica;
            return;
          }
          trouxe = r.pasta;
          fichaFora = r.ficha;
          dizPasta.textContent = "Trazendo as fotos...";
          await colocar(r.fotos, vale);
          if (!vale()) return;
          const n = r.fotos.length;
          dizPasta.textContent = `${n} foto${n === 1 ? "" : "s"} da pasta ${r.pasta}.${r.ficha ? " A da ficha ficou de fora." : ""}`;
          pintar();
        } catch (e) {
          console.warn("[Z7] pasta do aluno", e);
          if (vale()) dizPasta.textContent = "Não consegui ler a pasta. Use Escolher as fotos.";
        }
      }
      // 3. o que vai na folha
      const escolha = el("div");
      const segs = (rot, lst, qual, fn) => {
        const s = el("div", "imp-abas");
        s.setAttribute("role", "group");
        s.setAttribute("aria-label", rot);
        lst.forEach(([k, t]) => {
          const b = U.mkBtn(t, qual() === k ? "btn-escuro" : "", () => {
            fn(k);
            [...s.children].forEach(x => x.classList.toggle("btn-escuro", x === b));
            montar();
          });
          s.append(b);
        });
        return s;
      };
      if (opcoes.trocaModo)
        lado.append(
          segs(
            "Qual folha",
            [
              ["kit", "Kit Paspatur"],
              ["avulsas", "Quadro e avulsas"]
            ],
            () => modo,
            k => {
              modo = k;
              controles();
            }
          )
        );
      lado.append(escolha);
      const arqArte = el("input");
      arqArte.type = "file";
      arqArte.accept = "image/jpeg,image/png";
      arqArte.hidden = true;
      arqArte.setAttribute("aria-label", "Arte pronta");
      arqArte.addEventListener("change", async () => {
        const f = arqArte.files[0];
        arqArte.value = "";
        if (!f) return;
        try {
          const g = await createImageBitmap(f);
          arte = { arq: f, img: g, larg: g.width, alt: g.height };
        } catch (_) {
          U.toast("Não consegui abrir esta arte.");
        }
        controles();
        pintar();
      });
      function controles() {
        escolha.replaceChildren();
        if (modo === "kit") {
          escolha.append(
            el("b", "fa3-rot", "No meio da folha"),
            segs(
              "No meio da folha",
              [
                ["fotos", "Duas fotos 10×15"],
                ["arte", "Calendário ou diploma"]
              ],
              () => (comArte ? "arte" : "fotos"),
              k => {
                comArte = k === "arte";
                controles();
              }
            )
          );
          if (comArte)
            escolha.append(
              U.mkBtn(arte ? "Trocar a arte" : "Escolher a arte pronta", "", () => arqArte.click()),
              arqArte,
              el("p", "hint", arte ? arte.arq.name : "É o arquivo A5 que você baixa em Artes para imprimir.")
            );
          return;
        }
        [
          ["Na folha A3", TAMANHOS.filter(t => !t.rolo)],
          ["No rolo de 61 cm", TAMANHOS.filter(t => t.rolo)]
        ].forEach(([tit, l]) => {
          const g = el("div", "fa3-tams");
          l.forEach(t => {
            const r = el("label", "fa3-tam" + (qtds[t.id] ? " on" : ""));
            const q = inp(qtds[t.id] || "", "0", 3);
            q.inputMode = "numeric";
            q.setAttribute("aria-label", `Quantas fotos ${t.nome} ${t.rolo ? "no rolo" : "na folha A3"}`);
            q.addEventListener("input", () => {
              qtds[t.id] = Math.min(200, Number(q.value.replace(/\D/g, "")) || 0);
              r.classList.toggle("on", !!qtds[t.id]);
              montar();
            });
            const n = el("span", null, t.nome);
            if (t.obs) n.append(el("small", null, t.obs));
            r.append(n, q);
            g.append(r);
          });
          escolha.append(el("b", "fa3-rot", tit), g);
        });
      }

      // a folha, sempre à vista
      const cv = el("canvas", "fa3-folha");
      cv.setAttribute("role", "img");
      const topo = el("div", "fa3-pag"),
        ajuste = el("div", "fa3-ajuste"),
        aviso = el("p", "hint");
      aviso.setAttribute("role", "status");
      const zoom = el("input");
      zoom.type = "range";
      zoom.min = 1;
      zoom.max = 2.5;
      zoom.step = 0.05;
      zoom.setAttribute("aria-label", "Aproximar a foto");
      ajuste.append(el("span", null, "Aproximar"), zoom);
      const baixar = U.mkBtn("Baixar em alta", "btn-primary", () => gerar());
      const pe = el("div", "fa3-pe");
      pe.append(U.mkBtn("Fechar", "", close), baixar);
      palco.append(topo, cv, ajuste, aviso, pe);
      const corpo = el("div", "fa3-corpo");
      corpo.append(lado, palco);
      p.append(corpo);

      const padrao = peca => (modo === "kit" ? PECAS_KIT.indexOf(peca) : Number(peca.split("#")[1]) || 0);
      const daPeca = peca => {
        if (peca === "arte") return arte ? { foto: arte, ajuste: (pecas.arte = pecas.arte || { dy: 0.5 }) } : null;
        if (!fotos.length) return null;
        const a = (pecas[peca] = pecas[peca] || {});
        const n = a.foto ?? padrao(peca);
        return { foto: fotos[n % fotos.length], n: n % fotos.length, ajuste: a };
      };
      function montar() {
        folhas = modo === "kit" ? [folhaKit(comArte)] : encaixar(qtds);
        atual = Math.min(atual, Math.max(0, folhas.length - 1));
        marcada = "";
        pintar();
      }
      const escala = f => 1300 / Math.max(f.w, f.h);
      function pintar() {
        const f = folhas[atual];
        minis.replaceChildren(
          ...fotos.map((x, i) => {
            const b = el("button", "fa3-mini");
            b.type = "button";
            b.setAttribute("aria-label", "Foto " + (i + 1));
            const usada = marcada && marcada !== "arte" && daPeca(marcada);
            b.setAttribute("aria-pressed", String(!!usada && usada.n === i));
            const c = el("canvas");
            c.width = 120;
            c.height = 150;
            const r = recorte({ w: 120, h: 150 }, x.img);
            const g = c.getContext("2d");
            if (r.gira) {
              const e = Math.max(120 / x.img.width, 150 / x.img.height);
              g.drawImage(x.img, (120 - x.img.width * e) / 2, 0, x.img.width * e, x.img.height * e);
            } else g.drawImage(x.img, r.cx, r.cy, r.cw, r.ch, 0, 0, 120, 150);
            b.append(c);
            b.addEventListener("click", () => {
              if (!marcada || marcada === "arte") return U.toast("Toque primeiro na foto da folha que você quer trocar.");
              pecas[marcada] = { foto: i };
              pintar();
            });
            return b;
          })
        );
        bFotos.textContent = fotos.length ? "Colocar mais fotos" : "Escolher as fotos";
        // cliente de fora não tem pasta de aluno; no celular não dá para ler a pasta do computador
        bPasta.hidden = !temComoLer() || !aluno || !aluno.codigo || /-IMP-/.test(aluno.codigo) || !!trouxe;
        bFotos.classList.toggle("btn-primary", !fotos.length && bPasta.hidden);
        bFicha.hidden = !fichaFora;
        cv.hidden = !f;
        ajuste.hidden = !marcada || !daPeca(marcada);
        topo.replaceChildren();
        baixar.disabled = true;
        if (!f) return (aviso.textContent = "Diga quantas fotos de cada tamanho. O app monta a folha aqui.");
        const e = escala(f);
        cv.width = Math.round(f.w * e);
        cv.height = Math.round(f.h * e);
        cv.setAttribute("aria-label", `Folha ${atual + 1} de ${folhas.length}`);
        desenhar(
          cv.getContext("2d"),
          f,
          e,
          v => {
            const d = daPeca(v.peca);
            return d && { img: d.foto.img, ajuste: d.ajuste };
          },
          legenda(),
          marcada
        );
        const passo = (t, n) => {
          const b = U.mkBtn(t, "", () => {
            atual += n;
            marcada = "";
            pintar();
          });
          b.disabled = !folhas[atual + n];
          return b;
        };
        const med = f.rolo ? `rolo, 61 × ${String(Math.round(f.h) / 10).replace(".", ",")} cm` : "folha A3";
        if (folhas.length > 1)
          topo.append(passo("Anterior", -1), el("b", null, `${atual + 1} de ${folhas.length}: ${med}`), passo("Próxima", 1));
        else topo.append(el("b", null, med[0].toUpperCase() + med.slice(1)));
        // tudo pronto? senão, o que falta
        const fraca = folhas.some(x =>
          x.vagas.some(v => {
            const d = v.peca !== "arte" && daPeca(v.peca);
            return d && nitidez(v, d.foto.larg, d.foto.alt, d.ajuste) < 120;
          })
        );
        const falta = !fotos.length
          ? "Escolha as fotos editadas, as grandes."
          : !aluno || !aluno.nome
            ? "Escolha de quem é a folha."
            : comArte && modo === "kit" && !arte
              ? "Falta escolher a arte pronta."
              : "";
        baixar.disabled = !!falta || gerando;
        if (!gerando) baixar.textContent = folhas.length > 1 ? `Baixar as ${folhas.length} folhas em alta` : "Baixar em alta";
        aviso.className = "hint" + (fraca && !falta ? " fa3-fraca" : "");
        aviso.textContent =
          falta ||
          (fraca
            ? "Tem foto pequena para o tamanho escolhido e ela pode sair sem nitidez. Use a foto editada grande."
            : marcada
              ? "Arraste para acertar a posição. Para trocar, toque na outra foto."
              : "Toque numa foto da folha para trocar, aproximar ou mudar a posição.");
      }
      zoom.addEventListener("input", () => {
        const d = daPeca(marcada);
        if (!d) return;
        d.ajuste.zoom = Number(zoom.value);
        pintar();
      });
      // toque escolhe; arrastar muda a parte da foto que aparece
      let puxa = null;
      const onde = ev => {
        const b = cv.getBoundingClientRect(),
          f = folhas[atual];
        return { x: ((ev.clientX - b.left) / b.width) * f.w, y: ((ev.clientY - b.top) / b.height) * f.h };
      };
      cv.addEventListener("pointerdown", ev => {
        const q = onde(ev);
        const v = folhas[atual].vagas.find(a => q.x >= a.x && q.x <= a.x + a.w && q.y >= a.y && q.y <= a.y + a.h);
        const antes = marcada;
        marcada = v && daPeca(v.peca) ? v.peca : "";
        if (marcada) {
          zoom.value = daPeca(marcada).ajuste.zoom || 1;
          if (antes === marcada) {
            puxa = { v, q };
            cv.setPointerCapture(ev.pointerId);
          }
        }
        cv.classList.toggle("fa3-puxa", !!marcada);
        pintar();
      });
      cv.addEventListener("pointermove", ev => {
        if (!puxa) return;
        const q = onde(ev),
          d = daPeca(marcada),
          r = recorte(puxa.v, d.foto.img, d.ajuste);
        const mx = q.x - puxa.q.x,
          my = q.y - puxa.q.y;
        const [px, py] = r.gira ? [my, -mx] : [mx, my];
        const anda = (total, parte, de, mm, tam) =>
          total - parte < 1 ? de : Math.min(1, Math.max(0, de - (mm * parte) / tam / (total - parte)));
        d.ajuste.dx = anda(d.foto.img.width, r.cw, d.ajuste.dx ?? 0.5, px, r.w);
        d.ajuste.dy = anda(d.foto.img.height, r.ch, d.ajuste.dy ?? 0.2, py, r.h);
        puxa.q = q;
        pintar();
      });
      ["pointerup", "pointercancel"].forEach(t => cv.addEventListener(t, () => (puxa = null)));

      async function gerar() {
        // o que está na tela agora: mexer na janela enquanto monta não mistura as folhas
        const prontas = folhas,
          kit = modo === "kit",
          nome = legenda();
        gerando = true;
        baixar.disabled = true;
        try {
          for (let i = 0; i < prontas.length; i++) {
            baixar.textContent = prontas.length > 1 ? `Montando ${i + 1} de ${prontas.length}...` : "Montando...";
            const f = prontas[i],
              dpi = f.rolo ? 200 : 300,
              e = dpi / 25.4;
            // abre em tamanho grande só as fotos desta folha
            const grandes = new Map();
            for (const v of f.vagas) {
              const d = daPeca(v.peca);
              if (!grandes.has(d.foto)) grandes.set(d.foto, await createImageBitmap(d.foto.arq));
            }
            const c = el("canvas");
            c.width = Math.round(f.w * e);
            c.height = Math.round(f.h * e);
            desenhar(
              c.getContext("2d"),
              f,
              e,
              v => {
                const d = daPeca(v.peca);
                return { img: grandes.get(d.foto), ajuste: d.ajuste };
              },
              nome
            );
            grandes.forEach(g => g.close());
            const b = await jpgNoTamanho(c, dpi);
            c.width = c.height = 1;
            const a = el("a");
            a.href = URL.createObjectURL(b);
            const oque = kit ? "A3 kit paspatur" : f.rolo ? "rolo" : "A3 avulsas";
            a.download = `${nome} - ${oque}${prontas.length > 1 ? " " + (i + 1) : ""}.jpg`.replace(/[\\/:*?"<>|]/g, " ");
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            await new Promise(ok => setTimeout(ok, 400));
          }
          U.toast(prontas.length > 1 ? "Folhas prontas na pasta Downloads." : "Folha pronta na pasta Downloads.");
        } catch (e) {
          console.warn("[Z7] folha", e);
          U.toast(e.message || "Não consegui montar a folha.");
        }
        gerando = false;
        pintar();
      }
      controles();
      montar();
      if (aluno && !bPasta.hidden) trazer();
    },
    { div: true, wide: true, fixa: true }
  );
}
