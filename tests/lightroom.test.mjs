// O robô do Lightroom (23/12/2026): as contas de cor, corte, alinhamento e o que ele aprende
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alturaDoCorte,
  oQueMudou,
  APRENDE_CORTE,
  ajusteCor,
  corte,
  soNivel,
  geometria,
  linhaPedido,
  aprender,
  SEM_CORTE
} from "../js/lr-conta.js";
import { tracos, lerParede } from "../js/lr-linhas.js";
import { pontinhos, aprenderGosto, guardarExemplos, GOSTO } from "../js/lr-espinhas.js";
import {
  ler,
  insistir,
  ateOFim,
  prontos,
  respostas,
  desdeAMarca,
  salvamentoCortado,
  tabela,
  olharPasta,
  pastaDasOriginais
} from "../js/lr-robo.js";
import { numeroDigitado, quantasEntram, respostaImportar } from "../js/lr-quantas.js";
import { acharErros, acharErrosPronta, decidir, guardarResposta, jeitoNovo, oQueSabe, semRepetir } from "../js/lr-erros.js";
import {
  ABAS,
  corteInteiro,
  cortarNaMoldura,
  entender,
  molduraDoCorte,
  mudarCorte,
  noArquivo,
  papelDoCorte,
  peleParecida,
  pontosDoCorte,
  rostosNoArquivo,
  valores
} from "../js/lr-ajustes.js";
import { comecar } from "../js/lr-moldura.js";
import { comEsta } from "../js/lr-vistas.js";
import { comoFicou, emOrdem, ficouVelha } from "../js/lr-atual.js";
import {
  separarFotos,
  espalhadas,
  contaDaFoto,
  corteDeAntes,
  quantoFalta,
  comoEsta,
  corrigidaDepois,
  estaFora,
  semFlash
} from "../js/lr-fotos.js";

const rosto = o => ({ h: 200, cx: 400, cy: 400, olho: 0, ...o });

test("cor: a luz do rosto fica para o conserto; os realces ficam como estavam", () => {
  const claro = ajusteCor([{ h: 100, L: 80, p95: 96, croma: 20 }], 0.5, -20);
  assert.equal(claro.RostoLuz, 0);
  assert.equal(claro.Highlights2012, -20);
});

test("cor: pele laranja perde mais laranja; sem rosto usa o meio-termo", () => {
  const laranja = ajusteCor([{ h: 100, L: 66, p95: 82, croma: 40 }], 0, 0);
  const calma = ajusteCor([{ h: 100, L: 66, p95: 82, croma: 20 }], 0, 0);
  assert.equal(laranja.SaturationAdjustmentOrange, -12);
  assert.equal(calma.SaturationAdjustmentOrange, -5);
  assert.equal(ajusteCor([], 0.75, -9).Exposure2012, 0.75);
});

test("corte: pessoa fora do centro vem para o centro, sem sair da foto", () => {
  const d = corte({ W: 800, H: 1200, rostos: [rosto({ cx: 330 })], parede: null, fundo: null });
  const xs = d.cantos.map(c => c[0]);
  const meio = ((Math.min(...xs) + Math.max(...xs)) / 2) * 800;
  assert.ok(Math.abs(meio - 330) < 40, "centro em " + meio);
  d.cantos.flat().forEach(v => assert.ok(v >= -0.001 && v <= 1.001));
});

test("corte: câmera inclinada e aberta é endireitada e o corte cabe na foto", () => {
  const d = corte({ W: 1200, H: 800, rostos: [rosto({ h: 90, cx: 600, cy: 300 })], parede: { giro: 1, abre: 4 }, fundo: null });
  assert.equal(d.ang, 1);
  assert.ok(d.p < 0);
  d.cantos.flat().forEach(v => assert.ok(v >= -0.001 && v <= 1.001));
});

test("turma inteira, sem rosto grande: só nivela; sem linha segura, não mexe", () => {
  const d = corte({ W: 1200, H: 800, rostos: [], parede: null, fundo: { giro: 2, abre: 0, certeza: 0.8, apoio: 4 } });
  assert.equal(d.fonte, "fundo");
  assert.ok(d.escala > 0.9);
  assert.equal(soNivel(null, 1200, 800).motivo, "sem rosto");
  assert.equal(geometria({ motivo: "sem rosto" }, "AB", 30), null);
});

test("geometria: foto em pé troca os lados e a lente longa pede mais ajuste", () => {
  const d = {
    ang: 1,
    p: -0.05,
    cantos: [
      [0.1, 0.2],
      [0.9, 0.2],
      [0.9, 0.8],
      [0.1, 0.8]
    ]
  };
  const deitada = geometria(d, "AB", 24);
  assert.deepEqual([deitada.PerspectiveVertical, deitada.PerspectiveHorizontal, deitada.CropLeft, deitada.CropBottom], [5, 0, 0.1, 0.8]);
  const pe = geometria(d, "DA", 61.8);
  assert.deepEqual([pe.PerspectiveVertical, pe.PerspectiveHorizontal], [0, -10]);
  assert.ok(pe.CropLeft < pe.CropRight && pe.CropTop < pe.CropBottom);
});

test("linhas: acha a inclinação da parede desenhada", () => {
  const [W, H] = [600, 400];
  const g = new Uint8Array(W * H).fill(60);
  const t = Math.tan((2 * Math.PI) / 180); // topo tombado 2° para a direita
  for (let y = 0; y < H; y++)
    for (let k = 40; k < W; k += 60) for (let e = 0; e < 5; e++) g[y * W + Math.min(W - 1, Math.round(k + e - (y - H / 2) * t))] = 200;
  const r = lerParede(tracos(g, W, H, 10), W, H);
  assert.ok(Math.abs(r.giro - 2) < 0.2, "giro " + r.giro);
  assert.ok(Math.abs(r.abre) < 0.5, "abre " + r.abre);
});

test("aprender: só com 3 fotos corrigidas para o mesmo lado, e com limite", () => {
  const par = (a, b) => ({ feito: { Exposure2012: a, Vibrance: 4 }, agora: { Exposure2012: b, Vibrance: 4 } });
  assert.deepEqual(aprender([par(0, 0.2), par(0, 0.2)]).mudou, []);
  const r = aprender([par(0, 0.2), par(0.1, 0.3), par(0.5, 0.8), par(0, 0)]);
  assert.deepEqual(r.mudou, ["Exposure2012"]);
  assert.equal(r.novo.Exposure2012, 0.2);
  assert.deepEqual(aprender([par(0, 0.2), par(0, -0.2), par(0, 0.01), par(0, -0.3)]).mudou, []);
  assert.equal(aprender([par(0, 2), par(0, 2), par(0, 2)]).novo.Exposure2012, 0.6);
  assert.ok(ajusteCor([], 0, 0, r.novo).Exposure2012 === 0.2);
});

test("conversa com o robô: espera todas as respostas e conta o erro", () => {
  const h = "2026-12-23 14:31:19 ";
  assert.equal(respostas(`${h}INICIO LISTAR\n${h}FIM LISTAR: 3\n`, 2), null);
  assert.deepEqual(respostas(`${h}FIM LISTAR: 3\n${h}FIM AJUSTAR: 2\n`, 2), ["LISTAR: 3", "AJUSTAR: 2"]);
  assert.throws(() => respostas(`${h}ERRO ESTILO: C:\\x\\Robo.lua:12: estilo nao achado\n`, 1), /^Error: estilo nao achado$/);
  assert.deepEqual(tabela("a\tb\n1\t2\n"), [{ a: "1", b: "2" }]);
});

test("a pasta escolhida: conta as fotos (sem a EDITADA) e manda provas com o tamanho", async () => {
  const arq = size => ({ kind: "file", getFile: async () => ({ size }) });
  const dir = o => ({
    kind: "directory",
    entries: async function* () {
      yield* Object.entries(o);
    }
  });
  const d = dir({ "a.JPG": arq(10), "ficha.pdf": arq(1), LUCIANA: dir({ "b.jpg": arq(20), EDITADA: dir({ "b.jpg": arq(5) }) }) });
  assert.deepEqual(await olharPasta(d), {
    total: 2,
    provas: ["a.JPG\t10", "LUCIANA\\b.jpg\t20"],
    partes: [
      ["", 1],
      ["LUCIANA", 1]
    ]
  });
  assert.deepEqual(await olharPasta(dir({})), { total: 0, provas: [], partes: [] });
});

test("fotos: não edita duas vezes, nem cópia, nem sem original; pedido só com o que foi marcado", () => {
  const f = (uuid, o) => ({ uuid, existe: "sim", copia: "false", ...o });
  const r = separarFotos(
    [f("a"), f("e", { arquivo: "E:\\F\\EDITADA\\e.jpg" }), f("b"), f("c", { copia: "true" }), f("d", { existe: "nao" })],
    { b: {} }
  );
  assert.deepEqual([r.novas.map(x => x.uuid), r.prontas.map(x => x.uuid), r.semOriginal], [["a"], ["b"], 1]);
  assert.equal(espalhadas([...Array(100).keys()], 12).length, 12);
  const visto = { W: 800, H: 1200, rostos: [], corpos: [], parede: null, fundo: null, pele: [] };
  const pele = contaDaFoto({ Exposure2012: "0.5", Temperature: "nil" }, visto, { reto: true, rosto: false, pele: true }, {});
  assert.deepEqual(Object.keys(pele).sort(), [
    "IncrementalTemperature",
    "SaturationAdjustmentOrange",
    "SaturationAdjustmentYellow",
    "Vibrance"
  ]);
  assert.ok(!("IncrementalTemperature" in contaDaFoto({ Temperature: "5200" }, visto, { pele: true }, {})));
  assert.equal(linhaPedido("a", null, { HasCrop: true, CropLeft: 0.1 }), "a\tHasCrop=true\tCropLeft=0.1");
});

test("foto que já tinha corte: a conta parte da foto inteira e, sem rosto, o corte de antes volta", () => {
  assert.equal(linhaPedido("u", SEM_CORTE).includes("CropRight=1\tCropBottom=1"), true);
  const f = { CropLeft: "0.1", CropTop: "0", CropRight: "0.9", CropBottom: "0.8", CropAngle: "1.5" };
  assert.deepEqual(corteDeAntes(f), { CropLeft: 0.1, CropTop: 0, CropRight: 0.9, CropBottom: 0.8, CropAngle: 1.5 });
  assert.deepEqual(corteDeAntes({}), { CropLeft: 0, CropTop: 0, CropRight: 1, CropBottom: 1, CropAngle: 0 });
});

test("a barra sabe qual pedido o robô está fazendo e quanto falta", () => {
  const h = "2026-12-26 11:00:00 ";
  assert.equal(prontos(""), 0);
  assert.equal(prontos(`${h}INICIO ESTILO\n${h}FIM ESTILO: 3 fotos\n${h}INICIO LISTAR\n`), 1);
  assert.equal(quantoFalta(0.01, 60000), "", "cedo demais para calcular");
  assert.equal(quantoFalta(0.5, 5000), "");
  assert.equal(quantoFalta(0.5, 600000), "faltam cerca de 10 minutos");
  assert.equal(quantoFalta(0.5, 60000), "falta cerca de 1 minuto");
  assert.equal(quantoFalta(0.9, 60000), "falta menos de 1 minuto");
  assert.equal(quantoFalta(0.25, 1800000), "faltam cerca de 1 h 30 min");
  assert.equal(quantoFalta(1, 600000), "");
});

test("queda de luz: separa a resposta deste pedido da de um pedido antigo e acha o salvamento cortado", () => {
  const h = "2026-12-26 16:07:36 ";
  assert.deepEqual(desdeAMarca(`${h}FIM EDITADA: 9\n`, "FIM MARCA: x1"), [`${h}FIM EDITADA: 9\n`, null]);
  const [velho, novo] = desdeAMarca(`${h}ERRO EDITADA: velho\n${h}FIM MARCA: x1\n${h}FIM LISTAR: 3\n`, "FIM MARCA: x1");
  assert.match(velho, /ERRO EDITADA/);
  assert.deepEqual(respostas(novo, 1), ["LISTAR: 3"]);
  const cortado = `${h}INICIO LISTAR\tapp-lista.tsv\tE:\\A\\FORMATURA\n${h}FIM LISTAR: 9\n${h}INICIO EDITADA\tapp-editada.txt\teditada.tsv\n`;
  assert.equal(salvamentoCortado(cortado), "E:\\A\\FORMATURA");
  assert.equal(salvamentoCortado(`${cortado}${h}Robo ligado\n`), "E:\\A\\FORMATURA");
  const outra = `${h}Robo ligado\n${h}INICIO IMPORTAR\tE:\\A - Copia\n${h}INICIO LISTAR\tapp-lista.tsv\tE:\\A - Copia\n`;
  assert.equal(salvamentoCortado(cortado + outra), "E:\\A\\FORMATURA", "escolheu a pasta errada depois da queda");
  assert.equal(salvamentoCortado(`${cortado}${h}FIM EDITADA: 9 exportadas\n`), "");
  assert.equal(salvamentoCortado(""), "");
});

test("aprende o corte: a altura que a pessoa sempre muda, na foto em pé, sem misturar com a cor", () => {
  const corteEm = (y, x = 0.5) => ({
    CropLeft: 1 - y - 0.45,
    CropRight: 1 - y + 0.45,
    CropTop: x - 0.45,
    CropBottom: x + 0.45,
    CropAngle: 0
  });
  assert.equal(Math.round(alturaDoCorte(corteEm(0.48), "DA") * 100), 48);
  const p = (de, para, x) => {
    const [a, b] = [corteEm(de), corteEm(para, x)];
    return {
      feito: { ...a, Exposure2012: 0, CorteY: alturaDoCorte(a, "DA") },
      agora: { ...b, Exposure2012: 0, CorteY: alturaDoCorte(b, "DA") }
    };
  };
  const pares = [p(0.46, 0.5, 0.47), p(0.47, 0.51, 0.53), p(0.45, 0.49, 0.5), p(0.5, 0.5, 0.5)];
  assert.deepEqual(aprender(pares), { fotos: 0, novo: {}, mudou: [] });
  assert.deepEqual(aprender(pares, {}, APRENDE_CORTE), { fotos: 3, novo: { CorteY: 0.04 }, mudou: ["CorteY"] });
  assert.deepEqual(oQueMudou(pares[0].feito, { ...pares[0].agora, manchas: 2 }), { cor: false, corte: true, manchas: true });
  const f = { uuid: "a", Exposure2012: "0.3", manchas: "2" };
  assert.equal(corrigidaDepois(f, { feito: { Exposure2012: 0.295 } }), true, "só tirou espinha");
  assert.equal(corrigidaDepois(f, { feito: { Exposure2012: 0.295 }, alta: comoEsta(f) }), false, "já salva assim");
});
test("o corte aprendido desce sem passar do capelo nem sair da foto", () => {
  const v = { W: 800, H: 1200, rostos: [rosto({ cx: 330 })], parede: null, fundo: null };
  const topo = d => Math.min(...d.cantos.map(c => c[1]));
  const [a, b] = [corte(v), corte(v, 0.04)];
  assert.ok(topo(b) >= topo(a) && topo(b) <= topo(a) + 0.041, `${topo(a)} ${topo(b)}`);
  assert.equal(a.escala, b.escala);
  assert.ok(b.cantos.every(([x, y]) => x > -0.001 && x < 1.001 && y > -0.001 && y < 1.001));
});
test("quem escolhe a pasta EDITADA vai para a das originais", () => {
  assert.equal(pastaDasOriginais("E:\\Fotos\\FORMATURA\\EDITADA"), "E:\\Fotos\\FORMATURA");
  assert.equal(pastaDasOriginais("E:\\Fotos\\FORMATURA\\EDITADA\\LUCIANA"), "E:\\Fotos\\FORMATURA");
  assert.equal(pastaDasOriginais("E:\\Fotos\\FORMATURA"), "E:\\Fotos\\FORMATURA");
  assert.equal(pastaDasOriginais("E:\\EDITADA"), "");
});

test("foto separada sai do lote e não volta, mesmo com outro número no Lightroom", () => {
  const f = (uuid, n) => ({ uuid, arquivo: `E:\\F\\${n}.JPG`, existe: "sim", copia: "false" });
  const sep = { "e:\\f\\2.jpg": { ficou: "fora" }, "e:\\f\\3.jpg": { ficou: "espera" }, "e:\\f\\4.jpg": { ficou: "manter" } };
  const r = separarFotos([f("a", 1), f("novo-numero", 2), f("c", 3), f("d", 4)], { a: {} }, sep);
  assert.deepEqual([r.prontas.length, r.novas.map(x => x.uuid), r.separadas], [1, ["d"], 2]);
  assert.equal(estaFora(sep, f("z", 1)), false);
});
test("acha a foto em que o flash não bateu, sem confundir com fundo escuro", () => {
  assert.equal(semFlash({ media: 5.1, p95: 23 }), true, "a MG_1402");
  assert.equal(semFlash({ media: 67.6, p95: 178 }), false, "foto boa com fundo escuro");
  assert.equal(semFlash({ media: 15, p95: 140 }), false, "palco: pessoa iluminada no escuro");
  assert.equal(semFlash(undefined), false);
});

test("quantas fotos de cada vez: número digitado, limite e resposta do robô", () => {
  assert.deepEqual(["37", " 8 ", "", "0", "-3", "1,5", "abc"].map(numeroDigitado), [37, 8, 0, 0, 0, 0, 0]);
  assert.equal(quantasEntram(50, 30), 30);
  assert.equal(quantasEntram(Infinity, 474), 474);
  assert.deepEqual(respostaImportar("IMPORTAR: 50 novas, 10 ja estavam, 2 com erro, 412 faltam"), { ruins: 2, fora: 412 });
  assert.deepEqual(respostaImportar("IMPORTAR: 5 novas, 0 ja estavam, 0 com erro"), { ruins: 0, fora: 0 });
  const f = n => ({ uuid: n, arquivo: `E:\\F\\MG_${n}.JPG`, existe: "sim", copia: "false" });
  assert.deepEqual(
    separarFotos([f("1000"), f("998"), f("999")], {}).novas.map(x => x.uuid),
    ["998", "999", "1000"]
  );
});

test("fotos que voltam para a tela: guarda as últimas e nunca perde a que espera decisão", () => {
  const f = u => ({ uuid: u });
  const nomes = l => l.map(x => x.uuid).join("");
  assert.equal(nomes(comEsta([f("a"), f("b"), f("c")], f("d"), () => false, 3)), "bcd");
  assert.equal(nomes(comEsta([f("a"), f("b"), f("c")], f("d"), x => x.uuid === "a", 3)), "acd");
  assert.equal(nomes(comEsta([f("a"), f("b")], f("a"), () => false, 3)), "ba");
});

test("rosto marcado no arquivo: foto deitada, em pé e cortada; escurecer só os claros", () => {
  const p = [
    { h: 100, L: 80, u: 0.5, v: 0.25, alto: 0.1 },
    { h: 90, L: 60, u: 0.2, v: 0.5, alto: 0.09 },
    { h: 30, L: 90, u: 0.9, v: 0.5, alto: 0.03 }
  ];
  const l = { largura: 6000, altura: 4000, orientation: "AB", focal: 35 };
  assert.equal(rostosNoArquivo(p, l, 70), "0.5,0.25,0.041333,0.075");
  assert.equal(rostosNoArquivo(p, l).split(";").length, 2);
  assert.equal(rostosNoArquivo(p, { ...l, largura: 4000, altura: 6000, orientation: "DA" }, 70), "0.75,0.5,0.075,0.093");
  assert.equal(
    rostosNoArquivo(p, { ...l, CropLeft: 0.5, CropRight: 1, CropTop: 0.5, CropBottom: 1, CropAngle: 0 }, 70),
    "0.75,0.625,0.020667,0.0375"
  );
  assert.equal(rostosNoArquivo([{ h: 10, L: 90 }], l), "");
});

test("espinha: copia a pele do lado, não o fundo preto nem outra espinha", () => {
  const [w, h] = [300, 300];
  const data = new Uint8ClampedArray(w * h * 4);
  // pele à esquerda, preto à direita de x = 160
  for (let i = 0; i < w * h; i++) data.set(i % w < 160 ? [200, 150, 120, 255] : [0, 0, 0, 255], i * 4);
  const p = { u: 0.5, v: 0.5 };
  const outra = { u: 0.48, v: 0.5 };
  const de = peleParecida({ data, width: w, height: h }, p, [p, outra]);
  assert.ok(de.u * w < 157 && Math.hypot(de.u * w - 144, de.v * h - 150) > 4, JSON.stringify(de));
  assert.ok(Math.hypot(de.u * w - 150, de.v * h - 150) < 12, "perto da espinha");
});

const pele = o => [{ h: 200, L: 66, p95: 82, croma: 25, ...o }];
const visto = (o, p) => ({ W: 800, H: 1200, rostos: [rosto()], corpos: [], parede: null, fundo: null, pele: pele(p), ...o });
const tudo = { reto: true, rosto: true, pele: true };
test("erro da foto: rosto claro, foto escura, pele laranja e foto torta; a boa não é apontada", () => {
  const f = { orientation: "AB", focal: "30" };
  const quais = v => acharErros(f, v, SEM_CORTE, tudo).map(x => x[0]);
  assert.deepEqual(quais(visto()), []);
  assert.deepEqual(quais(visto({}, { L: 96, p95: 99 })), ["claro"]);
  assert.deepEqual(quais(visto({}, { L: 28, p95: 40 })), ["escura"]);
  assert.deepEqual(quais(visto({}, { croma: 50 })), ["laranja"]);
  assert.deepEqual(quais(visto({ parede: { giro: 9, abre: 0 } })), ["torta"]);
  const [[, g]] = acharErros(f, visto({ parede: { giro: 9, abre: 0 } }), SEM_CORTE, tudo);
  assert.equal(g.CropAngle, 9);
  assert.deepEqual(acharErrosPronta({ pele: [] }), []);
  assert.deepEqual(acharErrosPronta({ pele: pele({ L: 60 }) }), []);
  assert.deepEqual(acharErrosPronta({ pele: pele({ L: 45 }) }), [], "pele morena bem exposta não é foto escura");
  assert.equal(acharErrosPronta({ pele: pele({ L: 37 }) })[0][0], "escura");
  assert.ok(acharErrosPronta({ pele: pele({ L: 80 }) })[0][1].RostoLuz < 0);
});

test("aprende com as respostas: 3 iguais e resolve sozinho; opinião dividida volta a perguntar", () => {
  const achou = [["claro", { RostoLuz: -0.1 }]];
  let g = {};
  assert.deepEqual(decidir(achou, g), { conserto: { RostoLuz: -0.1 }, erros: ["claro"], sabia: [] });
  for (const v of [-0.05, -0.05, -0.1]) g = guardarResposta(g, "claro", { extra: { RostoLuz: v } });
  assert.deepEqual(decidir(achou, g), { conserto: { RostoLuz: -0.15 }, erros: [], sabia: ["claro"] });
  g = guardarResposta(g, "claro", { extra: { RostoLuz: 0.1 } });
  assert.deepEqual(decidir(achou, g).erros, ["claro"]);
  for (let i = 0; i < 3; i++) g = guardarResposta(g, "claro", { nao: true });
  assert.deepEqual(decidir(achou, g), { conserto: {}, erros: [], sabia: [] });
  assert.equal(oQueSabe([{ extra: {} }, { extra: {} }]), null);
  assert.equal(oQueSabe([1, 2, 3].map(() => ({ extra: { CropTop: 0.1 } }))), null);
  const r = v => ({ extra: { SaturationAdjustmentOrange: v } });
  assert.deepEqual(jeitoNovo([r(-3), r(-5), r(-4)], { Exposure2012: 0.1 }), { Exposure2012: 0.1, SaturationAdjustmentOrange: -4 });
  assert.equal(jeitoNovo([r(-3), r(5), r(-4)], {}), null);
});

test("aprende com a janela mesmo quando a pessoa mexe no corte, e não conta duas vezes o que já aprendeu", () => {
  // as 3 últimas respostas de 28/12/2026: menos brilho nas três, corte diferente em cada uma, luz da foto em só duas
  const r = [
    { extra: { Exposure2012: 0.15, Highlights2012: -24, Shadows2012: -12, RostoLuz: 0.05, CropLeft: 0.05, CropTop: 0.03 } },
    { extra: { Highlights2012: -12, Shadows2012: -12, RostoLuz: 0.15, CropLeft: 0.02 } },
    { extra: { Exposure2012: 0.3, Highlights2012: -12, Shadows2012: -12, RostoLuz: 0.1, CropTop: 0.04 } }
  ];
  assert.deepEqual(jeitoNovo(r, { Exposure2012: 0.173 }), { Exposure2012: 0.173, Highlights2012: -12, Shadows2012: -12, RostoLuz: 0.1 });
  assert.equal(jeitoNovo([...r, { nao: true }], {}), null);
  assert.equal(jeitoNovo(r.slice(1), {}), null);
  // foto editada antes de aprender: repetir os mesmos -12 não soma de novo; passar disso soma só o que passou
  assert.deepEqual(semRepetir({ Highlights2012: -12, RostoLuz: 0.15 }, {}, { Highlights2012: -12, RostoLuz: 0.1 }), {
    Highlights2012: 0,
    RostoLuz: 0.05
  });
  assert.deepEqual(semRepetir({ Highlights2012: -12 }, { Highlights2012: -12 }, { Highlights2012: -12 }), { Highlights2012: -12 });
});

test("o que aprendeu na janela entra nas próximas fotos, sem deixar o rosto claro demais", () => {
  const foto = { Exposure2012: "0", Highlights2012: "0", Shadows2012: "20", orientation: "AB" };
  const sabe = { RostoLuz: 0.1, Shadows2012: -12 };
  const escuro = contaDaFoto(foto, { pele: pele({ L: 40 }) }, { rosto: true, pele: true }, sabe);
  assert.deepEqual([escuro.RostoLuz, escuro.Shadows2012], [0.1, 8]);
  assert.equal(contaDaFoto(foto, { pele: pele({ L: 80, p95: 97 }) }, { rosto: true, pele: true }, sabe).RostoLuz, 0);
});

test("a imagem do cartão fica velha quando a foto muda no Lightroom", () => {
  const f = { Exposure2012: "0.5", CropLeft: "0.1", CropTop: "0", CropRight: "0.9", CropBottom: "1", CropAngle: "0", manchas: "0" };
  const como = comoFicou({ feito: { Exposure2012: 0.5, CropLeft: 0.1, RostoLuz: 0.1 } });
  assert.deepEqual(como, { Exposure2012: 0.5, CropLeft: 0.1 });
  assert.ok(!ficouVelha({ como, imagens: [1, 2] }, f, {}));
  assert.ok(ficouVelha({ como, imagens: [1, 2] }, { ...f, CropLeft: "0.2" }, {}));
  assert.ok(ficouVelha({ como, imagens: [1, 2] }, { ...f, manchas: "2" }, {}));
  assert.ok(ficouVelha({ como: null, imagens: [1] }, f, { olhada: true }), "consertada antes desta novidade");
  assert.ok(!ficouVelha({ como: null, imagens: [1] }, f, {}));
  assert.ok(!ficouVelha({ como: null, imagens: [1, 2] }, f, { olhada: true }));
});

test("ordem na tela: as que faltam olhar em cima, na ordem em que chegaram; as consertadas embaixo, a última em cima", () => {
  const c = u => ({ dataset: { uuid: u }, nome: "_MG_" + u });
  const editadas = { 4565: { mexida: true }, 4553: { mexida: true }, 4538: {}, 4525: {}, 4203: { mexida: 200 }, 4216: { mexida: 300 } };
  const nomes = emOrdem(["4553", "4538", "4216", "4565", "4525", "4203", "novo"].map(c), editadas).map(x => x.dataset.uuid);
  assert.deepEqual(nomes, ["4538", "4525", "novo", "4216", "4203", "4565", "4553"]);
});

test("escrever o que quer: entende o pedido do Adriano, a queixa e o que não conhece", () => {
  assert.deepEqual(entender("mais branco, menos laranja mais escuro"), [
    ["foto", 1],
    ["laranja", -1],
    ["foto", -1]
  ]);
  assert.deepEqual(entender("Rosto mais escuro e muito mais quente"), [
    ["luzRosto", -1],
    ["temperatura", 2]
  ]);
  assert.deepEqual(entender("tira a espinha"), [["espinha", 0]]);
  assert.deepEqual(entender("está muito laranja"), [["laranja", -2]]);
  assert.deepEqual(entender("bom dia"), []);
  const sao = new Set(
    Object.values(ABAS)
      .flat()
      .map(x => x[0])
  );
  assert.ok(entender("gira para a direita, sem corte, linhas do fundo, menos névoa, granulado").every(([q]) => sao.has(q)));
});

test("ajustes: soma ao que a foto já tem, respeita o limite e pula o que ela não tem", () => {
  assert.deepEqual(valores({ Exposure2012: 0.47, Highlights2012: -95, Whites2012: 0 }, { foto: 2, branco: -1, tom: 1 }), {
    Exposure2012: 0.77,
    Highlights2012: -100,
    Whites2012: -5
  });
});

test("corte na janela: girar e voltar dá no mesmo, não sai da foto e a foto em pé troca os lados", () => {
  const c = { CropLeft: 0.1, CropTop: 0.05, CropRight: 0.9, CropBottom: 0.85, CropAngle: 0 };
  const f = { W: 6000, H: 4000, orientation: "AB" };
  const { HasCrop, ...volta } = mudarCorte(mudarCorte(c, f, { girar: 3 }), f, { girar: -3 });
  assert.equal(HasCrop, true);
  assert.deepEqual(volta, c);
  assert.ok(mudarCorte(c, f, { dy: 0.02 }).CropTop < c.CropTop);
  const emPe = mudarCorte(c, { ...f, orientation: "DA" }, { dx: 0.02 });
  assert.ok(emPe.CropTop < c.CropTop && emPe.CropLeft === c.CropLeft);
  const cheia = mudarCorte({ CropLeft: 0, CropTop: 0, CropRight: 1, CropBottom: 1, CropAngle: 0 }, f, { girar: 5, zoom: 1.2 });
  assert.ok(["CropLeft", "CropTop", "CropRight", "CropBottom"].every(k => cheia[k] >= 0 && cheia[k] <= 1));
});

test("em pé ou deitada: a moldura vira o corte certo, com giro e com a foto virada", () => {
  for (const orientation of ["AB", "DA", "BC"])
    for (const CropAngle of [0, 2.5, -4]) {
      const f = { W: 6000, H: 4000, orientation };
      const inteiro = corteInteiro({ CropAngle }, f);
      assert.ok(["CropLeft", "CropTop", "CropRight", "CropBottom"].every(k => inteiro[k] >= 0 && inteiro[k] <= 1));
      const [L, A] = pontosDoCorte(inteiro, f);
      assert.equal(L > A, orientation === "AB");
      const a = 0.4;
      const m = { u: 0.1, v: 0.3, l: ((2 / 3) * a * A) / L, a };
      const novo = cortarNaMoldura(inteiro, f, m);
      assert.equal(novo.CropAngle, CropAngle);
      const [l2, a2] = pontosDoCorte(novo, f);
      assert.ok(Math.abs(l2 / a2 - 2 / 3) < 0.001, "fica em pé, 2 por 3");
      const volta = molduraDoCorte(novo, inteiro, f);
      for (const k of ["u", "v", "l", "a"]) assert.ok(Math.abs(volta[k] - m[k]) < 0.001, `${orientation} ${CropAngle} ${k}`);
      // o meio da moldura e o meio do corte são o mesmo lugar no arquivo
      const [x, y] = [noArquivo({ u: m.u + m.l / 2, v: m.v + m.a / 2 }, inteiro, f), noArquivo({ u: 0.5, v: 0.5 }, novo, f)];
      assert.ok(Math.hypot(x.x - y.x, x.y - y.y) < 0.001);
    }
  assert.deepEqual([papelDoCorte(2667, 4000), papelDoCorte(1200, 1800), papelDoCorte(900, 600)], ["20x30", "15x20", ""]);
  assert.deepEqual(entender("em pé"), [["formato", -1]]);
  assert.deepEqual(entender("mais claro, quero deitada"), [
    ["foto", 1],
    ["formato", 1]
  ]);
});

test("em pé ou deitada: a moldura começa com o rosto inteiro dentro", () => {
  const cheio = { u: 0, v: 0, l: 1, a: 1 };
  const m = comecar(-1, cheio, [6000, 4000], [{ h: 200, alto: 0.2, u: 0.7, v: 0.4 }]);
  assert.ok(Math.abs(m.u + m.l / 2 - 0.7) < 0.001 && m.a === 1);
  const d = comecar(1, cheio, [4000, 6000], [{ h: 200, alto: 0.1, u: 0.5, v: 0.2 }]);
  assert.ok(d.l === 1 && d.v <= 0.061 && d.v >= 0, "não corta a cabeça da foto em pé");
  const fora = comecar(-1, cheio, [6000, 4000], [{ h: 200, alto: 0.2, u: 0.99, v: 0.4 }]);
  assert.ok(fora.u + fora.l <= 1.000001);
});

test("espinha: o toque na foto cortada vira o lugar certo no arquivo", () => {
  const c = { CropLeft: 0.2, CropTop: 0.1, CropRight: 0.8, CropBottom: 0.7, CropAngle: 0 };
  const em = (o, u, v) => (({ x, y }) => [x, y])(noArquivo({ u, v }, c, { W: 6000, H: 4000, orientation: o }));
  assert.deepEqual(em("AB", 0, 0), [0.2, 0.1]);
  assert.deepEqual(em("AB", 0.5, 1), [0.5, 0.7]);
  assert.deepEqual(em("DA", 0, 0), [0.8, 0.1]); // em cima, à esquerda, na foto em pé
  assert.deepEqual(em("BC", 0, 0), [0.2, 0.7]);
});

test("arquivo mexido na hora da leitura: tenta de novo em vez de parar o trabalho", async () => {
  let n = 0;
  const erro = nome => Object.assign(new Error(nome), { name: nome });
  const d = {
    getFileHandle: async () => ({
      getFile: async () => ({ text: async () => (n++ < 2 ? Promise.reject(erro("NotReadableError")) : "ok") })
    })
  };
  assert.equal(await ler(d, "registro.txt"), "ok");
  assert.equal(await ler({ getFileHandle: async () => Promise.reject(erro("NotFoundError")) }, "x"), null);
  const e = await insistir(() => Promise.reject(erro("NotReadableError")), 2, 1).catch(x => x);
  assert.equal(e.caiu, true);
  assert.match(e.message, /Windows/);
  await assert.rejects(
    () =>
      ateOFim(
        {},
        () => Promise.reject(e),
        () => {},
        () => true
      ),
    /Parado/
  );
});

test("a pessoa consertando passa na frente do lote, e uma falha não prende a fila", async () => {
  const { naVez } = await import("../js/lr-robo.js");
  const foi = [];
  let solta;
  const a = naVez(() => new Promise(r => (solta = r)));
  const b = naVez(async () => foi.push("lote"));
  const c = naVez(
    async () => {
      foi.push("pessoa");
      throw new Error("falhou");
    },
    () => foi.push("esperou")
  ).catch(() => foi.push("erro"));
  solta();
  await Promise.all([a, b, c]);
  assert.equal(foi.filter(x => x !== "erro").join(), "esperou,pessoa,lote");
  assert.equal(await naVez(async () => 7), 7);
});

test("o ano e o colégio vêm do endereço da pasta", async () => {
  const { anoDaPasta } = await import("../js/fichas-separar.js");
  const { colegioDaPasta } = await import("../js/separar-alunos.js");
  assert.equal(anoDaPasta("E:\\FOTOS\\00 - 2027\\2026-12-19 - ESCOLA EXEMPLO"), 2027);
  assert.equal(anoDaPasta("E:\\FOTOS\\2026\\COLEGIO"), 2026);
  assert.equal(anoDaPasta("2026-12-19 - ESCOLA EXEMPLO"), 0);
  const l = [
    { id: "a", nome: "ESCOLA EXEMPLO" },
    { id: "b", nome: "ESCOLA EXEMPLO NOVO" },
    { id: "c", nome: "OUTRA" }
  ];
  assert.equal(colegioDaPasta(l, "E:\\X\\2026-12-19 - ESCOLA EXEMPLO").id, "a");
  assert.equal(colegioDaPasta(l, "E:\\X\\2026-12-19 - Escola Exemplo Novo").id, "b");
  assert.equal(colegioDaPasta(l, "E:\\X\\FORMATURA"), null);
});
test("consertar pelo número: aceita o número ou o nome, com vírgula ou espaço, e diz o que não achou", async () => {
  const { acharPorNumero } = await import("../js/lr-numero.js");
  const l = ["_MG_4230.JPG", "_MG_4231.JPG", "_MG_14230.JPG", "SALA 2\\_MG_4300.JPG", "ANA 01.jpg"].map(n => ({ arquivo: "E:\\F\\" + n }));
  const ver = t => {
    const r = acharPorNumero(t, l);
    return [r.achadas.map(f => l.indexOf(f)), r.faltam];
  };
  assert.deepEqual(ver("4230"), [[0], []]);
  assert.deepEqual(ver("4300, _mg_4230.jpg 4231"), [[3, 0, 1], []]);
  assert.deepEqual(ver("4230,4230, 9999"), [[0], ["9999"]]);
  assert.deepEqual(ver("ana 01"), [[4], []]);
  assert.deepEqual(ver("423, MG"), [[], ["423", "MG"]]);
});
test("corte: pessoa agachada de lado, sem o rosto achado, não perde as costas nem o pé (_MG_4230)", () => {
  const b = Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 0 }));
  const p = {
    0: [573, 244],
    11: [441, 321],
    12: [403, 361],
    13: [470, 480],
    23: [283, 587],
    24: [232, 620],
    26: [509, 669],
    28: [267, 739]
  };
  for (const [k, [x, y]] of Object.entries(p)) b[k] = { x, y, v: 0.9 };
  const d = corte({ W: 1200, H: 800, rostos: [rosto({ h: 103, cx: 743, cy: 310 })], corpos: [b], parede: null, fundo: null });
  const xs = d.cantos.map(c => c[0] * 1200);
  const ys = d.cantos.map(c => c[1] * 800);
  assert.ok(Math.min(...xs) < 140, "costas: " + Math.min(...xs));
  assert.ok(Math.max(...ys) > 770, "pé: " + Math.max(...ys));
});
test("foto escura sem rosto achado (capelo no ar): aponta e clareia; a turma bem iluminada não (_MG_4691)", async () => {
  const { acharErros, acharErrosPronta } = await import("../js/lr-erros.js");
  const v = (media, p95) => ({ W: 1200, H: 800, rostos: [], corpos: [], pele: [], luz: { media, p95 } });
  assert.deepEqual(acharErrosPronta(v(48, 122)), [["escura", { Exposure2012: 1.2 }]]);
  assert.equal(acharErros({}, v(49, 122), {}, { rosto: true })[0][0], "escura");
  assert.deepEqual(acharErrosPronta(v(102, 202)), []);
});
test("corte: quem está em pé no alto da foto não perde a cabeça, nem se o rosto não foi achado (_MG_4331)", () => {
  const b = Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 0 }));
  for (const [k, x, y] of [
    [0, 714, 172],
    [11, 760, 235],
    [12, 690, 240],
    [23, 750, 400],
    [24, 705, 400]
  ])
    b[k] = { x, y, v: 0.9 };
  const parede = { giro: 0, abre: 11 };
  const d = corte({ W: 1200, H: 800, rostos: [rosto({ h: 60, cx: 528, cy: 355 })], corpos: [b], parede, fundo: null });
  assert.ok(Math.max(d.cantos[0][1], d.cantos[1][1]) * 800 < 100, "topo: " + d.cantos[0][1] * 800);
});
test("aprende a fechar o corte: 3 fotos fechadas ensinam, e ninguém fica de fora", async () => {
  const { jeitoDoCorte } = await import("../js/lr-erros.js");
  const { quantoFechou } = await import("../js/lr-conta.js");
  const c = (l, t, r, b) => ({ CropLeft: l, CropTop: t, CropRight: r, CropBottom: b });
  assert.equal(quantoFechou(c(0, 0, 1, 1), c(0.05, 0.05, 0.95, 0.95)), 0.1);
  assert.equal(quantoFechou(c(0, 0, 1, 1), c(0.3, 0, 0.7, 1)), undefined, "deitada virou em pé");
  assert.equal(quantoFechou({}, c(0, 0, 1, 1)), undefined);
  assert.equal(jeitoDoCorte([0.06, 0.05], {}), null);
  assert.equal(jeitoDoCorte([0.06, -0.05, 0.08], {}), null, "cada uma para um lado");
  assert.deepEqual(jeitoDoCorte([0.06, 0.05, 0.08], { CorteY: 0.1 }), { CorteY: 0.1, CorteFecha: 0.06 });
  assert.equal(jeitoDoCorte([-0.09, -0.1, -0.08], { CorteFecha: 0.06 }).CorteFecha, 0, "abriu em 3: volta");
  const v = { W: 1200, H: 800, rostos: [rosto({ h: 90, cx: 600, cy: 300 })], parede: null, fundo: null };
  assert.ok(corte(v, 0, 1, 6, 0.06).escala < corte(v).escala - 0.04);
  // gente de ponta a ponta: não tem o que fechar
  const cheia = { ...v, rostos: [100, 600, 1100].map(cx => rosto({ h: 90, cx, cy: 300 })) };
  assert.ok(corte(cheia, 0, 1, 6, 0.12).corta <= corte(cheia).corta + 0.001);
});
test("ver de perto: o ponto tocado fica no meio e não sobra vazio na beirada", async () => {
  const { lugarDaFoto } = await import("../js/lr-lupa.js");
  assert.deepEqual(lugarDaFoto([1000, 600], [6000, 4000], [0.5, 0.5]), [-2500, -1700]);
  assert.deepEqual(lugarDaFoto([1000, 600], [6000, 4000], [0, 1]), [0, -3400]);
  assert.deepEqual(lugarDaFoto([1000, 600], [900, 600], [0.1, 0.9]), [50, 0], "menor que a tela: no meio");
});

test("espinha: acha o pontinho vermelho na pele e não a risca nem o que está fora do rosto", () => {
  const [w, h] = [240, 240];
  const data = new Uint8ClampedArray(w * h * 4);
  const masc = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const bola = (a, b) => Math.hypot(x - a, y - b) < 4;
      const cor = bola(80, 80) || bola(215, 80) ? [185, 95, 85] : Math.abs(y - 150) < 3 ? [150, 100, 80] : [205, 160, 135];
      data.set([...cor, 255], (y * w + x) * 4);
      masc[y * w + x] = x < 190 ? 1 : 0;
    }
  const l = pontinhos({ data, width: w, height: h }, masc, 400);
  assert.equal(l.length, 1, JSON.stringify(l));
  assert.ok(Math.hypot(l[0].x - 80, l[0].y - 80) < 3);
  assert.ok(l[0].medida[0] > 3 && l[0].medida[3] === 0);
});

test("espinha: aprende o gosto de quem conserta, sem esquecer o começo", () => {
  const chance = (w, x) => 1 / (1 + Math.exp(-(w[0] + x.reduce((s, v, i) => s + v * w[i + 1], 0))));
  const pinta = [1, 7, 0, 0]; // escura e pouco vermelha: a pessoa sempre deixa
  const fraca = [2.2, 2, 0, 0]; // vermelha e fraca: a pessoa sempre tira
  assert.deepEqual(aprenderGosto([]), GOSTO);
  assert.ok(chance(GOSTO, pinta) > 0.5 && chance(GOSTO, fraca) < 0.5);
  const oito = Array.from({ length: 8 }, () => [
    [...pinta, 0],
    [...fraca, 1]
  ]).flat();
  const w = aprenderGosto(oito);
  assert.ok(chance(w, pinta) < 0.5 && chance(w, fraca) > 0.5, JSON.stringify(w));
  const um = aprenderGosto([[...pinta, 0]]);
  assert.ok(chance(um, [4, 5, 0, 0]) > 0.5, "um exemplo só não vira tudo");
  assert.equal(guardarExemplos(oito, Array(400).fill([0, 0, 0, 0, 1])).length, 300);
});
