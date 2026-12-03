// 🏦 Painel do Banco Inter (03/12/2026, só admin): a chave geral das cobranças e o que o robô fez ou faria.
// Desligado, o robô só SIMULA (a cada hora): mostra aqui quais parcelas geraria e quem está sem CPF, para conferir
// antes de ligar. Ligado, gera o Pix e o boleto sozinho, cancela o que foi pago por fora e dá baixa no que o Inter recebeu.
import { confirmar } from "./confirmar.js";
import { el, sheet, title } from "./ui.js";
import { brl } from "./regras.js";
import * as U from "./util.js";

const quando = iso => (iso ? `${U.fmtDate(String(iso).slice(0, 10))} às ${U.hhmm(iso)}` : "ainda não rodou");

function lista(b, tit, itens, linha) {
  const d = el("details");
  d.append(el("summary", null, `${tit} (${itens.length})`));
  const ul = el("ul");
  itens.forEach(x => ul.append(el("li", null, linha(x))));
  if (!itens.length) ul.append(el("li", "hint", "nenhum"));
  d.append(ul);
  b.append(d);
}

export async function abrirPainelInter(C) {
  if (!C.isAdmin) return;
  const ref = C.FS.doc(C.db, "config", "inter");
  const cfg = (await C.FS.getDoc(ref)).data() || {};
  const ligado = cfg.ligado === true;
  const r = (ligado ? cfg.ultimaRodada : cfg.simulacao) || {};
  sheet(
    "🏦 Cobranças pelo Banco Inter",
    b => {
      b.append(
        el(
          "p",
          ligado ? "fu ok" : "fu today",
          ligado
            ? "✅ LIGADO: o app gera o Pix e o boleto de cada parcela sozinho, até 10 dias antes do vencimento, e dá baixa quando a família paga."
            : "⏸️ DESLIGADO: nada é gerado no Inter. O robô só simula, a cada hora, o que faria (abaixo), para você conferir antes de ligar."
        ),
        el(
          "p",
          "hint",
          `${ligado ? "Última rodada" : "Última simulação"}: ${quando(r.em)}${r.erros && r.erros.length ? ` · ⚠️ ${r.erros.length} erro(s)` : ""}`
        )
      );
      lista(
        b,
        ligado ? "Pix e boletos gerados" : "Seriam gerados",
        r.gerar || [],
        x => `${title(x.nome || "")} · ${x.inst || ""} · parcela ${x.n} · ${brl(x.valor)} · vence ${U.fmtDate(x.venc)}`
      );
      lista(
        b,
        "Sem CPF ou cadastro incompleto (não dá para gerar)",
        r.faltaCadastro || [],
        x => `${title(x.nome || "")} · ${x.inst || ""} · falta ${(x.falta || []).join(" e ")}`
      );
      if (ligado) {
        lista(b, "Baixas automáticas", r.baixas || [], x => `parcela ${x.n} · ${x.forma || ""} ${x.valor ? brl(x.valor) : ""}`);
        lista(b, "Canceladas (pagas por fora)", r.canceladas || [], x => `parcela ${x.n}`);
      }
      if (r.erros && r.erros.length) lista(b, "⚠️ Erros", r.erros, x => x);
      const act = el("div", "actions");
      act.append(
        ligado
          ? U.mkBtn("⏸️ Desligar", "", async () => {
              if (
                !(await confirmar("Desligar o Inter?", "O app para de gerar Pix e boleto e de dar baixa sozinho.", {
                  sim: "Desligar",
                  perigo: true
                }))
              )
                return;
              await C.FS.setDoc(ref, { ligado: false, mudouEm: new Date().toISOString(), mudouPor: C.email || "" }, { merge: true });
              U.toast("Inter desligado");
              b.closest(".sheet").remove();
            })
          : U.mkBtn("✅ Ligar as cobranças do Inter", "btn-primary", async () => {
              const n = (r.gerar || []).length;
              if (
                !(await confirmar(
                  "Ligar o Inter?",
                  `Na próxima rodada (até 10 minutos), o app gera no Inter os boletos com Pix de verdade${n ? ` (${n} parcela${n > 1 ? "s" : ""} pela simulação)` : ""}. ` +
                    "A partir daí, gera sozinho as próximas e dá baixa quando pagarem.",
                  { sim: "Ligar" }
                ))
              )
                return;
              await C.FS.setDoc(ref, { ligado: true, mudouEm: new Date().toISOString(), mudouPor: C.email || "" }, { merge: true });
              U.toast("Inter ligado ✅ A primeira rodada sai em até 10 minutos.");
              b.closest(".sheet").remove();
            })
      );
      b.append(act);
    },
    { div: true }
  );
}
