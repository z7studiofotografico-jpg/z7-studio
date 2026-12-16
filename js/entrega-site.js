// Entrega das fotos pelo site (15/12/2026, pedido do Adriano): as fotos tratadas sobem do PC (pelo app, em alta)
// para z7studio.com.br e o cliente vê e baixa em z7studio.com.br/fotos/?c=<código> com uma senha de 4 números.
// Serve para o ensaio (Agenda), as digitais do PR/Kit Completo/Paspatur e da Formatura.
// Regras de cada entrega (padrões em ⚙️ Ajustes, entrega-regras.js): quantas fotos o cliente escolhe sem pagar, o
// preço de cada foto a mais (ele paga no Pix ou no cartão na própria página), quantos dias fica no site se ele não
// baixar e quantos dias depois que ele baixou tudo. Com limite, as cópias de ver levam marca d'água (as baixadas não).
// O relatório (o que ele escolheu, comprou e baixou) fica guardado no aluno para sempre, mesmo depois de apagadas.
// Só o admin sobe, muda as regras, renova e apaga (site/publico/previas-api/entrega.php); a equipe vê o link e a
// senha (guardados no aluno, em "entregaSite") e manda pelo WhatsApp.
import { el, title, sheet, wa } from "./ui.js";
import * as U from "./util.js";
import { confirmar } from "./confirmar.js";
import { API_SITE } from "./site-previas.js";
import { regrasDe, textoRegras, regrasParaSite, precisaMarca, conferirRegras } from "./entrega-regras.js";

export const linkFotos = codigo => "https://z7studio.com.br/fotos/?c=" + codigo;
export const dataBR = d => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
export const tamanho = b =>
  !b ? "0 MB" : b >= 1e9 ? (b / 1e9).toFixed(1).replace(".", ",") + " GB" : Math.max(1, Math.round(b / 1e6)) + " MB";
export const reais = v =>
  "R$ " +
  Number(v || 0)
    .toFixed(2)
    .replace(".", ",");
// a cópia para ver e a miniatura: o lado maior com no máximo "max" pixels, sem cortar a foto
export function escala(w, h, max) {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}
export const ehFoto = f => /^image\/(jpeg|png)$/.test(f.type) || /\.(jpe?g|png)$/i.test(f.name || "");
// o relatório enxuto que fica no aluno (vem do registro do site)
export function relatorioEnxuto(h) {
  if (!h) return null;
  return {
    escolhidas: h.escolhidas || [],
    escolheuEm: h.escolheuEm || "",
    compras: (h.compras || []).map(c => ({ fotos: c.fotos || [], valor: (c.valor || 0) / 100, forma: c.forma || "", em: c.em || "" })),
    baixadas: (h.baixadas || []).map(b => b.nome),
    baixouTudoEm: h.baixouTudoEm || "",
    recebidoEm: h.recebidoEm || "",
    apagadaEm: h.apagadaEm || "",
    acessos: h.acessos || 0
  };
}
// o que fica guardado no aluno (a equipe lê daqui, sem perguntar ao site)
export const guardado = (r, C) => ({
  codigo: r.codigo,
  senha: r.senha,
  expira: r.expira,
  fotos: (r.fotos || []).length,
  bytes: r.bytes || 0,
  regras: r.regras ? Object.assign({}, r.regras, { preco: (r.regras.preco || 0) / 100 }) : null,
  relatorio: relatorioEnxuto(r.relatorio),
  em: U.todayStr(),
  por: (C && C.me) || ""
});
// uma linha do que aconteceu: "Escolheu 25 · comprou 5 (R$ 50,00) · baixou 30 · recebeu em 16/12"
export function resumoRelatorio(rel) {
  if (!rel) return "";
  const p = [];
  if (rel.escolhidas && rel.escolhidas.length) p.push(`escolheu ${rel.escolhidas.length}`);
  const comp = (rel.compras || []).reduce((a, c) => [a[0] + c.fotos.length, a[1] + c.valor], [0, 0]);
  if (comp[0]) p.push(`comprou ${comp[0]} a mais (${reais(comp[1])})`);
  if (rel.baixadas && rel.baixadas.length) p.push(`baixou ${rel.baixadas.length}`);
  if (rel.recebidoEm) p.push(`confirmou que recebeu em ${dataBR(rel.recebidoEm)}`);
  else if (rel.baixouTudoEm) p.push(`baixou tudo em ${dataBR(rel.baixouTudoEm)}`);
  if (rel.apagadaEm) p.push(`saiu do site em ${dataBR(rel.apagadaEm)}`);
  return p.length ? p.join(" · ").replace(/^./, x => x.toUpperCase()) : "";
}
export function msgEntrega({ nome, deQue, codigo, senha, expira, regras }) {
  const n = U.first(title(nome || ""));
  const r = regras || {};
  const escolha =
    r.incluidas > 0
      ? `\nVocê escolhe as suas ${r.incluidas} fotos lá mesmo${r.preco ? ` (e, se quiser mais, cada uma sai ${reais(r.preco)})` : ""}.`
      : r.incluidas === 0 && r.preco
        ? `\nLá você escolhe as fotos que quer (${reais(r.preco)} cada, no Pix ou no cartão).`
        : "";
  return (
    `Oi${n ? ", " + n : ""}! Suas fotos${deQue ? " " + deQue : ""} estão prontas 🎉📸\n\n` +
    `Para ver e baixar: ${linkFotos(codigo)}\nSenha: ${senha}${escolha}\n\n` +
    `As fotos ficam no site até ${dataBR(expira)}. Baixe e guarde no celular ou no computador 😉`
  );
}
export function msgLembrete({ nome, codigo, expira }) {
  const n = U.first(title(nome || ""));
  return (
    `Oi${n ? ", " + n : ""}! Passando para lembrar: suas fotos ficam no site só até ${dataBR(expira)} ⏳\n\n` +
    `Baixe e guarde antes que elas saiam: ${linkFotos(codigo)}\n(a senha é a mesma que mandamos antes)`
  );
}

export async function api(C, campos, arquivos) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.append(k, String(v == null ? "" : v)));
  Object.entries(arquivos || {}).forEach(([k, [b, nome]]) => f.append(k, b, nome));
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + "/entrega.php", { method: "POST", body: f, headers: { Authorization: "Bearer " + t } });
  let j = {};
  try {
    j = await r.json();
  } catch (_) {}
  if (!r.ok) {
    const e = new Error(j.erro || "O site respondeu " + r.status + ". Tente de novo.");
    e.status = r.status;
    e.dados = j;
    throw e;
  }
  return j;
}

// a cópia de ver (1600 px) e a miniatura (600 px), feitas aqui no PC; com limite, levam marca d'água
async function copias(file, marca) {
  const bmp = await createImageBitmap(file);
  const fazer = max =>
    new Promise((ok, er) => {
      const [w, h] = escala(bmp.width, bmp.height, max);
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const g = cv.getContext("2d");
      g.drawImage(bmp, 0, 0, w, h);
      if (marca) {
        const t = Math.max(14, Math.round(Math.max(w, h) / 22));
        g.save();
        g.translate(w / 2, h / 2);
        g.rotate(-Math.PI / 6);
        g.font = `700 ${t}px sans-serif`;
        g.textAlign = "center";
        g.fillStyle = "rgba(255,255,255,0.38)";
        g.strokeStyle = "rgba(0,0,0,0.22)";
        g.lineWidth = Math.max(1, t / 18);
        const passo = t * 3.2,
          lim = Math.max(w, h);
        for (let y = -lim; y <= lim; y += passo)
          for (let x = -lim; x <= lim; x += t * 12) {
            const dx = x + ((y / passo) % 2 ? t * 6 : 0);
            g.fillText("Z7 STUDIO · PRÉVIA", dx, y);
            g.strokeText("Z7 STUDIO · PRÉVIA", dx, y);
          }
        g.restore();
      }
      cv.toBlob(b => (b ? ok(b) : er(new Error("Não consegui preparar a foto"))), "image/jpeg", 0.85);
    });
  const v = await fazer(1600);
  const t = await fazer(600);
  if (bmp.close) bmp.close();
  return { v, t };
}

// o relatório completo numa janela (para saber quais fotos mandar se o cliente pedir de novo)
export function abrirRelatorio(nome, rel) {
  sheet(
    "📄 Relatório da entrega",
    (p, close) => {
      p.append(el("p", "hint", title(nome || "")));
      const linhas = [];
      const bloco = (tit, itens) => {
        if (!itens || !itens.length) return;
        p.append(el("h3", "", tit));
        p.append(el("p", "entrega-nomes", itens.join(", ")));
        linhas.push(tit + ": " + itens.join(", "));
      };
      if (!rel) p.append(el("p", "", "O cliente ainda não abriu as fotos."));
      else {
        p.append(el("p", "", resumoRelatorio(rel) || "O cliente ainda não escolheu nem baixou."));
        bloco(`Escolhidas (incluídas)${rel.escolheuEm ? " em " + dataBR(rel.escolheuEm) : ""}`, rel.escolhidas);
        (rel.compras || []).forEach(c =>
          bloco(`Compradas em ${dataBR(c.em)} · ${reais(c.valor)} · ${c.forma === "pix" ? "Pix" : "cartão"}`, c.fotos)
        );
        bloco("Baixadas", rel.baixadas);
      }
      const a = el("div", "panel-actions");
      const cp = el("button", "btn", "📋 Copiar");
      cp.type = "button";
      cp.onclick = () =>
        navigator.clipboard
          .writeText(title(nome || "") + "\n" + linhas.join("\n"))
          .then(() => U.toast("Copiado"))
          .catch(() => U.toast("Não deu para copiar"));
      const f = el("button", "btn btn-primary", "Fechar");
      f.type = "button";
      f.onclick = close;
      a.append(cp, f);
      p.append(a);
    },
    { div: true }
  );
}

// alvo: { ref ("ensaios/ID"), nome, tel, deQue ("do ensaio"), tipo ("ensaio"|"pr"|"completo"|"paspatur"|"formatura"),
//         entrega (o entregaSite do aluno), gravar(patch) → Promise, aoMandar() (depois de abrir o WhatsApp),
//         origem: [[rótulo, texto], …] (de onde são as fotos e o que comprou), antes (entrega anterior) }
export function abrirEntregaSite(C, alvo) {
  let ent = alvo.entrega && alvo.entrega.codigo ? Object.assign({}, alvo.entrega) : null;
  let site = null; // o que o site respondeu (só o admin pergunta)
  let subindo = false;
  const regrasAtuais = () => (ent && ent.regras) || regrasDe(C.P, alvo.tipo || "ensaio");
  sheet(
    "🌐 Entrega das fotos pelo site",
    (p, close) => {
      p.classList.add("entrega-site");
      p.append(el("p", "hint", `${title(alvo.nome || "")} · fotos ${alvo.deQue || ""}`.trim()));
      // de onde são as fotos e o que o cliente comprou (para ter certeza do que está enviando)
      if (alvo.origem && alvo.origem.length) {
        const o = el("div", "entrega-origem");
        alvo.origem.forEach(([rot, txt]) => {
          if (!txt) return;
          const l = el("div", "");
          l.append(el("b", "", rot + ": "), document.createTextNode(txt));
          o.append(l);
        });
        p.append(o);
      }
      const corpo = el("div");
      const prog = el("div", "entrega-prog");
      const fim = el("div", "panel-actions");
      const fechar = el("button", "btn", "Fechar");
      fechar.type = "button";
      fechar.onclick = () => (subindo ? U.toast("Espere terminar de subir as fotos") : close());
      fim.append(fechar);
      p.append(corpo, prog, fim);
      const escolher = el("input");
      escolher.type = "file";
      escolher.multiple = true;
      escolher.accept = "image/jpeg,image/png";
      escolher.hidden = true;
      escolher.onchange = () => {
        const fs = Array.from(escolher.files || []);
        escolher.value = "";
        subir(fs);
      };
      p.append(escolher);
      let campos = null;

      async function gravar(r) {
        ent = guardado(r, C);
        await alvo.gravar({ entregaSite: ent });
      }
      async function atualizar() {
        if (!C.isAdmin || !ent) return;
        try {
          const r = await api(C, { acao: "ver", codigo: ent.codigo });
          site = r;
          const novo = guardado(r, C);
          if (
            JSON.stringify([novo.fotos, novo.expira, novo.relatorio, novo.regras]) !==
            JSON.stringify([ent.fotos, ent.expira, ent.relatorio, ent.regras])
          )
            await gravar(r);
        } catch (e) {
          if (e.status === 404) {
            // saiu do site: guarda o relatório final e deixa subir de novo
            const rel = relatorioEnxuto(e.dados && e.dados.relatorio);
            await alvo.gravar({
              entregaSite: null,
              entregaSiteAntes: rel ? { codigo: ent.codigo, relatorio: rel, em: U.todayStr() } : null
            });
            ent = null;
            U.toast("Essa entrega já saiu do site. O relatório ficou guardado.");
          } else U.toast(e.message);
        }
        desenhar();
      }
      // as regras (antes de subir: as que vão valer; depois: dá para mudar)
      function blocoRegras() {
        const r = regrasAtuais();
        const box = el("div", "entrega-regras");
        const campo = (rot, chave, valor, ph) => {
          const f = el("label", "field");
          const i = el("input");
          i.inputMode = chave === "preco" ? "decimal" : "numeric";
          i.value = valor;
          i.placeholder = ph;
          i.dataset.campo = chave;
          f.append(el("span", "", rot), i);
          box.append(f);
          return i;
        };
        campos = {
          incluidas: campo("Fotos incluídas", "incluidas", r.incluidas < 0 ? "" : String(r.incluidas), "todas"),
          preco: campo(
            "Preço de cada foto (R$)",
            "preco",
            r.preco === null || r.preco === undefined ? "" : String(r.preco).replace(".", ","),
            "sem preço"
          ),
          dias: campo("Dias no site (se não baixar)", "dias", String(r.dias), "15"),
          depois: campo("Dias depois de baixar", "depois", String(r.depois), "3")
        };
        return box;
      }
      function lerCampos() {
        const v = k => campos[k].value.trim();
        return {
          incluidas: v("incluidas") === "" ? -1 : Math.max(0, Math.round(Number(v("incluidas")) || 0)),
          preco: v("preco") === "" ? null : Math.max(0, Number(v("preco").replace(/\./g, "").replace(",", ".")) || 0),
          dias: Math.max(1, Math.min(120, Math.round(Number(v("dias")) || 15))),
          depois: Math.max(1, Math.min(60, Math.round(Number(v("depois")) || 3)))
        };
      }
      function desenhar() {
        corpo.textContent = "";
        if (!ent) {
          const antes = alvo.antes;
          if (antes && antes.relatorio)
            corpo.append(
              el("p", "hint", "Entrega anterior: " + (resumoRelatorio(antes.relatorio) || "sem movimento")),
              U.mkBtn("📄 Relatório anterior", "", () => abrirRelatorio(alvo.nome, antes.relatorio))
            );
          if (!C.isAdmin) return corpo.append(el("p", "hint", "As fotos ainda não subiram. Quem sobe é o Adriano ou a Luciana."));
          // (16/12/2026) o passo a passo na tela: o "enviar" é escolher as fotos (elas sobem sozinhas) e depois o WhatsApp
          const passos = el("ol", "entrega-passos");
          [
            "Confira as regras abaixo (quantas fotos estão incluídas, o preço de cada foto a mais e os dias).",
            "Toque em 📤 Escolher as fotos e enviar e marque as fotos tratadas, em alta (no computador, Ctrl+A marca todas da pasta).",
            "As fotos sobem sozinhas para o site. Espere a barra chegar ao fim, sem fechar a janela.",
            "Aparece o botão 📲 Mandar no WhatsApp: a mensagem já vai pronta com o link e a senha."
          ].forEach(t => passos.append(el("li", "", t)));
          corpo.append(el("b", "", "Como enviar"), passos);
          corpo.append(blocoRegras());
          corpo.append(U.mkBtn("📤 Escolher as fotos e enviar", "btn-primary", () => escolher.click()));
          return;
        }
        const info = el("div", "entrega-info");
        const link = el("a", "", linkFotos(ent.codigo));
        link.href = linkFotos(ent.codigo);
        link.target = "_blank";
        link.rel = "noopener";
        const vencida = ent.expira < U.todayStr();
        info.append(
          el("div", "entrega-linha", "Link: "),
          el("div", "entrega-senha", "Senha: " + ent.senha),
          el("div", "entrega-linha " + (vencida ? "late" : ""), (vencida ? "Saiu do site em " : "Fica no site até ") + dataBR(ent.expira)),
          el("div", "entrega-linha", `${ent.fotos} foto${ent.fotos === 1 ? "" : "s"} · ${tamanho(ent.bytes)}`),
          el("div", "entrega-linha", "📋 " + textoRegras(regrasAtuais()))
        );
        info.firstChild.append(link);
        const rel = ent.relatorio;
        info.append(
          el(
            "div",
            "entrega-linha",
            rel && rel.acessos
              ? `👀 Abriu ${rel.acessos} vez${rel.acessos > 1 ? "es" : ""}${resumoRelatorio(rel) ? " · " + resumoRelatorio(rel) : ""}`
              : "👀 O cliente ainda não abriu"
          )
        );
        corpo.append(info);
        const acoes = el("div", "actions");
        acoes.append(
          U.mkBtn("📲 Mandar no WhatsApp", "btn-primary", async () => {
            if (!ent.fotos && !(await confirmar("Sem fotos ainda", "Ainda não tem foto no site. Mandar o link assim mesmo?"))) return;
            const m = msgEntrega(Object.assign({ nome: alvo.nome, deQue: alvo.deQue }, ent, { regras: regrasAtuais() }));
            if (wa(alvo.tel, m, U.toast) && alvo.aoMandar) await alvo.aoMandar();
          }),
          U.mkBtn("📋 Copiar", "", async () => {
            try {
              await navigator.clipboard.writeText(
                msgEntrega(Object.assign({ nome: alvo.nome, deQue: alvo.deQue }, ent, { regras: regrasAtuais() }))
              );
              U.toast("Mensagem copiada");
            } catch (_) {
              U.toast("Não deu para copiar");
            }
          }),
          U.mkBtn("📄 Relatório", "", () => abrirRelatorio(alvo.nome, ent.relatorio))
        );
        if (C.isAdmin)
          acoes.append(
            U.mkBtn("➕ Mais fotos", "", () => escolher.click()),
            U.mkBtn("🔁 Mais prazo", "", async () => {
              try {
                const r = await api(C, { acao: "renovar", codigo: ent.codigo });
                site = r;
                await gravar(r);
                U.toast("Agora fica até " + dataBR(r.expira));
              } catch (e) {
                U.toast(e.message);
              }
              desenhar();
            }),
            U.mkBtn("🗑 Apagar", "btn-danger", async () => {
              if (
                !(await confirmar("Apagar a entrega?", "As fotos saem do site e o link para de funcionar. O relatório fica guardado.", {
                  perigo: true
                }))
              )
                return;
              let rel = ent.relatorio;
              try {
                await api(C, { acao: "apagar", codigo: ent.codigo });
                rel = relatorioEnxuto(await api(C, { acao: "historico", codigo: ent.codigo }).catch(() => null)) || rel;
              } catch (e) {
                if (e.status !== 404) return U.toast(e.message);
              }
              await alvo.gravar({ entregaSite: null, entregaSiteAntes: { codigo: ent.codigo, relatorio: rel || null, em: U.todayStr() } });
              alvo.antes = { relatorio: rel };
              ent = null;
              site = null;
              U.toast("Entrega apagada do site");
              desenhar();
            })
          );
        corpo.append(acoes);
        if (C.isAdmin) {
          const det = el("details", "entrega-det");
          det.append(el("summary", "", "⚙️ Regras desta entrega"), blocoRegras());
          det.append(
            U.mkBtn("💾 Salvar regras", "btn-ok", async () => {
              try {
                const conf = conferirRegras(lerCampos());
                if (!conf.ok) return U.toast("Sem preço: coloque o valor de cada foto (0 = grátis)");
                const r = await api(C, Object.assign({ acao: "regras", codigo: ent.codigo }, regrasParaSite(conf.regras)));
                site = r;
                await gravar(r);
                U.toast("Regras salvas");
              } catch (e) {
                U.toast(e.message);
              }
              desenhar();
            })
          );
          if (rel && rel.escolhidas && rel.escolhidas.length)
            det.append(
              U.mkBtn("↩️ Deixar escolher de novo", "", async () => {
                if (!(await confirmar("Escolher de novo?", "O cliente vai poder trocar as fotos incluídas que já escolheu."))) return;
                try {
                  const r = await api(C, { acao: "destravar", codigo: ent.codigo });
                  site = r;
                  await gravar(r);
                } catch (e) {
                  U.toast(e.message);
                }
                desenhar();
              })
            );
          corpo.append(det);
        }
        if (C.isAdmin && site && site.fotos.length) {
          const grade = el("div", "entrega-grade");
          site.fotos.forEach(f => {
            const c = el("figure");
            const im = el("img");
            im.loading = "lazy";
            im.alt = f.nome;
            im.title = f.nome;
            im.src = `${API_SITE}/fotos.php?c=${ent.codigo}&p=${site.passe}&f=${f.id}&v=t`;
            const x = el("button", "entrega-tirar", "✕");
            x.type = "button";
            x.title = "Tirar esta foto do site";
            x.setAttribute("aria-label", "Tirar " + f.nome);
            x.onclick = async () => {
              if (!(await confirmar("Tirar a foto?", `Tirar “${f.nome}” do site?`))) return;
              try {
                const r = await api(C, { acao: "tirar", codigo: ent.codigo, id: f.id });
                site = r;
                await gravar(r);
              } catch (e) {
                U.toast(e.message);
              }
              desenhar();
            };
            c.append(im, x);
            grade.append(c);
          });
          corpo.append(grade);
        }
      }
      async function subir(lista) {
        const fs = lista.filter(ehFoto);
        if (!fs.length) return U.toast("Escolha fotos JPG ou PNG");
        if (fs.length < lista.length) U.toast(`${lista.length - fs.length} arquivo(s) que não são foto ficaram de fora`);
        const conf = conferirRegras(ent ? regrasAtuais() : lerCampos());
        if (!conf.ok) {
          await confirmar(
            "Sem preço",
            "Estas fotos estão sem preço e nenhuma está incluída. Coloque o valor de cada foto antes de enviar (0 = manda grátis).",
            { sim: "Entendi", nao: "Fechar" }
          );
          return;
        }
        const regras = conf.regras;
        const marca = precisaMarca(regras);
        subindo = true;
        const barra = el("progress");
        barra.max = fs.length;
        barra.value = 0;
        const txt = el("p", "hint", "Preparando…");
        prog.textContent = "";
        prog.append(txt, barra, el("p", "hint", "Não feche esta janela até terminar."));
        const falhas = [];
        try {
          if (!ent) {
            const r = await api(
              C,
              Object.assign(
                {
                  acao: "criar",
                  ref: alvo.ref,
                  cliente: alvo.nome || "",
                  tel: alvo.tel || "",
                  tipo: alvo.deQue || "",
                  avaliacao: (C.P && C.P.linkAvaliacao) || ""
                },
                regrasParaSite(regras)
              )
            );
            await gravar(r);
          }
          let ultima = null;
          for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            txt.textContent = `Subindo ${i + 1} de ${fs.length} · ${f.name}`;
            let ok = false;
            for (let t = 0; t < 3 && !ok; t++) {
              try {
                const c = await copias(f, marca);
                ultima = await api(
                  C,
                  { acao: "foto", codigo: ent.codigo, nome: f.name },
                  { arquivo: [f, f.name], ver: [c.v, "ver.jpg"], mini: [c.t, "mini.jpg"] }
                );
                ok = true;
              } catch (e) {
                if (e.status === 413 || e.status === 415) break;
              }
            }
            if (!ok) falhas.push(f.name);
            barra.value = i + 1;
          }
          if (ultima) {
            site = ultima;
            await gravar(ultima);
          }
          prog.textContent = "";
          prog.append(
            el(
              "p",
              falhas.length ? "aviso-erro" : "hint",
              falhas.length
                ? `${fs.length - falhas.length} subiram. Não subiram (${falhas.length}): ${falhas.join(", ")}. Tente essas de novo.`
                : `${fs.length} foto${fs.length > 1 ? "s" : ""} no site ✅`
            )
          );
        } catch (e) {
          prog.textContent = "";
          prog.append(el("p", "aviso-erro", e.message));
        }
        subindo = false;
        desenhar();
      }
      desenhar();
      atualizar();
    },
    { div: true }
  );
}

// o botão que vai nos cards (Agenda, PR, Formatura): o admin sempre vê; a equipe, só quando já tem entrega
export function botaoEntregaSite(C, alvo) {
  if (!C.isAdmin && !(alvo.entrega && alvo.entrega.codigo)) return null;
  const tem = alvo.entrega && alvo.entrega.codigo;
  return U.mkBtn(tem ? "🌐 Fotos no site" : "🌐 Entregar pelo site", tem ? "" : "btn-azul", () => abrirEntregaSite(C, alvo));
}
