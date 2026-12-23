// PR: dados do formando (completar ou corrigir) e "+ Aluno" (incluir à mão, sem planilha)
import { el, emBlocos, title } from "./ui.js";
import * as U from "./util.js";
import { norm, faltando, docId, semTelefone } from "./repasse-dados.js";
import { codigoBusca, comAno, avisoTel } from "./aluno-id.js";
import { procurarRepetido, pedirAluno, indexarFones, gerarCodigoPR } from "./pedidos.js";
import { C, FS, db, tab, seg, meta, ANO, segDe, save, tela, colNome, ehFormatura } from "./repasse-estado.js";
import { sheet, field, actions } from "./repasse-janelas.js";
import { refreshStats, refreshLote } from "./repasse-lote.js";
// ID do aluno novo (26CEPNCP-01): ver gerarCodigoPR em pedidos.js
const gerarCodigo = d => gerarCodigoPR(C, d, Object.keys(meta.escolas || {}));

// Dados do formando; sem "it" = aluno novo incluído à mão (sem planilha)
export function openDados(it) {
  const novo = !it;
  it = it || { nome: "", escola: "", ano: seg === "lf" ? ANO() : ANO() - 1, contatos: [] };
  sheet(novo ? "Incluir aluno no PR" : "Dados do aluno", (p, close) => {
    const mk = (v, ph) => {
      const i = el("input");
      i.value = v || "";
      i.placeholder = ph || "";
      i.maxLength = 120;
      return i;
    };
    const nome = mk(title(it.nome)),
      escola = mk(title(it.escola)),
      ano = mk(it.ano || "", "2025");
    ano.inputMode = "numeric";
    const r1 = el("div", "row2");
    r1.append(field("Colégio", escola), field("Ano", ano));
    // ID do aluno (separação das fotos): o app dá o próximo número do colégio; dá para trocar
    const codigo = mk(it.codigo || "", novo ? "automático (ex.: 26CEPNCP-07)" : "ex.: 26CEPNCP-07");
    codigo.maxLength = 30;
    codigo.autocapitalize = "characters";
    p.append(field("Nome do aluno", nome), r1, field("ID do aluno", codigo));
    // (15/12/2026) PR e Paspatur são uma venda só: o aluno novo recebe as 3 opções (o kit fica para a família escolher)
    const como = null;
    // colégios que já existem no PR (para escrever igual)
    const dlE = el("datalist");
    dlE.id = "rEscolas" + Date.now();
    Object.keys(meta.escolas || {}).forEach(n => {
      const o = el("option");
      o.value = title(n);
      dlE.append(o);
    });
    escola.setAttribute("list", dlE.id);
    p.append(dlE);
    let curso = null,
      turma = null;
    if (novo) {
      nome.required = true;
      curso = mk("", "ex.: Ensino Médio");
      turma = mk("", "ex.: 3001");
      const r2 = el("div", "row2");
      r2.append(field("Curso / série", curso), field("Turma", turma));
      p.append(r2);
    }
    const mContatos = p.children.length;
    const linhas = [];
    const lista = el("div", "imp");
    p.append(lista);
    const addLinha = (c = { tipo: "Mãe", nome: "", tel: "" }) => {
      const tp = el("select");
      ["Mãe", "Pai", "Responsável", "Formando", "Telefone", "Outro"].forEach(x => {
        const o = el("option", null, x === "Formando" ? "Aluno" : x);
        o.value = x;
        tp.append(o);
      });
      tp.value = c.tipo || "Outro";
      const nm = mk(title(c.nome), "nome");
      const tl = mk(c.tel, "21 99999-9999");
      tl.inputMode = "tel";
      const row = el("div", "row3");
      row.append(field("Quem", tp), field("Nome", nm), field("WhatsApp", tl));
      lista.append(row);
      // telefone que com certeza está errado: avisa na hora (não impede salvar)
      const av = el("p", "wait");
      av.hidden = true;
      lista.append(av);
      const conferir = () => {
        const a = tl.value.replace(/\D/g, "").length >= 4 ? avisoTel(tl.value) : "";
        av.textContent = a ? "⚠️ Confira este número: " + a + ". Se o WhatsApp abrir dizendo que o número não existe, peça outro." : "";
        av.hidden = !a;
      };
      tl.addEventListener("input", conferir);
      conferir();
      // o contato "Aluno" usa sempre o nome do cadastro
      const nomeDoAluno = () => {
        nm.disabled = tp.value === "Formando";
        if (nm.disabled) nm.value = nome.value;
      };
      tp.addEventListener("change", nomeDoAluno);
      nome.addEventListener("input", nomeDoAluno);
      nomeDoAluno();
      linhas.push({ tp, nm, tl });
    };
    (it.contatos && it.contatos.length ? it.contatos : [novo ? { tipo: "Mãe" } : {}]).forEach(addLinha);
    const add = U.mkBtn("+ Adicionar contato", "", () => addLinha());
    p.append(add);
    // admin: escolhe quem cuida do contato (inclusive os antigos cujo responsável não está ligado a ninguém da Equipe)
    let respSel = null;
    if (!novo && C.isAdmin) {
      respSel = el("select");
      const pessoas = Object.entries(C.usuarios || {})
        .filter(([, u]) => u && u.nome && u.ativo !== false)
        .sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt-BR"));
      [["", "Ninguém (livre)"], ...pessoas.map(([em, u]) => [em, u.nome])].forEach(([v, t]) => {
        const o = el("option", null, t);
        o.value = v;
        respSel.append(o);
      });
      respSel.value = it.respEmail || "";
      p.append(field("Responsável", respSel));
      if (it.resp && !it.respEmail)
        p.append(
          el("p", "wait", `⚠️ Responsável antigo: “${title(it.resp)}”, sem cadastro na Equipe. Escolha acima quem cuida deste contato.`)
        );
    }
    // quem é da equipe trabalha o que cadastrou: o aluno entra direto na carteira de quem incluiu
    if (novo && !C.isAdmin)
      p.append(
        el(
          "p",
          "hint",
          "O aluno entra na sua lista (Negociando). Se ele já estiver no PR, o Adriano ou a Luciana decidem se passa para você."
        )
      );
    const erro = el("p", "err");
    erro.hidden = true;
    p.append(erro);
    // blocos numerados, no padrão do Cadastrar aluno (11/11/2026)
    emBlocos(p, [
      [[...p.children].findIndex(x => x.querySelector && x.querySelector("input")), mContatos, "Aluno", "nome, colégio, ano e ID"],
      [mContatos, p.children.length, "Contatos", "quem atende o WhatsApp"]
    ]);
    p.append(actions(close, "Salvar"));
    // aluno novo: entra na fila (ou já separado para quem incluiu), como se tivesse vindo da planilha
    async function criar(d, falta) {
      if (!d.nome) {
        erro.textContent = "Coloque o nome do aluno.";
        erro.hidden = false;
        return;
      }
      // colégio que já existe no PR escrito de outro jeito (maiúsculas, acento): usa o nome que já está lá
      const jaExiste = Object.keys(meta.escolas || {}).find(n => norm(n) === norm(d.escola));
      if (jaExiste) d.escola = jaExiste;
      const agora = new Date().toISOString(),
        hoje = U.todayStr(),
        daEquipe = !C.isAdmin,
        meu = daEquipe && !falta.length;
      const docNovo = Object.assign(d, {
        curso: curso ? curso.value.trim() : "",
        turma: turma ? turma.value.trim() : "",
        dataEnsaio: "",
        endereco: {},
        obs: "",
        etapa: falta.length ? "INCOMPLETO" : meu ? "SEPARADO" : "NA FILA",
        followup: meu ? hoje : null,
        tentativas: 0,
        tentInteresse: 0,
        resp: daEquipe ? C.me || "" : "",
        respEmail: daEquipe ? C.email || "" : "",
        ...(meu ? { separadoEm: hoje, separadoSeg: ehFormatura() ? seg : d.ano >= ANO() ? "lf" : "rep" } : {}),
        // Formatura: a frente vem da aba aberta (Linha de Frente ou Repasse), não do ano
        ...(ehFormatura() ? { seg } : {}),
        ...(como && como.value === "paspatur" ? { vendaComo: "paspatur" } : {}),
        manual: true,
        incluidoPor: C.email || "",
        importadoEm: agora,
        atualizadoEm: agora
      });
      // aluno que já está no PR: não grava por cima. A equipe manda um pedido para o admin decidir.
      const repetido = async r => {
        if (C.isAdmin) {
          const troca = (r.comparacao || {}).trocouColegio
            ? ` Atenção: parece que trocou de colégio (${title(r.escola)} → ${title(docNovo.escola)}).`
            : "";
          erro.textContent = `${title(r.nome)} já está no PR (${title(r.escola)}${r.ano ? ", " + r.ano : ""}). Procure pela busca.${troca}`;
          erro.hidden = false;
          return;
        }
        if (r.respEmail && r.respEmail === C.email) {
          erro.textContent = `${title(r.nome)} já está na sua lista. Procure pela busca.`;
          erro.hidden = false;
          return;
        }
        const aviso = await pedirAluno(C, r, docNovo);
        close();
        U.toast(aviso);
      };
      try {
        // (PR e Paspatur estão na mesma lista: a procura de repetido vale para os dois; Formatura tem a sua)
        const achado = colNome() === "repasse" ? await procurarRepetido(C, docNovo) : null;
        if (achado) return await repetido(achado);
        if (!docNovo.codigo) docNovo.codigo = await gerarCodigo(docNovo).catch(e => (console.warn("[Z7] ID do aluno", e), ""));
        docNovo.codigoBusca = docNovo.codigo ? codigoBusca(docNovo.codigo) : "";
        // cria só se ainda não existe (transação): nunca sobrescreve um aluno que já está no PR
        const ref = FS.doc(db, colNome(), docId(docNovo, Date.now()));
        const existente = await FS.runTransaction(db, async tx => {
          // (19/11/2026) a equipe não lê aluno de outra pessoa: se esse aluno já existe com outra pessoa, o banco
          // recusa a leitura, e aí vira o pedido ao Adriano (igual a aluno repetido)
          const s0 = await tx.get(ref).catch(e => {
            if (e && e.code === "permission-denied" && !C.isAdmin)
              return { exists: () => true, data: () => ({ parcial: true, ...docNovo }) };
            throw e;
          });
          if (s0.exists()) return Object.assign({ id: ref.id }, s0.data());
          tx.set(ref, docNovo);
          if (colNome() === "repasse") indexarFones(FS, db, tx, ref.id, docNovo); // telefones no índice: acha a família depois, em outro ano ou colégio
          return null;
        });
        if (existente) return await repetido(existente);
        close();
        U.toast(
          (docNovo.codigo ? "ID " + docNovo.codigo + " · " : "") +
            (falta.length
              ? "Incluído. Ainda falta: " + falta.join(", ") + (C.isAdmin ? " (aba Incompletos)" : " (aba Meus incompletos)")
              : meu
                ? "Incluído e separado para você ✅"
                : "Incluído na fila ✅")
        );
        refreshStats();
        refreshLote();
        tela.openTab(meu ? "hoje" : falta.length ? "incompletos" : tab);
      } catch (e) {
        C.handleErr(e);
      }
    }
    p.addEventListener("submit", ev => {
      ev.preventDefault();
      const cs = [];
      const vistos = new Set();
      linhas.forEach(({ tp, nm, tl }) => {
        const d = tl.value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
        if (d.length >= 10 && d.length <= 11 && !vistos.has(d)) {
          vistos.add(d);
          cs.push({ tipo: tp.value, nome: tp.value === "Formando" ? nome.value.trim() : nm.value.trim(), tel: d });
        }
      });
      // o e-mail (digitado na entrega das fotos) não aparece aqui: continua no contato da pessoa
      (it.contatos || [])
        .filter(c => c && c.email)
        .forEach(c => {
          const x = cs.find(y => y.tel === c.tel) || cs.find(y => y.tipo === c.tipo && !y.email);
          if (x) x.email = c.email;
          else if (!c.tel) cs.push(Object.assign({}, c));
        });
      const patch = {
        nome: nome.value.trim(),
        nomeBusca: norm(nome.value),
        escola: escola.value.trim(),
        ano: Number(ano.value) || null,
        contatos: cs,
        telefones: cs.map(c => c.tel).filter(Boolean)
      };
      // ID digitado sem o ano ganha o ano do aluno (CEPNCP-7 → 26CEPNCP-07)
      if (respSel && respSel.value !== (it.respEmail || "")) {
        const u = (C.usuarios || {})[respSel.value];
        Object.assign(patch, { respEmail: respSel.value, resp: u ? u.nome : "" });
      }
      const cod = codigo.value.trim() ? comAno(codigo.value.trim().toUpperCase(), Number(ano.value) || ANO()) : "";
      if (novo || cod !== (it.codigo || "")) Object.assign(patch, { codigo: cod, codigoBusca: cod ? codigoBusca(cod) : "" });
      const falta = faltando(patch);
      if (novo) {
        // falta algo (ex.: nome da mãe)? avisa antes; tocando de novo, salva assim mesmo (vai para Incompletos)
        if (falta.length && !p._mesmoAssim) {
          p._mesmoAssim = true;
          erro.textContent = `Falta: ${falta.join(", ")}. Complete, ou toque em Salvar de novo para incluir assim mesmo (fica em Incompletos até completar).`;
          erro.hidden = false;
          return;
        }
        return criar(patch, falta);
      }
      if (it.etapa === "SEM TELEFONE" && !semTelefone(patch)) {
        // achou o telefone: sai do "sem telefone" e vai para a fila (ou Incompletos, se ainda faltar algo)
        Object.assign(patch, { etapa: falta.length ? "INCOMPLETO" : "NA FILA", semTelefone: false });
      } else if (it.etapa === "INCOMPLETO" || it.etapa === "NA FILA") {
        // aluno de alguém da equipe: completo, volta para a lista dessa pessoa; sem dono, vai para a fila
        const dono = it.etapa === "INCOMPLETO" && it.respEmail;
        patch.etapa = falta.length ? "INCOMPLETO" : dono ? "SEPARADO" : "NA FILA";
        if (!falta.length && dono)
          Object.assign(patch, { followup: U.todayStr(), separadoEm: it.separadoEm || U.todayStr(), separadoSeg: segDe(it) });
      }
      close();
      // equipe editou: avisa o Adriano (qual aluno, o que mudou e quem editou)
      if (!C.isAdmin) avisarEdicao(it, patch);
      // telefone novo entra no índice (para achar a família depois); se falhar, não atrapalha o salvar
      const novosTels = patch.telefones.filter(t => !(it.telefones || []).includes(t));
      if (novosTels.length && colNome() === "repasse") {
        const b = FS.writeBatch(db);
        indexarFones(FS, db, b, it.id, Object.assign({}, it, patch, { telefones: novosTels, contatos: [] }));
        b.commit().catch(e => console.warn("[Z7] índice de telefones", e));
      }
      // o nome novo vai também para os outros cadastros da mesma pessoa e para o link da prévia
      const antes = Object.assign({}, it);
      import("./nome-aluno.js")
        .then(m => m.espalharNome(C, colNome(), antes, patch.nome))
        .then(n => n && U.toast(`Nome trocado também em mais ${n} cadastro${n > 1 ? "s" : ""} deste aluno ✅`))
        .catch(e => console.warn("[Z7] nome do aluno", e));
      save(
        it,
        patch,
        falta.length
          ? "Salvo. Ainda falta: " + falta.join(", ")
          : it.etapa === "INCOMPLETO"
            ? "Completo! Entrou na fila ✅"
            : "Dados salvos"
      );
    });
  });
}

// O que mudou nos dados do aluno (para o aviso ao Adriano)
export function camposMudados(it, patch) {
  const ctt = cs => (cs || []).map(c => [c.tipo, U.chave(c.nome), c.tel].join("|")).join(";");
  const out = [];
  if (norm(patch.nome) !== norm(it.nome)) out.push(`nome: ${title(it.nome || "")} → ${title(patch.nome || "")}`);
  if (norm(patch.escola) !== norm(it.escola)) out.push(`colégio: ${title(it.escola || "")} → ${title(patch.escola || "")}`);
  if ((Number(patch.ano) || null) !== (Number(it.ano) || null)) out.push(`ano: ${it.ano || "—"} → ${patch.ano || "—"}`);
  if ("codigo" in patch && patch.codigo !== (it.codigo || "")) out.push(`ID: ${it.codigo || "—"} → ${patch.codigo || "—"}`);
  if (ctt(patch.contatos) !== ctt(it.contatos)) {
    const tx = cs => (cs || []).map(c => `${c.tipo === "Formando" ? "Aluno" : c.tipo} ${c.tel}`).join(", ") || "—";
    out.push(`contatos: ${tx(it.contatos)} → ${tx(patch.contatos)}`);
  }
  return out;
}
function avisarEdicao(it, patch) {
  const campos = camposMudados(it, patch);
  if (!campos.length) return;
  FS.addDoc(FS.collection(db, "edicoes"), {
    col: colNome(),
    alunoId: it.id,
    codigo: it.codigo || "",
    aluno: patch.nome || it.nome || "",
    escola: patch.escola || it.escola || "",
    ano: patch.ano || it.ano || null,
    campos,
    por: C.me || "",
    porEmail: C.email || "",
    em: new Date().toISOString(),
    visto: false
  }).catch(e => console.warn("[Z7] aviso de edição", e));
}
