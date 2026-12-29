/** Tipografias que a nutricionista pode escolher. */
export const FONTES = [
  { id: "original", nome: "Original", nota: "Inter em tudo." },
  { id: "classica", nome: "Clássica", nota: "Times New Roman nos títulos, Montserrat nos textos." },
] as const;
export type Fonte = (typeof FONTES)[number]["id"];
export const IDS_FONTE = FONTES.map((f) => f.id) as [Fonte, ...Fonte[]];
