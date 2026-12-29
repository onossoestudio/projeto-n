import "server-only";
import { assinaturaCerta } from "./avisos-de-fora";

/**
 * Ponto único do WhatsApp, pela Cloud API da Meta. Liga só com tudo preenchido: sem o segredo dos avisos, o pedido de SAIR não chegaria.
 * Fora de uma conversa aberta, a Meta só aceita modelo aprovado. O texto do modelo está em 13-ligar-depois.md.
 */
const VARIAVEIS = ["WHATSAPP_CHAVE", "WHATSAPP_NUMERO_ID", "WHATSAPP_MODELO", "WHATSAPP_SEGREDO", "WHATSAPP_VERIFICACAO"] as const;
const VERSAO = "v26.0";
export const whatsappLigado = () => VARIAVEIS.every((v) => process.env[v]);
/** repetir: o WhatsApp respondeu que não aceitou por um motivo passageiro. Sem resposta, não dá para saber se saiu. */
export class FalhaWhatsapp extends Error { constructor(readonly repetir: boolean) { super("whatsapp_falhou"); } }

export async function enviarModelo(para: string, valores: string[]): Promise<string> {
  const { WHATSAPP_CHAVE, WHATSAPP_NUMERO_ID, WHATSAPP_MODELO } = process.env;
  const r = await fetch(`https://graph.facebook.com/${VERSAO}/${encodeURIComponent(WHATSAPP_NUMERO_ID!)}/messages`, { method: "POST", signal: AbortSignal.timeout(15_000), cache: "no-store", redirect: "error",
    headers: { authorization: `Bearer ${WHATSAPP_CHAVE}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: para, type: "template",
      template: { name: WHATSAPP_MODELO, language: { code: "pt_BR" }, components: [{ type: "body", parameters: valores.map((text) => ({ type: "text", text })) }] } }) }).catch(() => { throw new FalhaWhatsapp(false); });
  if (!r.ok) { console.error("falha no WhatsApp", r.status); throw new FalhaWhatsapp(r.status === 429 || r.status >= 500); }
  const externo = ((await r.json().catch(() => null)) as { messages?: { id?: string }[] } | null)?.messages?.[0]?.id;
  if (!externo) throw new FalhaWhatsapp(false);
  return externo;
}
export const avisoDaMeta = (corpo: string, cabecalho: string | null) => assinaturaCerta(process.env.WHATSAPP_SEGREDO, corpo, /^sha256=(.+)$/.exec(cabecalho ?? "")?.[1]);

export type Evento = { que: "situacao"; externo: string; situacao: string } | { que: "resposta"; de: string | null; contexto: string | null; acao: "confirmar" | "sair" };
const limpo = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L} ]/gu, "").trim().toLowerCase();
/** Só a resposta inteira vale. "Sim, mas queria mudar o horário" não confirma nada: a conversa é com o consultório. */
export function acaoDe(texto: string): "confirmar" | "sair" | null {
  const t = limpo(texto);
  return ["sim", "confirmar", "confirmo", "confirmado"].includes(t) ? "confirmar" : ["sair", "parar", "pare", "cancelar avisos", "stop"].includes(t) ? "sair" : null;
}
type Aviso = { entry?: { changes?: { field?: string; value?: { metadata?: { phone_number_id?: string }; statuses?: { id?: string; status?: string }[]; messages?: { from?: string; type?: string; text?: { body?: string }; button?: { text?: string }; context?: { id?: string } }[] } }[] }[] };
/** O texto que não é resposta conhecida é descartado aqui: conversa de paciente não fica guardada no app. */
export function eventosDe(corpo: unknown): Evento[] {
  const saida: Evento[] = [];
  for (const e of (corpo as Aviso | null)?.entry ?? []) for (const c of e.changes ?? []) {
    if (c.field !== "messages" || c.value?.metadata?.phone_number_id !== process.env.WHATSAPP_NUMERO_ID) continue;
    for (const s of c.value?.statuses ?? []) if (typeof s.id === "string" && typeof s.status === "string") saida.push({ que: "situacao", externo: s.id, situacao: s.status });
    for (const m of c.value?.messages ?? []) {
      const texto = m.type === "text" ? m.text?.body : m.type === "button" ? m.button?.text : null, acao = typeof texto === "string" ? acaoDe(texto) : null;
      if (acao) saida.push({ que: "resposta", de: m.from ?? null, contexto: m.context?.id ?? null, acao });
    }
  }
  return saida;
}
