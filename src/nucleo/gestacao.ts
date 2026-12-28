import { somarDias } from "@/comum";
export type Base = { base: "dum" | "ultrassom" | "dpp"; data_base: string; semanas: number | null; dias: number | null };
const entre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
/** Primeiro dia da gestação contado pela base escolhida. Termo em 280 dias. */
export const inicioGestacao = (g: Base) => (g.base === "dum" ? g.data_base : g.base === "dpp" ? somarDias(g.data_base, -280) : somarDias(g.data_base, -((g.semanas ?? 0) * 7 + (g.dias ?? 0))));
export function idadeGestacional(g: Base, dia: string) { const d = entre(inicioGestacao(g), dia); return { dias: d, semanas: Math.floor(d / 7), resto: ((d % 7) + 7) % 7, prevista: somarDias(inicioGestacao(g), 280) }; }

type Faixa = [number, number];
/** Ganho acumulado até a semana indicada. Adultas, gestação de um bebê. Kac e colaboradores, 2021, adotado na Caderneta da Gestante. */
const GANHO: { ate: number; nome: string; marcos: Record<13 | 27 | 40, Faixa> }[] = [
  { ate: 18.5, nome: "Baixo peso", marcos: { 13: [0.2, 1.2], 27: [5.6, 7.2], 40: [9.7, 12.2] } },
  { ate: 25, nome: "Peso adequado", marcos: { 13: [-1.8, 0.7], 27: [3.1, 6.3], 40: [8, 12] } },
  { ate: 30, nome: "Sobrepeso", marcos: { 13: [-1.6, -0.05], 27: [2.3, 3.7], 40: [7, 9] } },
  { ate: Infinity, nome: "Obesidade", marcos: { 13: [-1.6, -0.05], 27: [1.1, 2.7], 40: [5, 7.2] } },
];
export const REFERENCIA_GANHO = "Kac e colaboradores, Am J Clin Nutr, 2021. Referência adotada pelo Ministério da Saúde para adultas com gestação de um bebê";
export const faixasDeGanho = (imcAnterior: number) => GANHO.find((g) => imcAnterior < g.ate)!;
