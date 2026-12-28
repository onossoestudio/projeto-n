import { paraICS } from "@/nucleo/agenda";
import { codigoValido, dentroDoLimite, publico, resumo } from "@/servidor/publico";
/** Agenda para assinar no Google, Apple ou Outlook. O código no endereço é a única chave, por isso ele pode ser trocado. */
export async function GET(_: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const codigo = (await params).arquivo.replace(/\.ics$/, "");
  if (!codigoValido(codigo) || !(await dentroDoLimite("ics", 60))) return new Response("Não encontrado", { status: 404 });
  const l = await publico(async (tx) => (await tx.query<{ id: string; inicio: Date; fim: Date; titulo: string; situacao: string; atualizado: Date }>("select * from app.publico_agenda($1)", [resumo(codigo)])).rows);
  return new Response(paraICS("Consultas", l), { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, no-store" } });
}
