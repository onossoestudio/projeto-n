import { comoRotina } from "@/db/conexao";
import { corpoAte, segredoIgual } from "@/servidor/avisos-de-fora";
import { banco } from "@/servidor/banco";
import { negar } from "@/servidor/rota";
import { avisoDaMeta, eventosDe, whatsappLigado } from "@/servidor/whatsapp";
/** A Meta confirma o endereço uma vez, ao cadastrar. */
export function GET(r: Request) {
  const p = new URL(r.url).searchParams, desafio = p.get("hub.challenge") ?? "";
  if (!whatsappLigado() || p.get("hub.mode") !== "subscribe" || !segredoIgual(process.env.WHATSAPP_VERIFICACAO, p.get("hub.verify_token")) || !/^\w{1,100}$/.test(desafio)) return negar(404, "Não encontrado.");
  return new Response(desafio, { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
}
/** Entrega, falha e respostas SIM e SAIR. Só vale com a assinatura da Meta. */
export async function POST(r: Request) {
  if (!whatsappLigado()) return negar(404, "Não encontrado.");
  const texto = await corpoAte(r, 3_000_000);
  if (texto === null || !avisoDaMeta(texto, r.headers.get("x-hub-signature-256"))) return negar(401, "Assinatura inválida.");
  let corpo: unknown;
  try { corpo = JSON.parse(texto); } catch { return negar(400, "Pedido inválido."); }
  try {
    const eventos = eventosDe(corpo), b = await banco();
    if (eventos.length) await comoRotina(b, async (tx) => {
      for (const e of eventos) if (e.que === "situacao") await tx.query("select app.rotina_whatsapp_situacao($1,$2)", [e.externo, e.situacao]); else await tx.query("select app.rotina_whatsapp_resposta($1,$2,$3)", [e.de, e.contexto, e.acao]);
    });
  } catch (e) { console.error("falha no aviso do WhatsApp", (e as { code?: string }).code ?? ""); return negar(500, "Tente de novo."); }
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
