import { z } from "zod";
import { entregar } from "@/servidor/arquivos";
import { pedidoPaciente } from "@/servidor/paciente";
import { negar } from "@/servidor/rota";
export async function GET(r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return negar(404, "Não encontrado.");
  const a = await pedidoPaciente(async (tx) => (await tx.query<{ chave: string; mime: string; nome: string; tamanho: number }>("select * from app.pac_arquivo($1)", [id])).rows[0]).catch(() => null);
  return a ? entregar(r, a) : negar(404, "Não encontrado.");
}
