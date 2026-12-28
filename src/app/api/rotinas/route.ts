import { chaveCerta, darVolta } from "@/servidor/rotinas";
import { negar } from "@/servidor/rota";
export const maxDuration = 60;
/** Chamado pelo relógio da hospedagem, com CRON_SECRET. Sem a chave, a rota finge que não existe. */
export async function GET(r: Request) {
  if (!chaveCerta(r.headers.get("authorization"))) return negar(404, "Não encontrado.");
  const v = await darVolta();
  return Response.json(v, { status: v.falhas ? 500 : 200, headers: { "cache-control": "no-store" } });
}
