// O robô do Lightroom (23/12/2026): as contas de cor, corte, alinhamento e o que ele aprende
import { test } from "node:test";
import assert from "node:assert/strict";
import { alturaDoCorte, oQueMudou, APRENDE_CORTE, ajusteCor, corte, soNivel, geometria, linhaPedido, aprender, SEM_CORTE } from "../js/lr-conta.js";
import { tracos, lerParede } from "../js/lr-linhas.js";
import { ler, insistir, ateOFim, prontos, respostas, desdeAMarca, salvamentoCortado, tabela, olharPasta, pastaDasOriginais } from "../js/lr-robo.js";
import { numeroDigitado, quantasEntram, respostaImportar } from "../js/lr-quantas.js";
import { comEsta } from "../js/lr-vistas.js";
import { separarFotos, espalhadas, contaDaFoto, corteDeAntes, quantoFalta, comoEsta, corrigidaDepois, estaFora, semFlash } from "../js/lr-fotos.js";

const rosto = o => ({ h: 200, cx: 400, cy: 400, olho: 0, ...o });

test("cor: rosto claro demais recebe menos luz; o normal recebe mais", () => {
  const claro = ajusteCor([{ h: 100, L: 80, p95: 96, croma: 20 }], 0.5, -20);
  const normal = ajusteCor([{ h: 100, L: 66, p95: 82, croma: 20 }], 0.5, -20);
  assert.ok(claro.RostoLuz < normal.RostoLuz);
  assert.equal(normal.RostoLuz, 0.14);
  assert.equal(claro.Highlights2012, -20);
});

test("cor: pele laranja perde mais laranja; sem rosto usa o meio-termo", () => {
  const laranja = ajusteCor([{ h: 100, L: 66, p95: 82, croma: 40 }], 0, 0);
  const calma = ajusteCor([{ h: 100, L: 66, p95: 82, croma: 20 }], 0, 0);
  assert.equal(laranja.SaturationAdjustmentOrange, -12);
  assert.equal(calma.SaturationAdjustmentOrange, -5);
  assert.equal(ajusteCor([], 0.75, -9).RostoLuz, 0.08);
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
  const dir = o => ({ kind: "directory", entries: async function* () { yield* Object.entries(o); } });
  const d = dir({ "a.JPG": arq(10), "ficha.pdf": arq(1), LUCIANA: dir({ "b.jpg": arq(20), EDITADA: dir({ "b.jpg": arq(5) }) }) });
  assert.deepEqual(await olharPasta(d), { total: 2, provas: ["a.JPG\t10", "LUCIANA\\b.jpg\t20"], partes: [["", 1], ["LUCIANA", 1]] });
  assert.deepEqual(await olharPasta(dir({})), { total: 0, provas: [], partes: [] });
});

test("fotos: não edita duas vezes, nem cópia, nem sem original; pedido só com o que foi marcado", () => {
  const f = (uuid, o) => ({ uuid, existe: "sim", copia: "false", ...o });
  const r = separarFotos([f("a"), f("e", { arquivo: "E:\\F\\EDITADA\\e.jpg" }), f("b"), f("c", { copia: "true" }), f("d", { existe: "nao" })], { b: {} });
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
  const corteEm = (y, x = 0.5) => ({ CropLeft: 1 - y - 0.45, CropRight: 1 - y + 0.45, CropTop: x - 0.45, CropBottom: x + 0.45, CropAngle: 0 });
  assert.equal(Math.round(alturaDoCorte(corteEm(0.48), "DA") * 100), 48);
  const p = (de, para, x) => {
    const [a, b] = [corteEm(de), corteEm(para, x)];
    return { feito: { ...a, Exposure2012: 0, CorteY: alturaDoCorte(a, "DA") }, agora: { ...b, Exposure2012: 0, CorteY: alturaDoCorte(b, "DA") } };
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
  assert.deepEqual(separarFotos([f("1000"), f("998"), f("999")], {}).novas.map(x => x.uuid), ["998", "999", "1000"]);
});

test("fotos que voltam para a tela: guarda as últimas e nunca perde a que espera decisão", () => {
  const f = u => ({ uuid: u });
  const nomes = l => l.map(x => x.uuid).join("");
  assert.equal(nomes(comEsta([f("a"), f("b"), f("c")], f("d"), () => false, 3)), "bcd");
  assert.equal(nomes(comEsta([f("a"), f("b"), f("c")], f("d"), x => x.uuid === "a", 3)), "acd");
  assert.equal(nomes(comEsta([f("a"), f("b")], f("a"), () => false, 3)), "ba");
});

test("arquivo mexido na hora da leitura: tenta de novo e, se insistir, o trabalho continua em vez de parar", async () => {
  let n = 0;
  const erro = nome => Object.assign(new Error(nome), { name: nome });
  const d = { getFileHandle: async () => ({ getFile: async () => ({ text: async () => (n++ < 2 ? Promise.reject(erro("NotReadableError")) : "ok") }) }) };
  assert.equal(await ler(d, "registro.txt"), "ok");
  assert.equal(await ler({ getFileHandle: async () => Promise.reject(erro("NotFoundError")) }, "x"), null);
  const e = await insistir(() => Promise.reject(erro("NotReadableError")), 2, 1).catch(x => x);
  assert.equal(e.caiu, true);
  assert.match(e.message, /Windows/);
  await assert.rejects(() => ateOFim({}, () => Promise.reject(e), () => {}, () => true), /Parado/);
});
