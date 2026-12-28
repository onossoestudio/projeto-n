import { z } from "zod";

export const TIPOS_PERGUNTA = {
  longo: "Texto longo", texto: "Texto curto", sim_nao: "Sim ou não", unica: "Escolha única",
  multipla: "Múltipla escolha", escala: "Escala de 0 a 10", numero: "Número", titulo: "Título de seção",
} as const;
export const Pergunta = z.object({
  id: z.string().min(1).max(40),
  tipo: z.enum(Object.keys(TIPOS_PERGUNTA) as [keyof typeof TIPOS_PERGUNTA]),
  texto: z.string().max(600),
  opcoes: z.array(z.string().max(160)).max(30).optional(),
  obrigatoria: z.boolean().optional(),
});
export type Pergunta = z.infer<typeof Pergunta>;
export const Perguntas = z.array(Pergunta).max(120);
export const Respostas = z.record(z.string().max(40), z.union([z.string().max(10000), z.number(), z.array(z.string().max(160)).max(30), z.null()]));
export type Respostas = z.infer<typeof Respostas>;

export const vazia = (r: Respostas[string] | undefined) => r === undefined || r === null || r === "" || (Array.isArray(r) && !r.length);
/** O que ainda falta perguntar. Item sem resposta nunca é preenchido por suposição. */
export const faltando = (ps: Pergunta[], r: Respostas) => ps.filter((p) => p.tipo !== "titulo" && vazia(r[p.id]));
export const emTexto = (r: Respostas[string] | undefined) => (vazia(r) ? "Não respondido" : Array.isArray(r) ? r.join(", ") : String(r));
