/** Nutrientes que a tabela traz, com nome e unidade. */
export const NUTRIENTES = {
  kcal: ["Energia", "kcal"], ptn: ["Proteína", "g"], cho: ["Carboidrato", "g"], lip: ["Gordura", "g"], fib: ["Fibra", "g"], col: ["Colesterol", "mg"],
  ca: ["Cálcio", "mg"], fe: ["Ferro", "mg"], mg: ["Magnésio", "mg"], p: ["Fósforo", "mg"], k: ["Potássio", "mg"], na: ["Sódio", "mg"], zn: ["Zinco", "mg"], cu: ["Cobre", "mg"], mn: ["Manganês", "mg"],
  va: ["Vitamina A", "µg RAE"], vc: ["Vitamina C", "mg"], b1: ["Vitamina B1", "mg"], b2: ["Vitamina B2", "mg"], b3: ["Vitamina B3", "mg"], b6: ["Vitamina B6", "mg"],
  b9: ["Folato", "µg"], b12: ["Vitamina B12", "µg"], vd: ["Vitamina D", "µg"], ve: ["Vitamina E", "mg"],
} as const;
export type Nutriente = keyof typeof NUTRIENTES;
export const CHAVES = Object.keys(NUTRIENTES) as Nutriente[];
export type Valores = Partial<Record<Nutriente, number>>;
export type Total = { valor: number; /** Itens sem este dado na tabela. */ semDado: number };
export type Totais = Record<Nutriente, Total> & { itens: number };

/** Soma guardando quantos itens não têm o dado. "Sem dado" nunca vira zero. */
export function somar(partes: { n: Valores; gramas: number }[]): Totais {
  const t = { itens: partes.length } as Totais;
  for (const k of CHAVES) {
    let valor = 0, semDado = 0;
    for (const p of partes) { const x = p.n[k]; if (x === undefined) semDado++; else valor += (x * p.gramas) / 100; }
    t[k] = { valor, semDado };
  }
  return t;
}

/* Ingestão recomendada (RDA) ou adequada (AI). Ordem das colunas em COLUNAS. */
const COLUNAS: Nutriente[] = ["ca", "cu", "fe", "mg", "mn", "p", "zn", "k", "na", "fib", "va", "vd", "ve", "vc", "b1", "b2", "b3", "b6", "b9", "b12"];
const AI = new Set<Nutriente>(["mn", "k", "na", "fib"]);
type Linha = [min: number, max: number, valores: number[]];
const crianca: Linha[] = [
  [1, 3, [700, 0.34, 7, 80, 1.2, 460, 3, 2000, 800, 19, 300, 15, 6, 15, 0.5, 0.5, 6, 0.5, 150, 0.9]],
  [4, 8, [1000, 0.44, 10, 130, 1.5, 500, 5, 2300, 1000, 25, 400, 15, 7, 25, 0.6, 0.6, 8, 0.6, 200, 1.2]],
];
const TABELA: Record<"masculino" | "feminino" | "gestante" | "lactante", Linha[]> = {
  masculino: [...crianca,
    [9, 13, [1300, 0.7, 8, 240, 1.9, 1250, 8, 2500, 1200, 31, 600, 15, 11, 45, 0.9, 0.9, 12, 1, 300, 1.8]],
    [14, 18, [1300, 0.89, 11, 410, 2.2, 1250, 11, 3000, 1500, 38, 900, 15, 15, 75, 1.2, 1.3, 16, 1.3, 400, 2.4]],
    [19, 30, [1000, 0.9, 8, 400, 2.3, 700, 11, 3400, 1500, 38, 900, 15, 15, 90, 1.2, 1.3, 16, 1.3, 400, 2.4]],
    [31, 50, [1000, 0.9, 8, 420, 2.3, 700, 11, 3400, 1500, 38, 900, 15, 15, 90, 1.2, 1.3, 16, 1.3, 400, 2.4]],
    [51, 70, [1000, 0.9, 8, 420, 2.3, 700, 11, 3400, 1500, 30, 900, 15, 15, 90, 1.2, 1.3, 16, 1.7, 400, 2.4]],
    [71, 130, [1200, 0.9, 8, 420, 2.3, 700, 11, 3400, 1500, 30, 900, 20, 15, 90, 1.2, 1.3, 16, 1.7, 400, 2.4]]],
  feminino: [...crianca,
    [9, 13, [1300, 0.7, 8, 240, 1.6, 1250, 8, 2300, 1200, 26, 600, 15, 11, 45, 0.9, 0.9, 12, 1, 300, 1.8]],
    [14, 18, [1300, 0.89, 15, 360, 1.6, 1250, 9, 2300, 1500, 26, 700, 15, 15, 65, 1, 1, 14, 1.2, 400, 2.4]],
    [19, 30, [1000, 0.9, 18, 310, 1.8, 700, 8, 2600, 1500, 25, 700, 15, 15, 75, 1.1, 1.1, 14, 1.3, 400, 2.4]],
    [31, 50, [1000, 0.9, 18, 320, 1.8, 700, 8, 2600, 1500, 25, 700, 15, 15, 75, 1.1, 1.1, 14, 1.3, 400, 2.4]],
    [51, 70, [1200, 0.9, 8, 320, 1.8, 700, 8, 2600, 1500, 21, 700, 15, 15, 75, 1.1, 1.1, 14, 1.5, 400, 2.4]],
    [71, 130, [1200, 0.9, 8, 320, 1.8, 700, 8, 2600, 1500, 21, 700, 20, 15, 75, 1.1, 1.1, 14, 1.5, 400, 2.4]]],
  gestante: [
    [10, 18, [1300, 1, 27, 400, 2, 1250, 12, 2600, 1500, 28, 750, 15, 15, 80, 1.4, 1.4, 18, 1.9, 600, 2.6]],
    [19, 30, [1000, 1, 27, 350, 2, 700, 11, 2900, 1500, 28, 770, 15, 15, 85, 1.4, 1.4, 18, 1.9, 600, 2.6]],
    [31, 60, [1000, 1, 27, 360, 2, 700, 11, 2900, 1500, 28, 770, 15, 15, 85, 1.4, 1.4, 18, 1.9, 600, 2.6]]],
  lactante: [
    [10, 18, [1300, 1.3, 10, 360, 2.6, 1250, 13, 2500, 1500, 29, 1200, 15, 19, 115, 1.4, 1.6, 17, 2, 500, 2.8]],
    [19, 30, [1000, 1.3, 9, 310, 2.6, 700, 12, 2800, 1500, 29, 1300, 15, 19, 120, 1.4, 1.6, 17, 2, 500, 2.8]],
    [31, 60, [1000, 1.3, 9, 320, 2.6, 700, 12, 2800, 1500, 29, 1300, 15, 19, 120, 1.4, 1.6, 17, 2, 500, 2.8]]],
};
export const FONTE_REFERENCIA = "Dietary Reference Intakes, NASEM, em tabelas publicadas pela Health Canada";
export function referencia(sexo: "feminino" | "masculino" | null, idade: number | null, condicao: "gestante" | "lactante" | null = null): Partial<Record<Nutriente, { valor: number; tipo: "RDA" | "AI" }>> | null {
  if (!sexo || idade === null) return null;
  const l = TABELA[condicao && sexo === "feminino" ? condicao : sexo].find(([a, b]) => idade >= a && idade <= b);
  return l ? Object.fromEntries(COLUNAS.map((k, i) => [k, { valor: l[2][i]!, tipo: AI.has(k) ? "AI" : "RDA" }])) : null;
}
