import { z } from "zod";
export const Resultado = z.object({
  id: z.string().max(40), nome: z.string().trim().max(120), grupo: z.string().max(60), valor: z.number().nullable(), texto: z.string().max(200),
  unidade: z.string().max(30), minimo: z.number().nullable(), maximo: z.number().nullable(),
  /** Trecho do laudo de onde saiu, quando veio de documento. */
  origem: z.string().max(300).nullable(),
});
export type Resultado = z.infer<typeof Resultado>;
export const Resultados = z.array(Resultado).max(200);
/** Posição na faixa que está no laudo. Não é diagnóstico. */
export function posicao(r: Pick<Resultado, "valor" | "minimo" | "maximo">) {
  if (r.valor === null || (r.minimo === null && r.maximo === null)) return null;
  if (r.minimo !== null && r.valor < r.minimo) return "Abaixo da faixa";
  if (r.maximo !== null && r.valor > r.maximo) return "Acima da faixa";
  return "Dentro da faixa";
}
/** Nomes e unidades usuais. A faixa vem sempre do laudo, porque muda de laboratório para laboratório. */
export const MARCADORES: [string, string, string][] = [
  ["Hemoglobina", "g/dL", "Sangue"], ["Hematócrito", "%", "Sangue"], ["VCM", "fL", "Sangue"], ["Leucócitos", "/mm³", "Sangue"], ["Plaquetas", "/mm³", "Sangue"],
  ["Ferritina", "ng/mL", "Ferro"], ["Ferro sérico", "µg/dL", "Ferro"], ["Saturação de transferrina", "%", "Ferro"],
  ["Glicose em jejum", "mg/dL", "Glicose"], ["Insulina em jejum", "µUI/mL", "Glicose"], ["Hemoglobina glicada", "%", "Glicose"],
  ["Colesterol total", "mg/dL", "Lipídios"], ["LDL", "mg/dL", "Lipídios"], ["HDL", "mg/dL", "Lipídios"], ["Triglicerídeos", "mg/dL", "Lipídios"],
  ["TSH", "µUI/mL", "Tireoide"], ["T4 livre", "ng/dL", "Tireoide"], ["TGO", "U/L", "Fígado"], ["TGP", "U/L", "Fígado"], ["Gama GT", "U/L", "Fígado"], ["Bilirrubina total", "mg/dL", "Fígado"],
  ["Creatinina", "mg/dL", "Rim"], ["Ureia", "mg/dL", "Rim"], ["Ácido úrico", "mg/dL", "Rim"], ["Albumina", "g/dL", "Proteínas"], ["Proteína C reativa ultrassensível", "mg/L", "Inflamação"],
  ["Vitamina D, 25-OH", "ng/mL", "Vitaminas"], ["Vitamina B12", "pg/mL", "Vitaminas"], ["Ácido fólico", "ng/mL", "Vitaminas"], ["Homocisteína", "µmol/L", "Vitaminas"],
  ["Sódio", "mEq/L", "Minerais"], ["Potássio", "mEq/L", "Minerais"], ["Magnésio", "mg/dL", "Minerais"], ["Cálcio", "mg/dL", "Minerais"], ["Zinco", "µg/dL", "Minerais"],
];
