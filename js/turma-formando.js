// Turma: o formulário do formando (novo, editar, venda depois das fotos) e o ID do aluno na turma.
// T = a turma aberta (inst, lista de formandos, opções), montada em turma.js.
import { comAlteracao } from "./alteracoes.js";
import { excluir } from "./confirmar.js";
import {
  numeroDa,
  vencsDe,
  vencsAoMudar,
  nParcelas,
  lerReais,
  brl,
  dividir,
  pagamentosDe,
  pagasDe,
  recebido,
  proxVenc,
  ehKit01,
  ativo,
  FORMAS
} from "./regras.js";
import { kitsDe, plano, ehAdesao, anoDaTurma, vendaSugerida, proximoVenc, devolucao, DEVOLVE_DESISTENCIA } from "./contrato.js";
import { el, title, comId, field, inp, inpReais, sel, sheet, botoes, blocosDesde } from "./ui.js";
import { PESSOAS, soTel, pessoasDoAluno, contatosEditados } from "./entrega-pessoas.js";
import * as U from "./util.js";
import { siglaDe, siglaUsada, reservarCodigo, comAno, avisoTel, codigoBusca } from "./aluno-id.js";
import { lerCep, mostrarCep, buscarCep } from "./cep.js";
import { cpfValido, soDigitos, mudarOrdem } from "./inter-regras.js";
import { BECAS, TAMANHOS, FAIXAS, CAPELOS, COM_MENOS_LONGA, semTamanho, ligarTamanhoUnico } from "./becas-estoque.js";
let C, FS, db;
const n0 = v => Number(v) || 0;
const hoje = () => U.todayStr();
function usar(ctx) {
  C = ctx;
  FS = ctx.FS;
  db = ctx.db;
}

// Sigla da turma: a que o colégio já usa, a do cadastro ou as iniciais do nome
export function siglaTurma(T) {
  return T.inst.sigla || siglaUsada(T.lista.map(x => x.codigo)) || (T.opcoes && T.opcoes.sigla) || siglaDe(T.inst.nome);
}
// ID de quem entra: o mesmo do aluno se ele já está na turma (outro kit), senão o próximo número
// ano da turma (o da formatura): vai na frente do ID
export const anoTurma = T => anoDaTurma(T.inst) || Number(hoje().slice(0, 4));
// número reservado no banco: dois cadastros ao mesmo tempo nunca pegam o mesmo ID
export async function codigoNovo(T, nm, base) {
  if (base && base.codigo) return base.codigo;
  const mesmo = T.lista.find(x => x.codigo && U.chave(x.nome) === U.chave(nm));
  if (mesmo) return mesmo.codigo;
  return reservarCodigo(
    FS,
    db,
    anoTurma(T),
    siglaTurma(T),
    T.lista.map(x => x.codigo)
  );
}

// Desfaz o último pagamento lançado (só admin)
async function desfazerPagamento(f) {
  const ref = FS.doc(db, "formandos", f.id);
  await FS.runTransaction(db, async tx => {
    const s = await tx.get(ref);
    const atual = Object.assign({ id: f.id }, s.data());
    const lst = pagamentosDe(atual).slice(0, -1),
      novo = Object.assign({}, atual, { pagamentos: lst }),
      patch = { pagamentos: lst, pagas: lst.length };
    // (22/12/2026) quem pagou fora da ordem: a parcela desfeita volta para o lugar dela, pela data
    if (Array.isArray(atual.vencs)) {
      const v = vencsDe(atual);
      patch.vencs = novo.vencs = [...v.slice(0, lst.length), ...v.slice(lst.length).sort()];
      Object.assign(patch, mudarOrdem(atual, novo));
    }
    tx.update(ref, Object.assign(patch, { proxVenc: proxVenc(novo), atualizadoEm: new Date().toISOString() }));
  });
  U.toast("Último pagamento desfeito");
}

export function formFormando(ctx, T, f, preset) {
  usar(ctx);
  const col = FS.collection(db, "formandos");
  const adm = C.isAdmin,
    base = preset && preset.base,
    pre = base || (preset && preset.dados), // dados já preenchidos (aluno do Kit 01 ou o ➕ Cadastrar aluno)
    kitsTodos = kitsDe(C.P, T.inst);
  preset = preset || {};
  // na venda depois das fotos (compra a mais de quem já tem o Kit 01) só aparecem os kits 02 a 05
  const kits = preset.venda ? kitsTodos.filter(k => !ehAdesao(k.id)) : kitsTodos;
  const tituloVenda = preset.venda === "rep" ? "Venda no repasse" : "Venda depois das fotos";
  sheet(preset.venda ? tituloVenda : f ? "Editar aluno" : "Novo aluno", (fp, fechar) => {
    const nome = inp(f ? title(f.nome) : pre ? title(pre.nome) : "", "nome do aluno");
    nome.required = true;
    nome.disabled = !!f && !adm;
    // (22/12/2026) aluno, mãe e pai, cada um com o seu WhatsApp: a cobrança e a entrega das fotos usam os três
    const cad = f || pre || {};
    const ps0 = pessoasDoAluno(cad, cad.nome, cad.tel);
    const resp = {};
    PESSOAS.forEach(([q, rot]) => {
      const nm = q === "aluno" ? nome : inp(title(ps0[q].nome || ""), "nome", 80);
      const t = inp(ps0[q].tel || (q === "aluno" && !ps0.mae.tel && !ps0.pai.tel ? cad.tel || "" : ""), "sem telefone", 30);
      t.inputMode = "tel";
      nm.setAttribute("aria-label", q === "aluno" ? "Nome" : "Nome: " + rot);
      t.setAttribute("aria-label", q === "aluno" ? "WhatsApp" : "WhatsApp: " + rot);
      const em = inp(ps0[q].email || "", "e-mail (se tiver)", 120);
      em.type = "email";
      em.className = "entrega-email";
      em.setAttribute("aria-label", q === "aluno" ? "E-mail" : "E-mail: " + rot);
      resp[q] = { nome: nm, tel: t, email: em };
      const l = el("div", "entrega-pessoa");
      l.append(el("b", "", rot), nm, t, em);
      fp.append(l);
    });
    const tel = resp.aluno.tel;
    fp.append(el("p", "hint", "Nome, WhatsApp e e-mail de cada um. A cobrança usa o WhatsApp; a entrega das fotos usa os dois."));
    // o que gravar: { tel (principal), contatos }. Só o aluno, sem contatos: continua só o telefone, como antes
    const lerTelefones = () => {
      const n = {};
      PESSOAS.forEach(([q]) => (n[q] = { nome: resp[q].nome.value.trim(), tel: resp[q].tel.value, email: resp[q].email.value }));
      const so1 =
        !(cad.contatos || []).length &&
        !n.aluno.email.trim() &&
        !["mae", "pai"].some(q => n[q].nome || soTel(n[q].tel) || n[q].email.trim());
      return so1 ? { tel: tel.value.trim() } : contatosEditados(cad, n);
    };
    // telefone que com certeza está errado: avisa na hora (não impede salvar)
    const avTel = el("p", "wait");
    fp.append(avTel);
    const conferirTel = () => {
      const [, rot, a] =
        PESSOAS.map(([q, r]) => [q, r, resp[q].tel.value.replace(/\D/g, "").length >= 4 ? avisoTel(resp[q].tel.value) : ""]).find(
          x => x[2]
        ) || [];
      avTel.textContent = a
        ? `⚠️ Confira este número (${rot.toLowerCase()}): ` + a + ". Se o WhatsApp abrir dizendo que o número não existe, peça outro."
        : "";
      avTel.hidden = !a;
    };
    PESSOAS.forEach(([q]) => resp[q].tel.addEventListener("input", conferirTel));
    conferirTel();
    // (03/12/2026) CPF e CEP de quem paga: vão no Pix e no boleto do Inter. Sem o CEP do aluno, o boleto usa o
    // CEP do colégio (poucos casos). O CEP preenche rua, bairro e cidade sozinho.
    const e0 = (f && f.endereco) || (pre && pre.endereco) || {};
    const fmtCpf = c => {
      const d = soDigitos(c);
      return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(c || "");
    };
    const cpfIn = inp(fmtCpf(f ? f.cpf : pre ? pre.cpf : ""), "000.000.000-00", 14);
    cpfIn.inputMode = "numeric";
    const cepIn = inp(mostrarCep(e0.cep), "00000-000", 9);
    cepIn.inputMode = "numeric";
    const numIn = inp(e0.numero || "", "nº", 10);
    const rEnd = el("div", "row3");
    rEnd.append(field("CPF de quem paga", cpfIn), field("CEP", cepIn), field("Número", numIn));
    fp.append(rEnd);
    let endAuto = { rua: e0.rua || "", bairro: e0.bairro || "", cidade: e0.cidade || "", uf: e0.uf || "" };
    const endTxt = el("p", "hint");
    const mostrarEnd = () => {
      endTxt.textContent = lerCep(cepIn.value)
        ? [endAuto.rua, endAuto.bairro, endAuto.cidade].filter(Boolean).join(" · ") || "CEP anotado"
        : "Sem o CEP do aluno, o Pix e o boleto saem com o CEP do colégio.";
    };
    cepIn.addEventListener("change", async () => {
      const d = lerCep(cepIn.value);
      if (!d) return mostrarEnd();
      cepIn.value = mostrarCep(d);
      try {
        const e = await buscarCep(d);
        if (e) endAuto = e;
        else U.toast("CEP não encontrado");
      } catch (_) {
        // sem internet: fica só o CEP; o robô completa o endereço depois
      }
      mostrarEnd();
    });
    mostrarEnd();
    fp.append(endTxt);
    const enderecoDoForm = () => {
      const d = lerCep(cepIn.value);
      return d ? Object.assign({}, endAuto, { cep: d, numero: numIn.value.trim() }) : null;
    };
    // ID do aluno (separação das fotos): o app dá o próximo número da turma; o admin pode trocar
    const codigoIn = inp(f ? f.codigo || "" : pre ? pre.codigo || "" : "", f ? "ex.: 26CEPNCP-07" : "automático (ex.: 26CEPNCP-07)", 30);
    codigoIn.disabled = (!!f || !!pre) && !adm;
    fp.append(field("ID do aluno", codigoIn));
    // Kit do contrato: todo formando entra pelo menos com o Kit 01 (adesão)
    const kitAtual = f && f.status !== "semkit" ? f.kitId || (ehKit01(f) ? "k01" : f.kit ? "outro" : "k01") : preset.venda ? "k04" : "k01";
    const kit = sel([...kits.map(k => [k.id, k.nome]), ["outro", "Outro kit (digitar)"]], preset.kitId || kitAtual);
    const venda = sel(
      [
        ["ant", "Antecipada (preço do contrato)"],
        ["pos", "Depois das fotos (preço maior)"],
        ["rep", "Repasse (turma de ano anterior)"]
      ],
      preset.venda || (f && f.venda) || vendaSugerida(T.inst, hoje())
    );
    const r0 = el("div", "row2");
    r0.append(field("Kit", kit), field("Venda", venda));
    fp.append(r0);
    const kitTxt = inp(f && kitAtual === "outro" ? f.kit : "", "nome do kit", 80);
    const fKitTxt = field("Qual kit", kitTxt);
    fp.append(fKitTxt);
    const serie0 = f ? f.serie : pre ? pre.serie : "";
    const series = ["Pré", "5º ano", "9º ano", "Ensino médio", "Outra"];
    const serie = sel(
      series.concat(serie0 && !series.some(x => U.chave(x) === U.chave(serie0)) ? [serie0] : []),
      series.find(x => U.chave(x) === U.chave(serie0)) || serie0,
      "série"
    );
    // depois da formatura, o antecipado não vale mais
    const avisoVenda = el("p", "wait");
    fp.append(avisoVenda);
    const confereVenda = () => {
      const passou = vendaSugerida(T.inst, hoje()) === "pos";
      avisoVenda.hidden = !(passou && venda.value === "ant");
      avisoVenda.textContent = `A formatura foi em ${U.fmtDate(T.inst.formatura && T.inst.formatura.data)}: depois dela vale o preço depois das fotos (o antecipado era até o dia da formatura).`;
    };
    fp.append(field("Série", serie));
    const valor = inpReais(f ? f.valor : "");
    const parc = inp(f ? f.parcelas || "" : "1", "1", 3);
    parc.inputMode = "numeric";
    const jaPagas = inp("0", "0", 3);
    jaPagas.inputMode = "numeric";
    const r3 = el("div", f ? "row2" : "row3");
    r3.append(field("Valor total", valor), field("Parcelas", parc));
    if (!f && adm) r3.append(field("Parcelas já pagas", jaPagas));
    fp.append(r3);
    if (adm) fp.append(el("p", "hint", "Deixe o valor vazio para “a definir” (kit em aberto — você combina o preço depois)."));
    const venc = el("input");
    venc.type = "date";
    venc.value = f ? f.primeiroVenc || "" : proximoVenc(hoje());
    const fpg = sel(FORMAS, f ? f.formaPag : "", "forma de pagamento");
    const st = sel(
      [
        ["ativo", "Comprou"],
        ["desistiu", "Desistiu"],
        ["reprovou", "Reprovou"]
      ],
      f && ["desistiu", "reprovou"].includes(f.status) ? f.status : "ativo"
    );
    const r4 = el("div", "row3");
    r4.append(field("1º vencimento", venc), field("Pagamento", fpg), field("Situação", st));
    fp.append(r4);
    const parcInfo = el("p", "hint");
    fp.append(parcInfo);
    // Devolução (contrato item 5.0): desistência devolve 70% do pago; reprovação, o pago menos os serviços já feitos
    const pago = f ? recebido(f) : 0;
    const serv = inpReais(f && f.devolucao ? f.devolucao.servicos : "");
    const fServ = field("Serviços já feitos (descontar)", serv);
    const devInfo = el("p", "wait");
    fp.append(fServ, devInfo);
    let avisoPlano = "";
    const atualizaInfo = () => {
      const v = lerReais(valor.value),
        n = Math.max(1, n0(parc.value));
      const ps = dividir(v, n);
      parcInfo.textContent = v
        ? `${n}x de ${brl(ps[ps.length - 1])}${ps[0] !== ps[ps.length - 1] ? ` (a 1ª de ${brl(ps[0])})` : ""} · vencimento todo dia ${venc.value.slice(8) || "05"}`
        : "";
      if (v && avisoPlano) parcInfo.textContent += " · ⚠️ " + avisoPlano;
      const sai = st.value === "desistiu" || st.value === "reprovou";
      fServ.hidden = st.value !== "reprovou";
      devInfo.hidden = !sai || !pago;
      if (sai && pago)
        devInfo.textContent =
          st.value === "desistiu"
            ? `Desistência: devolver ${DEVOLVE_DESISTENCIA}% do que pagou (${brl(pago)}) = ${brl(devolucao("desistiu", pago))}.`
            : `Reprovação: devolver o que pagou (${brl(pago)}) menos os serviços já feitos = ${brl(devolucao("reprovou", pago, lerReais(serv.value)))}. Precisa do documento da secretaria.`;
    };
    // Preenche valor, parcelas e 1º vencimento pela tabela do contrato (antecipado: termina junto com a turma)
    const aplicarPlano = () => {
      const outro = kit.value === "outro";
      confereVenda();
      fKitTxt.hidden = !outro;
      venda.disabled = !!f && !adm && !preset.venda;
      if (outro) return atualizaInfo();
      const k = kits.find(x => x.id === kit.value),
        pl = plano(k, venda.value, (T.inst.contratoTurma || {}).inicio, hoje());
      if (!pl) {
        parcInfo.textContent = "";
        valor.value = "";
        U.toast(venda.value === "pos" ? "Defina o preço depois das fotos deste kit em “📋 Kits e preços”" : "Kit sem preço na tabela");
        return;
      }
      valor.value = String(pl.valor).replace(".", ",");
      valor.dispatchEvent(new Event("focusout", { bubbles: true }));
      parc.value = pl.parcelas;
      venc.value = pl.primeiroVenc;
      avisoPlano = pl.aviso;
      if (pl.aviso) U.toast(pl.aviso);
      if (ehAdesao(k.id)) fpg.value = fpg.value || "Pix";
      atualizaInfo();
    };
    valor.addEventListener("input", atualizaInfo);
    parc.addEventListener("input", atualizaInfo);
    serv.addEventListener("input", atualizaInfo);
    st.addEventListener("change", atualizaInfo);
    kit.addEventListener("change", aplicarPlano);
    venda.addEventListener("change", aplicarPlano);
    if (!f || preset.venda) aplicarPlano();
    else {
      fKitTxt.hidden = kit.value !== "outro";
      confereVenda();
      atualizaInfo();
    }
    // Depois de cadastrado, só o admin muda dinheiro e contrato (na venda depois das fotos, a equipe escolhe o kit)
    if (f && !adm)
      (preset.venda ? [valor, parc, venc, st] : [kit, venda, serie, valor, parc, venc, fpg, st]).forEach(i => {
        i.disabled = true;
      });
    if (f && !adm && !preset.venda) fp.append(el("p", "hint", "Valores, kit e situação só o Adriano ou a Luciana mudam."));
    // Pagamentos já lançados (só admin desfaz)
    if (f && pagasDe(f)) {
      const box = el("div", "notes");
      box.textContent =
        "Pagamentos: " +
        pagamentosDe(f)
          .map((pg, i) => `${numeroDa(f, i + 1)}ª ${brl(pg.valor)} em ${pg.data ? U.fmtDate(pg.data) : "—"}`)
          .join(" · ");
      fp.append(box);
      if (adm) {
        const b = el("button", "btn btn-sm", "Desfazer o último pagamento");
        b.type = "button";
        b.onclick = async () => {
          if (!fp._desf) {
            fp._desf = true;
            b.textContent = "Toque de novo para desfazer";
            return;
          }
          try {
            await desfazerPagamento(f);
            fechar();
          } catch (er) {
            C.handleErr(er);
          }
        };
        fp.append(b);
      }
    }
    const obs = el("textarea");
    obs.rows = 2;
    obs.maxLength = 500;
    obs.value = f ? f.obs || "" : "";
    const fObs = field("Observação", obs);
    fp.append(fObs);
    // (08/12/2026) marcador por aluno: tirou as fotos do estúdio montado no colégio (fotos extras pra agregar quantidade).
    // Quem não tirou fica só com as fotos do evento da formatura.
    const fezFoto = el("input");
    fezFoto.type = "checkbox";
    fezFoto.checked = f ? !!f.fotoColegio : false;
    const lFez = el("label", "chk");
    lFez.append(fezFoto, document.createTextNode(" 📸 Fez foto no colégio (estúdio montado na escola)"));
    fp.append(lFez);
    // (08/12/2026) marcador por aluno: pagou (ou está tudo certo) mas não foi à formatura (força maior). No
    // reconhecimento das fotos do evento, o app não cobra as fotos dele — ele só tem as fotos do colégio.
    const naoFoi = el("input");
    naoFoi.type = "checkbox";
    naoFoi.checked = f ? !!f.naoFoiFormatura : false;
    const lNaoFoi = el("label", "chk");
    lNaoFoi.append(naoFoi, document.createTextNode(" 🚷 Não foi à formatura (não espera fotos do evento)"));
    fp.append(lNaoFoi);
    // (08/12/2026) 👘 Beca direto no editor (só admin, aluno já cadastrado): lê e grava na ficha de Aluguel do
    // aluno — é dela que sai o relatório de separação de becas. Se o aluno não tiver ficha, cria uma sem valor
    // (R$ 0), porque a beca já está no kit da formatura (não cobra de novo).
    let fichaBeca = null,
      becaBloco = null,
      bTipo,
      bTam,
      bFaixa,
      bCap,
      bMenos;
    if (f && adm) {
      bTipo = sel([["", "— sem beca —"], ...BECAS], "", "beca");
      bTam = sel([["", "—"], ...TAMANHOS], "", "tamanho");
      bFaixa = sel([["", "—"], ...FAIXAS], "", "faixa");
      bCap = sel([["", "—"], ...CAPELOS], "", "capelo");
      bMenos = el("input");
      bMenos.type = "checkbox";
      const lMenos = el("label", "chk");
      lMenos.append(bMenos, document.createTextNode(" Menos longa (só a tradicional preta)"));
      const rBeca1 = el("div", "row2");
      rBeca1.append(field("Beca", bTipo), field("Tamanho", bTam));
      const rBeca2 = el("div", "row2");
      rBeca2.append(field("Faixa", bFaixa), field("Capelo", bCap));
      becaBloco = el("div");
      becaBloco.append(rBeca1, rBeca2, lMenos);
      fp.append(becaBloco);
      const travarTam = ligarTamanhoUnico(bTipo, bTam);
      const ligarMenos = () => (lMenos.hidden = !COM_MENOS_LONGA.includes(bTipo.value));
      bTipo.addEventListener("change", ligarMenos);
      ligarMenos();
      // lê a ficha de aluguel do aluno (por colégio + ID) e preenche
      (async () => {
        try {
          const cb = codigoBusca(f.codigo || "");
          const filtros = [FS.where("instId", "==", T.inst.id)];
          if (cb) filtros.push(FS.where("codigoBusca", "==", cb));
          const s = await FS.getDocs(FS.query(FS.collection(db, "alugueis"), ...filtros, FS.limit(5)));
          let achou = null;
          s.forEach(d => {
            const x = Object.assign({ id: d.id }, d.data());
            if (x.excluido && x.excluido.em) return;
            if (!cb && U.chave(x.nome || "") !== U.chave(f.nome || "")) return;
            if (!achou) achou = x;
          });
          if (achou) {
            fichaBeca = achou;
            bTipo.value = achou.becaTipo || "";
            bTam.value = achou.tamanho || "";
            bFaixa.value = achou.faixa || "";
            bCap.value = achou.capelo || "";
            bMenos.checked = !!achou.menosLonga;
          }
          travarTam();
          ligarMenos();
        } catch (e) {
          console.warn("[Z7] ler beca do aluno", e);
        }
      })();
    }
    // grava a beca na ficha de aluguel (atualiza a existente ou cria uma sem valor)
    async function salvarBeca(agora) {
      if (!f || !adm || !becaBloco) return;
      const tipo = bTipo.value;
      const tam = semTamanho(tipo) ? "" : bTam.value;
      const menos = COM_MENOS_LONGA.includes(tipo) && bMenos.checked;
      if (!tipo && !fichaBeca) return; // nunca teve beca e continua sem: nada a gravar
      const { espelhar } = await import("./becas-uso.js");
      if (fichaBeca) {
        const campos = { becaTipo: tipo, tamanho: tam, menosLonga: menos, faixa: bFaixa.value, capelo: bCap.value, atualizadoEm: agora };
        await FS.updateDoc(FS.doc(db, "alugueis", fichaBeca.id), campos);
        espelhar(C, "aluno", fichaBeca.id, Object.assign({}, fichaBeca, campos));
      } else {
        const { criarAluguel } = await import("./cadastro-aluno.js");
        await criarAluguel(
          C,
          {
            inst: T.inst,
            ano: f.ano || anoTurma(T),
            serie: f.serie || "",
            turma: f.turma || "",
            codigo: f.codigo || "",
            nome: f.nome || "",
            contatos: f.contatos || [],
            tel: f.tel || "",
            resp: f.resp || "",
            endereco: f.endereco || {},
            seg: ""
          },
          {
            becaTipo: tipo,
            tamanho: tam,
            menosLonga: menos,
            faixa: bFaixa.value,
            capelo: bCap.value,
            valor: 0,
            pacote: ["beca"],
            pacoteQtd: {}
          }
        );
      }
    }
    // blocos numerados, no padrão do ➕ Cadastrar aluno
    blocosDesde(
      fp,
      [
        [nome.parentElement, "Aluno, mãe e pai"],
        [r0, "Kit e venda"],
        [r3, "Pagamento"],
        [fObs, "Observação"],
        becaBloco && [becaBloco, "Beca"]
      ].filter(Boolean)
    );
    const err = el("p", "err");
    err.hidden = true;
    fp.append(err);
    const a = botoes(fechar, preset.venda ? "Registrar venda" : "Salvar");
    if (preset.venda)
      fp.insertBefore(
        el(
          "p",
          "hint",
          `Compra a mais${preset.venda === "rep" ? " no repasse" : ", depois das fotos"}: o Kit 01 que o aluno já tem continua como está. O valor vem da tabela da turma e pode ser mudado se combinaram outro.`
        ),
        fp.firstChild.nextSibling
      );
    if (f && adm) {
      const del = el("button", "btn btn-danger", "Excluir");
      del.type = "button";
      del.onclick = async () => {
        const n = pagasDe(f);
        const ok = await excluir(C, {
          col: "formandos",
          id: f.id,
          rotulo: `${comId(f)} (${title(T.inst.nome)}${f.kit ? " · " + f.kit : ""})`,
          resumo: n ? `o aluno e ${n} pagamento${n > 1 ? "s" : ""} já lançado${n > 1 ? "s" : ""} (${brl(recebido(f))})` : ""
        });
        if (ok) fechar();
      };
      a.prepend(del);
    }
    fp.append(a);
    setTimeout(() => (f ? tel : nome).focus(), 30);
    fp.addEventListener("submit", async ev => {
      ev.preventDefault();
      err.hidden = true;
      const agora = new Date().toISOString();
      try {
        if (cpfIn.value.trim() && !cpfValido(cpfIn.value)) {
          err.textContent = "Confira o CPF: os números não batem (o banco recusa o boleto com CPF errado).";
          err.hidden = false;
          return;
        }
        const cpfNovo = soDigitos(cpfIn.value),
          endNovo = enderecoDoForm();
        if (f && !adm && !preset.venda) {
          const tels = lerTelefones(),
            novoTel = tels.tel,
            novaObs = obs.value.trim();
          await FS.updateDoc(
            FS.doc(db, "formandos", f.id),
            comAlteracao(
              f,
              {
                ...tels,
                obs: novaObs,
                cpf: cpfNovo,
                endereco: endNovo,
                fotoColegio: fezFoto.checked,
                naoFoiFormatura: naoFoi.checked,
                atualizadoEm: agora
              },
              C.me
            )
          );
          const campos = [
            novoTel !== (f.tel || "") ? `WhatsApp: ${f.tel || "—"} → ${novoTel || "—"}` : "",
            tels.contatos && JSON.stringify(tels.contatos) !== JSON.stringify(f.contatos || [])
              ? "telefones do aluno, da mãe e do pai"
              : "",
            novaObs !== (f.obs || "") ? "observação" : "",
            !!fezFoto.checked !== !!f.fotoColegio ? `fez foto no colégio: ${fezFoto.checked ? "sim" : "não"}` : "",
            !!naoFoi.checked !== !!f.naoFoiFormatura ? `não foi à formatura: ${naoFoi.checked ? "sim" : "não"}` : ""
          ].filter(Boolean);
          if (campos.length)
            FS.addDoc(FS.collection(db, "edicoes"), {
              col: "formandos",
              alunoId: f.id,
              codigo: f.codigo || "",
              aluno: f.nome || "",
              escola: f.instNome || "",
              ano: null,
              campos,
              por: C.me || "",
              porEmail: C.email || "",
              em: agora,
              visto: false
            }).catch(e => console.warn("[Z7] aviso de edição", e));
          fechar();
          U.toast("Salvo");
          return;
        }
        // formando repetido na turma: não cadastra de novo (para outro kit, use o botão de kit no cartão dele)
        if (!f && !preset.base) {
          const igual = T.lista.find(x => ativo(x) && U.chave(x.nome) === U.chave(nome.value));
          if (igual) {
            err.textContent = `${title(igual.nome)} já está cadastrado nesta turma. Para vender outro kit, use “${igual.status === "semkit" ? "🛒 Comprou kit" : "➕ Outro kit"}” no cartão dele.`;
            err.hidden = false;
            return;
          }
        }
        const k = kits.find(x => x.id === kit.value);
        const P = Math.max(1, n0(parc.value)),
          v = lerReais(valor.value);
        // (08/12/2026) valor em aberto: deixe o valor vazio para "a definir" (ex.: 2º kit cujo preço ainda será combinado)
        const aDefinir = !v;
        if (P < pagasDe(f || {})) {
          err.textContent = `Já tem ${pagasDe(f)} parcelas pagas; o número de parcelas não pode ser menor.`;
          err.hidden = false;
          return;
        }
        const saiu = st.value === "desistiu" || st.value === "reprovou";
        // ID digitado sem o ano ganha o ano da turma (CEPNCP-7 → 26CEPNCP-07)
        const codigo = codigoIn.value.trim()
          ? comAno(codigoIn.value.trim().toUpperCase(), anoTurma(T))
          : f
            ? f.codigo || ""
            : await codigoNovo(T, nome.value, pre);
        const body = {
          codigo,
          contrato: k && ehAdesao(k.id) ? "adesao" : "album",
          kitId: kit.value,
          kit: k ? k.nome : kitTxt.value.trim(),
          venda: venda.value,
          nome: nome.value.trim(),
          ...lerTelefones(),
          cpf: cpfNovo,
          endereco: endNovo,
          serie: serie.value,
          valor: v || 0,
          aDefinir,
          parcelas: P,
          primeiroVenc: venc.value,
          formaPag: fpg.value,
          status: st.value,
          obs: obs.value.trim(),
          fotoColegio: fezFoto.checked,
          naoFoiFormatura: naoFoi.checked,
          atualizadoEm: agora
        };
        if (saiu && pago) {
          const regra = st.value === "desistiu" ? `desistência: ${DEVOLVE_DESISTENCIA}% do pago` : "reprovação: pago menos serviços";
          body.devolucao = {
            valor: devolucao(st.value, pago, lerReais(serv.value)),
            servicos: lerReais(serv.value),
            regra,
            em: hoje()
          };
        }
        if (f && f.status === "semkit") body.vendidoEm = hoje();
        if (base) body.compraDe = base.id; // compra a mais de quem já tinha o Kit 01
        if (f) {
          // os pagamentos não mudam aqui. (24/12/2026) lidos de novo na hora de salvar: se uma parcela foi paga (Pix, boleto
          // ou outro aparelho) com esta janela aberta, ela continua registrada
          const ref = FS.doc(db, "formandos", f.id);
          const pagasAgora = await FS.runTransaction(db, async tx => {
            const s = await tx.get(ref);
            if (!s.exists()) throw new Error("Este aluno foi excluído enquanto a janela estava aberta.");
            const atual = Object.assign({ id: f.id }, s.data()),
              pags = pagamentosDe(atual);
            if (P < pags.length) return pags.length;
            const muda = Object.assign({}, body);
            if (Array.isArray(atual.vencs) && (body.primeiroVenc !== (atual.primeiroVenc || "") || P !== nParcelas(atual)))
              Object.assign(muda, { vencs: vencsAoMudar(atual, body.primeiroVenc, P), vencsAntes: null });
            Object.assign(muda, {
              pagamentos: pags,
              pagas: pags.length,
              proxVenc: proxVenc(Object.assign({}, atual, muda, { pagamentos: pags }))
            });
            tx.update(ref, comAlteracao(atual, muda, C.me));
            return 0;
          });
          if (pagasAgora) {
            err.textContent = `Já tem ${pagasAgora} parcelas pagas; o número de parcelas não pode ser menor.`;
            err.hidden = false;
            return;
          }
          await (await import("./nome-aluno.js")).espalharNome(C, "formandos", f, body.nome);
          // ID trocado: os outros kits do mesmo aluno ficam com o mesmo ID
          if (adm && codigo !== (f.codigo || "")) {
            const outros = T.lista.filter(x => x.id !== f.id && U.chave(x.nome) === U.chave(f.nome) && (x.codigo || "") !== codigo);
            if (outros.length) {
              const b = FS.writeBatch(db);
              outros.forEach(x => b.update(FS.doc(db, "formandos", x.id), { codigo, atualizadoEm: agora }));
              await b.commit();
            }
          }
          // beca na ficha de aluguel (não derruba o salvar do aluno se a beca falhar)
          try {
            await salvarBeca(agora);
          } catch (eb) {
            console.warn("[Z7] gravar beca do aluno", eb);
            U.toast("Aluno salvo, mas a beca não gravou. Tente de novo.");
          }
        } else {
          const n = adm ? Math.min(P, n0(jaPagas.value)) : 0,
            vals = dividir(v, P);
          const pags = Array.from({ length: n }, (_, i) => ({ data: hoje(), valor: vals[i], por: C.email || "" }));
          const novo = Object.assign(body, {
            pagamentos: pags,
            pagas: n,
            instId: T.inst.id,
            instNome: T.inst.nome,
            instTipo: T.inst.tipo || "",
            ano: anoTurma(T), // o ano da formatura (a turma do ano que vem vende desde agora)
            resp: T.inst.resp || C.me || "",
            respEmail: T.inst.respEmail || (adm ? "" : C.email || ""),
            vendidoEm: hoje(),
            criadoEm: agora,
            por: C.me || ""
          });
          novo.proxVenc = proxVenc(novo);
          await FS.addDoc(col, novo);
        }
        fechar();
        U.toast(preset.venda ? "Venda registrada 🎉" : f ? "Salvo" : "Aluno incluído");
      } catch (er) {
        C.handleErr(er);
      }
    });
  });
}
