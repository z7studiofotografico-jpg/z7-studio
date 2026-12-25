// 📦 Etiqueta de entrega (Correios, layout oficial, SEM contrato): destinatário, remetente (Z7), CEP e código do
// objeto em código de barras. Você posta na agência, paga (PAC ou SEDEX), digita o código de rastreio e o app envia
// no WhatsApp. Imprime em A4 (recorta e cola, ou folha adesiva) — não precisa de impressora térmica.
import { el, sheet, inp, field, sel, wa } from "./ui.js";
import * as U from "./util.js";
import { ESTUDIO } from "./mensagens.js";
import { code128B, itf, barrasSvg } from "./barcode.js";

const CNPJ = "28.336.346/0001-84";
const WHATS = "(21) 99881-7771";
const CEP_ESTUDIO = "26530170";
const soCep = c => String(c || "").replace(/\D/g, "");
const fmtCep = c => {
  const d = soCep(c);
  return d.length === 8 ? d.slice(0, 5) + "-" + d.slice(5) : c || "";
};
// primeiro telefone bom do aluno (contatos, telefones, tel), sem pegar menos de 10 dígitos
function telDoAluno(it) {
  const cand = [...(it.contatos || []).map(c => c && c.tel), ...(it.telefones || []), it.tel];
  return cand.find(t => soCep(t).length >= 10) || it.tel || "";
}
function enderecoDoAluno(it) {
  const a = it.endereco || {};
  return {
    rua: a.rua || "",
    numero: a.numero || "",
    complemento: a.complemento || "",
    bairro: a.bairro || "",
    cidade: a.cidade || "",
    uf: (a.uf || "RJ").toUpperCase().slice(0, 2),
    cep: soCep(a.cep)
  };
}

// CSS da etiqueta (usado na prévia da tela e na janela de impressão)
const CSS_ETIQUETA = `
.etq{width:100mm;box-sizing:border-box;background:#fff;color:#000;border:1px solid #000;display:flex;flex-direction:column;font-family:Arial,Helvetica,sans-serif}
.etq .lin{border-bottom:1px solid #000}
.etq .topo{display:flex}
.etq .serv{width:38%;border-right:1px solid #000;padding:6px}
.etq .serv .nm{font-weight:800;font-size:15px}
.etq .serv .sb{font-size:9px;color:#222;margin-top:2px;line-height:1.3}
.etq .obj{flex:1;padding:6px;text-align:center}
.etq .obj svg{width:100%;height:40px}
.etq .obj .cod{font-size:12px;font-weight:700;letter-spacing:1px}
.etq .bl{padding:7px 8px}
.etq .tt{font-size:9px;font-weight:700;margin-bottom:2px}
.etq .dest{font-size:12px;line-height:1.45}
.etq .dest b{font-size:13px}
.etq .codaluno{display:inline-block;border:2px solid #000;border-radius:4px;padding:1px 8px;font-size:15px;font-weight:800;letter-spacing:1px;margin-bottom:4px}
.etq .cepbox{display:flex;align-items:center;gap:8px;padding:6px 8px}
.etq .cepbox svg{height:32px;flex:1}
.etq .cepbox .cep{font-size:15px;font-weight:800;letter-spacing:1px}
.etq .rem{font-size:10px;line-height:1.4}
.etq .rod{padding:6px 8px;font-size:9px;color:#222;border-top:1px dashed #999;margin-top:auto}
`;

// monta o elemento da etiqueta (10x15) com os códigos de barras já desenhados
function montarEtiqueta(d) {
  const etq = el("div", "etq");
  etq.style.minHeight = "150mm";
  // topo: serviço + código do objeto
  const topo = el("div", "topo lin");
  const serv = el("div", "serv");
  serv.append(el("div", "nm", d.servico || "PAC"), el("div", "sb", "ENCOMENDA\nPostagem na agência"));
  const obj = el("div", "obj");
  if (d.rastreio) {
    obj.append(barrasSvg(code128B(d.rastreio.toUpperCase()), { altura: 40 }));
    obj.append(el("div", "cod", d.rastreio.toUpperCase()));
  } else {
    obj.append(el("div", "cod", "código de rastreio: a preencher"));
  }
  topo.append(serv, obj);
  etq.append(topo);
  // destinatário
  const bl = el("div", "bl lin");
  const dest = el("div", "dest");
  const linhaRua = [d.rua, d.numero].filter(Boolean).join(", ") + (d.complemento ? " — " + d.complemento : "");
  // código do aluno em destaque, para identificar de quem é o kit na hora de organizar e postar
  if (d.codigo) {
    dest.append(el("div", "codaluno", String(d.codigo).toUpperCase()));
    dest.append(document.createElement("br"));
  }
  dest.append(el("b", null, d.nome || "Destinatário"));
  dest.append(document.createElement("br"));
  if (linhaRua.trim()) {
    dest.append(document.createTextNode(linhaRua));
    dest.append(document.createElement("br"));
  }
  if (d.bairro) {
    dest.append(document.createTextNode("Bairro " + d.bairro));
    dest.append(document.createElement("br"));
  }
  dest.append(document.createTextNode([d.cidade, d.uf].filter(Boolean).join(" / ")));
  bl.append(el("div", "tt", "DESTINATÁRIO"), dest);
  etq.append(bl);
  // CEP de destino em código de barras
  const cepbox = el("div", "cepbox lin");
  if (d.cep && d.cep.length === 8) cepbox.append(barrasSvg(itf(d.cep), { altura: 32 }));
  cepbox.append(el("span", "cep", d.cep ? fmtCep(d.cep) : "CEP: a preencher"));
  etq.append(cepbox);
  // remetente
  const rem = el("div", "bl");
  const linhasRem = [
    ESTUDIO.nome + " (STUDIO Z7 PRODUCOES LTDA)",
    ESTUDIO.endereco.replace(/, Nilópolis$/, ""),
    ESTUDIO.cidadeUF + (d.cepRem ? " — CEP " + fmtCep(d.cepRem) : ""),
    "CNPJ " + CNPJ + " · WhatsApp " + WHATS
  ];
  const rbox = el("div", "rem");
  rbox.append(el("div", "tt", "Remetente:"));
  linhasRem.forEach((t, i) => {
    rbox.append(document.createTextNode(t));
    if (i < linhasRem.length - 1) rbox.append(document.createElement("br"));
  });
  rem.append(rbox);
  etq.append(rem);
  etq.append(el("div", "rod", "Conteúdo: Kit de formatura · Documento sem valor fiscal"));
  return etq;
}

// imprime a etiqueta numa janela nova, no tamanho 10x15 (uma por página A4; recorta e cola)
function imprimir(d) {
  const etq = montarEtiqueta(d);
  const win = window.open("", "_blank");
  if (!win) return U.toast("Libere o pop-up para imprimir a etiqueta.");
  win.document.write(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiqueta</title>` +
      `<style>@page{size:100mm 150mm;margin:0}body{margin:0;padding:0}${CSS_ETIQUETA}` +
      `.etq{border:1px solid #000}@media print{.etq{border:none}}</style></head><body>${etq.outerHTML}</body></html>`
  );
  win.document.close();
  win.document.title = "Etiqueta " + (d.nome || ""); // fora do HTML: o nome entra como texto
  win.focus();
  setTimeout(() => {
    win.print();
  }, 300);
}

// mensagem do rastreio para o WhatsApp
function msgRastreio(nome, codigo, servico) {
  const pn =
    String(nome || "")
      .trim()
      .split(/\s+/)[0] || "";
  return (
    `Oi${pn ? ", " + pn : ""}! Aqui é do ${ESTUDIO.curto} 📦 Seu kit foi postado nos Correios` +
    (servico ? ` (${servico})` : "") +
    `.\nCódigo de rastreio: ${codigo}\nAcompanhe em https://rastreamento.correios.com.br (ou no app dos Correios). Qualquer dúvida, é só chamar 😊`
  );
}

// janela da etiqueta/entrega: serviço, código de rastreio, prévia, imprimir e enviar no WhatsApp
export function abrirEtiquetaEntrega(C, it, salvar) {
  sheet(
    "📦 Etiqueta / Entrega",
    (fp, fechar) => {
      const serv = sel(
        [
          ["PAC", "PAC"],
          ["SEDEX", "SEDEX"]
        ],
        it.envioServico || "PAC",
        "serviço"
      );
      const rast = inp(it.rastreio || "", "ex.: OL123456785BR", 20);
      rast.style.textTransform = "uppercase";
      const cepRem = inp(fmtCep(localStorage.getItem("z7_cepEstudio") || CEP_ESTUDIO), "00000-000", 9);
      cepRem.inputMode = "numeric";
      const r1 = el("div", "row2");
      r1.append(field("Serviço", serv), field("CEP do estúdio (remetente)", cepRem));
      fp.append(r1, field("Código de rastreio (depois de postar)", rast));

      const endA = enderecoDoAluno(it);
      if (!endA.cep || endA.cep.length !== 8)
        fp.append(
          el(
            "p",
            "wait",
            "⚠️ Sem o CEP do aluno não dá para gerar o código de barras do CEP. Preencha o endereço do aluno (📍 Endereço e data)."
          )
        );

      const previa = el("div");
      previa.style.cssText = "overflow:auto;margin:10px 0;transform-origin:top left";
      const estilo = el("style");
      estilo.textContent = CSS_ETIQUETA;
      previa.append(estilo);
      const dados = () => ({
        servico: serv.value,
        rastreio: rast.value.trim(),
        cepRem: soCep(cepRem.value),
        codigo: it.codigo || "",
        nome: it.nome,
        ...endA
      });
      const redesenhar = () => {
        [...previa.querySelectorAll(".etq")].forEach(x => x.remove());
        previa.append(montarEtiqueta(dados()));
      };
      serv.addEventListener("change", redesenhar);
      rast.addEventListener("input", redesenhar);
      cepRem.addEventListener("input", redesenhar);
      redesenhar();
      fp.append(el("p", "hint", "Prévia da etiqueta (10×15 cm):"), previa);

      const salvarCampos = async msg => {
        localStorage.setItem("z7_cepEstudio", soCep(cepRem.value));
        if (salvar) await salvar({ envioServico: serv.value, rastreio: rast.value.trim().toUpperCase() }, msg);
      };
      const act = el("div", "actions");
      act.append(
        U.mkBtn("🖨️ Imprimir etiqueta", "btn-primary", async () => {
          // a janela abre antes de gravar: depois da espera, o navegador do celular bloqueia
          imprimir(dados());
          await salvarCampos("Etiqueta gerada");
        }),
        U.mkBtn("💬 Enviar rastreio no WhatsApp", "btn-ok", async () => {
          const cod = rast.value.trim().toUpperCase();
          if (!cod) return U.toast("Digite o código de rastreio primeiro.");
          await salvarCampos("Rastreio salvo");
          wa(telDoAluno(it), msgRastreio(it.nome, cod, serv.value), U.toast);
        }),
        U.mkBtn("Salvar", "", async () => {
          await salvarCampos("Salvo");
          fechar();
        }),
        U.mkBtn("Fechar", "", fechar)
      );
      fp.append(act);
    },
    { div: true, wide: true }
  );
}
