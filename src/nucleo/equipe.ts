import type { Funcao } from "@/comum";
export type Area = "agenda" | "cadastro" | "pre_consulta" | "recebimentos" | "anamnese" | "prontuario" | "avaliacoes" | "exames" | "planos" | "diario" | "biblioteca" | "assistente" | "lixeira" | "notas" | "documentos" | "recusas";
/** Quem pede e as chaves que a nutricionista ligou. `restricoes` ficou do tempo em que havia cargos com acesso próprio: hoje é sempre vazia. */
export type Quem = { funcao: Funcao; restricoes: string[]; liberacoes: string[] };
type Chave = [area: Area, nome: string, texto: string];
/** Tudo o que alguém da equipe pode acessar. Só vale o que a nutricionista liga, pessoa por pessoa. A mesma lista vale no banco, em app.extras_da_funcao. */
export const CHAVES: [grupo: string, chaves: Chave[]][] = [
  ["Recepção e agenda", [
    ["agenda", "Agenda", "Marca, remarca, confirma e cancela. Desligada, só vê os horários."],
    ["cadastro", "Cadastro de pacientes", "Cria fichas e atualiza contato e termos. Desligado, só vê o contato."],
    ["pre_consulta", "Pré-consulta", "Envia o link, sem ver as respostas."],
    ["recebimentos", "Cobranças", "Vê e marca pagamentos, e envia cobranças."],
  ]],
  ["Atendimento", [
    ["anamnese", "Anamnese", "Lê as respostas e os questionários."],
    ["prontuario", "Prontuário", "Lê os registros e os anexos, e encaminha dúvidas a você."],
    ["avaliacoes", "Medidas e fotos", "Vê as fotos e prepara medidas e cálculos. Quem aprova é você."],
    ["exames", "Exames", "Abre laudos e lança resultados. Quem revisa é você."],
    ["planos", "Plano alimentar", "Prepara rascunhos. Quem aprova é você."],
    ["diario", "Diário e monitoramentos", "Vê o que o paciente registra no aplicativo."],
    ["notas", "Suas notas", "Lê o que você anota em cada ficha."],
    ["documentos", "Documentos emitidos", "Abre e baixa, também os assinados."],
    ["recusas", "Pacientes que recusaram a equipe", "Abre o atendimento dessas pessoas mesmo com a recusa."],
  ]],
  ["Apoio", [
    ["biblioteca", "Biblioteca", "Usa e cadastra alimentos e receitas."],
    ["assistente", "Assistente", "Pergunta à IA sobre o que já pode ver no app."],
    ["lixeira", "Lixeira", "Restaura o que foi excluído. Não apaga de vez."],
  ]],
];
const TODAS = CHAVES.flatMap(([, l]) => l);
/** O que já vem marcado num convite novo. A nutricionista muda antes de enviar. */
export const INICIAIS: Area[] = ["agenda", "cadastro", "pre_consulta", "recebimentos"];
export const permite = (q: Quem, area: Area) => q.funcao === "nutricionista" || q.liberacoes.includes(area);
const CLINICAS: Area[] = ["anamnese", "prontuario", "avaliacoes", "exames", "planos", "diario", "notas", "documentos"], COM_CUIDADO: Area[] = ["anamnese", "prontuario", "planos"];
/** Quem não quer a equipe no atendimento fecha para ela tudo o que é clínico naquela ficha. */
export const comRecusa = <T extends Quem>(q: T, recusou: boolean): T => !recusou || permite(q, "recusas") ? q : { ...q, liberacoes: q.liberacoes.filter((a) => !CLINICAS.includes(a as Area)) };
/** Abre alguma parte clínica da ficha. */
export const leClinica = (q: Quem) => CLINICAS.some((a) => permite(q, a));
/** Lê alergias e remédios. Quem não lê não pode ouvir "não informado": seria mentira. */
export const leCuidado = (q: Quem) => COM_CUIDADO.some((a) => permite(q, a));
/** Fala com o paciente sobre horário e cadastro. Só cobrar não basta. */
export const falaCom = (q: Quem) => (["agenda", "cadastro", "pre_consulta"] as Area[]).some((a) => permite(q, a));
const nomes = (quais: (a: Area) => boolean) => TODAS.filter(([a]) => quais(a)).map(([, n]) => n).join(", ");
/** Só o que existe na lista chega ao banco. */
export const abertas = (abre: string[]) => TODAS.map(([a]) => a).filter((a) => abre.includes(a));
export const ligadas = (liberacoes: string[]) => nomes((a) => liberacoes.includes(a));
/** O que esta pessoa não abre, para a tela e a IA dizerem a verdade sobre o que falta. */
export const semAcesso = (q: Quem) => nomes((a) => !permite(q, a));
/** O que esta pessoa não encontra na ficha. */
export const foraDaFicha = (q: Quem) => TODAS.filter(([a]) => CLINICAS.includes(a) && a !== "notas" && !permite(q, a)).map(([, n], i) => (i ? n.toLowerCase() : n)).join(", ").replace(/, ([^,]+)$/, " e $1");
