import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { FUSO } from "@/comum";
import { comoPaciente, type Consultavel } from "@/db/conexao";
import type { Fonte } from "@/nucleo/identidade";
import type { Bloco } from "@/nucleo/folha";
import { lerRefeicao, semRepetir, type PlanoDoDiario } from "@/nucleo/diario";
import { partesDoPlano, planoDoDia, vigentes } from "@/nucleo/paciente";
import type { Trocas } from "./entregas";
import { banco } from "./banco";
import { sessao } from "./contexto";

export type Perfil = { id: string; nome: string; consultorio: string };
export type Inicio = { nome: string; tratamento: string; consultorio: string; profissional: string; registro: string; contato: string | null; meta_agua: number | null; calorias: boolean; sem_peso: boolean; avisos: Record<string, boolean>; termina_em: string | null; recusa_estagiaria: boolean; agendar: string | null; novos: number; pendentes: number; conversa: boolean; recados: number };
export type Entregue = { id: string; tipo: string; titulo: string; resumo: string | null; criado_em: Date; dias: number[] | null; origem: string; arquivo: string | null; mime: string | null };
export type Compra = { grupo: string; itens: { nome: string; gramas: number }[] };
export type Conteudo = { id: string; tipo: string; titulo: string; resumo: string | null; criado_em: string; folha?: { titulo: string; data: string; blocos: Bloco[]; comIA?: boolean }; dias?: number[]; compras?: Compra[]; trocas?: Trocas; resultados?: { nome: string; valor: number | null; unidade: string }[]; agua: number | null; refeicoes: number; medidas?: Record<string, number>; data?: string; gordura?: number | null; metodo?: string; protocolo?: string | null };

const perfisDe = async (usuarioId: string) => comoPaciente(await banco(), { usuarioId }, async (tx) => (await tx.query<Perfil>("select * from app.pac_perfis()")).rows);
export const perfis = cache(async () => { const u = await sessao(); return u ? perfisDe(u.id) : []; });
const escolher = async (l: Perfil[]) => { const c = (await cookies()).get("perfil")?.value; return l.find((p) => p.id === c) ?? l[0]; };

/** Pessoa com sessão e acesso vigente a uma ficha. Sem isso, não passa daqui. */
export const paciente = cache(async () => {
  const u = await sessao();
  if (!u) redirect("/app/entrar");
  const l = await perfis(), p = await escolher(l);
  if (!p) redirect("/app/acesso");
  return { usuarioId: u.id, email: u.email, acessoId: p.id, perfis: l };
});
export async function doPaciente<T>(tarefa: (tx: Consultavel) => Promise<T>): Promise<T> { return comoPaciente(await banco(), await paciente(), tarefa); }
/** O mesmo, para rotas de arquivo: devolve nulo em vez de redirecionar. */
export async function pedidoPaciente<T>(tarefa: (tx: Consultavel) => Promise<T>): Promise<T | null> {
  const u = await sessao(), p = u && (await escolher(await perfis()));
  return u && p ? comoPaciente(await banco(), { usuarioId: u.id, acessoId: p.id }, tarefa) : null;
}
export const identidade = cache(async () => doPaciente(async (tx) => (await tx.query<{ m: { fonte: Fonte; logo: string | null } }>("select app.pac_identidade() m")).rows[0]!.m));
export const inicio = cache(async () => doPaciente(async (tx) => (await tx.query<{ i: Inicio }>("select app.pac_inicio() i")).rows[0]!.i));
export const entregues = async (tx: Consultavel, tipos: string[]) => (await tx.query<Entregue>("select * from app.pac_entregas($1)", [tipos])).rows;
export const entregue = async (tx: Consultavel, id: string) => (await tx.query<{ c: Conteudo | null }>("select app.pac_entrega($1) c", [id])).rows[0]!.c;

/** Os planos atuais, prontos para o registro da refeição: alimento, quantidade e o que pode entrar no lugar. */
export const planosDoDiario = cache(async () => doPaciente(async (tx): Promise<PlanoDoDiario[]> => {
  const l: PlanoDoDiario[] = [];
  for (const p of (await planosDe(tx)).atuais) { const c = await entregue(tx, p.id); if (c?.folha) l.push({ id: p.id, dias: p.dias, refeicoes: semRepetir(partesDoPlano(c.folha.blocos, c.refeicoes, false).refeicoes).map(lerRefeicao) }); }
  return l;
}));
/** Avaliações entregues, da mais nova para a mais antiga. */
export const avaliacoesLiberadas = cache(async () => doPaciente(async (tx): Promise<Conteudo[]> => {
  const r: Conteudo[] = [];
  for (const e of (await entregues(tx, ["avaliacao"])).slice(0, 24)) { const c = await entregue(tx, e.id); if (c?.data) r.push(c); }
  return r.sort((a, b) => b.data!.localeCompare(a.data!));
}));
/** Hoje, no relógio do consultório: data, hora e dia da semana. */
export function agora(d = new Date()) {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d);
  return { dia, hora: new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(d), semana: new Date(`${dia}T12:00:00Z`).getUTCDay() };
}
export async function planosDe(tx: Consultavel) {
  const l = await entregues(tx, ["plano"]), atuais = vigentes(l);
  return { hoje: planoDoDia(l, agora().semana), atuais, antigos: l.filter((p) => !atuais.includes(p)) };
}
