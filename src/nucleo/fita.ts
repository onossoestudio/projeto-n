/** Cópia do áudio neste aparelho enquanto grava. Cada pedaço sai cifrado com a chave da conta e some quando a gravação é guardada ou descartada. */
export type Capa = { id: string; nome: string; modalidade: "presencial" | "online"; tipo: string };
export type Sobra = { fita: string; capa: Capa; segundos: number; blob: Blob };
type Pedaco = { dono: string; fita: string; n: number; em: number; segundos: number; iv: Uint8Array<ArrayBuffer>; dado: ArrayBuffer };
const DB = "nutri-gravacao", CAIXA = "pedacos", VALE = 7 * 864e5;
let cofre: { dono: string; chave: CryptoKey } | null = null;

async function comBanco<T>(modo: IDBTransactionMode, tarefa: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase>((ok, nao) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(CAIXA, { keyPath: ["fita", "n"] }); r.onsuccess = () => ok(r.result); r.onerror = () => nao(r.error); });
  try { return await new Promise<T | undefined>((ok, nao) => { const t = db.transaction(CAIXA, modo), r = tarefa(t.objectStore(CAIXA)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => nao(t.error); }); } finally { db.close(); }
}
const selo = (fita: string, n: number) => new TextEncoder().encode(`${cofre!.dono}|${fita}|${n}`);
const trava = (fita: string) => `gravacao:${fita}`;
export async function abrirFitas(dono: string, chave: string) {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) return;
  cofre = { dono, chave: await crypto.subtle.importKey("raw", Uint8Array.from(atob(chave), (c) => c.charCodeAt(0)), "AES-GCM", false, ["encrypt", "decrypt"]) };
}
async function guardar(fita: string, n: number, segundos: number, corpo: ArrayBuffer) {
  const c = cofre; if (!c) return;
  const iv = crypto.getRandomValues(new Uint8Array(12)), dado = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: selo(fita, n) }, c.chave, corpo);
  await comBanco("readwrite", (s) => s.put({ dono: c.dono, fita, n, em: Date.now(), segundos, iv, dado } satisfies Pedaco));
}
/** Uma gravação em curso. Falha ao copiar nunca interrompe a gravação de verdade. */
export function novaFita(capa: Omit<Capa, "tipo">) {
  const fita = crypto.randomUUID(); let n = 0, solta: () => void = () => undefined, fim = false, fila: Promise<unknown> = Promise.resolve();
  // Enquanto esta aba grava, outra aba não a oferece como perdida.
  void navigator.locks?.request(trava(fita), () => new Promise<void>((ok) => { solta = ok; if (fim) ok(); })).catch(() => undefined);
  const por = (segundos: number, corpo: () => Promise<ArrayBuffer>) => { const i = n++; fila = fila.then(async () => { if (!fim) await guardar(fita, i, segundos, await corpo()); }).catch(() => undefined); };
  return {
    pedaco(b: Blob, segundos: number) { if (!n) por(0, async () => new TextEncoder().encode(JSON.stringify({ ...capa, tipo: b.type.split(";")[0] || "audio/webm" } satisfies Capa)).buffer); por(segundos, () => b.arrayBuffer()); },
    acabar() { fim = true; solta(); void fila.then(() => apagarFita(fita)); },
  };
}
export const apagarFita = (fita: string) => comBanco("readwrite", (s) => void s.delete(IDBKeyRange.bound([fita, 0], [fita, Infinity]))).catch(() => undefined);
/** Gravações que ficaram no aparelho porque a aba fechou, o navegador caiu ou a luz acabou. */
export async function sobras(): Promise<Sobra[]> {
  const c = cofre; if (!c) return [];
  const todos = ((await comBanco("readonly", (s) => s.getAll())) ?? []) as Pedaco[], vivas = new Set((await navigator.locks?.query())?.held?.map((l) => l.name)), r: Sobra[] = [];
  for (const fita of new Set(todos.map((p) => p.fita))) {
    if (vivas.has(trava(fita))) continue;
    const l = todos.filter((p) => p.fita === fita).sort((a, b) => a.n - b.n);
    if (Date.now() - l.at(-1)!.em > VALE) { await apagarFita(fita); continue; }
    if (l[0]!.dono !== c.dono || l[0]!.n !== 0) continue;
    try {
      const abertos: ArrayBuffer[] = [];
      // Um pedaço que falta no meio estraga o resto: vale até onde está inteiro.
      for (const [i, p] of l.entries()) { if (p.n !== i) break; abertos.push(await crypto.subtle.decrypt({ name: "AES-GCM", iv: p.iv, additionalData: selo(fita, p.n) }, c.chave, p.dado)); }
      const capa = JSON.parse(new TextDecoder().decode(abertos[0])) as Capa, segundos = l[abertos.length - 1]!.segundos;
      if (abertos.length > 1 && segundos > 0) r.push({ fita, capa, segundos, blob: new Blob(abertos.slice(1), { type: capa.tipo }) }); else await apagarFita(fita);
    } catch { await apagarFita(fita); }
  }
  return r;
}
