// Uma leitura só (22/12/2026). O banco grátis aguenta 50 mil leituras por dia, e várias telas liam a mesma lista inteira
// (os colégios; os alunos do PR em andamento). Aqui cada lista é lida uma vez e fica ligada: quem pedir de novo recebe a
// que já está na memória, e o banco só manda (e só cobra) o que mudou.
// Sem ninguém usando, ela desliga: depois de 20 minutos, ou assim que o app sai da frente (no celular, voltar depois de
// meia hora com a lista ligada faria o banco mandar tudo de novo sem precisar).
import { contar } from "./leituras.js";
const vivas = new Map(); // chave → { docs, pronta, ouvintes, espera, parar, usadaEm }
const PARADA_MS = 20 * 60000;
const ESPERA_MS = 6000; // sem internet: depois disso vale a cópia guardada no aparelho

// O banco só deixa de cobrar a lista inteira se ela ficou desligada menos de 30 minutos. Quando a tela abre com a cópia do
// aparelho depois disso, o contador de leituras (que só vê o que mudou) precisa somar a lista toda.
const VISTAS = "z7listasVistas";
function vistas() {
  try {
    return JSON.parse(localStorage.getItem(VISTAS) || "{}");
  } catch (_) {
    return {};
  }
}
function marcarVista(k) {
  try {
    localStorage.setItem(VISTAS, JSON.stringify(Object.assign(vistas(), { [k]: Date.now() })));
  } catch (_) {}
}
function desligar(k) {
  const v = vivas.get(k);
  if (!v) return;
  vivas.delete(k);
  clearTimeout(v.relogio);
  if (v.pronta) marcarVista(k);
  if (v.parar) v.parar();
}
const semUso = v => !v.ouvintes.size && !v.espera.length;
export function desligarParadas(agora = Date.now(), minimo = PARADA_MS) {
  [...vivas].forEach(([k, v]) => semUso(v) && agora - v.usadaEm >= minimo && desligar(k));
}
if (typeof document !== "undefined") {
  setInterval(() => {
    [...vivas].forEach(([k, v]) => v.pronta && !document.hidden && marcarVista(k));
    desligarParadas();
  }, 60000);
  document.addEventListener("visibilitychange", () => document.hidden && desligarParadas(Date.now(), 0));
}

function ligar(C, chave, consulta) {
  const k = (C.email || "") + "|" + chave;
  const tem = vivas.get(k);
  if (tem) {
    tem.usadaEm = Date.now();
    return tem;
  }
  const v = { docs: null, pronta: false, ouvintes: new Set(), espera: [], usadaEm: Date.now() };
  vivas.set(k, v);
  const q = consulta();
  let daCopia = 0; // quantos vieram da cópia do aparelho antes da resposta do servidor
  const pronta = () => {
    v.pronta = true;
    clearTimeout(v.relogio);
    v.espera.splice(0).forEach(e => e.ok(v.docs));
  };
  const falhou = e => {
    // sem acesso, sem internet na 1ª vez ou troca de login: esquece esta lista; quem pedir de novo tenta outra vez
    if (vivas.get(k) === v) vivas.delete(k);
    clearTimeout(v.relogio);
    v.espera.splice(0).forEach(x => x.erro(e));
    [...v.ouvintes].forEach(o => o.falhou && o.falhou(e));
  };
  v.relogio = setTimeout(
    () => (v.docs ? pronta() : falhou(Object.assign(new Error("Sem resposta do banco"), { code: "unavailable" }))),
    ESPERA_MS
  );
  v.parar = C.FS.onSnapshot(
    q,
    // sem isto o app não fica sabendo quando a cópia do aparelho já foi conferida com o servidor
    { includeMetadataChanges: true },
    s => {
      const primeira = !v.docs;
      // só mudou o aviso de "conferido": a lista é a mesma, ninguém precisa redesenhar
      const mudou = primeira || !s.docChanges || s.docChanges().length > 0;
      if (mudou) {
        v.docs = s.docs;
        [...v.ouvintes].forEach(o => o.aoMudar(v.docs));
      }
      if (s.metadata && s.metadata.fromCache) {
        if (!v.pronta) daCopia = s.docs.length;
        return;
      }
      if (daCopia && Date.now() - (vistas()[k] || 0) > 30 * 60000) contar(q, daCopia);
      daCopia = 0;
      marcarVista(k);
      if (!v.pronta) pronta();
    },
    falhou
  );
  return v;
}

// lê a lista uma vez (Promise com os documentos); se ela já está ligada, não gasta nada
export function lerUmaVez(C, chave, consulta) {
  const v = ligar(C, chave, consulta);
  if (v.pronta) return Promise.resolve(v.docs);
  return new Promise((ok, erro) => v.espera.push({ ok, erro }));
}
// acompanha a lista (avisa a cada mudança); devolve o "parar"
export function acompanhar(C, chave, consulta, aoMudar, falhou) {
  const v = ligar(C, chave, consulta);
  const o = { aoMudar, falhou };
  v.ouvintes.add(o);
  if (v.docs) Promise.resolve().then(() => v.ouvintes.has(o) && aoMudar(v.docs));
  return () => {
    v.ouvintes.delete(o);
    v.usadaEm = Date.now();
  };
}

// Quantas vezes este aparelho gravou algo que entra nas contas das vendas (app.js avisa a cada gravação). Quem guarda uma
// leitura compara este número: se mudou, a leitura guardada ficou velha.
const DAS_VENDAS = ["leads", "repasse", "formandos", "instituicoes", "ensaios", "becas", "contratosColegio"];
let nGravacoes = 0;
export const gravacoes = () => nGravacoes;
// colecao vazia = gravação em lote (não dá para saber de qual lista é)
export function avisarGravacao(colecao) {
  if (!colecao || DAS_VENDAS.includes(String(colecao).split("/")[0])) nGravacoes++;
}

// os alunos do PR em andamento (o admin, de todos os anos e pessoas; a equipe, só os dela). O Início, a lista do PR e os
// números das etapas usam esta mesma lista; cada tela separa o que mostra.
export const ETAPAS_EQUIPE = ["SEPARADO", "CONTATADO", "INTERESSADO", "INCOMPLETO"];
export function abertosPR(C) {
  // quem só tem a Linha de Frente lê só o ano atual (as regras do Firebase exigem o ano na consulta)
  const ano = C.isAdmin || C.pode("rep") ? null : new Date().getFullYear();
  const { FS } = C;
  return [
    "pr-abertos" + (ano ? "-" + ano : ""),
    () =>
      FS.query(
        FS.collection(C.db, "repasse"),
        ...(ano ? [FS.where("ano", "==", ano)] : []),
        ...(C.isAdmin ? [] : [FS.where("respEmail", "==", C.email || "")]),
        FS.where("etapa", "in", ETAPAS_EQUIPE),
        FS.limit(3000)
      )
  ];
}

// todos os colégios que a pessoa pode ver (o admin, todos; a equipe, os livres e os dela), já com o id
export const lerColegios = C =>
  lerUmaVez(C, "instituicoes", () => C.carteira("instituicoes", C.FS.limit(3000))).then(docs =>
    docs.map(d => Object.assign({ id: d.id }, d.data()))
  );
