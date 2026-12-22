// Funções puras usadas por todas as telas: datas, dinheiro, telefone, aviso rápido e botão.
// Cada tela importa daqui (antes tudo passava pelo objeto "ctx" do index.html).
import { brl, lerReais } from "./regras.js";
export const pad = n => String(n).padStart(2, "0");
// Data local no formato AAAA-MM-DD
export const ds = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const todayStr = () => ds(new Date());
export function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return ds(d);
}
export function fmtDiaMes(s) {
  if (!s) return "";
  const [, m, d] = s.split("-");
  return d + "/" + m;
}
// (22/12/2026) dia/mês; se a data for de outro ano, mostra o ano também ("05/03/2027"): parcela adiantada, retorno e
// evento do ano que vem não ficam parecendo deste ano
export const fmtDate = s => (s ? fmtDiaMes(s) + (s.slice(0, 4) !== todayStr().slice(0, 4) ? "/" + s.slice(0, 4) : "") : "");
export function hhmm(iso) {
  const d = new Date(iso);
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}
// Dinheiro no padrão brasileiro (contas em centavos ficam em regras.js)
export const money = brl;
export const num = lerReais;
// Texto em maiúsculas, sem acento e sem espaço sobrando: a ÚNICA forma de comparar e buscar nomes no app
// (também é o formato gravado em "nomeBusca"). slug = para identificadores.
export function chave(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}
export function slug(s) {
  return chave(s)
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}
// Telefone com 55 na frente, para o wa.me
export function digits(t) {
  let d = (t || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return d;
}
export function first(n) {
  return (n || "").trim().split(/\s+/)[0] || "";
}
const $ = id => document.getElementById(id);
export function toast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    t.hidden = true;
  }, 2400);
}
export function showNotice(t) {
  const n = $("notice");
  if (!n) return;
  n.textContent = t;
  n.hidden = !t;
}
export function mkBtn(text, cls, fn) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn btn-sm " + (cls || "");
  b.textContent = text;
  // (19/11/2026) toque duplo: enquanto a ação (que grava no banco) não termina, o botão fica desligado
  // (antes, dois toques rápidos podiam gravar duas vezes: pagamento, aluno, aluguel)
  b.onclick = fn
    ? function (ev) {
        if (b.dataset.ocupado) return;
        const r = fn.call(this, ev);
        if (r && typeof r.then === "function") {
          b.dataset.ocupado = "1";
          b.disabled = true;
          const solta = () => {
            delete b.dataset.ocupado;
            b.disabled = false;
          };
          r.then(solta, solta);
        }
        return r;
      }
    : fn;
  return b;
}
