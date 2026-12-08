// 🚦 Painel do colégio (08/12/2026): a separação por rosto em 6 passos, em sequência travada.
// Cada passo só libera quando o anterior está feito ("um depende do outro para não haver erros").
// Serve para PR e Formatura. O progresso fica por colégio, neste computador (o trabalho de pastas é local).
// 1 Cadastro da ficha · 2 Fazer as pastas · 3 Editar no Photoshop (padrão Z7) · 4 Fotos do evento (reconhecimento) ·
// 5 Editar as fotos do evento · 6 Separar para trabalhar.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { chaveGrupo } from "./fichas.js";
import { META_DE } from "./juntar-colegio.js";
import { pastasACriar } from "./fichas-separar.js";
import { abrirJuntar, renomearGrupo } from "./juntar-colegio.js";
import { propostasPadrao } from "./colegio-nome.js";

const ROTULO = { repasse: "PR", formaturaAlunos: "Formatura", paspatur: "Paspatur" };

const PASSOS = [
  {
    n: 1,
    emoji: "🪪",
    titulo: "Reconhecimento e cadastro da ficha",
    hint: "Abra o Cadastro automático, peça a leitura das fichas do colégio e confira nome, turma e contatos de cada aluno antes de confirmar."
  },
  {
    n: 2,
    emoji: "📁",
    titulo: "Fazer as pastas dos alunos",
    hint: "Separe as fotos pela ficha (uma pasta por aluno) e depois crie as pastas no computador, com as fotos renomeadas dentro."
  },
  {
    n: 3,
    emoji: "🎨",
    titulo: "Editar as pastas no Photoshop (padrão Z7)",
    hint: "No Photoshop, abra a pasta de cada aluno e aplique o tratamento padrão Z7 (cor, pele, recorte). Ao terminar todas as pastas, marque este passo como feito."
  },
  {
    n: 4,
    emoji: "🧑‍🤝‍🧑",
    titulo: "Fotos do evento — reconhecimento facial",
    hint: "Depois do evento, descarregue as fotos na pasta do colégio e rode o reconhecimento: ele acha cada aluno e copia as fotos para a pasta /evento dele. As duvidosas vão para _conferir."
  },
  {
    n: 5,
    emoji: "🎨",
    titulo: "Editar as fotos do evento (padrão Z7)",
    hint: "No Photoshop, edite as fotos que entraram em cada pasta /evento com o mesmo padrão Z7 das fotos de estúdio. Ao terminar todas, marque este passo como feito."
  },
  {
    n: 6,
    emoji: "✅",
    titulo: "Separar para trabalhar",
    hint: "Confira quem ficou sem foto do evento (marcando “não foi à formatura” quem for o caso) e separe tudo para montar os produtos."
  }
];

// progresso por colégio, neste computador
const chaveLocal = item => "z7painel:" + chaveGrupo(item.escola, item.ano) + "|" + item.colNome;
function lerProgresso(item) {
  try {
    return JSON.parse(localStorage.getItem(chaveLocal(item)) || "{}") || {};
  } catch (_) {
    return {};
  }
}
function gravarProgresso(item, p) {
  try {
    localStorage.setItem(chaveLocal(item), JSON.stringify(p));
  } catch (_) {
    /* sem espaço: segue sem guardar */
  }
}

// a situação do colégio, a partir do progresso guardado (o trava é por colégio: um nunca prende o outro)
function situacao(item) {
  const prog = lerProgresso(item);
  const feito = n => !!prog[n];
  const total = PASSOS.filter(p => feito(p.n)).length;
  if (!total) return { txt: "Não começou", cls: "" };
  if (total === PASSOS.length) return { txt: "✅ Concluído", cls: "ok" };
  if (feito(3) && !feito(4)) return { txt: "⏸ Adiantado — aguardando as fotos do evento", cls: "espera" };
  const prox = PASSOS.find(p => !feito(p.n));
  return { txt: `No passo ${prox ? prox.n : "?"} de ${PASSOS.length}`, cls: "" };
}

// a lista de colégios vem das metas (persiste o colégio inteiro, mesmo depois da ficha apagada)
async function listarColegios(C) {
  const { FS, db } = C;
  const out = new Map();
  for (const colNome of Object.keys(META_DE)) {
    let m;
    try {
      m = (await FS.getDoc(FS.doc(db, "config", META_DE[colNome]))).data();
    } catch (_) {
      m = null;
    }
    const ea = (m && m.escolasAno) || {};
    for (const k of Object.keys(ea)) {
      if (!ea[k]) continue;
      const i = k.lastIndexOf("|");
      if (i < 0) continue;
      const escola = k.slice(0, i),
        ano = Number(k.slice(i + 1)) || "";
      if (!escola) continue;
      out.set(colNome + "|" + k, { escola, ano, colNome, n: Number(ea[k]) || 0 });
    }
  }
  return [...out.values()].sort((a, b) => (b.ano || 0) - (a.ano || 0) || a.escola.localeCompare(b.escola, "pt-BR"));
}

// contagens de apoio (informativas): fichas pendentes e pastas a criar deste colégio
async function sinais(C, item) {
  const { FS, db } = C;
  const s = { nova: 0, lida: 0, pastas: 0 };
  try {
    const q = FS.query(
      FS.collection(db, "fichas"),
      FS.where("escola", "==", item.escola),
      FS.where("ano", "==", Number(item.ano) || null),
      FS.where("colNome", "==", item.colNome)
    );
    (await FS.getDocs(q)).forEach(d => {
      const st = d.data().status;
      if (st === "nova") s.nova++;
      else if (st === "lida") s.lida++;
    });
  } catch (_) {
    /* sem fichas: segue */
  }
  try {
    const l = await pastasACriar(C);
    s.pastas = l.filter(
      p => p.escola === item.escola && (Number(p.ano) || "") === (Number(item.ano) || "") && p.colNome === item.colNome
    ).length;
  } catch (_) {
    /* sem pastas: segue */
  }
  return s;
}

export function abrirPainelColegio(C) {
  sheet("🚦 Painel do colégio", async (p, close) => {
    p.classList.add("painel-col");
    const corpo = el("div");
    p.append(corpo, U.mkBtn("Fechar", "", close));

    // monta os "grupos" (um por colégio|ano) a partir da lista guardada na meta, para o juntar/corrigir
    function gruposDoMeta(m) {
      const ea = (m && m.escolasAno) || {};
      return Object.keys(ea)
        .filter(k => ea[k])
        .map(k => {
          const i = k.lastIndexOf("|");
          const escola = k.slice(0, i),
            ano = Number(k.slice(i + 1)) || "";
          return { valor: k, nome: escola, rotulo: (ano ? ano + " · " : "") + escola, nomes: [escola], ano, n: Number(ea[k]) || 0 };
        });
    }
    async function corrigirNome(c) {
      try {
        const m = (await C.FS.getDoc(C.FS.doc(C.db, "config", META_DE[c.colNome]))).data() || {};
        const grupos = gruposDoMeta(m);
        const de = grupos.find(g => g.valor === c.escola + "|" + c.ano);
        if (!de) return U.toast("Não achei este colégio na lista.");
        abrirJuntar(C, { grupos, de, colNome: c.colNome, metaNome: META_DE[c.colNome], aoTerminar: () => telaColegios() });
      } catch (e) {
        C.handleErr(e);
      }
    }

    // 🔧 Padronizar em lote: usa o nome oficial do cadastro de Instituições e corrige todos de uma vez (com prévia)
    async function abrirPadronizar() {
      sheet("🔧 Padronizar nomes pelo cadastro", async (p, close) => {
        p.append(el("p", "hint", "Lendo o cadastro de Instituições e comparando com os nomes dos colégios…"));
        const corpoP = el("div");
        p.append(corpoP);
        let insts, trocar, semMatch;
        try {
          insts = (await C.FS.getDocs(C.FS.query(C.FS.collection(C.db, "instituicoes"), C.FS.limit(3000)))).docs.map(d => d.data());
          trocar = [];
          semMatch = [];
          for (const colNome of Object.keys(META_DE)) {
            const m = (await C.FS.getDoc(C.FS.doc(C.db, "config", META_DE[colNome]))).data() || {};
            const r = propostasPadrao(m.escolasAno || {}, insts);
            r.trocar.forEach(t => trocar.push({ ...t, colNome, metaNome: META_DE[colNome] }));
            r.semMatch.forEach(s => semMatch.push({ ...s, colNome }));
          }
        } catch (e) {
          corpoP.textContent = "Não consegui ler o cadastro agora.";
          return C.handleErr(e);
        }
        p.firstChild.remove();
        corpoP.textContent = "";
        if (!trocar.length) corpoP.append(el("p", "hint", "Tudo que casa com o cadastro já está no padrão. 👍"));
        if (trocar.length) {
          corpoP.append(el("h4", "rec-grupo", `Vão ser corrigidos (${trocar.length})`));
          trocar.forEach(t => {
            const linha = el("div", "rec-linha");
            linha.append(
              el("span", "rec-nome", `${t.ano ? t.ano + " · " : ""}${t.escola} → ${t.certo}`),
              el("span", "painel-selo", `${ROTULO[t.colNome] || t.colNome} · ${t.n}`)
            );
            corpoP.append(linha);
          });
          const prog = el("p", "hint");
          const bAplicar = U.mkBtn(`✅ Aplicar tudo (${trocar.length})`, "btn-primary", async () => {
            bAplicar.disabled = true;
            let ok = 0;
            for (const t of trocar) {
              prog.textContent = `Corrigindo ${ok + 1} de ${trocar.length}: ${t.escola}…`;
              try {
                await renomearGrupo(C, {
                  colNome: t.colNome,
                  metaNome: t.metaNome,
                  escola: t.escola,
                  ano: Number(t.ano) || t.ano,
                  nomeCerto: t.certo
                });
                ok++;
              } catch (e) {
                C.handleErr(e);
              }
            }
            prog.textContent = `Pronto! ${ok} de ${trocar.length} corrigidos.`;
            U.toast(`${ok} colégio(s) padronizado(s) ✅`);
          });
          corpoP.append(bAplicar, prog);
        }
        if (semMatch.length) {
          corpoP.append(el("h4", "rec-grupo falta", `Sem correspondência no cadastro (${semMatch.length})`));
          corpoP.append(
            el(
              "p",
              "hint",
              "O cadastro não reconhece estes nomes (ex.: “M”, “G”). Corrija pelo 🔀 na lista, ou cadastre o colégio em Instituições."
            )
          );
          semMatch.forEach(s => {
            const linha = el("div", "rec-linha");
            linha.append(
              el("span", "rec-nome", `${s.ano ? s.ano + " · " : ""}${s.escola}`),
              el("span", "painel-selo", `${ROTULO[s.colNome] || s.colNome} · ${s.n}`)
            );
            corpoP.append(linha);
          });
        }
        const rodape = el("div", "actions");
        rodape.append(
          U.mkBtn("Fechar e atualizar", "", () => {
            close();
            telaColegios();
          })
        );
        corpoP.append(rodape);
      });
    }

    async function telaColegios() {
      corpo.textContent = "Carregando…";
      let cols;
      try {
        cols = await listarColegios(C);
      } catch (e) {
        corpo.textContent = "Não consegui abrir a lista de colégios agora.";
        return C.handleErr(e);
      }
      corpo.textContent = "";
      corpo.append(el("p", "hint", "Escolha o colégio para seguir os 6 passos em ordem."));
      if (C.isAdmin) {
        const topoFix = el("div", "painel-topo");
        topoFix.append(
          U.mkBtn("🔧 Padronizar nomes pelo cadastro", "btn-sm", () => abrirPadronizar()),
          el("span", "hint", "Corrige os nomes bagunçados de uma vez")
        );
        corpo.append(topoFix);
      }
      const lista = el("div", "painel-cols");
      const desenhar = filtro => {
        lista.textContent = "";
        const f = U.chave(filtro || "");
        const vis = cols.filter(c => !f || U.chave(c.escola).includes(f) || String(c.ano).includes(f));
        if (!vis.length) return lista.append(el("p", "hint", "Nenhum colégio encontrado."));
        vis.forEach(c => {
          const linha = el("div", "painel-lc");
          const sit = situacao(c);
          const abrir = el("button", "painel-lc-abrir");
          abrir.type = "button";
          const esq = el("div", "lc-nome");
          esq.append(el("b", null, (c.ano ? c.ano + " · " : "") + c.escola), el("small", "lc-sit " + sit.cls, sit.txt));
          abrir.append(esq, el("span", "painel-selo", ROTULO[c.colNome] || c.colNome));
          abrir.onclick = () => telaPassos(c);
          linha.append(abrir);
          // (08/12/2026) admin: corrigir o nome bagunçado — junta/renomeia para o nome certo e acerta a lista
          if (C.isAdmin && META_DE[c.colNome]) {
            const bFix = U.mkBtn("🔀", "btn-sm painel-fix", () => corrigirNome(c));
            bFix.title = "Corrigir o nome do colégio (juntar com o nome certo)";
            linha.append(bFix);
          }
          lista.append(linha);
        });
      };
      const busca = el("input");
      busca.type = "search";
      busca.placeholder = "Digite o nome do colégio";
      busca.className = "painel-busca";
      busca.oninput = () => desenhar(busca.value);
      desenhar("");
      corpo.append(lista, busca);
    }

    async function telaPassos(item) {
      corpo.textContent = "Carregando…";
      const s = await sinais(C, item);
      const prog = lerProgresso(item);
      corpo.textContent = "";
      const topo = el("div", "painel-topo");
      topo.append(
        el("b", null, (item.ano ? item.ano + " · " : "") + item.escola + " · " + (ROTULO[item.colNome] || item.colNome)),
        U.mkBtn("↩ Trocar colégio", "btn-sm", () => telaColegios())
      );
      corpo.append(topo);

      const feito = n => !!prog[n];
      const marcar = (n, v) => {
        if (v) prog[n] = new Date().toISOString();
        else delete prog[n];
        gravarProgresso(item, prog);
        telaPassos(item);
      };

      PASSOS.forEach(passo => {
        const travado = passo.n > 1 && !feito(passo.n - 1);
        const pronto = feito(passo.n);
        const linha = el("div", "painel-passo" + (pronto ? " ok" : travado ? " trava" : ""));
        linha.append(el("span", "painel-num", pronto ? "✓" : String(passo.n)));
        const meio = el("div", "painel-meio");
        meio.append(el("b", null, passo.emoji + " " + passo.titulo), el("p", "hint", passo.hint));

        // chip de situação
        let chip = "";
        if (pronto) chip = "✅ Feito";
        else if (travado) chip = "🔒 Conclua o passo " + (passo.n - 1);
        else if (passo.n === 1) chip = s.nova || s.lida ? `${s.nova} para ler · ${s.lida} para conferir` : "Sem fichas pendentes";
        else if (passo.n === 2) chip = s.pastas ? `${s.pastas} pasta(s) para criar` : "Sem pastas pendentes";
        if (chip) meio.append(el("span", "painel-chip", chip));

        // ações do passo (só quando liberado)
        if (!travado && !pronto) {
          const acoes = el("div", "painel-acoes");
          if (passo.n === 1)
            acoes.append(
              U.mkBtn("🤖 Abrir cadastro automático", "btn-sm btn-primary", () =>
                import("./fichas.js").then(m => m.abrirCadastroAutomatico(C, item.colNome)).catch(e => C.handleErr(e))
              )
            );
          if (passo.n === 2)
            acoes.append(
              U.mkBtn("📂 Separar pela ficha", "btn-sm", () =>
                import("./fichas-separar.js").then(m => m.abrirSepararPelaFicha(C, () => telaPassos(item))).catch(e => C.handleErr(e))
              ),
              U.mkBtn("📁 Criar as pastas", "btn-sm btn-primary", () =>
                import("./fichas-separar.js").then(m => m.criarPastas(C, () => telaPassos(item))).catch(e => C.handleErr(e))
              )
            );
          if (passo.n === 4)
            acoes.append(
              U.mkBtn("🧑‍🤝‍🧑 Reconhecer fotos do evento", "btn-sm btn-primary", () =>
                import("./reconhecimento-rosto.js").then(m => m.abrirReconhecimento(C, item)).catch(e => C.handleErr(e))
              )
            );
          if (passo.n === 6)
            acoes.append(
              U.mkBtn("🔎 Conferir quem ficou sem foto do evento", "btn-sm btn-primary", () =>
                import("./reconhecimento-rosto.js").then(m => m.conferirEvento(C, item)).catch(e => C.handleErr(e))
              )
            );
          if (acoes.children.length) meio.append(acoes);
        }

        linha.append(meio);
        // marcar / desfazer
        if (pronto) linha.append(U.mkBtn("↩ Desfazer", "btn-sm", () => marcar(passo.n, false)));
        else if (!travado) linha.append(U.mkBtn("✓ Marcar como feito", "btn-sm", () => marcar(passo.n, true)));
        corpo.append(linha);
      });
    }

    telaColegios();
  });
}
