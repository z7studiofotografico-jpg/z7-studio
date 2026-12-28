// Quantas fotos entram de cada vez na tela "Editar no Lightroom" (27/12/2026, pedido do Adriano): 12, 50, 100, todas ou o número que a pessoa digitar.
import { el } from "./ui.js";
import * as U from "./util.js";
import { plural } from "./lr-fotos.js";

const OPCOES = [12, 50, 100];
// o que o robô responde ao colocar fotos no Lightroom: quantas recusou e quantas da pasta ainda não entraram
export const respostaImportar = r => {
  const n = t => Number((r.match(new RegExp("(\\d+) " + t)) || [])[1] || 0);
  return { ruins: n("com erro"), fora: n("faltam") };
};
// só números inteiros maiores que zero; vazio ou outra coisa não vale
export const numeroDigitado = t => (/^\d+$/.test(t.trim()) ? Number(t) : 0);
export const quantasEntram = (pedidas, total) => Math.min(pedidas, total);

// os botões e o campo; aoMudar() quando a pessoa escolhe outra quantidade
export function escolhaDe(aoMudar) {
  const no = el("div", "lr-quantas-sao");
  const bts = el("div", "lr-qtd");
  bts.setAttribute("role", "group");
  bts.setAttribute("aria-label", "Quantas fotos agora");
  const campo = el("input");
  campo.type = "text";
  campo.inputMode = "numeric";
  campo.maxLength = 5;
  const outro = el("label", "lr-outro", "Outro número");
  outro.append(campo);
  no.append(bts, outro);
  let pedidas = 50;
  let total = 0;
  const pintar = () => {
    const agora = quantasEntram(pedidas, total);
    bts.replaceChildren(
      ...[...OPCOES.filter(n => n < total), Infinity].map(n => {
        const b = U.mkBtn(n === Infinity ? "Todas" : String(n), "", () => {
          pedidas = n;
          campo.value = "";
          pintar();
          aoMudar();
        });
        b.setAttribute("aria-pressed", String(!campo.value && agora === quantasEntram(n, total)));
        return b;
      })
    );
  };
  campo.oninput = () => {
    pedidas = campo.value.trim() ? numeroDigitado(campo.value) : 50;
    pintar();
    aoMudar();
  };
  return {
    no,
    // quantas a pessoa quer agora, sem passar do que há
    valor: () => quantasEntram(pedidas, total),
    ha(n) {
      if (n === total) return;
      total = n;
      pintar();
    }
  };
}

// o que o robô faz em cada foto: tudo ligado, e a pessoa pode desligar em "Mais opções"
export function opcoesDe() {
  const no = el("div", "lr-ops");
  const caixas = {};
  const opcao = (k, t, sub) => {
    const l = el("label", "lr-op");
    const c = el("input");
    c.type = "checkbox";
    c.checked = true;
    caixas[k] = c;
    l.append(c, el("b", "", t), el("span", "", sub));
    return l;
  };
  no.append(
    opcao("reto", "Endireitar e centralizar a pessoa", "Sem cortar o capelo, as mãos nem os pés."),
    opcao("rosto", "Corrigir rosto claro demais", "Só nas fotos que precisam."),
    opcao("pele", "Pele natural", "Não deixa a pele laranja nem vermelha."),
    opcao("alta", "Salvar em alta na pasta EDITADA", "Os originais nunca são alterados.")
  );
  return { no, caixas };
}

// a pasta do colégio tem várias dentro: os botões para dizer qual delas editar. partes: [[nome, fotos]]
export function qualParte(c, partes, total, abrir) {
  const bt = (t, n, onde) => U.mkBtn(`${t} · ${plural(n, "foto", "fotos")}`, "", () => abrir(onde));
  return [
    el("b", "", "Quais fotos você quer editar?"),
    ...partes.filter(([p]) => p).map(([p, n]) => bt(`📁 ${p}`, n, `${c}\\${p}`)),
    bt("Todas as pastas juntas", total, c)
  ];
}
