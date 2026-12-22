// WhatsApp da equipe ligado ao app (28/11/2026, "Coexistência"): a pessoa continua usando o WhatsApp Business no
// celular e as conversas entram sozinhas nos alunos (whatsapp-eventos.js + robô do GitHub).
// Aqui: o botão "📱 WhatsApp" no topo do PR (conectar ou reconectar o número, pela janela da Meta) e a faixa de aviso:
// - "desconectado": a Meta avisou que a ligação caiu (troca de celular, reinstalação…): as conversas não entram;
// - "10 dias sem mensagem": o número não mandou nada há 10 dias (a Meta desliga quem não abre o app por muito tempo).
// Precisa em ⚙️ Ajustes (config/app): waAppId (ID do app da Meta) e waConfigId (ID da configuração do cadastro).
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { API_SITE } from "./site-previas.js";
import { semMensagem } from "./whatsapp-eventos.js";
import { reportarErro } from "./erros.js";

const VERSAO = "v25.0";
let estado = null;

// os números ligados e de quem são: config/whatsapp → numeros { "21900000001": { email, nome, conectado, ultimaEnviada } }
async function lerEstado(C) {
  try {
    const d = await C.FS.getDoc(C.FS.doc(C.db, "config", "whatsapp"));
    estado = (d.exists() && d.data()) || {};
  } catch (_) {
    estado = {};
  }
  return estado;
}
// 🔒 bloqueio (pedido do Adriano, 28/11/2026): com config/app.waBloqueio = "ligado", quem é da equipe só trabalha no
// PR/Paspatur/Formatura com o WhatsApp conectado (as conversas sendo gravadas). O admin nunca é bloqueado e pode
// "Liberar hoje" alguém (config/whatsapp.liberado[email] = dia).
export function bloqueado({ isAdmin, email, ligado, numeros, liberado, hoje }) {
  if (isAdmin || ligado !== "ligado") return false;
  if (liberado && liberado[email] === hoje) return false;
  const meus = Object.values(numeros || {}).filter(n => n.email === email);
  return !meus.length || meus.some(n => n.conectado === false);
}
// os avisos desta pessoa (o admin vê os de todos)
export function avisosWhatsApp(numeros, email, isAdmin, agoraIso) {
  return Object.entries(numeros || {})
    .filter(([, n]) => isAdmin || (n.email && n.email === email))
    .map(([tel, n]) => {
      const quem = n.nome ? U.first(n.nome) : tel;
      if (n.conectado === false)
        return { tel, tipo: "caiu", txt: `⚠️ O WhatsApp de ${quem} está desconectado: toque em Liberar o WhatsApp.` };
      if (semMensagem(n.ultimaEnviada, agoraIso))
        return {
          tel,
          tipo: "parado",
          txt: `⚠️ O WhatsApp de ${quem} está há 10 dias sem mandar mensagem. Abra o WhatsApp Business no celular para não desconectar.`
        };
      return null;
    })
    .filter(Boolean);
}

export function montar(C, barra, tela) {
  if (!C.P.waAppId || !C.P.waConfigId) {
    // ainda sem o app da Meta: só o admin vê o botão (explica o que falta)
    if (C.isAdmin)
      barra.append(
        U.mkBtn("📱 WhatsApp", "btn-sm", () =>
          U.toast("Falta ligar o app da Meta: em ⚙️ Ajustes, preencha o ID do app e o ID da configuração do WhatsApp.")
        )
      );
    return;
  }
  barra.append(U.mkBtn("📱 WhatsApp", "btn-sm", () => janela(C)));
  const faixa = el("div", "notice wa-faixa");
  faixa.hidden = true;
  tela.append(faixa);
  lerEstado(C).then(s => {
    if (
      bloqueado({
        isAdmin: C.isAdmin,
        email: C.email,
        ligado: C.P.waBloqueio,
        numeros: s.numeros,
        liberado: s.liberado,
        hoje: U.todayStr()
      })
    ) {
      const b = el("div", "wa-bloqueio");
      b.append(
        el("h3", null, "🔒 Libere o seu WhatsApp para continuar"),
        el(
          "p",
          null,
          "Toque no botão abaixo, entre com o seu Facebook e confirme no WhatsApp Business do celular. A lista volta em até 10 minutos."
        ),
        U.mkBtn("📱 Liberar o WhatsApp", "btn-primary", () => conectar(C))
      );
      tela.classList.add("wa-travado");
      tela.append(b);
      // já carrega a janela da Meta: no celular, ela só abre se o toque chamar o login na hora (sem esperar)
      sdk(C.P.waAppId).catch(() => {});
      return;
    }
    const av = avisosWhatsApp(s.numeros, C.email, C.isAdmin, new Date().toISOString());
    if (!av.length) return;
    faixa.innerHTML = "";
    av.forEach(a => {
      const l = el("div", "wa-aviso");
      l.append(el("span", null, a.txt));
      if (a.tipo === "caiu") sdk(C.P.waAppId).catch(() => {});
      if (a.tipo === "caiu") l.append(U.mkBtn("📱 Liberar o WhatsApp", "btn-sm btn-primary", () => conectar(C)));
      faixa.append(l);
    });
    faixa.hidden = false;
  });
}

function janela(C) {
  sdk(C.P.waAppId).catch(() => {});
  sheet(
    "📱 Liberar o WhatsApp",
    (p, fechar) => {
      const nums = Object.entries((estado && estado.numeros) || {}).filter(([, n]) => C.isAdmin || n.email === C.email);
      p.append(el("p", "hint", "Liga o WhatsApp Business do seu celular ao app. Você continua usando o WhatsApp normal, do mesmo jeito."));
      // o admin libera alguém só hoje (o bloqueio volta amanhã)
      if (C.isAdmin && C.P.waBloqueio === "ligado")
        nums
          .filter(([, n]) => n.email)
          .forEach(([, n]) =>
            p.append(
              U.mkBtn(`🔓 Liberar ${n.nome ? U.first(n.nome) : n.email} hoje`, "btn-sm", async () => {
                try {
                  await C.FS.setDoc(C.FS.doc(C.db, "config", "whatsapp"), { liberado: { [n.email]: U.todayStr() } }, { merge: true });
                  U.toast("Liberado hoje ✅");
                } catch (e) {
                  C.handleErr(e);
                }
              })
            )
          );
      if (nums.length)
        nums.forEach(([tel, n]) =>
          p.append(
            el(
              "p",
              n.conectado === false ? "wait" : "notes",
              `${n.nome ? U.first(n.nome) + " · " : ""}${tel}: ${n.conectado === false ? "desconectado" : "conectado"}${n.ultimaEnviada ? " · última mensagem " + U.fmtDate(n.ultimaEnviada.slice(0, 10)) : ""}`
            )
          )
        );
      const ol = el("ol", "hint");
      p.append(ol);
      [
        "Toque em Liberar e entre com o seu Facebook.",
        "Escolha “Conectar o WhatsApp Business que já uso” e digite o seu número.",
        "No celular, abra o WhatsApp Business e confirme o código (ou o QR) que aparecer.",
        "Toque em Continuar até o fim."
      ].forEach(t => ol.append(el("li", null, t)));
      const a = el("div", "actions");
      a.append(
        U.mkBtn("Fechar", "", fechar),
        U.mkBtn("📱 Liberar", "btn-primary", () => {
          fechar();
          conectar(C);
        })
      );
      p.append(a);
    },
    { div: true }
  );
}

// carrega o SDK da Meta uma vez (a mesma promessa para todos: pré-carregar e tocar no botão)
let carregando = null;
function sdk(appId) {
  if (window.FB && window.FB.__z7) return Promise.resolve(window.FB);
  if (carregando) return carregando;
  if (!appId) return Promise.reject(new Error("Falta o ID do app da Meta nos Ajustes (WhatsApp)."));
  carregando = new Promise((ok, erro) => {
    const tempo = setTimeout(
      () => erro(new Error("A janela da Meta não carregou. Se usar bloqueador de anúncios ou rastreadores, desligue para este site.")),
      15000
    );
    window.fbAsyncInit = () => {
      clearTimeout(tempo);
      window.FB.init({ appId, autoLogAppEvents: false, xfbml: false, version: VERSAO });
      window.FB.__z7 = true;
      ok(window.FB);
    };
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/pt_BR/sdk.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onerror = () => {
      clearTimeout(tempo);
      erro(
        new Error(
          "O celular bloqueou a janela da Meta (connect.facebook.net). Se usar bloqueador ou o navegador da Samsung, abra o app pelo Chrome."
        )
      );
    };
    document.head.append(s);
  });
  carregando.catch(() => (carregando = null));
  return carregando;
}
// erro da liberação: mostra o motivo de verdade (não o "verifique a internet") e guarda para o admin ver
function falhou(C, e) {
  reportarErro("whatsapp-liberar", e);
  if (!navigator.onLine) return C.handleErr(e);
  resultado(
    "⚠️ O WhatsApp ainda não foi ligado",
    ((e && e.message) || "Não deu para liberar agora.") + " Tire uma foto desta tela e mande ao Adriano."
  );
}
// (22/12/2026) o resultado fica numa janela até a pessoa fechar (o aviso rápido sumia atrás da janela da Meta)
function resultado(titulo, texto) {
  sheet(
    titulo,
    (p, fechar) => {
      const a = el("div", "actions");
      a.append(U.mkBtn("Fechar", "btn-primary", fechar));
      p.append(el("p", "notice", texto), a);
    },
    { div: true }
  );
}
// manda o código ao site. Se o site não responder, tenta de novo (o código da Meta vale pouco tempo).
export async function enviarAoSite(url, opc, { vezes = 3, espera = 2000, buscar = fetch } = {}) {
  for (let i = 1; ; i++) {
    try {
      return await buscar(url, opc);
    } catch (_) {
      if (i >= vezes) throw new Error("O site do estúdio não respondeu, depois de " + vezes + " tentativas.");
      await new Promise(ok => setTimeout(ok, espera));
    }
  }
}
// a janela da Meta (cadastro incorporado, opção "WhatsApp Business que já uso"); no fim, o site liga o número ao app
export async function conectar(C) {
  try {
    const FB = await sdk(C.P.waAppId);
    let info = {},
      respondeu = false;
    const ouvir = ev => {
      try {
        if (!/facebook\.com$/.test(new URL(ev.origin).hostname)) return;
        const d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
        if (d && d.type === "WA_EMBEDDED_SIGNUP") {
          info = Object.assign(info, d.data || {}, { evento: d.event });
          // a Meta disse que terminou, mas não devolveu o código: avisa em vez de ficar em silêncio
          if (/^FINISH/.test(d.event || ""))
            setTimeout(() => respondeu || falhou(C, new Error("A Meta terminou, mas não devolveu a resposta ao app.")), 30000);
        }
      } catch (_) {}
    };
    window.addEventListener("message", ouvir);
    // (28/11/2026) a Meta só aceita função comum aqui (com async ela recusa: "Expression is of type asyncfunction")
    FB.login(
      r => {
        respondeu = true;
        (async () => {
          window.removeEventListener("message", ouvir);
          const code = r && r.authResponse && r.authResponse.code;
          if (!code)
            return falhou(
              C,
              new Error(
                info.evento === "CANCEL"
                  ? "A janela da Meta foi fechada antes do fim" + (info.current_step ? " (parou em " + info.current_step + ")." : ".")
                  : "A Meta não devolveu o código" + (info.evento ? " (" + info.evento + ")." : ".")
              )
            );
          U.toast("Liberando o WhatsApp… pode levar 1 minuto. Não feche.");
          try {
            const t = C.token ? await C.token() : "";
            const f = new FormData();
            f.append("code", code);
            f.append("app", C.P.waAppId);
            f.append("waba", info.waba_id || "");
            f.append("numero", info.phone_number_id || "");
            f.append("email", C.email || "");
            f.append("nome", C.me || "");
            const res = await enviarAoSite(API_SITE + "/wa-conectar.php", {
              method: "POST",
              body: f,
              headers: { Authorization: "Bearer " + t }
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(j.erro || "O site não conseguiu ligar o número (" + res.status + ").");
            if (!(j.feito && j.feito.avisos)) throw new Error("A Meta não aceitou mandar as conversas para o app.");
            const semHist = j.feito.history === false;
            resultado(
              semHist ? "WhatsApp liberado, mas falta o histórico ⚠️" : "WhatsApp liberado ✅",
              semHist
                ? `As conversas novas já são gravadas. A Meta não aceitou mandar as antigas (erro ${j.feito.historico_erro || "sem número"}). Tire uma foto desta tela e mande ao Adriano, sem desconectar.`
                : "As conversas começam a ser gravadas" +
                    (j.feito.history ? ", e o histórico antigo foi pedido à Meta (pode demorar algumas horas)" : "") +
                    ". Se a lista do PR estava travada, ela volta quando o app atualizar."
            );
          } catch (e) {
            falhou(C, e);
          }
        })();
      },
      {
        config_id: C.P.waConfigId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" }
      }
    );
  } catch (e) {
    falhou(C, e);
  }
}
