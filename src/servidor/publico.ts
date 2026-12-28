import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { comoPublico, type Consultavel } from "@/db/conexao";
import { banco } from "./banco";
export const novoCodigo = () => randomBytes(24).toString("base64url");
export const resumo = (c: string) => createHash("sha256").update(c).digest("hex");
export const codigoValido = (c: unknown): c is string => typeof c === "string" && /^[\w-]{32,43}$/.test(c);
export async function publico<T>(tarefa: (tx: Consultavel) => Promise<T>): Promise<T> { return comoPublico(await banco(), tarefa); }
/** Limite por hora e por visitante. Guarda só o resumo do endereço de rede, com segredo. */
export async function dentroDoLimite(acao: string, max: number) {
  const h = await headers(), ip = (process.env.VERCEL ? h.get("x-real-ip") : null) ?? "local";
  const chave = `${acao}:${createHash("sha256").update(`${process.env.BETTER_AUTH_SECRET}:${ip}`).digest("hex").slice(0, 32)}`;
  return publico(async (tx) => (await tx.query<{ ok: boolean }>("select app.publico_limite($1, $2) ok", [chave, max])).rows[0]!.ok);
}
