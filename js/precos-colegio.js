// Preço de cada colégio (PR, Paspatur e Formatura): os valores mudam muito de um trabalho para outro, então o
// Adriano cadastra na hora do trabalho daquele colégio. Fica em config/precosColegio:
// { colegios: { "2026|CHAVE DO COLEGIO": { escola, ano, pr: {lfPix, ...}, paspatur: {...}, formatura: {...}, em, por } } }
// Colégio sem preço = bloqueio: a equipe não manda mensagem com valor nem registra venda até o preço ser cadastrado.
import { el, sheet, field, title, clicavel } from "./ui.js";
import * as U from "./util.js";
import { temPreco } from "./contrato-colegio-regras.js";

// Linha de Frente e Repasse são precificados separados: o Repasse só depois da virada (o Adriano ajusta o preço lá).
// Parcelas: até 12x, só no cartão (Pix e dinheiro são à vista).
export const CAMPOS_SEG = {
  lf: [
    ["lfPix", "Pix (à vista)"],
    ["lfCartao", "Cartão"]
  ],
  rep: [
    ["kitPreco", "Preço cheio"],
    ["kitPromo", "Pix (à vista)"],
    ["kitCartao", "Cartão"],
    ["kitFinal", "Última oferta"]
  ]
};
export const PARCELAS_SEG = { lf: "lfParcelas", rep: "parcelas" };
export const CAMPOS_COLEGIO = [...CAMPOS_SEG.lf, ...CAMPOS_SEG.rep];
// código Pix e link de cartão dos Ajustes: só valem quando o valor do colégio é o mesmo dos Ajustes
const CODIGOS = [
  ["pixLF", "lfPix"],
  ["pixRep", "kitPromo"],
  ["pixFinal", "kitFinal"],
  ["linkCartaoLF", "lfCartao"],
  ["linkCartao", "kitCartao"],
  ["linkCartaoFinal", "kitFinal"]
];

let mapa = {};
let pronto = false;
let ouvindo = false;
const avisos = new Set();
export const aoMudarPrecos = f => avisos.add(f);
export function ouvirPrecosColegio(C) {
  if (ouvindo || !C || !C.FS) return;
  ouvindo = true;
  try {
    C.FS.onSnapshot(
      C.FS.doc(C.db, "config", "precosColegio"),
      s => {
        mapa = (s.exists() && s.data().colegios) || {};
        pronto = true;
        avisos.forEach(f => {
          try {
            f();
          } catch (_) {}
        });
      },
      () => (pronto = true)
    );
  } catch (_) {
    pronto = true;
  }
}
// para os testes
export function usarPrecos(m) {
  mapa = m || {};
  pronto = true;
}

// o nome inteiro do colégio, com a unidade (Legacy Nilópolis e Legacy Nova Iguaçu têm preços diferentes)
export const chavePreco = (escola, ano) =>
  `${Number(ano) || ""}|${U.chave(escola)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()}`;
// tem preço da etapa (Linha de Frente ou Repasse)? sem etapa: qualquer valor
const temValor = (p, seg) => !!p && (CAMPOS_SEG[seg] || CAMPOS_COLEGIO).some(([k]) => Number(p[k]) > 0);
// preços do colégio para o tipo de venda e a etapa, ou null (sem preço)
export function precoDoColegio(escola, ano, tipo, seg) {
  const x = mapa[chavePreco(escola, ano)];
  const p = x && x[tipo];
  return temValor(p, seg) ? p : null;
}
// ainda carregando: não bloqueia (usa os Ajustes)
export const precosProntos = () => pronto;

// junta os Ajustes com o preço do colégio; sem preço do colégio, os valores ficam zerados e marca semPrecoColegio
export function comPrecoDoColegio(base, it, tipo, seg) {
  if (!it || !pronto) return base;
  const p = precoDoColegio(it.escola, it.ano, tipo, seg);
  const zerados = Object.fromEntries(CAMPOS_COLEGIO.map(([k]) => [k, 0]));
  if (!p) {
    const out = Object.assign({}, base, zerados, { semPrecoColegio: true });
    CODIGOS.forEach(([c]) => delete out[c]);
    return out;
  }
  const out = Object.assign({}, base, zerados);
  CAMPOS_COLEGIO.forEach(([k]) => Number(p[k]) > 0 && (out[k] = Number(p[k])));
  Object.values(PARCELAS_SEG).forEach(k => Number(p[k]) > 0 && (out[k] = Number(p[k])));
  CODIGOS.forEach(([c, v]) => Number(base[v]) !== Number(out[v]) && delete out[c]);
  return out;
}

// aviso vermelho com o botão de cadastrar (só o admin cadastra)
const NOME_SEG = { lf: "Linha de Frente", rep: "Repasse" };
export function avisoSemPreco(C, it, tipo, nomeTipo, seg) {
  const box = el("div", "sem-preco");
  box.append(
    el("b", null, `🚫 ${title(it.escola || "Colégio")} ${it.ano || ""} está sem preço (${nomeTipo}${seg ? " · " + NOME_SEG[seg] : ""})`),
    el(
      "small",
      null,
      C.isAdmin
        ? "Cadastre o preço deste colégio para liberar as mensagens com valor e o registro de venda."
        : "As mensagens com valor e o registro de venda ficam bloqueados até o Adriano cadastrar o preço deste colégio."
    )
  );
  if (C.isAdmin)
    box.append(
      U.mkBtn("💲 Cadastrar preço do colégio", "btn-sm btn-primary", () => abrirPrecoColegio(C, it.escola, it.ano, tipo, nomeTipo, seg))
    );
  return box;
}

// janela de preço do colégio (admin): os valores da etapa (Linha de Frente ou Repasse) e as parcelas no cartão
export function abrirPrecoColegio(C, escola, ano, tipo, nomeTipo, seg, aoSalvar) {
  if (!C.isAdmin) return U.toast("Só o Adriano cadastra o preço do colégio.");
  const k = chavePreco(escola, ano);
  const atual = (mapa[k] && mapa[k][tipo]) || {};
  const sg = CAMPOS_SEG[seg] ? seg : "lf";
  sheet(`💲 Preço · ${nomeTipo} · ${NOME_SEG[sg]}`, (p, close) => {
    p.append(
      el(
        "p",
        "hint",
        `${title(escola)} · ${ano || ""}. Vale só para este colégio, este ano e ${sg === "lf" ? "a Linha de Frente (o Repasse você precifica de novo depois da virada)" : "o Repasse"}.`
      )
    );
    const grade = el("div", "row2");
    const ins = CAMPOS_SEG[sg].map(([c, rot]) => {
      const i = el("input");
      i.inputMode = "decimal";
      i.placeholder = "0,00";
      i.value = Number(atual[c]) ? String(atual[c]).replace(".", ",") : "";
      grade.append(field(rot + " (R$)", i));
      return [c, i];
    });
    // parcelas sem juros no cartão (com juros o link vai até 12x); Pix e dinheiro são à vista
    const kp = PARCELAS_SEG[sg];
    const parc = el("select");
    for (let n = 1; n <= 12; n++) {
      const o = el("option", null, n === 1 ? "Só com juros (até 12x)" : n === 12 ? "12x sem juros" : `${n}x sem juros (com juros até 12x)`);
      o.value = String(n);
      parc.append(o);
    }
    parc.value = String(Number(atual[kp]) || 1);
    grade.append(field("Parcelas sem juros no cartão", parc));
    const err = el("p", "err");
    err.hidden = true;
    const salvar = U.mkBtn("Salvar preço", "btn-primary", async () => {
      const vals = Object.fromEntries(ins.map(([c, i]) => [c, Number(String(i.value).replace(/\./g, "").replace(",", ".")) || 0]));
      if (!temValor(vals, sg)) {
        err.textContent = "Coloque pelo menos um valor.";
        err.hidden = false;
        return;
      }
      vals[kp] = Number(parc.value) || 1;
      try {
        await C.FS.setDoc(
          C.FS.doc(C.db, "config", "precosColegio"),
          {
            colegios: {
              [k]: { escola: String(escola || ""), ano: Number(ano) || null, [tipo]: vals, em: new Date().toISOString(), por: C.me || "" }
            }
          },
          { merge: true }
        );
        U.toast("Preço do colégio salvo ✅");
        close();
        if (aoSalvar) aoSalvar();
      } catch (e) {
        C.handleErr(e);
      }
    });
    const a = el("div", "actions");
    a.append(salvar, U.mkBtn("Cancelar", "", close));
    p.append(grade, err, a);
  });
}

// mensagem com "[valor do kit]" (colégio sem preço) não sai: o botão fica travado com o aviso
export function travarMensagensSemValor(root) {
  const travar = () =>
    root.querySelectorAll('a[href*="wa.me"]').forEach(a => {
      let t = "";
      try {
        t = decodeURIComponent(a.href);
      } catch (_) {
        t = a.href;
      }
      if (!/\[valor/i.test(t)) return;
      a.removeAttribute("href");
      a.classList.add("travado");
      a.title = "Colégio sem preço: o Adriano precisa cadastrar o preço deste colégio";
      a.onclick = ev => {
        ev.preventDefault();
        U.toast("🚫 Colégio sem preço: o Adriano precisa cadastrar o preço deste colégio.");
      };
    });
  travar();
  try {
    new MutationObserver(travar).observe(root, { childList: true, subtree: true });
  } catch (_) {}
}

// colégio sem preço (contrato sem valor nos itens): aviso vermelho no cartão do aluno
const precosLidos = new Map();
export async function avisoPrecoAluguel(C, a) {
  if (!a.instId || !a.ano || a.contratoZerado) return null;
  const id = `${a.instId}_${Number(a.ano)}`;
  if (!precosLidos.has(id))
    precosLidos.set(
      id,
      C.FS.getDoc(C.FS.doc(C.db, "contratosColegio", id))
        .then(s => (s.exists() ? s.data() : null))
        .catch(() => undefined)
    );
  const c = await precosLidos.get(id);
  if (c === undefined) return null;
  if (c && (c.quemPaga === "colegio" || temPreco(c))) return null;
  const box = el("div", "sem-preco");
  box.append(
    el("b", null, `🚫 ${title(a.instNome || "Colégio")} ${a.ano} está sem preço`),
    el(
      "small",
      null,
      C.isAdmin ? "Coloque o preço de cada item no Contrato do colégio." : "Os pagamentos ficam bloqueados até o Adriano colocar o preço."
    )
  );
  if (C.isAdmin)
    box.append(
      U.mkBtn("📄 Abrir o contrato", "btn-sm btn-primary", () =>
        import("./contrato-colegio.js")
          .then(m => m.abrirContrato(C, { id: a.instId, nome: a.instNome }, Number(a.ano)))
          .then(() => precosLidos.delete(id))
          .catch(e => C.handleErr(e))
      )
    );
  return box;
}

// (20/11/2026) Formatura → "💰 Tabela de preço": a situação de preço de cada colégio, com a data e quem
// cadastrou. O colégio escolhido na lista vem primeiro (e, sem preço, com o botão de cadastrar).
const VALORES = [...CAMPOS_SEG.lf.map(([k, r]) => [k, r, "lf"]), ...CAMPOS_SEG.rep.map(([k, r]) => [k, r, "rep"])];
const real = v => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
// os valores de um tipo de venda, por etapa (só os preenchidos), ou "" se não tem
export function textoPreco(p) {
  if (!p) return "";
  return ["lf", "rep"]
    .map(sg => {
      const vs = VALORES.filter(([k, , s]) => s === sg && Number(p[k]) > 0).map(([k, r]) => `${r.replace(" (à vista)", "")} ${real(p[k])}`);
      const parc = Number(p[PARCELAS_SEG[sg]]) > 1 ? ` · ${p[PARCELAS_SEG[sg]]}x sem juros` : "";
      return vs.length ? `${NOME_SEG[sg]}: ${vs.join(" · ")}${parc}` : "";
    })
    .filter(Boolean)
    .join(" | ");
}
export function abrirTabelaPrecos(C, escolhido) {
  const lista = Object.entries(mapa)
    .map(([k, x]) => Object.assign({ k }, x))
    .sort((a, b) => (Number(b.ano) || 0) - (Number(a.ano) || 0) || String(a.escola).localeCompare(String(b.escola)));
  const kEsc = escolhido && escolhido.escola ? chavePreco(escolhido.escola, escolhido.ano) : "";
  let fecharTabela = () => {};
  sheet(
    "💰 Tabela de preço dos colégios",
    (p, close) => {
      fecharTabela = close;
      p.append(el("p", "hint", "O preço de cada colégio, com a data e quem cadastrou. Colégio sem preço fica bloqueado para vender."));
      const box = el("div", "eb-datas");
      const linha = (x, atual) => {
        const l = el("div", "eb-data" + (atual ? " atual" : ""));
        const dt = el("div", "eb-dia");
        dt.append(el("b", null, x.em ? U.fmtDate(String(x.em).slice(0, 10)) : "—"), el("small", null, x.ano ? String(x.ano) : ""));
        const tx = el("div", "eb-txt");
        tx.append(el("span", null, title(x.escola || "Colégio")));
        // (15/12/2026) o PR (os 3 kits) tem uma tabela só para todos os colégios: aqui fica só a Formatura
        [["formatura", "Formatura"]].forEach(([t, nome]) => {
          const s = textoPreco(x[t]);
          const it = el("small", s ? null : "wait", `${nome}: ${s || "sem preço"}`);
          tx.append(it);
          // (25/11/2026) tocar na linha abre o campo certo: o preço deste colégio, deste tipo (Linha de Frente);
          // com a Linha de Frente já feita, o "+ Repasse" ao lado abre o do Repasse
          if (!C.isAdmin) return;
          const reabrir = () => setTimeout(() => abrirTabelaPrecos(C, { escola: x.escola, ano: x.ano }), 400);
          const abrir = sg => {
            fecharTabela();
            abrirPrecoColegio(C, x.escola, x.ano, t, nome, sg, reabrir);
          };
          clicavel(it, () => abrir("lf"), s ? `Mudar o preço de ${nome}` : `Cadastrar o preço de ${nome}`);
          if (!s) it.append(" · ", el("u", null, "cadastrar"));
          else if (!/Repasse/.test(s)) {
            const rep = el("u", null, "+ Repasse");
            rep.onclick = e => {
              e.stopPropagation();
              abrir("rep");
            };
            it.append(" · ", rep);
          }
        });
        if (x.por) tx.append(el("small", null, "Cadastrado por " + title(x.por)));
        l.append(dt, tx);
        return l;
      };
      if (kEsc) {
        const x = lista.find(y => y.k === kEsc);
        if (x) box.append(linha(x, true));
        else {
          const l = linha({ escola: escolhido.escola, ano: escolhido.ano }, true);
          if (C.isAdmin)
            l.append(
              U.mkBtn("💲 Cadastrar", "btn-sm btn-primary", () =>
                abrirPrecoColegio(
                  C,
                  escolhido.escola,
                  escolhido.ano,
                  escolhido.tipo || "formatura",
                  escolhido.nomeTipo || "Formatura",
                  escolhido.seg || "lf"
                )
              )
            );
          box.append(l);
        }
      }
      lista.filter(x => x.k !== kEsc).forEach(x => box.append(linha(x)));
      if (!lista.length && !kEsc) box.append(el("p", "hint", "Nenhum colégio com preço ainda."));
      p.append(box);
    },
    { div: true, wide: true }
  );
}

// (15/12/2026) PR → "💰 Tabela de preço": os 3 kits (a mesma tabela para todos os colégios). Só o admin muda, em
// ⚙️ Ajustes → PR · Kits.
export async function abrirTabelaKits(C) {
  const { KITS, NOME_KIT, ICONE_KIT, ITENS_KIT, tabelaKits, parcelaTxt } = await import("./kits.js");
  const t = tabelaKits(C.P);
  sheet(
    "💰 Tabela de preço · PR",
    (p, close) => {
      p.append(el("p", "hint", "PR e Paspatur são uma venda só: a família recebe as 3 opções juntas. Vale para todos os colégios."));
      const box = el("div", "kits-resumo");
      KITS.forEach(k => {
        const c = el("div", "kit-resumo" + (k === "completo" ? " destaque" : ""));
        c.append(
          el("b", null, `${ICONE_KIT[k]} ${NOME_KIT[k]}`),
          el("span", "kit-pix", `${real(t[k].pix)} no Pix`),
          el("small", null, `ou ${parcelaTxt(C.P, k)} no cartão`),
          el("small", "kit-itens", ITENS_KIT[k].join(" · ")),
          el(
            "small",
            t[k].freteGratis ? "kit-frete-ok" : "kit-frete-nao",
            t[k].freteGratis ? "📦 Entrega grátis pelos Correios (RJ)" : "📦 Frete à parte (no colégio é grátis)"
          )
        );
        box.append(c);
      });
      p.append(box);
      const acoes = el("div", "actions");
      if (C.isAdmin)
        acoes.append(
          U.mkBtn("⚙️ Mudar os preços", "btn-primary", () => {
            close();
            const b = document.getElementById("btnPrices");
            if (b) b.click();
          })
        );
      acoes.append(U.mkBtn("Fechar", "", close));
      p.append(acoes);
    },
    { div: true }
  );
}
