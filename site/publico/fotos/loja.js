// 🖨️ Loja de fotos impressas, dentro da página de fotos do cliente de ensaio (23/12/2026, desenho aprovado pelo Adriano).
// Três passos: "Imprimir" na foto, montar (recorte, tamanho, borda, cor e texto, com a foto sempre à vista) e o pedido.
// Aqui só se mostra a conta: quem confere o preço, o tamanho e a nitidez é o site (previas-api/loja-comum.php).
import { LOJA_TAMANHOS, NITIDEZ_MINIMA, soBordaBranca, medidas, recortar, nitidezDoItem, desenharArte, resumoDoItem } from "./arte.js?v=1";

const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const botao = (txt, cls, fn) => {
  const b = el("button", cls, txt);
  b.type = "button";
  b.onclick = fn;
  return b;
};
// a escolha entre poucas opções: [[valor, texto, texto pequeno]…]
function opcoes(nome, lista, valor, mudou) {
  const g = el("div", "lj-ops");
  g.setAttribute("role", "group");
  g.setAttribute("aria-label", nome);
  lista.forEach(([v, t, p]) => {
    const b = botao("", "lj-op", () => mudou(v));
    b.append(el("b", null, t));
    if (p) b.append(el("small", null, p));
    b.setAttribute("aria-pressed", String(v === valor));
    g.append(b);
  });
  return g;
}

// ctx = { c, main, d(), post, url, reais, evento, zap(texto), voltar(), entrou() }
export function criarLoja(ctx) {
  const { main, reais } = ctx,
    chave = "z7sacola:" + ctx.c;
  let sacola = [],
    forma = "pix";
  try {
    sacola = JSON.parse(localStorage.getItem(chave)) || [];
  } catch (e) {
    sacola = [];
  }
  const precos = () => ctx.d().loja || {};
  const foto = id => ctx.d().fotos.find(f => f.id === id);
  const guardar = () => {
    try {
      localStorage.setItem(chave, JSON.stringify(sacola));
    } catch (e) {}
  };
  // o que saiu do site ou da tabela de preços sai da sacola
  const conferir = () => {
    sacola = sacola.filter(i => foto(i.foto) && precos()[i.tam] && ctx.d().liberadas.indexOf(i.foto) >= 0);
    guardar();
  };
  conferir();
  const total = () => sacola.reduce((s, i) => s + precos()[i.tam] * i.qtd, 0);
  const quantas = () => sacola.reduce((s, i) => s + i.qtd, 0);
  const imagens = {};
  const imagem = f =>
    (imagens[f.id] =
      imagens[f.id] ||
      new Promise((ok, er) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => {
          delete imagens[f.id];
          er(new Error("A foto não abriu. Confira a internet e tente de novo."));
        };
        im.src = ctx.url(f, "v");
      }));
  const tela = (...filhos) => {
    ctx.entrou();
    main.replaceChildren(...filhos);
    window.scrollTo(0, 0);
  };
  const barra = (...filhos) => {
    const b = el("div", "lj-pe");
    b.append(...filhos);
    return b;
  };

  // ——— 1) montar a foto ———
  async function montar(f, item, onde) {
    const tamanhos = LOJA_TAMANHOS.filter(t => precos()[t[0]]);
    let img;
    try {
      img = await imagem(f);
      await document.fonts.load('600 20px "Playfair Display"').catch(() => {});
    } catch (e) {
      return alert(e.message);
    }
    const larg = f.m[0] || img.naturalWidth,
      alt = f.m[1] || img.naturalHeight;
    const i = item || { foto: f.id, tam: tamanhos[0][0], deitada: larg > alt, borda: "branca", pb: false, texto: "", qtd: 1 };
    let centro = item ? { x: i.x + i.w / 2, y: i.y + i.h / 2 } : { x: 0.5, y: larg > alt ? 0.5 : 0.42 },
      zoom = 1;
    const cheio = o => recortar(o, larg, alt, centro, 1);
    if (item) zoom = cheio(i).w / i.w;
    // até onde dá para aproximar sem perder a nitidez
    const zoomMax = o => Math.min(3, nitidezDoItem(Object.assign({}, o, cheio(o)), larg) / NITIDEZ_MINIMA);

    const cv = el("canvas"),
      palco = el("div", "lj-palco"),
      dica = el("p", "lj-dica");
    palco.append(cv);
    cv.setAttribute("aria-label", "Como a sua foto vai ficar");
    cv.setAttribute("role", "img");
    const regua = el("input");
    regua.type = "range";
    regua.min = 100;
    regua.step = 1;
    regua.setAttribute("aria-label", "Aproximar a foto");
    regua.oninput = () => {
      zoom = regua.value / 100;
      pintar();
    };
    const campos = el("div", "lj-campos"),
      preco = el("b"),
      sub = el("small"),
      ok = botao(item ? "Guardar a mudança" : "Colocar na sacola", "btn btn-todas", colocar);
    let grade = false,
      somir = 0;
    const mostrarGrade = () => {
      grade = true;
      clearTimeout(somir);
      somir = setTimeout(() => {
        grade = false;
        pintar();
      }, 900);
    };
    let e = 1;
    function pintar() {
      const m = medidas(i),
        max = Math.max(1, zoomMax(i));
      zoom = Math.max(1, Math.min(zoom, max));
      Object.assign(i, recortar(i, larg, alt, centro, zoom));
      const lados = Math.min(palco.clientWidth - 28, 620) / m.W,
        altos = (palco.clientHeight - 28) / m.H,
        css = Math.min(lados, altos),
        dpr = Math.min(3, window.devicePixelRatio || 1);
      e = css * dpr;
      cv.width = Math.round(m.W * e);
      cv.height = Math.round(m.H * e);
      cv.style.width = m.W * css + "px";
      cv.style.height = m.H * css + "px";
      const g = cv.getContext("2d");
      desenharArte(g, i, img, img.naturalWidth, img.naturalHeight, e);
      if (grade) {
        g.strokeStyle = "rgba(255,255,255,.75)";
        g.lineWidth = dpr;
        g.beginPath();
        [1 / 3, 2 / 3].forEach(k => {
          g.moveTo((m.foto.x + m.foto.w * k) * e, m.foto.y * e);
          g.lineTo((m.foto.x + m.foto.w * k) * e, (m.foto.y + m.foto.h) * e);
          g.moveTo(m.foto.x * e, (m.foto.y + m.foto.h * k) * e);
          g.lineTo((m.foto.x + m.foto.w) * e, (m.foto.y + m.foto.h * k) * e);
        });
        g.stroke();
      }
      regua.max = Math.round(max * 100);
      regua.value = Math.round(zoom * 100);
      regua.disabled = max < 1.02;
      const pouca = nitidezDoItem(i, larg) < NITIDEZ_MINIMA - 0.5;
      ok.disabled = pouca;
      dica.textContent = pouca
        ? "Esta foto não tem nitidez para este tamanho. Escolha um menor."
        : soBordaBranca(i.tam)
          ? "Arraste a foto para acertar. O papel de 60 cm sai sempre com borda branca."
          : "Arraste a foto para acertar.";
      dica.classList.toggle("ruim", pouca);
      const t = LOJA_TAMANHOS.find(x => x[0] === i.tam);
      preco.textContent = reais(precos()[i.tam]);
      sub.textContent = "Foto " + t[1] + (i.deitada ? ", deitada" : "");
    }
    // arrastar com o dedo ou com o mouse
    let ultimo = null;
    cv.onpointerdown = ev => {
      ultimo = [ev.clientX, ev.clientY];
      cv.setPointerCapture(ev.pointerId);
    };
    cv.onpointermove = ev => {
      if (!ultimo) return;
      const css = cv.clientWidth / medidas(i).W,
        f0 = medidas(i).foto;
      centro = {
        x: i.x + i.w / 2 - ((ev.clientX - ultimo[0]) / (f0.w * css)) * i.w,
        y: i.y + i.h / 2 - ((ev.clientY - ultimo[1]) / (f0.h * css)) * i.h
      };
      ultimo = [ev.clientX, ev.clientY];
      mostrarGrade();
      pintar();
      centro = { x: i.x + i.w / 2, y: i.y + i.h / 2 };
    };
    cv.onpointerup = cv.onpointercancel = () => (ultimo = null);

    const linha = (nome, campo) => {
      const l = el("div", "lj-linha");
      l.append(el("span", "lj-rot", nome), campo);
      return l;
    };
    function montarCampos() {
      const muda = k => v => {
        i[k] = v;
        montarCampos();
        pintar();
      };
      const texto = el("input", "lj-texto");
      texto.maxLength = 40;
      texto.value = i.texto;
      texto.placeholder = "Se quiser, um nome ou uma data";
      texto.setAttribute("aria-label", "Texto na foto");
      texto.oninput = () => {
        i.texto = texto.value.replace(/\s+/g, " ").trim();
        pintar();
      };
      campos.replaceChildren(
        linha("Aproximar", regua),
        linha(
          "Tamanho",
          opcoes(
            "Tamanho",
            tamanhos.map(t => [t[0], t[1], reais(precos()[t[0]])]),
            i.tam,
            muda("tam")
          )
        ),
        linha(
          "Posição",
          opcoes(
            "Posição",
            [
              [false, "Em pé"],
              [true, "Deitada"]
            ],
            i.deitada,
            muda("deitada")
          )
        ),
        ...(soBordaBranca(i.tam)
          ? []
          : [
              linha(
                "Borda",
                opcoes(
                  "Borda",
                  [
                    ["sem", "Sem"],
                    ["branca", "Branca"],
                    ["preta", "Preta"]
                  ],
                  i.borda,
                  muda("borda")
                )
              )
            ]),
        linha(
          "Cor",
          opcoes(
            "Cor",
            [
              [false, "Colorida"],
              [true, "Preto e branco"]
            ],
            i.pb,
            muda("pb")
          )
        ),
        linha("Texto", texto)
      );
    }
    function colocar() {
      if (!item) {
        sacola.push(i);
        ctx.evento("colocou_na_sacola", { tamanho: i.tam });
      }
      guardar();
      pedido();
    }
    const outro = el("p", "lj-outro", "Quer uma foto pequena ou outro tamanho? ");
    const link = el("a", null, "Peça um orçamento no WhatsApp");
    link.href = ctx.zap("Oi! Quero um orçamento de foto impressa. A foto é a " + f.nome + ". O tamanho e a quantidade são: ");
    outro.append(link, ".");
    const txt = el("div");
    txt.append(preco, sub);
    const cab = el("div", "lj-cab");
    cab.append(el("h1", null, "Monte a sua foto"), botao("Voltar", "lj-voltar", onde || ctx.voltar));
    const dir = el("div", "lj-dir");
    dir.append(campos, outro);
    const esq = el("div", "lj-esq");
    esq.append(palco, dica);
    const corpo = el("div", "lj-montar");
    corpo.append(esq, dir);
    montarCampos();
    tela(cab, corpo, barra(txt, ok));
    pintar();
    window.onresize = () => cv.isConnected && pintar();
  }

  // ——— 2) o pedido ———
  function pedido() {
    conferir();
    if (!sacola.length) return ctx.voltar();
    const lista = el("div", "lj-lista");
    sacola.forEach((i, n) => {
      const c = el("div", "lj-item"),
        cv = el("canvas"),
        meio = el("div"),
        q = el("div", "lj-qtd"),
        t = LOJA_TAMANHOS.find(x => x[0] === i.tam);
      imagem(foto(i.foto))
        .then(img => {
          const m = medidas(i),
            e = 200 / Math.max(m.W, m.H);
          cv.width = m.W * e;
          cv.height = m.H * e;
          desenharArte(cv.getContext("2d"), i, img, img.naturalWidth, img.naturalHeight, e);
        })
        .catch(() => {});
      const conta = el("span", null, String(i.qtd));
      const mudar = v => () => {
        i.qtd = Math.min(20, i.qtd + v);
        if (i.qtd < 1) sacola.splice(n, 1);
        guardar();
        pedido();
      };
      const menos = botao("−", "", mudar(-1)),
        mais = botao("+", "", mudar(1));
      menos.setAttribute("aria-label", i.qtd > 1 ? "Uma a menos" : "Tirar da sacola");
      mais.setAttribute("aria-label", "Mais uma");
      q.append(
        menos,
        conta,
        mais,
        botao("Mudar", "lj-mudar", () => montar(foto(i.foto), i, pedido))
      );
      meio.append(el("b", null, "Foto " + t[1]), el("small", null, resumoDoItem(i)), q);
      c.append(cv, meio, el("b", "lj-valor", reais(precos()[i.tam] * i.qtd)));
      lista.append(c);
    });
    const onde = el("div", "lj-retirar");
    onde.append(el("span", null, "Retirar no estúdio, em Nilópolis"), el("b", null, "Grátis"));
    const tot = el("div", "lj-total");
    tot.append(el("span", null, "Total"), el("b", null, reais(total())));
    const pagar = botao("", "btn btn-todas", () => {
      pagar.disabled = true;
      pagar.textContent = "Abrindo o pagamento…";
      ctx.evento("pagar_impressao", { fotos: quantas(), forma });
      ctx
        .post({ acao: "imprimir", itens: JSON.stringify(sacola), forma })
        .then(j => (location.href = j.url))
        .catch(e => {
          alert(e.message);
          pedido();
        });
    });
    pagar.textContent = "Pagar " + reais(total()) + (forma === "pix" ? " no Pix" : " no cartão");
    const cab = el("div", "lj-cab");
    cab.append(el("h1", null, "Seu pedido"), botao("Escolher mais fotos", "lj-voltar", ctx.voltar));
    const caixa = el("div", "lj-pedido");
    caixa.append(
      cab,
      lista,
      el("h2", null, "Como você recebe"),
      onde,
      el("h2", null, "Como quer pagar?"),
      opcoes(
        "Como quer pagar",
        [
          ["pix", "Pix"],
          ["cartao", "Cartão"]
        ],
        forma,
        v => {
          forma = v;
          const y = window.scrollY;
          pedido();
          window.scrollTo(0, y);
        }
      ),
      tot,
      el("p", "lj-nota", "Pago, o pedido entra na impressão. Avisamos no WhatsApp quando ficar pronto para retirar.")
    );
    tela(caixa, barra(pagar));
  }

  return {
    montar: f => montar(f, null, null),
    pedido,
    quantas,
    total,
    menor: () => Math.min(...Object.values(precos())),
    limpar() {
      sacola = [];
      guardar();
    }
  };
}
