"use server";
import { z } from "zod";
import { dados } from "./contexto";
export type Achado = { id: string; nome: string; nota: string };
/** Procura pelo nome, sem acento. O banco só devolve quem esta pessoa pode ver. */
export async function buscarPacientes(termo: string): Promise<Achado[]> {
  const r = z.string().trim().min(2).max(80).safeParse(termo);
  if (!r.success) return [];
  const busca = `%${r.data.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
  try {
    return await dados(async (tx) => (await tx.query<{ id: string; nome: string; idade: number | null; arquivado: boolean }>(`select id, nome, extract(year from age(nascimento))::int idade, arquivado_em is not null arquivado from app.paciente
      where translate(lower(nome || ' ' || coalesce(como_chamar, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') like $1 and excluido_em is null order by arquivado_em is not null, lower(nome) limit 6`, [busca])).rows
      .map((p) => ({ id: p.id, nome: p.nome, nota: [p.idade === null ? "" : `${p.idade} anos`, p.arquivado ? "arquivado" : ""].filter(Boolean).join(", ") })));
  } catch { return []; }
}
