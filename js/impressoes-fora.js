// 🖨️ Cliente de fora na Fila de impressão (23/12/2026): quem pede uma impressão e não é aluno. Ganha um código próprio
// (001-IMP-26) e fica guardado só na fila (privado/impressoes), sem virar cadastro de aluno.
import { el, sheet, inp, field, gradeQtd, botoes } from "./ui.js";
import * as U from "./util.js";
import { confirmar } from "./confirmar.js";
import { NOMES, codigoDeFora } from "./impressoes-regras.js";

export function abrirClienteDeFora(C, linha, guardado, guardar) {
  const x = linha ? linha.doc : {},
    e = x.endereco || {};
  sheet(
    linha ? `Cliente de fora · ${linha.codigo}` : "Incluir cliente de fora",
    (p, close) => {
      p.classList.add("imp-fora");
      const nome = inp(x.nome || "", "nome completo", 80),
        tel = inp(x.tel || "", "(21) 90000-0000", 20),
        prazo = inp(x.prazo || "");
      nome.required = true;
      tel.inputMode = "tel";
      prazo.type = "date";
      const l1 = el("div", "row2");
      l1.append(field("WhatsApp", tel), field("Entregar até", prazo));
      p.append(field("Nome", nome), l1, el("b", "fa3-rot", "O que imprimir"));
      const g = gradeQtd(Object.entries(NOMES), Object.fromEntries((x.itens || []).map(i => [i.id, i.qtd])), {
        max: 3,
        rotulo: (k, t) => "Quantos: " + t
      });
      p.append(g.box);
      const mais = el("details");
      mais.open = !!e.cep;
      mais.append(el("summary", null, "Endereço, só se for enviar pelos Correios"));
      const campos = {
        rua: inp(e.rua || "", "rua", 80),
        numero: inp(e.numero || "", "número", 10),
        complemento: inp(e.complemento || "", "complemento", 40),
        bairro: inp(e.bairro || "", "bairro", 60),
        cidade: inp(e.cidade || "", "cidade", 60),
        cep: inp(e.cep || "", "00000-000", 9)
      };
      campos.cep.inputMode = "numeric";
      const dupla = (a, b) => {
        const r = el("div", "row2");
        r.append(a, b);
        return r;
      };
      mais.append(
        dupla(field("CEP", campos.cep), field("Rua", campos.rua)),
        dupla(field("Número", campos.numero), field("Complemento", campos.complemento)),
        dupla(field("Bairro", campos.bairro), field("Cidade", campos.cidade))
      );
      p.append(mais);
      if (linha)
        p.append(
          U.mkBtn("Tirar da fila", "btn-off", async () => {
            if (!(await confirmar("Tirar da fila?", `O pedido de ${linha.nome} é apagado e não dá para voltar.`, { perigo: true }))) return;
            if (await guardar({ [linha.k]: null }, "Saiu da fila")) close();
          })
        );
      p.append(botoes(close, linha ? "Salvar" : "Colocar na fila"));
      p.addEventListener("submit", async ev => {
        ev.preventDefault();
        const itens = g.ins.map(([id, q]) => ({ id, qtd: Number(q.value.replace(/\D/g, "")) || 0 })).filter(i => i.qtd > 0);
        if (!nome.value.trim()) return U.toast("Escreva o nome do cliente.");
        if (!itens.length) return U.toast("Diga o que é para imprimir.");
        const endereco = Object.fromEntries(Object.entries(campos).map(([k, i]) => [k, i.value.trim()]));
        const k = linha ? linha.k : "fora_" + Date.now().toString(36);
        const ok = await guardar(
          {
            [k]: {
              fora: true,
              nome: nome.value.trim(),
              tel: tel.value.trim(),
              prazo: prazo.value,
              itens,
              endereco,
              codigo: linha ? linha.codigo : codigoDeFora(guardado, new Date().getFullYear()),
              ...(linha ? {} : { criadoEm: new Date().toISOString() })
            }
          },
          linha ? "Salvo ✔" : "Entrou na fila ✔"
        );
        if (ok) close();
      });
    },
    { wide: true }
  );
}
