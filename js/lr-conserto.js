// 🔧 A janela "Consertar a foto" (28/12/2026, pedido do Adriano): uma foto por vez, com o erro que o robô achou já consertado.
// A pessoa confere, muda nos botões ou escreve o que quer; o Lightroom deste computador grava e devolve a foto pronta.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { barraDe } from "./lr-barra.js";
import { linhaPedido, SEM_CORTE, CAMPOS_CORTE } from "./lr-conta.js";
import { nomeFoto, num } from "./lr-fotos.js";
import { naMemoria, oErro, ondeTocou } from "./lr-cartao.js";
import { ERROS, diferenca } from "./lr-erros.js";
import {
  ABAS,
  abaDe,
  valores,
  mudarCorte,
  entender,
  endireitar,
  noArquivo,
  fotoDe,
  rostosNoArquivo,
  peleParecida,
  corteInteiro,
  cortarNaMoldura,
  molduraDoCorte,
  pontosDoCorte,
  PASSO_CORTE
} from "./lr-ajustes.js";
import { criarMoldura } from "./lr-moldura.js";
import { abrirLupa } from "./lr-lupa.js";

const ESPERA = 600; // junta os toques seguidos num pedido só
const LADO = 1400;

// com: { d, fotos, editada(f), imagens(f) → [antes, consertada] ou null, usar(fn), url(blob), responder(f, resposta), corrigir(f), separar(f), naMao(f), fim() }
export function abrirConserto(com) {
  const { d, fotos } = com;
  let qual = 0;
  let aberta = true;
  let relogio = 0;
  let f, e, base, toques, inicial, corteAgora, filaCorte, manchas, tirou, vals, sujo, foto, aba;
  let indo = null;
  const tela = {};
  const fechar = sheet("🔧 Consertar a foto", montar, {
    div: true,
    wide: true,
    fixa: true,
    onClose: () => {
      aberta = false;
      clearTimeout(relogio);
      com.naMao(null);
      com.fim();
    }
  });
  // o robô pode estar trabalhando no lote: o conserto é o próximo da fila
  const pedir = (linhas, texto = "Consertando no Lightroom…") =>
    R.pedir(
      d,
      linhas,
      () => tela.barra.mostrar(texto),
      () => tela.barra.mostrar("O robô está terminando uma parte. A sua foto é a próxima…")
    );
  abrirFoto();

  function montar(p) {
    const corpo = el("div", "lr-corpo lr-cons");
    const grade = el("div", "lr-cons-grade");
    tela.conta = el("p", "lr-cons-conta");
    // a comparação: arrastar para o lado mostra como era
    tela.cmp = el("div", "lr-cmp");
    tela.depois = el("img", "lr-cmp-d");
    tela.antes = el("img", "lr-cmp-a");
    tela.antes.alt = "";
    tela.risca = el("i");
    tela.puxa = el("input");
    Object.assign(tela.puxa, { type: "range", min: 0, max: 100, value: 50 });
    tela.puxa.setAttribute("aria-label", "Comparar antes e depois");
    tela.puxa.oninput = () => tela.cmp.style.setProperty("--x", tela.puxa.value + "%");
    // tocar sem arrastar aproxima; a risca volta para onde estava
    tela.puxa.onpointerdown = ev => {
      const [x, y, era] = [ev.clientX, ev.clientY, tela.puxa.value];
      tela.puxa.onclick = q => {
        tela.puxa.onclick = null;
        if (Math.hypot(q.clientX - x, q.clientY - y) > 5) return;
        tela.puxa.value = era;
        tela.puxa.oninput();
        verDePerto(ondeTocou(q, tela.cmp));
      };
    };
    tela.pontos = el("div", "lr-pontos");
    tela.pontos.onclick = marcarPonto;
    tela.cmp.append(
      tela.depois,
      tela.antes,
      tela.risca,
      el("span", "lr-cmp-t1", "Antes"),
      el("span", "lr-cmp-t2", "Consertada"),
      tela.puxa,
      tela.pontos
    );
    const palco = el("div", "lr-cons-foto");
    tela.moldura = criarMoldura({ aoCortar: cortar, aoVoltar: () => modoMoldura(false) });
    tela.perto = U.mkBtn("🔍 Ver de perto", "btn-sm lr-perto", () => verDePerto());
    palco.append(tela.cmp, tela.moldura.camada, tela.perto);
    tela.lado = el("div", "lr-cons-lado");
    grade.append(palco, tela.lado);
    corpo.append(tela.conta, grade);
    const pe = el("div", "panel-actions");
    pe.append(U.mkBtn("Fechar", "", () => (indo ? U.toast("Espere a barra terminar.") : fechar())));
    p.append(corpo, pe);

    tela.erro = el("p", "lr-cons-erro");
    tela.fiz = el("p");
    tela.barra = barraDe();
    tela.falha = el("p", "err");
    tela.falha.setAttribute("role", "alert");
    tela.boa = U.mkBtn("✓ Ficou boa, próxima", "btn-primary lr-cons-boa", () => void responder(false));
    tela.abas = el("div", "lr-abas");
    tela.abas.setAttribute("role", "group");
    tela.abas.setAttribute("aria-label", "Tipo de ajuste");
    tela.linhas = el("div", "lr-ajustes");
    const campo = el("input");
    campo.type = "text";
    campo.maxLength = 200;
    campo.placeholder = "Ex.: mais branco e menos laranja";
    const escrever = el("form", "lr-escrever");
    const rotulo = el("label", "", "Ou escreva o que quer");
    rotulo.append(campo);
    escrever.append(
      rotulo,
      U.mkBtn("Fazer", "", () => pedirPorEscrito())
    );
    escrever.onsubmit = ev => {
      ev.preventDefault();
      pedirPorEscrito();
    };
    function pedirPorEscrito() {
      const l = entender(campo.value);
      if (!l.length) {
        tela.falha.textContent = campo.value.trim()
          ? "Não entendi. Escreva como: mais claro, menos laranja, rosto mais escuro."
          : "Escreva o que você quer mudar.";
        return;
      }
      campo.value = "";
      aba = abaDe(l.at(-1)[0]);
      l.forEach(([q, n]) => tocar(q, n));
    }
    const links = el("div", "lr-cons-links");
    tela.era = U.mkBtn("Deixar como era", "lr-link", () => void responder(true));
    links.append(
      tela.era,
      U.mkBtn("Separar esta foto", "lr-link", () => void sair(com.separar))
    );
    tela.normal = el("div");
    tela.normal.append(
      tela.boa,
      tela.abas,
      tela.linhas,
      escrever,
      U.mkBtn("✏️ Corrigir no Lightroom", "", () => void sair(com.corrigir, true)),
      links
    );
    // tirar espinha: tocar em cada uma na foto
    tela.espinha = el("div");
    tela.tirar = U.mkBtn("Tirar", "btn-primary lr-cons-boa", () => {
      filaCorte.push(["espinha", [...manchas]]);
      modoEspinha(false);
      mexeu();
    });
    tela.desmarcar = U.mkBtn("Desmarcar a última", "", () => {
      manchas.pop();
      pintarPontos();
    });
    tela.espinha.append(
      el("p", "lr-passo-txt", "1. Toque em cada espinha na foto.\n2. Depois aperte Tirar."),
      tela.tirar,
      tela.desmarcar,
      U.mkBtn("Voltar", "", () => modoEspinha(false))
    );
    tela.lado.append(tela.erro, tela.fiz, tela.barra.no, tela.falha, tela.normal, tela.espinha, tela.moldura.painel);
  }

  function abrirFoto() {
    f = fotos[qual];
    com.naMao(f);
    e = com.editada(f) || {};
    base = foto = null;
    corteAgora = null;
    filaCorte = [];
    vals = {};
    manchas = [];
    tirou = false;
    toques = {};
    inicial = {};
    (e.erros || []).forEach(k => Object.assign(inicial, ERROS[k].marca));
    aba = e.erros && e.erros.length ? ERROS[e.erros[0]].aba : "Luz";
    sujo = false;
    tela.conta.textContent = `${fotos.length > 1 ? `Foto ${qual + 1} de ${fotos.length} · ` : ""}${nomeFoto(f)}`;
    tela.erro.textContent = oErro(e);
    tela.erro.hidden = !tela.erro.textContent;
    tela.fiz.textContent =
      e.erros && e.erros.length ? e.erros.map(k => ERROS[k].fiz).join(" ") + " Veja se ficou bom." : "Escolha o que mudar.";
    tela.falha.textContent = "";
    tela.boa.textContent = qual + 1 < fotos.length ? "✓ Ficou boa, próxima" : "✓ Ficou boa";
    tela.puxa.value = 50;
    tela.cmp.style.setProperty("--x", "50%");
    modoEspinha(false);
    modoMoldura(false);
    pintar();
    tela.cmp.hidden = true;
    const minha = f;
    void rodar(async () => {
      let l = await com.imagens(f);
      if (!l) {
        tela.barra.mostrar("Abrindo a foto…");
        await R.escrever(d, "app-um.txt", f.uuid + "\n");
        l = await exportar([], "Abrindo a foto…");
      }
      if (minha !== f) return;
      tela.antes.src = com.url(l[0]);
      mostrarFoto(l.at(-1));
    });
  }
  // no tamanho real, para ver o granulado; se tiver, tira ali mesmo
  function verDePerto(ponto) {
    if (!foto || indo || sujo) return U.toast("Espere a barra terminar.");
    const tirar = () => {
      aba = "Detalhe";
      tocar("granulado", -1);
    };
    abrirLupa({ d, f, reduzida: foto, ponto, acao: { texto: "Tirar o granulado", faz: tirar } });
  }
  function mostrarFoto(b) {
    foto = b;
    tela.depois.src = com.url(b);
    tela.depois.alt = nomeFoto(f) + " consertada";
    tela.cmp.hidden = false;
  }
  async function exportar(antes, texto, depois = []) {
    await R.limpar(d, "app-um");
    await pedir([...antes, ["EXPORTAR", "app-um.txt", "app-um", LADO, 90], ...depois], texto);
    const x = (await R.exportadas(d, "app-um")).get(f.uuid);
    if (!x) throw new Error("O Lightroom não conseguiu abrir esta foto.");
    const r = await naMemoria([x]);
    await R.limpar(d, "app-um");
    return r;
  }

  // uma coisa por vez com o Lightroom; o que falhar aparece na janela e pode ser tentado de novo
  function rodar(faz, direto) {
    const p = (indo || Promise.resolve(true)).then(async () => {
      if (!aberta) return false;
      try {
        await (direto ? faz() : com.usar(faz));
        return true;
      } catch (x) {
        console.warn("[Z7] conserto", x);
        tela.falha.textContent = (x && x.message) || "Não deu certo. Tente de novo.";
        return false;
      }
    });
    indo = p;
    pintar();
    return p.then(ok => {
      if (indo === p) {
        indo = null;
        tela.barra.esconder();
        pintar();
      }
      return ok;
    });
  }

  function tocar(q, n) {
    tela.falha.textContent = "";
    if (q === "espinha") return modoEspinha(true);
    if (q === "formato") return void escolherMoldura(Math.sign(n));
    toques[q] = (toques[q] || 0) + n;
    if (PASSO_CORTE[q] || q === "linhas" || q === "semCorte") filaCorte.push([q, n]);
    mexeu();
  }
  function mexeu() {
    sujo = true;
    pintar();
    clearTimeout(relogio);
    relogio = setTimeout(() => void rodar(gravar), ESPERA);
  }

  async function lerBase() {
    await R.escrever(d, "app-um.txt", f.uuid + "\n");
    await pedir([["AJUSTES", "app-um.txt", "app-um-ajustes.tsv"]]);
    const [x] = R.tabela(await R.ler(d, "app-um-ajustes.tsv"));
    if (!x) throw new Error("O Lightroom não achou esta foto.");
    base = { ficha: fotoDe(x), linha: x };
    for (const [c, v] of Object.entries(x)) if (v !== "nil" && v !== "" && Number.isFinite(Number(v))) base[c] = Number(v);
    for (const c of CAMPOS_CORTE) base[c] = c in base ? base[c] : SEM_CORTE[c];
    corteAgora = Object.fromEntries(CAMPOS_CORTE.map(c => [c, base[c]]));
  }
  // a luz e a pele do rosto mudam só no rosto: na primeira vez, o app mostra ao Lightroom onde ele está
  async function lugarDoRosto(corteDaFoto) {
    if (base.temRosto || !("RostoLuz" in vals || "RostoTextura" in vals)) return {};
    tela.barra.mostrar("Achando o rosto…");
    const { olharFoto } = await import("./lr-olhar.js");
    const Rostos = rostosNoArquivo((await olharFoto(foto)).pele, { ...base.linha, ...corteDaFoto });
    tela.barra.mostrar("Consertando no Lightroom…");
    if (Rostos) return { Rostos };
    tela.falha.textContent = "Não achei o rosto nesta foto. Use a aba Luz.";
    ["RostoLuz", "RostoTextura"].forEach(c => delete vals[c]);
    ["luzRosto", "pele"].forEach(q => delete toques[q]);
    return {};
  }
  async function pontosDaFoto() {
    const b = await createImageBitmap(foto);
    const c = Object.assign(document.createElement("canvas"), { width: b.width, height: b.height });
    const g = c.getContext("2d");
    g.drawImage(b, 0, 0);
    b.close();
    return g.getImageData(0, 0, c.width, c.height);
  }

  // ---------- em pé ou deitada ----------
  // Num pedido só: abre o corte, tira a imagem da foto inteira e devolve o corte como estava. Assim nada muda se a pessoa voltar.
  async function escolherMoldura(lado) {
    clearTimeout(relogio);
    const minha = f;
    const texto = "Abrindo a foto inteira…";
    await rodar(async () => {
      await gravar();
      tela.barra.mostrar(texto);
      if (!base) await lerBase();
      const ficha = base.ficha;
      const inteiro = corteInteiro(corteAgora, ficha);
      const so = c => linhaPedido(f.uuid, { HasCrop: true, ...Object.fromEntries(CAMPOS_CORTE.map(k => [k, c[k]])) }) + "\n";
      await R.escrever(d, "app-um-inteira.txt", so(inteiro));
      await R.escrever(d, "app-um-volta.txt", so(corteAgora));
      const volta = [["AJUSTAR", "app-um-volta.txt", "Robo Z7"]];
      let b;
      try {
        [b] = await exportar([["AJUSTAR", "app-um-inteira.txt", "Robo Z7"]], texto, volta);
      } catch (x) {
        await pedir(volta, texto);
        throw x;
      }
      tela.barra.mostrar("Achando o rosto…");
      const { olharFoto } = await import("./lr-olhar.js");
      // sem rosto, a moldura começa no meio do corte de agora
      const visto = await olharFoto(b).catch(() => null);
      if (minha !== f || !aberta) return;
      tela.moldura.abrir(lado, {
        url: com.url(b),
        pontos: pontosDoCorte(inteiro, ficha),
        agora: molduraDoCorte(corteAgora, inteiro, ficha),
        rostos: (visto && visto.pele) || []
      });
      tela.inteiro = inteiro;
      modoMoldura(true);
    });
  }
  function cortar(moldura, lado) {
    filaCorte.push(["formato", cortarNaMoldura(tela.inteiro, base.ficha, moldura)]);
    toques.formato = lado;
    modoMoldura(false);
    mexeu();
  }
  function modoMoldura(liga) {
    tela.normal.hidden = tela.fiz.hidden = tela.cmp.hidden = tela.perto.hidden = liga;
    tela.moldura.camada.hidden = tela.moldura.painel.hidden = !liga;
    tela.erro.hidden = liga || !tela.erro.textContent;
  }

  // leva para o Lightroom tudo o que foi tocado até agora e traz a foto pronta
  async function gravar() {
    if (!sujo) return;
    sujo = false;
    const fila = filaCorte;
    filaCorte = [];
    const minha = f;
    try {
      tela.barra.mostrar("Consertando no Lightroom…");
      if (!base) await lerBase();
      const corteDaFoto = { ...corteAgora };
      const pontos = [];
      while (fila.length) {
        const [q, n] = fila[0];
        const ficha = {
          ...base.ficha,
          pv: num(vals.PerspectiveVertical ?? base.PerspectiveVertical),
          ph: num(vals.PerspectiveHorizontal ?? base.PerspectiveHorizontal)
        };
        if (q === "espinha") {
          const img = await pontosDaFoto();
          for (const p of n) {
            const de = noArquivo(peleParecida(img, p, n), corteAgora, ficha);
            pontos.push([f.uuid, ...Object.values(noArquivo(p, corteAgora, ficha)), de.x, de.y]);
          }
        } else if (q === "formato") Object.assign(vals, n);
        else if (q === "semCorte") {
          delete toques.formato;
          const { CropConstrainToWarp: _, ...inteira } = SEM_CORTE;
          Object.assign(vals, inteira);
          corteAgora = Object.fromEntries(CAMPOS_CORTE.map(c => [c, SEM_CORTE[c]]));
        } else if (q === "linhas") {
          tela.barra.mostrar("Olhando as linhas do fundo…");
          const { olharFoto } = await import("./lr-olhar.js");
          const novo = endireitar(await olharFoto(foto), corteAgora, ficha);
          tela.barra.mostrar("Consertando no Lightroom…");
          if (!novo) tela.falha.textContent = "Não achei uma linha reta no fundo. Use os botões de girar.";
          else Object.assign(vals, novo);
        } else Object.assign(vals, mudarCorte(corteAgora, ficha, PASSO_CORTE[q](n)));
        for (const c of CAMPOS_CORTE) if (c in vals) corteAgora[c] = vals[c];
        fila.shift();
      }
      Object.assign(vals, valores(base, toques));
      const lugar = await lugarDoRosto(corteDaFoto);
      await R.escrever(d, "app-um-conserto.txt", linhaPedido(f.uuid, { ...vals, ...lugar }) + "\n");
      const antes = [["AJUSTAR", "app-um-conserto.txt", "Robo Z7"]];
      if (pontos.length) {
        await R.escrever(d, "app-manchas.txt", pontos.map(p => p.join("\t")).join("\n") + "\n");
        antes.push(["MANCHAS", "app-manchas.txt"]);
      }
      const [b] = await exportar(antes);
      if (lugar.Rostos) base.temRosto = 1;
      if (pontos.length) tirou = true;
      if (minha === f && aberta) mostrarFoto(b);
      if (pontos.length) manchas = [];
    } catch (x) {
      sujo = true;
      filaCorte = [...fila, ...filaCorte];
      throw x;
    }
  }

  // "Ficou boa" ou "Deixar como era": guarda a resposta, para ele aprender, e vai para a próxima
  async function responder(comoEra) {
    clearTimeout(relogio);
    tela.falha.textContent = "";
    if (sujo && !comoEra && !(await rodar(gravar))) return;
    const ok = await rodar(async () => {
      const conserto = e.conserto || {};
      let novos = vals;
      if (comoEra) {
        sujo = false;
        filaCorte = [];
        if (tirou) {
          tela.barra.mostrar("Voltando como era…");
          await R.escrever(d, "app-manchas.txt", `${f.uuid}\tvoltar\t${base.manchas || 0}\n`);
          await pedir([["MANCHAS", "app-manchas.txt"]], "Voltando como era…");
        }
        const campos = [...new Set([...Object.keys(conserto), ...Object.keys(vals)])].filter(c => c !== "HasCrop");
        if (campos.length) {
          tela.barra.mostrar("Voltando como era…");
          if (!base) await lerBase();
          novos = Object.fromEntries(campos.filter(c => c in base).map(c => [c, Math.round((base[c] - (conserto[c] || 0)) * 1e6) / 1e6]));
          await R.escrever(d, "app-um-conserto.txt", linhaPedido(f.uuid, novos) + "\n");
          await pedir([["AJUSTAR", "app-um-conserto.txt", "Robo Z7"]], "Voltando como era…");
        }
      }
      const { HasCrop: _, ...n } = novos;
      const extra = base ? Object.fromEntries(Object.entries(diferenca(base, n)).filter(([, v]) => v)) : {};
      await com.responder(f, { nao: comoEra, novos: n, extra, imagem: foto });
    });
    if (ok) proxima();
  }
  function proxima() {
    if (!aberta) return;
    if (++qual < fotos.length) return abrirFoto();
    fechar();
    if (fotos.length > 1) U.toast("Pronto. Você conferiu todas.");
  }
  // separar segue para a próxima; corrigir no Lightroom fecha a janela
  async function sair(faz, fecha) {
    clearTimeout(relogio);
    if (sujo && !(await rodar(gravar))) return;
    if (indo) await indo;
    const minha = f;
    if (fecha) {
      fechar();
      return faz(minha);
    }
    if (await rodar(() => faz(minha), true)) proxima();
  }

  // ---------- os botões ----------
  function pintar() {
    if (!f) return;
    const ocupado = !!indo;
    tela.abas.replaceChildren(
      ...Object.keys(ABAS).map(a => {
        const b = U.mkBtn(a, "", () => {
          aba = a;
          pintar();
          tela.abas.querySelector("[aria-pressed=true]").focus();
        });
        b.setAttribute("aria-pressed", String(a === aba));
        return b;
      })
    );
    const foco = document.activeElement && document.activeElement.dataset.ajuste;
    tela.linhas.replaceChildren(
      ...ABAS[aba].map(([q, nome, menos, mais]) => {
        const l = el("div", "lr-ajuste");
        l.append(el("span", "", nome));
        const n = (toques[q] || 0) + (inicial[q] || 0);
        [menos, mais].forEach((t, i) => {
          if (!t) return;
          const lado = i ? 1 : -1;
          const b = U.mkBtn(t, "", () => tocar(q, mais ? lado : 1));
          b.dataset.ajuste = q + lado;
          b.setAttribute("aria-label", `${nome}: ${{ "↺": "para a esquerda", "↻": "para a direita" }[t] || t}`);
          if (mais) b.setAttribute("aria-pressed", String(n * lado > 0));
          else b.classList.add("lr-largo");
          if (mais && Math.abs(n) > 1 && n * lado > 0) b.append(el("sup", "", String(Math.abs(n))));
          l.append(b);
        });
        return l;
      })
    );
    if (foco) tela.linhas.querySelector(`[data-ajuste="${foco}"]`)?.focus();
    tela.boa.disabled = tela.era.disabled = ocupado || tela.cmp.hidden;
  }
  function modoEspinha(liga) {
    if (liga && (!foto || indo || sujo)) return U.toast("Espere a barra terminar.");
    if (!liga) manchas = [];
    tela.normal.hidden = liga;
    tela.espinha.hidden = !liga;
    tela.fiz.hidden = tela.perto.hidden = liga;
    tela.cmp.classList.toggle("marcando", liga);
    pintarPontos();
  }
  function marcarPonto(ev) {
    const r = tela.pontos.getBoundingClientRect();
    manchas.push({ u: (ev.clientX - r.left) / r.width, v: (ev.clientY - r.top) / r.height });
    pintarPontos();
  }
  function pintarPontos() {
    tela.pontos.replaceChildren(
      ...manchas.map(p => {
        const o = el("b");
        o.style.left = p.u * 100 + "%";
        o.style.top = p.v * 100 + "%";
        return o;
      })
    );
    tela.tirar.textContent = manchas.length ? `Tirar ${manchas.length} ${manchas.length === 1 ? "espinha" : "espinhas"}` : "Tirar";
    tela.tirar.disabled = tela.desmarcar.disabled = !manchas.length;
  }
}
