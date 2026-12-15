// PR: o cartão de cada contato (para quem mandar, a mensagem pronta, os botões de cada etapa)
import { excluir, faixaExclusao, pedirTexto, escolher } from "./confirmar.js";
import { textoEscolha } from "./mockup.js";
import { el, title, sheet as sheetUi } from "./ui.js";
import * as U from "./util.js";
import { faltando, situacaoTxt, enderecoTxt, historicoPlanilha, prazoEntrega, MOTIVOS_CAIDO, motivoPreco } from "./repasse-dados.js";
import { avisoTel } from "./aluno-id.js";
import { botaoEntregaSite } from "./entrega-site.js";
import { tipoPorKit } from "./entrega-regras.js";
import { kitDe } from "./kits.js";
import { fmtTel } from "./numeros.js";
import { whatsAtivo } from "./numeros-tela.js";
import { linhasRetorno, abrirRetorno } from "./retorno.js";
import { nomeEtapaPR } from "./repasse-dados.js";
import { faseDe, nomeFase } from "./pr-fases.js";
import { barraFase } from "./pr-fases-tela.js";
import {
  colNome,
  ehFormatura,
  C,
  tab,
  seg,
  ABERTAS,
  segDe,
  segNome,
  status,
  lockInfo,
  contatoPadrao,
  contatoAtual,
  escolherContato,
  vendaDe,
  precos,
  precoTxt,
  cartaoTxt,
  parcDe,
  assumir,
  save,
  claim,
  semPreco,
  NOME_VENDA,
  parcTxt
} from "./repasse-estado.js";
import { avisoSemPreco, travarMensagensSemValor } from "./precos-colegio.js";
import { passo, comContatado } from "./repasse-mensagens.js";
import { openPago, openEntrega, openNotas } from "./repasse-janelas.js";
import { openDados } from "./repasse-form.js";
import { passarAluno } from "./passar-pr.js";
import { prazoParaMandar, linhaPrazo } from "./prazo-atendimento.js";
import { abrirFotosDoAluno, abrirPreviaDoAluno } from "./fotos-aluno.js";

// aviso dos telefones que com certeza estão errados (DDD que não existe, celular sem o 9...)
function telAvisos(it) {
  const ruins = (it.contatos || []).map(c => [c, avisoTel(c.tel)]).filter(([, a]) => a && !/fixo/.test(a));
  if (!ruins.length) return "";
  return "⚠️ Telefone a conferir: " + ruins.map(([c, a]) => `${tipoTxt(c.tipo) || "contato"} (${a})`).join(", ");
}

// o contato do próprio aluno fica gravado como "Formando" (planilhas antigas); na tela aparece "Aluno"
const tipoTxt = t => (t === "Formando" ? "Aluno" : t || "");
export function card(it) {
  const s = status(it);
  const e = el("article", "card " + (["late", "today", "won"].includes(s) ? s : ""));
  const fx = faixaExclusao(C, colNome(), it, () => import("./juntar-colegio.js").then(m => m.apagarAluno(C, colNome(), it)));
  if (fx) e.append(fx);
  const top = el("div", "card-top");
  // botão vermelho de excluir (Regra 6): o admin exclui; a equipe pede ao Adriano
  const bx = el("button", "btn-excluir", "🗑️");
  bx.type = "button";
  bx.title = "Excluir aluno";
  bx.setAttribute("aria-label", "Excluir aluno");
  bx.onclick = () =>
    excluir(C, {
      col: colNome(),
      id: it.id,
      rotulo: `${title(it.nome) || "Aluno"} (${title(it.escola || "")} ${it.ano || ""})`,
      // apaga e já tira o aluno da lista de colégios (e do índice de telefones)
      apagar: () => import("./juntar-colegio.js").then(m => m.apagarAluno(C, colNome(), it))
    });
  top.append(
    el("h3", "name", title(it.nome) || "Sem nome"),
    el("span", "stage", faseDe(it) ? nomeFase(faseDe(it)).toUpperCase() : nomeEtapaPR(it.etapa)),
    bx
  );
  e.append(top);

  const meta = el("div", "meta");
  [
    [it.codigo ? "🆔 " + it.codigo : "", "id"],
    [tab === "buscar" && segDe(it) ? segNome(segDe(it)) : "", "svc"],
    [C.nomeDe(it) ? "👤 " + U.first(C.nomeDe(it)) : "", ""],
    [title(it.escola), "svc"],
    [[it.curso, it.turma].filter(Boolean).join(" · "), ""],
    [it.ano ? String(it.ano) : "", ""],
    [it.valor ? U.money(it.valor) : "", ""],
    [telAvisos(it), "warn"],
    // admin: contato antigo cujo responsável não está ligado a ninguém da Equipe (a equipe não vê)
    [C.isAdmin && it.resp && !it.respEmail ? `⚠️ “${title(it.resp)}” sem cadastro: ninguém da equipe vê` : "", "warn"]
  ].forEach(([v, c]) => {
    if (v) meta.append(el("span", "tag " + c, v));
  });
  e.append(meta);

  // Para quem mandar
  const cs = it.contatos || [];
  let escolhido = contatoAtual(it);
  const quem = el("div", "quem");
  const ns0 = passo(it, escolhido);
  if (cs.length > 1 && ns0) {
    quem.append(el("small", null, "Mandar para:"));
    cs.forEach(c => {
      const b = el("button", "chip chip-sm", `${tipoTxt(c.tipo)}${c.nome ? " (" + U.first(title(c.nome)) + ")" : ""}`);
      b.type = "button";
      b.setAttribute("aria-pressed", String(c === escolhido));
      b.onclick = () => {
        escolhido = c;
        escolherContato(it, c);
        quem.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        paintNext();
      };
      quem.append(b);
    });
    e.append(quem);
  }
  const tels = el("div", "phone");
  tels.textContent = cs.map(c => `${tipoTxt(c.tipo)}: ${c.tel}`).join(" · ") || "Sem telefone";
  e.append(tels);

  if (it.etapa === "INCOMPLETO") e.append(el("p", "wait", "Falta: " + (faltando(it).join(", ") || "conferir dados")));
  const fu = el("div", "fu " + (s === "late" ? "late" : s === "today" ? "today" : it.followup ? "" : "none"));
  fu.textContent = situacaoTxt(it, s);
  e.append(fu);
  // (08/12/2026) sinal pro vendedor: sem o CEP, lembrar de pedir ao mandar o link (precisa para a entrega/etiqueta)
  const faltaCep = semCep(it);
  if (faltaCep && ["INTERESSADO", "PAGO"].includes(it.etapa))
    e.append(
      el(
        "p",
        "wait",
        it.etapa === "PAGO" ? "📍 Falta o CEP para enviar — peça ao cliente." : "📍 Peça o CEP junto com o link (precisa para a entrega)."
      )
    );
  const pz = prazoEntrega(it, U.todayStr());
  // (08/12/2026) entrega ainda não combinada: o tempo que falta pra entregar vai em vermelho, ao lado do aviso
  const semEntregaComb = it.etapa === "PAGO" && (!it.entregaTipo || it.entregaTipo.startsWith("A combinar"));
  if (pz && semEntregaComb) {
    fu.append(document.createTextNode(" "));
    fu.append(el("span", "prazo vermelho", pz.texto));
  } else if (pz) {
    e.append(el("p", "prazo " + pz.cor, pz.texto));
  }
  // pediu contato depois (motivo e data) e o histórico de motivos
  linhasRetorno(it).forEach(x => e.append(x));
  const end = enderecoTxt(it);
  if (end) e.append(el("p", "notes", "📍 " + end));
  if (it.notas) e.append(el("p", "notes", it.notas));
  // o que veio da planilha (status, motivo/observação, vendedor, pagamento…): para saber o que aconteceu antes de conversar
  const hp = historicoPlanilha(it);
  if (hp) e.append(el("p", "notes", "📋 Histórico da planilha: " + hp));
  if (it.ultimo && it.ultimo.em)
    e.append(
      el(
        "div",
        "last",
        "Último contato: " +
          (U.first(it.ultimo.por) || "—") +
          " · " +
          U.fmtDate(U.ds(new Date(it.ultimo.em))) +
          " às " +
          U.hhmm(it.ultimo.em) +
          (it.ultimo.whats ? " · 📱 " + it.ultimo.whats.split(" / ").map(fmtTel).join(" / ") : "")
      )
    );

  const li = lockInfo(it);
  if (li) e.append(travaDoCartao(it, li));
  const blocked = li && !li.mine;

  const box = el("div", "next");
  e.append(box);
  const paintNext = () => desenharProximo(box, it, escolhido, blocked, li);
  paintNext();

  e.append(acoesDoCartao(it, li, e));
  // colégio sem preço: aviso vermelho no alto e as mensagens com valor travadas
  if (semPreco(it)) {
    e.insertBefore(avisoSemPreco(C, it, vendaDe(it), NOME_VENDA[vendaDe(it)], segDe(it)), e.firstChild);
    travarMensagensSemValor(e);
  }
  return e;
}

// (08/12/2026) sem o CEP, lembrar o vendedor de pedir ao mandar o link (precisa para a entrega/etiqueta).
// (15/12/2026) fica fora do cartão: os botões Pix · Boleto · Cartão (em outra função) também avisam; antes davam
// erro depois de mandar a cobrança, porque o aviso só existia dentro do cartão.
const semCep = it => String((it.endereco || {}).cep || "").replace(/\D/g, "").length !== 8;
const lembrarCep = it => semCep(it) && U.toast("📍 Peça o CEP do cliente — precisa para a entrega (etiqueta).");

// (15/12/2026) 1º contato em 3 toques: 1️⃣ oi · 2️⃣ quem sou · 3️⃣ a pergunta, um de cada vez. O seguinte só libera
// depois de ESPERA segundos (com contagem): mensagens curtas e espaçadas parecem conversa de gente, não de robô, e o
// WhatsApp bloqueia menos. Cada mensagem já vem sorteada entre várias versões (repasse-mensagens.js). O progresso
// fica guardado neste aparelho, por aluno e telefone. Se a família responder antes, é só tocar em "Quer ver a prévia".
export const ESPERA_TOQUE = 45;
const chaveToque = (it, d) => "z7toques:" + (it.id || it.nome) + ":" + d;
export function lerToques(it, d) {
  try {
    const v = JSON.parse(localStorage.getItem(chaveToque(it, d)) || "null");
    return v && typeof v.n === "number" ? v : { n: 0, em: 0 };
  } catch (_) {
    return { n: 0, em: 0 };
  }
}
function gravarToque(it, d, n) {
  try {
    localStorage.setItem(chaveToque(it, d), JSON.stringify({ n, em: Date.now() }));
  } catch (_) {}
}
function desenharToques(it, d, toques, aoMandar, redesenhar) {
  const box = el("div", "toques");
  const st = lerToques(it, d);
  const NOMES = ["1️⃣ Oi", "2️⃣ Quem sou", "3️⃣ Pergunta"];
  let timer = null;
  toques.forEach((txt, i) => {
    const linha = el("div", "toque" + (st.n > i ? " feito" : st.n === i ? " agora" : ""));
    const a = el("a", "btn btn-sm " + (st.n === i ? "btn-primary" : ""), st.n > i ? "✓ " + NOMES[i].slice(4) : NOMES[i]);
    a.href = "https://wa.me/" + d + "?text=" + encodeURIComponent(txt);
    a.target = "_blank";
    a.rel = "noopener";
    const falta = i === 0 || st.n !== i ? 0 : Math.ceil(ESPERA_TOQUE - (Date.now() - st.em) / 1000);
    const travar = st.n !== i || falta > 0;
    if (travar) {
      a.setAttribute("aria-disabled", "true");
      a.classList.add("btn-off");
      a.tabIndex = -1;
      a.addEventListener("click", e => e.preventDefault());
    } else
      a.addEventListener("click", () => {
        gravarToque(it, d, i + 1);
        aoMandar();
        setTimeout(redesenhar, 400);
      });
    if (st.n === i && falta > 0) {
      a.textContent = "⏳ " + falta + "s";
      a.title = "Espere um pouco entre as mensagens, como numa conversa";
      timer = setInterval(() => {
        // relê o horário guardado (outra aba do app pode ter mandado o toque)
        const f = Math.ceil(ESPERA_TOQUE - (Date.now() - lerToques(it, d).em) / 1000);
        if (!a.isConnected) return clearInterval(timer);
        if (f <= 0) {
          clearInterval(timer);
          redesenhar();
        } else a.textContent = "⏳ " + f + "s";
      }, 1000);
    }
    linha.append(a, el("span", "toque-txt", txt));
    box.append(linha);
  });
  box.append(
    el(
      "small",
      "hint",
      st.n >= toques.length
        ? "Pronto! Toque em “Enviei ✓”. Se responderem, toque em “Quer ver a prévia ✓” e mande o link."
        : "Uma de cada vez. Se a família responder antes, toque em “Quer ver a prévia ✓” e mande o link."
    )
  );
  return box;
}

// Próximo passo do contato: a mensagem pronta para quem foi escolhido e os botões de enviar
export function desenharProximo(box, it, escolhido, blocked, li) {
  const F0 = U.first(title(it.nome));
  box.innerHTML = "";
  const ns = passo(it, escolhido);
  if (!ns) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const msg = el("p", null, ns.link ? ns.msg.replace("[link]", "(o link das fotos deste aluno)") : ns.msg);
  box.append(el("small", null, "Próximo passo: " + ns.title));
  if (!ns.toques) box.append(msg);
  // o texto com o preço nunca vai sem a foto: a prévia vai antes (20/11/2026)
  if (ns.mockup) box.append(el("p", "wait", "📸 Primeiro mande a foto da prévia (botão 🖼️ abaixo). Depois mande este texto com o preço."));
  if (blocked) {
    box.append(el("p", "wait", "Espere " + U.first(li.por) + " terminar, ou toque em “Assumir mesmo assim”."));
    return;
  }
  const row = el("div", "row");
  const d = escolhido ? U.digits(escolhido.tel) : "";
  if (ns.toques && d)
    box.append(
      desenharToques(
        it,
        d,
        ns.toques,
        () => claim(it),
        () => desenharProximo(box, it, escolhido, blocked, li)
      )
    );
  else if (ns.link && d) {
    // (15/12/2026) o link das fotos com os 3 kits: cria (ou renova) o link e abre o WhatsApp com a mensagem
    const bl = U.mkBtn("📎 Mandar as fotos e os kits", "btn-sm btn-primary", async () => {
      bl.disabled = true;
      claim(it);
      try {
        const { mandarLinkPagamento } = await import("./link-pagamento.js");
        await mandarLinkPagamento(C, it, {
          tel: escolhido.tel,
          precoTxt: precoTxt(it),
          cartaoTxt: cartaoTxt(it),
          mensagem: codigo => ns.msg.replace("[link]", "https://z7studio.com.br/previa/?c=" + codigo),
          salvar: (patch, m) => save(it, patch, m)
        });
        lembrarCep(it);
      } catch (e) {
        C.handleErr(e);
      } finally {
        bl.disabled = false;
      }
    });
    row.append(bl);
  } else if (d) {
    const a = el("a", "btn btn-sm btn-primary", ns.mockup ? "Abrir no WhatsApp (depois da prévia)" : "Abrir no WhatsApp");
    a.href = "https://wa.me/" + d + "?text=" + encodeURIComponent(ns.msg);
    a.target = "_blank";
    a.rel = "noopener";
    a.addEventListener("click", () => claim(it));
    row.append(a);
  }
  if (!ns.toques && !ns.link)
    row.append(
      U.mkBtn("Copiar texto", "", async () => {
        claim(it);
        try {
          await navigator.clipboard.writeText(ns.msg);
          U.toast("Texto copiado");
        } catch (_) {
          const r = document.createRange();
          r.selectNodeContents(msg);
          const sel = getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
          U.toast("Texto selecionado, copie com o dedo");
        }
      })
    );
  // ⏳ até quando vai o atendimento da família (o representante pode dar mais dias)
  if (it.etapa === "INTERESSADO" && it.prazoAtendimento) box.append(linhaPrazo(C, it, (patch, msg) => save(it, patch, msg)));
  // fotos do aluno direto do Google Drive (quando a pasta das prévias está ligada em Ajustes)
  // (15/12/2026) PR: as imagens saem sem preço (os 3 valores juntos vão no link da prévia)
  if (C.P.drivePrevias)
    row.append(
      U.mkBtn("🖼️ Fotos do aluno", "", () =>
        ehFormatura() ? abrirFotosDoAluno(C, it, precoTxt(it), cartaoTxt(it)) : abrirFotosDoAluno(C, it, "", "")
      )
    );
  // a prévia fica sempre à mão (desde o 1º contato); com o Drive ligado, o "Fotos do aluno" já abre a prévia
  // com as fotos dele, então o botão "Prévia" sai (13/11/2026: os dois faziam a mesma coisa)
  if (!C.P.drivePrevias)
    row.append(
      U.mkBtn("🖼️ Prévia", "", async () =>
        abrirPreviaDoAluno(C, it, {
          tel: (contatoAtual(it) || {}).tel,
          encarte: vendaDe(it) === "paspatur" ? await (await import("./encarte.js")).encarteDoColegio(it.escola) : undefined,
          nome: title(it.nome),
          escola: title(it.escola),
          // (15/12/2026) PR: a imagem sai sem preço (os 3 valores juntos vão no link da prévia)
          preco: ehFormatura() ? precoTxt(it) : "",
          prazo: prazoParaMandar(it).prazo,
          cartao: ehFormatura() ? cartaoTxt(it) : "",
          toast: U.toast,
          maxFotos: ehFormatura() ? 70 : 15,
          kit: vendaDe(it) === "paspatur" ? "paspatur" : "pr"
        })
      )
    );
  if (it.etapa === "INTERESSADO")
    row.append(
      U.mkBtn("📷 Fotos para escolher", "", () =>
        abrirPreviaDoAluno(C, it, {
          tel: (contatoAtual(it) || {}).tel,
          nome: title(it.nome),
          escola: title(it.escola),
          preco: precoTxt(it),
          prazo: prazoParaMandar(it).prazo,
          cartao: cartaoTxt(it),
          modo: "escolha",
          maxFotos: ehFormatura() ? 70 : 15,
          kit: vendaDe(it) === "paspatur" ? "paspatur" : "pr"
        })
      )
    );
  if (it.etapa === "INTERESSADO" && d) {
    const a3 = el("a", "btn btn-sm", "✍️ Pedir a escolha");
    a3.href = "https://wa.me/" + d + "?text=" + encodeURIComponent(textoEscolha(F0, vendaDe(it)));
    a3.target = "_blank";
    a3.rel = "noopener";
    row.append(a3);
  }
  // Depois que a última oferta foi enviada (Repasse), o link do cartão passa a ser o da última oferta.
  const P = precos(it);
  const ultimaOferta = segDe(it) === "rep" && P.kitFinal && (it.tentInteresse || 0) >= 2;
  const ultima = ultimaOferta;
  const pixVal = segDe(it) === "lf" ? P.lfPix || P.kitPreco : ultimaOferta ? P.kitFinal : P.kitPromo || P.kitPreco;
  const valCartao = ultima ? P.kitFinal : segDe(it) === "lf" ? P.lfCartao : P.kitCartao;
  // 17/11/2026: com o link da prévia, o pagamento é pela página do site (Pix ou cartão na InfinitePay): a visita
  // conta para o site e o aluno vira Pago sozinho. Sem o link, o botão cria um (link-pagamento.js).
  if (it.etapa === "INTERESSADO" && d) {
    // (25/11/2026) o botão cria (ou renova, com o valor do momento) o link deste aluno: a mesma página da prévia, com
    // o botão Pagar. O link fixo da InfinitePay não dizia quem pagou, e o aluno não virava Pago sozinho
    // (03/12/2026) as três formas, nesta ordem: 💠 Pix · 📄 Boleto (Banco Inter, na hora) · 💳 Cartão (InfinitePay)
    const pc = parcDe(it);
    const colecao = colNome();
    const alvoInter = () => ({
      col: colecao,
      id: it.id,
      nome: it.nome,
      tel: (contatoAtual(it) || {}).tel,
      valor: pixVal,
      desc: `${NOME_VENDA[vendaDe(it)] || "Kit"} - ${title(it.nome)}`.slice(0, 120),
      oque: `do ${NOME_VENDA[vendaDe(it)] || "kit"}`,
      cpf: it.cpf,
      endereco: it.endereco,
      cepColegio: () => import("./inter-cobrar.js").then(m => m.enderecoDoColegio(C, it.escola)),
      salvar: patch => save(it, patch, "Dados do pagamento anotados")
    });
    const inter = tipo => async () => {
      try {
        const { cobrarInter } = await import("./inter-cobrar.js");
        await cobrarInter(C, alvoInter(), tipo);
        lembrarCep(it);
      } catch (e) {
        C.handleErr(e);
      }
    };
    [
      ["💠 Pix", "pix"],
      ["📄 Boleto", "boleto"]
    ].forEach(([t, tipo]) => {
      const x = U.mkBtn(t, "btn-sm btn-pagar", inter(tipo));
      x.dataset.pagar = tipo;
      row.append(x);
    });
    const b = U.mkBtn(ultima ? "💳 Cartão (última oferta)" : "💳 Cartão", "btn-sm btn-pagar", async () => {
      b.disabled = true;
      try {
        const { mandarLinkPagamento } = await import("./link-pagamento.js");
        await mandarLinkPagamento(C, it, {
          tel: (contatoAtual(it) || {}).tel,
          // na última oferta, a página mostra o valor da última oferta
          precoTxt: ultima ? U.money(P.kitFinal) : precoTxt(it),
          cartaoTxt: ultima ? `${U.money(P.kitFinal)} no cartão · ${parcTxt(pc)}` : cartaoTxt(it),
          pixVal,
          valCartao,
          parc: parcTxt(pc),
          salvar: (patch, msg) => save(it, patch, msg)
        });
        lembrarCep(it);
      } catch (e) {
        C.handleErr(e);
      } finally {
        b.disabled = false;
      }
    });
    b.title = "Cria o link deste aluno: quando a família pagar, ele vira Pago sozinho";
    b.dataset.pagar = "cartao";
    row.append(b);
  }
  // (25/11/2026) sem Pix Copia e Cola fixo nem link fixo da InfinitePay: o pagamento é sempre pela página do aluno
  // (Pix ou cartão), que dá a baixa sozinha. O que não dá baixa sozinho saiu do app.
  if (ns.then)
    row.append(
      U.mkBtn("Enviei ✓", "btn-ok", () => {
        const p = {
          etapa: ns.then.etapa,
          followup: ns.then.days < 0 ? null : U.addDays(ns.then.days),
          atendendo: null,
          ultimo: {
            por: C.me || "—",
            porEmail: C.email || "",
            whats: whatsAtivo(C, segDe(it) || seg),
            em: new Date().toISOString(),
            para: escolhido ? escolhido.tipo : ""
          }
        };
        if (ns.then.count) p.tentativas = (it.tentativas || 0) + 1;
        // quem recebeu a 1ª mensagem (ou a prévia): o próximo envio para ele segue a conversa
        if (escolhido) p.contatados = comContatado(it, escolhido);
        // a mensagem enviada fica na conversa do aluno (janela do aluno → Conversa)
        p.conversa = [...(it.conversa || []), { de: "estudio", txt: ns.msg, em: p.ultimo.em, por: C.me || "" }].slice(-60);
        if (ns.then.countI) p.tentInteresse = (it.tentInteresse || 0) + 1;
        // (28/11/2026) mandou a prévia (ou a mensagem depois dela): o aluno vai para Aguardando resposta sozinho
        if (p.etapa === "INTERESSADO" && faseDe(it) !== "interessados")
          Object.assign(p, { fase: "aguardando", aguardandoDesde: U.todayStr(), previsto: null });
        if (!it.resp && !it.respEmail && C.me) Object.assign(p, assumir(it));
        save(it, p, p.etapa === "NÃO QUER" ? "Contato encerrado" : "Próximo contato em " + U.fmtDate(p.followup));
      })
    );
  box.append(row);
}
// Quem está respondendo este contato agora (evita duas pessoas mandando mensagem para a mesma família)
function travaDoCartao(it, li) {
  const lk = el("div", "lock " + (li.mine ? "mine" : "other"));
  lk.append(
    el(
      "span",
      null,
      li.mine
        ? "✋ Você está respondendo (desde " + U.hhmm(li.desde) + ")"
        : "⚠️ " + U.first(li.por) + " está respondendo desde " + U.hhmm(li.desde)
    )
  );
  lk.append(
    li.mine
      ? U.mkBtn("Liberar", "", () => save(it, { atendendo: null }, "Cartão liberado"))
      : U.mkBtn("Assumir mesmo assim", "", () =>
          save(it, { atendendo: { por: C.me, desde: new Date().toISOString() } }, "Agora você está respondendo")
        )
  );
  return lk;
}
// Botões do cartão conforme a etapa (e: o cartão, para o aviso de venda a conferir)
function acoesDoCartao(it, li, e) {
  const act = el("div", "actions");
  // (28/11/2026) ◀ ▶ entre as etapas da equipe: A trabalhar · Aguardando resposta · Negociando · Retorno · Provável venda
  const P0 = precos(it);
  const barra = barraFase(C, it, {
    salvar: (patch, msg) =>
      save(it, Object.assign(patch, !it.resp && !it.respEmail && C.me ? assumir(it) : {}), msg, { semConfirmar: true }),
    contato: contatoAtual(it),
    kit: ehFormatura() ? "" : NOME_VENDA[vendaDe(it)],
    valor: segDe(it) === "lf" ? P0.lfPix || P0.kitPreco : P0.kitPromo || P0.kitPreco
  });
  if (barra) e.append(barra);
  // a equipe também corrige os dados e os contatos; o Adriano é avisado de quem editou qual aluno
  act.append(
    U.mkBtn(it.etapa === "INCOMPLETO" ? "Completar dados" : "Editar dados", it.etapa === "INCOMPLETO" ? "btn-primary" : "", () =>
      openDados(it)
    )
  );
  // admin: passar este aluno para alguém da equipe
  if (C.isAdmin && !["PAGO", "ENTREGUE", "SEM TELEFONE"].includes(it.etapa))
    act.append(
      U.mkBtn("📤 Passar para a equipe", "", () => passarAluno(C, it, (patch, msg) => save(it, patch, msg, { semConfirmar: true })))
    );
  if (it.etapa === "NA FILA")
    act.append(
      U.mkBtn("Separar para mim", "btn-primary", () =>
        save(
          it,
          { etapa: "SEPARADO", ...assumir(it), separadoEm: U.todayStr(), separadoSeg: segDe(it) || seg, followup: U.todayStr() },
          "Separado para hoje"
        )
      )
    );
  if (ABERTAS.includes(it.etapa) && !li) act.append(U.mkBtn("✋ Estou respondendo", "", () => claim(it)));
  if (it.etapa === "SEPARADO" || it.etapa === "CONTATADO")
    act.append(
      U.mkBtn("Quer ver a prévia ✓", "btn-ok", () =>
        save(
          it,
          Object.assign(
            {
              etapa: "INTERESSADO",
              fase: "negociando",
              followup: U.todayStr(),
              tentInteresse: 0,
              contatados: comContatado(it, contatoAtual(it))
            },
            prazoParaMandar(it).patch || {}
          ),
          "Ótimo! Agora mande a prévia"
        )
      )
    );
  if (ABERTAS.includes(it.etapa)) {
    // (25/11/2026) venda registrada à mão só pelo Adriano e pela Luciana (dinheiro no estúdio); o resto dá baixa sozinho
    if (C.isAdmin) act.append(U.mkBtn("Pagou 💰", "btn-ok", () => openPago(it)));
    act.append(
      U.mkBtn("🆘 Ajuda de vendas", "", () =>
        import("./ajuda-vendas.js")
          .then(m =>
            m.abrirAjuda(C, {
              aluno: it.nome,
              colegio: it.escola,
              precoModulo: precoTxt(it),
              card: ehFormatura() ? "formatura" : vendaDe(it) === "paspatur" ? "paspatur" : "pr",
              contato: (contatoPadrao(it) || {}).nome
            })
          )
          .catch(e2 => C.handleErr(e2))
      )
    );
    act.append(U.mkBtn("Remarcar +1d", "", () => save(it, { followup: U.addDays(1) }, "Remarcado para " + U.fmtDate(U.addDays(1)))));
    act.append(U.mkBtn("Não quer", "", () => save(it, { etapa: "NÃO QUER", followup: null, atendendo: null }, "Contato encerrado")));
    act.append(
      U.mkBtn("Número errado", "", () => save(it, { etapa: "SEM CONTATO", followup: null, atendendo: null }, "Marcado como sem contato"))
    );
  }
  if ((it.etapa === "PAGO" || it.etapa === "ENTREGUE") && it.conferido === false) {
    e.append(
      el(
        "p",
        "wait",
        `⏳ Venda a conferir: ${U.money(it.valor)} · ${it.formaPag || ""}${it.valorForaTabela ? " · valor fora da tabela" : ""}${it.comprovante ? " · " + it.comprovante : ""}`
      )
    );
    if (C.isAdmin)
      act.append(
        U.mkBtn("✔ Conferir venda", "btn-verde", () =>
          save(it, { conferido: true, conferidoPor: C.email || "", conferidoEm: U.todayStr() }, "Venda conferida ✔")
        )
      );
  }
  if (it.etapa === "PAGO") act.append(U.mkBtn("📍 Endereço e data", "", () => openEntrega(it)));
  // (15/12/2026) as fotos digitais pelo site, com senha (o admin sobe; ao mandar o link, pergunta se já foi entregue)
  if (it.etapa === "PAGO" || it.etapa === "ENTREGUE") {
    const bSite = botaoEntregaSite(C, {
      ref: "repasse/" + it.id,
      nome: it.nome,
      tel: it.tel,
      deQue: "do kit",
      tipo: tipoPorKit(kitDe(it)),
      entrega: it.entregaSite,
      antes: it.entregaSiteAntes,
      gravar: patch => save(it, patch, patch.entregaSite ? "Entrega no site atualizada" : "Entrega tirada do site"),
      aoMandar: async () => {
        if (it.etapa === "PAGO")
          await save(it, { etapa: "ENTREGUE", entregueEm: U.todayStr(), followup: U.addDays(2) }, "Entrega registrada 🎉");
      }
    });
    if (bSite) act.append(bSite);
  }
  if (it.etapa === "PAGO")
    act.append(
      U.mkBtn("Entregue ✓", "btn-ok", () =>
        save(it, { etapa: "ENTREGUE", entregueEm: U.todayStr(), followup: U.addDays(2) }, "Entrega registrada 🎉")
      )
    );
  // pediu para falar outro dia (ex.: não consegue pagar agora): motivo + data; nesse dia volta para a lista
  // (24/11/2026) provável venda: o dia, a hora e com quem falar para fechar (aviso no celular na hora)
  if (ABERTAS.includes(it.etapa) && !it.naoContatar)
    act.append(
      U.mkBtn(it.retorno && it.retorno.hora ? "📅 Remarcar retorno" : "📅 Data de retorno", "btn-primary", () =>
        abrirRetorno(
          C,
          it,
          patch =>
            save(
              it,
              Object.assign(
                patch,
                { followup: patch.retorno.data, atendendo: null, etapa: "INTERESSADO", fase: "retorno", previsto: null },
                !it.resp && !it.respEmail && C.me ? assumir(it) : {}
              ),
              `Retorno marcado: ${U.fmtDate(patch.retorno.data)} às ${patch.retorno.hora}`,
              { semConfirmar: true }
            ),
          { venda: true, contatos: it.contatos || [], contato: contatoAtual(it) }
        )
      )
    );
  if ((ABERTAS.includes(it.etapa) || ["NÃO QUER", "SEM CONTATO"].includes(it.etapa)) && !it.naoContatar)
    act.append(
      U.mkBtn("📅 Pediu contato depois", "", () =>
        abrirRetorno(C, it, patch =>
          save(
            it,
            Object.assign(
              patch,
              {
                followup: patch.retorno.data,
                atendendo: null,
                etapa: "INTERESSADO",
                fase: "retorno",
                previsto: null
              },
              !it.resp && !it.respEmail && C.me ? assumir(it) : {}
            ),
            "Anotado: volta para a lista em " + U.fmtDate(patch.retorno.data)
          )
        )
      )
    );
  if (["NÃO QUER", "SEM CONTATO"].includes(it.etapa) && !it.naoContatar)
    act.append(
      U.mkBtn("Reabrir", "", () =>
        save(it, { etapa: "SEPARADO", followup: U.todayStr(), tentativas: 0, tentInteresse: 0, ...assumir(it) }, "Contato reaberto")
      )
    );
  if (it.etapa === "ENTREGUE" && it.followup) act.append(U.mkBtn("Concluir", "", () => save(it, { followup: null }, "Concluído")));
  act.append(U.mkBtn("Notas", "", () => openNotas(it)));
  if (C.isAdmin && (it.alteracoes || []).length)
    act.append(
      U.mkBtn("🕘 Histórico", "", () =>
        import("./alteracoes.js").then(m => sheetHist("Histórico · " + U.first(title(it.nome)), m.linhasAlteracoes(it)))
      )
    );
  // PR, Paspatur e Formatura: "Caído" (não vai querer) com o motivo obrigatório; só o Adriano resgata
  {
    if (it.etapa === "CAÍDO") {
      act.append(el("p", "wait", "⬇️ Caído: " + (it.caidoMotivo || "sem motivo") + (it.caidoPor ? ` (${U.first(it.caidoPor)})` : "")));
      if (C.isAdmin)
        act.append(
          U.mkBtn("↩️ Resgatar aluno para nova negociação", "btn-primary", async () => {
            // a observação do resgate é obrigatória (fica no aluno, junto com quem resgatou e quando)
            const obs = await pedirTexto("Resgatar o aluno?", `${title(it.nome)} volta para a fila. Observação (obrigatória):`, {
              placeholder: "ex.: a mãe pediu para falar de novo em março",
              ok: "Resgatar"
            });
            if (!obs) return;
            save(
              it,
              {
                etapa: "NA FILA",
                resp: "",
                respEmail: "",
                followup: null,
                resgatadoEm: U.todayStr(),
                resgatadoPor: C.me || "",
                resgateObs: obs
              },
              "Aluno de volta na fila",
              { semConfirmar: true }
            );
          })
        );
    } else if (!["PAGO", "ENTREGUE"].includes(it.etapa))
      act.append(
        U.mkBtn("⬇️ Caído", "", async () => {
          let motivo = await pedirTexto("Marcar como Caído", `Por que ${U.first(title(it.nome))} não vai querer? (obrigatório)`, {
            placeholder: "ex.: já comprou com outra empresa; sem condições agora",
            atalhos: MOTIVOS_CAIDO
          });
          if (!motivo) return;
          // achou caro: antes de deixar cair, oferecer a opção mais em conta
          // (PR: o Paspatur, a opção mais barata das 3; Formatura → PR ou as fotos digitais)
          const ofertas = ehFormatura() ? ["o PR", "as fotos digitais"] : vendaDe(it) !== "paspatur" ? ["o Paspatur"] : [];
          if (ofertas.length && motivoPreco(motivo)) {
            const txt = ofertas.join(" ou ");
            const r = await escolher(
              `Já ofereceu ${txt}?`,
              `Antes de marcar ${U.first(title(it.nome))} como caído por preço, ofereça ${txt}: é a opção mais em conta e muita família que acha caro aceita.`,
              [
                ...ofertas.map(o => ({ v: o, txt: ofertas.length > 1 ? "Vou oferecer " + o : "Vou oferecer agora", cls: "btn-primary" })),
                { v: "nao", txt: "Já ofereci, não quis" }
              ]
            );
            if (!r) return;
            // PR: "Vou oferecer agora" já marca o Paspatur como o kit escolhido (as mensagens saem com o valor dele)
            if (r === "o Paspatur") {
              const { trocarVenda } = await import("./venda-como.js");
              if (await trocarVenda(it, "paspatur")) return;
              return U.toast("Ofereça o Paspatur e volte aqui se não quiser");
            }
            if (r !== "nao") return U.toast(`Ofereça ${r} e volte aqui se não quiser`);
            motivo += ` (ofereceu ${txt} e não quis)`;
          }
          // (15/12/2026) já estava no Paspatur (a opção mais barata) e mesmo assim achou caro
          else if (!ehFormatura() && vendaDe(it) === "paspatur" && motivoPreco(motivo)) motivo += " (já estava no Paspatur)";
          save(
            it,
            { etapa: "CAÍDO", caidoMotivo: motivo, caidoEm: U.todayStr(), caidoPor: C.me || "", followup: null, atendendo: null },
            "Marcado como Caído",
            { semConfirmar: true }
          );
        })
      );
  }
  return act;
}

// quem mudou o quê e quando (só o Adriano vê)
function sheetHist(t, linhas) {
  sheetUi(t, (p, close) => {
    linhas.forEach(l => p.append(el("div", "virada-linha", l)));
    p.append(U.mkBtn("Fechar", "", close));
  });
}
