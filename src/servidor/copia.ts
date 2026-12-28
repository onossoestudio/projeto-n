import "server-only";
import { comoRotina, type Consultavel } from "@/db/conexao";
import { chaveDe, fechar } from "@/nucleo/cofre";
import { deposito } from "./arquivos";
import { banco } from "./banco";

/** Cópia semanal no Google Drive, cifrada antes de sair. O Google guarda, mas não consegue ler. */
const VARIAVEIS = ["COPIA_CHAVE", "GOOGLE_CLIENTE_ID", "GOOGLE_CLIENTE_SEGREDO", "GOOGLE_RENOVACAO"] as const;
export const copiaLigada = () => VARIAVEIS.every((v) => process.env[v]);
const PASTA = "Projeto N, cópia de segurança", GUARDAR = 8;
/** A hospedagem corta em 5 minutos. O que não couber vai na semana seguinte, e a volta conta como falha. */
const PRAZO = 220_000;
const rotina = async <T>(t: (tx: Consultavel) => Promise<T>) => comoRotina(await banco(), t);

export async function tirarCopia(tx: Consultavel) {
  const tabelas: Record<string, unknown[]> = {};
  for (const { tabela } of (await tx.query<{ tabela: string }>("select tabela from app.rotina_copia_tabelas()")).rows)
    tabelas[tabela] = (await tx.query<{ l: unknown[] }>("select app.rotina_copia($1) l", [tabela])).rows[0]!.l;
  return { versao: 1, criada: new Date().toISOString(), tabelas };
}

type Item = { id: string; name: string };
async function drive() {
  const p = await fetch("https://oauth2.googleapis.com/token", { method: "POST", signal: AbortSignal.timeout(20_000), cache: "no-store",
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENTE_ID!, client_secret: process.env.GOOGLE_CLIENTE_SEGREDO!, refresh_token: process.env.GOOGLE_RENOVACAO!, grant_type: "refresh_token" }) });
  if (!p.ok) throw new Error(`google_${p.status}`);
  const cab = { authorization: `Bearer ${((await p.json()) as { access_token: string }).access_token}` };
  const chamar = async (url: string, o: RequestInit = {}) => {
    const r = await fetch(url, { ...o, headers: { ...cab, ...(o.headers as Record<string, string>) }, signal: AbortSignal.timeout(60_000), cache: "no-store" });
    if (!r.ok) throw new Error(`drive_${r.status}`);
    return r;
  };
  const API = "https://www.googleapis.com/drive/v3/files", json = { "content-type": "application/json" };
  const listar = async (q: string) => {
    const l: Item[] = []; let pagina = "";
    do {
      const r = (await (await chamar(`${API}?${new URLSearchParams({ q: `${q} and trashed = false`, fields: "nextPageToken,files(id,name)", pageSize: "1000", orderBy: "name", ...(pagina && { pageToken: pagina }) })}`)).json()) as { files: Item[]; nextPageToken?: string };
      l.push(...r.files); pagina = r.nextPageToken ?? "";
    } while (pagina);
    return l;
  };
  // A permissão drive.file só enxerga o que esta rotina criou. Pelo identificador, a pasta pode mudar de nome e de lugar.
  const fixa = process.env.GOOGLE_PASTA || undefined;
  if (fixa) {
    const f = (await (await chamar(`${API}/${encodeURIComponent(fixa)}?fields=mimeType,trashed`)).json()) as { mimeType: string; trashed: boolean };
    if (f.trashed || f.mimeType !== "application/vnd.google-apps.folder") throw new Error("drive_pasta");
  }
  const pasta = fixa ?? (await listar(`name = '${PASTA}' and mimeType = 'application/vnd.google-apps.folder'`))[0]?.id
    ?? ((await (await chamar(API, { method: "POST", headers: json, body: JSON.stringify({ name: PASTA, mimeType: "application/vnd.google-apps.folder" }) })).json()) as Item).id;
  return {
    listar: () => listar(`'${pasta}' in parents`),
    async guardar(name: string, b: Buffer) {
      const r = await chamar("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable", { method: "POST", headers: { ...json, "x-upload-content-type": "application/octet-stream" }, body: JSON.stringify({ name, parents: [pasta] }) });
      const destino = new URL(r.headers.get("location") ?? "");
      if (destino.protocol !== "https:" || !destino.hostname.endsWith(".googleapis.com")) throw new Error("drive_destino");
      await chamar(destino.href, { method: "PUT", body: b as unknown as BodyInit });
    },
    async apagar(id: string) { await chamar(`${API}/${id}`, { method: "DELETE" }); },
  };
}

/** Um arquivo do banco por semana, os oito mais novos, e cada anexo uma vez só. Anexo apagado do app sai também do Drive. */
export async function copiar(): Promise<{ rodou: boolean; certo: boolean }> {
  if (!copiaLigada()) return { rodou: false, certo: false };
  if (!(await rotina((tx) => tx.query<{ ok: boolean }>("select app.rotina_comecar('copia', 600) ok"))).rows[0]!.ok) return { rodou: false, certo: true };
  let certo = false;
  try {
    const fim = Date.now() + PRAZO, chave = chaveDe(process.env.COPIA_CHAVE), copia = await rotina(tirarCopia), d = await drive();
    await d.guardar(`banco-${copia.criada.slice(0, 16).replace(":", "h")}.pnc`, fechar(chave, Buffer.from(JSON.stringify(copia))));
    const la = await d.listar(), bancos = la.filter((x) => x.name.startsWith("banco-")).sort((a, b) => b.name.localeCompare(a.name));
    for (const x of bancos.slice(GUARDAR)) await d.apagar(x.id);
    const vivos = new Set((copia.tabelas["app.arquivo"] as { chave: string }[]).map((a) => `arquivo-${a.chave}.pnc`)), tem = new Set(la.map((x) => x.name));
    for (const x of la) if (x.name.startsWith("arquivo-") && !vivos.has(x.name)) await d.apagar(x.id);
    let faltou = 0;
    for (const nome of vivos) {
      if (tem.has(nome)) continue;
      if (Date.now() > fim) { faltou++; continue; }
      const b = await deposito().ler(nome.slice(8, -4)).catch(() => null);
      if (b) await d.guardar(nome, fechar(chave, b)); else faltou++;
    }
    if (faltou) console.error("cópia incompleta, anexos de fora:", faltou);
    certo = !faltou;
  } catch (e) { console.error("falha na cópia", (e as Error).message.slice(0, 60)); }
  await rotina((tx) => tx.query("select app.rotina_terminar('copia', $1)", [certo]));
  return { rodou: true, certo };
}
