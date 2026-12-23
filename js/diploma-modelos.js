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
  Japeri: "icons/emblemas/japeri.png",
  Itaguaí: "icons/emblemas/itaguai.png",
  Niterói: "icons/emblemas/niteroi.png",
  Maricá: "icons/emblemas/marica.png",
  Itaboraí: "icons/emblemas/itaborai.png",
  Mesquita: "icons/emblemas/mesquita.png",
  "Governo do Estado": "icons/emblemas/estado-do-rio.png"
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
// [modelo, nome no botão, estilo, fundo, lugar dos textos, moldura da foto, letreiro, fundo escuro?, cor, segunda cor, letra do título,
//  letra de "Formandos", ajustes]
// prettier-ignore
export const QUADROS = [
  ["turmaNoite", "Noite de gala", "Clássico", "noite", "topo", "ouro", "ouro", true, "#1f3a78", "#c99a3a", "Cinzel", "Great Vibes", {}],
  ["turmaFormatura", "Salão de formatura", "Clássico", "formatura", "topo", "ouro", "prata", true, "#1f5fae", "#c99a3a", "Cinzel", "Great Vibes", {}],
  ["turmaMarfim", "Marfim e filete dourado", "Clássico", "marfim", "topo", "canaleta", "cor", false, "#6d2433", "#b08a3c", "Cormorant Garamond", "Cormorant Garamond", { borda: 105, recuo: 200 }],
  ["turmaEntalhada", "Moldura entalhada", "Clássico", "entalhada", "topo", "ouro", "ouro", true, "#17503f", "#c99a3a", "Cinzel", "Great Vibes", { borda: 110 }],
  ["turmaGaleria", "Galeria", "Minimalista", "galeria", "lado", "nada", "cor", false, "#26323d", "#8a8f94", "Jost", "Jost", { vao: 0.16 }],
  ["turmaAno", "O ano em destaque", "Minimalista", "ano", "base", "nada", "cor", false, "#33475b", "#8a8f94", "Jost", "Jost", { vao: 0.06 }],
  ["turmaFosco", "Preto fosco", "Minimalista", "fosco", "esq", "nada", "claro", true, "#2b3a4a", "#c9ccd0", "Jost", "Jost", { vao: 0.14 }],
  ["turmaPapel", "Papel em camadas", "Relevo 3D", "papel", "topo", "papel", "cor", false, "#14748c", "#d9a441", "Montserrat", "Montserrat", { borda: 250 }],
  ["turmaMadeira", "Madeira entalhada", "Relevo 3D", "madeira", "topo", "nicho", "entalhe", false, "#7a4524", "#c99a3a", "Playfair Display", "Playfair Display", { vao: 0.14 }],
  ["turmaGesso", "Gesso em relevo", "Relevo 3D", "gesso", "topo", "gesso", "relevo", false, "#5d6b7c", "#b08a3c", "Cinzel", "Cinzel", { vao: 0.17, recuo: 900, borda: 45 }],
  ["turmaManchas", "Manchas orgânicas", "Abstrato", "manchas", "esq", "branca", "cor", false, "#1d6f78", "#e0a13a", "DM Serif Display", "DM Serif Display", {}],
  ["turmaCurvas", "Curvas em movimento", "Abstrato", "curvas", "lado", "nada", "claro", false, "#4a2a78", "#f0a35c", "Jost", "Jost", { vao: 0.08 }],
  ["turmaPincel", "Pinceladas e ouro", "Abstrato", "pincel", "base", "branca", "contorno", false, "#1f4f8f", "#c79a3c", "DM Serif Display", "DM Serif Display", {}],
  ["turmaConcreto", "Concreto e cobre", "Industrial", "concreto", "esq", "metal", "cor", false, "#2f3336", "#b5653a", "Oswald", "Oswald", { vao: 0.13 }],
  ["turmaGrafite", "Malha de grafite", "Industrial", "grafite", "lado", "metal", "cobre", true, "#3b4a57", "#b5653a", "Oswald", "Oswald", { vao: 0.13 }],
  ["turmaAco", "Chapa de aço", "Industrial", "aco", "topo", "metal", "branco", true, "#41505e", "#b5653a", "Saira Stencil One", "Saira Stencil One", { vao: 0.13, borda: 20 }],
  ["turmaArcos", "Arcos de terra", "Escandinavo", "arcos", "lado", "arco", "cor", false, "#b9694a", "#e2b978", "Fraunces", "Fraunces", { vao: 0.1 }],
  ["turmaFolhas", "Ramos suaves", "Escandinavo", "folhas", "topo", "redonda", "cor", false, "#6b7f62", "#c9a67a", "Fraunces", "Fraunces", { recuo: 500 }],
  ["turmaAzulejo", "Azulejo e cartaz", "Eclético", "azulejo", "lado", "cor", "claro", false, "#1c4e6b", "#e39a3b", "Abril Fatface", "Abril Fatface", { vao: 0.12 }],
  ["turmaBlocos", "Blocos de montar", "Eclético", "blocos", "base", "redonda", "cor", false, "#1f77b8", "#f6b52e", "Baloo 2", "Baloo 2", { recuo: 690 }]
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
for (const [modelo, , , cena, lay, mold, tit, escuro, cor, ouro, fTit, fNome, mais] of QUADROS)
  turma(modelo, {
    cena,
    lay,
    mold,
    tit,
    escuro,
    cor,
    ouro,
    fTit,
    fNome,
    fTxt: { Jost: "Jost", Oswald: "Oswald", Fraunces: "Fraunces", "Baloo 2": "Baloo 2" }[fTit] || "Montserrat",
    letra: mistura(cor, 0, 0.42),
    fundo: escuro ? mistura(cor, 0, 0.85) : mistura(cor, 255, 0.95),
    detalhe: mistura(cor, 255, 0.55),
    empresa: true, // telefone, rede social, site e logo do estúdio: um clique tira tudo
    ...mais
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
  "Itaguaí",
  "Niterói",
  "Maricá",
  "Itaboraí",
  "Governo do Estado"
];
// bairros e distritos que os colégios usam como cidade: o emblema é o do município
export const DISTRITO = { Itaipu: "Niterói", Itaipuaçu: "Maricá" };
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
