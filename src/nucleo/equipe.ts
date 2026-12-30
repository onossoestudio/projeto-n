import type { Funcao } from "@/comum";
export type Area = "agenda" | "cadastro" | "pre_consulta" | "recebimentos" | "anamnese" | "prontuario" | "avaliacoes" | "exames" | "planos" | "diario" | "biblioteca" | "assistente" | "lixeira" | "notas" | "documentos" | "recusas";
/** Quem pede, com o que a nutricionista fechou e o que ela abriu a mais. */
export type Quem = { funcao: Funcao; restricoes: string[]; liberacoes: string[] };
export type DaEquipe = Exclude<Funcao, "nutricionista">;
/** O que cada função já faz. A nutricionista desliga o que não quiser. A mesma lista vale no banco, em app.areas_da_funcao. */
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
/** Nasce desligado: só abre quando a nutricionista liga. A mesma lista vale no banco, em app.extras_da_funcao. */
export const EXTRAS: Record<DaEquipe, [area: Area, nome: string, texto: string][]> = {
  secretaria: [
    ["anamnese", "Anamnese e pré-consulta", "Lê as respostas e os questionários."],
    ["prontuario", "Prontuário", "Lê os registros das consultas."],
    ["planos", "Plano alimentar", "Lê os planos, as orientações e a suplementação."],
    ["avaliacoes", "Medidas e fotos", "Vê avaliações, cálculos e fotos do corpo."],
    ["exames", "Exames", "Vê os resultados e abre os laudos."],
    ["diario", "Diário do paciente", "Vê o que o paciente registra no aplicativo."],
    ["assistente", "Assistente", "Pergunta à IA sobre o que já pode ver no app."],
    ["lixeira", "Lixeira", "Restaura fichas excluídas. Não apaga de vez."],
  ],
  estagiaria: [
    ["recebimentos", "Cobranças e valores", "Vê e marca pagamentos, e envia cobranças."],
    ["notas", "Suas notas", "Lê o que você anota em cada ficha."],
    ["documentos", "Documentos emitidos", "Abre e baixa, também os assinados."],
    ["recusas", "Pacientes que recusaram estagiária", "Abre essas fichas mesmo com a recusa do paciente."],
    ["assistente", "Assistente", "Pergunta à IA sobre o que já pode ver no app."],
    ["lixeira", "Lixeira", "Restaura o que foi excluído. Não apaga de vez."],
  ],
};
export const permite = (q: Quem, area: Area) => q.funcao === "nutricionista" || q.liberacoes.includes(area) || (AREAS[q.funcao].some(([a]) => a === area) && !q.restricoes.includes(area));
const CLINICAS: Area[] = ["anamnese", "prontuario", "avaliacoes", "exames", "planos", "diario"], COM_CUIDADO: Area[] = ["anamnese", "prontuario", "planos"];
/** Abre alguma parte clínica da ficha. A secretária só depois que a nutricionista liga. */
export const leClinica = (q: Quem) => q.funcao !== "secretaria" || CLINICAS.some((a) => permite(q, a));
/** Lê alergias e remédios. Quem não lê não pode ouvir "não informado": seria mentira. */
export const leCuidado = (q: Quem) => q.funcao !== "secretaria" || COM_CUIDADO.some((a) => permite(q, a));
const nomes = (l: [Area, string, string][], quais: (a: Area) => boolean) => l.filter(([a]) => quais(a)).map(([, n]) => n).join(", ");
/** A tela marca o que a pessoa pode. O banco guarda o que está fechado e, à parte, o que foi aberto. */
export const fechadas = (funcao: DaEquipe, pode: string[]) => AREAS[funcao].map(([a]) => a).filter((a) => !pode.includes(a));
export const abertas = (funcao: DaEquipe, abre: string[]) => EXTRAS[funcao].map(([a]) => a).filter((a) => abre.includes(a));
export const desligadas = (funcao: Funcao, restricoes: string[]) => funcao === "nutricionista" ? "" : nomes(AREAS[funcao], (a) => restricoes.includes(a));
export const ligadas = (funcao: Funcao, liberacoes: string[]) => funcao === "nutricionista" ? "" : nomes(EXTRAS[funcao], (a) => liberacoes.includes(a));
/** O que esta pessoa não abre, para a tela e a IA dizerem a verdade sobre o que falta. */
export const semAcesso = (q: Quem) => q.funcao === "nutricionista" ? "" : nomes([...AREAS[q.funcao], ...EXTRAS[q.funcao]], (a) => !permite(q, a));
/** O que a secretária não encontra na ficha. Notas nunca abrem para ela. */
export const foraDaFicha = (q: Quem) => { const l = [...EXTRAS.secretaria.filter(([a]) => CLINICAS.includes(a) && !permite(q, a)).map(([, n]) => n), "Notas"]; return l.map((n, i) => (i ? n.toLowerCase() : n)).join(", ").replace(/, ([^,]+)$/, " e $1"); };
