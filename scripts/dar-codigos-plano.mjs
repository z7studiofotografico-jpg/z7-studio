// Dá o ID a toda pessoa fotografada que ainda não tem (22/12/2026, pedido do Adriano): os ensaios da Agenda
// (001-EST-26, na ordem da data) e os alunos das formaturas antigas (26CEPNCP-01, por nome dentro do colégio).
// Pais e responsáveis não ganham. Quem já tem ID não muda. Sem banco: testado em tests/dar-codigos.test.mjs.
import { ensaioSemCodigo, tipoIdAgenda, anoDoEnsaio, maiorEnsaio, fmtCodigoEnsaio } from "../js/ensaio-id.js";
import { siglaDe, siglaUsada, maiorNumero, fmtCodigo, lerCodigo, codigoBusca } from "../js/aluno-id.js";
import { chave } from "../js/util.js";

// cols = { ensaios, leads, alunos (formaturaAlunos), repasse, instituicoes, ids }: listas de { id, ...dados }
export function planejarCodigos(cols) {
  const ops = [],
    cont = Object.fromEntries((cols.ids || []).map(x => [x.id, Number(x.ultimo) || 0])),
    mexidos = new Set(),
    conta = { ensaios: 0, alunos: 0, doPR: 0, semColegio: 0 };
  const proximo = (k, maior) => {
    cont[k] = Math.max(cont[k] || 0, maior) + 1;
    mexidos.add(k);
    return cont[k];
  };

  const leads = Object.fromEntries((cols.leads || []).map(l => [l.id, { ...l }]));
  const jaTem = [...(cols.ensaios || []), ...(cols.leads || [])];
  (cols.ensaios || [])
    .filter(ensaioSemCodigo)
    .sort((a, b) => (a.data + (a.hora || "")).localeCompare(b.data + (b.hora || "")) || (a.id < b.id ? -1 : 1))
    .forEach(x => {
      const l = leads[x.leadId];
      let codigo = (l && l.codigoEnsaio) || "";
      if (!codigo) {
        const tipo = tipoIdAgenda(x),
          ano = anoDoEnsaio(x);
        codigo = fmtCodigoEnsaio(ano, tipo, proximo(`ensaio_${String(ano).slice(-2)}${tipo}`, maiorEnsaio(ano, tipo, jaTem)));
        if (l) {
          l.codigoEnsaio = codigo;
          ops.push({ col: "leads", id: l.id, dados: { codigoEnsaio: codigo } });
        }
      }
      ops.push({ col: "ensaios", id: x.id, dados: { codigo } });
      conta.ensaios++;
    });

  // alunos: a sigla que o colégio já usa (PR e formatura contam juntos), a do cadastro ou as iniciais do nome
  const todos = [...(cols.alunos || []), ...(cols.repasse || [])];
  const porColegio = {};
  todos.forEach(a => (porColegio[chave(a.escola)] ||= []).push(a));
  const siglas = {};
  const siglaDoColegio = escola => {
    const k = chave(escola);
    if (siglas[k]) return siglas[k];
    const inst = (cols.instituicoes || []).find(i => chave(i.nome) === k) || {};
    const outras = (cols.instituicoes || []).filter(i => chave(i.nome) !== k).map(i => i.sigla || siglaDe(i.nome));
    return (siglas[k] = siglaUsada((porColegio[k] || []).map(a => a.codigo)) || inst.sigla || siglaDe(escola, outras));
  };
  const codigos = todos.map(a => ({ codigo: a.codigo, ano: a.ano })).filter(a => a.codigo);
  const grupos = {};
  (cols.alunos || [])
    .filter(a => !a.codigo && !a.excluido)
    .sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR") || (a.id < b.id ? -1 : 1))
    .forEach(a => {
      if (!a.escola || !a.ano) return conta.semColegio++;
      // a mesma pessoa já está no PR do mesmo colégio e ano: usa o ID de lá (um só aluno, um só ID)
      const mesmos = (cols.repasse || []).filter(
        r =>
          lerCodigo(r.codigo) && chave(r.nome) === chave(a.nome) && chave(r.escola) === chave(a.escola) && Number(r.ano) === Number(a.ano)
      );
      let codigo = mesmos.length === 1 ? mesmos[0].codigo : "";
      if (codigo) conta.doPR++;
      else {
        const sigla = siglaDoColegio(a.escola);
        if (!sigla) return conta.semColegio++;
        const maior = maiorNumero(
          a.ano,
          sigla,
          codigos.filter(c => lerCodigo(c.codigo)?.aa != null || Number(c.ano) === Number(a.ano)).map(c => c.codigo)
        );
        codigo = fmtCodigo(a.ano, sigla, proximo(String(a.ano).slice(-2) + sigla, maior));
      }
      const g = `${a.ano} ${a.escola}`;
      grupos[g] = (grupos[g] || 0) + 1;
      ops.push({ col: "formaturaAlunos", id: a.id, dados: { codigo, codigoBusca: codigoBusca(codigo) } });
      conta.alunos++;
    });
  mexidos.forEach(k => ops.push({ col: "ids", id: k, dados: { ultimo: cont[k] } }));
  return { ops, conta, grupos };
}
