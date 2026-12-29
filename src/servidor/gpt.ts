import "server-only";
import { z } from "zod";
import type { Resposta } from "./gemini";
import type { Conteudo, Fala } from "./ia";
/** O modelo que a OpenAI indica para o dia a dia. Conferido em dezembro de 2026. */
export const MODELO_GPT = "gpt-6.2-sol";
export class FalhaGPT extends Error { constructor(readonly status: number, readonly codigo = "") { super("falha_gpt"); } }
const parte = (b: Conteudo) => {
  if (b.type === "text") return { type: "input_text", text: b.text };
  if (b.type === "image" && b.source.type === "base64") return { type: "input_image", image_url: `data:${b.source.media_type};base64,${b.source.data}`, detail: "high" };
  if (b.type === "document" && b.source.type === "base64") return { type: "input_file", filename: "arquivo.pdf", file_data: `data:${b.source.media_type};base64,${b.source.data}` };
  throw new Error("conteudo_nao_aceito");
};
type Bruto = { status?: string; model?: string; output?: { type: string; content?: { type: string; text?: string }[] }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { code?: string } | null };
export async function perguntarGPT(p: { chave: string; sistema: string; falas: Fala[]; esquema: z.ZodType; esforco: "low" | "medium" | "high"; max: number }): Promise<Resposta> {
  const { $schema: _, ...schema } = z.toJSONSchema(p.esquema) as Record<string, unknown>;
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${p.chave}` }, cache: "no-store", signal: AbortSignal.timeout(200_000),
    // store: false: a OpenAI não guarda a resposta para consulta depois.
    body: JSON.stringify({ model: MODELO_GPT, store: false, instructions: p.sistema, max_output_tokens: p.max, reasoning: { effort: p.esforco },
      input: p.falas.map((f) => ({ role: f.role, content: typeof f.content === "string" ? f.content
        // Resposta anterior do assistente só volta como texto.
        : f.role === "assistant" ? f.content.map((b) => (b.type === "text" ? b.text : "")).join("\n") : f.content.map(parte) })),
      text: { format: { type: "json_schema", name: "resposta", strict: true, schema } } }),
  }).catch(() => { throw new FalhaGPT(0); });
  const j = (await r.json().catch(() => ({}))) as Bruto;
  if (!r.ok) throw new FalhaGPT(r.status, j.error?.code ?? "");
  const partes = (j.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? []);
  return { texto: partes.filter((x) => x.type === "output_text").map((x) => x.text ?? "").join(""), entrada: j.usage?.input_tokens ?? 0, saida: j.usage?.output_tokens ?? 0,
    fim: partes.some((x) => x.type === "refusal") ? "recusado" : j.status === "completed" ? "completo" : "cortado", modelo: (j.model ?? MODELO_GPT).slice(0, 60) };
}
