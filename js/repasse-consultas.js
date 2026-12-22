// PR / Paspatur / Formatura: a consulta do Firebase de cada aba (saiu do repasse.js em 11/11/2026).
// A equipe vê só os contatos dela (soMinha); a busca continua mostrando todos, para achar o aluno.
import {
  C,
  FS,
  col,
  seg,
  ABERTAS,
  baseLF,
  baseSeg,
  soMinha,
  ehFormatura,
  pessoaAberta,
  colNome,
  noSeg,
  meuOuLivre
} from "./repasse-estado.js";
import { emAndamento } from "./repasse-equipe.js";
import { ETAPAS_EQUIPE, abertosPR, acompanhar } from "./leitura-unica.js";
import { contarFases } from "./pr-fases.js";
import { consultaPessoa } from "./pessoa-janela.js";
import * as U from "./util.js";

export const LIMITE_ENTREGUES = 300;
// Caídos: o admin vê todos; a equipe, os que ela mesma marcou
const soMinhaCaidos = () => (C.isAdmin ? [] : [FS.where("respEmail", "==", C.email || "")]);

// (28/11/2026) as etapas da equipe (A trabalhar … Provável venda) vêm de uma consulta só: os alunos em andamento
// da pessoa (o admin: de todos, com o filtro por pessoa da tela); a tela separa pela etapa (pr-fases.js)
// (22/12/2026) no PR a lista é a mesma do Início (leitura-unica.js), para o banco mandar os alunos uma vez só
export function ouvirAbertas(aoMudar, falhou) {
  if (!ehFormatura()) return acompanhar(C, ...abertosPR(C), aoMudar, falhou);
  const consulta = () =>
    C.isAdmin
      ? FS.query(col, ...baseSeg(), FS.where("etapa", "in", ETAPAS_EQUIPE), FS.limit(3000))
      : emAndamento(C.email || "", ETAPAS_EQUIPE);
  return acompanhar(C, `${colNome()}-abertos-${seg}`, consulta, aoMudar, falhou);
}

// quantos em cada etapa (e os atrasados), ao vivo; aoMudar(contagem). Liga uma vez por lista/frente/pessoa.
let parar = null,
  chaveOuvida = "";
export function ouvirContagemFases(aoMudar) {
  const chave = colNome() + "|" + seg + "|" + C.email;
  if (chave === chaveOuvida) return;
  chaveOuvida = chave;
  if (parar) parar();
  aoMudar(null);
  parar = ouvirAbertas(
    docs => {
      const arr = docs
        .map(d => Object.assign({ id: d.id }, d.data()))
        .filter(it => noSeg(it) && (C.isAdmin ? meuOuLivre(it) : !(it.excluido && it.excluido.em)));
      aoMudar(contarFases(arr, U.todayStr()));
    },
    e => console.warn("[Z7] contagem das etapas", e)
  );
}

// saiu do PR: para de acompanhar (volta a ligar quando a tela abrir de novo)
export function pararContagem() {
  if (parar) parar();
  parar = null;
  chaveOuvida = "";
}

export function consultaDaAba(k, todosEntregues = false) {
  const today = U.todayStr();
  let q = null;
  if (k === "trabalhar") q = emAndamento(C.email || "");
  if (k === "equipe" && C.isAdmin && pessoaAberta.email) q = consultaPessoa(pessoaAberta.email);
  if (seg === "lf") {
    // admin: lê os em andamento de todos e mostra só os dele e os sem responsável (aluno antigo pode não ter o
    // campo respEmail, então não dá para filtrar no Firebase); com a equipe toda trabalhando passa de 300
    if (k === "hoje") q = FS.query(col, ...baseLF(), ...soMinha(), FS.where("etapa", "in", ABERTAS), FS.limit(3000));
    if (k === "interessados") q = FS.query(col, ...baseLF(), ...soMinha(), FS.where("etapa", "==", "INTERESSADO"), FS.limit(200));
    if (k === "entregas") q = FS.query(col, ...baseLF(), ...soMinha(), FS.where("etapa", "==", "PAGO"), FS.limit(300));
  } else {
    if (k === "hoje")
      q = C.isAdmin
        ? FS.query(col, FS.where("followup", "<=", today), FS.orderBy("followup"), FS.limit(150))
        : FS.query(col, ...soMinha(), FS.where("etapa", "in", ABERTAS), FS.limit(500));
    if (k === "interessados") q = FS.query(col, ...soMinha(), FS.where("etapa", "==", "INTERESSADO"), FS.limit(200));
    if (k === "entregas") q = FS.query(col, ...soMinha(), FS.where("etapa", "==", "PAGO"), FS.limit(300));
  }
  if (k === "incompletos")
    q = C.isAdmin
      ? FS.query(col, FS.where("etapa", "==", "INCOMPLETO"), FS.limit(200))
      : FS.query(
          col,
          ...(seg === "lf" ? baseLF() : []),
          FS.where("etapa", "==", "INCOMPLETO"),
          FS.where("respEmail", "==", C.email || ""),
          FS.limit(200)
        );
  if (k === "vendidos")
    q = C.isAdmin
      ? // só consulta: 300 por vez (o PR já passa de 1.000 entregues e cada abertura lia tudo); "Ver todos" lê até 5.000
        FS.query(
          col,
          FS.where("etapa", "==", "ENTREGUE"),
          ...(ehFormatura() ? baseSeg() : seg === "lf" ? baseLF() : []),
          todosEntregues ? FS.limit(5000) : (FS.limiteSemAviso || FS.limit)(LIMITE_ENTREGUES)
        )
      : FS.query(
          col,
          ...(seg === "lf" ? baseLF() : []),
          FS.where("etapa", "==", "ENTREGUE"),
          FS.where("respEmail", "==", C.email || ""),
          FS.limit(500)
        );
  if (k === "conferir") q = FS.query(col, FS.where("conferido", "==", false), FS.limit(300));
  if (k === "caidos")
    q = FS.query(
      col,
      FS.where("etapa", "==", "CAÍDO"),
      ...(ehFormatura() ? baseSeg() : seg === "lf" ? baseLF() : []),
      ...soMinhaCaidos(),
      FS.limit(500)
    );
  return q;
}

// (19/11/2026) Busca de quem não lê o PR inteiro (equipe e só Linha de Frente): a própria lista, carregada uma vez a
// cada 10 min e filtrada na tela (a equipe só lê os alunos dela)
let cacheBusca = { at: 0, chave: "", docs: [] };
export async function listaParaBusca() {
  const chave = colNome() + "|" + C.email;
  if (Date.now() - cacheBusca.at > 600000 || cacheBusca.chave !== chave) {
    const f = C.isAdmin ? baseLF() : [...(C.pode("rep") || ehFormatura() ? [] : baseLF()), ...soMinha()];
    const s0 = await FS.getDocs(FS.query(col, ...f, FS.limit(3000)));
    cacheBusca = { at: Date.now(), chave, docs: s0.docs.map(d => Object.assign({ id: d.id }, d.data())) };
  }
  return cacheBusca.docs;
}

// Mensagens de "lista vazia" de cada aba (extraído do repasse.js). admin = C.isAdmin; pessoaNome = nome curto da pessoa aberta.
export function mensagensVazias(admin, pessoaNome) {
  return {
    caidos: ["Nenhum caído", "Quem não quer mais (com o motivo) aparece aqui."],
    vendidos: ["Nenhuma venda entregue ainda", "Quem comprou e já recebeu o kit aparece aqui, só para consulta."],
    conferir: ["Nenhuma venda para conferir ✓", "As vendas registradas pela equipe aparecem aqui até você conferir o comprovante."],
    trabalhar: ["Nada a trabalhar", admin ? "Separe o lote do dia no quadro acima." : "O Adriano separa os alunos para você."],
    aguardando: ["Ninguém aguardando resposta", "Depois da 1ª mensagem (ou da prévia), o aluno espera aqui a resposta."],
    negociando: ["Ninguém negociando", "Quem respondeu e está conversando aparece aqui, com a objeção."],
    retorno: ["Nenhum retorno marcado", "Quem pediu para falar em outro dia aparece aqui, pela data."],
    equipe: [`Nada com ${pessoaNome}`, "Ninguém em andamento nem caído com essa pessoa nesta lista."],
    interessados: ["Nenhuma provável venda", "Só entra quem disse SIM, com o kit, o valor, a forma e o dia do pagamento."],
    entregas: ["Nenhuma entrega pendente", "Os kits pagos aparecem aqui, separados por cidade e bairro."],
    buscar: ["Nada encontrado", "Tente outro nome ou telefone."]
  };
}
