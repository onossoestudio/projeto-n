/**
 * Rascunhos guardados no aparelho. O texto fica cifrado, e a chave só chega a quem entrou na conta:
 * outra pessoa que use o mesmo computador não consegue ler. Some ao salvar, ao sair da conta e depois do prazo.
 */
export type Ponto = { chave: string; estado?: unknown };
export type Rascunho<T = unknown> = { valor: T; caminho: string; titulo: string; ponto: Ponto | null; /** Ficou no meio: a pessoa não fechou nem saiu da tela. */ aberto: boolean; em: number; aba: string };
type Novo = Omit<Rascunho, "em" | "aba" | "aberto">;
type Cofre = { dono: string; chave: CryptoKey; vale: number };
const PREFIXO = "nutri-rascunho:", ESPERA = 250;
const ABA = globalThis.crypto?.randomUUID?.() ?? "";
let cofre: Cofre | null = null, fila: ((c: Cofre) => void)[] = [];
const montes = new Map<string, () => Novo | null>(), relogios = new Map<string, ReturnType<typeof setTimeout>>(), vez = new Map<string, number>();

/** Nome curto e sem conteúdo legível para o lugar do rascunho. */
export function resumir(t: string) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36) + (a >>> 0).toString(36);
}
const paraTexto = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const paraBytes = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const lugar = (c: Cofre, nome: string) => `${PREFIXO}${c.dono}:${nome}`;
const chaves = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO)); } catch { return []; } };
const tirar = (k: string) => { try { localStorage.removeItem(k); } catch { /* sem acesso ao armazenamento */ } };

/** Liga o cofre de quem está na tela. Sem isso, nada é guardado nem lido. */
export async function ligarCofre(dono: string, chave: string, dias = 7) {
  const agora = Date.now();
  for (const k of chaves()) if (!(Number(localStorage.getItem(k)?.split(".")[0]) > agora)) tirar(k);
  if (!globalThis.crypto?.subtle) return;
  const c = { dono, vale: dias * 864e5, chave: await crypto.subtle.importKey("raw", paraBytes(chave), "AES-GCM", false, ["encrypt", "decrypt"]) };
  cofre = c; for (const f of fila.splice(0)) f(c);
  // Enquanto esta aba viver, o que ela guarda não aparece como "parado" nas outras.
  void globalThis.navigator?.locks?.request(`${PREFIXO}${ABA}`, () => new Promise<void>(() => undefined)).catch(() => undefined);
}
export const desligarCofre = () => { gravarJa(); cofre = null; };
const pronto = () => new Promise<Cofre>((ok) => (cofre ? ok(cofre) : fila.push(ok)));

async function gravar(nome: string, aberto: boolean) {
  clearTimeout(relogios.get(nome)); relogios.delete(nome);
  const c = cofre, novo = montes.get(nome)?.(); if (!c) return;
  const n = (vez.get(nome) ?? 0) + 1, k = lugar(c, nome); vez.set(nome, n);
  if (!novo) return tirar(k);
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12)), corpo = new TextEncoder().encode(JSON.stringify({ ...novo, aberto, em: Date.now(), aba: ABA } satisfies Rascunho));
    const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(k) }, c.chave, corpo)), junto = new Uint8Array(12 + cifrado.length);
    junto.set(iv); junto.set(cifrado, 12);
    // Uma gravação mais nova, ou o apagar, vale mais do que esta.
    if (vez.get(nome) === n) localStorage.setItem(k, `${Date.now() + c.vale}.${paraTexto(junto)}`);
  } catch { /* sem espaço ou sem acesso: segue só na tela */ }
}
/** Guarda daqui a pouco. O conteúdo é lido na hora de gravar; vazio apaga. */
export function guardar(nome: string, montar: () => Novo | null) {
  montes.set(nome, montar); clearTimeout(relogios.get(nome));
  relogios.set(nome, setTimeout(() => void gravar(nome, true), ESPERA));
}
export function gravarJa() { for (const nome of [...relogios.keys()]) void gravar(nome, true); }
/** A pessoa fechou a janela ou saiu da tela: o texto fica, mas nada reabre sozinho. */
export function encostar(nome: string) { if (montes.has(nome)) { void gravar(nome, false); montes.delete(nome); } }
export function apagar(nome: string) {
  clearTimeout(relogios.get(nome)); relogios.delete(nome); montes.delete(nome); vez.set(nome, (vez.get(nome) ?? 0) + 1);
  if (cofre) tirar(lugar(cofre, nome));
}
async function abrir(c: Cofre, k: string): Promise<Rascunho | null> {
  const [ate, corpo] = (localStorage.getItem(k) ?? "").split("."); if (!corpo) return null;
  try {
    if (!(Number(ate) > Date.now())) throw new Error("vencido");
    const b = paraBytes(corpo);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12), additionalData: new TextEncoder().encode(k) }, c.chave, b.subarray(12)))) as Rascunho;
  } catch { tirar(k); return null; }
}
const vivas = async () => new Set(((await globalThis.navigator?.locks?.query().catch(() => null))?.held ?? []).map((l) => l.name?.slice(PREFIXO.length)));
/** Lê o que ficou guardado. O que outra aba aberta está escrevendo é dela, e não volta aqui. */
export async function ler<T>(nome: string): Promise<Rascunho<T> | null> {
  const c = await pronto(); let r: Rascunho | null = null;
  try { r = await abrir(c, lugar(c, nome)); } catch { return null; }
  return r && (r.aba === ABA || !(await vivas()).has(r.aba)) ? (r as Rascunho<T>) : null;
}
/** O que ficou no meio, do mais novo para o mais antigo. */
export async function parados(): Promise<(Rascunho & { nome: string })[]> {
  const c = await pronto(), v = await vivas(), l: (Rascunho & { nome: string })[] = [];
  for (const k of chaves().filter((x) => x.startsWith(lugar(c, "")))) { const r = await abrir(c, k); if (r?.aberto && r.aba !== ABA && !v.has(r.aba)) l.push({ ...r, nome: k.slice(lugar(c, "").length) }); }
  return l.sort((a, b) => b.em - a.em);
}
/** Ao sair da conta: nada desta pessoa fica no aparelho. */
export function esquecerTudo() {
  const c = cofre; for (const n of [...montes.keys()]) apagar(n);
  if (c) for (const k of chaves()) if (k.startsWith(lugar(c, ""))) tirar(k);
  cofre = null;
}
if (typeof document !== "undefined") { addEventListener("pagehide", gravarJa); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") gravarJa(); }); }
