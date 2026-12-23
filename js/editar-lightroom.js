// 1️⃣ Editar no Lightroom (23/12/2026, pedido do Adriano; tomou o lugar do "Editar em lote (Photoshop)").
// Um clique: o app escolhe a pasta, o robô dentro do Lightroom aplica o estilo do estúdio, o app olha cada foto
// (rosto, corpo e parede), faz a conta (lr-conta.js) e devolve cor, corte e alinhamento para o Lightroom gravar.
// Os originais nunca mudam, e cada foto guarda no Lightroom um retrato de "Antes do robo Z7" para poder desfazer.
import { el, sheet, field, sel } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { ajusteCor, corte, geometria, linhaPedido, aprender, SEM_CORTE } from "./lr-conta.js";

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
  Sharpness: ["menos nitidez", "mais nitidez"]
};
const nomeFoto = f =>
  f.arquivo
    .split(/[\\/]/)
    .pop()
    .replace(/\.\w+$/, "");
const num = v => (v == null || v === "nil" || v === "" ? 0 : Number(v));
const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

// quais fotos entram: fora cópia virtual, sem o arquivo original e as que o robô já editou
export function separarFotos(lista, editadas) {
  const r = { novas: [], prontas: [], semOriginal: 0 };
  for (const f of lista) {
    if (f.copia === "true") continue;
    if (f.existe !== "sim") r.semOriginal++;
    else (editadas[f.uuid] ? r.prontas : r.novas).push(f);
  }
  return r;
}
// 12 fotos espalhadas pela pasta, para o teste mostrar de tudo um pouco
export const espalhadas = (l, n) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(((i + 0.5) * l.length) / n)]));

// a conta de uma foto: do que o app viu para o que o Lightroom grava
export function contaDaFoto(foto, visto, op, aprendido) {
  const cor = ajusteCor(visto.pele, num(foto.Exposure2012), num(foto.Highlights2012), aprendido);
  // foto em RAW tem a temperatura em graus Kelvin: o ajuste relativo só vale para JPG
  if (num(foto.Temperature)) delete cor.IncrementalTemperature;
  for (const c of Object.keys(cor)) if (COR.includes(c) ? !op.pele : !op.rosto) delete cor[c];
  return { ...(op.reto ? geometria(corte(visto), foto.orientation, num(foto.focal)) : null), ...cor };
}

// o corte que a foto já tinha: volta quando o robô não acha como cortar melhor
export const corteDeAntes = f =>
  Object.fromEntries(
    ["CropLeft", "CropTop", "CropRight", "CropBottom", "CropAngle"].map(c => [
      c,
      f[c] === undefined || f[c] === "nil" ? SEM_CORTE[c] : num(f[c])
    ])
  );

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

      // ---- 1ª vez: escolher a pasta do robô ----
      async function comecar() {
        const d = await R.lembrarPasta();
        if (d && (await R.podeUsar(d))) return painel(d);
        corpo.replaceChildren();
        const usar = async x => {
          if (!(await R.podeUsar(x, true))) return U.toast("O navegador precisa da sua permissão para falar com o Lightroom.", true);
          if ((await R.ler(x, "registro.txt")) === null)
            return U.toast("Esta não é a pasta do robô. Escolha a pasta “Z7 Robo”, em Documentos.", true);
          return painel(x);
        };
        if (d) {
          corpo.append(
            el("p", "", "O navegador pede a sua permissão para falar com o Lightroom deste computador."),
            U.mkBtn("Ligar ao Lightroom", "btn-primary", () => usar(d).catch(erro))
          );
          return;
        }
        const ende = "%USERPROFILE%\\Documents\\Z7 Robo";
        const passos = el("ol", "entrega-passos");
        [
          "Toque em “Copiar o endereço”.",
          "Toque em “Escolher a pasta”.",
          "Cole o endereço na barra do alto, aperte Enter e confirme."
        ].forEach(t => passos.append(el("li", "", t)));
        const bts = el("div", "lr-bts");
        bts.append(
          U.mkBtn("Copiar o endereço", "", () =>
            navigator.clipboard
              .writeText(ende)
              .then(() => U.toast("Endereço copiado."))
              .catch(erro)
          ),
          U.mkBtn("Escolher a pasta", "btn-primary", () => R.escolherPasta().then(usar).catch(erro))
        );
        corpo.append(el("b", "", "Só na primeira vez: mostre ao app onde fica o robô"), passos, bts);
      }

      // ---- a tela de sempre ----
      function painel(d) {
        const esq = el("div", "lr-lado");
        const dir = el("div", "lr-lado");
        dir.hidden = true;
        const grade = el("div", "lr-grade");
        grade.append(esq, dir);
        corpo.replaceChildren(grade);

        const lig = el("div", "lr-lig");
        const ligTxt = el("span", "", "Procurando o Lightroom…");
        lig.append(el("i"), ligTxt);
        const pasta = sel([], "", "Carregando as pastas…");
        pasta.disabled = true;
        const conta = el("p", "hint");
        const caixas = {};
        const opcao = (k, t, sub) => {
          const l = el("label", "lr-op");
          const c = el("input");
          c.type = "checkbox";
          c.checked = true;
          caixas[k] = c;
          l.append(c, el("b", "", t), el("span", "", sub));
          return l;
        };
        const bTeste = U.mkBtn("Testar em 12 fotos", "", () => void trabalhar(true));
        const bTudo = U.mkBtn("▶ Editar todas", "btn-primary", () => void trabalhar(false));
        const bts = el("div", "lr-bts");
        bts.append(bTeste, bTudo);
        esq.append(
          lig,
          field("Pasta do colégio", pasta),
          conta,
          opcao("reto", "Endireitar e centralizar a pessoa", "Sem cortar o capelo, as mãos nem os pés."),
          opcao("rosto", "Corrigir rosto claro demais", "Só nas fotos que precisam."),
          opcao("pele", "Pele natural", "Não deixa a pele laranja nem vermelha."),
          opcao("alta", "Salvar em alta na pasta EDITADA", "Os originais nunca são alterados."),
          bts
        );

        // o andamento e o antes e depois
        const tit = el("h3", "", "Editando as fotos");
        const quantas = el("b", "lr-quantas");
        const barra = el("div", "lr-barra");
        const cheio = el("i");
        barra.append(cheio);
        const aviso = el("p", "hint");
        const bParar = U.mkBtn("Parar", "btn-sm", () => {
          parar = true;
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
            "Corrija pelo menos 3 fotos no Lightroom do seu jeito e toque aqui. Ele compara com o que fez e usa o seu jeito nas próximas."
          ),
          bEns,
          resp
        );
        dir.append(tit, quantas, barra, aviso, bParar, pares, ens);

        let fotos = { novas: [], prontas: [], semOriginal: 0 };
        let editadas = {};
        let ligado = false;
        let carregou = false;
        const botoes = () => {
          const pode = ligado && !ocupado && !!pasta.value;
          bTeste.disabled = !pode || !fotos.novas.length;
          bTudo.disabled = !pode || !(fotos.novas.length || (caixas.alta.checked && fotos.prontas.length));
          bTudo.textContent =
            fotos.novas.length || !fotos.prontas.length
              ? "▶ Editar todas"
              : `Salvar em alta (${fotos.prontas.length.toLocaleString("pt-BR")})`;
          bEns.disabled = !pode || !fotos.prontas.length;
          pasta.disabled = ocupado || !carregou;
          bParar.hidden = !ocupado;
          Object.values(caixas).forEach(c => (c.disabled = ocupado));
        };
        caixas.alta.onchange = botoes;

        const travar = async f => {
          ocupado = true;
          botoes();
          try {
            return await f();
          } finally {
            ocupado = false;
            if (aberta) botoes();
          }
        };
        async function listar() {
          if (!pasta.value) return;
          conta.textContent = "Contando as fotos…";
          await R.pedir(d, [["LISTAR", "app-lista.tsv", pasta.value]]);
          editadas = await R.lerJson(d, "editadas.json");
          fotos = separarFotos(R.tabela(await R.ler(d, "app-lista.tsv")), editadas);
          const t = [plural(fotos.novas.length, "foto para editar", "fotos para editar")];
          if (fotos.prontas.length) t.push(plural(fotos.prontas.length, "já editada", "já editadas"));
          if (fotos.semOriginal) t.push(plural(fotos.semOriginal, "sem o arquivo original", "sem o arquivo original"));
          conta.textContent = t.join(" · ");
          dir.hidden = !fotos.prontas.length && !pares.childElementCount;
          if (!pares.childElementCount) [tit, quantas, barra, aviso].forEach(x => (x.hidden = true));
        }
        async function carregarPastas() {
          await R.pedir(d, [["PASTAS", "app-pastas.tsv"]]);
          const l = R.pastasDoLightroom(await R.ler(d, "app-pastas.tsv"));
          pasta.replaceChildren(
            ...sel(
              l.map(x => [x.caminho, `${x.nome} · ${plural(x.total, "foto", "fotos")}`]),
              "",
              "Escolha a pasta"
            ).childNodes
          );
          pasta.value = "";
          carregou = true;
        }
        pasta.onchange = () => {
          fotos = { novas: [], prontas: [], semOriginal: 0 };
          pares.replaceChildren();
          conta.textContent = "";
          travar(listar).catch(e => {
            conta.textContent = "";
            erro(e);
          });
        };
        const olharVida = async () => {
          ligado = await R.vivo(d);
          lig.className = "lr-lig" + (ligado ? " on" : "");
          ligTxt.textContent = ligado ? "Lightroom ligado neste computador" : "Abra o Lightroom neste computador";
          if (ligado && !carregou && !ocupado)
            await travar(carregarPastas).catch(e => {
              clearInterval(vigia);
              erro(e);
            });
          botoes();
        };
        vigia = setInterval(() => olharVida().catch(() => {}), 4000);
        olharVida().catch(erro);

        const anda = (feitas, total, t) => {
          quantas.textContent = `${Math.floor(feitas).toLocaleString("pt-BR")} de ${plural(total, "foto", "fotos")}`;
          cheio.style.width = `${total ? (100 * feitas) / total : 0}%`;
          if (t && !parar) aviso.textContent = t;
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
          await R.pedir(
            d,
            [
              ["EXPORTAR", "app-amostra.txt", "app-antes", 900, 85],
              ["ESTILO", "app-grupo.txt", ESTILO],
              ...(op.reto ? [["AJUSTAR", "app-inteira.txt", "Robo Z7"]] : []),
              ["LISTAR", "app-lista.tsv", pasta.value],
              ["EXPORTAR", "app-grupo.txt", "app-previa", 1400, 88]
            ],
            (a, b) => aoAndar(b === l.length ? (0.7 * a) / b : 0)
          );
          const agora = new Map(R.tabela(await R.ler(d, "app-lista.tsv")).map(f => [f.uuid, f]));
          const previas = await R.exportadas(d, "app-previa");
          const feitas = {};
          let i = 0;
          for (const f of l) {
            const arq = previas.get(f.uuid);
            if (arq) feitas[f.uuid] = contaDaFoto(agora.get(f.uuid) || f, await olharFoto(arq), op, aprendido);
            if (arq && op.reto && !("CropLeft" in feitas[f.uuid])) Object.assign(feitas[f.uuid], corteDeAntes(f));
            aoAndar(0.7 + (0.25 * ++i) / l.length);
          }
          const ks = Object.keys(feitas);
          if (!ks.length) throw new Error("O Lightroom não conseguiu abrir estas fotos.");
          await R.escrever(d, "app-ajustes.txt", ks.map(k => linhaPedido(k, feitas[k])).join("\n") + "\n");
          await R.pedir(d, [
            ["AJUSTAR", "app-ajustes.txt", "Robo Z7"],
            ["EXPORTAR", "app-amostra.txt", "app-depois", 900, 85]
          ]);
          ks.forEach(k => (editadas[k] = { dia: U.todayStr(), feito: feitas[k] }));
          await R.escrever(d, "editadas.json", JSON.stringify(editadas));
          const [antes, depois] = [await R.exportadas(d, "app-antes"), await R.exportadas(d, "app-depois")];
          for (const f of amostras)
            if (feitas[f.uuid] && antes.get(f.uuid) && depois.get(f.uuid)) await par(f, antes.get(f.uuid), depois.get(f.uuid));
          await Promise.all(["app-previa", "app-antes", "app-depois"].map(s => R.limpar(d, s)));
          return ks.length;
        }

        function trabalhar(teste) {
          const op = Object.fromEntries(Object.entries(caixas).map(([k, c]) => [k, c.checked]));
          const l = teste ? espalhadas(fotos.novas, 12) : fotos.novas;
          parar = false;
          dir.hidden = false;
          [tit, quantas, barra, aviso].forEach(x => (x.hidden = false));
          tit.textContent = teste ? "Testando em 12 fotos" : "Editando as fotos";
          return travar(async () => {
            let feitas = 0;
            if (l.length) {
              pares.replaceChildren();
              anda(0, l.length, "Pode usar o computador. Só não feche o Lightroom nem esta janela.");
              const aprendido = (await R.lerJson(d, "aprendido.json")).ajustes || {};
              for (let i = 0; i < l.length && !parar; i += LOTE) {
                const g = l.slice(i, i + LOTE);
                feitas += await grupo(g, op, teste ? g : espalhadas(g, 2), aprendido, x => anda(i + x * g.length, l.length));
                anda(Math.min(i + LOTE, l.length), l.length);
                while (pares.childElementCount > 12) pares.lastElementChild.remove();
              }
            }
            const total = fotos.prontas.length + feitas;
            if (!teste && op.alta && !parar && total) {
              tit.textContent = "Salvando em alta na pasta EDITADA";
              const ids = [...fotos.prontas, ...l].filter(f => editadas[f.uuid]).map(f => f.uuid);
              await R.escrever(d, "app-editada.txt", ids.join("\n") + "\n");
              anda(0, ids.length, "Pode usar o computador. Só não feche o Lightroom nem esta janela.");
              const [r] = await R.pedir(d, [["EDITADA", "app-editada.txt", "editada.tsv"]], (a, b) => anda(a, b));
              const ruins = (r.match(/(\d+) com erro/g) || []).reduce((s, x) => s + parseInt(x), 0);
              const ja = Number((r.match(/(\d+) ja estavam/) || [])[1] || 0);
              anda(ids.length, ids.length);
              aviso.textContent =
                "Pronto. As fotos em alta estão na pasta EDITADA, ao lado das originais." +
                (ja ? ` ${plural(ja, "já estava lá e ficou como estava", "já estavam lá e ficaram como estavam")}.` : "") +
                (ruins ? ` ${plural(ruins, "não pôde ser salva", "não puderam ser salvas")}.` : "");
            } else
              aviso.textContent = parar
                ? "Parado. Para continuar, toque em ▶ Editar todas: ele segue de onde parou."
                : teste
                  ? "Teste pronto. Se gostou, toque em ▶ Editar todas."
                  : "Pronto. As fotos já estão editadas no Lightroom.";
            tit.textContent = parar ? "Parado" : "Pronto";
            await listar();
          }).catch(e => {
            tit.textContent = "Parou";
            aviso.textContent = `${(e && e.message) || "Não deu certo."} O que já foi feito está guardado.`;
            erro(e);
          });
        }

        const ensinar = () =>
          travar(async () => {
            resp.textContent = "Comparando…";
            try {
              await listar();
              const l = fotos.prontas.filter(f => (editadas[f.uuid] || {}).feito);
              const guardado = await R.lerJson(d, "aprendido.json");
              const ver = f => Object.fromEntries(Object.keys(DIZER).map(c => [c, num(f[c])]));
              const r = aprender(
                l.map(f => ({ feito: editadas[f.uuid].feito, agora: ver(f) })),
                guardado.ajustes || {}
              );
              if (!r.mudou.length) {
                resp.textContent =
                  r.fotos < 3
                    ? `Achei ${plural(r.fotos, "foto corrigida", "fotos corrigidas")}. Corrija pelo menos 3 para ele aprender.`
                    : "As suas correções foram cada uma para um lado, então ele não mudou nada.";
                return;
              }
              // o que ele já aprendeu não conta duas vezes
              for (const f of l) for (const c of Object.keys(DIZER)) if (c in editadas[f.uuid].feito) editadas[f.uuid].feito[c] = num(f[c]);
              await R.escrever(d, "aprendido.json", JSON.stringify({ dia: U.todayStr(), ajustes: r.novo }));
              await R.escrever(d, "editadas.json", JSON.stringify(editadas));
              const antes = guardado.ajustes || {};
              resp.textContent = `Aprendi com ${plural(r.fotos, "foto", "fotos")}: ${r.mudou
                .map(c => DIZER[c][r.novo[c] > (antes[c] || 0) ? 1 : 0])
                .join(", ")}. Vale para as próximas.`;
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
