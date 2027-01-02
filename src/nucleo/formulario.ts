import { z } from "zod";

export const TIPOS_PERGUNTA = {
  longo: "Texto longo", texto: "Texto curto", sim_nao: "Sim ou não", unica: "Escolha única",
  multipla: "Múltipla escolha", escala: "Escala de 0 a 10", humor: "Como se sentiu, em 5 rostos", numero: "Número", titulo: "Título de seção",
} as const;
export const HUMORES = ["Muito mal", "Mal", "Mais ou menos", "Bem", "Muito bem"] as const;
export const Pergunta = z.object({
  id: z.string().min(1).max(40),
  tipo: z.enum(Object.keys(TIPOS_PERGUNTA) as [keyof typeof TIPOS_PERGUNTA]),
  texto: z.string().max(600),
  opcoes: z.array(z.string().max(160)).max(30).optional(),
  obrigatoria: z.boolean().optional(),
  /** Número com medida: kg, km, passos. */
  unidade: z.string().trim().max(12).optional(),
  /** Só no monitoramento. Sem isto, a pergunta não entra na nota. */
  melhor: z.enum(["alto", "baixo"]).optional(),
  peso: z.number().int().min(1).max(5).optional(),
  /** Uma por opção da escolha única, de 0 (muito ruim) a 4 (muito bom). */
  notas: z.array(z.number().int().min(0).max(4).nullable()).max(30).optional(),
  /** Opções que pedem uma explicação de quem responde. */
  explicar: z.array(z.string().max(160)).max(30).optional(),
});
export type Pergunta = z.infer<typeof Pergunta>;
export const Perguntas = z.array(Pergunta).max(120);
export const Respostas = z.record(z.string().max(40), z.union([z.string().max(10000), z.number(), z.array(z.string().max(160)).max(30), z.null()]));
export type Respostas = z.infer<typeof Respostas>;

/** Onde fica a explicação de uma resposta. */
export const chaveExplicacao = (id: string) => `${id.slice(0, 36)}:exp`;
/** As alternativas de cada tipo de escolha. */
export const opcoesDe = (p: Pergunta): string[] => (p.tipo === "sim_nao" ? ["Sim", "Não"] : p.tipo === "escala" ? Array.from({ length: 11 }, (_, i) => String(i)) : p.tipo === "humor" ? [...HUMORES] : (p.opcoes ?? []));
export const pedeExplicacao = (p: Pergunta, r: Respostas[string] | undefined) => p.tipo === "unica" && !vazia(r) && !!p.explicar?.includes(String(r));
export const vazia = (r: Respostas[string] | undefined) => r === undefined || r === null || r === "" || (Array.isArray(r) && !r.length);
/** O que ainda falta perguntar. Item sem resposta nunca é preenchido por suposição. */
export const faltando = (ps: Pergunta[], r: Respostas) => ps.filter((p) => p.tipo !== "titulo" && vazia(r[p.id]));
export const emTexto = (r: Respostas[string] | undefined) => (vazia(r) ? "Não respondido" : Array.isArray(r) ? r.join(", ") : String(r));
/** A resposta como se lê: com a medida e com a explicação, quando houver. */
export const respostaEmTexto = (p: Pergunta, r: Respostas | null | undefined) => `${emTexto(r?.[p.id])}${p.unidade && !vazia(r?.[p.id]) ? ` ${p.unidade}` : ""}${vazia(r?.[chaveExplicacao(p.id)]) ? "" : `. ${String(r![chaveExplicacao(p.id)])}`}`;
