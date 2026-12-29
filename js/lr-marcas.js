// ⭕ As marcas da espinha em cima da foto de perto (29/12/2026, pedido do Adriano): o robô já traz as que achou; tocar põe ou tira
// uma marca. O que a pessoa deixou e o que ela tirou vira exemplo, e nas próximas fotos ele acerta mais.
import { el } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { acharEspinhas, aprenderGosto, guardarExemplos, RAIO_NO_ROSTO } from "./lr-espinhas.js";
import { RAIO_ESPINHA } from "./lr-ajustes.js";

const ARQUIVO = "espinhas.json"; // na pasta do robô
const muitas = n => `${n} ${n === 1 ? "espinha" : "espinhas"}`;

// aoTirar([{ u, v, raio }]): as que a pessoa quer tirar
export function criarMarcas(d, aoTirar) {
  const camada = el("div", "lr-marcas");
  let postas = []; // { u, v, raio, medida? }
  let achadas = []; // tudo o que o robô viu, também o que ele achou que não era
  let rostos = [];
  let [t, onde, prop, i, lupa] = [[1, 1], [0, 0], 1, -1, null];
  const tirar = U.mkBtn("", "btn-primary", () => void fim());
  const proxima = U.mkBtn("Ver a próxima →", "", () => {
    i = (i + 1) % postas.length;
    lupa.ir([postas[i].u, postas[i].v]);
  });
  const texto = () =>
    achadas.sugeriu
      ? `Marquei ${muitas(achadas.sugeriu)}. Toque numa marca para tirar ela, ou na pele para marcar outra.`
      : "Toque em cada espinha para marcar. Arraste para andar na foto.";

  function pintar() {
    camada.replaceChildren(
      ...postas.map(p => {
        const o = el("b");
        const lado = Math.max(26, 3 * p.raio * Math.max(...t));
        Object.assign(o.style, {
          width: lado + "px",
          height: lado + "px",
          left: onde[0] + p.u * t[0] + "px",
          top: onde[1] + p.v * t[1] + "px"
        });
        return o;
      })
    );
    const nada = !postas.length;
    tirar.textContent = nada && achadas.sugeriu ? "Não tem espinha" : nada ? "Tirar" : `Tirar ${muitas(postas.length)}`;
    tirar.disabled = nada && !achadas.sugeriu;
    proxima.hidden = postas.length < 2;
  }
  // em pontos da tela: a distância é a mesma para os lados e para cima
  const longe = (a, b) => Math.hypot((a.u - b.u) * t[0], (a.v - b.v) * t[1]);
  const dentro = (a, p) => longe(a, p) <= Math.max(16, 1.6 * p.raio * Math.max(...t));
  function tocar([u, v]) {
    if (u <= 0 || v <= 0 || u >= 1 || v >= 1) return;
    const a = { u, v };
    const perto = l => l.filter(p => dentro(a, p)).sort((p, q) => longe(a, p) - longe(a, q))[0];
    const tinha = perto(postas);
    if (tinha) postas = postas.filter(p => p !== tinha);
    else {
      const r = rostos
        .filter(q => Math.abs(q.v - v) < q.alto && Math.abs(q.u - u) * prop < q.alto)
        .sort((p, q) => longe(a, p) - longe(a, q))[0];
      const raio = r ? (RAIO_NO_ROSTO * r.alto) / Math.max(1, prop) : RAIO_ESPINHA;
      postas.push(perto(achadas) || { u, v, raio });
    }
    pintar();
  }
  async function olhar(foto, mostrar) {
    mostrar("Procurando as espinhas…");
    const { exemplos } = await R.lerJson(d, ARQUIVO);
    const r = await acharEspinhas(foto, aprenderGosto(exemplos), (n, de) =>
      mostrar(de > 1 ? `Procurando as espinhas: rosto ${n} de ${de}…` : "Procurando as espinhas…")
    );
    achadas = r.pontos;
    rostos = r.rostos;
    const boas = achadas.filter(p => p.certeza > 0.5 && !postas.some(q => dentro(p, q)));
    boas.forEach(p => (p.sugerida = true));
    postas.push(...boas);
    achadas.sugeriu = boas.length;
    pintar();
    if (boas.length) lupa.ir([boas[0].u, boas[0].v]);
    else if (rostos[0]) lupa.ir([rostos[0].u, rostos[0].v]);
    i = 0;
    return texto();
  }
  async function fim() {
    const novos = achadas.filter(p => p.sugerida || postas.includes(p)).map(p => [...p.medida, postas.includes(p) ? 1 : 0]);
    lupa.fechar();
    if (postas.length) aoTirar(postas.map(({ u, v, raio }) => ({ u, v, raio })));
    if (!novos.length) return;
    try {
      const g = await R.lerJson(d, ARQUIVO);
      await R.escrever(d, ARQUIVO, JSON.stringify({ exemplos: guardarExemplos(g.exemplos, novos) }));
    } catch (e) {
      console.warn("[Z7] aprender espinha", e);
    }
  }
  pintar();
  return {
    camada,
    botoes: [tirar, proxima],
    texto,
    tocar,
    olhar,
    ligar: x => (lupa = x),
    arrumar(tam, lugar) {
      [t, onde, prop] = [tam, lugar, tam[0] / tam[1]];
      pintar();
    }
  };
}
