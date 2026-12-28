import "server-only";
import { join } from "node:path";
import { abrirLocal, abrirRemoto, type Banco } from "@/db/conexao";

const guarda = globalThis as unknown as { __banco?: Promise<Banco> };

export function banco(): Promise<Banco> {
  if (!guarda.__banco) {
    const url = process.env.BANCO_URL;
    if (!url && process.env.VERCEL) throw new Error("BANCO_URL não configurado");
    guarda.__banco = url ? Promise.resolve(abrirRemoto(url)) : abrirLocal(join(process.cwd(), ".dados/banco"));
    guarda.__banco.catch(() => (guarda.__banco = undefined));
  }
  return guarda.__banco;
}
