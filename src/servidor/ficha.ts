import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { dados, type Funcao } from "./contexto";

export type PacienteFicha = {
  id: string; nome: string; como_chamar: string | null; nascimento: string | null; sexo: "feminino" | "masculino" | null; email: string | null; telefone: string | null;
  anotacao_administrativa: string | null; aceita_whatsapp: boolean; aceita_email: boolean; recusa_estagiaria: boolean; arquivado_em: Date | null; idade: number | null; meses: number | null; tags: string[]; demonstracao: boolean;
};
export type Area = "recebimentos" | "anamnese" | "prontuario" | "avaliacoes" | "exames" | "planos" | "contato";
/** Paciente que esta pessoa pode ver, ou página não encontrada. */
export const ficha = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) notFound();
  const d = await dados(async (tx, quem) => {
    const p = (await tx.query<PacienteFicha>(
      `select id, nome, como_chamar, nascimento::text, sexo, email, telefone, anotacao_administrativa, aceita_whatsapp, aceita_email, recusa_estagiaria, arquivado_em, tags, demonstracao,
         extract(year from age(nascimento))::int idade, (extract(year from age(nascimento)) * 12 + extract(month from age(nascimento)))::int meses from app.paciente where id = $1`, [id])).rows[0];
    const restricoes = (await tx.query<{ restricoes: string[] }>("select restricoes from app.membro where usuario_id = $1 and revogado_em is null", [quem.usuarioId])).rows[0]?.restricoes ?? [];
    return p && { p, funcao: quem.funcao as Funcao, restricoes };
  });
  if (!d) notFound();
  const clinica = d.funcao !== "secretaria";
  const pode = (a: Area) => (a === "recebimentos" ? d.funcao !== "estagiaria" : a === "contato" ? true : clinica) && (d.funcao === "nutricionista" || !d.restricoes.includes(a));
  return { ...d, pode, nutri: d.funcao === "nutricionista", clinica };
});
