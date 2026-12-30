import "server-only";
import { comoUsuario, type Consultavel } from "@/db/conexao";
import { headers } from "next/headers";
import { banco } from "./banco";
import { login } from "./login";
import { dispensada, type Funcao } from "./contexto";

export const negar = (status: number, erro: string) => Response.json({ erro }, { status, headers: { "cache-control": "no-store" } });
/** Pedidos que mudam algo só valem quando saem do próprio app. */
export const mesmaOrigem = (r: Request) => { const o = r.headers.get("origin"); return !!o && o === new URL(process.env.APP_URL ?? "http://localhost:3100").origin; };
/** Mesma conferência das páginas, mas responde erro em vez de redirecionar. */
export async function quemPede() {
  const u = (await (await login()).api.getSession({ headers: await headers() }))?.user;
  if (!u || (!u.twoFactorEnabled && !(await dispensada(u.id)))) return null;
  const a = (await comoUsuario(await banco(), { usuarioId: u.id }, async (tx) => (await tx.query<{ consultorio_id: string; funcao: Funcao; restricoes: string[]; liberacoes: string[] }>("select * from app.meus_acessos()")).rows))[0];
  return a ? { usuarioId: u.id, consultorioId: a.consultorio_id, funcao: a.funcao, restricoes: a.restricoes, liberacoes: a.liberacoes } : null;
}
export async function comPedido<T>(tarefa: (tx: Consultavel, q: NonNullable<Awaited<ReturnType<typeof quemPede>>>) => Promise<T>): Promise<T | null> {
  const q = await quemPede();
  return q && comoUsuario(await banco(), q, (tx) => tarefa(tx, q));
}
