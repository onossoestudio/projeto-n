export const CATEGORIAS = { atestado: "Atestado de comparecimento", relatorio: "Relatório nutricional", encaminhamento: "Encaminhamento", pedido_exames: "Pedido de exames", recibo: "Recibo", contrato: "Contrato", termo: "Termo", livre: "Documento livre" } as const;
export type Categoria = keyof typeof CATEGORIAS;
/** Pontos de partida escritos por nós. O que falta fica entre colchetes e impede a emissão. */
export const TEXTOS: Record<Categoria, string> = {
  atestado: "Atesto que {paciente} compareceu à consulta de nutrição em [data], das [início] às [fim].",
  relatorio: "# Motivo\n\n[motivo do relatório]\n\n# Avaliação\n\n[principais achados]\n\n# Conduta\n\n[conduta em andamento]",
  encaminhamento: "Encaminho {paciente} para avaliação com [especialidade].\n\nMotivo: [motivo].\n\nFico à disposição para conversar sobre o caso.",
  pedido_exames: "Solicito para {paciente} os exames abaixo.\n\n- [exame]\n\nIndicação: [indicação].",
  recibo: "Recebi de {paciente} o valor de R$ [valor], referente a [serviço], em [data].",
  contrato: "# Serviço\n\n[o que está incluído]\n\n# Valor e pagamento\n\n[valor e forma]\n\n# Remarcação e cancelamento\n\n[prazo e regra]\n\n# Uso dos dados\n\nOs dados de saúde são usados só para o atendimento e ficam protegidos por sigilo profissional.",
  termo: "Eu, {paciente}, declaro que fui informado sobre [assunto] e concordo com [o que é autorizado].\n\nPosso mudar de ideia a qualquer momento, avisando o consultório.",
  livre: "",
};
export const preencher = (t: string, v: { paciente: string; data: string; profissional: string }) => t.replace(/\{(paciente|data|profissional)\}/g, (_, k: keyof typeof v) => v[k]);
export const lacunas = (t: string) => [...new Set(t.match(/\[[^\]]*\]|_{3,}/g) ?? [])];
