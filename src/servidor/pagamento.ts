import "server-only";
import { assinaturaCerta } from "./avisos-de-fora";

/**
 * Ponto único do pagamento online: cartão e Pix com baixa automática, na página do Mercado Pago. Nenhum dado de cartão passa pelo app.
 * Trocar de fornecedor é trocar este arquivo: o resto do app só conhece criarPagina, avisoValido e consultar.
 */
export const pagamentoLigado = () => !!(process.env.PAGAMENTO_CHAVE && process.env.PAGAMENTO_SEGREDO);
const API = "https://api.mercadopago.com";
const cab = () => ({ authorization: `Bearer ${process.env.PAGAMENTO_CHAVE}`, "content-type": "application/json" });
const enderecoCerto = (u: unknown): u is string => { try { const x = new URL(String(u)); return x.protocol === "https:" && /(^|\.)mercadopago\.com(\.br)?$/.test(x.hostname); } catch { return false; } };

export async function criarPagina(c: { id: string; valor: number; expira: Date; titulo: string; parcelas: number }): Promise<{ externo: string; url: string }> {
  const volta = `${process.env.APP_URL}/pagar/obrigado`;
  const r = await fetch(`${API}/checkout/preferences`, { method: "POST", headers: cab(), signal: AbortSignal.timeout(15_000), cache: "no-store", redirect: "error",
    body: JSON.stringify({ items: [{ id: "atendimento", title: c.titulo.slice(0, 120), quantity: 1, currency_id: "BRL", unit_price: c.valor }], external_reference: c.id,
      back_urls: { success: volta, pending: volta, failure: volta }, auto_return: "approved", payment_methods: { installments: Math.min(12, Math.max(1, c.parcelas)) }, expires: true, expiration_date_to: c.expira.toISOString().replace("Z", "+00:00") }) });
  if (!r.ok) { console.error("falha no pagamento", r.status); throw new Error("pagamento_falhou"); }
  const p = (await r.json()) as { id?: string; init_point?: string };
  if (!p.id || !enderecoCerto(p.init_point)) throw new Error("pagamento_falhou");
  return { externo: String(p.id), url: p.init_point };
}
/** Assinatura do aviso: HMAC de "id:...;request-id:...;ts:...;", como no kit oficial do Mercado Pago. */
export function avisoValido(idDoPagamento: string, pedido: string | null, cabecalho: string | null) {
  const p = Object.fromEntries((cabecalho ?? "").split(",").map((x) => x.split("=").map((y) => y.trim())).filter((x) => x.length === 2)) as Record<string, string>;
  return /^\d+$/.test(p.ts ?? "") && assinaturaCerta(process.env.PAGAMENTO_SEGREDO, `id:${idDoPagamento};${pedido ? `request-id:${pedido};` : ""}ts:${p.ts};`, p.v1);
}
export type Pago = { externo: string; cobranca: string; situacao: string; valor: number; devolvido: number; forma: string; dia: Date };
const FORMAS: Record<string, string> = { credit_card: "cartao", debit_card: "cartao", prepaid_card: "cartao", bank_transfer: "pix", ticket: "boleto" };
/** O aviso só diz que algo mudou. Valor e situação vêm sempre da consulta ao fornecedor. */
export async function consultar(idDoPagamento: string): Promise<Pago | null> {
  const r = await fetch(`${API}/v1/payments/${idDoPagamento}`, { headers: cab(), signal: AbortSignal.timeout(15_000), cache: "no-store", redirect: "error" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("pagamento_falhou");
  const p = (await r.json()) as { id?: number | string; status?: string; transaction_amount?: number; transaction_amount_refunded?: number; currency_id?: string; external_reference?: string; payment_type_id?: string; date_approved?: string | null; live_mode?: boolean };
  // Pagamento de teste não dá baixa em cobrança de verdade.
  if (p.live_mode !== true && process.env.PAGAMENTO_TESTE !== "1") return null;
  if (String(p.id) !== idDoPagamento || p.currency_id !== "BRL" || !p.status || typeof p.transaction_amount !== "number" || !/^[0-9a-f-]{36}$/.test(p.external_reference ?? "")) return null;
  const dia = new Date(p.date_approved ?? Date.now());
  return { externo: idDoPagamento, cobranca: p.external_reference!, situacao: p.status, valor: p.transaction_amount, devolvido: p.transaction_amount_refunded ?? 0, forma: FORMAS[p.payment_type_id ?? ""] ?? "outro", dia: Number.isNaN(dia.getTime()) ? new Date() : dia };
}
