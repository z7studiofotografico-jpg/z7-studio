// 🎓 (23/12/2026) Os modelos do diploma e do calendário: cores, textos, cidades e emblemas.
export const LOGOS = {
  "Rio de Janeiro": "icons/emblemas/rio-de-janeiro.png",
  "Belford Roxo": "icons/emblemas/belford-roxo.png",
  _z7: "icons/emblemas/z7.png",
  "Nova Iguaçu": "icons/emblemas/nova-iguacu.png",
  "Duque de Caxias": "icons/emblemas/duque-de-caxias.png",
  "São João de Meriti": "icons/emblemas/sao-joao-de-meriti.png",
  Nilópolis: "icons/emblemas/nilopolis.png",
  Queimados: "icons/emblemas/queimados.png",
  Magé: "icons/emblemas/mage.png",
  Japeri: "icons/emblemas/japeri.png"
};
export const BASE = {
  particular: {
    modelo: "particular",
    cor: "#2f6a37",
    ouro: "#9a7431",
    fundo: "#f4fcf6",
    detalhe: "#9ed62f",
    letra: "#23492a",
    ondas: true,
    moldura: false,
    linhas: true,
    selo: "solar",
    estilo: "ondas",
    cidade: "",
    fTit: "Gelasio",
    fTxt: "Alike",
    fNome: "Great Vibes",
    colegio: "",
    serie: "9° ano do Ensino Fundamental",
    escola: "",
    titulo: "DIPLOMA",
    sub: "de conclusão do [série] - 2026",
    abre: "[O colégio]\nconfere este diploma ao(à) aluno(a)",
    nome: "",
    corpo: "Com todas as honras, privilégios e direitos a\nesse grau pertencente.",
    data: "",
    ass1: "Direção",
    ass2: "Data",
    tTit: 100,
    tTxt: 100,
    logo: "escola",
    lx: 2790,
    ly: 368,
    lt: 100,
    ax: 512,
    ay: 2480,
    at: 100
  },
  publico: {
    modelo: "publico",
    cor: "#2f77ad",
    ouro: "#b98a3e",
    fundo: "#fafcfd",
    detalhe: "#5bb8e8",
    letra: "#12325a",
    ondas: true,
    moldura: true,
    linhas: false,
    selo: "estrela",
    estilo: "ondas",
    cidade: "Rio de Janeiro",
    fTit: "Gelasio",
    fTxt: "Montserrat",
    fNome: "Great Vibes",
    colegio: "",
    serie: "9° ano do Ensino Fundamental",
    escola: "[COLÉGIO]",
    titulo: "CERTIFICADO",
    sub: "DE MÉRITO",
    abre: "[O colégio] confere o presente certificado a",
    nome: "",
    corpo:
      "pelo excelente desempenho e dedicação demonstrados no ano letivo de 2026,\nhonrando nossa escola com seu esforço e compromisso.",
    data: "Rio de Janeiro, ______ de ________________ de 2026.",
    ass1: "Direção",
    ass2: "",
    tTit: 100,
    tTxt: 100,
    logo: "cidade",
    lx: 1954,
    ly: 295,
    lt: 100,
    ax: 560,
    ay: 2325,
    at: 100
  }
};
Object.assign(BASE, {
  classico: {
    ...BASE.publico,
    modelo: "classico",
    cor: "#6d1b2e",
    ouro: "#b08a3c",
    fundo: "#fdf8ee",
    detalhe: "#e4c98a",
    letra: "#4d1220",
    ondas: true,
    moldura: false,
    estilo: "classico",
    selo: "solar",
    fTit: "Cinzel",
    fTxt: "Gelasio",
    titulo: "DIPLOMA",
    sub: "DE CONCLUSÃO",
    abre: "[O colégio] confere este diploma a",
    corpo: "por ter concluído com dedicação o [série]\nno ano letivo de 2026."
  },
  moderno: {
    ...BASE.publico,
    modelo: "moderno",
    cor: "#1d3566",
    ouro: "#c79a3b",
    fundo: "#ffffff",
    detalhe: "#7fa6e8",
    letra: "#14264a",
    moldura: false,
    estilo: "geometrico",
    selo: "solar",
    fTit: "Playfair Display",
    fTxt: "Montserrat",
    titulo: "DIPLOMA",
    sub: "DE CONCLUSÃO",
    abre: "[O colégio] confere este diploma a",
    corpo: "por ter concluído com dedicação o [série]\nno ano letivo de 2026."
  },
  calendario: {
    ...BASE.publico,
    modelo: "calendario",
    cor: "#2b2d6b",
    ouro: "#cf9f1f",
    fundo: "#e6e7ec",
    detalhe: "#f7c61b",
    letra: "#1c1e4e",
    moldura: true,
    linhas: false,
    ondas: true,
    selo: "",
    fTit: "Playfair Display",
    fTxt: "Montserrat",
    cidade: "",
    logo: "escola", // o logo do colégio é opcional: em branco, não sai na impressão
    titulo: "",
    sub: "",
    abre: "",
    corpo: "",
    data: "WWW.Z7STUDIO.COM.BR",
    ass1: "",
    lx: 1955,
    ly: 255,
    ax: 855,
    ay: 2220,
    at: 100
  }
});
// mais quatro calendários (pedido de 23/12/2026): mudam o desenho, as posições e as letras
const cal = (modelo, o) => (BASE[modelo] = { ...BASE.calendario, modelo, moldura: false, ...o });
cal("calOndas", {
  cor: "#1f6b75",
  letra: "#123f46",
  fundo: "#f5fbfb",
  detalhe: "#f4cf5e",
  fTit: "Gelasio",
  lx: 1880,
  ly: 275,
  ax: 2830,
  ay: 2190
});
cal("calModerno", {
  cor: "#1d3566",
  letra: "#14264a",
  fundo: "#eef2f8",
  detalhe: "#f7c61b",
  fTit: "Montserrat",
  lx: 1950,
  ly: 225,
  ax: 610,
  ay: 2480
});
cal("calCentral", {
  cor: "#7d1f36",
  letra: "#4d1220",
  fundo: "#f8efe9",
  detalhe: "#f0cf7a",
  fTit: "Cinzel",
  lx: 1754,
  ly: 462,
  ax: 1754,
  ay: 2220
});
cal("calInfantil", {
  cor: "#2b8fd0",
  letra: "#1c4668",
  fundo: "#fff6e2",
  detalhe: "#f7b52c",
  fTit: "Baloo 2",
  fTxt: "Baloo 2",
  fNome: "Baloo 2",
  lx: 2060,
  ly: 265,
  ax: 855,
  ay: 2160
});
// o quadro da turma (pedido de 23/12/2026, no estilo do quadro do C.E. Roberto Lyra): todas as fotos numa arte
const turma = (modelo, o) =>
  (BASE[modelo] = {
    ...BASE.publico,
    modelo,
    cidade: "",
    logo: "escola",
    titulo: "[colégio]",
    sub: "Formandos",
    abre: "",
    corpo: "",
    data: "www.z7studio.com.br",
    ass1: "(21) 99881-7771",
    ass2: "@z7studiofotografico",
    nomes: false, // o nome embaixo da foto é opcional
    pe: false,
    fTxt: "Montserrat",
    ...o
  });
// [modelo, nome no botão, fundo, moldura, letreiro, fundo escuro?, cor, letra do título]
export const QUADROS = [
  ["turmaNoite", "Noite de gala", "noite", "ouro", "ouro", true, "#1f3a78", "Cinzel"],
  ["turmaFormatura", "Salão de formatura", "formatura", "ouro", "prata", true, "#1f5fae", "Poiret One"],
  ["turmaVeludo", "Cortina de teatro", "veludo", "ouro", "ouro", true, "#8a1420", "Playfair Display"],
  ["turmaPretoOuro", "Preto e ouro", "pretoOuro", "ouro", "ouro", true, "#3a3a40", "Poiret One"],
  ["turmaEstrelas", "Céu estrelado", "estrelas", "fina", "branco", true, "#27408f", "Great Vibes"],
  ["turmaCidade", "Cidade à noite", "cidade", "fina", "branco", true, "#2c2f6e", "Montserrat"],
  ["turmaBiblioteca", "Biblioteca", "biblioteca", "ouro", "ouro", true, "#5a2f1a", "Cinzel"],
  ["turmaFesta", "Festa", "festa", "redonda", "branco", true, "#1f6fc0", "Baloo 2"],
  ["turmaClaro", "Claro", "claro", "branca", "cor", false, "#2f6a37", "Playfair Display"],
  ["turmaCetim", "Cetim com dourado", "cetim", "fina", "contorno", false, "#33517a", "Cinzel"],
  ["turmaFaixas", "Faixas e dourado", "faixas", "branca", "contorno", false, "#1f5fae", "Playfair Display"],
  ["turmaMarmore", "Mármore", "marmore", "ouro", "contorno", false, "#3b4654", "Cinzel"],
  ["turmaOndas", "Ondas", "ondas", "redonda", "contorno", false, "#0f7f86", "Gelasio"],
  ["turmaModerno", "Moderno", "moderno", "cor", "contorno", false, "#1d3566", "Montserrat"],
  ["turmaPergaminho", "Pergaminho", "pergaminho", "arco", "cor", false, "#6b4226", "Cinzel"],
  ["turmaFloral", "Flores", "floral", "circulo", "contorno", false, "#c04477", "Great Vibes"],
  ["turmaAquarela", "Aquarela", "aquarela", "polaroid", "cor", false, "#5a6fc0", "Great Vibes"],
  ["turmaLousa", "Quadro-negro", "lousa", "polaroid", "branco", true, "#2f6a4a", "Baloo 2"],
  ["turmaInfantil", "Infantil", "infantil", "cores", "contorno", false, "#2b8fd0", "Baloo 2"],
  ["turmaEspaco", "Espaço", "espaco", "circulo", "branco", true, "#3b4fb8", "Baloo 2"]
];
const mistura = (c, k, t) =>
  "#" +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - t) + k * t)
        .toString(16)
        .padStart(2, "0")
    )
    .join("");
for (const [modelo, , cena, mold, tit, escuro, cor, fTit] of QUADROS)
  turma(modelo, {
    cena,
    mold,
    tit,
    escuro,
    cor,
    fTit,
    letra: mistura(cor, 0, 0.42),
    fundo: escuro ? mistura(cor, 0, 0.85) : mistura(cor, 255, 0.95),
    detalhe: mistura(cor, 255, 0.55),
    ouro: escuro ? "#c99a3a" : "#b08a3c",
    fTxt: fTit === "Baloo 2" ? "Baloo 2" : "Montserrat",
    fNome: fTit === "Baloo 2" ? "Baloo 2" : "Great Vibes"
  });
export const ehTurma = m => /^turma/.test(m);
export const ehCal = m => m == "calendario" || /^cal[A-Z]/.test(m);
const HOJE = new Date();
export const AH = HOJE.getFullYear();
export const CID = [
  "Rio de Janeiro",
  "Belford Roxo",
  "Nova Iguaçu",
  "Duque de Caxias",
  "São João de Meriti",
  "Nilópolis",
  "Mesquita",
  "Queimados",
  "Japeri",
  "Magé",
  "Governo do Estado"
];
for (const k in BASE) BASE[k].nomes ??= true;
for (const k in BASE) BASE[k].ano = ehCal(k) && HOJE.getMonth() >= 8 ? AH + 1 : AH;
export const CORES = [
  ["Verde", "#2f6a37", "#9ed62f"],
  ["Azul", "#2f77ad", "#5bb8e8"],
  ["Marinho", "#1d3566", "#7fa6e8"],
  ["Vinho", "#7d1f36", "#f0a3b4"],
  ["Roxo", "#5a3590", "#c5a5f0"],
  ["Preto", "#2a2a2e", "#d8b45a"],
  ["Vermelho", "#b3202a", "#ffb3a8"],
  ["Laranja", "#c8611a", "#ffd27a"],
  ["Dourado", "#96701d", "#f0d58a"],
  ["Turquesa", "#0f7f86", "#8fe3e0"],
  ["Rosa", "#c04477", "#ffc4dc"],
  ["Marrom", "#6b4226", "#dcb48c"]
];
