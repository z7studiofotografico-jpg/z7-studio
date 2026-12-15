// (15/12/2026) PR e Paspatur viraram uma venda só: toda família recebe as 3 opções juntas (o vendedor pediu: quando o
// preço chega aos poucos, a família fica na defensiva). O aluno guarda o kit que a família escolheu no campo
// vendaComo ("paspatur" | "completo"; vazio = Kit PR), e o preço, a mensagem e o pagamento seguem esse kit.
// A tabela é uma só para todos os colégios (Linha de Frente e Repasse), em ⚙️ Ajustes → Kits (config/app → kits);
// o que estiver em branco lá usa os valores abaixo.
// Cartão: o link da InfinitePay cobra uns 11%, então o preço do cartão já tem a taxa (a sobra fica quase igual à do Pix).
// Frete: o Kit PR e o Kit Completo vão pelos Correios sem custo para todo o RJ; o Paspatur em casa tem frete à parte
// (a sobra dele não aguenta o frete). Entrega no colégio é grátis para todos.
// a ordem em que aparecem (15/12/2026): do mais completo ao mais barato, o Kit Completo em primeiro para chamar atenção
export const KITS = ["completo", "pr", "paspatur"];
export const KITS_PADRAO = {
  paspatur: { pix: 155, cartao: 174, parcelas: 2, freteGratis: false },
  pr: { pix: 270, cartao: 299.7, parcelas: 3, freteGratis: true },
  completo: { pix: 360, cartao: 399.9, parcelas: 3, freteGratis: true }
};
export const NOME_KIT = { paspatur: "Paspatur", pr: "Kit PR", completo: "Kit Completo" };
export const ICONE_KIT = { paspatur: "🎞️", pr: "🖼️", completo: "⭐" };
// o que vai em cada kit (o mesmo texto da página da prévia). A cor da moldura não aparece: se um dia trocar, não
// precisa mudar o sistema. O Paspatur não leva as fotos digitais (cada uma sai a R$ 7, à parte).
export const ITENS_KIT = {
  completo: ["Quadro 30x40 com moldura", "2 porta-retratos 10x15", 'Livro de fotos "Recordação Escolar"', "As fotos digitais"],
  pr: ["Quadro 30x40 com moldura", "2 porta-retratos 10x15", "As fotos digitais"],
  paspatur: [
    'Livro de fotos "Recordação Escolar"',
    "12 fotos impressas: 1 de 21x29, 2 de 10x15, 3 de 5x7 e 6 de 3x4",
    "Fotos digitais à parte: R$ 7 cada"
  ]
};

// o kit do aluno: "paspatur", "completo" ou "pr" (o padrão)
export const kitDe = it => (it && (it.vendaComo === "paspatur" || it.vendaComo === "completo") ? it.vendaComo : "pr");

const num = v => {
  const n = Number(String(v == null ? "" : v).replace(",", "."));
  return isFinite(n) && n > 0 ? n : 0;
};
// a tabela completa: os Ajustes por cima dos valores padrão (campo em branco = padrão)
export function tabelaKits(P) {
  const aj = (P && P.kits) || {};
  return Object.fromEntries(
    KITS.map(k => {
      const a = aj[k] || {},
        d = KITS_PADRAO[k];
      return [
        k,
        {
          pix: num(a.pix) || d.pix,
          cartao: num(a.cartao) || d.cartao,
          parcelas: Math.min(12, Math.max(1, Math.round(num(a.parcelas) || d.parcelas))),
          freteGratis: typeof a.freteGratis === "boolean" ? a.freteGratis : d.freteGratis
        }
      ];
    })
  );
}
// os campos de preço que o resto do app já lê (Linha de Frente e Repasse iguais; sem "última oferta")
export function precosDoKit(P, kit) {
  const t = tabelaKits(P)[KITS.includes(kit) ? kit : "pr"];
  return {
    lfPix: t.pix,
    lfCartao: t.cartao,
    lfParcelas: t.parcelas,
    kitPreco: t.pix,
    kitPromo: t.pix,
    kitCartao: t.cartao,
    parcelas: t.parcelas,
    kitFinal: 0
  };
}
const dinheiro = v =>
  "R$ " +
  Number(v)
    .toFixed(2)
    .replace(".", ",")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
// "R$ 270,00" e "R$ 299,70 no cartão · até 3x sem juros" (o formato que a página e o site já leem)
export function textosDoKit(P, kit) {
  const t = tabelaKits(P)[kit];
  return {
    preco: dinheiro(t.pix),
    cartao: `${dinheiro(t.cartao)} no cartão · até ${t.parcelas}x sem juros`
  };
}
// campos do link da prévia com as 3 opções (strings curtas, que as regras do banco conferem)
export function camposLinkKits(P) {
  const t = tabelaKits(P);
  const out = { kit: "kits" };
  const SUF = { paspatur: "Pas", pr: "PR", completo: "Comp" };
  KITS.forEach(k => {
    const x = textosDoKit(P, k);
    out["preco" + SUF[k]] = x.preco;
    out["cartao" + SUF[k]] = x.cartao;
  });
  out.frete = KITS.filter(k => t[k].freteGratis).join(",");
  // o preco/cartao "de sempre" (links antigos e o site) ficam com o Kit PR
  out.preco = out.precoPR;
  out.cartao = out.cartaoPR;
  return out;
}
// "3x de R$ 99,90" (a parcela, arredondada para cima no centavo)
export function parcelaTxt(P, kit) {
  const t = tabelaKits(P)[kit];
  if (t.parcelas < 2) return dinheiro(t.cartao) + " no cartão";
  return `${t.parcelas}x de ${dinheiro(Math.ceil(Math.round(t.cartao * 100) / t.parcelas) / 100)}`;
}
