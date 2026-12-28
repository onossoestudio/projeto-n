export const TIPO_MODELO = {
  anamnese: "Anamnese", pre_consulta: "Pré-consulta", questionario: "Questionário", plano: "Plano alimentar", refeicao: "Refeição", orientacao: "Orientação",
  mensagem: "Mensagem", suplemento: "Suplemento", manipulado: "Manipulado", fitoterapico: "Fitoterápico", documento: "Documento", pedido_exames: "Pedido de exames",
} as const;
export type TipoModelo = keyof typeof TIPO_MODELO;
/** Plano e refeição nascem de um plano pronto, por isso não começam em branco aqui. */
export const CRIAVEIS = (Object.keys(TIPO_MODELO) as TipoModelo[]).filter((t) => t !== "plano" && t !== "refeicao");
export function conteudoInicial(t: TipoModelo): Record<string, unknown> {
  if (t === "anamnese" || t === "pre_consulta" || t === "questionario") return { perguntas: [{ id: "p1", tipo: "longo", texto: "Escreva a pergunta" }] };
  if (t === "suplemento" || t === "manipulado" || t === "fitoterapico") return { prescricao: {} };
  return { texto: "" };
}
