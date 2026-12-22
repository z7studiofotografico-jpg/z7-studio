// Venda Antecipada · quem cobrar (22/12/2026, pedido do Adriano): o aluno, a mãe e o pai, cada um com o seu WhatsApp
// e a data da última cobrança desta parcela. O Pix e o boleto continuam um só: pagou um, está pago para todos.
import { el, title, sheet } from "./ui.js";
import * as U from "./util.js";
import { fmtTel, normTel, EMPRESA_PADRAO, FRENTES } from "./numeros.js";
import { pessoasDoAluno, soTel } from "./entrega-pessoas.js";
import { pagasDe, nParcelas, vencDa, emAberto, esperadas, brl } from "./regras.js";

const dia = d =>
  String(d || "")
    .slice(0, 10)
    .split("-")
    .reverse()
    .slice(0, 2)
    .join("/");

// [{ q: "mae"|"pai"|"aluno"|"outro", rot, nome, tel, empresa }], sem repetir número. P = os Ajustes (os números do
// estúdio salvos por engano no aluno vêm marcados, para não cobrar o próprio estúdio)
export function quemCobrar(f, P) {
  const empresa = new Set(Object.values(FRENTES).map(fr => normTel((P && P[fr.chave]) || EMPRESA_PADRAO[fr.chave] || "")));
  const l = [];
  const add = (q, rot, nome, tel) => {
    const t = soTel(tel);
    if (t.length < 10 || l.some(x => x.tel === t)) return;
    l.push({ q, rot, nome: nome || "", tel: t, empresa: empresa.has(normTel(t)) });
  };
  const ps = pessoasDoAluno(f, f.nome, f.tel);
  add("mae", "Mãe", ps.mae.nome, ps.mae.tel);
  add("pai", "Pai", ps.pai.nome, ps.pai.tel);
  // responsável e outros contatos do cadastro antes do aluno: o número pode ser deles
  const outros = (f.contatos || []).filter(c => c && !["Mãe", "Pai", "Formando"].includes(c.tipo));
  if (!outros.some(c => soTel(c.tel) === ps.aluno.tel)) add("aluno", "Aluno", f.nome, ps.aluno.tel);
  outros.forEach(c => add("outro", c.tipo || "Outro", c.nome, c.tel));
  (f.telefones || []).forEach(t => add("outro", "Outro número", "", t));
  return l;
}
// "de Joana" quando a mensagem não é para o próprio aluno
export const deQuem = (f, p) => (p && p.q !== "aluno" ? ` de ${U.first(title(f.nome || ""))}` : "");
export const oi = p => (p.nome ? `Oi, ${U.first(title(p.nome))}!` : "Oi!");

// a última cobrança desta parcela para esta pessoa
export function statusCobranca(f, p) {
  const n = pagasDe(f) + 1,
    desta = (f.lembretes || []).filter(l => l.parcela === n);
  const u = desta.filter(l => l.tel === p.tel).pop();
  if (u) {
    const atraso = Math.round((new Date(u.em.slice(0, 10) + "T12:00") - new Date(vencDa(f, n) + "T12:00")) / 864e5);
    return `Última cobrança em ${dia(u.em)}${atraso > 0 ? ` · ${atraso} dia${atraso > 1 ? "s" : ""} de atraso` : ""}`;
  }
  // lembrete de antes de 22/12/2026: o app não anotava para quem foi
  const antigo = desta.filter(l => !l.tel).pop();
  return antigo ? `Lembrete em ${dia(antigo.em)}, sem registro de quem recebeu` : "Sem cobrança nesta parcela";
}
const aviso = p => (p.empresa ? "⚠️ Este é um número do estúdio. Confira o cadastro." : "");

// quantas parcelas faltam, logo acima dos botões de pagamento (22/12/2026, pedido do Adriano)
export function textoFaltam(f, hoje) {
  const n = nParcelas(f) - pagasDe(f),
    atrasadas = Math.max(0, esperadas(f, hoje) - pagasDe(f));
  return (
    `${n > 1 ? `Faltam ${n} parcelas` : "Falta 1 parcela"} de ${nParcelas(f)} · ${brl(emAberto(f))}` +
    (atrasadas ? ` · ${atrasadas} atrasada${atrasadas > 1 ? "s" : ""}` : "")
  );
}
export const linhaFaltam = (f, hoje) => el("div", "faltam-parcelas", textoFaltam(f, hoje));

// a lista "Quem cobrar" do cartão; cobrar(p) abre o WhatsApp
export function caixaCobrar(f, quem, forte, rotBotao, cobrar) {
  const box = el("div", "cobrar-quem");
  box.append(el("h3", "", "Quem cobrar"));
  quem.forEach(p => {
    const st = el("small", "", aviso(p) || `${fmtTel(p.tel)} · ${statusCobranca(f, p)}`);
    const t = el("div");
    t.append(el("b", "", p.rot + (p.nome ? " · " + U.first(title(p.nome)) : "")), st);
    const l = el("div", "entrega-q");
    l.append(
      t,
      U.mkBtn(rotBotao, p.empresa ? "btn-danger" : forte ? "btn-primary" : "", () => {
        cobrar(p);
        if (!p.empresa) st.textContent = `${fmtTel(p.tel)} · ${statusCobranca(f, p)}`;
      })
    );
    box.append(l);
  });
  return box;
}
// uma pessoa só: vai direto; mais de uma (ou só número do estúdio): pergunta
export function escolherQuem(quem, fazer) {
  if (!quem.length) return U.toast("Sem WhatsApp cadastrado");
  if (quem.length === 1 && !quem[0].empresa) return fazer(quem[0]);
  sheet(
    "Para quem enviar?",
    (p, fechar) => {
      if (quem.every(x => x.empresa)) p.append(el("p", "wait", "⚠️ Só há número da empresa salvo neste aluno. Confira antes de enviar."));
      quem.forEach(x =>
        p.append(
          U.mkBtn(
            `${x.empresa ? "⚠️ " : ""}${x.rot}${x.nome ? " · " + U.first(title(x.nome)) : ""} · ${fmtTel(x.tel)}${x.empresa ? " (número do estúdio)" : ""}`,
            x.empresa ? "btn-danger" : "btn-primary",
            () => {
              fechar();
              fazer(x);
            }
          )
        )
      );
      p.append(U.mkBtn("Cancelar", "", fechar));
    },
    { div: true }
  );
}
