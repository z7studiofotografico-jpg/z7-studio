// Juntar as fotos pela ficha (29/12/2026, pedido do Adriano: "essa separação precisa ser melhor"). Quem segura a ficha
// é o aluno: o rosto dele manda. O jeito antigo usava o MAIOR rosto da foto, que muitas vezes é o do pai ou da mãe, e
// por isso cada parente virava uma pessoa a mais. Só a conta, sem tela (testada em tests/juntar-pela-ficha.test.mjs).
import { montarAlunos, parecido } from "./rostos-separar.js";

// Medido em 99 fotos reais de uma festa: crianças diferentes chegam a 0,50 uma com a outra; a mesma criança fica
// acima disso quando a comparação é com o rosto da foto da ficha.
const CERTO = 0.6;
const BOM = 0.54;
const FOLGA = 0.06;
const area = r => r.box.w * r.box.h;
const comRosto = f => (f.rostos || []).filter(r => r.emb).sort((a, b) => area(b) - area(a));
const letras = s =>
  String(s || "")
    .normalize("NFD")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();

const numero = s => Number((/(\d+)\D*$/.exec(String(s).replace(/\.[^.]+$/, "")) || [])[1]);

// fotos = [{ nome, ficha, nomeLido, rostos }] na ordem dos nomes → { grupos: [{ fotos, fichas, duasFichas, nomeLido }], sobras }
export function juntarPelaFicha(fotos) {
  const n = fotos.length;
  const caras = fotos.map(comRosto);
  const alunos = [];
  fotos.forEach((f, i) => {
    if (!f.ficha || !caras[i].length) return;
    const emb = caras[i][0].emb;
    // a mesma pessoa com duas fotos da ficha é uma só; dois nomes diferentes são duas (irmãos parecidos)
    const ja = alunos.find(
      a => parecido(a.moldes[0], emb) >= CERTO && (!f.nomeLido || !a.nomeLido || letras(f.nomeLido) === letras(a.nomeLido))
    );
    if (ja) {
      ja.fichas.push(i);
      ja.moldes.push(emb);
      ja.nomeLido = ja.nomeLido || f.nomeLido || "";
    } else alunos.push({ fichas: [i], moldes: [emb], nomeLido: f.nomeLido || "" });
  });
  const dono = new Array(n).fill(-1);
  alunos.forEach((a, k) => a.fichas.forEach(i => (dono[i] = k)));

  // quais alunos com ficha estão na foto: Map(aluno → rosto)
  const quem = (i, corte) => {
    const m = new Map();
    for (const r of caras[i]) {
      let s1 = -1,
        k1 = -1,
        s2 = -1;
      alunos.forEach((a, k) => {
        // o rosto da ficha pesa sempre: sem isso, um engano na 1ª volta puxaria outros
        const f = Math.max(...a.fichas.map((_, j) => parecido(a.moldes[j], r.emb)));
        const s = Math.max(f, (f + Math.max(...a.moldes.map(x => parecido(x, r.emb)))) / 2);
        if (s > s1) (s2 = s1), (s1 = s), (k1 = k);
        else if (s > s2) s2 = s;
      });
      if (s1 >= corte && s1 - s2 >= FOLGA && !(m.has(k1) && m.get(k1).nota >= s1)) m.set(k1, { r, nota: s1 });
    }
    return m;
  };
  // 1ª volta: só o que é certo, para o app conhecer o aluno de lado, rindo, de beca
  const novos = alunos.map(() => []);
  fotos.forEach((_, i) => {
    if (dono[i] >= 0) return;
    for (const [k, x] of quem(i, CERTO)) novos[k].push(x);
  });
  novos.forEach((l, k) =>
    l
      .sort((a, b) => b.nota - a.nota)
      .slice(0, 8)
      .forEach(x => alunos[k].moldes.push(x.r.emb))
  );
  // 2ª volta: cada foto vai para o aluno que está nela
  const presentes = fotos.map((_, i) => quem(i, BOM));
  const turma = new Set();
  const vizinho = i => {
    for (let d = 1; d <= 3; d++) if (i - d >= 0 && dono[i - d] >= 0) return dono[i - d];
    return -1;
  };
  fotos.forEach((_, i) => {
    if (dono[i] >= 0) return;
    const p = [...presentes[i]].sort((a, b) => area(b[1].r) - area(a[1].r));
    if (!p.length) return;
    // três ou mais alunos juntos é foto da turma: não é de um aluno só
    if (p.length > 2) return void turma.add(i);
    if (p.length === 1) {
      // o aluno só apareceu no fundo da foto de outra pessoa
      if (area(p[0][1].r) * 6 < area(caras[i][0])) return void turma.add(i);
      return void (dono[i] = p[0][0]);
    }
    const v = vizinho(i);
    if (p.some(x => x[0] === v)) dono[i] = v;
    else if (area(p[0][1].r) > area(p[1][1].r) * 1.6) dono[i] = p[0][0];
    else turma.add(i);
  });
  // 3. a foto só do pai ou da mãe: quem aparece em duas ou mais fotos de um aluno, e de nenhum outro, é da família dele
  const familia = alunos.map((_, k) =>
    fotos.flatMap((_, i) => {
      if (dono[i] !== k) return [];
      const dele = presentes[i].get(k);
      return caras[i].filter(r => r !== (dele && dele.r) && !alunos[k].fichas.includes(i)).map(r => ({ r, i }));
    })
  );
  const vezes = (k, emb) => new Set(familia[k].filter(x => parecido(x.r.emb, emb) >= CERTO).map(x => x.i)).size;
  const daFamilia = fotos.map((_, i) => {
    if (dono[i] >= 0 || turma.has(i) || !caras[i].length) return -1;
    const c = alunos.map((_, k) => vezes(k, caras[i][0].emb));
    const k = c.findIndex(x => x > 1);
    return k >= 0 && c.every((x, j) => j === k || !x) ? k : -1;
  });
  daFamilia.forEach((k, i) => k >= 0 && (dono[i] = k));
  // 4. de costas, tremida ou sem rosto, no meio das fotos do mesmo aluno
  const firme = dono.slice();
  // a distância é pelo número da câmera: fotos já separadas antes deixam buracos na sequência
  const passo = (a, b) => {
    const [x, y] = [fotos[a], fotos[b]];
    // com a hora da foto, vale o tempo: cerca de 20 segundos por foto
    if (x.hora && y.hora) return Math.max(b - a, (y.hora - x.hora) / 20000);
    return Math.max(b - a, numero(y.nome) - numero(x.nome) || 0);
  };
  for (let i = 0; i < n; i++) {
    if (dono[i] >= 0 || turma.has(i)) continue;
    let a = i - 1,
      b = i + 1;
    while (a >= 0 && firme[a] < 0) a--;
    while (b < n && firme[b] < 0) b++;
    if (a >= 0 && b < n && firme[a] === firme[b] && passo(a, b) <= 6) dono[i] = firme[a];
  }
  // a mesma foto em RAW e em JPG fica junto
  const semExt = s => s.replace(/\.[^.]+$/, "").toUpperCase();
  const porNome = new Map();
  fotos.forEach((f, i) => dono[i] >= 0 && porNome.set(semExt(f.nome), dono[i]));
  fotos.forEach((f, i) => dono[i] < 0 && porNome.has(semExt(f.nome)) && (dono[i] = porNome.get(semExt(f.nome))));

  const grupos = alunos.map((a, k) => ({
    fotos: fotos.filter((_, i) => dono[i] === k).map(f => f.nome),
    fichas: a.fichas.map(i => fotos[i].nome),
    duasFichas: a.fichas.some((x, j) => j > 0 && x - a.fichas[j - 1] > 1),
    nomeLido: a.nomeLido
  }));
  // 5. quem não tirou foto com a ficha: junta pelo rosto, com mais rigor, e só vira pessoa com duas fotos ou mais
  const resto = fotos.map((_, i) => i).filter(i => dono[i] < 0 && !turma.has(i));
  const { alunos: semFicha } = montarAlunos(
    resto.map(i => fotos[i]),
    BOM
  );
  semFicha
    .filter(a => a.fotos.length > 1)
    .map(a => a.fotos.map(x => resto[x]))
    .sort((a, b) => a[0] - b[0])
    .forEach(l => {
      l.forEach(i => (dono[i] = alunos.length));
      grupos.push({ fotos: l.map(i => fotos[i].nome), fichas: [], duasFichas: false, nomeLido: "" });
    });
  return { grupos, sobras: fotos.filter((_, i) => dono[i] < 0).map(f => f.nome) };
}
