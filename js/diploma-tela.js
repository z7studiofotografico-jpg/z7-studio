// 🎓 (23/12/2026) Tela "Artes para imprimir" (diploma.html): diploma, calendário e quadro da turma, com modelos com cor, textos, emblema, foto e ano ajustáveis.
// Tudo é desenhado no navegador e baixado em 300 dpi. Sozinha, esta página não lê nem grava nada no banco; dentro do app,
// js/diploma-abrir.js entrega o colégio, os alunos e o modelo fixado (self.z7Diploma) e guarda o que for fixado.
import { LOGOS, BASE, CID, CORES, AH, ehCal, ehTurma } from "./diploma-modelos.js";
import { cv, s, logoP, cxA, cxL, embl, imgs, mix, pinta, porAjustes, porAluno, porLogo, porCalendario, porTurma } from "./diploma-arte.js";
import { calend } from "./diploma-calendario.js";
import { desenhaTurma, TAMANHOS, ehGrande } from "./diploma-turma.js";
porCalendario(calend);
document.querySelectorAll("[data-a]").forEach((b, i) => {
  b.dataset.a = AH + i;
  b.nextElementSibling.textContent = `${AH + i} (${i ? "próximo ano" : "ano atual"})`;
});
const poeAno = () => {
  for (const k of ["corpo", "data", "sub", "abre"]) s[k] = s[k].replace(/\b20\d\d\b/g, s.ano);
};
const $ = i => document.getElementById(i);
let alunos = [],
  vez = 0,
  volta = [];
let fundoFoto = null; // a imagem de fundo do quadro da turma
const BOOL = ["ondas", "moldura", "linhas", "nomes", "pe"],
  NUM = ["at", "lt", "tTit", "tTxt"];
const comFoto = () => alunos.filter(a => a.img);
porTurma((fim, px) => desenhaTurma(comFoto(), fundoFoto, $("tam").value, fim, px));
let fila = 0;
const ver = () => {
  cancelAnimationFrame(fila);
  fila = requestAnimationFrame(() => pinta());
};
function pintaCor(c, d) {
  s.escolhida = c;
  const k = ehCal(s.modelo);
  Object.assign(s, {
    cor: c,
    letra: mix(c, "#000000", 0.38),
    fundo: s.escuro ? mix(c, "#000000", 0.85) : mix(c, "#ffffff", k ? 0.88 : 0.955)
  });
  if (!k) s.detalhe = d || mix(c, "#ffffff", 0.55);
}
function mostra() {
  $("qq").value = s.cor;
  document.querySelectorAll("[data-c]").forEach(b => b.setAttribute("aria-pressed", CORES[b.dataset.c][1] == s.cor));
  for (const k in s) {
    const e = $(k);
    if (e?.type == "checkbox") e.checked = !!s[k];
    else if (e) e.value = BOOL.includes(k) ? (s[k] ? "1" : "") : s[k];
  }
  document.querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.m == s.modelo));
  document.querySelectorAll("[data-a]").forEach(b => (b.checked = b.dataset.a == s.ano));
  modo();
  $("qual").textContent = alunos.length ? `${vez + 1} de ${alunos.length}` : "Sem foto";
  ver();
}
// o quadro da turma usa os mesmos campos com outro sentido: troca os nomes deles e mostra os tamanhos de quadro
const NOMES = {
  titulo: "Título (nome do colégio)",
  sub: "Escrito no rodapé",
  abre: "Turma (abaixo do título)",
  corpo: "Aviso na lateral (vazio não aparece)",
  data: "Site",
  ass1: "Telefone",
  ass2: "Rede social",
  png: "Fotos da turma (uma por aluno, escolha todas)"
};
function modo() {
  const t = ehTurma(s.modelo);
  for (const k in NOMES) {
    const n = $(k).closest("label").firstChild;
    n.original ??= n.nodeValue;
    n.nodeValue = t ? NOMES[k] : n.original;
  }
  const tipo = tipoDe(s.modelo);
  document.querySelectorAll("[data-tipo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tipo == tipo));
  document.querySelectorAll("[data-g]").forEach(e => (e.hidden = e.dataset.g != tipo));
  document.querySelectorAll("[data-so]").forEach(e => (e.hidden = (e.dataset.so == "turma") != t));
  const op = $("tam").selectedOptions[0];
  if (op?.hidden) $("tam").value = "A4";
  const [a, b] = TAMANHOS[$("tam").value] || TAMANHOS.A4,
    r = s.pe && ehGrande($("tam").value) ? b / a : a / b;
  cv.style.setProperty("--r", t ? r : 1.4145); // a tela escolhe a largura pela proporção da arte (diploma.css)
}
const marca = () => {
    volta.push(JSON.stringify(s));
    if (volta.length > 60) volta.shift();
  },
  diz = t => ($("aviso").textContent = t);
// o colégio aberto pelo app: { nome, cidade, alunos: [{ id, nome }], fixos: { diploma, calendario }, achar, guardar }
let escola = null;
const PRIMEIRO = { diploma: "particular", calendario: "calendario", turma: "turmaNoite" };
const tipoDe = m => (ehTurma(m) ? "turma" : ehCal(m) ? "calendario" : "diploma"),
  TIPO = { turma: "quadro da turma", calendario: "calendário", diploma: "diploma" },
  fixo = m => escola?.fixos?.[tipoDe(m)];
// o modelo fixado abre com o ano certo: ele vale também para os próximos anos
function usaFixo(q) {
  const ano = BASE[q.modelo].ano;
  porAjustes({ ...BASE[q.modelo], ...q, nome: s.nome, colegio: s.colegio, ano });
  poeAno();
}
function marcaFixos() {
  document.querySelectorAll("[data-m]").forEach(b => {
    const t = b.querySelector("span");
    t.textContent = (fixo(b.dataset.m)?.modelo == b.dataset.m ? "📌 " : "") + t.textContent.replace("📌 ", "");
  });
}
const f = $("f");
f.addEventListener("focusin", e => {
  if (e.target.id in s) marca();
});
f.addEventListener("input", e => {
  const k = e.target.id;
  if (!(k in s)) return;
  s[k] =
    e.target.type == "checkbox"
      ? e.target.checked
      : BOOL.includes(k)
        ? !!e.target.value
        : NUM.includes(k)
          ? +e.target.value
          : e.target.value;
  if (k == "nome") {
    $("alu").value = "";
    if (alunos[vez]) Object.assign(alunos[vez], { nome: s.nome, id: "" });
  }
  if (k == "cidade") {
    s.logo = "cidade";
    if (!ehCal(s.modelo) && s.cidade && s.cidade != "Governo do Estado")
      s.data = /^[^,]+,/.test(s.data) ? s.data.replace(/^[^,]+/, () => s.cidade) : s.data;
    mostra();
  }
  if (k == "pe") mostra(); // deitado ou em pé: a prévia muda de proporção
  ver();
  fontes();
});
f.addEventListener("change", e => {
  const a = e.target.dataset.a;
  if (a) {
    marca();
    s.ano = +a;
    poeAno();
    mostra();
  }
});
$("tam").addEventListener("change", mostra);
const vai = n => {
  if (!alunos.length) return;
  vez = (n + alunos.length) % alunos.length;
  porAluno(alunos[vez].img);
  s.nome = alunos[vez].nome;
  $("alu").value = alunos[vez].id || "";
  mostra();
  fontes();
};
f.addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id == "ant") return vai(vez - 1);
  if (b.id == "prox") return vai(vez + 1);
  marca();
  // trocar de "Diploma" para "Calendário" ou "Quadro": abre o modelo fixado do colégio ou o primeiro da lista
  const m = b.dataset.tipo
    ? b.dataset.tipo == tipoDe(s.modelo)
      ? ""
      : escola?.fixos?.[b.dataset.tipo]?.modelo || PRIMEIRO[b.dataset.tipo]
    : b.dataset.m;
  if (m) {
    const e = s.escolhida,
      d = s.detalhe,
      cal = ehCal(s.modelo);
    const fx = fixo(m);
    if (fx && fx.modelo == m) usaFixo(fx);
    else {
      const c = escola?.cidade && BASE[m].cidade ? { cidade: escola.cidade } : {};
      // trocar só o visual do quadro: o que já foi escolhido e escrito continua
      const fica =
        ehTurma(m) && ehTurma(s.modelo)
          ? ["nomes", "empresa", "pe", "ano", "sub", "abre", "corpo", "data", "ass1", "ass2", "logo", "lt"]
          : [];
      const igual = Object.fromEntries(fica.map(k => [k, s[k]]));
      porAjustes({ ...BASE[m], nome: s.nome, colegio: s.colegio, serie: s.serie, ...c, ...igual });
      if (c.cidade && s.data.startsWith("Rio de Janeiro,")) s.data = s.data.replace("Rio de Janeiro", () => c.cidade);
      poeAno();
      if (e) pintaCor(e, cal ? "" : d);
    }
  }
  mostra();
  fontes();
});
$("cores").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  marca();
  const c = CORES[b.dataset.c];
  pintaCor(c[1], c[2]);
  mostra();
});
$("qq").addEventListener("focus", marca);
$("qq").addEventListener("input", e => {
  pintaCor(e.target.value);
  mostra();
});
$("corOrig").onclick = () => {
  marca();
  const b = BASE[s.modelo];
  for (const k of ["cor", "letra", "fundo", "detalhe", "ouro"]) s[k] = b[k];
  s.escolhida = "";
  mostra();
};
const le = (a, fn) => {
  if (!a) return;
  const u = URL.createObjectURL(a),
    i = new Image();
  i.onload = () => {
    fn(i);
    ver();
  };
  i.onerror = () => diz("Não consegui abrir essa imagem.");
  i.src = u;
};
// muitas fotos de uma vez: guarda menores (o navegador não aguenta 60 fotos de 24 MP abertas)
const ladoDe = n => (n <= 12 ? 6000 : n <= 45 ? 1800 : 1300);
function corta(i, lado) {
  const c = document.createElement("canvas"),
    z = Math.min(1, lado / Math.max(i.naturalWidth, i.naturalHeight));
  c.width = Math.round(i.naturalWidth * z);
  c.height = Math.round(i.naturalHeight * z);
  const q = c.getContext("2d", { willReadFrequently: true });
  q.drawImage(i, 0, 0, c.width, c.height);
  const d = q.getImageData(0, 0, c.width, c.height).data;
  let a = c.width,
    b = c.height,
    x1 = 0,
    y1 = 0,
    vaz = 0;
  for (let y = 0; y < c.height; y += 2)
    for (let x = 0; x < c.width; x += 2) {
      if (d[(y * c.width + x) * 4 + 3] > 20) {
        a = Math.min(a, x);
        b = Math.min(b, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      } else vaz++;
    }
  if (!vaz || x1 <= a) {
    c.op = true;
    return c;
  }
  const o = document.createElement("canvas");
  o.width = x1 - a + 2;
  o.height = y1 - b + 2;
  o.getContext("2d").drawImage(c, -a, -b);
  return o;
}
const nomeDe = n => {
  const m = n
    .replace(/\.\w+$/, "")
    .replace(/\s*\(\d+\)\s*$/, "")
    .match(/-\s*\d+\s*-\s*(.+)$/);
  return m
    ? m[1]
        .trim()
        .toLowerCase()
        .replace(/(^|\s)(?!(?:de|da|do|dos|das|e)\s)\p{L}/gu, c => c.toUpperCase())
    : "";
};
$("png").addEventListener("change", async e => {
  const L = [];
  for (const a of e.target.files)
    await new Promise(r => {
      const i = new Image(),
        u = URL.createObjectURL(a);
      i.onload = () => {
        const al = escola?.achar(a.name);
        L.push({ img: corta(i, ladoDe(e.target.files.length)), nome: al ? al.nome : nomeDe(a.name), id: al ? al.id : "" });
        URL.revokeObjectURL(u);
        r();
      };
      i.onerror = r;
      i.src = u;
    });
  if (!L.length) return diz("Não consegui abrir essa imagem.");
  if (ehTurma(s.modelo)) {
    // uma foto por aluno, em ordem alfabética
    const ja = new Set();
    alunos = L.filter(x => !x.id || (!ja.has(x.id) && ja.add(x.id))).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    vai(0);
    const semCad = escola?.alunos.length ? alunos.filter(x => !x.id).length : 0,
      semFoto = (escola?.alunos || []).filter(a => !ja.has(a.id)).map(a => a.nome);
    return diz(
      `${alunos.length} aluno(s) no quadro.` +
        (L.length > alunos.length ? ` ${L.length - alunos.length} foto(s) repetida(s) do mesmo aluno ficaram de fora.` : "") +
        (semCad ? ` ${semCad} foto(s) sem aluno no cadastro.` : "") +
        (semFoto.length
          ? ` Faltam ${semFoto.length} do cadastro: ${semFoto.slice(0, 6).join(", ")}${semFoto.length > 6 ? "..." : ""}.`
          : "")
    );
  }
  alunos = L;
  vai(0);
  const q = L.filter(x => x.img.op).length,
    sem = escola?.alunos.length ? L.filter(x => !x.id).length : 0;
  diz(
    q && !ehCal(s.modelo)
      ? q + " foto(s) sem o fundo recortado. Use o PNG recortado."
      : sem
        ? `${L.length} foto(s) colocada(s). ${sem} sem aluno no cadastro: escolha o nome na lista "Aluno do cadastro".`
        : L.length + " foto(s) colocada(s). " + (escola ? "Os nomes vieram do cadastro." : "Confira os nomes antes de baixar.")
  );
});
$("lg").addEventListener("change", e =>
  le(e.target.files[0], i => {
    if (s.logo == "cidade" && s.cidade) {
      const c = document.createElement("canvas"),
        z = Math.min(1, 900 / i.width);
      c.width = i.width * z;
      c.height = i.height * z;
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      embl[s.cidade] = c;
      try {
        localStorage.setItem("z7-emblema-" + s.cidade, c.toDataURL());
        diz("Emblema de " + s.cidade + " guardado neste navegador.");
      } catch {
        diz("Emblema colocado, mas não ficou guardado.");
      }
    } else {
      porLogo(null);
      const c = document.createElement("canvas"),
        z = Math.min(1, 900 / i.width);
      c.width = i.width * z;
      c.height = i.height * z;
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      s.logo = "escola";
      $("logo").value = "escola";
      const k = "#" + s.colegio.trim();
      if (k == "#") porLogo(c);
      else {
        embl[k] = c;
        try {
          localStorage.setItem("z7-emblema-" + k, c.toDataURL());
          diz("Logo de " + s.colegio + " guardado neste navegador.");
        } catch {
          diz("Logo colocado, mas não ficou guardado.");
        }
      }
    }
  })
);
$("fundoTurma").addEventListener("change", e => le(e.target.files[0], i => (fundoFoto = i)));
$("semFundo").onclick = () => {
  fundoFoto = null;
  $("fundoTurma").value = "";
  ver();
};
let pega = null;
const pt = e => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) * 3508) / r.width, ((e.clientY - r.top) * 2480) / r.height];
  },
  den = (b, [x, y]) => b && x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3];
cv.addEventListener("pointerdown", e => {
  const p = pt(e),
    q = den(cxL, p) ? ["lx", "ly"] : den(cxA, p) ? ["ax", "ay"] : null;
  if (!q) return;
  marca();
  pega = { q, p, a: [s[q[0]], s[q[1]]] };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointermove", e => {
  if (!pega) return;
  const p = pt(e);
  pega.q.forEach((k, i) => (s[k] = pega.a[i] + p[i] - pega.p[i]));
  ver();
});
for (const n of ["pointerup", "pointercancel"]) cv.addEventListener(n, () => (pega = null));
$("desfaz").onclick = () => {
  let v;
  while ((v = volta.pop()) && v == JSON.stringify(s));
  if (v) {
    porAjustes(JSON.parse(v));
    mostra();
  } else diz("Não há mais nada para desfazer.");
};
$("alu").addEventListener("change", e => {
  const a = escola?.alunos.find(x => x.id == e.target.value);
  if (!a) return;
  marca();
  s.nome = a.nome;
  if (alunos[vez]) Object.assign(alunos[vez], { nome: a.nome, id: a.id });
  mostra();
  fontes();
});
const MINI = self.Z7_MINI || {}; // a página de teste traz as imagens dentro dela
// as miniaturas dos modelos: desenhos prontos em icons/modelos (feitos por esta mesma tela)
for (const b of document.querySelectorAll("[data-m]")) {
  const n = document.createElement("span"),
    i = new Image();
  n.textContent = b.textContent;
  i.alt = "";
  i.loading = "lazy";
  i.src = MINI[b.dataset.m] || `icons/modelos/${b.dataset.m}.webp`;
  b.replaceChildren(i, n);
}
// só o que é do modelo: o nome do aluno e o ano mudam sempre
const doModelo = () => {
  const q = { ...s, escolhida: s.escolhida || "" };
  delete q.nome;
  delete q.ano;
  return q;
};
$("guardar").onclick = async () => {
  if (escola) {
    const t = tipoDe(s.modelo),
      q = doModelo(),
      lg = embl["#" + s.colegio.trim()] || logoP,
      em = embl[s.cidade];
    diz("Guardando...");
    try {
      await escola.guardar(t, q, {
        logo: lg ? imagem(lg) : "",
        emblema: em ? imagem(em) : "",
        fundo: t == "turma" && fundoFoto ? imagem(fundoFoto, 1800, 0.8) : ""
      });
      (escola.fixos ??= {})[t] = q;
      marcaFixos();
      diz(
        `Modelo de ${TIPO[t]} fixado para ${escola.nome}. Vale também para os próximos anos. Para trocar, escolha outro e clique em "Fixar para este colégio".`
      );
    } catch (e) {
      diz("Não consegui guardar: " + (e?.message || e));
    }
    return;
  }
  try {
    localStorage.setItem("z7-diploma", JSON.stringify({ ...s, nome: "" }));
    diz("Modelo guardado neste navegador (cores, textos e posições).");
  } catch {
    diz("Este navegador não deixou guardar.");
  }
};
$("abrir").onclick = () => {
  if (escola) {
    const q = fixo(s.modelo);
    if (!q) return diz("Este colégio ainda não tem modelo fixado.");
    marca();
    usaFixo(q);
    mostra();
    fontes();
    return diz("Modelo fixado aberto.");
  }
  let v;
  try {
    v = localStorage.getItem("z7-diploma");
  } catch {}
  if (v) {
    marca();
    const q = JSON.parse(v);
    porAjustes({ ...(BASE[q.modelo] || s), ...q, nome: s.nome });
    mostra();
    fontes();
    diz("Modelo guardado aberto.");
  } else diz("Ainda não há modelo guardado neste navegador.");
};
async function jpg(c) {
  const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.96)),
    u = new Uint8Array(await b.arrayBuffer());
  if (u[2] == 255 && u[3] == 224) {
    u[13] = 1;
    u[14] = 1;
    u[15] = 44;
    u[16] = 1;
    u[17] = 44;
  }
  return new Blob([u], { type: "image/jpeg" });
}
// o quadro da turma: um arquivo no tamanho exato, em 300 dpi (no kit A3, a mesma arte repetida na folha)
async function quadro(t) {
  const base = `QUADRO DA TURMA ${s.ano} - ${s.colegio.trim() || "COLÉGIO"} - `,
    n = t == "A3-4" ? 4 : t == "A3-2" ? 2 : 1;
  const R = [];
  if (n == 1) {
    desenhaTurma(comFoto(), fundoFoto, t, true, Math.round((TAMANHOS[t][0] / 2.54) * 300));
    R.push([base + t, await jpg(cv)]);
  } else {
    desenhaTurma(comFoto(), fundoFoto, "A4", true, 3508);
    R.push([base + "FOLHA A3 COM " + n, await jpg(folhaA3(n, () => {}, Array(n).fill(0)))]);
  }
  pinta();
  return R;
}
function folhaA3(n, por, L) {
  const c = document.createElement("canvas");
  c.width = 4961;
  c.height = 3508;
  const q = c.getContext("2d");
  q.imageSmoothingQuality = "high";
  q.fillStyle = "#fff";
  q.fillRect(0, 0, 4961, 3508);
  L.forEach((i, j) => {
    por(i);
    if (n == 4) q.drawImage(cv, 30 + (j % 2) * 2471, 16 + (j >> 1) * 1758, 2430, 1718);
    else {
      q.save();
      q.translate(2480 + j * 2481, 0);
      q.rotate(Math.PI / 2);
      q.drawImage(cv, 0, 0, 3508, 2480);
      q.restore();
    }
  });
  return c;
}
async function arquivos(t = $("tam").value) {
  await fontes();
  if (ehTurma(s.modelo)) return quadro(t);
  const de = vez,
    nm = s.nome,
    R = [],
    n = t == "A3-4" ? 4 : t == "A3-2" ? 2 : 1,
    L = n == 1 ? [vez] : alunos.length > 1 ? alunos.map((_, i) => i) : Array(n).fill(vez),
    por = i => {
      if (alunos[i]) {
        porAluno(alunos[i].img);
        s.nome = alunos[i].nome;
      }
      pinta(true);
    };
  const base = ehCal(s.modelo) ? "CALENDÁRIO " + s.ano : s.titulo + " " + s.ano;
  if (n == 1) {
    por(vez);
    let c = cv;
    if (t == "A5") {
      c = document.createElement("canvas");
      c.width = 2480;
      c.height = 1754;
      const q = c.getContext("2d");
      q.imageSmoothingQuality = "high";
      q.drawImage(cv, 0, 0, 2480, 1754);
    }
    R.push([base + (nm ? " - " + nm : ""), await jpg(c)]);
  } else for (let k = 0; k < L.length; k += n) R.push([`FOLHA A3 - ${base} - ${k / n + 1}`, await jpg(folhaA3(n, por, L.slice(k, k + n)))]);
  vez = de;
  porAluno(alunos[de]?.img || null);
  s.nome = nm;
  pinta();
  return R;
}
self.arquivosZ7 = arquivos;
// a imagem do logo para guardar no cadastro (até 600 px; o fundo transparente continua)
function imagem(i, lado = 600, q = 0.9) {
  const c = document.createElement("canvas"),
    z = Math.min(1, lado / i.width, lado / i.height);
  c.width = Math.max(1, i.width * z);
  c.height = Math.max(1, i.height * z);
  c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
  return c.toDataURL("image/webp", q);
}
// o app chama aqui ao escolher o colégio e a turma
self.z7Diploma = e => {
  escola = e;
  alunos = [];
  vez = 0;
  volta = [];
  porAluno(null);
  porLogo(null);
  fundoFoto = null;
  if (e.fundo) {
    const i = new Image();
    i.onload = () => {
      if (escola !== e) return; // já trocou de colégio
      fundoFoto = i;
      ver();
    };
    i.src = e.fundo;
  }
  $("doApp").hidden = false;
  document.querySelector("h1").hidden = true;
  $("guardar").textContent = "Fixar para este colégio";
  $("abrir").textContent = "Abrir o fixado";
  $("alu").replaceChildren(
    new Option(e.alunos.length ? "Escolha" : "Nenhum aluno nesta turma", ""),
    ...e.alunos.map(a => new Option(a.nome, a.id))
  );
  Object.assign(s, { colegio: e.nome, nome: "" });
  const cid = CID.includes(e.cidade) ? e.cidade : "";
  escola.cidade = cid;
  for (const [k, v] of [
    ["#" + e.nome.trim(), e.logo],
    [e.fixos?.diploma?.cidade || e.fixos?.calendario?.cidade || cid, e.emblema]
  ])
    if (k && v) {
      const i = new Image();
      i.onload = () => {
        embl[k] = i;
        ver();
      };
      i.src = v;
    }
  // continua no que a pessoa já estava fazendo (diploma, calendário ou quadro)
  const tp = tipoDe(s.modelo),
    q = e.fixos?.[tp];
  if (q) usaFixo(q);
  else {
    const m = tp == "diploma" && e.publico ? "publico" : PRIMEIRO[tp];
    porAjustes({ ...BASE[m], colegio: e.nome, serie: s.serie, ...(cid && BASE[m].cidade ? { cidade: cid } : {}) });
    if (cid) s.data = s.data.replace(/^Rio de Janeiro,/, () => cid + ",");
  }
  marcaFixos();
  mostra();
  fontes();
  diz(
    q ? "Este colégio já tem modelo fixado. Ele abriu com o ano certo." : 'Escolha o modelo, ajuste e clique em "Fixar para este colégio".'
  );
};
$("baixar").onclick = async () => {
  const fal = [];
  if (!s.colegio.trim()) fal.push("o nome do colégio");
  // (o logo e o emblema são opcionais: em branco, não saem na impressão)
  if (fal.length && !$("baixar").dataset.sem) {
    $("baixar").dataset.sem = 1;
    return diz("Falta " + fal.join(" e ") + ". Preencha ou clique de novo para baixar assim mesmo.");
  }
  delete $("baixar").dataset.sem;
  diz("Preparando o arquivo...");
  for (const [t, b] of await arquivos()) {
    const n = t.replace(/[\\/:*?"<>|]/g, "") + ".jpg";
    {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = n;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      diz("Arquivo pronto: " + n);
    }
  }
};
async function fontes() {
  try {
    await Promise.all(
      [s.fTit, s.fTxt, s.fNome, "Cinzel"].flatMap(x => [400, 700].map(p => document.fonts.load(`${p} 40px "${x}"`, "Aãç")))
    );
  } catch {}
  ver();
}
for (const k in LOGOS) {
  const i = new Image();
  i.onload = () => {
    imgs[k] = i;
    ver();
  };
  i.src = LOGOS[k];
}
let SAL = [];
try {
  SAL = Object.keys(localStorage)
    .filter(k => k.startsWith("z7-emblema-#"))
    .map(k => k.slice(11));
} catch {}
for (const c of [...CID, ...SAL]) {
  let v;
  try {
    v = localStorage.getItem("z7-emblema-" + c);
  } catch {}
  if (v) {
    const i = new Image();
    i.onload = () => {
      embl[c] = i;
      ver();
    };
    i.src = v;
  }
}
// o app abre direto no que foi pedido (diploma.html#turma)
const pedido = PRIMEIRO[location.hash.slice(1)];
if (pedido) porAjustes({ ...BASE[pedido] });
mostra();
fontes();
