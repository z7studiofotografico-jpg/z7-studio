// Tela das etapas da equipe (pr-fases.js): a barra ◀ etapa ▶ do aluno, as janelas que cada etapa pede
// (objeção, data de retorno, previsão da venda) e o botão de etapa com o número e a bolinha vermelha.
import { el, sheet, field, botoes, inp, inpReais } from "./ui.js";
import * as U from "./util.js";
import { lerReais } from "./regras.js";
import { FASES, OBJECOES, FORMAS_PREVISTAS, faseDe, nomeFase, patchFase, vizinhas, previsaoOk, atrasadoFase } from "./pr-fases.js";

// botão de etapa: "Retorno marcado (12)" com a bolinha vermelha em cima (quantos passaram da data)
export function chipFase(nome, c, ativo, abrir) {
  const b = el("button", "chip chip-fase", c ? `${nome} (${c.n})` : nome);
  b.type = "button";
  b.setAttribute("aria-pressed", String(!!ativo));
  if (c && c.atr) {
    const bo = el("span", "ativ-badge fase-badge", String(c.atr));
    bo.title = c.atr === 1 ? "1 passou do prazo" : `${c.atr} passaram do prazo`;
    b.append(bo);
  }
  b.onclick = abrir;
  return b;
}

// janela de cada etapa: devolve o "extra" a gravar (ou null se cancelou)
function pedirObjecao(it) {
  return new Promise(res => {
    let ok = false;
    sheet(
      "Negociando: qual a objeção?",
      (p, close) => {
        p.append(el("p", "hint", "O cliente respondeu. Marque o que ele disse, para o Adriano ver o motivo de cada um."));
        const s = el("select");
        s.required = true;
        s.append(new Option("Escolha…", ""));
        OBJECOES.forEach(o => s.append(new Option(o, o)));
        s.value = it.objecaoAtual || "";
        const obs = inp("", "Detalhe (opcional)", 200);
        p.append(field("Objeção", s), field("Detalhe", obs), botoes(close, "Salvar"));
        p.addEventListener("submit", ev => {
          ev.preventDefault();
          if (!s.value) return;
          ok = true;
          const ob = Array.isArray(it.objecoes) ? it.objecoes.slice() : [];
          if (ob[ob.length - 1] !== s.value) ob.push(s.value);
          res({ objecaoAtual: s.value, objecoes: ob.slice(-20), objecaoObs: obs.value.trim() });
          close();
        });
      },
      { onClose: () => !ok && res(null) }
    );
  });
}
function pedirPrevisao(it, kitPadrao, valorPadrao) {
  return new Promise(res => {
    let ok = false;
    const v0 = it.previsto || {};
    sheet(
      "Provável venda: o cliente disse SIM",
      (p, close) => {
        p.append(el("p", "hint", "Só entra aqui quem confirmou a compra. Preencha tudo: é o que o Adriano vai esperar receber."));
        const kit = inp(v0.kit || kitPadrao || "", "ex.: Kit PR, Paspatur, Kit 03", 80);
        kit.required = true;
        const valor = inpReais(v0.valor || valorPadrao || "");
        valor.required = true;
        const forma = el("select");
        forma.required = true;
        forma.append(new Option("Escolha…", ""));
        FORMAS_PREVISTAS.forEach(f => forma.append(new Option(f, f)));
        forma.value = v0.forma || "";
        const data = el("input");
        data.type = "date";
        data.required = true;
        data.min = U.todayStr();
        data.value = v0.data && v0.data >= U.todayStr() ? v0.data : U.addDays(1);
        const err = el("p", "wait");
        err.hidden = true;
        p.append(
          field("Kit escolhido", kit),
          field("Valor combinado", valor),
          field("Forma de pagamento", forma),
          field("Dia previsto para pagar", data),
          err,
          botoes(close, "Salvar")
        );
        p.addEventListener("submit", ev => {
          ev.preventDefault();
          const previsto = {
            kit: kit.value.trim(),
            valor: lerReais(valor.value),
            forma: forma.value,
            data: data.value,
            em: new Date().toISOString()
          };
          if (!previsaoOk(previsto)) {
            err.textContent = "Preencha o kit, o valor, a forma e o dia.";
            err.hidden = false;
            return;
          }
          ok = true;
          res({ previsto, followup: previsto.data });
          close();
        });
      },
      { onClose: () => !ok && res(null) }
    );
  });
}

// leva o aluno para a etapa k, pedindo o que ela exige. o = { salvar(patch, msg), retorno(abrirComPatch), kit, valor }
export async function irParaFase(C, it, k, o) {
  let extra = {};
  if (k === "negociando") extra = await pedirObjecao(it);
  else if (k === "interessados") extra = await pedirPrevisao(it, o.kit, o.valor);
  else if (k === "retorno") {
    const { abrirRetorno } = await import("./retorno.js");
    extra = await new Promise(res => {
      let feito = false;
      abrirRetorno(
        C,
        it,
        patch => {
          feito = true;
          res(Object.assign(patch, { followup: patch.retorno.data, atendendo: null }));
        },
        { venda: true, motivoObrigatorio: true, contatos: it.contatos || [], contato: o.contato, aoFechar: () => !feito && res(null) }
      );
    });
  }
  if (!extra) return false;
  const patch = patchFase(it, k, extra, U.todayStr());
  return o.salvar(patch, `Agora em ${nomeFase(k)}`);
}

// a barra do aluno: ◀ etapa anterior · [etapa atual] · próxima etapa ▶ (e a bolinha se passou do prazo)
export function barraFase(C, it, o) {
  const k = faseDe(it);
  if (!k) return null;
  const bar = el("div", "fase-barra");
  const [ant, prox] = vizinhas(k);
  const passo = el("div", "fase-passos");
  FASES.forEach(([f, n]) => {
    const s = el("span", "fase-passo" + (f === k ? " atual" : ""), n);
    passo.append(s);
  });
  const linha = el("div", "fase-linha");
  if (ant) linha.append(U.mkBtn("◀ " + nomeFase(ant), "btn-sm", () => irParaFase(C, it, ant, o)));
  const atual = el("b", "fase-atual", nomeFase(k));
  if (atrasadoFase(it, U.todayStr())) atual.append(el("span", "fase-ponto", " ●"));
  linha.append(atual);
  if (prox) linha.append(U.mkBtn(nomeFase(prox) + " ▶", "btn-sm btn-primary", () => irParaFase(C, it, prox, o)));
  bar.append(passo, linha);
  return bar;
}
