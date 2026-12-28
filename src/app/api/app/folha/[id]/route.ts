import { z } from "zod";
import { dataISO } from "@/comum";
import type { Folha, Marca } from "@/nucleo/folha";
import { deposito } from "@/servidor/arquivos";
import { paraPDF } from "@/servidor/folha";
import { entregue, inicio, pedidoPaciente } from "@/servidor/paciente";
import { negar } from "@/servidor/rota";
/** PDF do que foi entregue, como saiu. As fotos passam pela mesma regra da tela. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return negar(404, "Não encontrado.");
  const d = await pedidoPaciente(async (tx) => {
    const c = await entregue(tx, id); if (!c?.folha) return null;
    const m = (await tx.query<{ m: Marca & { logo: string | null; assinatura: string | null } }>("select app.pac_marca() m")).rows[0]!.m, fotos: Record<string, string> = {};
    for (const b of c.folha.blocos) if (b.t === "foto") { const a = (await tx.query<{ chave: string; mime: string }>("select * from app.pac_arquivo($1)", [b.arquivo])).rows[0]; if (a && a.mime !== "image/webp") fotos[b.arquivo] = a.chave; }
    return { folha: c.folha as Folha, m, fotos };
  }).catch(() => null);
  if (!d) return negar(404, "Não encontrado.");
  if (!(await inicio()).calorias) d.folha.blocos = d.folha.blocos.filter((b) => !(b.t === "nota" && /^Total aproximado do dia/.test(b.texto)));
  const ler = (c: string | null) => (c ? deposito().ler(c).catch(() => null) : null), fotos: Record<string, Uint8Array> = {};
  for (const [k, c] of Object.entries(d.fotos)) { const b = await ler(c); if (b) fotos[k] = b; }
  const b = await paraPDF(d.folha, d.m, { logo: await ler(d.m.logo), assinatura: d.folha.assinar ? await ler(d.m.assinatura) : null, fotos });
  return new Response(b as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(`${d.folha.titulo} ${dataISO(new Date())}.pdf`.replace(/[/\\]/g, " "))}`, "cache-control": "private, no-store" } });
}
