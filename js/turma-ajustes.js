// Ajustes de uma turma (só admin): contrato (1º vencimento e fotos prontas), e tabela de kits da turma.
// Separado de turma.js; a lista de formandos fica lá.
import { kitsDe, kitsPadrao, proximoVenc } from "./contrato.js";
import { el, title, field, sheet, botoes } from "./ui.js";
import { editorPrecos, soDiferencas } from "./precos.js";
import * as U from "./util.js";
let C, FS, db;
const hoje = () => U.todayStr();
function setCtx(ctx) {
  C = ctx;
  FS = ctx.FS;
  db = ctx.db;
}

export function contratoTurma(ctx, inst, desenhar) {
  setCtx(ctx);
  sheet("Contrato da turma · " + title(inst.nome), (fp, fechar) => {
    const ct = inst.contratoTurma || {};
    fp.append(
      el(
        "p",
        "hint",
        "As parcelas do contrato vencem todo dia 05. Quem compra antecipado depois do início paga em menos parcelas e termina junto com a turma."
      )
    );
    const ini = el("input");
    ini.type = "date";
    ini.value = ct.inicio || proximoVenc(hoje());
    const prontas = el("input");
    prontas.type = "date";
    prontas.value = ct.fotosProntasEm || "";
    const r = el("div", "row2");
    r.append(field("1º vencimento da turma", ini), field("📸 Fotos prontas em (libera a oferta)", prontas));
    const hoje0 = U.mkBtn("📸 As fotos ficaram prontas hoje", "btn-verde", () => {
      prontas.value = hoje();
    });
    fp.append(r, hoje0);
    fp.append(
      el(
        "p",
        "hint",
        "O antecipado vale até o dia da formatura. Quando as fotos ficarem prontas, o card Formaturas avisa para quem oferecer os kits."
      )
    );
    fp.append(botoes(fechar, "Salvar"));
    fp.addEventListener("submit", async ev => {
      ev.preventDefault();
      const novo = { inicio: ini.value, fotosProntasEm: prontas.value || "" };
      try {
        await FS.updateDoc(FS.doc(db, "instituicoes", inst.id), { contratoTurma: novo, atualizadoEm: new Date().toISOString() });
        inst.contratoTurma = novo;
        fechar();
        U.toast("Contrato da turma salvo");
        desenhar();
      } catch (e) {
        C.handleErr(e);
      }
    });
  });
}
// Tabela só desta turma (o Adriano ou a Luciana mudam valores e vezes); vazio = igual à tabela padrão
export function kitsTurma(ctx, inst, desenhar) {
  setCtx(ctx);
  const padrao = kitsPadrao(C.P),
    atual = kitsDe(C.P, inst);
  sheet("Kits desta turma · " + title(inst.nome), (fp, fechar) => {
    fp.append(el("p", "hint", "Valores e vezes só deste colégio. O que ficar igual à tabela padrão segue a tabela padrão."));
    const ed = editorPrecos(fp, atual, { padrao, sufixo: " (turma)", bloqueado: !C.isAdmin });
    const a = botoes(fechar, "Salvar tabela da turma");
    const volta = el("button", "btn", "Voltar à tabela padrão");
    volta.type = "button";
    volta.onclick = async () => {
      try {
        await FS.updateDoc(FS.doc(db, "instituicoes", inst.id), { kits: FS.deleteField(), atualizadoEm: new Date().toISOString() });
        delete inst.kits;
        fechar();
        U.toast("Turma voltou para a tabela padrão");
        desenhar();
      } catch (e) {
        C.handleErr(e);
      }
    };
    a.prepend(volta);
    fp.append(a);
    fp.addEventListener("submit", async ev => {
      ev.preventDefault();
      const kits = soDiferencas(ed.ler(), padrao);
      try {
        await FS.updateDoc(FS.doc(db, "instituicoes", inst.id), { kits, atualizadoEm: new Date().toISOString() });
        inst.kits = kits;
        fechar();
        U.toast(kits.length ? "Tabela da turma salva" : "Igual à tabela padrão");
        desenhar();
      } catch (e) {
        C.handleErr(e);
      }
    });
  });
}
