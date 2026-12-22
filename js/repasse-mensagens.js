// PR: as mensagens prontas de cada etapa do contato (o texto que vai no WhatsApp)
import { title } from "./ui.js";
import { ESTUDIO } from "./mensagens.js";
import * as U from "./util.js";
import { C, segDe, eu, ofertaTxt, entregaTxt, sextaTxt, parcTxt, ehFormatura, precos, vendaDe } from "./repasse-estado.js";
import { passoFormatura } from "./formatura-mensagens.js";
import { ehRespCadastro } from "./repasse-dados.js";
import { contatoPadrao } from "./repasse-estado.js";
import { nomeContato } from "./nome-aluno.js";
import { girar } from "./variar.js";

// Quem já recebeu a 1ª mensagem (a apresentação). 20/11/2026: a mensagem seguia a etapa do aluno, então o pai,
// escolhido depois que a mãe não respondeu, recebia direto o preço. Agora quem ainda não recebeu a 1ª
// mensagem recebe a 1ª mensagem. Alunos antigos (sem a lista): conta o contato padrão e o do último envio.
// o número sem o 55 do país (o mesmo telefone pode vir com ou sem ele)
const chaveTel = t => U.digits(t || "").slice(-11);
export function contatados(it) {
  if (Array.isArray(it.contatados)) return it.contatados;
  const cs = it.contatos || [];
  const p = contatoPadrao(it);
  const ult = it.ultimo && it.ultimo.para ? cs.find(c => c.tipo === it.ultimo.para) : null;
  return [
    ...new Set(
      [p, ult]
        .filter(Boolean)
        .map(c => U.digits(c.tel || ""))
        .filter(Boolean)
    )
  ];
}
export const jaRecebeu = (it, c) => !c || !chaveTel(c.tel) || contatados(it).map(chaveTel).includes(chaveTel(c.tel));
export const comContatado = (it, c) => [...new Set([...contatados(it).map(chaveTel), chaveTel(c && c.tel)].filter(Boolean))];

// (28/11/2026) cada mensagem tem variações ({Oi|Olá}…): a escolha é fixa por aluno, contato e mensagem
export function passo(it, c) {
  const p = passoBase(it, c);
  const chave = [it.id || it.nome, (c && c.tel) || "", p && p.title].join("|");
  if (p && p.msg) p.msg = girar(p.msg, chave);
  // (15/12/2026) 1º contato em 3 toques: cada mensagem curta sorteia a sua versão
  if (p && p.toques) {
    p.toques = p.toques.map((t, i) => girar(t, chave + "|toque" + i));
    p.msg = p.toques.join("\n");
  }
  return p;
}
function passoBase(it, c) {
  const F = U.first(title(it.nome));
  // "Responsável do aluno Fulano (cadastrado)" não é nome: a mensagem começa só com "Olá!"
  const nc = nomeContato(it, c);
  const cn = nc && !ehRespCadastro(nc) ? U.first(title(nc)) : "";
  const oi = cn ? `{Olá|Oi}, ${cn}!` : "{Olá|Oi}!";
  const souEu = `{Aqui é|Quem fala é|Sou} ${eu()}, do ${ESTUDIO.nome} {📸|📷}`;
  // Formatura: mensagens próprias (editáveis em Formaturas → ✏️ Mensagens)
  if (ehFormatura()) return passoFormatura(it, c, { cn, eu: eu(), oferta: ofertaTxt(it), P: C.P, pix: C.P.pixCobranca || "21998817771" });
  const quem = c && c.tipo === "Formando" ? "o seu ensaio de formatura" : `o ensaio de formatura de ${F}`;
  const onde = segDe(it) === "lf" ? title(it.escola) + ", este ano" : [title(it.escola), it.ano].filter(Boolean).join(", ");
  const t = it.tentativas || 0;
  // (15/12/2026) venda única: a família recebe o link com os 3 kits (Kit Completo, Kit PR e Paspatur) e escolhe
  const pas = vendaDe(it) === "paspatur";
  const PECA = pas ? "kit" : "quadro";
  const deF = c && c.tipo === "Formando" ? "" : " de " + F;
  const encerra = {
    title: "Encerrar com elegância",
    msg: `${cn || "Tudo bem"}, vou entender que agora não é o momento e não vou mais te incomodar. Se um dia quiser o ${PECA} ${c && c.tipo === "Formando" ? "da sua formatura" : "de " + F}, é só me chamar aqui! 💛`,
    then: { etapa: "NÃO QUER", days: -1 }
  };
  // (15/12/2026) 1º contato em 3 toques curtos, um de cada vez (como uma pessoa escreve), sem link: link para quem
  // nunca respondeu é o que mais gera denúncia de spam. O link com as fotos e os 3 kits só vai depois que responder.
  const toques = [
    `${oi} {Tudo bem?|Tudo certo?|Como vai?|Tudo bem por aí?} {😊|🙂|☺️}`,
    `${souEu}\n{Nós fizemos|Fizemos|A gente fez} ${quem} no colégio${onde ? " (" + onde + ")" : ""}, e as fotos ficaram {lindas|muito bonitas|incríveis|um amor}!`,
    `{Posso te mandar o link com as fotos e as opções de kit?|Quer que eu te mande o link para ver as fotos e os kits?|Posso te enviar as fotos para você ver como ficaram?|Quer ver como ficaram? Te mando o link com as fotos e os kits.} {😊|🥰|🙂}`
  ];
  // outro contato (ex.: o pai, porque a mãe não respondeu) que ainda não recebeu nada: começa pela 1ª mensagem
  if ((it.etapa === "CONTATADO" || it.etapa === "INTERESSADO") && !jaRecebeu(it, c))
    return {
      title: "1º contato com " + (c.tipo ? c.tipo.toLowerCase() : "este contato") + " em 3 toques",
      primeiro: true,
      toques,
      then: { etapa: it.etapa, days: 2 }
    };
  switch (it.etapa) {
    case "SEPARADO":
      return {
        title: "1º contato em 3 toques: oi, quem sou e a pergunta",
        primeiro: true,
        toques,
        then: { etapa: "CONTATADO", days: 2, count: true }
      };
    case "CONTATADO":
      if (t <= 1)
        return {
          title: "2º contato: lembrar com carinho",
          msg: `{Oi|Olá}${cn ? ", " + cn : ""}! {Passando só para saber|Só queria saber} se você viu minha mensagem sobre as fotos do ensaio de formatura${deF} {😊|🙂} {Posso te mandar o link com as fotos e os kits?|Quer que eu te mande o link para ver as fotos e os kits?}`,
          then: { etapa: "CONTATADO", days: 3, count: true }
        };
      return encerra;
    case "INTERESSADO": {
      const tI = it.tentInteresse || 0;
      if (tI === 0) {
        // (15/12/2026) o link da prévia: as fotos e os 3 kits com os valores; a família escolhe e paga por ele
        return {
          title: "Mandar o link com as fotos e os 3 kits",
          link: true,
          msg: `{Aqui estão|Prontinho! Aqui estão|Olha só} as fotos${deF} e as opções de kit {💛|😍|🥰}\n{É só abrir, escolher o kit e pagar pelo próprio link (Pix ou cartão)|Abre o link, escolhe o kit e paga ali mesmo, no Pix ou no cartão}:\n[link]\nEntregamos ${entregaTxt()}. {Qualquer dúvida, é só me chamar!|Se tiver alguma dúvida, me chama aqui!} {😊|🙂}`,
          then: { etapa: "INTERESSADO", days: 2, countI: true }
        };
      }
      if (tI === 1)
        return precos(it).kitFinal && segDe(it) === "rep"
          ? {
              title: "Última condição (só para quem já viu a prévia)",
              msg: `Oi${cn ? ", " + cn : ""}! Estamos organizando os kits que ainda estão aqui no estúdio e consegui uma condição especial para o ${c && c.tipo === "Formando" ? "seu kit" : "kit de " + F}: ${U.money(precos(it).kitFinal)} no Pix${precos(it).linkCartaoFinal ? ` ou no cartão (${parcTxt(precos(it).parcelas)})` : ""}, válida até ${sextaTxt()}. Depois disso volta ao valor normal. Quer que eu separe? 😊`,
              then: { etapa: "INTERESSADO", days: 3, countI: true }
            }
          : {
              title: "Follow-up da prévia",
              msg: `{Oi|Olá}${cn ? ", " + cn : ""}! {Conseguiu ver as fotos e os kits?|Deu para ver as fotos e os kits?} {Se ficou com alguma dúvida, me fala que eu te ajudo a escolher|Se quiser, te ajudo a escolher o kit} {😊|🙂}`,
              then: { etapa: "INTERESSADO", days: 3, countI: true }
            };
      return encerra;
    }
    case "PAGO":
      if (!it.entregaTipo || it.entregaTipo.startsWith("A combinar"))
        return {
          title: "Perguntar como prefere receber",
          msg: `${cn || "Oi"}, pagamento confirmado, muito obrigado! 💛 Como você prefere receber o kit ${c && c.tipo === "Formando" ? "" : "de " + F + " "}?\n1️⃣ Entregamos na sua casa (me confirma o endereço completo)\n2️⃣ Você retira aqui no estúdio, no dia e horário que for melhor (${ESTUDIO.endereco}, ${ESTUDIO.horario})`,
          then: null
        };
      if ((it.entregaTipo || "").startsWith("Retirada")) {
        if (it.entregaData) return null;
        return {
          title: "Agendar a retirada no estúdio",
          msg: `${cn || "Oi"}, pagamento confirmado, muito obrigado! 💛 O kit ${c && c.tipo === "Formando" ? "" : "de " + F + " "}fica pronto em poucos dias. Qual dia e horário fica melhor para você retirar aqui no estúdio? Estamos na ${ESTUDIO.endereco} (${ESTUDIO.horario}).`,
          then: null
        };
      }
      if (it.enderecoConfirmado) return null;
      return {
        title: "Confirmar o endereço de entrega",
        msg: `${cn || "Oi"}, pagamento confirmado, muito obrigado! 💛 Para a entrega do kit, me confirma o endereço completo? Rua, número, complemento, bairro, cidade e um ponto de referência.${it.endereco && it.endereco.rua ? "\nNo nosso cadastro está: " + [title(it.endereco.rua) + (it.endereco.numero ? ", " + it.endereco.numero : ""), title(it.endereco.bairro), title(it.endereco.cidade)].filter(Boolean).join(" · ") + ". Continua esse?" : ""}`,
        then: null
      };
    case "ENTREGUE":
      return {
        title: "Pós-venda: foto na parede e indicação",
        msg: `${cn || "Oi"}, o kit ${c && c.tipo === "Formando" ? "" : "de " + F + " "}chegou direitinho? 💛 Se puder, manda uma foto ${pas ? "do kit" : "do quadro na parede"}, vamos amar ver! E se alguém da família ou algum amigo também se formou, me indica?`,
        then: null
      };
    default:
      return null;
  }
}
