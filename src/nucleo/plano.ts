import { z } from "zod";
import { somar, type Totais, type Valores } from "./nutrientes";

const num = (min: number, max: number) => z.number().min(min).max(max);
const Ref = z.object({ tipo: z.enum(["alimento", "receita"]), id: z.uuid(), gramas: num(0, 5000), medida: z.string().max(80) });
export const Item = Ref.extend({ chave: z.string().max(40), subs: z.array(Ref.extend({ chave: z.string().max(40) })).max(20) });
export const Opcao = z.object({ id: z.string().max(40), nome: z.string().max(80), texto: z.string().max(4000), itens: z.array(Item).max(40), foto: z.uuid().nullable(), observacao: z.string().max(2000) });
export const Refeicao = z.object({ id: z.string().max(40), nome: z.string().max(80), hora: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/), opcoes: z.array(Opcao).min(1).max(10) });
export const Conteudo = z.object({ refeicoes: z.array(Refeicao).max(12), agua: num(0, 10000).nullable().default(null), observacoes: z.string().max(6000).default("") });
export const Meta = z.object({ kcal: num(300, 10000).nullable(), ptn: num(0, 800).nullable(), cho: num(0, 1500).nullable(), lip: num(0, 600).nullable(), peso: num(1, 400).nullable() });
export type Item = z.infer<typeof Item>; export type Opcao = z.infer<typeof Opcao>; export type Refeicao = z.infer<typeof Refeicao>;
export type Conteudo = z.infer<typeof Conteudo>; export type Meta = z.infer<typeof Meta>; export type Referencia = z.infer<typeof Ref>;

/** Alimento ou receita já com nutrientes por 100 g. */
export type Comida = { id: string; tipo: "alimento" | "receita"; nome: string; grupo: string | null; fonte: string; n: Valores; medidas: { nome: string; gramas: number }[]; /** Peso de uma porção, no caso de receita. */ porcao?: number; /** Nomes dos ingredientes da receita. */ dentro?: string[] };
export type Despensa = Record<string, Comida>;

const parte = (r: { id: string; gramas: number }, d: Despensa) => ({ n: d[r.id]?.n ?? {}, gramas: r.gramas });
export const totalOpcao = (o: Opcao, d: Despensa) => somar(o.itens.map((i) => parte(i, d)));
/** O dia usa a primeira opção de cada refeição. As outras são alternativas, não somam. */
export const totalDia = (c: Conteudo, d: Despensa): Totais => somar(c.refeicoes.flatMap((r) => r.opcoes[0]!.itens.map((i) => parte(i, d))));

export const CRITERIOS = { kcal: "mesma energia", ptn: "mesma proteína", cho: "mesmo carboidrato", lip: "mesma gordura" } as const;
export type Criterio = keyof typeof CRITERIOS;
/** Quanto servir do substituto para igualar o critério escolhido. */
export function gramasEquivalentes(de: Comida, gramas: number, para: Comida, c: Criterio): number | null {
  const a = de.n[c], b = para.n[c];
  return a === undefined || !b ? null : Math.round((a * gramas) / b);
}
/** Diferença de energia e macros em relação ao alimento principal. */
export function diferenca(de: Comida, g1: number, para: Comida, g2: number) {
  return (["kcal", "ptn", "cho", "lip"] as const).map((k) => ({ k, v: de.n[k] === undefined || para.n[k] === undefined ? null : (para.n[k] * g2 - de.n[k] * g1) / 100 }));
}
/** Nutrientes de 100 g de receita, a partir dos ingredientes crus somados. */
export function nutrientesDaReceita(ing: { id: string; gramas: number }[], d: Despensa): { n: Valores; peso: number } {
  const peso = ing.reduce((t, i) => t + i.gramas, 0), t = somar(ing.map((i) => parte(i, d))), n: Valores = {};
  // Se um ingrediente não tem o dado, a receita também não tem.
  if (peso) for (const [k, v] of Object.entries(t)) if (typeof v === "object" && v.semDado === 0) n[k as keyof Valores] = (v.valor / peso) * 100;
  return { n, peso };
}
/** O que impede ou merece aviso antes de aprovar e liberar. */
export function pendencias(c: Conteudo, d: Despensa): string[] {
  const p: string[] = [];
  if (!c.refeicoes.length) p.push("O plano não tem refeições.");
  for (const r of c.refeicoes) for (const [i, o] of r.opcoes.entries()) {
    const onde = `${r.nome || "Refeição sem nome"}${r.opcoes.length > 1 ? `, opção ${i + 1}` : ""}`;
    if (!o.itens.length && !o.texto.trim()) p.push(`${onde} está vazia.`);
    if (o.itens.some((x) => !x.gramas)) p.push(`${onde} tem item sem quantidade.`);
    if (o.itens.some((x) => !d[x.id])) p.push(`${onde} tem alimento que não está mais disponível.`);
  }
  return p;
}
/** Resumo do que mudou desde a última entrega, em frases curtas. */
export function mudancas(antes: Conteudo | null, agora: Conteudo): string {
  if (!antes) return "Primeira versão do plano.";
  const f: string[] = [], de = new Map(antes.refeicoes.map((r) => [r.id, r])), para = new Map(agora.refeicoes.map((r) => [r.id, r]));
  const novas = agora.refeicoes.filter((r) => !de.has(r.id)).map((r) => r.nome), fora = antes.refeicoes.filter((r) => !para.has(r.id)).map((r) => r.nome);
  const mudou = agora.refeicoes.filter((r) => { const a = de.get(r.id); return a && JSON.stringify(a) !== JSON.stringify(r); }).map((r) => r.nome);
  if (novas.length) f.push(`Entrou: ${novas.join(", ")}.`);
  if (fora.length) f.push(`Saiu: ${fora.join(", ")}.`);
  if (mudou.length) f.push(`Mudou: ${mudou.join(", ")}.`);
  if (antes.agua !== agora.agua) f.push("Mudou a meta de água.");
  if (antes.observacoes !== agora.observacoes) f.push("Mudaram as observações.");
  return (f.join(" ") || "Nada mudou no conteúdo.").slice(0, 1000);
}
/** Lista de compras: soma a primeira opção de cada refeição pelos dias em que o plano vale. */
export function compras(planos: { conteudo: Conteudo; dias: number }[], d: Despensa, ingredientes: Record<string, { id: string; gramas: number }[]>) {
  const m = new Map<string, number>(), por = (id: string, g: number) => m.set(id, (m.get(id) ?? 0) + g);
  for (const p of planos) for (const r of p.conteudo.refeicoes) for (const i of r.opcoes[0]!.itens) {
    const ing = i.tipo === "receita" ? ingredientes[i.id] : null;
    if (ing) { const peso = ing.reduce((t, x) => t + x.gramas, 0) || 1; for (const x of ing) por(x.id, (x.gramas / peso) * i.gramas * p.dias); }
    else por(i.id, i.gramas * p.dias);
  }
  const g = new Map<string, { nome: string; gramas: number }[]>();
  for (const [id, gramas] of m) { const c = d[id]; if (!c || !gramas) continue; const k = c.grupo ?? "Outros"; g.set(k, [...(g.get(k) ?? []), { nome: c.nome, gramas }]); }
  return [...g].sort(([a], [b]) => a.localeCompare(b, "pt")).map(([grupo, itens]) => ({ grupo, itens: itens.sort((a, b) => a.nome.localeCompare(b.nome, "pt")) }));
}
