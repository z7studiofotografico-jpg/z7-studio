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

const VERSAO = "v25.0";
let estado = null;

// os números ligados e de quem são: config/whatsapp → numeros { "21971059512": { email, nome, conectado, ultimaEnviada } }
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
        return { tel, tipo: "caiu", txt: `⚠️ WhatsApp de ${quem} desconectado: as conversas não estão sendo gravadas.` };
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
        el("h3", null, "🔒 Conecte o seu WhatsApp para continuar"),
        el(
          "p",
          null,
          "As conversas com os alunos precisam ser gravadas. Conecte o WhatsApp Business do seu celular e a lista volta na hora."
        ),
        U.mkBtn("📱 Conectar", "btn-primary", () => conectar(C))
      );
      tela.classList.add("wa-travado");
      tela.append(b);
      return;
    }
    const av = avisosWhatsApp(s.numeros, C.email, C.isAdmin, new Date().toISOString());
    if (!av.length) return;
    faixa.innerHTML = "";
    av.forEach(a => {
      const l = el("div", "wa-aviso");
      l.append(el("span", null, a.txt));
      if (a.tipo === "caiu") l.append(U.mkBtn("📱 Reconectar", "btn-sm btn-primary", () => conectar(C)));
      faixa.append(l);
    });
    faixa.hidden = false;
  });
}

function janela(C) {
  sheet(
    "📱 WhatsApp (gravar conversas)",
    (p, fechar) => {
      const nums = Object.entries((estado && estado.numeros) || {}).filter(([, n]) => C.isAdmin || n.email === C.email);
      p.append(
        el(
          "p",
          "hint",
          "Liga o WhatsApp Business do seu celular ao app: você continua usando o WhatsApp normal, e as conversas com os alunos entram sozinhas na aba Conversa de cada aluno."
        )
      );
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
        "Toque em Conectar e entre com o seu Facebook.",
        "Escolha “Conectar o WhatsApp Business que já uso” e digite o seu número.",
        "No celular, abra o WhatsApp Business e confirme o código (ou o QR) que aparecer.",
        "Aceite compartilhar as conversas: as antigas (até 6 meses) também entram."
      ].forEach(t => ol.append(el("li", null, t)));
      const a = el("div", "actions");
      a.append(
        U.mkBtn("Fechar", "", fechar),
        U.mkBtn("📱 Conectar", "btn-primary", () => {
          fechar();
          conectar(C);
        })
      );
      p.append(a);
    },
    { div: true }
  );
}

// carrega o SDK da Meta uma vez
function sdk(appId) {
  if (window.FB) return Promise.resolve(window.FB);
  return new Promise((ok, erro) => {
    window.fbAsyncInit = () => {
      window.FB.init({ appId, autoLogAppEvents: false, xfbml: false, version: VERSAO });
      ok(window.FB);
    };
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/pt_BR/sdk.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onerror = () => erro(new Error("Não abriu a janela da Meta. Verifique a internet."));
    document.head.append(s);
  });
}
// a janela da Meta (cadastro incorporado, opção "WhatsApp Business que já uso"); no fim, o site liga o número ao app
export async function conectar(C) {
  try {
    const FB = await sdk(C.P.waAppId);
    let info = {};
    const ouvir = ev => {
      if (!/facebook\.com$/.test(new URL(ev.origin).hostname)) return;
      try {
        const d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
        if (d && d.type === "WA_EMBEDDED_SIGNUP") info = Object.assign(info, d.data || {}, { evento: d.event });
      } catch (_) {}
    };
    window.addEventListener("message", ouvir);
    FB.login(
      async r => {
        window.removeEventListener("message", ouvir);
        const code = r && r.authResponse && r.authResponse.code;
        if (!code) return U.toast(info.evento === "CANCEL" ? "Cancelado." : "Não conectou. Tente de novo.");
        U.toast("Ligando o WhatsApp ao app…");
        try {
          const t = C.token ? await C.token() : "";
          const f = new FormData();
          f.append("code", code);
          f.append("app", C.P.waAppId);
          f.append("waba", info.waba_id || "");
          f.append("numero", info.phone_number_id || "");
          f.append("email", C.email || "");
          f.append("nome", C.me || "");
          const res = await fetch(API_SITE + "wa-conectar.php", { method: "POST", body: f, headers: { Authorization: "Bearer " + t } });
          const j = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(j.erro || "O site não conseguiu ligar o número (" + res.status + ").");
          U.toast("WhatsApp conectado ✅ As conversas começam a entrar nos alunos em alguns minutos.");
        } catch (e) {
          C.handleErr(e);
        }
      },
      {
        config_id: C.P.waConfigId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" }
      }
    );
  } catch (e) {
    C.handleErr(e);
  }
}
