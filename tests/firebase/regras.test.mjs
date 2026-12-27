// Testa as regras do Firebase no emulador (roda no GitHub, em .github/workflows/testes.yml).
import { test, before, after, beforeEach } from "node:test";
import fs from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  getCountFromServer,
  increment,
  serverTimestamp
} from "firebase/firestore";

const ADRIANO = "z7studiofotografico@gmail.com",
  LUCIANA = "lucianafanjos@gmail.com",
  PEDRO = "pedro@vendas.com",
  ANA = "ana@equipe.com",
  NOVO = "novo@equipe.com",
  FORM = "form@equipe.com";
let env;
const como = em => env.authenticatedContext(em, { email: em }).firestore();
const semRegra = fn => env.withSecurityRulesDisabled(c => fn(c.firestore()));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "z7-teste",
    firestore: { rules: fs.readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 }
  });
});
after(async () => {
  if (env) await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await semRegra(async db => {
    await setDoc(doc(db, "usuarios", PEDRO), { nome: "Pedro", papel: "equipe", ativo: true, modulos: ["lf", "agenda", "colegios"] });
    await setDoc(doc(db, "usuarios", ANA), { nome: "Ana", papel: "equipe", ativo: true, modulos: ["becas", "agenda", "funil", "rep"] });
    await setDoc(doc(db, "usuarios", NOVO), { nome: "Novo", papel: "equipe", ativo: true });
    await setDoc(doc(db, "usuarios", FORM), { nome: "Fabi", papel: "equipe", ativo: true, modulos: ["formaturas"] });
    await setDoc(doc(db, "instituicoes", "i1"), { nome: "ALFA", etapa: "FECHADO", resp: "Pedro", respEmail: PEDRO });
    await setDoc(doc(db, "instituicoes", "i2"), { nome: "BETA", etapa: "A VISITAR", resp: "", respEmail: "" });
    await setDoc(doc(db, "instituicoes", "i3"), { nome: "GAMA", etapa: "VISITADO", resp: "Ana", respEmail: ANA });
    await setDoc(doc(db, "formandos", "f1"), {
      instId: "i1",
      nome: "LUCAS",
      valor: 850,
      parcelas: 10,
      pagas: 1,
      pagamentos: [{ data: "2026-10-05", valor: 85 }],
      formaPag: "Cartão",
      respEmail: PEDRO,
      tel: ""
    });
    await setDoc(doc(db, "repasse", "r1"), {
      nome: "BIA",
      ano: 2099,
      etapa: "PAGO",
      valor: 350,
      formaPag: "Boleto",
      resp: "Pedro",
      respEmail: PEDRO
    });
    await setDoc(doc(db, "repasse", "r2"), { nome: "CAIO", ano: 2099, etapa: "NA FILA", resp: "", respEmail: "" });
    await setDoc(doc(db, "leads", "l1"), { nome: "Erica", etapa: "NOVO LEAD", resp: "", respEmail: "" });
    await setDoc(doc(db, "leads", "l2"), {
      nome: "Bia",
      etapa: "FECHADO",
      valor: 450,
      fechadoEm: "2026-10-01",
      resp: "Ana",
      respEmail: ANA
    });
    await setDoc(doc(db, "becas", "b1"), { cliente: "Igreja", valor: 1200, pago: 300, caucao: 100, status: "reservado", respEmail: "" });
    await setDoc(doc(db, "agenda", "2099-11-10"), { data: "2099-11-10", status: "pendente", pedidoEmail: ANA, kind: "fotos" });
    await setDoc(doc(db, "privado", "p1"), { titulo: "Consulta médica" });
    await setDoc(doc(db, "tokens", "t1"), { email: ANA });
  });
});

test("cadastro sem módulos não acessa nada", async () => {
  const db = como(NOVO);
  await assertFails(getDoc(doc(db, "leads", "l1")));
  await assertFails(getDoc(doc(db, "instituicoes", "i1")));
  await assertFails(getDoc(doc(db, "formandos", "f1")));
});
test("vendedor não mexe em pagamento, valor nem responsável do formando", async () => {
  const db = como(PEDRO);
  await assertSucceeds(getDoc(doc(db, "formandos", "f1")));
  await assertSucceeds(updateDoc(doc(db, "formandos", "f1"), { tel: "21999998888" }));
  await assertFails(updateDoc(doc(db, "formandos", "f1"), { pagas: 5 }));
  await assertFails(updateDoc(doc(db, "formandos", "f1"), { pagamentos: [] }));
  await assertFails(updateDoc(doc(db, "formandos", "f1"), { valor: 1 }));
  await assertFails(updateDoc(doc(db, "formandos", "f1"), { formaPag: "Pix" }));
  await assertFails(setDoc(doc(db, "formandos", "f2"), { instId: "i1", nome: "X", pagas: 2, pagamentos: [{ valor: 1 }] }));
  await assertSucceeds(setDoc(doc(db, "formandos", "f3"), { instId: "i1", nome: "Y", pagas: 0, pagamentos: [], respEmail: PEDRO }));
  // só em turma da própria carteira (i3 é da Ana, i2 está sem responsável, "zz" não existe)
  await assertFails(setDoc(doc(db, "formandos", "f3b"), { instId: "i3", nome: "Y", pagas: 0, pagamentos: [], respEmail: PEDRO }));
  await assertFails(setDoc(doc(db, "formandos", "f3c"), { instId: "i2", nome: "Y", pagas: 0, pagamentos: [], respEmail: PEDRO }));
  await assertFails(setDoc(doc(db, "formandos", "f3d"), { instId: "zz", nome: "Y", pagas: 0, pagamentos: [], respEmail: PEDRO }));
  await assertFails(setDoc(doc(db, "formandos", "f3e"), { nome: "Y", pagas: 0, pagamentos: [], respEmail: PEDRO }));
  await assertFails(deleteDoc(doc(db, "formandos", "f1"))); // tem parcela paga
});
test("apagar (Regra 4): a equipe nunca apaga de verdade; só pede a exclusão, e só o admin decide", async () => {
  const db = como(PEDRO);
  await semRegra(d => setDoc(doc(d, "formandos", "f7"), { instId: "i1", nome: "SEM PAGAR", pagas: 0, pagamentos: [], respEmail: PEDRO }));
  await assertFails(deleteDoc(doc(db, "instituicoes", "i3"))); // da Ana
  await assertFails(deleteDoc(doc(db, "instituicoes", "i2"))); // sem responsável
  await assertFails(deleteDoc(doc(db, "formandos", "f7")));
  await assertFails(deleteDoc(doc(db, "instituicoes", "i1")));
  // pede a exclusão (marca "excluido" em nome dele e registra o pedido)
  const pedido = { por: "Pedro", porEmail: PEDRO, em: "2026-11-03T10:00:00Z" };
  await assertFails(updateDoc(doc(db, "instituicoes", "i1"), { excluido: Object.assign({}, pedido, { porEmail: ANA }) }));
  await assertSucceeds(updateDoc(doc(db, "instituicoes", "i1"), { excluido: pedido }));
  await assertSucceeds(updateDoc(doc(db, "formandos", "f7"), { excluido: pedido }));
  await assertSucceeds(
    setDoc(doc(db, "exclusoes", "instituicoes_i1"), Object.assign({ col: "instituicoes", docId: "i1", status: "pendente" }, pedido))
  );
  // quem pediu não desfaz nem decide
  await assertFails(updateDoc(doc(db, "instituicoes", "i1"), { excluido: null }));
  await assertFails(updateDoc(doc(db, "exclusoes", "instituicoes_i1"), { status: "devolvido" }));
  // o admin decide e apaga
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "exclusoes", "instituicoes_i1"), { status: "excluido" }));
  await assertSucceeds(deleteDoc(doc(como(ADRIANO), "instituicoes", "i3")));
});
test("carteira: vendedor vê os colégios livres e os seus, e só os próprios formandos", async () => {
  const db = como(PEDRO);
  const nega = async (nome, p) => {
    try {
      await assertFails(p);
    } catch (e) {
      throw new Error("deveria negar: " + nome);
    }
  };
  const deixa = async (nome, p) => {
    try {
      await assertSucceeds(p);
    } catch (e) {
      throw new Error("deveria deixar: " + nome + " (" + e.message + ")");
    }
  };
  await deixa("ler colégio próprio", getDoc(doc(db, "instituicoes", "i1")));
  await deixa("ler colégio livre", getDoc(doc(db, "instituicoes", "i2")));
  await nega("ler colégio da Ana", getDoc(doc(db, "instituicoes", "i3")));
  await deixa("listar a carteira", getDocs(query(collection(db, "instituicoes"), where("respEmail", "in", ["", PEDRO]))));
  await nega("listar todos os colégios", getDocs(query(collection(db, "instituicoes"))));
  await deixa("listar os próprios formandos", getDocs(query(collection(db, "formandos"), where("respEmail", "==", PEDRO))));
  await semRegra(d => setDoc(doc(d, "formandos", "f9"), { instId: "i3", nome: "Z", respEmail: ANA }));
  await nega("ler formando da Ana", getDoc(doc(db, "formandos", "f9")));
  await nega(
    "cadastrar formando na carteira da Ana",
    setDoc(doc(db, "formandos", "f8"), { instId: "i1", nome: "W", pagas: 0, pagamentos: [], respEmail: ANA })
  );
});
test("PR: só o admin marca PAGO e muda valor ou data do pagamento (28/11/2026); a venda entra a conferir", async () => {
  // (19/11/2026) o aluno precisa estar com ele (o Adriano separa da fila)
  await semRegra(d => updateDoc(doc(d, "repasse", "r2"), { etapa: "SEPARADO", resp: "Pedro", respEmail: PEDRO }));
  // (28/11/2026) antes o banco aceitava o vendedor marcar PAGO (só a tela escondia o botão)
  await assertFails(
    updateDoc(doc(como(PEDRO), "repasse", "r2"), {
      etapa: "PAGO",
      valor: 350,
      formaPag: "Pix",
      conferido: false,
      respEmail: PEDRO,
      resp: "Pedro"
    })
  );
  await assertFails(updateDoc(doc(como(PEDRO), "repasse", "r2"), { etapa: "PAGO", conferido: false }));
  await assertFails(updateDoc(doc(como(PEDRO), "repasse", "r2"), { valor: 10 }));
  await assertFails(updateDoc(doc(como(PEDRO), "repasse", "r2"), { pagoEm: "2099-01-01" }));
  await assertSucceeds(updateDoc(doc(como(PEDRO), "repasse", "r2"), { obs: "liga depois do dia 5" }));
  for (const col of ["paspatur", "formaturaAlunos"]) {
    await semRegra(d => setDoc(doc(d, col, "x1"), { nome: "DUDA", ano: 2099, etapa: "SEPARADO", resp: "Pedro", respEmail: PEDRO }));
    await assertFails(updateDoc(doc(como(PEDRO), col, "x1"), { etapa: "PAGO", valor: 350, conferido: false }));
    await assertFails(updateDoc(doc(como(PEDRO), col, "x1"), { valor: 1 }));
  }
  await assertSucceeds(
    updateDoc(doc(como(ADRIANO), "repasse", "r2"), {
      etapa: "PAGO",
      valor: 350,
      formaPag: "Pix",
      conferido: false,
      respEmail: PEDRO,
      resp: "Pedro"
    })
  );
  await assertFails(updateDoc(doc(como(PEDRO), "repasse", "r1"), { conferido: true }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "repasse", "r1"), { conferido: true }));
});
test("admin registra pagamento", async () => {
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "formandos", "f1"), { pagas: 2, pagamentos: [{ valor: 85 }, { valor: 85 }] }));
});
test("vendedor não troca o responsável de colégio de outra pessoa, mas assume um sem dono", async () => {
  const db = como(PEDRO);
  await assertFails(updateDoc(doc(db, "instituicoes", "i3"), { respEmail: PEDRO, resp: "Pedro" }));
  await assertSucceeds(updateDoc(doc(db, "instituicoes", "i2"), { respEmail: PEDRO, resp: "Pedro", etapa: "VISITADO" }));
  await assertFails(updateDoc(doc(db, "instituicoes", "i3"), { etapa: "PROPOSTA ENVIADA" })); // colégio da Ana
  await assertFails(updateDoc(doc(db, "instituicoes", "i1"), { kits: [{ id: "k01", ant: { valor: 1, parcelas: 1 } }] }));
  await assertFails(updateDoc(doc(db, "instituicoes", "i2"), { respEmail: ANA }));
});
test("PR pago: vendedor não muda valor, forma de pagamento nem responsável", async () => {
  const db = como(PEDRO);
  await assertFails(updateDoc(doc(db, "repasse", "r1"), { formaPag: "Pix" }));
  await assertFails(updateDoc(doc(db, "repasse", "r1"), { valor: 999 }));
  await assertSucceeds(updateDoc(doc(db, "repasse", "r1"), { etapa: "ENTREGUE", entregueEm: "2099-01-01" }));
  // (19/11/2026) o vendedor não pega aluno da fila: só o Adriano separa
  await assertFails(updateDoc(doc(db, "repasse", "r2"), { etapa: "SEPARADO", resp: "Pedro", respEmail: PEDRO }));
  await assertFails(updateDoc(doc(db, "repasse", "r2"), { etapa: "SEPARADO", respEmail: ANA }));
});
test("agenda: cada um mexe só no próprio pedido; a Luciana aprova", async () => {
  await assertFails(updateDoc(doc(como(PEDRO), "agenda", "2099-11-10"), { status: "pendente", pedidoEmail: PEDRO, obs: "x" }));
  await assertFails(deleteDoc(doc(como(PEDRO), "agenda", "2099-11-10")));
  await assertSucceeds(setDoc(doc(como(PEDRO), "agenda", "2099-11-11"), { data: "2099-11-11", status: "pendente", pedidoEmail: PEDRO }));
  await assertFails(setDoc(doc(como(PEDRO), "agenda", "2099-11-12"), { data: "2099-11-12", status: "confirmado", pedidoEmail: PEDRO }));
  await assertSucceeds(updateDoc(doc(como(LUCIANA), "agenda", "2099-11-10"), { status: "confirmado" }));
  // depois de aprovado, quem pediu só marca que avisou o colégio
  await assertSucceeds(updateDoc(doc(como(ANA), "agenda", "2099-11-10"), { avisadoWhats: true, avisadoEm: "x" }));
  await assertFails(updateDoc(doc(como(ANA), "agenda", "2099-11-10"), { avisadoWhats: true, data: "2099-12-01" }));
  await assertFails(updateDoc(doc(como(PEDRO), "agenda", "2099-11-10"), { avisadoWhats: true }));
});
test("assunto particular e resumo do dashboard só para admin", async () => {
  await assertFails(getDoc(doc(como(PEDRO), "privado", "p1")));
  await assertSucceeds(getDoc(doc(como(LUCIANA), "privado", "p1")));
  await assertFails(getDoc(doc(como(PEDRO), "resumos", "dashboard")));
});
test("becas: só quem tem o módulo", async () => {
  await assertFails(getDocs(query(collection(como(PEDRO), "becas"))));
  await assertSucceeds(setDoc(doc(como(ANA), "becas", "b9"), { cliente: "X", status: "reservado", respEmail: ANA }));
  await assertFails(setDoc(doc(como(ANA), "becas", "b8"), { cliente: "X", status: "reservado" })); // sem dono
  await assertFails(setDoc(doc(como(ANA), "becas", "b7"), { cliente: "X", status: "retirado", respEmail: ANA }));
  await assertFails(deleteDoc(doc(como(ANA), "becas", "b9")));
});
test("aparelhos: cada um grava só o seu, ninguém lê os dos outros", async () => {
  await assertSucceeds(setDoc(doc(como(PEDRO), "tokens", "t2"), { email: PEDRO }));
  await assertFails(setDoc(doc(como(PEDRO), "tokens", "t3"), { email: ANA }));
  await assertFails(getDoc(doc(como(PEDRO), "tokens", "t1")));
  await assertFails(deleteDoc(doc(como(PEDRO), "tokens", "t1")));
});

test("funil: equipe não apaga lead, não mexe em venda fechada e não toma lead de outra pessoa", async () => {
  const db = como(ANA);
  await assertSucceeds(updateDoc(doc(db, "leads", "l1"), { respEmail: ANA, resp: "Ana", notas: "ok" }));
  await assertFails(deleteDoc(doc(db, "leads", "l1")));
  await assertFails(updateDoc(doc(db, "leads", "l2"), { valor: 9999 }));
  await assertSucceeds(updateDoc(doc(db, "leads", "l2"), { notas: "entregue" }));
  await semRegra(d => setDoc(doc(d, "leads", "l3"), { nome: "Caio", etapa: "FOLLOW-UP", respEmail: PEDRO, resp: "Pedro" }));
  await assertFails(updateDoc(doc(db, "leads", "l3"), { respEmail: ANA, resp: "Ana" }));
  await assertSucceeds(deleteDoc(doc(como(ADRIANO), "leads", "l2")));
});
test("funil: a equipe vê e mexe só nos leads livres e nos seus", async () => {
  await semRegra(d => setDoc(doc(d, "leads", "l9"), { nome: "Do Pedro", etapa: "FOLLOW-UP", respEmail: PEDRO, resp: "Pedro" }));
  const db = como(ANA);
  await assertSucceeds(getDoc(doc(db, "leads", "l1"))); // livre
  await assertFails(getDoc(doc(db, "leads", "l9"))); // de outra pessoa
  await assertFails(updateDoc(doc(db, "leads", "l9"), { notas: "x" }));
  await assertSucceeds(getDocs(query(collection(db, "leads"), where("respEmail", "==", ANA))));
  await assertSucceeds(
    getDocs(query(collection(db, "leads"), where("respEmail", "==", ""), where("etapa", "in", ["NOVO LEAD", "FOLLOW-UP"])))
  );
  await assertFails(getDocs(query(collection(db, "leads"), where("etapa", "in", ["NOVO LEAD", "FOLLOW-UP"]))));
});
test("becas: depois da reserva, só a Luciana e o Adriano mudam (a equipe só pede a exclusão)", async () => {
  await semRegra(d => setDoc(doc(d, "becas", "b5"), { cliente: "Da Ana", valor: 100, pago: 0, status: "reservado", respEmail: ANA }));
  const db = como(ANA);
  await assertFails(getDoc(doc(db, "becas", "b1"))); // sem dono: não é dela
  await assertFails(updateDoc(doc(db, "becas", "b5"), { valor: 10 }));
  await assertFails(updateDoc(doc(db, "becas", "b5"), { pago: 600, status: "retirado" }));
  await assertSucceeds(updateDoc(doc(db, "becas", "b5"), { excluido: { porEmail: ANA, motivo: "duplicado" } }));
  await assertFails(deleteDoc(doc(db, "becas", "b5")));
  await assertSucceeds(updateDoc(doc(como(LUCIANA), "becas", "b5"), { status: "retirado" }));
});
test("PR: equipe não apaga aluno (só pede a exclusão); o admin apaga", async () => {
  await assertFails(deleteDoc(doc(como(ANA), "repasse", "r1")));
  await assertFails(deleteDoc(doc(como(ANA), "repasse", "r2")));
  await assertSucceeds(deleteDoc(doc(como(ADRIANO), "repasse", "r1")));
});

test("formatura: a equipe registra a venda depois das fotos de quem ainda não comprou, mas não mexe em quem já comprou", async () => {
  const db = como(PEDRO);
  await semRegra(d =>
    setDoc(doc(d, "formandos", "f5"), {
      instId: "i1",
      nome: "SEM KIT",
      status: "semkit",
      valor: 0,
      parcelas: 1,
      pagas: 0,
      pagamentos: [],
      respEmail: PEDRO
    })
  );
  await assertSucceeds(
    updateDoc(doc(db, "formandos", "f5"), {
      status: "ativo",
      kitId: "k04",
      kit: "Kit 04",
      venda: "pos",
      valor: 1100,
      parcelas: 6,
      primeiroVenc: "2026-11-05",
      proxVenc: "2026-11-05",
      vendidoEm: "2026-10-26"
    })
  );
  await assertFails(updateDoc(doc(db, "formandos", "f5"), { valor: 1 })); // agora já comprou
  await assertFails(updateDoc(doc(db, "formandos", "f1"), { entregueEm: "2026-10-26" }));
  await assertFails(updateDoc(doc(db, "formandos", "f1"), { devolucao: { valor: 10 } }));
});
test("valores da turma (kits e contrato) só o admin muda", async () => {
  await assertFails(updateDoc(doc(como(PEDRO), "instituicoes", "i1"), { kits: [{ id: "k04", ant: { valor: 1, parcelas: 1 } }] }));
  await assertFails(updateDoc(doc(como(PEDRO), "instituicoes", "i1"), { contratoTurma: { inicio: "2026-06-05" } }));
  await assertSucceeds(
    updateDoc(doc(como(ADRIANO), "instituicoes", "i1"), { kits: [], contratoTurma: { inicio: "2026-06-05", fotosProntasEm: "2026-12-01" } })
  );
});

test("PR: a equipe inclui aluno à mão na fila ou separado para si, mas não como venda", async () => {
  // (19/11/2026) a equipe só inclui aluno para si (sem dono, só o Adriano)
  await assertFails(setDoc(doc(como(ANA), "repasse", "n1"), { nome: "NOVO", ano: 2099, etapa: "NA FILA", resp: "", respEmail: "" }));
  await assertSucceeds(
    setDoc(doc(como(ANA), "repasse", "n1b"), { nome: "NOVO", ano: 2099, etapa: "INCOMPLETO", resp: "Ana", respEmail: ANA })
  );
  await assertSucceeds(
    setDoc(doc(como(PEDRO), "repasse", "n2"), { nome: "NOVO 2", ano: 2099, etapa: "SEPARADO", resp: "Pedro", respEmail: PEDRO })
  );
  await assertFails(setDoc(doc(como(PEDRO), "repasse", "n3"), { nome: "NOVO 3", ano: 2099, etapa: "PAGO", valor: 350, respEmail: PEDRO }));
  await assertFails(setDoc(doc(como(PEDRO), "repasse", "n4"), { nome: "NOVO 4", ano: 2099, etapa: "SEPARADO", respEmail: ANA }));
  await assertFails(setDoc(doc(como(PEDRO), "repasse", "n5"), { nome: "NOVO 5", ano: 2020, etapa: "NA FILA", respEmail: "" }));
});

test("funil: a equipe não cria lead já fechado nem em nome de outra pessoa", async () => {
  await assertSucceeds(setDoc(doc(como(ANA), "leads", "n1"), { nome: "Novo", etapa: "NOVO LEAD", respEmail: ANA }));
  await assertFails(setDoc(doc(como(ANA), "leads", "n2"), { nome: "Falso", etapa: "FECHADO", valor: 99999, respEmail: ANA }));
  await assertFails(setDoc(doc(como(ANA), "leads", "n3"), { nome: "Outro", etapa: "NOVO LEAD", respEmail: PEDRO }));
  await assertSucceeds(setDoc(doc(como(ADRIANO), "leads", "n4"), { nome: "Venda balcão", etapa: "FECHADO", valor: 450 }));
});

test("funil: venda fechada pela equipe entra a conferir e só o admin confere", async () => {
  await setDoc(doc(como(ADRIANO), "leads", "c1"), { nome: "Cliente", etapa: "PROPOSTA ENVIADA", respEmail: ANA });
  // fechar sem marcar "a conferir" não pode
  await assertFails(updateDoc(doc(como(ANA), "leads", "c1"), { etapa: "FECHADO", valor: 500, fechadoEm: "2026-10-01" }));
  await assertSucceeds(
    updateDoc(doc(como(ANA), "leads", "c1"), { etapa: "FECHADO", valor: 500, fechadoEm: "2026-10-01", conferido: false })
  );
  // a equipe não confere a própria venda nem muda o valor
  await assertFails(updateDoc(doc(como(ANA), "leads", "c1"), { conferido: true }));
  await assertFails(updateDoc(doc(como(ANA), "leads", "c1"), { valor: 5000 }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "leads", "c1"), { conferido: true }));
});

test("PR: quem é da Linha de Frente confere se o aluno já existe antes de incluir", async () => {
  // aluno que não existe: pode conferir (para o "+ Aluno" não sobrescrever ninguém)
  await assertSucceeds(getDoc(doc(como(PEDRO), "repasse", "nao-existe")));
  // aluno de ano anterior continua fora do alcance da Linha de Frente
  await semRegra(db => setDoc(doc(db, "repasse", "antigo"), { nome: "X", ano: 2000, etapa: "NA FILA", respEmail: "" }));
  await assertFails(getDoc(doc(como(PEDRO), "repasse", "antigo")));
});

test("atividades da equipe: cada um grava a sua; só o admin lê", async () => {
  const a = {
    tipo: "hoje",
    texto: "colocou Bruno para hoje",
    n: 1,
    lista: "pr",
    por: "Pedro",
    email: PEDRO,
    dia: "2026-11-10",
    em: "2026-11-10T12:00:00Z"
  };
  await assertSucceeds(setDoc(doc(como(PEDRO), "atividades", "a1"), a));
  await assertFails(setDoc(doc(como(PEDRO), "atividades", "a2"), { ...a, email: ANA }));
  await assertFails(setDoc(doc(como(PEDRO), "atividades", "a3"), { ...a, texto: "x".repeat(201) }));
  await assertFails(setDoc(doc(como(PEDRO), "atividades", "a4"), { ...a, extra: 1 }));
  await assertFails(getDoc(doc(como(PEDRO), "atividades", "a1")));
  await assertSucceeds(getDoc(doc(como(ADRIANO), "atividades", "a1")));
  await assertSucceeds(deleteDoc(doc(como(ADRIANO), "atividades", "a1")));
});

test("erros do app: cada um grava o seu (curto); só o admin lê", async () => {
  const e = { onde: "viewAgenda", msg: "x is undefined", pilha: "", email: PEDRO, tela: "#agenda", app: "teste", em: "2026-10-27" };
  await assertSucceeds(setDoc(doc(como(PEDRO), "erros", "e1"), e));
  await assertFails(setDoc(doc(como(PEDRO), "erros", "e2"), { ...e, email: ANA }));
  await assertFails(setDoc(doc(como(PEDRO), "erros", "e3"), { ...e, msg: "x".repeat(301) }));
  await assertFails(setDoc(doc(como(PEDRO), "erros", "e4"), { ...e, extra: "dado pessoal" }));
  await assertFails(getDoc(doc(como(PEDRO), "erros", "e1")));
  await assertSucceeds(getDoc(doc(como(ADRIANO), "erros", "e1")));
});

test("pedido de aluno repetido: a equipe pede e vê só o seu; só o admin decide", async () => {
  const meu = "pr_r2_pedro-vendas-com",
    ped = { tipo: "pr-repetido", alvoId: "r2", aluno: "Bruno", porEmail: PEDRO, status: "pendente" };
  await assertSucceeds(getDoc(doc(como(PEDRO), "pedidos", meu))); // ainda não existe: pode conferir o seu
  await assertFails(getDoc(doc(como(PEDRO), "pedidos", "pr_r2_ana-equipe-com"))); // o de outra pessoa, não
  await assertSucceeds(setDoc(doc(como(PEDRO), "pedidos", meu), ped));
  await assertFails(setDoc(doc(como(PEDRO), "pedidos", "pr_r9_pedro-vendas-com"), { ...ped, porEmail: ANA }));
  await assertFails(setDoc(doc(como(PEDRO), "pedidos", "pr_r9_ana-equipe-com"), ped));
  await assertFails(setDoc(doc(como(PEDRO), "pedidos", "pr_r8_pedro-vendas-com"), { ...ped, status: "aprovado" }));
  await assertFails(updateDoc(doc(como(PEDRO), "pedidos", meu), { status: "aprovado" }));
  await assertFails(getDoc(doc(como(ANA), "pedidos", meu)));
  // pendente não se "repede"; decidido, sim
  await assertFails(setDoc(doc(como(PEDRO), "pedidos", meu), { ...ped, aluno: "Outro" }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "pedidos", meu), { status: "negado" }));
  await assertSucceeds(updateDoc(doc(como(PEDRO), "pedidos", meu), { visto: true }));
  await assertSucceeds(setDoc(doc(como(PEDRO), "pedidos", meu), ped));
  await assertFails(deleteDoc(doc(como(PEDRO), "pedidos", meu)));
  // aviso de aluno que passou para outra pessoa: só o admin cria; o dono do aviso só marca que viu
  const aviso = "aviso_r2_pedro-vendas-com";
  await assertSucceeds(setDoc(doc(como(ADRIANO), "pedidos", aviso), { tipo: "pr-transferido", porEmail: PEDRO, status: "aviso" }));
  await assertFails(updateDoc(doc(como(PEDRO), "pedidos", aviso), { status: "pendente" }));
  await assertSucceeds(updateDoc(doc(como(PEDRO), "pedidos", aviso), { visto: true }));
});

const semearFone = () => semRegra(d => setDoc(doc(d, "fones", "21911112222"), { alunos: { r1: { nome: "LIA", ano: 2025 } } }));
test("índice de telefones 1: a equipe do PR lê; quem não é do PR, não", async () => {
  await semearFone();
  await assertSucceeds(getDoc(doc(como(PEDRO), "fones", "21911112222")));
  await assertFails(getDoc(doc(como(NOVO), "fones", "21911112222")));
});
test("índice de telefones 2: cria um telefone novo", async () => {
  await assertSucceeds(setDoc(doc(como(PEDRO), "fones", "21900000000"), { alunos: { r9: { nome: "LIA", ano: 2026 } } }, { merge: true }));
});
test("índice de telefones 3: acrescenta um aluno num telefone que já existe", async () => {
  await semearFone();
  await assertSucceeds(setDoc(doc(como(PEDRO), "fones", "21911112222"), { alunos: { r9: { nome: "LIA", ano: 2026 } } }, { merge: true }));
});
test("índice de telefones 4: não troca nem apaga", async () => {
  await semearFone();
  await assertFails(setDoc(doc(como(PEDRO), "fones", "21911112222"), { alunos: { r1: { nome: "OUTRA", ano: 2025 } } }, { merge: true }));
  await assertFails(setDoc(doc(como(PEDRO), "fones", "21911112222"), { alunos: {} }));
  await assertFails(deleteDoc(doc(como(PEDRO), "fones", "21911112222")));
});

test("Dashboard: a equipe lê só o próprio desempenho", async () => {
  await semRegra(async d => {
    await setDoc(doc(d, "resumos", "dashboard"), { total: 1 });
    await setDoc(doc(d, "resumos", "pessoa_pedro-vendas-com"), { email: PEDRO });
    await setDoc(doc(d, "resumos", "pessoa_ana-equipe-com"), { email: ANA });
  });
  await assertSucceeds(getDoc(doc(como(PEDRO), "resumos", "pessoa_pedro-vendas-com")));
  await assertFails(getDoc(doc(como(PEDRO), "resumos", "pessoa_ana-equipe-com")));
  await assertFails(getDoc(doc(como(PEDRO), "resumos", "dashboard")));
  await assertFails(setDoc(doc(como(PEDRO), "resumos", "pessoa_pedro-vendas-com"), { email: PEDRO, meses: {} }));
});
test("ID do aluno: quem cadastra aluno reserva o próximo número; o contador só sobe", async () => {
  await semRegra(d => setDoc(doc(d, "ids", "26ALFA"), { ultimo: 5 }));
  const db = como(PEDRO);
  await assertSucceeds(getDoc(doc(db, "ids", "26ALFA")));
  await assertSucceeds(setDoc(doc(db, "ids", "26ALFA"), { ultimo: 6 }));
  await assertFails(setDoc(doc(db, "ids", "26ALFA"), { ultimo: 3 }));
  await assertFails(setDoc(doc(db, "ids", "26ALFA"), { ultimo: 7, outro: 1 }));
  await assertSucceeds(setDoc(doc(db, "ids", "26BETA"), { ultimo: 1 }));
  await assertFails(deleteDoc(doc(db, "ids", "26ALFA")));
  await assertFails(getDoc(doc(como(NOVO), "ids", "26ALFA")));
});

// As mesmas consultas que o app faz para quem é da equipe (se a regra recusar, a pessoa veria erro na tela)
const ANO = new Date().getFullYear();
const c = (db, n) => collection(db, n);
test("formulário do site: sem login só cria lead novo do site, sem dono e com os campos certos", async () => {
  const anon = env.unauthenticatedContext().firestore();
  const lead = {
    nome: "Érica Souza",
    telefone: "(21) 98888-7777",
    email: "erica@mail.com",
    servico: "Formatura individual (externo)",
    origem: "Site",
    etapa: "NOVO LEAD",
    followup: "2026-10-28",
    notas: "Pelo site (Contato).",
    resp: "",
    respEmail: "",
    nomeBusca: "ERICA SOUZA",
    criadoEm: "2026-10-28T12:00:00.000Z",
    atualizadoEm: "2026-10-28T12:00:00.000Z",
    tentativas: 0,
    valor: 0
  };
  const site = env.authenticatedContext("site-z7").firestore();
  await assertFails(setDoc(doc(anon, "leads", "site0"), lead)); // (27/12/2026) sem login não grava mais
  await assertFails(setDoc(doc(env.authenticatedContext("outra-conta").firestore(), "leads", "site0"), lead));
  await assertSucceeds(setDoc(doc(site, "leads", "site1"), lead));
  await assertFails(setDoc(doc(site, "leads", "site2"), { ...lead, etapa: "FECHADO", valor: 500 }));
  await assertFails(setDoc(doc(site, "leads", "site3"), { ...lead, respEmail: ANA, resp: "Ana" }));
  await assertFails(setDoc(doc(site, "leads", "site4"), { ...lead, origem: "WhatsApp" }));
  await assertFails(setDoc(doc(site, "leads", "site5"), { ...lead, conferido: true }));
  await assertFails(setDoc(doc(site, "leads", "site6"), { ...lead, notas: "x".repeat(1600) }));
  // sem login não lê, não muda e não apaga
  await assertFails(getDoc(doc(anon, "leads", "site1")));
  await assertFails(updateDoc(doc(anon, "leads", "site1"), { nome: "Outro" }));
  await assertFails(deleteDoc(doc(anon, "leads", "site1")));
  // o acesso do site só cria: não lê, não muda, não apaga e não entra no resto do app
  await assertFails(getDoc(doc(site, "leads", "site1")));
  await assertFails(updateDoc(doc(site, "leads", "site1"), { nome: "Outro" }));
  await assertFails(deleteDoc(doc(site, "leads", "site1")));
  for (const c of ["repasse", "formandos", "usuarios", "config", "becas", "medidasBeca", "instituicoes"])
    await assertFails(getDocs(query(collection(site, c), limit(1))));
  // a equipe do Funil vê o lead do site (livre) e pode assumir
  await assertSucceeds(getDoc(doc(como(ANA), "leads", "site1")));
});
test("ID do ensaio: quem só tem o Funil dá o ID à venda fechada; depois a equipe não troca", async () => {
  const SO_FUNIL = "funil@equipe.com";
  await semRegra(async d => {
    await setDoc(doc(d, "usuarios", SO_FUNIL), { nome: "Fê", papel: "equipe", ativo: true, modulos: ["funil"] });
    await setDoc(doc(d, "leads", "e1"), {
      nome: "Cliente",
      etapa: "FECHADO",
      valor: 500,
      fechadoEm: "2026-10-01",
      conferido: false,
      respEmail: SO_FUNIL
    });
  });
  const db = como(SO_FUNIL);
  await assertSucceeds(getDoc(doc(db, "ids", "ensaio_26EST")));
  await assertSucceeds(setDoc(doc(db, "ids", "ensaio_26EST"), { ultimo: 1 }));
  await assertSucceeds(updateDoc(doc(db, "leads", "e1"), { codigoEnsaio: "001-EST-26" }));
  await assertFails(updateDoc(doc(db, "leads", "e1"), { codigoEnsaio: "009-EST-26" }));
  await assertFails(setDoc(doc(db, "ids", "ensaio_26EST"), { ultimo: 1 }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "leads", "e1"), { codigoEnsaio: "002-EST-26" }));
});
test("consultas da equipe 1: Funil (leads livres e os seus)", async () => {
  const db = como(ANA);
  await assertSucceeds(
    getDocs(query(c(db, "leads"), where("respEmail", "==", ""), where("etapa", "in", ["NOVO LEAD", "FOLLOW-UP"]), limit(2000)))
  );
  await assertSucceeds(getDocs(query(c(db, "leads"), where("respEmail", "==", ANA), limit(2000))));
  await assertFails(getDocs(query(c(db, "leads"), where("etapa", "in", ["NOVO LEAD"]), limit(2000))));
});
test("consultas da equipe 2: carteira de colégios, formandos e contagens da tela inicial", async () => {
  for (const em of [PEDRO, FORM]) {
    const db = como(em);
    await assertSucceeds(getDocs(query(c(db, "instituicoes"), where("respEmail", "in", ["", em]), limit(3000))));
    await assertSucceeds(getDocs(query(c(db, "formandos"), where("respEmail", "==", em), limit(3000))));
  }
  // sigla do colégio no "+ Aluno": procura o colégio pelo nome, dentro da carteira
  await assertSucceeds(
    getDocs(query(c(como(PEDRO), "instituicoes"), where("nomeBusca", "==", "ALFA"), where("respEmail", "in", ["", PEDRO]), limit(1)))
  );
  // só formaturas: lê as turmas da carteira (card Formaturas), mas não mexe no cadastro do colégio
  await assertSucceeds(getDoc(doc(como(FORM), "instituicoes", "i2")));
  await assertFails(updateDoc(doc(como(FORM), "instituicoes", "i2"), { notas: "x" }));
  const p = como(PEDRO);
  await assertSucceeds(getCountFromServer(query(c(p, "agenda"), where("status", "==", "pendente"))));
  await assertSucceeds(getDocs(query(c(p, "agenda"), where("data", ">=", "2026-01-01"), orderBy("data"), limit(400))));
  await assertSucceeds(getDocs(query(c(p, "ensaios"), where("data", ">=", "2026-01-01"), orderBy("data"), limit(600))));
  // becas: a equipe consulta pela carteira (os seus e os sem dono); o estoque vem de becasUso
  await assertSucceeds(getDocs(query(c(como(ANA), "becas"), where("respEmail", "==", ANA), limit(3000))));
  await assertFails(getDocs(query(c(como(ANA), "becas"), where("respEmail", "in", ["", ANA]), limit(3000))));
  await assertFails(getDocs(query(c(como(ANA), "becas"), where("status", "in", ["reservado", "retirado"]), limit(500))));
  await assertSucceeds(getDocs(c(como(ANA), "becasUso")));
});
test("consultas da equipe 3: PR da Linha de Frente (só o ano atual)", async () => {
  const db = como(PEDRO);
  // (19/11/2026) a equipe só lê os alunos dela: sem o filtro dela, a fila e os dos outros, não
  await assertFails(
    getDocs(query(c(db, "repasse"), where("ano", "==", ANO), where("etapa", "in", ["SEPARADO", "CONTATADO", "INTERESSADO"]), limit(300)))
  );
  await assertFails(getCountFromServer(query(c(db, "repasse"), where("etapa", "==", "NA FILA"), where("ano", "==", ANO))));
  await assertFails(getDocs(query(c(db, "repasse"), where("nomeBusca", "==", "LIA"), where("ano", "==", ANO), limit(20))));
  await assertSucceeds(
    getDocs(query(c(db, "repasse"), where("nomeBusca", "==", "LIA"), where("ano", "==", ANO), where("respEmail", "==", PEDRO), limit(20)))
  );
  await assertSucceeds(getDocs(query(c(db, "repasse"), where("ano", "==", ANO), where("respEmail", "==", PEDRO), limit(3000))));
  await assertSucceeds(
    getDocs(
      query(c(db, "repasse"), where("ano", "==", ANO), where("etapa", "==", "INCOMPLETO"), where("respEmail", "==", PEDRO), limit(200))
    )
  );
  await assertSucceeds(getDocs(query(c(db, "pedidos"), where("porEmail", "==", PEDRO), limit(30))));
  await assertSucceeds(getDoc(doc(db, "fones", "21911112222")));
  // sem o filtro do ano, a Linha de Frente não lê o PR
  await assertFails(getDocs(query(c(db, "repasse"), where("escola", "in", ["ALFA"]), limit(3000))));
});
test("consultas da equipe 4: Repasse (todos os anos) e ID do aluno", async () => {
  const db = como(ANA);
  // (19/11/2026) só a lista dela
  await assertFails(getDocs(query(c(db, "repasse"), where("escola", "in", ["ALFA", "Alfa"]), limit(3000))));
  await assertFails(getDocs(query(c(db, "repasse"), where("codigoBusca", "in", ["26ALFA01", "ALFA01"]), limit(30))));
  await assertSucceeds(getDocs(query(c(db, "repasse"), where("respEmail", "==", ANA), limit(3000))));
  await assertSucceeds(setDoc(doc(db, "ids", "26ALFA"), { ultimo: 1 }));
  await assertSucceeds(setDoc(doc(como(FORM), "ids", "26BETA"), { ultimo: 1 }));
});
test("consultas da equipe 5: PR só com os contatos da pessoa (abas e números)", async () => {
  await assertSucceeds(
    getDocs(
      query(
        c(como(ANA), "repasse"),
        where("respEmail", "==", ANA),
        where("etapa", "in", ["SEPARADO", "CONTATADO", "INTERESSADO", "ENTREGUE"]),
        limit(500)
      )
    )
  );
  await assertSucceeds(
    getDocs(
      query(
        c(como(PEDRO), "repasse"),
        where("ano", "==", ANO),
        where("respEmail", "==", PEDRO),
        where("etapa", "in", ["SEPARADO"]),
        limit(300)
      )
    )
  );
});
test("WhatsApp de trabalho: a pessoa pede a troca dos próprios números; só o admin autoriza", async () => {
  const p = como(PEDRO);
  await assertSucceeds(
    setDoc(doc(p, "numeros", PEDRO), { numeros: ["21999998888"], status: "pendente", pedidoEm: "2026-10-27", nome: "Pedro" })
  );
  // não se autoriza sozinho, não pede por outra pessoa e não muda o próprio cadastro
  await assertFails(setDoc(doc(p, "numeros", PEDRO), { numeros: ["21999998888"], status: "aprovado", pedidoEm: "x", nome: "Pedro" }));
  await assertFails(setDoc(doc(p, "numeros", ANA), { numeros: ["21999998888"], status: "pendente", pedidoEm: "x", nome: "Pedro" }));
  await assertFails(updateDoc(doc(p, "usuarios", PEDRO), { numeros: ["21999998888"] }));
  await assertFails(getDoc(doc(p, "numeros", ANA)));
  // o admin autoriza; a pessoa só marca que viu
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "usuarios", PEDRO), { numeros: ["21999998888"] }));
  await assertSucceeds(
    updateDoc(doc(como(ADRIANO), "numeros", PEDRO), { status: "aprovado", decididoEm: "x", decididoPor: "Adriano", visto: false })
  );
  await assertSucceeds(updateDoc(doc(p, "numeros", PEDRO), { visto: true }));
  await assertFails(updateDoc(doc(p, "numeros", PEDRO), { numeros: ["21900000000"] })); // depois de liberado, não troca sozinho
  await assertSucceeds(getDocs(query(c(como(ADRIANO), "numeros"), where("status", "==", "pendente"), limit(50))));
});

test("estoque: a equipe só mexe no físico e no reservado, nunca negativo nem reservado acima do físico", async () => {
  await semRegra(db => setDoc(doc(db, "produtos", "paspatur"), { nome: "Paspatur", preco: 30, fisico: 5, reservado: 1 }));
  const db = como(ANA);
  await assertSucceeds(updateDoc(doc(db, "produtos", "paspatur"), { fisico: 6, atualizadoEm: "x" }));
  await assertFails(updateDoc(doc(db, "produtos", "paspatur"), { fisico: -1 }));
  await assertFails(updateDoc(doc(db, "produtos", "paspatur"), { reservado: 9 }));
  await assertFails(updateDoc(doc(db, "produtos", "paspatur"), { preco: 1 }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "produtos", "paspatur"), { preco: 35 }));
});

test("formatura: Caído só com motivo; só o Adriano tira do Caído; a equipe não apaga", async () => {
  await semRegra(async db => {
    await setDoc(doc(db, "formaturaAlunos", "a1"), { nome: "ANA", etapa: "SEPARADO", seg: "lf", resp: "Fabi", respEmail: FORM });
    await setDoc(doc(db, "formaturaAlunos", "a2"), { nome: "CAIO", etapa: "CAÍDO", seg: "lf", caidoMotivo: "x", resp: "", respEmail: "" });
  });
  const db = como(FORM);
  await assertFails(updateDoc(doc(db, "formaturaAlunos", "a1"), { etapa: "CAÍDO" }));
  await assertSucceeds(updateDoc(doc(db, "formaturaAlunos", "a1"), { etapa: "CAÍDO", caidoMotivo: "Mudou de escola" }));
  await assertFails(updateDoc(doc(db, "formaturaAlunos", "a2"), { etapa: "NA FILA" }));
  await assertFails(updateDoc(doc(db, "formaturaAlunos", "a1"), { seg: "rep" }));
  await assertFails(deleteDoc(doc(db, "formaturaAlunos", "a1")));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "formaturaAlunos", "a2"), { etapa: "NA FILA", resgateObs: "ok" }));
  await assertFails(getDoc(doc(como(ANA), "contratos", "i1")));
  // ficha do contrato: só dos colégios da própria carteira ou sem responsável (11/11/2026)
  await assertSucceeds(setDoc(doc(db, "contratos", "i2"), { numero: "2" }));
  await assertFails(setDoc(doc(db, "contratos", "i1"), { numero: "1" }));
  await semRegra(x => setDoc(doc(x, "contratos", "i1"), { numero: "1" }));
  await assertFails(getDoc(doc(db, "contratos", "i1")));
  await assertSucceeds(getDoc(doc(como(PEDRO), "contratos", "i1")));
});

test("edições da equipe: cria o aviso só com o próprio e-mail; só o admin lê e marca como visto", async () => {
  const db = como(ANA);
  await assertSucceeds(setDoc(doc(db, "edicoes", "e1"), { aluno: "BIA", porEmail: ANA, visto: false }));
  await assertFails(setDoc(doc(db, "edicoes", "e2"), { aluno: "BIA", porEmail: PEDRO, visto: false }));
  await assertFails(getDoc(doc(db, "edicoes", "e1")));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "edicoes", "e1"), { visto: true }));
});

test("PR: Caído só com motivo e só o admin resgata", async () => {
  await semRegra(db => setDoc(doc(db, "repasse", "r3"), { nome: "DUDA", ano: 2099, etapa: "SEPARADO", resp: "Ana", respEmail: ANA }));
  const db = como(ANA);
  await assertFails(updateDoc(doc(db, "repasse", "r3"), { etapa: "CAÍDO" }));
  await assertSucceeds(updateDoc(doc(db, "repasse", "r3"), { etapa: "CAÍDO", caidoMotivo: "Já comprou" }));
  await assertFails(updateDoc(doc(db, "repasse", "r3"), { etapa: "NA FILA" }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "repasse", "r3"), { etapa: "NA FILA", resgateObs: "ok" }));
});

// Contrato do colégio (Aluguel de becas): quem fechou mexe; dinheiro com o representante só o admin confirma
test("contrato do colégio: o representante cria o dele e não muda o valor depois", async () => {
  const ana = como(ANA);
  await assertSucceeds(
    setDoc(doc(ana, "contratosColegio", "i3_2026"), { instId: "i3", ano: 2026, respEmail: ANA, valor: 150, quemPaga: "alunos" })
  );
  await assertFails(setDoc(doc(ana, "contratosColegio", "i1_2026"), { instId: "i1", ano: 2026, respEmail: PEDRO, valor: 150 }));
  await assertSucceeds(updateDoc(doc(ana, "contratosColegio", "i3_2026"), { entrega: { data: "2026-12-12", com: "Márcia" } }));
  await assertFails(updateDoc(doc(ana, "contratosColegio", "i3_2026"), { valor: 99 }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "contratosColegio", "i3_2026"), { valor: 99 }));
  await assertFails(updateDoc(doc(como(PEDRO), "contratosColegio", "i3_2026"), { obs: "x" }));
});
test("contrato do colégio: cada representante lê só os contratos que fechou (e os pagamentos deles)", async () => {
  await semRegra(async db => {
    await setDoc(doc(db, "usuarios", "bia@equipe.com"), { nome: "Bia", papel: "equipe", ativo: true, modulos: ["becas"] });
    await setDoc(doc(db, "contratosColegio", "i3_2026"), { instId: "i3", ano: 2026, respEmail: ANA, valor: 150 });
    await setDoc(doc(db, "contratosColegio", "i3_2026", "pagamentos", "p1"), { valor: 50, porEmail: ANA });
  });
  const bia = como("bia@equipe.com");
  await assertSucceeds(getDoc(doc(como(ANA), "contratosColegio", "i3_2026")));
  await assertSucceeds(getDocs(collection(como(ANA), "contratosColegio", "i3_2026", "pagamentos")));
  await assertFails(getDoc(doc(bia, "contratosColegio", "i3_2026")));
  await assertFails(getDocs(collection(bia, "contratosColegio", "i3_2026", "pagamentos")));
  await assertSucceeds(getDoc(doc(bia, "contratosColegio", "i9_2026"))); // ainda não existe: pode conferir para criar
  await assertSucceeds(getDoc(doc(como(ADRIANO), "contratosColegio", "i3_2026")));
});
test("contrato do colégio: pagamentos e repasse", async () => {
  await semRegra(db => setDoc(doc(db, "contratosColegio", "i3_2026"), { instId: "i3", ano: 2026, respEmail: ANA }));
  const ana = como(ANA);
  const pag = id => doc(ana, "contratosColegio", "i3_2026", "pagamentos", id);
  await assertSucceeds(setDoc(pag("p1"), { valor: 120, recebidoPor: "colegio", repassadoEm: "", conferido: false, porEmail: ANA }));
  await assertSucceeds(updateDoc(pag("p1"), { repassadoEm: "2026-11-05" }));
  await assertFails(updateDoc(pag("p1"), { conferido: true }));
  await assertSucceeds(setDoc(pag("p2"), { valor: 50, recebidoPor: "representante", repassadoEm: "", conferido: false, porEmail: ANA }));
  await assertSucceeds(updateDoc(pag("p2"), { repasseAvisadoEm: "2026-11-07" }));
  await assertFails(updateDoc(pag("p2"), { repassadoEm: "2026-11-07" }));
  await assertFails(updateDoc(pag("p2"), { recebidoPor: "estudio" }));
  await assertFails(
    setDoc(pag("p3"), { valor: 50, recebidoPor: "representante", repassadoEm: "2026-11-07", conferido: false, porEmail: ANA })
  );
  const adm = doc(como(ADRIANO), "contratosColegio", "i3_2026", "pagamentos", "p2");
  await assertSucceeds(updateDoc(adm, { repassadoEm: "2026-11-08", conferido: true }));
  await assertFails(updateDoc(pag("p2"), { comprovante: "x" }));
  await assertFails(deleteDoc(pag("p1")));
});

test("link da prévia no site: quem tem o código lê; a página só soma visitas e cliques", async () => {
  const d = {
    nome: "Maria Santos",
    escola: "Colégio Teste",
    kit: "pr",
    idade: "adulto",
    fotos: ["a1", "a2"],
    preco: "R$ 350,00",
    por: "Pedro",
    criadoEm: "2026-11-11T12:00:00Z",
    ate: "2027-02-09T12:00:00Z",
    ateTs: new Date(Date.now() + 11 * 36e5),
    vistos: 0,
    cliques: 0,
    vistoEm: null,
    cliqueEm: null
  };
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(como(PEDRO), "previasSite", "abcde23456"), d));
  await assertFails(setDoc(doc(como(PEDRO), "previasSite", "abcde23457"), { ...d, vistos: 5 }));
  await assertFails(setDoc(doc(como(PEDRO), "previasSite", "abcde23458"), { ...d, tel: "21999998888" }));
  await assertFails(setDoc(doc(anon, "previasSite", "abcde23459"), d));
  // a página (sem login): lê pelo código, não lista
  await assertSucceeds(getDoc(doc(anon, "previasSite", "abcde23456")));
  await assertFails(getDocs(collection(anon, "previasSite")));
  await assertFails(getDocs(collection(como(PEDRO), "previasSite")));
  // soma +1 com a hora do servidor; nada além disso
  await assertSucceeds(updateDoc(doc(anon, "previasSite", "abcde23456"), { vistos: increment(1), vistoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(anon, "previasSite", "abcde23456"), { cliques: increment(1), cliqueEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(anon, "previasSite", "abcde23456"), { vistos: increment(5), vistoEm: serverTimestamp() }));
  await assertFails(
    updateDoc(doc(anon, "previasSite", "abcde23456"), { vistos: increment(1), vistoEm: serverTimestamp(), preco: "R$ 1,00" })
  );
  await assertFails(updateDoc(doc(anon, "previasSite", "abcde23456"), { preco: "R$ 1,00" }));
  // a equipe atualiza fotos e preço, mas não mexe nas contagens
  await assertSucceeds(updateDoc(doc(como(PEDRO), "previasSite", "abcde23456"), { fotos: ["b1"], preco: "R$ 300,00" }));
  await assertFails(updateDoc(doc(como(PEDRO), "previasSite", "abcde23456"), { vistos: 0 }));
  await assertFails(deleteDoc(doc(como(PEDRO), "previasSite", "abcde23456")));
  await assertSucceeds(deleteDoc(doc(como(ADRIANO), "previasSite", "abcde23456")));
});

test("link da prévia do PR com as 3 opções: Paspatur, Kit PR e Kit Completo (15/12/2026)", async () => {
  const d = {
    nome: "Maria Santos",
    escola: "Colégio Teste",
    kit: "kits",
    idade: "adulto",
    fotos: ["a1"],
    preco: "R$ 270,00",
    cartao: "R$ 299,70 no cartão · até 3x sem juros",
    precoPas: "R$ 155,00",
    cartaoPas: "R$ 174,00 no cartão · até 2x sem juros",
    precoPR: "R$ 270,00",
    cartaoPR: "R$ 299,70 no cartão · até 3x sem juros",
    precoComp: "R$ 360,00",
    cartaoComp: "R$ 399,90 no cartão · até 3x sem juros",
    frete: "pr,completo",
    destaque: "pr",
    por: "Pedro",
    criadoEm: "2026-12-15T12:00:00Z",
    ate: "2027-02-09T12:00:00Z",
    ateTs: new Date(Date.now() + 11 * 36e5),
    vistos: 0,
    cliques: 0,
    vistoEm: null,
    cliqueEm: null
  };
  await assertSucceeds(setDoc(doc(como(PEDRO), "previasSite", "kits234567"), d));
  // sem um dos preços ou com o destaque errado: recusa
  const { precoComp, ...semComp } = d;
  void precoComp;
  await assertFails(setDoc(doc(como(PEDRO), "previasSite", "kits234568"), semComp));
  await assertFails(setDoc(doc(como(PEDRO), "previasSite", "kits234569"), { ...d, destaque: "outro" }));
  // o link antigo (um kit só) passa a ter as 3 opções quando o vendedor manda de novo
  const antigo = { ...d, kit: "pr" };
  ["precoPas", "cartaoPas", "precoPR", "cartaoPR", "precoComp", "cartaoComp", "frete", "destaque"].forEach(k => delete antigo[k]);
  await assertSucceeds(setDoc(doc(como(PEDRO), "previasSite", "kits234570"), antigo));
  const { nome, escola, idade, por, criadoEm, vistos, cliques, vistoEm, cliqueEm, ...novo } = d;
  void [nome, escola, idade, por, criadoEm, vistos, cliques, vistoEm, cliqueEm];
  await assertSucceeds(updateDoc(doc(como(PEDRO), "previasSite", "kits234570"), novo));
});

test("link da prévia: vale 12 horas; depois o banco recusa (19/11/2026)", async () => {
  const anon = env.unauthenticatedContext().firestore();
  const base = {
    nome: "Maria Santos",
    escola: "Colégio",
    kit: "pr",
    idade: "adulto",
    fotos: ["a1"],
    preco: "R$ 1,00",
    por: "Pedro",
    criadoEm: "2026-11-19T12:00:00Z",
    ate: "2026-11-20T00:00:00Z",
    vistos: 0,
    cliques: 0,
    vistoEm: null,
    cliqueEm: null
  };
  // prazo maior que 12 horas: o app não grava
  await assertFails(setDoc(doc(como(PEDRO), "previasSite", "zzzzz00001"), { ...base, ateTs: new Date(Date.now() + 48 * 36e5) }));
  // sem o prazo no formato do banco: não grava
  await assertFails(setDoc(doc(como(PEDRO), "previasSite", "zzzzz00002"), base));
  // venceu: a página (sem login) não lê mais; a equipe ainda vê as contagens
  await semRegra(d => setDoc(doc(d, "previasSite", "zzzzz00003"), { ...base, ateTs: new Date(Date.now() - 36e5) }));
  await assertFails(getDoc(doc(anon, "previasSite", "zzzzz00003")));
  await assertSucceeds(getDoc(doc(como(PEDRO), "previasSite", "zzzzz00003")));
  // link antigo, sem o prazo do banco: a página não lê
  await semRegra(d => setDoc(doc(d, "previasSite", "zzzzz00004"), base));
  await assertFails(getDoc(doc(anon, "previasSite", "zzzzz00004")));
});

test("becas e alunos de aluguel: cada um vê os seus; o estoque (só números) é de todos", async () => {
  await semRegra(async db => {
    await setDoc(doc(db, "alugueis", "x1"), { nome: "Aluno da Ana", instId: "i1", ano: 2026, status: "Beca medida", respEmail: ANA });
    await setDoc(doc(db, "alugueis", "x2"), {
      nome: "Aluno da Bia",
      instId: "i9",
      ano: 2026,
      status: "Beca medida",
      respEmail: "bia@equipe.com"
    });
    await setDoc(doc(db, "alugueis", "x3"), { nome: "Sem contrato", instId: "i8", ano: 2026, status: "Cadastrado", respEmail: "" });
    await setDoc(doc(db, "becas", "v1"), { cliente: "Da Bia", status: "reservado", respEmail: "bia@equipe.com" });
  });
  const ana = como(ANA);
  await assertSucceeds(getDoc(doc(ana, "alugueis", "x1")));
  await assertFails(getDoc(doc(ana, "alugueis", "x3"))); // (19/11/2026) sem contrato: só o admin
  await assertFails(getDoc(doc(ana, "alugueis", "x2")));
  await assertFails(getDoc(doc(ana, "becas", "v1")));
  await assertFails(getDocs(query(c(ana, "alugueis"), where("respEmail", "in", ["", ANA]), limit(3000))));
  await assertSucceeds(getDocs(query(c(ana, "alugueis"), where("respEmail", "==", ANA), limit(3000))));
  await assertFails(getDocs(query(c(ana, "alugueis"), limit(5000))));
  await assertSucceeds(getDocs(query(c(ana, "alugueis"), where("instId", "==", "i1"), where("respEmail", "==", ANA), limit(2000))));
  await assertFails(updateDoc(doc(ana, "alugueis", "x2"), { status: "Pronto para retirada" }));
  // (19/11/2026) o representante só cadastra e reserva; depois da reserva, só a Luciana e o Adriano
  await assertFails(updateDoc(doc(ana, "alugueis", "x1"), { status: "Pronto para retirada" }));
  await assertSucceeds(updateDoc(doc(ana, "alugueis", "x1"), { status: "Cadastrado" }));
  await assertSucceeds(updateDoc(doc(ana, "alugueis", "x1"), { status: "Beca medida", tamanho: "M" }));
  await assertFails(updateDoc(doc(ana, "alugueis", "x1"), { respEmail: "" })); // não solta o aluno
  await assertFails(updateDoc(doc(ana, "alugueis", "x3"), { respEmail: ANA })); // não pega o sem contrato
  await assertSucceeds(setDoc(doc(ana, "alugueis", "x4"), { nome: "Novo", status: "Cadastrado", respEmail: ANA }));
  await assertFails(setDoc(doc(ana, "alugueis", "x6"), { nome: "Novo", status: "Retirou a beca", respEmail: ANA }));
  await assertSucceeds(updateDoc(doc(como(ADRIANO), "alugueis", "x1"), { status: "Pronto para retirada" }));
  await assertFails(updateDoc(doc(ana, "alugueis", "x1"), { status: "Beca medida" }));
  await assertFails(setDoc(doc(ana, "alugueis", "x5"), { nome: "Novo", status: "Cadastrado", respEmail: "bia@equipe.com" }));
  await assertSucceeds(setDoc(doc(ana, "becas", "v2"), { cliente: "X", status: "reservado", respEmail: ANA }));
  // o estoque: só números
  await assertSucceeds(
    setDoc(doc(ana, "becasUso", "aluno_x1"), { tipo: "aluno", status: "Beca medida", becaTipo: "tradPreta", tamanho: "M", respEmail: ANA })
  );
  await assertFails(setDoc(doc(ana, "becasUso", "aluno_x9"), { tipo: "aluno", status: "Beca medida", nome: "Fulano", respEmail: ANA }));
  // (19/11/2026) a equipe só mexe na cópia dos próprios aluguéis, e só na reserva
  await assertFails(setDoc(doc(ana, "becasUso", "aluno_x2"), { tipo: "aluno", status: "Beca medida", respEmail: "bia@equipe.com" }));
  await assertFails(setDoc(doc(ana, "becasUso", "aluno_x8"), { tipo: "aluno", status: "Retirou a beca", respEmail: ANA }));
  await assertFails(setDoc(doc(ana, "becasUso", "evento_i1_diaBecas"), { tipo: "evento", status: "reservado", respEmail: ANA }));
  await semRegra(d => setDoc(doc(d, "becasUso", "aluno_y1"), { tipo: "aluno", status: "Retirou a beca", respEmail: "bia@equipe.com" }));
  await assertFails(deleteDoc(doc(ana, "becasUso", "aluno_y1")));
  await assertSucceeds(setDoc(doc(como(ADRIANO), "becasUso", "evento_i1_diaBecas"), { tipo: "evento", status: "reservado" }));
  await assertFails(getDocs(c(como(PEDRO), "becasUso")));
  await assertSucceeds(getDocs(c(ana, "becasUso")));
  await assertSucceeds(deleteDoc(doc(ana, "becasUso", "aluno_x1")));
});

test("Ajuda no cadastro saiu do sistema (19/11/2026): a chave não abre mais todos os colégios", async () => {
  await semRegra(async db => {
    await setDoc(doc(db, "instituicoes", "outro"), { nome: "Colégio do Pedro", tipo: "publico", respEmail: PEDRO });
    await setDoc(doc(db, "usuarios", ANA), { nome: "Ana", papel: "equipe", ativo: true, modulos: ["becas"], ajudaCadastro: true });
  });
  await assertFails(getDocs(query(c(como(ANA), "instituicoes"), limit(1500))));
  await semRegra(db =>
    setDoc(doc(db, "usuarios", ANA), { nome: "Ana", papel: "equipe", ativo: true, modulos: ["becas", "agenda", "funil", "rep"] })
  );
});

test("PR e Formatura: a equipe só lê e muda os alunos dela (19/11/2026)", async () => {
  await semRegra(async db => {
    await setDoc(doc(db, "repasse", "m1"), { nome: "DA ANA", ano: 2099, etapa: "SEPARADO", resp: "Ana", respEmail: ANA });
    await setDoc(doc(db, "repasse", "m2"), { nome: "DO PEDRO", ano: 2099, etapa: "SEPARADO", resp: "Pedro", respEmail: PEDRO });
    await setDoc(doc(db, "usuarios", FORM), { nome: "Fabi", papel: "equipe", ativo: true, modulos: ["formaturas"] });
    await setDoc(doc(db, "formaturaAlunos", "g1"), { nome: "DA FABI", etapa: "SEPARADO", seg: "lf", respEmail: FORM });
    await setDoc(doc(db, "formaturaAlunos", "g2"), { nome: "DA FILA", etapa: "NA FILA", seg: "lf", respEmail: "" });
  });
  const ana = como(ANA);
  await assertSucceeds(getDoc(doc(ana, "repasse", "m1")));
  await assertFails(getDoc(doc(ana, "repasse", "m2")));
  await assertFails(getDoc(doc(ana, "repasse", "r2"))); // da fila
  await assertFails(updateDoc(doc(ana, "repasse", "m2"), { obs: "x" }));
  await assertSucceeds(updateDoc(doc(ana, "repasse", "m1"), { obs: "ok" }));
  const fabi = como(FORM);
  await assertSucceeds(getDoc(doc(fabi, "formaturaAlunos", "g1")));
  await assertFails(getDoc(doc(fabi, "formaturaAlunos", "g2")));
  await assertFails(getDocs(query(c(fabi, "formaturaAlunos"), where("seg", "==", "lf"), limit(300))));
  await assertSucceeds(getDocs(query(c(fabi, "formaturaAlunos"), where("respEmail", "==", FORM), limit(300))));
  await assertFails(updateDoc(doc(fabi, "formaturaAlunos", "g2"), { respEmail: FORM, etapa: "SEPARADO" }));
  // o índice de telefones: consulta um número, mas não lista
  await assertFails(getDocs(query(c(como(PEDRO), "fones"), limit(10))));
});

test("histórico de alterações: cada um registra o que fez; só o admin lê (19/11/2026)", async () => {
  const r = {
    col: "alugueis",
    doc: "x1",
    acao: "mudou",
    campos: ["status"],
    status: "Beca medida",
    por: "Ana",
    porEmail: ANA,
    em: "2026-11-19T10:00:00Z"
  };
  await assertSucceeds(setDoc(doc(como(ANA), "historico", "h1"), r));
  await assertFails(setDoc(doc(como(ANA), "historico", "h2"), { ...r, porEmail: PEDRO }));
  await assertFails(setDoc(doc(como(ANA), "historico", "h3"), { ...r, tel: "21999990000" }));
  await assertFails(getDoc(doc(como(ANA), "historico", "h1")));
  await assertFails(updateDoc(doc(como(ANA), "historico", "h1"), { acao: "criou" }));
  await assertSucceeds(getDoc(doc(como(ADRIANO), "historico", "h1")));
});

test("Cadastro automático: a foto da ficha (dados pessoais) só o admin lê e grava", async () => {
  await assertSucceeds(setDoc(doc(como(ADRIANO), "fichas", "f1"), { escola: "X", ano: 2026, status: "nova", img: "data:" }));
  await assertSucceeds(setDoc(doc(como(ADRIANO), "fichasPedidos", "X_2026"), { escola: "X", ano: 2026, status: "na fila" }));
  await assertFails(getDoc(doc(como(PEDRO), "fichas", "f1")));
  await assertFails(setDoc(doc(como(PEDRO), "fichasPedidos", "Y_2026"), { status: "na fila" }));
});

test("medidas da beca: só o site grava, e só para um aluguel que existe", async () => {
  await semRegra(d => setDoc(doc(d, "becas", "alug1"), { cliente: "Cliente", status: "reservado", respEmail: "" }));
  const m = { aluguelId: "alug1", nome: "Formando", tipo: "adulto", manga: 60, comp: 140, larg: 0, tamanho: "M", em: serverTimestamp() };
  const site = env.authenticatedContext("site-z7").firestore();
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), "medidasBeca", "m1"), m));
  await assertFails(setDoc(doc(como(ANA), "medidasBeca", "m1"), m));
  await assertSucceeds(setDoc(doc(site, "medidasBeca", "m1"), m));
  await assertFails(setDoc(doc(site, "medidasBeca", "m2"), { ...m, aluguelId: "nao-existe" }));
  await assertFails(setDoc(doc(site, "medidasBeca", "m3"), { ...m, manga: 900 }));
  await assertFails(getDoc(doc(site, "medidasBeca", "m1")));
  await assertSucceeds(getDoc(doc(como(ADRIANO), "medidasBeca", "m1")));
});
