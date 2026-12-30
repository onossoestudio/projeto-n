import { FUSO, type Funcao } from "@/comum";
export type QuemAbre = Funcao | "paciente";
/** O que aparece na abertura, depois de entrar. Cada função vê só o que de fato acessa. */
export const PALAVRAS: Record<QuemAbre, string[]> = {
  nutricionista: ["Pacientes", "Agenda", "Gestão financeira", "Acompanhamento", "Planos alimentares", "Pré-consulta", "Teleconsulta", "Anamnese", "Prontuário", "Exames", "Antropometria", "Gasto energético", "Suplementação", "Receitas", "Questionários", "Diário alimentar", "Monitoramentos", "Evolução", "Gravação da consulta", "Documentos", "Biblioteca", "Programas", "Cobranças", "Assistente", "Equipe", "Espaço do paciente"],
  secretaria: ["Agenda", "Pacientes", "Consultas", "Cadastro", "Pré-consulta", "Recebimentos", "Cobranças", "Programas", "Retornos", "Lista de espera", "Primeiro contato", "Mensagens"],
  estagiaria: ["Agenda", "Pacientes", "Anamnese", "Prontuário", "Exames", "Antropometria", "Planos alimentares", "Diário alimentar", "Monitoramentos", "Biblioteca", "Alimentos", "Receitas"],
  paciente: ["Plano alimentar", "Diário", "Chat", "Evolução", "Avaliações", "Exames", "Receitas", "Lista de compras", "Substituições", "Consultas", "Videochamada", "Questionários", "Prescrições", "Materiais", "Água"],
};
/** Cada espaço guarda o próprio dia: quem é da equipe e também paciente vê as duas. */
export const espacoDe = (f: QuemAbre) => (f === "paciente" ? { raiz: "/app", biscoito: "abertura-app", logo: "/api/app/logo?v=" } : { raiz: "/", biscoito: "abertura", logo: "/api/arquivos/" });
export type DadosAbertura = { funcao: QuemAbre; consultorio: string; logo: string | null; fonte: string };
/** Endereços de código e estilo citados numa página. Só arquivos fixos do app: nada de dado de paciente. */
export const pecasDe = (html: string) => [...new Set(html.match(/\/_next\/static\/[\w./~%()[\]-]+?\.(?:js|css)/g) ?? [])];

/** O dia da abertura vira às 06:00, no horário de Brasília. Quem entra de madrugada ainda conta como o dia anterior, e vê a abertura de novo pela manhã. */
export const diaDaAbertura = (agora: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora.getTime() - 6 * 3600_000);
/** Toca uma vez por dia, das 06:00 em diante. `vista` é o último dia guardado neste navegador. */
export const abreHoje = (agora: Date, vista?: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hourCycle: "h23" }).format(agora)) >= 6 && vista !== diaDaAbertura(agora);
