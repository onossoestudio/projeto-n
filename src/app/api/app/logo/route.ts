import { entregar } from "@/servidor/arquivos";
import { pedidoPaciente } from "@/servidor/paciente";
import { negar } from "@/servidor/rota";
export async function GET(r: Request) {
  const a = await pedidoPaciente(async (tx) => (await tx.query<{ chave: string; mime: string; nome: string; tamanho: number }>("select * from app.pac_logo()")).rows[0]).catch(() => null);
  return a ? entregar(r, a) : negar(404, "Não encontrado.");
}
