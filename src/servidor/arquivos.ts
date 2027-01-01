import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { Consultavel } from "@/db/conexao";

export type Faixa = { de: number; ate: number };
/** Onde os arquivos ficam. No computador, uma pasta fora do site. Publicado, um depósito privado. */
interface Deposito {
  guardar(chave: string, dados: Uint8Array, mime: string): Promise<void>;
  ler(chave: string): Promise<Uint8Array>;
  /** Entrega aos poucos: a hospedagem limita a 4,5 MB a resposta que sai de uma vez. */
  abrir(chave: string, faixa?: Faixa): Promise<ReadableStream>;
  /** Nunca lança erro: o registro já saiu do banco e não volta. Falso quando o arquivo resistiu a três tentativas. */
  apagar(chave: string): Promise<boolean>;
}
const PASTA = join(process.cwd(), ".dados/arquivos");
const CHAVE = /^[0-9a-f-]{36}$/;
const caminho = (c: string) => { if (!CHAVE.test(c)) throw new Error("chave inválida"); return join(PASTA, c); };
const local: Deposito = {
  async guardar(c, d) { await mkdir(PASTA, { recursive: true, mode: 0o700 }); await writeFile(caminho(c), d, { mode: 0o600, flag: "wx" }); },
  ler: (c) => readFile(caminho(c)),
  abrir: async (c, f) => Readable.toWeb(createReadStream(caminho(c), f && { start: f.de, end: f.ate })) as ReadableStream,
  apagar: (c) => unlink(caminho(c)).then(() => true, () => true),
};
function supabase(url: string, chaveServico: string): Deposito {
  const alvo = (c: string) => { if (!CHAVE.test(c)) throw new Error("chave inválida"); return `${url}/storage/v1/object/arquivos/${c}`; };
  const cab = { authorization: `Bearer ${chaveServico}`, apikey: chaveServico };
  const ok = async (r: Response) => { if (!r.ok) throw new Error(`depósito ${r.status}`); return r; };
  return {
    async guardar(c, d, mime) { await ok(await fetch(alvo(c), { method: "POST", headers: { ...cab, "content-type": mime }, body: d as BodyInit })); },
    async ler(c) { return new Uint8Array(await (await ok(await fetch(alvo(c), { headers: cab, cache: "no-store" }))).arrayBuffer()); },
    async abrir(c, f) { return (await ok(await fetch(alvo(c), { headers: { ...cab, ...(f ? { range: `bytes=${f.de}-${f.ate}` } : {}) }, cache: "no-store" }))).body!; },
    async apagar(c) {
      for (let i = 0; i < 3; i++) {
        if (i) await new Promise((r) => setTimeout(r, 500 * i));
        const r = await fetch(alvo(c), { method: "DELETE", headers: cab, signal: AbortSignal.timeout(10_000) }).catch(() => null);
        // Arquivo que já não existe conta como apagado. O depósito usa 400 para isso e também para acesso negado: quem diz é o corpo.
        if (r && (r.ok || r.status === 404 || String(((await r.json().catch(() => null)) as { statusCode?: unknown } | null)?.statusCode) === "404")) return true;
      }
      console.error("arquivo apagado do banco ficou no depósito"); return false;
    },
  };
}
/** Apaga vários, dez por vez. Devolve quantos ficaram. */
export async function apagarTodos(chaves: string[]) {
  let ficaram = 0;
  for (let i = 0; i < chaves.length; i += 10) ficaram += (await Promise.all(chaves.slice(i, i + 10).map((c) => deposito().apagar(c)))).filter((x) => !x).length;
  return ficaram;
}
export function deposito(): Deposito {
  const { DEPOSITO_URL, DEPOSITO_CHAVE, VERCEL } = process.env;
  if (DEPOSITO_URL && DEPOSITO_CHAVE) return supabase(DEPOSITO_URL, DEPOSITO_CHAVE);
  if (VERCEL) throw new Error("DEPOSITO_URL não configurado");
  return local;
}
/** O tipo vem dos primeiros bytes, não do nome nem do que o navegador diz. */
export function tipoReal(b: Uint8Array): string | null {
  const t = (i: number, s: string) => [...s].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && t(1, "PNG")) return "image/png";
  if (t(0, "RIFF") && t(8, "WEBP")) return "image/webp";
  if (t(0, "RIFF") && t(8, "WAVE")) return "audio/wav";
  if (t(0, "%PDF-")) return "application/pdf";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "audio/webm";
  if (t(4, "ftyp")) return "audio/mp4";
  if (t(0, "OggS")) return "audio/ogg";
  if (t(0, "ID3") || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0)) return "audio/mpeg";
  return null;
}

/** Tira da foto os dados escondidos (local, aparelho), caso o navegador não a tenha redesenhado. */
export function semDadosEscondidos(b: Uint8Array): Uint8Array {
  const tipo = tipoReal(b);
  if (tipo === "image/png" || tipo === "image/webp") return semBlocos(b, tipo === "image/png");
  if (b[0] !== 0xff || b[1] !== 0xd8) return b;
  const partes = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const m = b[i + 1]!, n = 2 + b[i + 2]! * 256 + b[i + 3]!;
    if (!(m >= 0xe1 && m <= 0xef) && m !== 0xfe) partes.push(b.subarray(i, i + n));
    i += n;
  }
  return Buffer.concat([...partes, b.subarray(i)]);
}

/** PNG e WebP são uma fila de blocos com nome. Saem os de texto, data e localização. Arquivo torto volta como veio. */
function semBlocos(b: Uint8Array, png: boolean): Uint8Array {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), partes = [b.slice(0, png ? 8 : 12)]; let i = png ? 8 : 12;
  while (i + (png ? 12 : 8) <= b.length) {
    const n = v.getUint32(png ? i : i + 4, !png), fim = i + (png ? 12 + n : 8 + n + (n % 2)), nome = String.fromCharCode(...b.subarray(png ? i + 4 : i, png ? i + 8 : i + 4));
    if (fim > b.length) return b;
    if (!["tEXt", "zTXt", "iTXt", "eXIf", "tIME", "EXIF", "XMP "].includes(nome)) {
      const parte = b.slice(i, fim);
      if (nome === "VP8X") parte[8]! &= ~0x0c; // o cabeçalho deixa de anunciar o que saiu
      partes.push(parte);
    }
    i = fim;
  }
  const saida = Buffer.concat(partes);
  if (!png) saida.writeUInt32LE(saida.length - 8, 4);
  return saida;
}

export const MB = 1024 * 1024;
/** Cada pedaço cabe no limite de 4,5 MB por pedido da hospedagem. */
export const PEDACO = 4 * MB;
const DOC = /^(image\/|application\/pdf)/, IMG = /^image\//;
export const LIMITES: Record<string, { mb: number; tipos: RegExp }> = {
  anexo: { mb: 15, tipos: DOC }, exame: { mb: 15, tipos: DOC }, laudo: { mb: 15, tipos: DOC }, material: { mb: 15, tipos: DOC },
  foto_avaliacao: { mb: 10, tipos: IMG }, foto_refeicao: { mb: 10, tipos: IMG }, rotulo: { mb: 10, tipos: IMG }, marca: { mb: 2, tipos: /^image\/(png|jpeg)/ },
  audio: { mb: 40, tipos: /^audio\// }, documento_assinado: { mb: 15, tipos: /^application\/pdf$/ }, comprovante: { mb: 15, tipos: DOC },
};
export const nomeLimpo = (n: string) => n.replace(/[\p{C}/\\]/gu, " ").trim().slice(0, 160) || "arquivo";
export type Ficha = { categoria: string; paciente: string | null; avaliacao: string | null; nome: string };
/** Confere tamanho e tipo pelo conteúdo. Devolve o tipo, ou o motivo da recusa. */
export function conferir(categoria: string, b: Uint8Array): { mime: string } | { status: number; erro: string } {
  const lim = LIMITES[categoria]!, mime = tipoReal(b);
  if (b.length > lim.mb * MB) return { status: 413, erro: `O arquivo passa de ${lim.mb} MB.` };
  // Toda assinatura digital em PDF declara, fora de compressão, quais bytes ela protege. Aqui só se confere que existe: a validade quem diz é o validador oficial.
  if (categoria === "documento_assinado" && mime === "application/pdf" && !Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes("/ByteRange")) return { status: 415, erro: "Este PDF não tem assinatura digital. Assine com o certificado e envie o arquivo que o assinador devolveu." };
  return mime && lim.tipos.test(mime) ? { mime } : { status: 415, erro: "Este tipo de arquivo não é aceito aqui." };
}
export async function guardarArquivo(tx: Consultavel, q: { consultorioId: string; usuarioId: string }, f: Ficha, bytes: Uint8Array, mime: string) {
  const chave = randomUUID();
  const { rows } = await tx.query<{ id: string }>("insert into app.arquivo (consultorio_id, criado_por, paciente_id, categoria, nome, mime, tamanho, chave, avaliacao_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
    [q.consultorioId, q.usuarioId, f.paciente, f.categoria, f.nome, mime, bytes.length, chave, f.avaliacao]);
  await deposito().guardar(chave, bytes, mime); // falhou aqui, a linha também é desfeita
  return rows[0]!.id;
}
/** Entrega o arquivo aos poucos e aceita pedido de trecho, que o tocador de áudio do iPhone exige. */
export async function entregar(r: Request, a: { chave: string; mime: string; nome: string; tamanho: number }) {
  const p = /^bytes=(\d*)-(\d*)$/.exec(r.headers.get("range") ?? ""), fim = a.tamanho - 1;
  let faixa: Faixa | undefined;
  if (p && (p[1] || p[2])) {
    const de = p[1] ? Number(p[1]) : Math.max(0, a.tamanho - Number(p[2])), ate = p[1] && p[2] ? Math.min(fim, Number(p[2])) : fim;
    if (de > ate) return new Response(null, { status: 416, headers: { "content-range": `bytes */${a.tamanho}` } });
    faixa = { de, ate };
  }
  return new Response(await deposito().abrir(a.chave, faixa), { status: faixa ? 206 : 200, headers: {
    "content-type": a.mime, "content-length": String(faixa ? faixa.ate - faixa.de + 1 : a.tamanho), "accept-ranges": "bytes", ...(faixa ? { "content-range": `bytes ${faixa.de}-${faixa.ate}/${a.tamanho}` } : {}),
    "content-disposition": `${/^(image|audio)/.test(a.mime) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
    "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, no-store",
  } });
}
