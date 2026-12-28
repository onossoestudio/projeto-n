import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { dados } from "./contexto";
/** Um item da ficha certa. As colunas vêm do código, nunca da pessoa. */
export async function item<T>(tabela: string, paciente: string, id: string, colunas: string): Promise<T & { versao: string }> {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(paciente).success) notFound();
  const l = await dados(async (tx) => (await tx.query(`select ${colunas}, atualizado_em::text versao from app.${tabela} where id = $1 and paciente_id = $2`, [id, paciente])).rows[0]);
  if (!l) notFound();
  return l as T & { versao: string };
}
/** Item da biblioteca do consultório, sem paciente. */
export async function itemSolto<T>(tabela: string, id: string, colunas: string): Promise<T & { versao: string }> {
  if (!z.uuid().safeParse(id).success) notFound();
  const l = await dados(async (tx) => (await tx.query(`select ${colunas}, atualizado_em::text versao from app.${tabela} where id = $1 and consultorio_id is not null`, [id])).rows[0]);
  if (!l) notFound();
  return l as T & { versao: string };
}
