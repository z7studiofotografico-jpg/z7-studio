// 🔎 As fotos com erro da tela "Editar no Lightroom" (28/12/2026): quais são, o quadro com o erro embaixo de cada uma, a busca
// nas que já estavam prontas e o que o robô aprende quando a pessoa responde na janela "Consertar a foto".
import { el } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { linhaPedido } from "./lr-conta.js";
import { plural } from "./lr-fotos.js";
import { acharErros, acharErrosPronta, LIMITE, decidir, guardarResposta, jeitoNovo, oQueSabe, somar } from "./lr-erros.js";
import { cartaoErro, naMemoria } from "./lr-cartao.js";
import { guardarVista } from "./lr-vistas.js";
import { rostosNoArquivo } from "./lr-ajustes.js";

// escurecer o rosto: só os claros demais (e os quase)
const lugar = (x, visto, linha) => {
  const r = "RostoLuz" in x.conserto && rostosNoArquivo(visto.pele, linha, LIMITE.claro - 6);
  return r ? { Rostos: r } : {};
};
const SABE = "consertos.json";
const LOTE = 24;
// já foi salva em alta? As de antes desta tela (sem "olhada") não diziam: na dúvida, a cópia pronta é trocada
const foiSalva = e => !!(e.salva || e.alta || !e.olhada);
export const temErro = e => !!(e && (e.erros || []).length);

// com: { d, url, pasta(), editadas(), separadas(), prontas(), travar, corrigir, separar, mudou(f), espera(f), fim(), mostrar, parou(), erro }
export function errosDe(com) {
  const { d } = com;
  const no = el("div", "lr-erros");
  const fotos = new Map(); // uuid → [como estava, consertada]
  const gravar = () => R.escrever(d, "editadas.json", JSON.stringify(com.editadas()));
  const pendentes = () => com.prontas().filter(f => temErro(com.editadas()[f.uuid]));
  const porOlhar = () => com.prontas().filter(f => !com.editadas()[f.uuid].olhada && !temErro(com.editadas()[f.uuid]));

  function pintar() {
    const l = pendentes();
    no.replaceChildren(...l.map(f => cartaoErro(f, com.editadas()[f.uuid], (fotos.get(f.uuid) || {}).url, x => abrir(l, l.indexOf(x)))));
  }
  async function por(f, imagens, nova) {
    const l = await naMemoria(imagens);
    fotos.set(f.uuid, { l, url: com.url(l[0]) });
    if (nova) await guardarVista(d, com.pasta(), f, l, com.espera);
  }

  // ---------- dentro de um grupo em edição ----------
  // olhadas: [[foto, visto]]; feitas: uuid → o que gravar (as que ele já sabe consertar saem daqui consertadas)
  async function doGrupo(olhadas, feitas, op) {
    const guardado = await R.lerJson(d, SABE);
    const l = [];
    for (const [f, visto] of olhadas) {
      const x = decidir(acharErros(f, visto, feitas[f.uuid], op), guardado);
      Object.assign(feitas[f.uuid], lugar(x, visto, f));
      if (x.erros.length) l.push([f, x]);
      else feitas[f.uuid] = somar(feitas[f.uuid], x.conserto);
    }
    if (l.length) {
      await R.escrever(d, "app-erros.txt", l.map(([f]) => f.uuid).join("\n") + "\n");
      await R.escrever(d, "app-consertos.txt", l.map(([f, x]) => linhaPedido(f.uuid, somar(feitas[f.uuid], x.conserto))).join("\n") + "\n");
    }
    const quais = new Map(l.map(([f, x]) => [f.uuid, x]));
    return {
      tem: f => quais.has(f.uuid),
      pedidos: l.length
        ? [
            ["EXPORTAR", "app-erros.txt", "app-ruim", 1400, 90],
            ["AJUSTAR", "app-consertos.txt", "Robo Z7"],
            ["EXPORTAR", "app-erros.txt", "app-bom", 1400, 90]
          ]
        : [],
      ficha: u => {
        const x = quais.get(u);
        return x
          ? { feito: somar(feitas[u], x.conserto), olhada: true, erros: x.erros, conserto: x.conserto }
          : { feito: feitas[u], olhada: true };
      },
      mostrar: () => trazer(l.map(([f]) => f))
    };
  }
  async function trazer(l) {
    if (!l.length) return;
    const [ruim, bom] = [await R.exportadas(d, "app-ruim"), await R.exportadas(d, "app-bom")];
    for (const f of l) if (ruim.get(f.uuid) && bom.get(f.uuid)) await por(f, [ruim.get(f.uuid), bom.get(f.uuid)], true);
    await Promise.all(["app-ruim", "app-bom"].map(s => R.limpar(d, s)));
    pintar();
  }

  // ---------- as que já estavam prontas: olha, sem editar de novo ----------
  const procurar = () =>
    com.travar(async () => {
      const { olharFoto } = await import("./lr-olhar.js");
      const todas = porOlhar();
      let achou = 0;
      const anda = (n, t = "Procurando erros") =>
        com.mostrar(
          com.parou() ? "Parando depois deste grupo de fotos…" : `${t}: ${Math.floor(n)} de ${plural(todas.length, "foto", "fotos")}`,
          n,
          todas.length
        );
      anda(0);
      for (let i = 0; i < todas.length && !com.parou(); i += LOTE) {
        const g = todas.slice(i, i + LOTE);
        await R.limpar(d, "app-ruim");
        await R.escrever(d, "app-erros.txt", g.map(f => f.uuid).join("\n") + "\n");
        await R.pedir(d, [["EXPORTAR", "app-erros.txt", "app-ruim", 1400, 90]], a => anda(i + a * 0.6));
        const saiu = await R.exportadas(d, "app-ruim");
        const guardado = await R.lerJson(d, SABE);
        const l = [];
        for (const [k, f] of g.entries()) {
          const arq = saiu.get(f.uuid);
          if (arq) {
            const visto = await olharFoto(arq);
            const x = decidir(acharErrosPronta(visto), guardado);
            if (Object.keys(x.conserto).length) l.push([f, x, visto]);
            else com.editadas()[f.uuid].olhada = true;
          }
          anda(i + g.length * 0.6 + k * 0.3);
        }
        if (l.length) await consertarProntas(l, () => anda(i + g.length * 0.95));
        achou += l.filter(([, x]) => x.erros.length).length;
        await gravar();
        anda(i + g.length);
      }
      await Promise.all(["app-ruim", "app-bom"].map(s => R.limpar(d, s)));
      U.toast(
        com.parou()
          ? "Parado. Toque de novo para continuar."
          : achou
            ? `Achei ${plural(achou, "foto com erro", "fotos com erro")}.`
            : "Não achei erro nas fotos prontas."
      );
    });
  async function consertarProntas(l, anda) {
    await R.escrever(d, "app-erros.txt", l.map(([f]) => f.uuid).join("\n") + "\n");
    await R.pedir(d, [["AJUSTES", "app-erros.txt", "app-erros.tsv"]], anda);
    const agora = new Map(R.tabela(await R.ler(d, "app-erros.tsv")).map(x => [x.uuid, x]));
    const valor = (f, x) => {
      const a = agora.get(f.uuid) || {};
      const tem = Object.fromEntries(Object.entries(x.conserto).filter(([c]) => a[c] !== undefined && a[c] !== "nil"));
      return somar(Object.fromEntries(Object.keys(tem).map(c => [c, Number(a[c])])), tem);
    };
    // o antes tem que ficar anotado antes de o Lightroom mudar a foto
    const ondes = new Map(l.map(([f, x, visto]) => [f.uuid, lugar(x, visto, agora.get(f.uuid) || {})]));
    for (const [f, x] of l) {
      const e = com.editadas()[f.uuid];
      e.feito = { ...e.feito, ...valor(f, x) };
      if (foiSalva(e)) e.trocar = true;
      e.olhada = true;
      if (x.erros.length) Object.assign(e, { erros: x.erros, conserto: x.conserto });
      else e.sabia = x.sabia;
    }
    await R.escrever(
      d,
      "app-consertos.txt",
      l.map(([f, x]) => linhaPedido(f.uuid, { ...valor(f, x), ...ondes.get(f.uuid) })).join("\n") + "\n"
    );
    await R.pedir(
      d,
      [
        ["AJUSTAR", "app-consertos.txt", "Robo Z7"],
        ["EXPORTAR", "app-erros.txt", "app-bom", 1400, 90]
      ],
      anda
    );
    await trazer(l.filter(([, x]) => x.erros.length).map(([f]) => f));
  }

  // ---------- a janela ----------
  function abrir(l = pendentes(), i = 0) {
    void import("./lr-conserto.js")
      .then(m =>
        m.abrirConserto({
          d,
          fotos: [...l.slice(i), ...l.slice(0, i)],
          editada: f => com.editadas()[f.uuid],
          imagens: async f => (temErro(com.editadas()[f.uuid]) && fotos.get(f.uuid) ? fotos.get(f.uuid).l : null),
          usar: com.travar,
          url: com.url,
          responder,
          corrigir: f => void com.corrigir(f).catch(com.erro),
          separar: f => com.separar([f], "fora"),
          fim: () => (pintar(), com.fim())
        })
      )
      .catch(com.erro);
  }

  // r: { nao: deixou como era, novos: o que ficou gravado, extra: o que a pessoa mudou além do conserto, imagem }
  async function responder(f, r) {
    const e = com.editadas()[f.uuid];
    const mexeu = Object.keys(r.novos).length > 0;
    const pediu = Object.keys(r.extra).length > 0;
    const sozinho = !temErro(e) && (e.sabia || []).length > 0;
    const quais = temErro(e) ? e.erros : !pediu || r.nao ? [] : sozinho ? e.sabia : ["geral"];
    let guardado = await R.lerJson(d, SABE);
    quais.forEach((k, i) => {
      const jaSabia = sozinho && (oQueSabe(guardado[k]) || {}).extra;
      guardado = guardarResposta(guardado, k, r.nao ? { nao: true } : { extra: i ? {} : somar(jaSabia || {}, r.extra) });
    });
    if (quais[0] === "geral") {
      const a = await R.lerJson(d, "aprendido.json");
      const novo = jeitoNovo(guardado.geral, a.ajustes || {});
      if (novo) {
        await R.escrever(d, "aprendido.json", JSON.stringify({ dia: U.todayStr(), ajustes: novo }));
        delete guardado.geral;
        U.toast("Aprendi o seu jeito. Vale para as próximas fotos.");
      }
    } else if (quais.some(k => oQueSabe(guardado[k])) && !sozinho) U.toast("Aprendi. Nas próximas fotos assim, eu resolvo sozinho.");
    if (quais.length) await R.escrever(d, SABE, JSON.stringify(guardado));
    e.feito = { ...e.feito, ...r.novos };
    if (mexeu && foiSalva(e)) e.trocar = true;
    resolvida(f);
    if (e.trocar) com.mudou(f);
    await gravar();
    const tinha = fotos.get(f.uuid);
    if (tinha && r.imagem && !r.nao) await guardarVista(d, com.pasta(), f, [tinha.l[0], r.imagem], com.espera);
  }
  function resolvida(f) {
    const e = com.editadas()[f.uuid];
    if (!e) return;
    delete e.erros;
    delete e.conserto;
    e.olhada = true;
  }
  return { no, por, pintar, pendentes, porOlhar, procurar, abrir, doGrupo, resolvida, gravar };
}
