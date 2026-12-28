import { copiar } from "@/servidor/copia";
import { chaveCerta } from "@/servidor/rotinas";
import { negar } from "@/servidor/rota";
export const maxDuration = 300;
/** Cópia de segurança semanal, chamada pelo relógio da hospedagem. Sem a chave, a rota finge que não existe. */
export async function GET(r: Request) {
  if (!chaveCerta(r.headers.get("authorization"))) return negar(404, "Não encontrado.");
  const v = await copiar();
  return Response.json(v, { status: v.rodou && !v.certo ? 500 : 200, headers: { "cache-control": "no-store" } });
}
