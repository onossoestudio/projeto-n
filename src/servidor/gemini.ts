import "server-only";
import { z } from "zod";
import type { Conteudo, Fala } from "./ia";

/** Motor do piloto. Os termos do Google proíbem prática clínica e, no plano gratuito, pessoas podem ler o que é enviado. Só dados fictícios. */
export const MODELO_GEMINI = "gemini-3.8-flash";
/** No plano gratuito o modelo principal fica sobrecarregado com frequência. Aí tenta o seguinte. */
const RESERVAS = ["gemini-3.7-flash", "gemini-3.5-flash-lite"];
/** O limite do pedido inteiro é 20 MB, e o arquivo cresce um terço ao virar texto. */
const TETO = 19 * 1024 * 1024;
const PAUSA = process.env.NODE_ENV === "test" ? 0 : 5000;
export type Resposta = { texto: string; entrada: number; saida: number; fim: "completo" | "recusado" | "cortado"; modelo: string };
export class FalhaGemini extends Error { constructor(readonly status: number) { super("falha_gemini"); } }

const parte = (b: Conteudo) => {
  if (b.type === "text") return { text: b.text };
  if ((b.type === "image" || b.type === "document") && b.source.type === "base64") return { inlineData: { mimeType: b.source.media_type, data: b.source.data } };
  throw new Error("conteudo_nao_aceito");
};
type Bruto = { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string }; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }; modelVersion?: string };
/** Quando o modelo está lotado, ele recusa ou fica mudo. Passada a espera, o seguinte entra na corrida e vale quem responder antes. */
export async function correr(fila: string[], chamar: (modelo: string, sinal: AbortSignal) => Promise<Response>, espera = 10_000, prazo = 200_000): Promise<{ r?: Response; usado: string }> {
  const limite = AbortSignal.timeout(prazo), correndo = new Map<string, AbortController>();
  let pior: { r?: Response; usado: string } = { usado: fila[0]! };
  return new Promise((resolver) => {
    let proximo = 0, vez: ReturnType<typeof setTimeout> | undefined, pronto = false;
    const acabar = (v: typeof pior) => { pronto = true; clearTimeout(vez); for (const [m, c] of correndo) if (m !== v.usado) c.abort(); resolver(v); };
    const entrar = () => {
      clearTimeout(vez);
      const m = fila[proximo++];
      if (pronto || m === undefined) return;
      const c = new AbortController(); correndo.set(m, c);
      vez = setTimeout(entrar, espera);
      const falhou = () => { correndo.delete(m); if (pronto) return; if (proximo < fila.length && !limite.aborted) entrar(); else if (!correndo.size) acabar(pior); };
      chamar(m, AbortSignal.any([limite, c.signal])).then((r) => {
        if (pronto) return;
        if (r.status === 503 || r.status === 429) { pior = { r, usado: m }; falhou(); } else acabar({ r, usado: m });
      }, falhou);
    };
    entrar();
  });
}
export async function perguntarGemini(p: { sistema: string; falas: Fala[]; esquema: z.ZodType; esforco: "low" | "medium" | "high"; max: number }): Promise<Resposta> {
  const corpo = JSON.stringify({
    systemInstruction: { parts: [{ text: p.sistema }] },
    contents: p.falas.map((f) => ({ role: f.role === "assistant" ? "model" : "user", parts: typeof f.content === "string" ? [{ text: f.content }] : f.content.map(parte) })),
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(p.esquema), maxOutputTokens: p.max, thinkingConfig: { thinkingLevel: p.esforco.toUpperCase() } },
  });
  if (corpo.length > TETO) throw new FalhaGemini(413);
  const volta = () => correr([MODELO_GEMINI, ...RESERVAS], (m, sinal) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
    // A chave vai no cabeçalho: no endereço, ela apareceria em registros.
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! }, body: corpo, signal: sinal, cache: "no-store" }), 10_000, 110_000);
  let { r, usado } = await volta();
  // Todos lotados: a fila do Google costuma andar em segundos. Uma nova volta, e só uma.
  if (r?.status === 503) { await new Promise((ok) => setTimeout(ok, PAUSA)); ({ r, usado } = await volta()); }
  if (!r) throw new FalhaGemini(0);
  if (!r.ok) throw new FalhaGemini(r.status);
  const j = (await r.json().catch(() => ({}))) as Bruto, c = j.candidates?.[0], u = j.usageMetadata, fim = c?.finishReason;
  return {
    texto: (c?.content?.parts ?? []).filter((x) => !x.thought).map((x) => x.text ?? "").join(""), entrada: u?.promptTokenCount ?? 0, saida: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0),
    fim: fim === "STOP" ? "completo" : j.promptFeedback?.blockReason || ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"].includes(fim ?? "") ? "recusado" : "cortado",
    modelo: (j.modelVersion ?? usado).slice(0, 60),
  };
}
