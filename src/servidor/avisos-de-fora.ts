import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
/** Confere quem mandou o aviso. A comparação leva sempre o mesmo tempo, para não dar pista da assinatura certa. */
export function assinaturaCerta(segredo: string | undefined, texto: string, recebida: string | null | undefined) {
  if (!segredo || !recebida || !/^[0-9a-f]{64}$/i.test(recebida)) return false;
  return timingSafeEqual(createHmac("sha256", segredo).update(texto).digest(), Buffer.from(recebida, "hex"));
}
export function segredoIgual(a: string | undefined, b: string | null) {
  const x = Buffer.from(a ?? ""), y = Buffer.from(b ?? "");
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}
/** Lê o corpo aos poucos e para no limite: quem não se identificou não pode encher a memória. */
export async function corpoAte(r: Request, max: number): Promise<string | null> {
  if (Number(r.headers.get("content-length") ?? 0) > max || !r.body) return null;
  const partes: Uint8Array[] = [], leitor = r.body.getReader(); let n = 0;
  for (let p = await leitor.read(); !p.done; p = await leitor.read()) { n += p.value.length; if (n > max) { await leitor.cancel(); return null; } partes.push(p.value); }
  return Buffer.concat(partes).toString("utf8");
}
