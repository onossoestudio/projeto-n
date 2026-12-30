import "server-only";
import { z } from "zod";
import { dataValida } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { Perguntas, Respostas } from "@/nucleo/formulario";
import { Entradas, calcular } from "@/nucleo/energia";
import { METODOS, Medidas, gordura, type Metodo, type Pessoa } from "@/nucleo/medidas";
import { Resultados } from "@/nucleo/exames";
import { CHAVES } from "@/nucleo/nutrientes";
import { Prescricao } from "@/nucleo/conduta";
import { Conteudo, Meta } from "@/nucleo/plano";

type Def = {
  campos: z.ZodType; dePaciente: boolean; arquiva?: boolean; estados?: string[]; listas?: string[]; devolver?: string;
  /** Contas feitas no servidor, para o resultado gravado nunca vir pronto da tela. */
  antes?: (c: Record<string, unknown>, tx: Consultavel, paciente: string | null) => Promise<Record<string, unknown>>;
};
const data = z.string().refine(dataValida, "Data inválida.");
const titulo = z.string().trim().min(2, "Dê um nome com pelo menos 2 letras.").max(120);
const texto = (n: number) => z.string().max(n, "Texto longo demais.");

async function pessoaEm(tx: Consultavel, id: string | null, dia: string): Promise<Pessoa> {
  const l = (await tx.query<Pessoa>("select sexo, extract(year from age($2::date, nascimento))::int idade from app.paciente where id = $1", [id, dia])).rows[0];
  return l ?? { sexo: null, idade: null };
}

const definidas = {
  modelo: { dePaciente: false, arquiva: true, campos: z.object({
    tipo: z.enum(["anamnese", "pre_consulta", "questionario", "plano", "refeicao", "orientacao", "mensagem", "suplemento", "manipulado", "fitoterapico", "documento", "pedido_exames"]),
    nome: titulo, perfil: texto(80).nullable(), instrucoes: texto(4000).nullable(), conteudo: z.record(z.string(), z.unknown()) }) },
  formulario: { dePaciente: true, arquiva: true, campos: z.object({
    tipo: z.enum(["anamnese", "questionario"]), titulo, data, perguntas: Perguntas, respostas: Respostas }) },
  registro_clinico: { dePaciente: true, estados: ["revisado", "rascunho"], campos: z.object({
    data, titulo, consulta_id: z.uuid().nullable().optional().transform((v) => v ?? null), relatado: texto(40000), medido: texto(20000), hipotese: texto(20000), conduta: texto(20000), retomar: texto(4000) }) },
  avaliacao: { dePaciente: true, arquiva: true, devolver: "gordura", campos: z.object({
    data, medidas: Medidas, metodo: z.enum(Object.keys(METODOS) as [Metodo]), protocolo: texto(80).nullable(), observacao: texto(4000).nullable() }),
    antes: async (c, tx, paciente) => {
      if (c.metodo === "foto") return {};
      const g = gordura(c.metodo as Metodo, c.protocolo as string | null, c.medidas as Medidas, await pessoaEm(tx, paciente, c.data as string));
      return { gordura: "valor" in g ? g.valor : null };
    } },
  calculo_energetico: { dePaciente: true, arquiva: true, estados: ["aprovado", "rascunho"], devolver: "resultado", campos: z.object({ nome: titulo, data, entradas: Entradas }),
    antes: async (c, tx, paciente) => {
      const entradas = { ...(c.entradas as Entradas), ...(await pessoaEm(tx, paciente, c.data as string)) };
      return { entradas, resultado: calcular(entradas) };
    } },
  gestacao: { dePaciente: true, campos: z.object({
    base: z.enum(["dum", "ultrassom", "dpp"]), data_base: data, semanas: z.number().int().min(0).max(42).nullable(), dias: z.number().int().min(0).max(6).nullable(),
    peso_anterior: z.number().min(25).max(350).nullable(), altura: z.number().min(100).max(230).nullable(), gemelar: z.boolean(), encerrada_em: data.nullable() }) },
  coleta: { dePaciente: true, arquiva: true, estados: ["revisado", "rascunho"], campos: z.object({ data, laboratorio: texto(120).nullable(), resultados: Resultados }) },
  plano: { dePaciente: true, arquiva: true, listas: ["dias"], campos: z.object({ nome: titulo, dias: z.array(z.number().int().min(0).max(6)).min(1, "Escolha pelo menos um dia.").max(7), conteudo: Conteudo, meta: Meta, com_ia: z.boolean().optional() }) },
  alimento: { dePaciente: false, arquiva: true, campos: z.object({ nome: titulo, grupo: texto(80).nullable(), fonte: z.string().trim().min(2, "Diga de onde vieram os valores.").max(80),
    nutrientes: z.partialRecord(z.enum(CHAVES), z.number().min(0).max(100000)).refine((n) => n.kcal !== undefined, "Informe a energia."), medidas: z.array(z.object({ nome: z.string().trim().min(1).max(80), gramas: z.number().min(0.1).max(5000) })).max(20) }) },
  receita: { dePaciente: false, arquiva: true, listas: ["tags"], campos: z.object({ nome: titulo, rendimento: z.number().min(0.1).max(200), porcao: texto(80).nullable(), preparo: texto(8000), tags: z.array(z.string().trim().min(1).max(40)).max(20),
    ingredientes: z.array(z.object({ id: z.uuid(), gramas: z.number().min(0).max(20000), medida: texto(80) })).max(60) }) },
  grupo_equivalente: { dePaciente: false, arquiva: true, campos: z.object({ nome: titulo, itens: z.array(z.object({ id: z.uuid(), tipo: z.enum(["alimento", "receita"]), gramas: z.number().min(0).max(5000), medida: texto(80) })).max(80) }) },
  conduta: { dePaciente: true, arquiva: true, campos: z.object({ tipo: z.enum(["suplemento", "manipulado", "fitoterapico", "orientacao", "meta"]), titulo: z.string().trim().min(2, "Dê um nome.").max(160), conteudo: Prescricao, incluir: z.boolean() }) },
  relatorio: { dePaciente: true, arquiva: true, campos: z.object({ inicio: data, fim: data, conquistas: texto(3000), mensagem: texto(3000) }) },
  documento: { dePaciente: true, campos: z.object({ titulo: z.string().trim().min(2).max(160), texto: texto(40000) }) },
} satisfies Record<string, Def>;
export type NomeTabela = keyof typeof definidas;
export const TABELAS: Record<NomeTabela, Def> = definidas;
