import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { comoPaciente, comoUsuario, type Consultavel } from "@/db/conexao";
import { banco } from "./banco";
import { login } from "./login";

import type { Funcao } from "@/comum";
import { permite, type Area } from "@/nucleo/equipe";
export { NOME_FUNCAO, type Funcao } from "@/comum";

export const sessao = cache(async () => {
  const s = await (await login()).api.getSession({ headers: await headers() });
  return s?.user ?? null;
});

/** Tem espaço de paciente e não trabalha em consultório: o lugar dela é /app. */
async function soPaciente(usuarioId: string) {
  const b = await banco(), n = async (como: typeof comoUsuario | typeof comoPaciente, sql: string) => como(b, { usuarioId }, async (tx) => (await tx.query(sql)).rows.length);
  return !(await n(comoUsuario, "select 1 from app.meus_acessos()")) && (await n(comoPaciente, "select 1 from app.pac_perfis()")) + (await n(comoPaciente, "select 1 from app.pac_convites()")) > 0;
}
/** Conta de teste liberada do segundo fator, direto no banco e com prazo. Nunca vale para a nutricionista. */
export const dispensada = async (usuarioId: string) => comoUsuario(await banco(), { usuarioId }, async (tx) => (await tx.query<{ ok: boolean }>("select app.dispensa_vigente() ok")).rows[0]!.ok);
/** Pessoa com sessão, e-mail confirmado e segundo fator. Sem isso, não passa daqui. */
export const pessoa = cache(async () => {
  const u = await sessao();
  if (!u) redirect("/entrar");
  if (!u.twoFactorEnabled && !(await dispensada(u.id))) { if (await soPaciente(u.id)) redirect("/app"); redirect("/proteger-conta"); }
  return u;
});

/** Convites de equipe à espera desta pessoa, achados pelo e-mail confirmado. */
export const convitesDaEquipe = cache(async (usuarioId: string) => comoUsuario(await banco(), { usuarioId }, async (tx) =>
  (await tx.query<{ id: string; consultorio: string; funcao: Funcao }>("select * from app.meus_convites()")).rows));

/** Teste fechado: publicado, só abre consultório quem está em QUEM_ABRE. Sem isso, qualquer visitante usaria as chaves de IA e de e-mail. */
export function podeAbrir(email: string) {
  const lista = (process.env.QUEM_ABRE ?? "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  return lista.length ? lista.includes(email.toLowerCase()) : !process.env.VERCEL;
}

export const acesso = cache(async () => {
  const u = await pessoa();
  const lista = await comoUsuario(await banco(), { usuarioId: u.id }, async (tx) =>
    (await tx.query<{ consultorio_id: string; consultorio: string; funcao: Funcao; restricoes: string[]; liberacoes: string[] }>("select * from app.meus_acessos()")).rows);
  const a = lista[0];
  if (!a && (await convitesDaEquipe(u.id)).length) redirect("/convite");
  if (!a) redirect((await soPaciente(u.id)) ? "/app" : "/novo-consultorio");
  return { usuarioId: u.id, nome: u.name, email: u.email, consultorioId: a.consultorio_id, consultorio: a.consultorio, funcao: a.funcao, restricoes: a.restricoes, liberacoes: a.liberacoes };
});

export async function dados<T>(tarefa: (tx: Consultavel, quem: Awaited<ReturnType<typeof acesso>>) => Promise<T>): Promise<T> {
  const quem = await acesso();
  return comoUsuario(await banco(), quem, (tx) => tarefa(tx, quem));
}
/** O banco já recusa o que está fechado para a pessoa; a tela nem abre. */
export async function exigir(area: Area) { if (!permite(await acesso(), area)) notFound(); }
/** Contato com paciente é da nutricionista e da secretária, mesmo quando a estagiária cuida das cobranças. */
export async function semEstagiaria() { if ((await acesso()).funcao === "estagiaria") notFound(); }
