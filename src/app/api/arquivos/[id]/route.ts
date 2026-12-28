import { z } from "zod";
import { entregar } from "@/servidor/arquivos";
import { comPedido, negar } from "@/servidor/rota";
export async function GET(r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return negar(404, "Não encontrado.");
  const a = await comPedido(async (tx) => (await tx.query<{ chave: string; mime: string; nome: string; tamanho: number }>("select chave, mime, nome, tamanho from app.arquivo where id = $1", [id])).rows[0]);
  return a ? entregar(r, a) : negar(404, "Não encontrado.");
}
