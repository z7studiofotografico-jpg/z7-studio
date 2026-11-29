// Ajustes (⚙️): preços e textos das mensagens, comissões, feriados extras, notificações e, para o admin,
// os erros do app e o "Ver o app como a equipe". Só o administrador grava.
import * as FS from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { collection, doc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { COMISSAO_PADRAO, FORMAS, taxa } from "./regras.js";
import { ITENS_PACOTE } from "./contrato-colegio-regras.js";
import { formatarCampos } from "./ui.js";
import { num, toast } from "./util.js";
import { definirExtras as feriadosExtras, feriadosEntre } from "./feriados.js";
import { EMPRESA_PADRAO, FRENTES, fmtTel, conferirNumeros, numerosDosOutros } from "./numeros.js";
import { secaoMeusNumeros } from "./numeros-tela.js";
import { secaoNesteCelular } from "./numeros-celular.js";
const $ = id => document.getElementById(id);
// ctx = o mesmo do app (P, isAdmin, db, handleErr); o = { sair(), renderPushState(), verComo() }
export function ligarAjustes(ctx, o) {
  const db = ctx.db;
  // Campos de Ajustes: [id do campo, chave em config/app, tipo, padrão]. Um campo novo = uma linha aqui.
  const AJUSTES = [
    ["pInd", "individual", "reais"],
    ["pSinal", "sinal", "reais"],
    ["pG36", "g36", "reais"],
    ["pG7", "g7", "reais"],
    ["pFotos", "fotos", "int", 30],
    ["pPrazo", "prazo", "int", 15],
    ["pLfLote", "lfAvisoDia", "int", 25],
    ["pLfParc", "lfParcelas", "int"],
    ["pLfPix", "lfPix", "reais"],
    ["pLfCartao", "lfCartao", "reais"],
    ["pKit", "kitPreco", "reais"],
    ["pKitPromo", "kitPromo", "reais"],
    ["pKitCartao", "kitCartao", "reais"],
    ["pKitFinal", "kitFinal", "reais"],
    ["pLote", "avisoDia", "int", 20],
    ["pParc", "parcelas", "int"],
    ["pLfNum", "lfNumero", "texto"],
    ["pFunilNum", "funilNumero", "texto"],
    ["pCobNum", "cobrancaNumero", "texto"],
    ["pRepNum", "repNumero", "texto"],
    ["pEntrega", "entrega", "texto"],
    ["pPix", "pix", "texto"],
    ["pAval", "linkAvaliacao", "texto"],
    ["pFeriados", "feriadosExtras", "texto"],
    ["pDrive", "drivePrevias", "texto"],
    ["pDriveChave", "driveChave", "texto"],
    ["pDriveCliente", "driveCliente", "texto"],
    ["pDriveLeitura", "driveLeitura", "texto"],
    ["pWaApp", "waAppId", "texto"],
    ["pWaConfig", "waConfigId", "texto"],
    ["pWaBloqueio", "waBloqueio", "texto"],
    ["pEstoque", "estoqueLigado", "texto"] // 11/11/2026: desligado até começar a usar (o ano que vem)
  ];
  // Preços do Paspatur (Etapa 4): config/app → paspatur = { lfPix, lfCartao, kitPreco, kitPromo, kitCartao, kitFinal }
  const PASPATUR = [
    ["pPasLfPix", "lfPix"],
    ["pPasLfCartao", "lfCartao"],
    ["pPasKit", "kitPreco"],
    ["pPasKitPromo", "kitPromo"],
    ["pPasKitCartao", "kitCartao"],
    ["pPasKitFinal", "kitFinal"]
  ];
  // Preços da Formatura (Linha de Frente e Repasse, Etapa 5): config/app → formatura = { mesmos campos }
  const FORMATURA = PASPATUR.map(([id, k]) => [id.replace("pPas", "pFor"), k]);
  // Ajustes (só admin): os últimos erros do app registrados pelos aparelhos (defeitos, não falta de internet)
  async function mostrarErros() {
    try {
      const s = await FS.getDocs(FS.query(collection(db, "erros"), FS.orderBy("em", "desc"), FS.limit(15)));
      $("pErros").hidden = !s.size;
      $("pErros").querySelector("summary").textContent = `⚠️ Erros do app (${s.size}${s.size === 15 ? "+" : ""})`;
      const box = $("pErrosLista");
      box.innerHTML = "";
      s.docs.forEach(d => {
        const x = d.data(),
          p = document.createElement("p");
        p.textContent = `${String(x.em || "")
          .slice(0, 16)
          .replace("T", " ")} · ${x.email} · ${x.tela || x.onde}: ${x.msg}`;
        box.append(p);
      });
      $("pErrosLimpar").onclick = async () => {
        $("pErrosLimpar").disabled = true;
        try {
          await Promise.all(s.docs.map(d => FS.deleteDoc(d.ref)));
          mostrarErros();
        } catch (e) {
          console.warn("[Z7] limpar erros", e);
        } finally {
          $("pErrosLimpar").disabled = false;
        }
      };
    } catch (e) {
      console.warn("[Z7] erros", e);
    }
  }
  const lerAjuste = { reais: v => num(v), int: v => parseInt(String(v).replace(/\D/g, ""), 10) || 0, texto: v => String(v || "").trim() };
  $("btnPrices").onclick = () => {
    AJUSTES.forEach(([id, k]) => {
      $(id).value = ctx.P[k] || (EMPRESA_PADRAO[k] ? fmtTel(EMPRESA_PADRAO[k]) : "");
      $(id).disabled = !ctx.isAdmin;
    });
    $("pEquipes").value = String(ctx.P.equipesDia || 1);
    PASPATUR.forEach(([id, k]) => ($(id).value = (ctx.P.paspatur || {})[k] || ""));
    FORMATURA.forEach(([id, k]) => ($(id).value = (ctx.P.formatura || {})[k] || ""));
    feriadosExtras(ctx.P.feriadosExtras);
    listarFeriados();
    montarComissao();
    formatarCampos($("sheetPrices"));
    $("pEquipes").disabled = !ctx.isAdmin;
    document.querySelectorAll("#comTab input").forEach(i => {
      i.disabled = !ctx.isAdmin;
    });
    $("pSave").hidden = !ctx.isAdmin;
    $("pricesHint").textContent = ctx.isAdmin
      ? "Os valores entram automaticamente nas mensagens prontas."
      : "Só administradores mudam os preços.";
    o.renderPushState();
    if (ctx.isAdmin) mostrarErros();
    $("pVerComo").hidden = !ctx.isAdmin;
    $("pBackup").hidden = !ctx.isAdmin;
    $("pHistorico").hidden = !ctx.isAdmin;
    import("./trava.js").then(m => ($("pTravar").hidden = !m.travaLigada())).catch(() => {});
    // link e chave do Drive: a equipe nem vê os campos (só o Adriano)
    ["pDrive", "pDriveChave", "pDriveCliente", "pWaApp", "pWaConfig", "pWaBloqueio"].forEach(id => {
      const f = $(id).closest(".field");
      if (f) f.hidden = !ctx.isAdmin;
    });
    $("pAjuda").hidden = !ctx.isAdmin;
    $("pLimpar").hidden = !ctx.isAdmin;
    secaoMeusNumeros(ctx, $("pMeusNum"));
    secaoNesteCelular(ctx, $("pNesteCel"));
    $("sheetPrices").hidden = false;
  };
  // Tabela de comissão: PR e Formatura × forma de pagamento
  const COM_FORMAS = FORMAS,
    COM_PADRAO = COMISSAO_PADRAO;
  // Lista em Ajustes: todos os feriados deste ano e do próximo (nacionais, Carnaval, RJ, Nilópolis e os de "Outros feriados")
  function listarFeriados() {
    const box = $("pFerDias");
    box.textContent = "";
    const y = new Date().getFullYear(),
      SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    [y, y + 1].forEach(ano => {
      const h = document.createElement("b");
      h.textContent = String(ano);
      h.style.display = "block";
      h.style.marginTop = "8px";
      box.append(h);
      feriadosEntre(`${ano}-01-01`, `${ano}-12-31`).forEach(f => {
        const [a, m, d] = f.data.split("-");
        const l = document.createElement("div");
        l.textContent = `${d}/${m} (${SEM[new Date(+a, m - 1, +d).getDay()]}) · ${f.nome}`;
        box.append(l);
      });
    });
  }
  $("pFeriados").addEventListener("input", () => {
    feriadosExtras($("pFeriados").value);
    listarFeriados();
  });
  function montarComissao() {
    const t = $("comTab");
    t.innerHTML = "";
    const cfg = ctx.P.comissao || {};
    ["", "PR", "Álbum de formatura"].forEach(h => {
      const s = document.createElement("span");
      s.className = "th";
      s.textContent = h;
      t.appendChild(s);
    });
    COM_FORMAS.forEach(f => {
      const s = document.createElement("span");
      s.textContent = f;
      t.appendChild(s);
      ["pr", "form"].forEach(l => {
        const i = document.createElement("input");
        i.inputMode = "decimal";
        i.dataset.pct = "1";
        i.dataset.l = l;
        i.dataset.f = f;
        i.setAttribute("aria-label", `Comissão ${l === "pr" ? "PR" : "Álbum de formatura"} no ${f}`);
        const v = cfg[l] && cfg[l][f];
        i.value = String(v != null && v !== "" ? v : COM_PADRAO[l][f]).replace(".", ",");
        t.appendChild(i);
      });
    });
    const s = document.createElement("span");
    s.textContent = "🎓 Adesão · Kit 01 (por parcela paga)";
    s.style.gridColumn = "1 / 3";
    t.appendChild(s);
    const ic = document.createElement("input");
    ic.inputMode = "decimal";
    ic.dataset.pct = "1";
    ic.id = "comAdesao";
    ic.setAttribute("aria-label", "Comissão da adesão (Kit 01)");
    ic.value = String(taxa({ comissao: cfg }, "adesao")).replace(".", ",");
    t.appendChild(ic);
    // (29/11/2026) boleto da venda antecipada (contrato com o colégio): taxa própria; o "Boleto" da tabela acima é o da
    // venda posterior (depois das fotos)
    const sa = document.createElement("span");
    sa.textContent = "🎓 Álbum · boleto da venda antecipada";
    sa.style.gridColumn = "1 / 3";
    t.appendChild(sa);
    const ia = document.createElement("input");
    ia.inputMode = "decimal";
    ia.dataset.pct = "1";
    ia.id = "comFormAnt";
    ia.setAttribute("aria-label", "Comissão do álbum no boleto da venda antecipada");
    ia.value = String(taxa({ comissao: cfg }, "form", "Boleto antecipada")).replace(".", ",");
    t.appendChild(ia);
    // Contrato do colégio: porcentagem de cada item, sobre cada pagamento conferido (dividido pelos itens do pacote)
    ITENS_PACOTE.forEach(([k, n]) => {
      const sp = document.createElement("span");
      sp.textContent = "📄 Contrato do colégio · " + n;
      sp.style.gridColumn = "1 / 3";
      t.appendChild(sp);
      const i = document.createElement("input");
      i.inputMode = "decimal";
      i.dataset.pct = "1";
      i.dataset.item = k;
      i.setAttribute("aria-label", "Comissão do contrato do colégio · " + n);
      i.value = String(taxa({ comissao: cfg }, "contrato", k)).replace(".", ",");
      t.appendChild(i);
    });
    // (29/11/2026) o saldo de comissão a pagar conta a partir desta data (antes dela já foi pago por fora)
    const sp = document.createElement("span");
    sp.textContent = "Saldo de comissão conta a partir de";
    sp.style.gridColumn = "1 / 3";
    t.appendChild(sp);
    const d = document.createElement("input");
    d.type = "date";
    d.id = "comDesde";
    d.setAttribute("aria-label", "Saldo de comissão conta a partir de");
    d.value = ctx.P.comissaoDesde || "";
    t.appendChild(d);
  }
  function lerComissao() {
    const o = { pr: {}, form: {} };
    document.querySelectorAll("#comTab input[data-l]").forEach(i => {
      o[i.dataset.l][i.dataset.f] = num(i.value);
    });
    o.adesao = num($("comAdesao").value);
    if ($("comFormAnt")) o.form["Boleto antecipada"] = num($("comFormAnt").value);
    o.contrato = {};
    document.querySelectorAll("#comTab input[data-item]").forEach(i => (o.contrato[i.dataset.item] = num(i.value)));
    return o;
  }
  $("pCancel").onclick = () => {
    $("sheetPrices").hidden = true;
  };
  $("pSair").onclick = async () => {
    $("sheetPrices").hidden = true;
    // (19/11/2026) no celular, "Sair da conta" só trava o app: para voltar, a digital (ou a senha).
    // Sair de vez (pedir e-mail e senha) fica na própria tela da trava.
    const t = await import("./trava.js").catch(() => null);
    if (t && t.travaLigada()) return t.travarAgora();
    await o.sair();
  };
  $("formPrices").addEventListener("submit", async e => {
    e.preventDefault();
    if (!ctx.isAdmin) return;
    const body = Object.fromEntries(AJUSTES.map(([id, k, t, padrao]) => [k, lerAjuste[t]($(id).value) || padrao || lerAjuste[t]("")]));
    Object.assign(body, {
      equipesDia: Number($("pEquipes").value) || 1,
      comissao: lerComissao(),
      comissaoDesde: ($("comDesde") && $("comDesde").value) || "",
      paspatur: Object.fromEntries(PASPATUR.map(([id, k]) => [k, lerAjuste.reais($(id).value)])),
      formatura: Object.fromEntries(FORMATURA.map(([id, k]) => [k, lerAjuste.reais($(id).value)]))
    });
    // WhatsApp da empresa: número válido e que não seja o de trabalho de alguém da equipe (cada um com o seu)
    const outros = numerosDosOutros(ctx.usuarios, ctx.email, true);
    for (const f of Object.values(FRENTES)) {
      if (!body[f.chave]) continue;
      const c = conferirNumeros([body[f.chave]], {}, outros, true);
      if (c.erro) return toast(`WhatsApp da empresa · ${f.nome}: ${c.erro}`);
    }
    try {
      await setDoc(doc(db, "config", "app"), body, { merge: true });
      $("sheetPrices").hidden = true;
      toast("Preços salvos");
    } catch (err) {
      ctx.handleErr(err);
    }
  });
  $("pAjuda").onclick = () => import("./ajuda-vendas.js").then(m => m.editarRespostas(ctx, "pr")).catch(e => ctx.handleErr(e));
  $("pLimpar").onclick = () => import("./limpar-dados.js").then(m => m.abrirLimpeza(ctx)).catch(e => ctx.handleErr(e));
  $("pBackup").onclick = async () => {
    const t = $("pBackupTxt");
    t.hidden = false;
    $("pBackup").disabled = true;
    try {
      const m = await import("./backup.js");
      await m.baixarCopia(ctx, x => (t.textContent = x));
    } catch (e) {
      t.textContent = "Não foi possível fazer a cópia: " + ((e && e.message) || e);
    } finally {
      $("pBackup").disabled = false;
    }
  };
  $("pTravar").onclick = () => {
    $("sheetPrices").hidden = true;
    import("./trava.js").then(m => m.travarAgora());
  };
  $("pHistorico").onclick = () => import("./historico-alteracoes.js").then(m => m.abrirHistorico(ctx)).catch(e => ctx.handleErr(e));
  $("pVerComo").onclick = () => {
    $("sheetPrices").hidden = true;
    o.verComo();
  };
}
