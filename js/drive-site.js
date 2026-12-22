// As prévias antigas (que vieram do Google Drive) pela lista guardada no site (17/11/2026): a cópia da madrugada
// grava quem é quem (previas/drive/), e o app lê por site/publico/previas-api/drive.php, sem falar com o Google.
// As fotos já estão no site (previas/<id>.jpg). Assim o "Fotos do aluno" abre rápido e não depende do Drive.
import { API_SITE } from "./site-previas.js";

const pastas = new Map(),
  paiDaFoto = new Map(),
  nomes = new Map();

async function pedir(C, caminho, o = {}) {
  const t = C.token ? await C.token() : "";
  return fetch(API_SITE + caminho, Object.assign({}, o, { headers: { Authorization: "Bearer " + t } }));
}
// os itens de uma pasta ({ id, name, mimeType }), ou null se ela ainda não estiver no site
export async function listarNoSite(C, id) {
  if (pastas.has(id)) return pastas.get(id);
  // no-store: sem isso o navegador repetia a lista guardada por 5 min, e a foto excluída voltava para a tela
  const r = await pedir(C, "/drive.php?id=" + encodeURIComponent(id), { cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("O site não respondeu agora (" + r.status + "). Tente de novo.");
  const j = await r.json();
  // vem o pedaço inteiro (o colégio com as pastas dos alunos): guarda tudo, as próximas não perguntam de novo
  Object.entries(j.pastas || {}).forEach(([p, itens]) => {
    pastas.set(p, itens);
    itens.forEach(x => paiDaFoto.set(x.id, p));
  });
  Object.entries(j.nomes || {}).forEach(([k, v]) => nomes.set(k, v));
  return pastas.get(id) || null;
}
export const nomeNoSite = id => nomes.get(id) || "";
export const fonteSite = C => ({ listar: id => listarNoSite(C, id), nome: nomeNoSite });
// as fotos saem da lista do site (ninguém vê mais)
export async function tirarDoSite(C, ids) {
  const porPasta = new Map();
  ids.forEach(id => {
    const pasta = paiDaFoto.get(id);
    if (!pasta) throw new Error("Não achei essa foto no site. Feche e abra o aluno de novo.");
    porPasta.set(pasta, (porPasta.get(pasta) || []).concat(id));
  });
  for (const [pasta, l] of porPasta)
    for (const id of l) {
      const f = new FormData();
      f.append("tirar", id);
      f.append("pasta", pasta);
      const r = await pedir(C, "/drive.php", { method: "POST", body: f });
      if (!r.ok) throw new Error("Não consegui excluir a foto agora (" + r.status + ").");
      pastas.set(
        pasta,
        (pastas.get(pasta) || []).filter(x => x.id !== id)
      );
    }
}
export function esquecerDriveSite() {
  pastas.clear();
  paiDaFoto.clear();
  nomes.clear();
}
