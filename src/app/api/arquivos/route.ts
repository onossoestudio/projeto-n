import { z } from "zod";
import { LIMITES, PEDACO, conferir, guardarArquivo, nomeLimpo } from "@/servidor/arquivos";
import { comPedido, mesmaOrigem, negar } from "@/servidor/rota";

const Dados = z.object({ categoria: z.enum(Object.keys(LIMITES) as [string]), paciente: z.uuid().nullable(), avaliacao: z.uuid().nullable() });
/** Arquivo de até 4 MB, de uma vez. Acima disso, api/arquivos/partes. */
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  if (Number(r.headers.get("content-length") ?? Infinity) > PEDACO + 20_000) return negar(413, "Arquivo grande demais.");
  const f = await r.formData().catch(() => null), arquivo = f?.get("arquivo");
  const d = Dados.safeParse({ categoria: f?.get("categoria"), paciente: f?.get("paciente") || null, avaliacao: f?.get("avaliacao") || null });
  if (!(arquivo instanceof File) || !d.success) return negar(400, "Escolha um arquivo.");
  const bytes = new Uint8Array(await arquivo.arrayBuffer()), c = conferir(d.data.categoria, bytes), nome = nomeLimpo(arquivo.name);
  if ("erro" in c) return negar(c.status, c.erro);
  try {
    const id = await comPedido((tx, q) => guardarArquivo(tx, q, { ...d.data, nome }, bytes, c.mime));
    return id ? Response.json({ id, nome, mime: c.mime }) : negar(401, "Entre de novo para continuar.");
  } catch (e) {
    console.error("falha ao guardar arquivo", (e as { code?: string }).code ?? "");
    return negar(403, "Não foi possível guardar o arquivo.");
  }
}
