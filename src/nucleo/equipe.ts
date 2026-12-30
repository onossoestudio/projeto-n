import type { Funcao } from "@/comum";
export type Area = "agenda" | "cadastro" | "pre_consulta" | "recebimentos" | "anamnese" | "prontuario" | "avaliacoes" | "exames" | "planos" | "diario" | "biblioteca";
export type DaEquipe = Exclude<Funcao, "nutricionista">;
/** O que a nutricionista liga e desliga para cada função. A mesma lista vale no banco, em app.areas_da_funcao. */
export const AREAS: Record<DaEquipe, [area: Area, nome: string, texto: string][]> = {
  secretaria: [
    ["agenda", "Agenda", "Marca, remarca, confirma e cancela. Desligada, só vê os horários."],
    ["cadastro", "Cadastro de pacientes", "Cria fichas e atualiza contato e termos. Desligado, só consulta."],
    ["pre_consulta", "Pré-consulta", "Envia o link, sem ver as respostas."],
    ["recebimentos", "Cobranças", "Vê e marca pagamentos."],
  ],
  estagiaria: [
    ["anamnese", "Anamnese", "Lê as respostas e os questionários."],
    ["prontuario", "Prontuário", "Lê os registros das consultas."],
    ["avaliacoes", "Avaliações", "Prepara medidas e cálculos. Quem aprova é você."],
    ["exames", "Exames", "Lança resultados e abre laudos."],
    ["planos", "Planos", "Prepara rascunhos. Quem aprova é você."],
    ["diario", "Diário e monitoramentos", "Vê o que o paciente registra no aplicativo."],
    ["biblioteca", "Biblioteca", "Usa e cadastra alimentos e receitas."],
  ],
};
/** Fechado sempre. Não depende de escolha. */
export const FECHADO: Record<DaEquipe, string[]> = {
  secretaria: ["Prontuário e anamnese", "Respostas da pré-consulta", "Plano alimentar", "Exames, medidas e fotos", "Diário do paciente", "Assistente e lixeira"],
  estagiaria: ["Pacientes que recusaram estagiária", "Cobranças e valores", "Suas notas", "Documentos assinados", "Assistente e lixeira"],
};
export const permite = (q: { funcao: Funcao; restricoes: string[] }, area: Area) => q.funcao === "nutricionista" || (AREAS[q.funcao].some(([a]) => a === area) && !q.restricoes.includes(area));
/** A tela marca o que a pessoa pode. O banco guarda o que está fechado. */
export const fechadas = (funcao: DaEquipe, pode: string[]) => AREAS[funcao].map(([a]) => a).filter((a) => !pode.includes(a));
export const desligadas = (funcao: Funcao, restricoes: string[]) => funcao === "nutricionista" ? "" : AREAS[funcao].filter(([a]) => restricoes.includes(a)).map(([, n]) => n).join(", ");
