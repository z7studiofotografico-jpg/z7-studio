// Tela "Separar por rosto" (01/12/2026). Etapa 1: escolhe o colégio e as pastas das fotos (uma ou mais câmeras),
// agrupa as fotos de cada aluno pelo rosto e mostra o resultado para conferir. O cadastro e a leitura da ficha
// entram na Etapa 2. Roda tudo no computador; as fotos não saem de lá.
import { el, title, sheet, sel } from "./ui.js";
import * as U from "./util.js";
import { abrirImagem } from "./rostos-motor.js";
import { lerPastas, montarAlunos } from "./rostos-separar.js";

const p2 = n => String(n).padStart(2, "0");

const DESTINOS = [
  ["alugueis", "📄 Contrato do colégio", "aluguel de becas, certificado, canudo, kits"],
  ["formaturaAlunos", "🎓 Formatura", "venda posterior · Linha de Frente (depois das fotos)"],
  ["repasse", "🖼️ PR", "kit quadro + porta-retratos"],
  ["repasse:paspatur", "📒 Paspatur", "kit Paspatur (livro A4)"]
];

export function abrirSepararPorRosto(C) {
  sheet("🙂 Separar por rosto", async (p, close) => {
    p.append(
      el(
        "p",
        "hint",
        "O app acha o rosto de cada aluno e junta as fotos dele numa pasta só, mesmo em câmeras e cenários diferentes " +
          "(ex.: Luciana e Roberto). Não depende da ordem das fotos nem de a 1ª foto ser a ficha. Tudo roda neste computador."
      )
    );
    if (!window.showDirectoryPicker) {
      p.append(el("p", "err", "Use o Chrome ou o Edge no computador (este navegador não abre pastas)."), U.mkBtn("Fechar", "", close));
      return;
    }

    // colégio, ano e destino (para a Etapa 2, o cadastro)
    const insts = [];
    try {
      (await C.FS.getDocs(C.FS.collection(C.db, "instituicoes"))).forEach(d => insts.push({ id: d.id, ...d.data() }));
    } catch (e) {
      return C.handleErr(e);
    }
    insts.sort((a, b) => title(a.nome).localeCompare(title(b.nome), "pt-BR"));
    const sInst = sel(
      insts.map(i => [i.id, title(i.nome)]),
      "",
      "escolha o colégio"
    );
    const ano = el("input");
    ano.inputMode = "numeric";
    ano.value = String(new Date().getFullYear());
    const campo = (rot, e) => {
      const f = el("div", "field");
      f.append(el("label", null, rot), e);
      return f;
    };
    const topo = el("div", "rr-topo");
    topo.append(campo("Colégio", sInst), campo("Ano", ano));
    p.append(topo);

    const dest = el("div", "cad-ops");
    const sel2 = { value: "" };
    const bts = DESTINOS.map(([k, t, sub]) => {
      const b = el("button", "cad-op");
      b.type = "button";
      b.setAttribute("aria-pressed", "false");
      const [ico, ...nm] = t.split(" ");
      b.append(el("span", "cad-op-ico", ico), el("b", null, nm.join(" ")), el("small", null, sub));
      b.onclick = () => {
        sel2.value = k;
        bts.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      };
      dest.append(b);
      return b;
    });
    p.append(el("p", "hint", "Para onde vão esses alunos (usado no cadastro, na Etapa 2):"), dest);

    // pastas das fotos (uma ou mais câmeras)
    const pastas = [];
    const lista = el("div", "rr-pastas");
    const pintarPastas = () => {
      lista.replaceChildren();
      pastas.forEach((d, i) => {
        const linha = el("div", "rr-pasta");
        linha.append(el("span", null, "📁 " + d.name));
        const x = U.mkBtn("Tirar", "btn-sm", () => (pastas.splice(i, 1), pintarPastas()));
        linha.append(x);
        lista.append(linha);
      });
    };
    const bAdd = U.mkBtn("📁 Adicionar pasta de fotos", "btn-sm", async () => {
      try {
        const d = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" });
        if (!pastas.some(x => x.name === d.name)) pastas.push(d);
        pintarPastas();
      } catch (_) {
        /* a pessoa cancelou */
      }
    });
    p.append(bAdd, lista);

    const prog = el("p", "rr-prog");
    prog.hidden = true;
    const resultado = el("div", "rr-result");
    const bSep = U.mkBtn("🙂 Separar por rosto", "btn-primary", async () => {
      if (!pastas.length) return U.toast("Adicione pelo menos uma pasta de fotos.");
      bSep.disabled = bAdd.disabled = true;
      prog.hidden = false;
      resultado.replaceChildren();
      try {
        const t0 = Date.now();
        const fotos = await lerPastas(pastas, (feito, total, nome) => {
          prog.textContent = `Lendo as fotos: ${feito} de ${total}${nome ? " · " + nome : ""}…`;
        });
        prog.textContent = "Agrupando os rostos…";
        await new Promise(r => setTimeout(r));
        const { alunos, semRosto, conferir } = montarAlunos(fotos);
        const seg = Math.round((Date.now() - t0) / 1000);
        prog.textContent = `${alunos.length} alunos · ${fotos.length} fotos · ${semRosto.length + conferir.length} para conferir · ${seg}s`;
        await pintarResultado(resultado, fotos, alunos, semRosto, conferir);
      } catch (e) {
        prog.textContent = "";
        C.handleErr(e);
      }
      bSep.disabled = bAdd.disabled = false;
    });

    p.append(bSep, prog, resultado, U.mkBtn("Fechar", "", close));
  });
}

// mostra os alunos encontrados, cada um com uma foto de amostra e quantas fotos tem; e o monte "conferir"
async function pintarResultado(onde, fotos, alunos, semRosto, conferir = []) {
  onde.replaceChildren();
  onde.append(el("h3", null, "Alunos encontrados"));
  const grade = el("div", "rr-grade");
  onde.append(grade);
  for (let i = 0; i < alunos.length; i++) {
    const a = alunos[i];
    const card = el("div", "rr-card");
    const img = el("img", "rr-mini");
    img.alt = "";
    card.append(img, el("b", null, "Aluno " + p2(i + 1)), el("small", null, a.fotos.length + " foto" + (a.fotos.length === 1 ? "" : "s")));
    grade.append(card);
    // o rosto de amostra: a foto com o maior rosto do grupo
    const melhor = a.fotos
      .map(idx => ({ idx, r: (fotos[idx].rostos || []).slice().sort((x, y) => y.box.w * y.box.h - x.box.w * x.box.h)[0] }))
      .filter(x => x.r)
      .sort((x, y) => y.r.box.w * y.r.box.h - x.r.box.w * x.r.box.h)[0];
    if (melhor) miniatura(fotos[melhor.idx], melhor.r).then(src => src && (img.src = src));
  }
  const total = semRosto.length + conferir.length;
  if (total) {
    onde.append(el("h3", null, "Conferir (" + total + ")"));
    const partes = [];
    if (semRosto.length) partes.push(semRosto.length + " sem rosto reconhecido (grupo, fundo, foto tremida)");
    if (conferir.length) partes.push(conferir.length + " que ficou entre dois alunos parecidos");
    onde.append(el("p", "hint", "Fotos para resolver à mão na Etapa 2: " + partes.join("; ") + "."));
  }
}

// um recorte pequeno (96px) do rosto, para a amostra
async function miniatura(foto, rosto) {
  try {
    const file = await foto.handle.getFile();
    const canvas = await abrirImagem(file, 1000);
    const m = Math.round(rosto.box.w * 0.4);
    const x = Math.max(0, rosto.box.x - m),
      y = Math.max(0, rosto.box.y - m);
    const w = Math.min(canvas.width - x, rosto.box.w + 2 * m),
      h = Math.min(canvas.height - y, rosto.box.h + 2 * m);
    const c = el("canvas");
    c.width = c.height = 96;
    c.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, 96, 96);
    return c.toDataURL("image/jpeg", 0.8);
  } catch (_) {
    return "";
  }
}
