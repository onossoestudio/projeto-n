/** Tipografias que a nutricionista pode escolher. "original" é a do próprio aparelho. */
export const FONTES = [
  { id: "original", nome: "Original", nota: "A letra do próprio aparelho." },
  { id: "classica", nome: "Clássica", nota: "Títulos com serifa, texto neutro." },
  { id: "suave", nome: "Suave", nota: "Cantos arredondados, tom acolhedor." },
  { id: "geometrica", nome: "Geométrica", nota: "Formas simples, ar moderno." },
] as const;
export type Fonte = (typeof FONTES)[number]["id"];
export const IDS_FONTE = FONTES.map((f) => f.id) as [Fonte, ...Fonte[]];
