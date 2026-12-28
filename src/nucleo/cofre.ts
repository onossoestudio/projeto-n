import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

/** AES-256-GCM. Formato: marca (4), número único (12), selo (16), conteúdo. Sem a chave, o arquivo não abre; mexido, também não. */
const MARCA = Buffer.from("PNC1");
export function chaveDe(texto: string | undefined) {
  const k = Buffer.from(texto ?? "", "base64");
  if (k.length !== 32) throw new Error("COPIA_CHAVE precisa ter 32 bytes em base64");
  return k;
}
export function fechar(chave: Buffer, conteudo: Uint8Array) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", chave, iv).setAAD(MARCA), corpo = Buffer.concat([c.update(gzipSync(conteudo)), c.final()]);
  return Buffer.concat([MARCA, iv, c.getAuthTag(), corpo]);
}
export function abrirCofre(chave: Buffer, b: Uint8Array) {
  const f = Buffer.from(b);
  if (!f.subarray(0, 4).equals(MARCA)) throw new Error("Este arquivo não é uma cópia do Projeto N.");
  const d = createDecipheriv("aes-256-gcm", chave, f.subarray(4, 16), { authTagLength: 16 }).setAAD(MARCA).setAuthTag(f.subarray(16, 32));
  return gunzipSync(Buffer.concat([d.update(f.subarray(32)), d.final()]));
}
