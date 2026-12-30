import type { Funcao } from "@/comum";
/** O que aparece na abertura, depois de entrar. Cada função vê só o que de fato acessa. */
export const PALAVRAS: Record<Funcao, string[]> = {
  nutricionista: ["Pacientes", "Agenda", "Gestão financeira", "Acompanhamento", "Planos alimentares", "Pré-consulta", "Teleconsulta", "Anamnese", "Prontuário", "Exames", "Antropometria", "Gasto energético", "Suplementação", "Receitas", "Questionários", "Diário alimentar", "Monitoramentos", "Evolução", "Gravação da consulta", "Documentos", "Biblioteca", "Programas", "Cobranças", "Assistente", "Equipe", "Espaço do paciente"],
  secretaria: ["Agenda", "Pacientes", "Consultas", "Cadastro", "Pré-consulta", "Recebimentos", "Cobranças", "Programas", "Retornos", "Lista de espera", "Primeiro contato", "Mensagens"],
  estagiaria: ["Agenda", "Pacientes", "Anamnese", "Prontuário", "Exames", "Antropometria", "Planos alimentares", "Diário alimentar", "Monitoramentos", "Biblioteca", "Alimentos", "Receitas"],
};
export type DadosAbertura = { funcao: Funcao; consultorio: string; logo: string | null; fonte: string };
/** Endereços de código e estilo citados numa página. Só arquivos fixos do app: nada de dado de paciente. */
export const pecasDe = (html: string) => [...new Set(html.match(/\/_next\/static\/[\w./~%()[\]-]+?\.(?:js|css)/g) ?? [])];
