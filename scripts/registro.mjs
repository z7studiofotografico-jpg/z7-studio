// O registro do GitHub é público: nada do que os robôs escrevem pode dizer de quem é (nome, colégio, e-mail, telefone,
// CPF ou o código do cadastro, que costuma levar o nome). Os robôs escrevem só quantidades; isto aqui é a rede de
// proteção para as mensagens de erro, que trazem o caminho do cadastro no banco. O detalhe fica no app, para o admin.
import { format } from "node:util";

export const limpar = t =>
  String(t)
    .replace(/documents\/[^\n]*/g, "documents/…")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "(e-mail)")
    .replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, "(número)")
    .replace(/\+?(?:\d[ ().-]{0,2}){10,14}(?!\d)/g, m => (/^\d{4}-\d{2}-\d{2}/.test(m) ? m : "(número)"));

for (const tipo of ["log", "warn", "error"]) {
  const original = console[tipo].bind(console);
  console[tipo] = (...a) => original(limpar(format(...a)));
}
const cair = e => {
  console.error(e);
  process.exit(1);
};
process.on("uncaughtException", cair);
process.on("unhandledRejection", cair);
