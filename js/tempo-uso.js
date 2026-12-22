// Tempo de trabalho da equipe (22/12/2026, pedido do Adriano): conta o tempo com o app aberto na tela e a pessoa
// mexendo. Parou 5 minutos, para de contar. Os minutos ficam guardados no aparelho e vão em blocos para a coleção
// "atividades" (tipo "tempo"), sem o campo "em": assim não entram nas "Novas" nem no número vermelho do admin.
import * as U from "./util.js";

export const PARADO = 5 * 60000; // sem mexer por 5 minutos, para de contar
const BLOCO = 10 * 60; // manda quando junta 10 minutos
const SAIU = 3 * 60; // saiu do app: manda se já juntou 3 minutos
const CHAVE = "z7tempo";
export const NOMES_TELA = {
  home: "Início",
  pr: "PR",
  inst: "Instituições",
  agenda: "Agendamento",
  formaturas: "Formaturas",
  becas: "Becas",
  produtos: "Produtos",
  funil: "Funil",
  vendas: "Dashboard"
};

// "#inst-particular" → "inst", "#repasse" → "pr"…
export function telaDoEndereco(hash) {
  const h = String(hash || "").replace(/^#/, "");
  if (/^(inst|colegios)/.test(h)) return "inst";
  if (h === "repasse") return "pr";
  return NOMES_TELA[h] ? h : "home";
}

// Soma o tempo desde a última batida. e = guardado (ou null); devolve o novo guardado.
// ultimaBatida/ultimoToque/agora em milissegundos; "ate" evita contar em dobro com o app aberto em duas abas.
export function somar(e, { tela, email, dia, hora, ultimaBatida, ultimoToque, agora }) {
  const de = Math.max(ultimaBatida, (e && e.ate) || 0);
  const ate = Math.min(agora, ultimoToque + PARADO);
  // batida atrasada demais (aparelho dormiu): não dá para saber se a pessoa estava ali
  const seg = agora - ultimaBatida > 2 * 60000 ? 0 : Math.max(0, Math.round((ate - de) / 1000));
  if (!seg) return e;
  const n = e ? { ...e, telas: { ...e.telas } } : { email, dia, telas: {} };
  n.telas[tela] = (n.telas[tela] || 0) + seg;
  if (!n.ini) n.ini = hora;
  n.fim = hora;
  n.ate = agora;
  return n;
}
export const segundos = e => Object.values((e && e.telas) || {}).reduce((s, x) => s + x, 0);

// Separa o que já dá minuto inteiro (vira registro) e o que sobra (fica guardado para o próximo bloco)
export function fechar(e, por) {
  const docs = [],
    telas = {};
  Object.entries(e.telas).forEach(([lista, s]) => {
    const min = Math.floor(s / 60);
    if (min)
      docs.push({
        tipo: "tempo",
        texto: `${e.ini}-${e.fim}`,
        n: Math.min(999, min),
        lista,
        por: String(por || "").slice(0, 80),
        email: e.email,
        dia: e.dia
      });
    if (s % 60) telas[lista] = s % 60;
  });
  return { docs, resto: { email: e.email, dia: e.dia, telas, ate: e.ate } };
}

const ler = () => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE)) || null;
  } catch (_) {
    return null;
  }
};
const gravar = e => {
  try {
    if (e) localStorage.setItem(CHAVE, JSON.stringify(e));
    else localStorage.removeItem(CHAVE);
  } catch (_) {}
};

// Liga a contagem uma vez. Admin, e admin "vendo como" alguém, não contam.
export function contarTempo(C) {
  let toque = Date.now(),
    batida = Date.now(),
    visivel = document.visibilityState === "visible";
  const mandar = e => {
    const { docs, resto } = fechar(e, C.me);
    if (!docs.length) return; // ainda não deu 1 minuto em nenhuma tela
    gravar(resto);
    docs.forEach(d => C.FS.addDoc(C.FS.collection(C.db, "atividades"), d).catch(x => console.warn("[Z7] tempo", x)));
  };
  const bater = saiu => {
    const agora = Date.now(),
      antes = batida;
    batida = agora;
    if (!C.email || C.isAdmin || C.verComo) return;
    const dia = U.todayStr();
    let e = ler();
    if (e && (e.email !== C.email || !e.telas)) e = null; // outra pessoa usou este aparelho
    if (e && e.dia !== dia) {
      mandar(e); // virou o dia: fecha o de ontem com a data certa
      e = null;
      gravar(null);
    }
    if (visivel) {
      const d = new Date(agora);
      e = somar(e, {
        tela: telaDoEndereco(location.hash),
        email: C.email,
        dia,
        hora: U.pad(d.getHours()) + ":" + U.pad(d.getMinutes()),
        ultimaBatida: antes,
        ultimoToque: toque,
        agora
      });
      gravar(e);
    }
    if (e && segundos(e) >= (saiu ? SAIU : BLOCO)) mandar(e);
  };
  ["pointerdown", "keydown", "scroll", "input"].forEach(ev =>
    addEventListener(
      ev,
      () => {
        // voltou a mexer depois de parado: o tempo parado não entra
        if (Date.now() - toque > PARADO) bater();
        toque = Date.now();
      },
      { passive: true, capture: true }
    )
  );
  document.addEventListener("visibilitychange", () => {
    const v = document.visibilityState === "visible";
    if (!v) bater(true);
    visivel = v;
    if (v) toque = batida = Date.now();
  });
  // trocou de tela: o tempo até aqui é da tela anterior (a batida acontece antes de o endereço mudar, no toque)
  document.addEventListener("click", e => e.target.closest && e.target.closest('a[href^="#"], #btnBack') && bater(), true);
  setInterval(bater, 30000, false);
}

// ---------- o que o admin vê ----------
export const horas = min => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? U.pad(min % 60) : ""}`);
// venda que o sistema anotou sozinho (pagamento pelo link ou pelo Inter) não é ação da pessoa naquela hora
const automatica = a => /· pago (pelo link|no .+\(Inter\))/.test(a.texto || "");

// [{ por, email, dias: { "2026-12-22": { min, ini, fim, telas: {pr: 40}, acoes } } }]
export function tempoPorPessoa(lista) {
  const m = new Map();
  lista.forEach(a => {
    if (!a.email || !a.dia || automatica(a)) return;
    const p = m.get(a.email) || { por: a.por || a.email, email: a.email, dias: {} };
    m.set(a.email, p);
    const d = (p.dias[a.dia] = p.dias[a.dia] || { min: 0, ini: "", fim: "", telas: {}, acoes: 0 });
    let ini, fim;
    if (a.tipo === "tempo") {
      const n = Number(a.n) || 0;
      d.min += n;
      d.telas[a.lista] = (d.telas[a.lista] || 0) + n;
      [ini, fim] = String(a.texto || "").split("-");
    } else {
      d.acoes += Number(a.n) || 1;
      ini = fim = a.em ? U.hhmm(a.em) : "";
    }
    if (ini && (!d.ini || ini < d.ini)) d.ini = ini;
    if (fim && fim > d.fim) d.fim = fim;
  });
  return [...m.values()];
}
export const telasDoDia = d =>
  Object.entries(d.telas)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => [NOMES_TELA[k] || k, n]);
