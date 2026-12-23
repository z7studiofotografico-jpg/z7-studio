// 🤖 (23/12/2026) A conversa do app com o robô que mora dentro do Lightroom deste computador.
// Os dois usam a mesma pasta ("Z7 Robo", em Documentos): o app deixa um pedido.txt e o robô responde no registro.txt.
// Nada passa pela internet. O Chrome/Edge pede para escolher a pasta uma vez e lembra dela depois.
const BANCO = "z7-robo-lightroom";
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
export const lembrarPasta = () => guarda("readonly", s => s.get("robo")).catch(() => null);
export async function escolherPasta() {
  const d = await window.showDirectoryPicker({ id: "z7-robo", mode: "readwrite", startIn: "documents" });
  await guarda("readwrite", s => s.put(d, "robo")).catch(() => {});
  return d;
}
export async function podeUsar(d, pedir) {
  const o = { mode: "readwrite" };
  if (!d.queryPermission) return true;
  if ((await d.queryPermission(o)) === "granted") return true;
  return pedir ? (await d.requestPermission(o)) === "granted" : false;
}

export async function ler(d, nome) {
  try {
    return await (await (await d.getFileHandle(nome)).getFile()).text();
  } catch (e) {
    if (e.name === "NotFoundError") return null;
    throw e;
  }
}
export async function escrever(d, nome, texto) {
  const w = await (await d.getFileHandle(nome, { create: true })).createWritable();
  await w.write(texto);
  await w.close();
}
export async function lerJson(d, nome) {
  try {
    return JSON.parse((await ler(d, nome)) || "{}");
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

// Manda um pedido e espera o robô terminar. aoAndar(feitas, total) enquanto trabalha.
export async function pedir(d, linhas, aoAndar) {
  for (let i = 0; (await ler(d, "pedido.txt")) !== null; i++) {
    if (i > 60) throw new Error("O robô está ocupado com outro pedido. Espere ele terminar e tente de novo.");
    await esperar(1000);
  }
  const antes = ((await ler(d, "registro.txt")) || "").length;
  await escrever(d, "pedido.txt", linhas.map(l => l.join("\t")).join("\n") + "\n");
  let parado = 0;
  for (;;) {
    await esperar(1000);
    const r = respostas(((await ler(d, "registro.txt")) || "").slice(antes), linhas.length);
    if (r) return r;
    if (aoAndar) {
      const [, a, b] = ((await ler(d, "andamento.txt")) || "").trim().split("\t");
      if (b) aoAndar(Number(a), Number(b));
    }
    parado = (await vivo(d)) ? 0 : parado + 1;
    if (parado > 60) throw new Error("O Lightroom parou de responder. Confira se ele está aberto neste computador e continue daqui.");
  }
}

// as fotos que o robô exportou para uma subpasta da pasta dele: Map uuid → arquivo
export async function exportadas(d, sub) {
  const r = new Map();
  const p = await d.getDirectoryHandle(sub);
  for (const l of ((await ler(d, sub + ".tsv")) || "").split(/\r?\n/)) {
    const [uuid, ok, caminho] = l.split("\t");
    if (ok !== "ok") continue;
    r.set(uuid, await (await p.getFileHandle(caminho.split(/[\\/]/).pop())).getFile());
  }
  return r;
}
export const limpar = (d, sub) => d.removeEntry(sub, { recursive: true }).catch(() => {});

// As pastas do Lightroom para escolher: soma as fotos das pastas de dentro e esconde as de saída.
export function pastasDoLightroom(texto) {
  const l = (texto || "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map(x => {
      const i = x.indexOf("\t");
      return { n: Number(x.slice(0, i)), caminho: x.slice(i + 1).replace(/[\\/]+$/, "") };
    })
    .filter(x => !/[\\/]EDITADA( LR)?([\\/]|$)/i.test(x.caminho));
  return l
    .map(x => ({
      ...x,
      total: l.reduce(
        (s, y) => s + (y === x || y.caminho.startsWith(x.caminho + "\\") || y.caminho.startsWith(x.caminho + "/") ? y.n : 0),
        0
      ),
      nome: x.caminho.split(/[\\/]/).slice(-2).join(" › ")
    }))
    .filter(x => x.n > 0)
    .reverse();
}
