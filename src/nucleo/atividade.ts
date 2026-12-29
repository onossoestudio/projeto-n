export type Ato = { acao: string; alvo: string; campos: string[] | null; situacao?: string | null };
/** [artigo e nome, liga-se a uma pessoa] de cada tabela que a equipe pode mexer. */
const COISA: Record<string, string> = {
  bloqueio_agenda: "um bloqueio na agenda", tarefa: "uma tarefa", termo_aceite: "um termo", formulario: "uma anamnese ou questionário", registro_clinico: "o prontuário", avaliacao: "uma avaliação física",
  calculo_energetico: "um cálculo energético", gestacao: "o acompanhamento da gestação", coleta: "um exame", arquivo: "um arquivo", encaminhamento: "uma dúvida para a nutricionista", alimento: "um alimento da Biblioteca",
  medida_caseira: "uma medida caseira", receita: "uma receita da Biblioteca", grupo_equivalente: "uma lista de equivalentes", plano: "um plano alimentar", lista_espera: "a lista de espera", vinculo_familiar: "um vínculo familiar",
  interessado: "um contato interessado", link_publico: "um link de envio", recebimento: "uma cobrança", programa_paciente: "um serviço contratado", acesso_app: "o acesso do paciente ao app", oferta_vaga: "uma oferta de horário",
};
const VERBO: Record<string, string> = { criou: "incluiu", alterou: "alterou", removeu: "apagou", abriu: "abriu", exportou: "exportou" };
const SITUACAO: Record<string, string> = { confirmada: "confirmou uma consulta", cancelada: "cancelou uma consulta", faltou: "marcou falta em uma consulta", realizada: "encerrou uma consulta" };
/** O que a pessoa fez, sem o nome dela nem o do paciente. Quem desenha a tela completa. */
export function descrever(a: Ato): string {
  if (a.alvo === "membro") return a.acao === "criou" ? "entrou na equipe e aceitou o termo de sigilo" : "teve o acesso alterado";
  if (a.alvo === "paciente") return a.acao === "abriu" ? "abriu a ficha" : a.acao === "criou" ? "cadastrou" : a.campos?.includes("arquivado_em") ? "arquivou ou reativou" : "atualizou o cadastro";
  if (a.alvo === "consulta") {
    if (a.acao === "criou") return "marcou uma consulta";
    if (a.campos?.includes("situacao")) return SITUACAO[a.situacao ?? ""] ?? "mudou a situação de uma consulta";
    return a.campos?.includes("inicio") ? "remarcou uma consulta" : "alterou uma consulta";
  }
  if (a.alvo === "tarefa" && a.campos?.includes("concluida_em")) return "concluiu ou reabriu uma tarefa";
  return `${VERBO[a.acao] ?? "mexeu em"} ${COISA[a.alvo] ?? "um item"}`;
}
/** Entre o que foi feito e o nome do paciente. */
export const LIGA = (a: Ato) => (a.alvo === "paciente" ? (/^(cadastrou|arquivou)/.test(descrever(a)) ? "" : "de") : "de");
