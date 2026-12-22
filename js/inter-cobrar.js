// 💠 Pix e 📄 Boleto do Banco Inter NA HORA (03/12/2026), para qualquer venda do app: PR, Paspatur, Formatura
// (Linha de Frente e Repasse), Venda Antecipada, sinal do ensaio e aluguel de becas.
// O site (previas-api/inter.php) gera no Inter em segundos; o robô do GitHub dá a baixa quando a família paga.
// Pix: sai sem CPF. Boleto: o banco exige o CPF de quem paga e o CEP (o do aluno; sem ele, o do colégio).
import { API_SITE } from "./site-previas.js";
import { cpfValido, soDigitos, textoPagarInter } from "./inter-regras.js";
import { lerCep, mostrarCep, buscarCep } from "./cep.js";
import { noComputador, abrirWhatsAppWeb } from "./enviar-computador.js";
import { el, sheet, title, field, inp } from "./ui.js";
import { brl } from "./regras.js";
import * as U from "./util.js";

const primeiro = s => U.first(title(s || ""));

function abrirZap(tel, texto) {
  const d = String(tel || "").replace(/\D/g, "");
  if (!d) return U.toast("Sem WhatsApp cadastrado. A mensagem foi copiada.");
  if (noComputador()) abrirWhatsAppWeb(d, texto);
  else window.open(`https://wa.me/${d.length <= 11 ? "55" + d : d}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
}
async function copiar(txt, msg) {
  try {
    await navigator.clipboard.writeText(txt);
    U.toast(msg || "Copiado ✅");
  } catch (_) {
    U.toast("Não consegui copiar. Segure o texto para copiar.");
  }
}

async function pedirAoSite(C, dados) {
  const fd = new FormData();
  Object.entries(dados).forEach(([k, v]) => v != null && v !== "" && fd.append(k, String(v)));
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + "/inter.php", { method: "POST", body: fd, headers: { Authorization: "Bearer " + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 202) throw new Error(j.erro || "O Inter não respondeu agora (" + r.status + "). Tente de novo.");
  return j;
}

// CPF e CEP de quem paga (só para o boleto). Devolve { cpf, endereco } ou null (fechou).
function pedirCpfCep(alvo) {
  return new Promise(res => {
    let feito = false;
    const e0 = alvo.endereco || {};
    sheet(
      "📄 Boleto · dados de quem paga",
      (fp, fechar) => {
        fp.append(el("p", "hint", "O banco só gera o boleto com o CPF de quem paga e o CEP."));
        const cpf = inp(alvo.cpf || "", "000.000.000-00", 14);
        cpf.inputMode = "numeric";
        const cep = inp(mostrarCep(e0.cep), "00000-000", 9);
        cep.inputMode = "numeric";
        const num = inp(e0.numero || "", "nº", 10);
        const r = el("div", "row3");
        r.append(field("CPF de quem paga", cpf), field("CEP", cep), field("Número", num));
        const info = el("p", "hint", alvo.cepColegio ? "Se a família não souber o CEP, deixe vazio: vai o CEP do colégio." : "");
        const err = el("p", "err");
        err.hidden = true;
        fp.append(r, info, err);
        let end = { rua: e0.rua || "", bairro: e0.bairro || "", cidade: e0.cidade || "", uf: e0.uf || "" };
        cep.addEventListener("change", async () => {
          const d = lerCep(cep.value);
          if (!d) return;
          cep.value = mostrarCep(d);
          try {
            const e = await buscarCep(d);
            if (e) {
              end = e;
              info.textContent = [e.rua, e.bairro, e.cidade].filter(Boolean).join(" · ");
            } else info.textContent = "CEP não encontrado. Confira.";
          } catch (_) {
            // sem internet: segue só com o CEP
          }
        });
        const act = el("div", "actions");
        const ok = el("button", "btn btn-primary", "📄 Gerar o boleto");
        ok.type = "submit";
        act.append(ok);
        fp.append(act);
        fp.addEventListener("submit", ev => {
          ev.preventDefault();
          if (!cpfValido(cpf.value)) {
            err.textContent = "Confira o CPF: os números não batem.";
            err.hidden = false;
            return;
          }
          const d = lerCep(cep.value);
          if (!d && !alvo.cepColegio) {
            err.textContent = "Coloque o CEP.";
            err.hidden = false;
            return;
          }
          feito = true;
          fechar();
          res({
            cpf: soDigitos(cpf.value),
            endereco: d ? Object.assign({}, end, { cep: d, numero: num.value.trim() }) : null
          });
        });
      },
      { onClose: () => !feito && res(null) }
    );
  });
}

// alvo = { col, id, n?, nome, tel, valor (reais), desc, oque (texto da mensagem), cpf?, endereco?, cepColegio? (endereço
//   do colégio com CEP), salvar?(patch) (grava CPF/endereço e a cobrança no documento, quando a pessoa pode) }
export async function cobrarInter(C, alvo0, tipo) {
  let alvo = alvo0;
  const valor = Number(alvo.valor) || 0;
  if (valor < 1) return U.toast("Sem valor para cobrar.");
  const pix = tipo === "pix";
  const pedido = {
    acao: tipo,
    col: alvo.col,
    id: alvo.id,
    n: alvo.n || "",
    q: alvo.q > 1 ? alvo.q : "",
    vs: (alvo.vs || []).join(","), // os vencimentos das parcelas pagas (a baixa acha as parcelas por eles)
    fora: alvo.fora ? 1 : "", // um mês fora da ordem: é outra cobrança, mesmo com o mesmo valor
    venc: alvo.venc || "",
    valor: Math.round(valor * 100),
    desc: alvo.desc || "Z7 Studio"
  };
  if (!pix) {
    // o endereço do colégio (para quem não passar o CEP) pode vir de uma busca
    if (typeof alvo.cepColegio === "function") alvo = Object.assign({}, alvo, { cepColegio: await alvo.cepColegio().catch(() => null) });
    let cpf = soDigitos(alvo.cpf),
      endereco = alvo.endereco && lerCep(alvo.endereco.cep) ? alvo.endereco : null;
    if (!cpfValido(cpf) || !endereco) {
      const d = await pedirCpfCep(Object.assign({}, alvo, { endereco: endereco || alvo.endereco }));
      if (!d) return;
      cpf = d.cpf;
      endereco = d.endereco;
      if (alvo.salvar) await Promise.resolve(alvo.salvar(Object.assign({ cpf }, endereco ? { endereco } : {}))).catch(() => {});
    }
    // sem o CEP do aluno: o do colégio (poucos casos)
    const e = endereco || alvo.cepColegio || {};
    Object.assign(pedido, {
      nome: alvo.nome,
      cpf,
      cep: e.cep,
      rua: e.rua,
      numero: e.numero,
      bairro: e.bairro,
      cidade: e.cidade,
      uf: e.uf || "RJ"
    });
  }
  U.toast(pix ? "Gerando o Pix no Inter…" : "Gerando o boleto no Inter…");
  const j = await pedirAoSite(C, pedido);
  const codigo = pix ? j.pix : j.linha;
  if (alvo.salvar && (j.pix || j.linha))
    Promise.resolve(
      alvo.salvar({
        cobInter: Object.assign(
          {
            tipo,
            ref: j.ref,
            codigo: j.codigo || "",
            pix: j.pix || "",
            linha: j.linha || "",
            venc: j.venc || "",
            valor,
            situacao: "A_RECEBER"
          },
          alvo.n ? { n: alvo.n } : {},
          alvo.q > 1 ? { q: alvo.q } : {}
        )
      })
    ).catch(() => {});
  mostrar(C, alvo, tipo, codigo, j);
}

// (03/12/2026) cancela no Inter (só o admin): troca de kit, negociação nova. Boleto pelo código; Pix na hora pelo txid.
export async function cancelarNoInter(C, c) {
  const fd = new FormData();
  fd.append("acao", "cancelar");
  if (c.codigo) fd.append("codigo", c.codigo);
  if (c.ref) fd.append("ref", c.ref);
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + "/inter.php", { method: "POST", body: fd, headers: { Authorization: "Bearer " + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || "Não consegui cancelar (" + r.status + ").");
}

function mostrar(C, alvo, tipo, codigo, j) {
  const pix = tipo === "pix";
  sheet(
    `${pix ? "💠 Pix" : "📄 Boleto"} · ${primeiro(alvo.nome)}`,
    (b, fechar) => {
      if (alvo.ref) b.append(el("p", "aviso-ref", `📌 ${alvo.ref}`));
      b.append(
        el(
          "p",
          "hint",
          `${brl(alvo.valor)}${pix ? (alvo.venc ? " · vale até " + U.fmtDate(alvo.venc) : " · vale por 24 horas") : " · vence " + U.fmtDate(j.venc)} · Banco Inter, com baixa automática`
        )
      );
      if (!codigo) {
        b.append(el("p", "hint", j.aviso || "O banco ainda está preparando. Toque de novo em 1 minuto."));
        return;
      }
      const caixa = el("textarea");
      caixa.readOnly = true;
      caixa.rows = pix ? 5 : 3;
      caixa.value = codigo;
      b.append(field(pix ? "Pix Copia e Cola" : "Linha digitável do boleto", caixa));
      // alvo.escolher (Venda Antecipada): para quem mandar, o aluno, a mãe ou o pai
      const textoPara = p =>
        `${p.oi} Aqui é do Z7 Studio 📸 Segue ${pix ? "o Pix" : "o boleto"} ${alvo.oque || ""}${p.de || ""} (${brl(alvo.valor)}${
          pix ? "" : ", vence " + U.fmtDate(j.venc)
        }).` +
        textoPagarInter(
          { pix: j.pix || (pix ? codigo : ""), linha: pix ? "" : codigo, codigo: j.codigo, valor: alvo.valor, venc: j.venc },
          { nome: alvo.nome, boleto: !pix, ref: alvo.ref }
        ) +
        "\n\nDepois é só nos enviar o comprovante, por favor 😊";
      const act = el("div", "actions");
      act.append(
        U.mkBtn("💬 Mandar no WhatsApp", "btn-primary", () => {
          const mandar = p => {
            abrirZap(p.tel, textoPara(p));
            copiar(textoPara(p), "Mensagem copiada ✅");
          };
          if (alvo.escolher) alvo.escolher(mandar);
          else mandar({ tel: alvo.tel, oi: `Oi, ${primeiro(alvo.nome)}!` });
        }),
        U.mkBtn(pix ? "📋 Copiar o Pix" : "📋 Copiar a linha", "", () => copiar(codigo))
      );
      // (03/12/2026) troca de kit, outro valor: o admin cancela no Inter (e pode gerar outra)
      const c = { codigo: pix ? "" : j.codigo, ref: j.ref };
      if (C.isAdmin && (c.codigo || c.ref))
        act.append(
          U.mkBtn(`🚫 Cancelar ${pix ? "Pix" : "boleto"}`, "btn-danger", async () => {
            if (!confirm(`Cancelar ${pix ? "este Pix" : "este boleto"} no Banco Inter? A família não vai mais conseguir pagar por ele.`))
              return;
            try {
              if (alvo.cancelar) await alvo.cancelar(c);
              else {
                await cancelarNoInter(C, c);
                if (alvo.salvar) await Promise.resolve(alvo.salvar({ cobInter: null })).catch(() => {});
              }
              fechar();
              U.toast(`${pix ? "Pix" : "Boleto"} cancelado no Inter ✅`);
            } catch (e) {
              C.handleErr(e);
            }
          })
        );
      b.append(act);
    },
    { div: true }
  );
}

// os três botões, sempre nesta ordem: 💠 Pix · 📄 Boleto · 💳 Cartão (o cartão continua pela InfinitePay)
export function botoesInter(C, alvoFn, cartao) {
  const b = (txt, tipo, fn) => {
    const x = U.mkBtn(txt, "btn-pagar", async () => {
      try {
        await fn();
      } catch (e) {
        C.handleErr ? C.handleErr(e) : U.toast(e.message);
      }
    });
    x.dataset.pagar = tipo;
    return x;
  };
  return [
    b("💠 Pix", "pix", () => cobrarInter(C, alvoFn(), "pix")),
    b("📄 Boleto", "boleto", () => cobrarInter(C, alvoFn(), "boleto")),
    ...(cartao ? [b("💳 Cartão", "cartao", cartao)] : [])
  ];
}

// o endereço (com CEP) do colégio pelo nome, para o aluno do PR/Formatura que não passar o CEP
export async function enderecoDoColegio(C, escola) {
  const s = await C.FS.getDoc(C.FS.doc(C.db, "config", "colegios"));
  const lista = (s.exists() && s.data().lista) || [];
  const k = U.chave(escola);
  const c = lista.find(x => U.chave(x.nome) === k);
  if (!c) return null;
  const d = await C.FS.getDoc(C.FS.doc(C.db, "instituicoes", c.id));
  const e = d.exists() ? d.data().endereco : null;
  return e && lerCep(e.cep) ? e : null;
}
