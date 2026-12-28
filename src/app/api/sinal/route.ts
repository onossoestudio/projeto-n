import { z } from "zod";
import { codigoValido, publico, resumo } from "@/servidor/publico";
import { servidoresChamada } from "@/servidor/retransmissao";
import { comPedido, mesmaOrigem, negar } from "@/servidor/rota";
const Pedido = z.object({ consulta: z.uuid().optional(), codigo: z.string().optional(), dados: z.record(z.string(), z.unknown()).nullable(), desde: z.number().int().min(0), servidores: z.boolean().optional() });
type L = { id: string; dados: unknown };
/** Só troca os dados que ligam os dois lados. Vídeo e áudio vão direto de um aparelho ao outro. */
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  const p = Pedido.safeParse(await r.json().catch(() => null));
  if (!p.success) return negar(400, "Pedido inválido.");
  const d = p.data, dados = d.dados && JSON.stringify(d.dados);
  if (dados && dados.length > 28000) return negar(413, "Pedido grande demais.");
  try {
    const l = d.consulta ? await comPedido(async (tx) => (await tx.query<L>("select id::text, dados from app.sinal_consultorio($1,$2,$3)", [d.consulta, dados, d.desde])).rows)
      : codigoValido(d.codigo) ? await publico(async (tx) => (await tx.query<L>("select id::text, dados from app.publico_sinal($1,$2,$3)", [resumo(d.codigo!), dados, d.desde])).rows) : null;
    if (!l) return negar(401, "Acesso encerrado.");
    // A senha da retransmissão só sai para quem já passou pela conferência da chamada, e só quando é pedida.
    return Response.json({ sinais: l.map((x) => ({ id: Number(x.id), dados: x.dados })), ...(d.servidores ? { servidores: await servidoresChamada() } : {}) }, { headers: { "cache-control": "no-store" } });
  } catch { return negar(403, "A chamada não está aberta."); }
}
