import { dataISO } from "@/comum";
import { comoRotina } from "@/db/conexao";
import { corpoAte } from "@/servidor/avisos-de-fora";
import { banco } from "@/servidor/banco";
import { avisoValido, consultar, pagamentoLigado } from "@/servidor/pagamento";
import { negar } from "@/servidor/rota";
const certo = () => Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
/** Aviso do fornecedor de que um pagamento mudou. Se algo falhar aqui, a resposta 500 faz ele avisar de novo. */
export async function POST(r: Request) {
  if (!pagamentoLigado()) return negar(404, "Não encontrado.");
  const p = new URL(r.url).searchParams, id = p.get("data.id") ?? "", texto = await corpoAte(r, 100_000);
  if (texto === null || !/^\d{1,30}$/.test(id) || !avisoValido(id, r.headers.get("x-request-id"), r.headers.get("x-signature"))) return negar(401, "Assinatura inválida.");
  let tipo = p.get("type");
  if (!tipo) try { tipo = (JSON.parse(texto) as { type?: string }).type ?? null; } catch { /* segue sem tipo */ }
  if (tipo !== "payment") return certo();
  try {
    const x = await consultar(id);
    if (x) await comoRotina(await banco(), (tx) => tx.query("select app.rotina_pagamento($1,$2,$3,$4,$5,$6,$7)", [x.externo, x.cobranca, x.situacao, x.valor, x.devolvido, x.forma, dataISO(x.dia)]));
  } catch (e) { console.error("falha no aviso de pagamento", (e as { code?: string }).code ?? ""); return negar(500, "Tente de novo."); }
  return certo();
}
