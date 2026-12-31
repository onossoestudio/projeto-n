import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
/** Cifra um texto curto com chave derivada do segredo do servidor. O lugar entra na conta: copiada para outro consultório ou outra IA, a chave não abre. */
// "projeto-n" é o nome antigo do app e não pode mudar: ele entra na conta da chave, e as chaves de IA já guardadas deixariam de abrir.
const chave = (segredo: string) => { if (segredo.length < 32) throw new Error("segredo ausente ou curto"); return Buffer.from(hkdfSync("sha256", segredo, "projeto-n", "chave-de-ia-v1", 32)); };
export function guardarSegredo(segredo: string, lugar: string, texto: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", chave(segredo), iv).setAAD(Buffer.from(lugar)), corpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString("base64");
}
export function abrirSegredo(segredo: string, lugar: string, cifrado: string) {
  const b = Buffer.from(cifrado, "base64"), d = createDecipheriv("aes-256-gcm", chave(segredo), b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(lugar)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
/** Chave do rascunho no aparelho. Cada pessoa tem a sua, em cada consultório, e o nome do lugar não revela quem é. */
export function chaveDoRascunho(segredo: string, quem: string) {
  if (segredo.length < 32) throw new Error("segredo ausente ou curto");
  const b = Buffer.from(hkdfSync("sha256", segredo, "nutri-app", `rascunho-v1:${quem}`, 44));
  return { chave: b.subarray(0, 32).toString("base64"), dono: b.subarray(32).toString("base64url") };
}
