// 🤖 (23/12/2026) A conversa do app com o robô que mora dentro do Lightroom deste computador.
// Os dois usam a mesma pasta ("Z7 Robo", em Músicas: é onde a janela do navegador já abre): o app deixa um pedido.txt e o robô responde no registro.txt.
// Nada passa pela internet. O Chrome/Edge pede para confirmar a pasta uma vez e lembra dela depois.
const BANCO = "z7-robo-lightroom";
const NOME = "Z7 Robo";
const VIVO_MS = 20000; // o robô dá sinal a cada 5 s

function guarda(modo, f) {
  return new Promise((ok, ruim) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("pasta");
    r.onerror = () => ruim(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction("pasta", modo);
      const q = f(t.objectStore("pasta"));
      t.oncomplete = () => {
        r.result.close();
        ok(q.result);
      };
      t.onerror = () => ruim(t.error);
    };
  });
}

export const esperar = ms => new Promise(r => setTimeout(r, ms));
export const lembrarPasta = () => guarda("readonly", s => s.get(NOME)).catch(() => null);
export async function escolherPasta() {
  const d = await window.showDirectoryPicker({ id: "z7-robo-musicas", mode: "readwrite", startIn: "music" });
  // a janela abre em Músicas: tanto faz confirmar ali mesmo ou entrar na pasta do robô
  const robo = d.name === NOME ? d : await d.getDirectoryHandle(NOME).catch(() => null);
  if (!robo || (await ler(robo, "registro.txt")) === null) return null;
  await guarda("readwrite", s => s.put(robo, NOME)).catch(() => {});
  return robo;
}
export async function podeUsar(d, pedir) {
  const o = { mode: "readwrite" };
  if (!d.queryPermission) return true;
  if ((await d.queryPermission(o)) === "granted") return true;
  return pedir ? (await d.requestPermission(o)) === "granted" : false;
}

// O Lightroom pode mexer no arquivo no instante em que o app o lê ou grava: o navegador recusa ("The requested file could
// not be read…") e o trabalho parava do nada (28/12/2026). Tenta de novo por uns segundos; se não der, continua de onde parou.
export async function insistir(faz, vezes = 20, ms = 250) {
  for (let i = 1; ; i++) {
    try {
      return await faz();
    } catch (e) {
      if (["NotFoundError", "NotAllowedError", "AbortError"].includes(e.name)) throw e;
      if (i >= vezes) throw caiu("O Windows não deixou abrir um arquivo do robô. Toque em “Continuar de onde parou”.");
      await esperar(ms);
    }
  }
}
export async function ler(d, nome) {
  try {
    return await insistir(async () => (await (await d.getFileHandle(nome)).getFile()).text());
  } catch (e) {
    if (e.name === "NotFoundError") return null;
    throw e;
  }
}
// O mesmo arquivo é gravado um de cada vez: o lote e a janela de consertar trabalham juntos, e o mais novo tem que ficar por último.
const gravando = new Map();
export function escrever(d, nome, texto) {
  const p = (gravando.get(nome) || Promise.resolve())
    .catch(() => {})
    .then(() =>
      insistir(async () => {
        const w = await (await d.getFileHandle(nome, { create: true })).createWritable();
        await w.write(texto);
        await w.close();
      })
    );
  gravando.set(nome, p);
  return p;
}
export async function lerJson(d, nome) {
  const t = await ler(d, nome); // se não deu para ler, para aqui: dizer que está vazio faria editar tudo de novo
  try {
    return JSON.parse(t || "{}");
  } catch (_) {
    return {};
  }
}
export const tabela = t => {
  const l = (t || "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map(x => x.split("\t"));
  const c = l.shift() || [];
  return l.map(x => Object.fromEntries(c.map((k, i) => [k, x[i]])));
};

// o Lightroom está aberto com o robô ligado?
export async function vivo(d) {
  try {
    const f = await (await d.getFileHandle("vivo.txt")).getFile();
    return Date.now() - f.lastModified < VIVO_MS;
  } catch (_) {
    return false;
  }
}

// as linhas novas do registro que respondem a um pedido de n linhas; null enquanto não terminou
export function respostas(texto, n) {
  const l = texto.split(/\r?\n/).map(x => x.slice(20));
  const erro = l.find(x => x.startsWith("ERRO "));
  if (erro) throw new Error(erro.replace(/^ERRO (\w+: )?/, "").replace(/^.*?\.lua:\d+: /, ""));
  const f = l.filter(x => x.startsWith("FIM "));
  return f.length >= n ? f.map(x => x.slice(4)) : null;
}

// quantos pedidos já terminaram
export const prontos = texto => texto.split(/\r?\n/).filter(x => x.slice(20).startsWith("FIM ")).length;

// separa o registro na marca deste pedido: o que vem antes é de um pedido anterior; null enquanto a marca não chegou
export function desdeAMarca(texto, marca) {
  const i = texto.indexOf(marca);
  return i < 0 ? [texto, null] : [texto.slice(0, i), texto.slice(i + marca.length)];
}
// erro de quem pode continuar: o Lightroom fechou, e o pedido é refeito quando ele voltar
const caiu = t => Object.assign(new Error(t), { caiu: true });

// Antes de continuar um trabalho: tira o pedido que ninguém leu e espera o robô terminar o que ainda estiver fazendo
// (a janela do app pode ter fechado com o Lightroom ainda salvando). aoAndar(feitas, total) desse pedido antigo.
export async function esperarLivre(d, aoAndar) {
  await naVez(() => limpar(d, "pedido.txt"));
  const m = ((await ler(d, "registro.txt")) || "").trimEnd().split(/\r?\n/).pop();
  const nome = (m.slice(20).match(/^INICIO (\w+)/) || [])[1];
  await pedir(d, [["MARCA", "livre"]], async () => {
    const [n, a, b] = ((await ler(d, "andamento.txt").catch(() => "")) || "").trim().split("\t");
    aoAndar(n === nome ? Number(a) : 0, n === nome ? Number(b) : 0);
  });
}

// A versão antiga do app não anotava o trabalho. Se o último salvamento em alta não terminou, diz de que pasta ele era
// (mesmo que depois tenham escolhido outra pasta, tentando continuar).
export function salvamentoCortado(registro) {
  const l = registro.split(/\r?\n/).map(x => x.slice(20));
  const i = l.findLastIndex(x => x.startsWith("INICIO EDITADA\t"));
  if (i < 0 || l.slice(i).some(x => /^(FIM|ERRO) EDITADA/.test(x))) return "";
  return ((l.slice(0, i).findLast(x => x.startsWith("INICIO LISTAR\tapp-lista.tsv\t")) || "").split("\t")[2] || "").trim();
}

// Manda os pedidos e espera o robô terminar. aoAndar(feitas, total, qual) enquanto trabalha: qual é o pedido da vez (0 = o 1º).
// naFrente: é a pessoa consertando uma foto. Ela passa na frente do lote; a função é chamada se tiver que esperar a vez.
export const pedir = (d, linhas, aoAndar, naFrente) => naVez(() => mandar(d, linhas, aoAndar), naFrente);

// o Lightroom faz um pedido por vez
const espera = [];
let emUso = false;
export async function naVez(faz, naFrente) {
  if (emUso) {
    if (naFrente) naFrente();
    await new Promise(vai => {
      const i = naFrente ? espera.filter(x => x.naFrente).length : espera.length;
      espera.splice(i, 0, { vai, naFrente });
    });
  }
  emUso = true;
  try {
    return await faz();
  } finally {
    const x = espera.shift();
    if (x) x.vai();
    else emUso = false;
  }
}
async function mandar(d, linhas, aoAndar) {
  for (let i = 0; (await ler(d, "pedido.txt")) !== null; i++) {
    if (i > 60) throw caiu("O robô está ocupado com outro pedido. Espere ele terminar e tente de novo.");
    await esperar(1000);
  }
  const marca = `FIM MARCA: ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const antes = ((await ler(d, "registro.txt")) || "").length;
  await limpar(d, "andamento.txt"); // o andamento do pedido passado não vale para este
  await escrever(d, "pedido.txt", [["MARCA", marca.slice(11)], ...linhas].map(l => l.join("\t")).join("\n") + "\n");
  let parado = 0;
  for (;;) {
    await esperar(1000);
    const falta = await ler(d, "pedido.txt"); // lido antes do registro: se já saiu daqui, o registro tem que contar
    const tudo = ((await ler(d, "registro.txt")) || "").slice(antes);
    const [velho, novo] = desdeAMarca(tudo, marca);
    const r = novo !== null && respostas(novo, linhas.length);
    if (r) return r;
    // o Lightroom fechou no meio (ou faltou luz) e já abriu de novo: este pedido se perdeu
    if (/ Robo ligado/.test(novo ?? velho) && falta === null) throw caiu("O Lightroom fechou no meio do trabalho.");
    if (novo === null) {
      if (aoAndar) aoAndar(0, 0, 0);
    } else if (aoAndar) {
      const qual = prontos(novo);
      const [nome, a, b] = ((await ler(d, "andamento.txt")) || "").trim().split("\t");
      if (nome === linhas[qual][0] && Number(b)) aoAndar(Number(a), Number(b), qual);
      else aoAndar(0, 0, qual);
    }
    parado = (await vivo(d)) ? 0 : parado + 1;
    if (parado > 120) throw caiu("O Lightroom parou de responder. Confira se ele está aberto neste computador e continue daqui.");
  }
}

// o Lightroom fechou no meio: espera ele voltar e refaz só o que faltava. parado() diz se a pessoa tocou em Parar.
export async function ateOFim(d, f, mostrar, parado) {
  for (let caiu = false; ; ) {
    try {
      if (caiu) await esperarLivre(d, (a, b) => mostrar("O Lightroom está terminando o que já tinha começado…", a, b));
      return await f(caiu);
    } catch (e) {
      if (!e.caiu) throw e;
      if (parado()) throw new Error("Parado.");
      caiu = true;
      while (!(await vivo(d))) {
        if (parado()) throw new Error("Parado.");
        mostrar("O Lightroom fechou. Abra de novo e clique em Biblioteca: continua sozinho de onde parou…");
        await esperar(1000);
      }
    }
  }
}

// abre uma foto em Revelação na hora, fora da fila; diz se deu certo
export async function abrirFoto(d, uuid) {
  await limpar(d, "aberta.txt");
  await escrever(d, "abrir.txt", uuid + "\n");
  for (let i = 0; i < 15; i++) {
    await esperar(1000);
    const r = await ler(d, "aberta.txt");
    if (r) return r.startsWith("ok");
  }
  return false;
}

// as fotos que o robô exportou para uma subpasta da pasta dele: Map uuid → arquivo
export async function exportadas(d, sub) {
  const r = new Map();
  const p = await d.getDirectoryHandle(sub);
  for (const l of ((await ler(d, sub + ".tsv")) || "").split(/\r?\n/)) {
    const [uuid, ok, caminho] = l.split("\t");
    if (ok !== "ok") continue;
    r.set(uuid, await insistir(async () => (await p.getFileHandle(caminho.split(/[\\/]/).pop())).getFile()));
  }
  return r;
}
// Exporta as prévias em pedaços: entre um e outro, o Lightroom atende a foto que a pessoa está consertando.
export async function exportarAosPoucos(d, l, sub, aoAndar, n = 8) {
  const r = new Map();
  for (let i = 0; i < l.length; i += n) {
    const x = l.slice(i, i + n);
    await escrever(d, "app-pedaco.txt", x.map(f => f.uuid).join("\n") + "\n");
    await pedir(d, [["EXPORTAR", "app-pedaco.txt", sub, 1400, 88]], a => aoAndar(i + a, x[Math.min(a, x.length - 1)]));
    for (const [u, arq] of await exportadas(d, sub)) r.set(u, arq);
  }
  return r;
}
export const limpar = (d, sub) => d.removeEntry(sub, { recursive: true }).catch(() => {});

// a versão do robô que está rodando ("1.6" → 1.6); 0 quando ele nunca ligou
export const versao = async d => parseFloat((await ler(d, "vivo.txt")) || "0") || 0;

// a EDITADA guarda as fotos já prontas: quem a escolhe quer a pasta das originais, que fica logo acima
export function pastaDasOriginais(c) {
  const p = c.replace(/\\EDITADA[^\\]*(\\.*)?$/i, "");
  return /^[a-z]:$/i.test(p) ? "" : p;
}
const FOTO = /\.(jpe?g|cr[23]|nef|arw|dng|raf|orf|rw2)$/i;
export const MUITAS = 5000;
// Olha a pasta que a pessoa escolheu: quantas fotos tem (sem a EDITADA), quantas em cada pasta de dentro
// ("" = soltas) e 5 delas, espalhadas, com o tamanho.
// O navegador não conta onde a pasta fica; é por essas fotos que o robô a reconhece no disco.
export async function olharPasta(dir) {
  const l = [];
  async function ver(h, antes) {
    for await (const [nome, x] of h.entries()) {
      if (l.length > MUITAS) return;
      if (x.kind === "file") FOTO.test(nome) && l.push([antes + nome, x]);
      else if (!/^EDITADA/i.test(nome)) await ver(x, antes + nome + "\\");
    }
  }
  await ver(dir, "");
  const provas = [];
  for (let i = 0; i < Math.min(5, l.length); i++) {
    const [caminho, x] = l[Math.floor((i * l.length) / Math.min(5, l.length))];
    provas.push(caminho + "\t" + (await x.getFile()).size);
  }
  const partes = new Map();
  for (const [c] of l) {
    const p = c.includes("\\") ? c.split("\\")[0] : "";
    partes.set(p, (partes.get(p) || 0) + 1);
  }
  return { total: l.length, provas, partes: [...partes] };
}
