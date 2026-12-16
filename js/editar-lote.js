// 🎨 Editar em lote no Photoshop (16/12/2026, pedido do Adriano): editar as fotos do colégio ANTES de separar por
// aluno (depois de separar, as fotos do evento ficam copiadas em várias pastas e seriam editadas mais de uma vez).
// O app baixa um programinha para o Photoshop (.jsx) que:
//   - pergunta qual a pasta das fotos (a pasta única do colégio, antes de separar);
//   - abre cada JPG e faz o "Padrão Z7" inteiro sozinho: clarear + cor + vibração, a limpeza de pele (a ação que já
//     está instalada no Photoshop da Luciana) e uma nitidez bem leve; depois salva em alta (JPEG qualidade 12) numa
//     pasta "EDITADA" dentro da mesma pasta, com o MESMO nome do arquivo;
//   - pula as que já estão na EDITADA (dá para parar e continuar depois) e avisa no fim quantas fez.
// Não gasta créditos do Claude: quem trabalha é o próprio Photoshop do computador. O único ajuste da pele usa a ação
// "IA Limpeza de pele" (conjunto "IA AÇÕES INTELIGENTE"), que já existe no Photoshop; o resto do tratamento é embutido.
import { el, sheet } from "./ui.js";
import * as U from "./util.js";

const CHAVE = "z7loteZ7";
const js = s => JSON.stringify(String(s || ""));

// o programa para o Photoshop (puro, para os testes)
export function scriptLote({ conjunto, acao, pasta = "EDITADA", qualidade = 12 }) {
  return `// Z7 Studio · editar as fotos do colégio em lote (gerado pelo app ${U.todayStr()})
// Photoshop: Arquivo > Scripts > Procurar… e escolha este arquivo. Depois escolha a pasta das fotos.
#target photoshop
app.bringToFront();
(function () {
  var CONJUNTO = ${js(conjunto)}, ACAO = ${js(acao)}, SAIDA = ${js(pasta)};
  function sid(s) { return stringIDToTypeID(s); }
  // Padrão Z7 embutido: clarear + cor + vibração, limpeza de pele e nitidez bem leve.
  function tratar(d) {
    var bg = d.artLayers[0];
    try { bg.isBackgroundLayer = false; } catch (e) {}
    d.activeLayer = bg;
    bg.adjustLevels(0, 250, 1.24, 0, 255);
    bg.adjustColorBalance([0, 0, 0], [3, 0, -2], [1, 0, -1], true);
    bg.adjustBrightnessContrast(3, 9);
    var vd = new ActionDescriptor();
    vd.putInteger(sid("vibrance"), 20);
    vd.putInteger(sid("saturation"), 0);
    executeAction(sid("vibrance"), vd, DialogModes.NO);
    try { d.selection.deselect(); } catch (e) {}
    app.doAction(ACAO, CONJUNTO);
    d.flatten();
    d.activeLayer.applyUnSharpMask(10, 1.0, 3);
  }
  var origem = Folder.selectDialog("Escolha a pasta com as fotos do colégio (antes de separar por aluno)");
  if (!origem) return;
  var saida = new Folder(origem.fsName + "/" + SAIDA);
  if (!saida.exists) saida.create();
  var arqs = origem.getFiles(function (f) { return f instanceof File && /\\.(jpe?g)$/i.test(f.name); });
  arqs.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  var antes = app.displayDialogs;
  app.displayDialogs = DialogModes.NO;
  var feitas = 0, puladas = 0, erros = [];
  for (var i = 0; i < arqs.length; i++) {
    var destino = new File(saida.fsName + "/" + arqs[i].name);
    if (destino.exists) { puladas++; continue; }
    try {
      app.open(arqs[i]);
      tratar(app.activeDocument);
      var op = new JPEGSaveOptions();
      op.quality = ${Number(qualidade) || 12};
      op.embedColorProfile = true;
      op.formatOptions = FormatOptions.STANDARDBASELINE;
      app.activeDocument.saveAs(destino, op, true);
      app.activeDocument.close(SaveOptions.DONOTSAVECHANGES);
      feitas++;
    } catch (e) {
      erros.push(arqs[i].name + ": " + e.message);
      try { while (app.documents.length) app.activeDocument.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
      if (/action|ação|acao|doAction/i.test(e.message) && feitas === 0) break;
    }
  }
  app.displayDialogs = antes;
  alert("Z7 Studio: pronto!\\n" + feitas + " fotos editadas em " + SAIDA + "\\n" + puladas + " já estavam editadas" +
    (erros.length ? "\\n" + erros.length + " com erro:\\n" + erros.slice(0, 8).join("\\n") +
      "\\n\\nConfira se a ação \\"" + ACAO + "\\" existe no conjunto \\"" + CONJUNTO + "\\" (janela Ações)." : ""));
})();
`;
}

export function abrirEditarLote() {
  let salvo = {};
  try {
    salvo = JSON.parse(localStorage.getItem(CHAVE) || "{}");
  } catch (_) {}
  sheet(
    "🎨 Editar em lote no Photoshop",
    (p, close) => {
      const passos = el("ol", "entrega-passos");
      [
        "Faça antes de separar as fotos por aluno (assim nenhuma foto é editada duas vezes).",
        "Toque em ⬇ Baixar o programa para o Photoshop.",
        "No Photoshop: Arquivo → Scripts → Procurar… → escolha o arquivo baixado → escolha a pasta das fotos do colégio.",
        "O Photoshop faz o Padrão Z7 em cada foto sozinho (clarear, cor, limpeza de pele e nitidez) e salva na pasta EDITADA, com os mesmos nomes.",
        "Se parar no meio, rode de novo: ele continua de onde parou.",
        "Depois, separe por aluno usando a pasta EDITADA."
      ].forEach(t => passos.append(el("li", "", t)));
      p.append(el("b", "", "Como fazer"), passos);
      p.append(
        el(
          "p",
          "hint",
          "O Padrão Z7 já vem embutido no programa. A limpeza de pele usa a ação “IA Limpeza de pele” (conjunto “IA AÇÕES INTELIGENTE”), que já está instalada no Photoshop da Luciana."
        )
      );
      const det = el("details", "lote-adv");
      det.append(el("summary", "", "Avançado (só se o nome da ação de pele mudar)"));
      const campo = (rot, valor, ph) => {
        const f = el("label", "field");
        const i = el("input");
        i.value = valor;
        i.placeholder = ph;
        f.append(el("span", "", rot), i);
        det.append(f);
        return i;
      };
      const conj = campo("Conjunto da ação de pele", salvo.conjunto || "IA AÇÕES INTELIGENTE", "IA AÇÕES INTELIGENTE");
      const acao = campo("Nome da ação de pele", salvo.acao || "IA Limpeza de pele", "IA Limpeza de pele");
      const saida = campo("Pasta de saída", salvo.pasta || "EDITADA", "EDITADA");
      p.append(det);
      const a = el("div", "panel-actions");
      const f = el("button", "btn", "Fechar");
      f.type = "button";
      f.onclick = close;
      a.append(
        f,
        U.mkBtn("⬇ Baixar o programa para o Photoshop", "btn-primary", () => {
          const o = {
            conjunto: conj.value.trim() || "IA AÇÕES INTELIGENTE",
            acao: acao.value.trim() || "IA Limpeza de pele",
            pasta: saida.value.trim() || "EDITADA"
          };
          try {
            localStorage.setItem(CHAVE, JSON.stringify(o));
          } catch (_) {}
          const blob = new Blob([scriptLote(o)], { type: "text/plain;charset=utf-8" });
          const link = document.createElement("a");
          link.href = URL.createObjectURL(blob);
          link.download = "Z7 - Editar em lote.jsx";
          document.body.append(link);
          link.click();
          link.remove();
          U.toast("Baixado: Z7 - Editar em lote.jsx");
        })
      );
      p.append(a);
    },
    { div: true }
  );
}
