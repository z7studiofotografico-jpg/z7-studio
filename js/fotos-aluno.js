// "🖼️ Fotos do aluno" (cartão do PR): busca no site a folha numerada e as fotos separadas do aluno, para mandar a
// folha pelo WhatsApp e, com as fotos que a família escolher, montar o quadro e os porta-retratos.
// (22/12/2026) nada mais vem do Google Drive: as 89 mil prévias antigas já estão no site.
import { el, sheet, title, comId } from "./ui.js";
import * as U from "./util.js";
import { criarDrive, idDaPasta } from "./drive-fotos.js";
import { openMockup } from "./mockup.js";
import { contatoAtual } from "./repasse-estado.js";
import { fotosDoAlunoNoSite, esquecerSite, apagarDoSite, tirarFotoDoSite } from "./site-previas.js";
import { prazoParaMandar } from "./prazo-atendimento.js";
import { fonteSite, tirarDoSite, esquecerDriveSite } from "./drive-site.js";

// a pasta principal das prévias antigas (o número dela fica em config/app): é por ela que a lista do site começa
// (27/11/2026) se a tela aberta não tiver os Ajustes (aconteceu no celular do representante), lê direto do banco
let cfgApp = null;
async function pastaPrevias(C) {
  if (C.P && C.P.drivePrevias) return idDaPasta(C.P.drivePrevias);
  if (!cfgApp)
    try {
      cfgApp = (await C.FS.getDoc(C.FS.doc(C.db, "config", "app"))).data() || {};
    } catch (e) {
      console.warn("[Z7] ajustes para as prévias", e);
      return "";
    }
  return idDaPasta(cfgApp.drivePrevias);
}
// as fotos do aluno: primeiro as gravadas direto nele; senão, as antigas. { folhas, fotos, colegio } ou { erro }
export async function fotosDoAluno(C, it) {
  const s = it.fotosDrive && it.fotosDrive.colegioId ? null : await fotosDoAlunoNoSite(C, it);
  if (s) return s;
  const raiz = await pastaPrevias(C);
  return raiz ? abrirDrive(C).fotosDoAluno(raiz, it) : { erro: `${title(it.nome || "Este aluno")} ainda não tem fotos no site.` };
}
// (26/11/2026) as fotos que vão no link de pagamento: as mesmas que a janela do aluno mostra
export async function fotosParaLink(C, it) {
  try {
    const r = await fotosDoAluno(C, it);
    return r && !r.erro ? r : null;
  } catch (e) {
    console.warn("[Z7] fotos para o link", e);
    return null;
  }
}

let drive = null;
export function abrirDrive(C) {
  if (!drive) drive = criarDrive(fonteSite(C), (u, o) => fetch(u, o));
  return drive;
}
// depois de enviar ou excluir foto: procura de novo no site (sem a lista guardada)
export function esquecerListas() {
  if (drive) drive.esquecer();
  esquecerSite();
  esquecerDriveSite();
}
const NOMES = ["Quadro", "Porta-retratos 1", "Porta-retratos 2"];
const NOMES_PAS = ["Direita", "Esquerda", "Pequenas", "Tirinha", "Calendário"];
// admin: aluno sem foto ganha o botão de enviar (gera a prévia e grava no site)
function botaoEnviar(C, it, p, close, precoTxt, cartaoTxt) {
  if (!C.isAdmin) return;
  p.append(
    U.mkBtn("📤 Enviar foto", "btn-primary", () => {
      close();
      import("./enviar-foto.js")
        .then(m => m.enviarFotoAluno(C, it, { verFotos: () => abrirFotosDoAluno(C, it, precoTxt, cartaoTxt) }))
        .catch(e => C.handleErr(e));
    })
  );
}

// precoTxt: o texto do preço do kit (o mesmo da prévia)
export function abrirFotosDoAluno(C, it, precoTxt, cartaoTxt = "") {
  sheet("🖼️ Fotos de " + comId(it, U.first(title(it.nome || ""))), async (p, close) => {
    const info = el("p", "hint", "Procurando as fotos…");
    p.append(info);
    const D = abrirDrive(C);
    let r;
    try {
      r = await fotosDoAluno(C, it);
    } catch (e) {
      info.className = "wait";
      info.textContent = e.message || "Não consegui procurar as fotos agora. Verifique a internet e tente de novo.";
      p.append(U.mkBtn("Fechar", "", close));
      return;
    }
    // não achou: a lista fica guardada enquanto o app está aberto; foto enviada há pouco por outro aparelho só
    // aparece lendo de novo. Procura mais uma vez, sem a lista guardada, antes de dizer que não tem.
    if (r.erro) {
      esquecerListas();
      try {
        r = await fotosDoAluno(C, it);
      } catch (_) {}
    }
    if (r.erro) {
      info.className = "wait";
      info.textContent = r.erro;
      botaoEnviar(C, it, p, close, precoTxt, cartaoTxt);
      p.append(
        U.mkBtn("🔄 Procurar de novo", "", () => {
          esquecerListas();
          close();
          abrirFotosDoAluno(C, it, precoTxt, cartaoTxt);
        }),
        U.mkBtn("Fechar", "", close)
      );
      return;
    }
    info.textContent = `${r.fotos.length} foto${r.fotos.length === 1 ? "" : "s"} · ${r.colegio.replace(/^Pr[ée]vias\s*-\s*/i, "")}`;
    // Kit Paspatur (aluno vendido como Paspatur): 4 lugares em vez de quadro e 2 porta-retratos
    const pas = it.vendaComo === "paspatur";
    const nomes = pas ? NOMES_PAS : NOMES,
      maxEsc = nomes.length;
    // 1) a folha numerada: para a família escolher
    const folhas = [];
    if (r.folhas.length || r.fotos.length) {
      const bFolha = U.mkBtn("📤 Enviar a folha numerada", "btn-primary", async () => {
        try {
          bFolha.disabled = true;
          if (!folhas.length)
            if (r.folhas.length) for (const f of r.folhas) folhas.push(new File([await D.baixar(f.id)], f.name, { type: "image/jpeg" }));
            else folhas.push(...(await folhasNaHora(D, it, r.fotos)));
          const texto = pas
            ? `Olá! Aqui estão as fotos de ${U.first(title(it.nome))} 📸 Escolha as fotos do Kit Paspatur (a grande da direita, a grande da esquerda, as 3 pequenas, a tirinha e a do calendário) e me responda com os números 😊`
            : `Olá! Aqui estão as fotos de ${U.first(title(it.nome))} 📸 Escolha 1 foto para o quadro e 2 para os porta-retratos e me responda com os números 😊`;
          if (navigator.canShare && navigator.canShare({ files: folhas })) await navigator.share({ files: folhas, text: texto });
          else
            folhas.forEach(f => {
              const a = el("a");
              a.href = URL.createObjectURL(f);
              a.download = f.name;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            });
        } catch (e) {
          if (!(e && e.name === "AbortError")) C.handleErr(e);
        } finally {
          bFolha.disabled = false;
        }
      });
      p.append(bFolha);
    }
    // 2) as fotos separadas: toque na ordem quadro → porta-retratos
    if (!r.fotos.length) return p.append(U.mkBtn("Fechar", "", close));
    p.append(
      el(
        "p",
        "hint",
        pas
          ? "Toque nas fotos que a família escolheu, na ordem: página da direita, foto grande da esquerda, as 3 pequenas, a tirinha e a do calendário (no particular, a foto da turma)."
          : "Toque nas fotos que a família escolheu, na ordem: primeiro a do quadro, depois as 2 dos porta-retratos."
      )
    );
    const grade = el("div", "fotos-grade");
    p.append(grade);
    const escolha = []; // índices
    const blobs = [];
    const montar = U.mkBtn(
      pas ? "🖼️ Montar o Kit Paspatur com estas fotos" : "🖼️ Montar o quadro com estas fotos",
      "btn-primary",
      async () => {
        close();
        openMockup({
          tel: (contatoAtual(it) || {}).tel, // o WhatsApp Web abre na conversa de quem foi escolhido
          nome: title(it.nome || ""),
          escola: title(it.escola || ""),
          preco: precoTxt,
          cartao: cartaoTxt,
          prazo: prazoParaMandar(it).prazo,
          toast: U.toast,
          fotos: escolha.map(i => blobs[i]),
          kit: pas ? "paspatur" : "pr",
          encarte: pas ? await (await import("./encarte.js")).encarteDoColegio(it.escola) : undefined
        });
      }
    );
    montar.disabled = true;
    const pintar = () => {
      [...grade.children].forEach((b, i) => {
        const k = escolha.indexOf(i);
        b.classList.toggle("on", k >= 0);
        b.querySelector(".tag").textContent = k >= 0 ? nomes[k] : "";
      });
      montar.disabled = !escolha.length;
    };
    r.fotos.forEach((f, i) => {
      const b = el("button", "foto-item");
      b.type = "button";
      b.append(el("span", "num", String(i + 1)), el("span", "tag", ""));
      b.disabled = true;
      b.onclick = () => {
        const k = escolha.indexOf(i);
        if (k >= 0) escolha.splice(k, 1);
        else if (escolha.length < maxEsc) escolha.push(i);
        else
          U.toast(
            pas
              ? "Já escolheu as 5 do Kit Paspatur. Toque numa para tirar."
              : "Já escolheu as 3 (quadro e 2 porta-retratos). Toque numa para tirar."
          );
        pintar();
      };
      grade.append(b);
    });
    p.append(montar, U.mkBtn("Fechar", "", close));
    // baixa as fotos uma a uma (pequenas: ~60 KB cada)
    for (const [i, f] of r.fotos.entries()) {
      if (!p.isConnected) return;
      try {
        blobs[i] = await D.baixar(f.id);
        const img = el("img");
        img.alt = "Foto " + (i + 1);
        img.src = URL.createObjectURL(blobs[i]);
        grade.children[i].prepend(img);
        grade.children[i].disabled = false;
      } catch (e) {
        grade.children[i].append(el("small", "wait", "não abriu"));
      }
    }
  });
}

// ---------- Janela do aluno → Prévia e fotos ----------
const jaBaixadas = new Map();
// foto grande, por cima da janela
function verGrande(url, nome) {
  sheet(
    null,
    (p, close) => {
      p.classList.add("foto-grande");
      const img = el("img");
      img.src = url;
      img.alt = nome || "Foto";
      const acoes = el("div", "actions");
      acoes.append(U.mkBtn("Fechar", "", close));
      p.append(img, acoes);
    },
    { div: true, wide: true }
  );
}
// a folha numerada com as fotos que estão no site agora (quando uma foto foi excluída, a folha antiga sai junto)
async function folhasNaHora(D, it, fotos) {
  const { desenharFolha, POR_PAGINA } = await import("./previa.js");
  const imgs = [];
  for (const f of fotos) imgs.push(await createImageBitmap(await D.baixar(f.id)));
  const st = {
    nome: title(it.nome || ""),
    escola: [it.codigo, it.escola, it.ano].filter(Boolean).join(" · "),
    fotos: imgs,
    semMarca: true // as fotos do site já têm a marca d'água
  };
  const out = [];
  for (let pg = 0; pg < Math.ceil(imgs.length / POR_PAGINA); pg++) {
    const cv = document.createElement("canvas");
    desenharFolha(cv, st, pg);
    const b = await new Promise(res => cv.toBlob(res, "image/jpeg", 0.8));
    out.push(new File([b], `folha ${String(pg + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" }));
  }
  return out;
}
// o link da prévia que a família já tem para de mostrar as fotos excluídas
async function tirarDoLink(C, it, ids) {
  if (!it.linkPrevia) return;
  try {
    const ref = C.FS.doc(C.db, "previasSite", it.linkPrevia);
    const s = await C.FS.getDoc(ref);
    if (s.exists()) await C.FS.updateDoc(ref, { fotos: (s.data().fotos || []).filter(u => !ids.includes(u)) });
  } catch (e) {
    console.warn("[Z7] fotos do link da prévia", e);
  }
}
// quem excluiu e quando, anotado no aluno
const anotar = (C, it, nomes) => ({
  fotosExcluidas: (it.fotosExcluidas || [])
    .concat(nomes.map(nome => ({ nome, por: C.me || "", porEmail: C.email || "", em: new Date().toISOString() })))
    .slice(-50)
});
async function depoisDeExcluir(C, it, ids, patch, msg, o) {
  esquecerListas();
  ids.forEach(id => jaBaixadas.delete(id));
  await tirarDoLink(C, it, ids);
  if (o.salvar) await o.salvar(patch, msg);
  else U.toast(msg);
}
const nomeDaFoto = rot => (/^\d+$/.test(rot) ? "a foto " + rot : "a " + rot.toLowerCase());
// Excluir uma foto do aluno (admin e equipe). o.url = a miniatura, para a pergunta mostrar qual é a foto. r = as fotos do aluno (para tirar também a folha, que mostraria a foto)
export async function excluirFoto(C, it, f, rot, r, o = {}) {
  const { confirmar } = await import("./confirmar.js");
  const img = o.url ? Object.assign(el("img", "foto-conf"), { src: o.url, alt: "" }) : null;
  const sim = await confirmar(
    `Excluir ${nomeDaFoto(rot)} de ${comId(it, U.first(title(it.nome || "")))}?`,
    "Ela sai do site e a família não vê mais. As outras fotos continuam.",
    { sim: "Sim, excluir", nao: "Cancelar", perigo: true, extra: img }
  );
  if (!sim) return false;
  const ehFolha = r.folhas.some(x => x.id === f.id);
  const ids = ehFolha ? [f.id] : [f.id, ...r.folhas.map(x => x.id)];
  try {
    if (f.site) await tirarFotoDoSite(C, it, f.id);
    else await tirarDoSite(C, ids);
  } catch (e) {
    U.toast(e.message || "Não consegui excluir a foto agora.");
    return false;
  }
  await depoisDeExcluir(C, it, ids, anotar(C, it, [f.name || rot]), "Foto excluída ✅", o);
  return true;
}
// Excluir todas as fotos do aluno de uma vez (admin), para enviar as certas
export async function excluirTodas(C, it, r, o = {}) {
  const { confirmar } = await import("./confirmar.js");
  const n = r.fotos.length || r.folhas.length;
  if (
    !(await confirmar(
      `Excluir ${n === 1 ? "a foto" : `as ${n} fotos`} de ${comId(it, U.first(title(it.nome || "")))}?`,
      "Elas saem do site e a família não vê mais. Depois é só tocar em “📤 Enviar fotos” e mandar as certas.",
      { sim: "Sim, excluir todas", nao: "Cancelar", perigo: true }
    ))
  )
    return false;
  const ids = [...r.folhas, ...r.fotos].map(x => x.id);
  const patch = anotar(C, it, [`todas (${n})`]);
  try {
    if (r.noSite) await apagarDoSite(C, it);
    // fotos que tinham sido trocadas à mão são de outro aluno: só saem deste aqui
    else if (r.escolhida) patch.fotosDrive = null;
    else await tirarDoSite(C, ids);
  } catch (e) {
    esquecerListas();
    U.toast(e.message || "Não consegui excluir as fotos agora.");
    return false;
  }
  await depoisDeExcluir(C, it, ids, patch, "Fotos excluídas ✅", o);
  return true;
}
// Miniaturas da folha e das fotos do aluno direto na aba; tocar amplia.
// o = { precoTxt, salvar(patch, msg) } (salvar grava no aluno)
export async function miniaturasDoAluno(C, it, box, o = {}) {
  box.innerHTML = "";
  const info = el("p", "hint", "Procurando as fotos…");
  box.append(info);
  const acoes = el("div", "actions");
  let r;
  try {
    r = await fotosDoAluno(C, it);
  } catch (e) {
    info.className = "wait";
    info.textContent = e.message || "Não consegui procurar as fotos agora. Verifique a internet e tente de novo.";
    return;
  }
  if (r.erro) {
    info.className = "wait";
    info.textContent = r.erro;
    if (C.isAdmin) acoes.append(botaoEnviarNovas(C, it, o, box, "btn-primary"));
    box.append(acoes);
    return;
  }
  info.textContent =
    `${r.folhas.length ? r.folhas.length + " folha" + (r.folhas.length > 1 ? "s" : "") + " · " : ""}${r.fotos.length} foto${r.fotos.length === 1 ? "" : "s"} · ` +
    r.colegio.replace(/^Pr[ée]vias\s*-\s*/i, "") +
    (r.escolhida ? " · escolhidas à mão" : "");
  box.append(
    el(
      "p",
      "hint",
      "Toque numa foto para ver grande. O ✕ no canto exclui só ela." +
        (C.isAdmin ? " Para excluir todas de uma vez, use o botão vermelho embaixo." : "")
    )
  );
  const grade = el("div", "fotos-grade");
  box.append(grade);
  const itens = [
    ...r.folhas.map((f, i) => [f, r.folhas.length > 1 ? "Folha " + (i + 1) : "Folha"]),
    ...r.fotos.map((f, i) => [f, String(i + 1)])
  ];
  itens.forEach(([f, rot]) => {
    const b = el("button", "foto-item");
    b.type = "button";
    b.disabled = true;
    b.append(el("span", "num", rot));
    b.setAttribute("aria-label", rot === String(Number(rot)) ? "Foto " + rot : rot);
    // o ✕ no canto de cima, à direita: exclui só esta foto (com a pergunta antes)
    const x = el("button", "foto-x", "✕");
    x.type = "button";
    x.title = "Excluir " + nomeDaFoto(rot);
    x.setAttribute("aria-label", x.title);
    x.onclick = async () => {
      x.disabled = true;
      try {
        if (await excluirFoto(C, it, f, rot, r, Object.assign({}, o, { url: jaBaixadas.get(f.id) }))) miniaturasDoAluno(C, it, box, o);
      } finally {
        x.disabled = false;
      }
    };
    const cel = el("div", "foto-cel");
    cel.append(b, x);
    grade.append(cel);
  });
  acoes.append(
    U.mkBtn("🖼️ Enviar a folha / montar o quadro", "btn-primary", () => abrirFotosDoAluno(C, it, o.precoTxt || "", o.cartaoTxt || ""))
  );
  // link da prévia no site (z7studio.com.br/previa/?c=…): a família vê as fotos, o kit, o preço e chama no WhatsApp
  const bLink = U.mkBtn(it.linkPrevia ? "🔗 Mandar o link da prévia de novo" : "🔗 Mandar o link da prévia", "", async () => {
    bLink.disabled = true;
    try {
      await (await import("./link-previa.js")).mandarLinkPrevia(C, it, r, Object.assign({}, o, { tel: (contatoAtual(it) || {}).tel }));
    } catch (e) {
      C.handleErr(e);
    } finally {
      bLink.disabled = false;
    }
  });
  acoes.append(bLink);
  if (C.isAdmin)
    acoes.append(
      botaoEnviarNovas(C, it, o, box),
      U.mkBtn("🗑️ Excluir todas as fotos", "btn-danger", async () => {
        if (await excluirTodas(C, it, r, o)) miniaturasDoAluno(C, it, box, o);
      })
    );
  box.append(acoes);
  // baixa uma a uma (prévias pequenas, com marca d'água); a janela redesenha quando o aluno muda: guarda o que já baixou
  const D = abrirDrive(C);
  for (const [i, [f, rot]] of itens.entries()) {
    if (!box.isConnected) return;
    const b = grade.children[i].firstChild;
    try {
      const url = jaBaixadas.get(f.id) || URL.createObjectURL(await D.baixar(f.id));
      jaBaixadas.set(f.id, url);
      const img = el("img");
      img.alt = rot;
      img.src = url;
      b.prepend(img);
      b.disabled = false;
      b.onclick = () => verGrande(url, rot);
    } catch (_) {
      b.append(el("small", "wait", "não abriu"));
    }
  }
}
function botaoEnviarNovas(C, it, o, box, cls = "") {
  return U.mkBtn("📤 Enviar fotos", cls, () =>
    import("./enviar-foto.js")
      .then(m =>
        m.enviarFotoAluno(C, it, {
          aoGravar: async () => {
            // fotos escolhidas à mão (antes de 22/12/2026) escondiam as novas
            if (it.fotosDrive && o.salvar) await o.salvar({ fotosDrive: null }, "Fotos novas no aluno ✅");
            if (box.isConnected) miniaturasDoAluno(C, it, box, o);
          },
          verFotos: () => abrirFotosDoAluno(C, it, o.precoTxt || "", o.cartaoTxt || "")
        })
      )
      .catch(e => C.handleErr(e))
  );
}

// (27/11/2026) "🖼️ Prévia" e "📷 Fotos para escolher" abrem já com as fotos do aluno (do site), sem
// precisar arrastar. Sem fotos guardadas, abre como antes (com a foto de exemplo, para arrastar).
// (28/11/2026) a foto com a ficha (o aluno segurando o papel) nunca entra na prévia: no vídeo do Adriano, o quadro
// 30x40 saiu com ela. Mesma regra do link de pagamento: colégio sem fichas guardadas = a 1ª foto é a da ficha;
// e, por garantia, procura o papel branco nas 3 primeiras que sobraram.
async function semFotoDaFicha(C, it, fotos) {
  if (fotos.length < 2) return fotos;
  let fichaSaiu = false;
  try {
    const s = await C.FS.getDocs(
      C.FS.query(
        C.FS.collection(C.db, "fichas"),
        C.FS.where("escola", "==", it.escola || ""),
        C.FS.where("ano", "==", Number(it.ano) || null),
        C.FS.limit(1)
      )
    );
    fichaSaiu = !s.empty;
  } catch (e) {
    console.warn("[Z7] fichas do colégio", e);
  }
  const r = fichaSaiu ? fotos.slice() : fotos.slice(1);
  try {
    const { fotoDaFicha } = await import("./fichas.js");
    for (let i = 0; i < Math.min(3, r.length); i++) if ((await fotoDaFicha(r[i])).achou) r.splice(i--, 1);
  } catch (e) {
    console.warn("[Z7] procurar a ficha nas fotos", e);
  }
  return r.length ? r : fotos.slice(fichaSaiu ? 0 : 1);
}
export async function abrirPreviaDoAluno(C, it, opcoes) {
  U.toast("Carregando as fotos de " + U.first(title(it.nome || "")) + "…");
  let fotos = [];
  try {
    const r = await fotosParaLink(C, it);
    if (r && r.fotos && r.fotos.length) {
      const D = abrirDrive(C);
      const lista = r.fotos.slice(0, (opcoes.maxFotos || 15) + 1);
      fotos = (await Promise.all(lista.map(f => D.baixar(f.id).catch(() => null)))).filter(Boolean);
      fotos = (await semFotoDaFicha(C, it, fotos)).slice(0, opcoes.maxFotos || 15);
    }
  } catch (e) {
    console.warn("[Z7] fotos para a prévia", e);
  }
  if (!fotos.length) U.toast("Não achei as fotos deste aluno: arraste as fotos do ensaio na prévia.");
  openMockup(Object.assign({}, opcoes, { fotos, escolhidas: false }));
}
