// 🤖 Cadastro automático (12/11/2026): a foto da ficha (a 1ª de cada aluno na pasta do ensaio) fica numa área fechada
// (coleção "fichas", só o admin), o Claude lê a letra de mão, e a equipe confere aqui antes de virar cadastro.
// Status da ficha: "nova" (esperando leitura) → "lida" (esperando conferência) → confirmada (a ficha é apagada).
// Pedido por colégio ("fichasPedidos"): o colégio fica travado enquanto está "na fila" ou "conferir".
import { el, title, sheet } from "./ui.js";
import * as U from "./util.js";
import { lerCodigo, fmtCodigo } from "./aluno-id.js";
import { siglaDoColegio } from "./cadastro-regras.js";

export const CAMPOS = [
  ["numero", "Nº da ficha"],
  ["turma", "Turma"],
  ["nome", "Aluno"],
  ["nasc", "Nascimento"],
  ["celAluno", "Celular do aluno"],
  ["mae", "Mãe"],
  ["celMae", "Celular da mãe"],
  ["pai", "Pai"],
  ["celPai", "Celular do pai"],
  ["rua", "Endereço"],
  ["numeroCasa", "Nº"],
  ["bairro", "Bairro"],
  ["cidade", "Cidade"],
  ["cep", "CEP"],
  ["email", "E-mail"]
];
const LADO = 1600; // tamanho em que a letra da ficha dá para ler (testado em 12/11/2026)

// a tela de conferência, em linhas de 6 colunas: [campo, largura]
const ORDEM_CONF = [
  ["numero", 2],
  ["turma", 2],
  ["nasc", 2],
  ["nome", 4],
  ["celAluno", 2],
  ["mae", 4],
  ["celMae", 2],
  ["pai", 4],
  ["celPai", 2],
  ["rua", 6],
  ["numeroCasa", 1],
  ["bairro", 3],
  ["cidade", 2],
  ["cep", 2],
  ["email", 4]
];
export const chaveGrupo = (escola, ano) => U.chave(escola).replace(/[^A-Z0-9]+/g, "-") + "_" + (ano || "");
// o grupo da tela (e o pedido de leitura): o Aluguel de becas fica separado do PR e da Formatura do mesmo colégio
export const chaveGrupoCol = (escola, ano, colNome) => chaveGrupo(escola, ano) + (colNome === "alugueis" ? "_ALU" : "");
export const idFicha = (escola, ano, pasta) => (chaveGrupo(escola, ano) + "_" + U.chave(pasta).replace(/[^A-Z0-9]+/g, "-")).slice(0, 140);

// ---------- 1. Prévias de um colégio: guarda a foto da ficha ----------
// A ficha ocupa só um pedaço da foto (o aluno segura o papel na frente do corpo): o app acha o papel branco e guarda
// só ele, em alta resolução (12/11/2026: guardando a foto inteira em 1600 px, os telefones ficavam ilegíveis).
// data = pixels RGBA de uma miniatura w × h; devolve a caixa do papel (em pixels da miniatura) ou null
export function acharPapel(data, w, h) {
  const branco = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2];
    const mn = Math.min(r, g, b),
      mx = Math.max(r, g, b);
    branco[i] = mn > 150 && mx - mn < 45 ? 1 : 0;
  }
  const visto = new Uint8Array(w * h);
  let melhor = null;
  for (let s0 = 0; s0 < w * h; s0++) {
    if (!branco[s0] || visto[s0]) continue;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      n = 0;
    const pilha = [s0];
    visto[s0] = 1;
    while (pilha.length) {
      const p = pilha.pop();
      n++;
      const x = p % w,
        y = (p / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < w * h && branco[q] && !visto[q]) {
          visto[q] = 1;
          pilha.push(q);
        }
    }
    const bw = x1 - x0 + 1,
      bh = y1 - y0 + 1,
      cheio = n / (bw * bh),
      prop = bh / bw;
    // papel: grande, quase todo branco (a renda da beca é branca mas vazada) e em pé
    // (20/11/2026: 0.55 em vez de 0.6 — o papel inclinado na mão ficava de fora; testado em 60 fotos do Manoel Gomes:
    // as 20 fichas achadas e nenhuma foto de beca confundida)
    if (n < w * h * 0.02 || cheio < 0.55 || prop < 0.9 || prop > 2.2) continue;
    // tem que ter escrita dentro (a luz clara do fundo é branca e lisa)
    let escuro = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = (y * w + x) * 4;
        if (Math.max(data[i], data[i + 1], data[i + 2]) < 110) escuro++;
      }
    if (escuro / (bw * bh) < 0.005) continue;
    if (!melhor || n * cheio > melhor.nota) melhor = { x0, y0, x1, y1, nota: n * cheio };
  }
  return melhor;
}
// ordem para procurar a ficha: o arquivo sem número, depois (1), (2)… ou _1, _2…
export function ordemFicha(nomes) {
  const num = n => {
    const m = String(n).match(/(?:\((\d+)\)|_(\d+))\s*\.[a-z]+$/i);
    return m ? Number(m[1] || m[2]) : 0;
  };
  return nomes
    .map((n, i) => [n, i])
    .sort((a, b) => num(a[0]) - num(b[0]) || a[1] - b[1])
    .map(x => x[1]);
}
async function abrirImagem(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
const paraTexto = c => {
  // o documento do Firebase cabe até 1 MB: baixa a qualidade se precisar
  for (const q of [0.85, 0.75, 0.6]) {
    const d = c.toDataURL("image/jpeg", q);
    if (d.length < 900000) return d;
  }
  return c.toDataURL("image/jpeg", 0.5);
};
// { img (dataURL), achou } da foto: só o papel (com margem), até 1800 px; sem papel, a foto inteira em 1600 px
export async function fotoDaFicha(file) {
  const img = await abrirImagem(file);
  const W = 200,
    H = Math.round((img.height * W) / img.width);
  const mini = document.createElement("canvas");
  mini.width = W;
  mini.height = H;
  const mx = mini.getContext("2d", { willReadFrequently: true });
  mx.drawImage(img, 0, 0, W, H);
  const p = acharPapel(mx.getImageData(0, 0, W, H).data, W, H);
  const k = img.width / W;
  const box = p
    ? (() => {
        const m = 0.04 * Math.max(p.x1 - p.x0, p.y1 - p.y0);
        const x0 = Math.max(0, (p.x0 - m) * k),
          y0 = Math.max(0, (p.y0 - m) * k);
        return [x0, y0, Math.min(img.width, (p.x1 + 1 + m) * k) - x0, Math.min(img.height, (p.y1 + 1 + m) * k) - y0];
      })()
    : [0, 0, img.width, img.height];
  const lado = p ? 1800 : LADO;
  const r = Math.min(1, lado / Math.max(box[2], box[3]));
  const c = document.createElement("canvas");
  c.width = Math.round(box[2] * r);
  c.height = Math.round(box[3] * r);
  c.getContext("2d").drawImage(img, box[0], box[1], box[2], box[3], 0, 0, c.width, c.height);
  return { img: paraTexto(c), achou: !!p };
}
// guarda a ficha do aluno: procura o papel nas 3 primeiras fotos (pela ordem dos nomes); devolve o arquivo usado
export async function guardarFicha(C, { escola, ano, colNome, pasta, arquivos }) {
  const { FS, db } = C;
  const ordem = ordemFicha(arquivos.map(h => h.name)).slice(0, 3);
  let escolhida = null,
    foto = null;
  for (const i of ordem) {
    const f = await fotoDaFicha(await arquivos[i].getFile());
    if (f.achou || !foto) {
      escolhida = arquivos[i];
      foto = f;
    }
    if (f.achou) break;
  }
  await FS.setDoc(FS.doc(db, "fichas", idFicha(escola, ano, pasta)), {
    escola,
    ano: Number(ano) || null,
    colNome,
    pasta,
    arquivo: escolhida.name,
    img: foto.img,
    semPapel: !foto.achou,
    status: "nova",
    criadoEm: new Date().toISOString(),
    por: C.me || ""
  });
  return escolhida;
}

// ---------- 2. Leitura (o Claude usa pelo navegador do computador) ----------
// pendentes: fichas dos colégios pedidos no botão, ainda sem leitura
export async function pendentes(C) {
  const { FS, db } = C;
  const ped = await FS.getDocs(FS.query(FS.collection(db, "fichasPedidos"), FS.where("status", "==", "na fila")));
  const out = [];
  for (const d of ped.docs) {
    const p = d.data();
    const s = await FS.getDocs(
      FS.query(
        FS.collection(db, "fichas"),
        FS.where("escola", "==", p.escola),
        FS.where("ano", "==", p.ano),
        FS.where("status", "==", "nova")
      )
    );
    s.forEach(f => out.push({ id: f.id, escola: p.escola, ano: p.ano, pasta: f.data().pasta }));
  }
  return out;
}
// mostra a ficha grande na tela (para ler); parte 0 = metade de cima, 1 = de baixo
export async function ver(C, id, parte = 1, zoom = 1) {
  const s = await C.FS.getDoc(C.FS.doc(C.db, "fichas", id));
  if (!s.exists()) return "não achei";
  document.getElementById("z7Ficha")?.remove();
  const box = el("div");
  box.id = "z7Ficha";
  box.style.cssText = "position:fixed;inset:0;z-index:99999;background:#000;overflow:hidden";
  const img = el("img");
  img.src = s.data().img;
  img.style.cssText = `position:absolute;left:50%;transform:translateX(-50%) scale(${zoom});transform-origin:top center;width:auto;height:${parte === 1 ? 200 : 100}vh;top:${parte === 1 ? -100 : 0}vh`;
  box.onclick = () => box.remove();
  box.append(img);
  document.body.append(box);
  return s.data().pasta;
}
export function fecharVer() {
  document.getElementById("z7Ficha")?.remove();
}
// (25/11/2026) abre o Claude com o pedido já escrito (só apertar Enter): no app do computador (claude://, que tem o
// navegador do app para ler as fichas) ou, se pedir, no site claude.ai
export const PEDIDO_FICHAS = "lê as fichas";
export function abrirClaudeFichas(site) {
  const q = encodeURIComponent(PEDIDO_FICHAS);
  if (site) return window.open("https://claude.ai/new?q=" + q, "_blank", "noopener");
  location.href = "claude://claude.ai/new?q=" + q;
}
// grava o que foi lido; duvidas = campos com letra difícil
export async function gravarLeitura(C, id, lido, duvidas = []) {
  const limpo = {};
  CAMPOS.forEach(([k]) => (limpo[k] = String(lido[k] || "").trim()));
  await C.FS.updateDoc(C.FS.doc(C.db, "fichas", id), {
    lido: limpo,
    duvidas: duvidas.filter(k => CAMPOS.some(([c]) => c === k)),
    status: "lida",
    lidaEm: new Date().toISOString()
  });
}
// colégio todo lido: sai da fila e vai para a conferência
export async function terminarLeitura(C) {
  const { FS, db } = C;
  const ped = await FS.getDocs(FS.query(FS.collection(db, "fichasPedidos"), FS.where("status", "==", "na fila")));
  for (const d of ped.docs) await FS.updateDoc(d.ref, { status: "conferir", lidoEm: new Date().toISOString() });
  return ped.size;
}

// ---------- 3. Número do ID: o da ficha, ou o menor livre a partir do 1 ----------
export function menorLivre(usados) {
  let n = 1;
  while (usados.has(n)) n++;
  return n;
}
// só dígitos (o U.digits põe o 55 do WhatsApp na frente)
const so = t => String(t || "").replace(/\D/g, "");
// o número do aluno no quadro "Nº identificação"; se lá estiver o colégio ("CIEP 433"), não é o número do aluno
export const soNumero = t => {
  const x = String(t || "")
    .replace(/^\s*n[º°o.]?\s*/i, "")
    .trim();
  if (!/^\d{1,4}$/.test(x)) return null;
  const n = Number(x);
  return n > 0 ? n : null;
};
// telefone da ficha: só dígitos, DDD 21 quando vier sem
export function telDaFicha(t) {
  let d = so(t);
  if (d.length === 8 || d.length === 9) d = "21" + d;
  return d.length === 10 || d.length === 11 ? d : "";
}
export function contatosDaFicha(l) {
  return [
    ["Formando", l.nome, l.celAluno],
    ["Mãe", l.mae, l.celMae],
    ["Pai", l.pai, l.celPai]
  ]
    .map(([tipo, nome, tel]) => ({ tipo, nome: String(nome || "").trim(), tel: telDaFicha(tel) }))
    .filter(c => c.tel);
}

// ---------- 4. Janela: 🤖 Cadastro automático ----------
export function abrirCadastroAutomatico(C, colNome = "") {
  sheet(
    "🤖 Cadastro automático",
    async (p, close) => {
      p.classList.add("cad");
      p.append(
        el(
          "p",
          "hint",
          "Ordem: 1️⃣ edite as fotos em lote (antes de separar) · 2️⃣ separe pela ficha e confira a leitura das fichas · 3️⃣ confira as pastas dos alunos · 4️⃣ depois do evento, reconheça as fotos do evento."
        )
      );
      const lista = el("div");
      // Aluguel de becas: as fotos das fichas vão direto (uma por aluno), sem as prévias
      const bAlu = U.mkBtn("📤 Fichas do Aluguel de becas", "btn-sm", () =>
        import("./fichas-aluguel.js").then(m => m.enviarFichasAluguel(C, montar)).catch(e => C.handleErr(e))
      );
      // 📂 (20/11/2026) todas as fotos numa pasta só: o app separa os alunos pela foto da ficha e, depois da conferência,
      // cria a pasta de cada aluno com as fotos dentro
      const bSep = U.mkBtn("2️⃣ Separar pela ficha (fotos numa pasta só)", "btn-sm", () =>
        import("./fichas-separar.js").then(m => m.abrirSepararPelaFicha(C, montar)).catch(e => C.handleErr(e))
      );
      const bPastas = U.mkBtn("📁 Criar as pastas dos alunos", "btn-sm btn-primary", () =>
        import("./fichas-separar.js").then(m => m.criarPastas(C, montar)).catch(e => C.handleErr(e))
      );
      bPastas.hidden = true;
      const contarPastas = () =>
        import("./fichas-separar.js")
          .then(m => m.pastasACriar(C))
          .then(l => {
            bPastas.hidden = !l.length;
            bPastas.textContent = `📁 Criar as pastas dos alunos (${l.length})`;
          })
          .catch(() => {});
      // ➕ (26/11/2026) o aluno cuja ficha o app não achou (as fotos dele foram para a pasta do anterior)
      const bFaltou = U.mkBtn("➕ Incluir o aluno que faltou", "btn-sm", () =>
        import("./aluno-que-faltou.js").then(m => m.abrirAlunoQueFaltou(C, montar)).catch(e => C.handleErr(e))
      );
      // 🙂 (01/12/2026) separar as fotos pelo rosto (não depende da ordem nem da 1ª foto ser a ficha)
      const bRosto = U.mkBtn("🙂 Separar por rosto", "btn-sm", () =>
        import("./rostos-tela.js").then(m => m.abrirSepararPorRosto(C)).catch(e => C.handleErr(e))
      );
      // 🧑‍🤝‍🧑 (08/12/2026) reconhecer as fotos do evento contra os alunos já separados e copiar para "aluno/evento"
      const bEvento = U.mkBtn("4️⃣ Reconhecer fotos do evento", "btn-sm", () =>
        import("./reconhecimento-rosto.js").then(m => m.abrirReconhecimento(C)).catch(e => C.handleErr(e))
      );
      // 1️⃣ (23/12/2026) editar as fotos no Lightroom ANTES de separar (nenhuma foto é editada duas vezes)
      const bEditar = U.mkBtn("1️⃣ Editar no Lightroom", "btn-sm", () =>
        import("./editar-lightroom.js").then(m => m.abrirEditarLightroom()).catch(e => C.handleErr(e))
      );
      // 🔎 (16/12/2026) conferir à mão as pastas dos alunos: repetidas e fotos de outro aluno (sem créditos do Claude)
      const bConferir = U.mkBtn("3️⃣ Conferir as pastas dos alunos", "btn-sm", () =>
        import("./conferir-pastas.js").then(m => m.abrirConferirPastas(C)).catch(e => C.handleErr(e))
      );
      // 🔧 (16/12/2026, veio do Painel do colégio, que saiu) os nomes dos colégios pelo cadastro de Instituições
      const bPadronizar = U.mkBtn("🔧 Padronizar nomes dos colégios", "btn-sm", () =>
        import("./colegio-padronizar.js").then(m => m.abrirPadronizarColegios(C)).catch(e => C.handleErr(e))
      );
      // (16/12/2026) o caminho das fotos em ordem (numerado); as exceções ficam embaixo, sem número
      // 🎓 (23/12/2026) diploma, certificado, calendário e quadro da turma, prontos para imprimir (com o colégio e os alunos do cadastro)
      const bDiploma = U.mkBtn("🖨️ Artes para imprimir", "btn-sm", () =>
        import("./diploma-abrir.js").then(m => m.abrirDiploma(C)).catch(e => C.handleErr(e))
      );
      const acoes = el("div", "eb-bts");
      acoes.append(bEditar, bSep, bConferir, bEvento);
      const outros = el("div", "eb-bts");
      outros.append(bDiploma, bRosto, bFaltou, bAlu, bPadronizar);
      p.append(
        el("b", "", "O caminho das fotos, em ordem"),
        acoes,
        bPastas,
        el("p", "hint", "Depois: entregar e vender pela 📤 Central de Entregas (Agendamento). Quando precisar:"),
        outros,
        lista,
        U.mkBtn("Fechar", "", close)
      );
      const { FS, db } = C;
      async function montar() {
        contarPastas();
        lista.textContent = "Carregando…";
        let fichas, pedidos;
        try {
          const [a, b] = await Promise.all([
            FS.getDocs(colNome ? FS.query(FS.collection(db, "fichas"), FS.where("colNome", "==", colNome)) : FS.collection(db, "fichas")),
            FS.getDocs(FS.collection(db, "fichasPedidos"))
          ]);
          fichas = a.docs.map(d => ({ id: d.id, ...d.data() }));
          pedidos = new Map(b.docs.map(d => [d.id, d.data()]));
        } catch (e) {
          lista.textContent = "Não consegui abrir as fichas agora.";
          return C.handleErr(e);
        }
        lista.textContent = "";
        const grupos = new Map();
        fichas.forEach(f => {
          const k = chaveGrupoCol(f.escola, f.ano, f.colNome);
          if (!grupos.has(k))
            grupos.set(k, {
              escola: f.escola,
              ano: f.ano,
              instId: f.instId || "",
              colNome: f.colNome || colNome || "repasse",
              nova: 0,
              lida: 0,
              fichas: []
            });
          const g = grupos.get(k);
          g[f.status] = (g[f.status] || 0) + 1;
          g.fichas.push(f);
        });
        if (!grupos.size)
          lista.append(
            el("p", "hint", "Nenhuma ficha guardada ainda. Gere as prévias de um colégio com “A 1ª foto de cada aluno é a ficha” marcado.")
          );
        grupos.forEach((g, k) => {
          const ped = pedidos.get(k);
          const b = el("div", "cad-parte");
          const st =
            ped && ped.status === "na fila"
              ? "🔒 Na fila de leitura: toque em “🤖 Mandar para o Claude ler” e aperte Enter no Claude"
              : ped && ped.status === "conferir"
                ? "🔒 Lido: falta conferir"
                : "";
          b.append(
            el("b", null, (g.ano ? g.ano + " · " : "") + g.escola + (g.colNome === "alugueis" ? " · Aluguel de becas" : "")),
            el("p", "hint", `${g.nova || 0} para ler · ${g.lida || 0} para conferir${st ? " · " + st : ""}`)
          );
          const acoes = el("div", "quick");
          if (g.nova && !(ped && ped.status === "na fila"))
            acoes.append(
              U.mkBtn("🤖 Pedir a leitura", "btn-sm btn-primary", async () => {
                await FS.setDoc(FS.doc(db, "fichasPedidos", k), {
                  escola: g.escola,
                  ano: g.ano,
                  colNome: g.colNome,
                  status: "na fila",
                  pedidoEm: new Date().toISOString(),
                  por: C.me || ""
                });
                U.toast("Pedido feito. Abrindo o Claude com “lê as fichas”: é só apertar Enter");
                abrirClaudeFichas();
                montar();
              })
            );
          // (25/11/2026) colégio na fila: um toque abre o Claude do computador com “lê as fichas” já escrito
          if (ped && ped.status === "na fila")
            acoes.append(
              U.mkBtn("🤖 Mandar para o Claude ler", "btn-sm btn-primary", () => abrirClaudeFichas()),
              U.mkBtn("🌐 Claude no site", "btn-sm", () => abrirClaudeFichas(true))
            );
          // fichas que o Claude não conseguiu ler (foto desfocada ou sem a ficha): a equipe digita da ficha em papel
          if (g.nova) acoes.append(U.mkBtn(`✍️ Preencher à mão (${g.nova})`, "btn-sm", () => conferir(C, g, g.colNome, montar, "nova")));
          if (g.lida) {
            acoes.append(U.mkBtn(`📋 Conferir (${g.lida})`, "btn-sm", () => conferir(C, g, g.colNome, montar)));
            acoes.append(
              U.mkBtn("⬇️ Planilha", "btn-sm", () =>
                import("./cadastro-aluno.js").then(m =>
                  m.baixarPlanilha(
                    "fichas-" + U.chave(g.escola).slice(0, 20),
                    g.fichas
                      .filter(f => f.status === "lida")
                      .map(f => ({ pasta: f.pasta, ...f.lido, duvidas: (f.duvidas || []).join(", ") })),
                    [["pasta", "Pasta"], ...CAMPOS, ["duvidas", "⚠️ Conferir"]]
                  )
                )
              )
            );
          }
          b.append(acoes);
          lista.append(b);
        });
      }
      montar();
    },
    { div: true, wide: true }
  );
}

// ---------- 5. Conferência: a ficha de um lado, os campos do outro ----------
async function conferir(C, g, colNome, depois, status = "lida") {
  const { FS, db } = C;
  // alunos que já estão no app (mesmo colégio e ano): para juntar e para achar o número livre
  const alu = colNome === "alugueis" ? await import("./fichas-aluguel.js") : null;
  const existentes = alu
    ? await alu.existentesAluguel(C, g)
    : (await FS.getDocs(FS.query(FS.collection(db, colNome), FS.where("escola", "==", g.escola), FS.where("ano", "==", g.ano)))).docs.map(
        d => ({ id: d.id, ...d.data() })
      );
  // (14/12/2026) Formatura (Linha de Frente): também carrega os alunos da venda antecipada (coleção formandos,
  // mesmo colégio, venda="ant", qualquer ano) para reaproveitar nome/telefone/endereço — sem reler a ficha.
  let antecipados = [];
  if (colNome === "formaturaAlunos") {
    try {
      const snap = await FS.getDocs(FS.query(FS.collection(db, "formandos"), FS.where("instNome", "==", g.escola)));
      antecipados = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.venda === "ant");
    } catch (e) {
      console.warn("[Z7] antecipados", e);
    }
  }
  const contrato = alu ? await alu.contratoAluguel(C, g) : null;
  const usados = new Set(existentes.map(x => (lerCodigo(x.codigo || "") || {}).n).filter(Boolean));
  const sigla = (existentes.map(x => lerCodigo(x.codigo || "")).find(x => x && x.sigla) || {}).sigla || siglaDoColegio({ nome: g.escola });
  sheet(
    "📋 Conferir fichas · " + g.escola,
    (p, close) => {
      p.classList.add("cad", "ficha-janela");
      const fichas = g.fichas.filter(f => f.status === status).sort((a, b) => a.pasta.localeCompare(b.pasta, "pt-BR", { numeric: true }));
      const info = el(
        "p",
        "hint",
        status === "nova"
          ? `${fichas.length} fichas sem leitura (foto desfocada ou sem a ficha). Digite os dados da ficha em papel e confirme; a pasta já diz quem é o aluno.`
          : `${fichas.length} fichas para conferir. Os campos com ⚠️ estavam difíceis de ler: confira com a foto.`
      );
      p.append(info);
      // ✔ Confirmar todos (20/11/2026): confirma um por um, na ordem das pastas, como se tocasse em cada ✔ Confirmar
      const fila = [];
      if (fichas.length > 1) {
        let certeza = false;
        const todos = U.mkBtn(`✔ Confirmar todos (${fichas.length})`, "btn-primary", async () => {
          if (!certeza) {
            certeza = true;
            todos.textContent = `Toque de novo para confirmar os ${fichas.length} alunos`;
            return;
          }
          todos.disabled = true;
          let n = 0;
          for (const fazer of fila) {
            todos.textContent = `Confirmando… ${++n} de ${fila.length}`;
            await fazer();
          }
          todos.textContent = "✅ Todos confirmados";
        });
        p.append(todos);
      }
      fichas.forEach(f => p.append(cartao(f)));
      p.append(U.mkBtn("Fechar janela", "", () => (close(), depois())));
      function cartao(f) {
        const b = el("div", "cad-parte ficha-conf");
        const foto = el("img", "ficha-foto");
        foto.src = f.img;
        foto.alt = "Ficha de " + f.pasta;
        foto.onclick = () => foto.classList.toggle("grande");
        const campos = el("div", "ficha-campos");
        const ins = {};
        // na ordem da ficha: nº, turma e nascimento · aluno e celular · mãe e celular · pai e celular · endereço ·
        // nº, bairro e cidade · CEP e e-mail (12/11/2026)
        const ROT = Object.fromEntries(CAMPOS);
        ORDEM_CONF.forEach(([k, larg]) => {
          const rot = ROT[k];
          const d = el("div", "field fc-" + larg + ((f.duvidas || []).includes(k) ? " duvida" : ""));
          const l = el("label", null, ((f.duvidas || []).includes(k) ? "⚠️ " : "") + rot);
          const i = el("input");
          // sem leitura: o nome vem da pasta ("26 -CIEP433- 019 - CAMILLE V.S PACHECO")
          i.value = (f.lido || {})[k] || (k === "nome" && !f.lido ? title(dadosDaPasta(f.pasta).nome) : "");
          i.id = "fc-" + f.id.slice(-20) + "-" + k;
          l.htmlFor = i.id;
          ins[k] = i;
          d.append(l, i);
          campos.append(d);
        });
        // reaproveita a venda antecipada: achado pelo nome (sem ambiguidade), preenche os campos vazios com o que a
        // antecipada já tem (nome, turma, celulares, endereço) — assim não precisa reler a ficha. Só quando não é
        // um aluno que já está na própria lista da formatura (aí "ja" junta normalmente).
        const ja = acharExistente(existentes, f, f.lido || {});
        // candidatos na venda antecipada pelo nome; só reaproveita quando há um só (nome igual não preenche sozinho)
        const cands = !ja && antecipados.length ? candidatosPorNome(antecipados, f, f.lido || {}) : [];
        const antec = cands.length === 1 ? cands[0] : null;
        if (antec) {
          const pre = (k, v) => {
            const val = String(v == null ? "" : v).trim();
            if (val && ins[k] && !ins[k].value.trim()) ins[k].value = val;
          };
          pre("nome", title(antec.nome));
          pre("turma", antec.turma);
          const e = antec.endereco || {};
          pre("rua", e.rua);
          pre("numeroCasa", e.numero);
          pre("bairro", title(e.bairro));
          pre("cidade", title(e.cidade));
          pre("cep", e.cep);
          (antec.contatos || []).forEach(c => {
            if (!c || !c.tel) return;
            if (c.tipo === "Formando") pre("celAluno", c.tel);
            else if (c.tipo === "Mãe") pre("mae", c.nome), pre("celMae", c.tel);
            else if (c.tipo === "Pai") pre("pai", c.nome), pre("celPai", c.tel);
          });
        }
        // CEP: busca o endereço oficial (Correios) e oferece para usar; bairro e cidade vazios são preenchidos
        const cepInfo = el("div", "ficha-cep fc-6");
        campos.append(cepInfo);
        const olharCep = async () => {
          const { lerCep, buscarCep } = await import("./cep.js");
          const d = lerCep(ins.cep.value);
          cepInfo.textContent = "";
          if (!d) return;
          cepInfo.textContent = "Buscando o CEP…";
          try {
            const r = await buscarCep(d);
            if (!r) return (cepInfo.textContent = "⚠️ CEP não encontrado nos Correios: confira o número com a ficha.");
            if (!ins.bairro.value.trim()) ins.bairro.value = title(r.bairro);
            if (!ins.cidade.value.trim()) ins.cidade.value = title(r.cidade);
            const bate =
              r.rua && U.chave(ins.rua.value).includes(U.chave(r.rua).replace(/^(RUA|ESTRADA|AVENIDA|TRAVESSA|R|ESTR|AV)\.?\s+/, ""));
            cepInfo.textContent = `📍 Pelo CEP: ${[title(r.rua), title(r.bairro), title(r.cidade)].filter(Boolean).join(" · ")} ${bate ? "✓" : ""}`;
            if (r.rua && !bate) {
              cepInfo.append(
                U.mkBtn("Usar a rua do CEP", "btn-sm", () => {
                  // guarda o que estava escrito (lote, quadra, referência) depois da rua oficial
                  const resto = ins.rua.value.trim();
                  ins.rua.value = title(r.rua) + (resto ? " (" + resto + ")" : "");
                  if (r.bairro) ins.bairro.value = title(r.bairro);
                  if (r.cidade) ins.cidade.value = title(r.cidade);
                  cepInfo.lastChild.remove();
                  cepInfo.textContent += " ✓";
                })
              );
            }
          } catch (_) {
            cepInfo.textContent = "Não consegui buscar o CEP agora.";
          }
        };
        ins.cep.addEventListener("change", olharCep);
        olharCep();
        const aviso = el("p", "hint");
        // Aluguel de becas: beca, tamanho, faixa, capelo e kit, como no cartão do aluguel
        const ex = alu ? alu.camposAluguel(ja, contrato) : null;
        const subLinha = txt => aviso.append(document.createElement("br"), el("span", "hint", txt));
        if (ja) {
          aviso.textContent = `🔗 Junta com o aluno que já está no app: ${title(ja.nome)} (${ja.codigo || "sem ID"})`;
        } else if (antec) {
          aviso.textContent = `↩️ Reaproveitado da venda antecipada: ${title(antec.nome)} (${antec.codigo || "sem ID"}) — confira e confirme.`;
          const r = resumoAntecipado(antec);
          if (r) subLinha("Confira: " + r);
        } else if (cands.length > 1) {
          aviso.textContent = `⚠️ ${cands.length} alunos com esse nome na venda antecipada (nome igual pode trocar de aluno) — confira a ficha e preencha à mão:`;
          cands.forEach(a => subLinha(`• ${a.codigo || "sem ID"} — ${resumoAntecipado(a) || "sem detalhes"}`));
        } else {
          aviso.textContent = soNumero((f.lido || {}).numero)
            ? "Cadastro novo, com o número da ficha."
            : "⚠️ Cadastro novo e sem número na ficha: ao confirmar, recebe o menor número livre.";
        }
        const fazer = async () => {
          if (ok.disabled) return;
          ok.disabled = true;
          try {
            const lido = Object.fromEntries(Object.entries(ins).map(([k, i]) => [k, i.value.trim()]));
            const r = alu
              ? await alu.confirmarAluguel(C, { f, lido, extra: ex.ler(), existentes, usados, sigla, contrato })
              : await confirmar(C, { f, lido, colNome, existentes, usados, sigla });
            b.replaceChildren(
              el(
                "p",
                null,
                `✅ ${title(lido.nome || f.pasta)} · ${r.codigo} · ${r.novo ? "cadastro novo" : "juntado com o cadastro que já existia"}`
              )
            );
          } catch (e) {
            ok.disabled = false;
            C.handleErr(e);
          }
        };
        const ok = U.mkBtn("✔ Confirmar", "btn-primary btn-sm", fazer);
        fila.push(fazer);
        const topo = el("div", "ficha-topo");
        topo.append(el("b", null, f.pasta), ok);
        // pasta que não é de aluno ("14,8", "A3"): tira da lista
        if (status === "nova")
          topo.append(
            U.mkBtn("🗑 Não é aluno", "btn-sm", async () => {
              await FS.deleteDoc(FS.doc(db, "fichas", f.id));
              f.status = "descartada";
              ok.disabled = true;
              b.replaceChildren(el("p", "hint", `🗑 ${f.pasta}: tirada da lista.`));
            })
          );
        b.append(topo, aviso, foto, campos);
        if (ex) b.append(el("h4", null, "👘 Aluguel de becas"), ex.box);
        return b;
      }
    },
    { div: true, wide: true, fixa: true }
  );
}

// "26 -CIEP433- 002 - NATALY BRENDA" → { num: 2, nome: "NATALY BRENDA" }
export function dadosDaPasta(pasta) {
  const m = String(pasta || "").match(/-\s*(\d{1,4})\s*-\s*(.+)$/);
  return m ? { num: Number(m[1]), nome: m[2].trim() } : { num: null, nome: "" };
}
const LIGA = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);
const palavras = n =>
  U.chave(n)
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !LIGA.has(w));
const contem = (maior, menor) => {
  const m = new Set(palavras(maior)),
    p = palavras(menor);
  return p.length > 0 && p.every(w => m.has(w));
};
// candidatos na venda antecipada pelo NOME (o número da ficha é diferente entre as coleções formandos e
// formaturaAlunos). Retorna todos os que batem: 1 = reaproveita; vários (nome igual) = o usuário escolhe à mão.
export function candidatosPorNome(lista, f, lido) {
  const dp = dadosDaPasta(f.pasta);
  const alvo = (lido && lido.nome) || dp.nome || "";
  if (!alvo && !dp.nome) return [];
  const exato = lista.filter(
    x =>
      (dp.nome && (x.nomeBusca === U.chave(dp.nome) || U.chave(x.nome || "") === U.chave(dp.nome))) ||
      (alvo && U.chave(x.nome || "") === U.chave(alvo))
  );
  if (exato.length) return [...new Set(exato)];
  const dentro = lista.filter(x => (alvo && contem(alvo, x.nome)) || (dp.nome && contem(x.nome, dp.nome)));
  return [...new Set(dentro)];
}
// resumo para conferir um candidato da antecipada (mãe, pai e endereço) — ajuda quando há nomes iguais
export function resumoAntecipado(a) {
  const acha = t => (a.contatos || []).find(x => x && x.tipo === t);
  const mae = acha("Mãe"),
    pai = acha("Pai");
  const e = a.endereco || {};
  const end = [title(e.rua || ""), e.numero, title(e.bairro || ""), title(e.cidade || "")].filter(Boolean).join(", ");
  const p = [];
  if (mae && mae.nome) p.push("Mãe: " + title(mae.nome));
  if (pai && pai.nome) p.push("Pai: " + title(pai.nome));
  if (end) p.push(end);
  return p.join(" · ");
}

// o aluno que já está no app: pelo nome da pasta (como ele foi cadastrado), pelo nome curto dentro do nome da
// ficha ("NATALY BRENDA" ⊂ "Nataly Brenda A. da Silva"), pelo número da pasta com o mesmo primeiro nome, ou pelo nº da ficha
export function acharExistente(existentes, f, lido) {
  const dp = dadosDaPasta(f.pasta);
  const n1 = palavras(lido.nome)[0];
  const porPasta = dp.nome && existentes.find(x => x.nomeBusca === U.chave(dp.nome));
  if (porPasta) return porPasta;
  const dentro = existentes.filter(x => contem(lido.nome, x.nome) || (dp.nome && contem(dp.nome, x.nome) && contem(x.nome, dp.nome)));
  if (dentro.length === 1) return dentro[0];
  const porNumPasta = dp.num && existentes.find(x => (lerCodigo(x.codigo || "") || {}).n === dp.num && palavras(x.nome)[0] === n1);
  if (porNumPasta) return porNumPasta;
  const nFicha = soNumero(lido.numero);
  return (nFicha && existentes.find(x => (lerCodigo(x.codigo || "") || {}).n === nFicha)) || null;
}

// grava o aluno (junta com o que já existe pelo ID ou pelo nome) e apaga a foto da ficha
export async function confirmar(C, { f, lido, colNome, existentes, usados, sigla }) {
  const { FS, db } = C;
  if (!lido.nome) throw Object.assign(new Error("Falta o nome do aluno."), { aviso: true });
  const nFicha = soNumero(lido.numero);
  const achado = acharExistente(existentes, f, lido);
  const n = achado && lerCodigo(achado.codigo || "") ? lerCodigo(achado.codigo).n : nFicha || menorLivre(usados);
  usados.add(n);
  const codigo = (achado && achado.codigo) || fmtCodigo(Number(f.ano), sigla, n);
  const contatos = contatosDaFicha(lido);
  const endereco = { rua: lido.rua, numero: lido.numeroCasa, bairro: lido.bairro, cidade: lido.cidade, cep: so(lido.cep) };
  const agora = new Date().toISOString();
  const { indexarFones } = await import("./pedidos.js");
  let novo = false;
  if (achado) {
    const tels = new Set((achado.contatos || []).map(c => so(c.tel)));
    const juntos = [...(achado.contatos || []), ...contatos.filter(c => !tels.has(c.tel))];
    const patch = {
      contatos: juntos,
      telefones: [...new Set(juntos.map(c => so(c.tel)).filter(Boolean))],
      codigo,
      atualizadoEm: agora,
      fichaLidaEm: agora
    };
    if (lido.turma) patch.turma = lido.turma;
    // o nome completo da ficha no lugar do curto ("NATALY BRENDA" → "NATALY BRENDA A. DA SILVA")
    if (contem(lido.nome, achado.nome) && palavras(lido.nome).length > palavras(achado.nome).length) {
      patch.nome = lido.nome.toUpperCase();
      patch.nomeBusca = U.chave(lido.nome);
    }
    if (lido.nasc) patch.nascimento = lido.nasc;
    if (lido.email) patch.email = lido.email.toLowerCase();
    const temEnd = Object.values(endereco).some(Boolean);
    if (temEnd)
      patch.endereco = Object.assign({}, achado.endereco || {}, Object.fromEntries(Object.entries(endereco).filter(([, v]) => v)));
    if (achado.etapa === "INCOMPLETO" && juntos.length) patch.etapa = "NA FILA";
    const ref = FS.doc(db, colNome, achado.id);
    await FS.runTransaction(db, async tx => {
      tx.update(ref, patch);
      if (colNome === "repasse") indexarFones(FS, db, tx, achado.id, { ...achado, ...patch });
    });
    Object.assign(achado, patch);
  } else {
    novo = true;
    const { docId } = await import("./repasse-dados.js");
    const { codigoBusca } = await import("./aluno-id.js");
    const ano = Number(f.ano);
    const doc = {
      nome: lido.nome.toUpperCase(),
      nomeBusca: U.chave(lido.nome),
      escola: f.escola,
      ano,
      codigo,
      codigoBusca: codigoBusca(codigo),
      turma: lido.turma || "",
      nascimento: lido.nasc || "",
      email: (lido.email || "").toLowerCase(),
      contatos,
      telefones: contatos.map(c => c.tel),
      endereco,
      obs: "",
      etapa: contatos.length ? "NA FILA" : "INCOMPLETO",
      followup: null,
      tentativas: 0,
      tentInteresse: 0,
      resp: "",
      respEmail: "",
      ...(colNome === "formaturaAlunos" ? { seg: ano >= new Date().getFullYear() ? "lf" : "rep" } : {}),
      ...(colNome === "repasse" && f.vendaComo === "paspatur" ? { vendaComo: "paspatur" } : {}), // (24/11/2026)
      manual: true,
      daFicha: true,
      incluidoPor: C.email || "",
      importadoEm: agora,
      atualizadoEm: agora,
      fichaLidaEm: agora
    };
    const ref = FS.doc(db, colNome, docId(doc, Date.now()));
    await FS.runTransaction(db, async tx => {
      tx.set(ref, doc);
      if (colNome === "repasse") indexarFones(FS, db, tx, ref.id, doc);
    });
    existentes.push({ id: ref.id, ...doc });
    if (colNome !== "alugueis") (await import("./juntar-colegio.js")).somarNaLista(C, colNome, doc.escola, doc.ano);
  }
  // 📂 fotos numa pasta só: guarda a pasta a criar do aluno (com as fotos dele)
  if (f.fotos && f.fotos.length) {
    const al = achado || existentes[existentes.length - 1];
    const { guardarPastaPendente } = await import("./fichas-separar.js");
    await guardarPastaPendente(C, f, { id: al.id, codigo, nome: al.nome });
  }
  await FS.deleteDoc(FS.doc(db, "fichas", f.id)); // a foto da ficha não é mais usada
  f.status = "confirmada";
  // colégio todo conferido: destrava
  const resta = await FS.getDocs(
    FS.query(FS.collection(db, "fichas"), FS.where("escola", "==", f.escola), FS.where("ano", "==", f.ano), FS.limit(1))
  );
  if (resta.empty) await FS.deleteDoc(FS.doc(db, "fichasPedidos", chaveGrupo(f.escola, f.ano))).catch(() => {});
  return { codigo, novo };
}
