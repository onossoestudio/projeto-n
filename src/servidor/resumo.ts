import "server-only";
import { FUSO, dataISO, type Funcao } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { permite } from "@/nucleo/equipe";
import { feriado } from "@/nucleo/feriados";
import { aniversarios, motivosDe, naPrimeiraSemana, quemChamar } from "./atencao";
export type NoResumo = { id: string; paciente_id: string; nome: string; inicio: Date; situacao: string; online: boolean };
export type Atencao = { id: string; nome: string; motivo: string };
/** O dia de quem abriu o app. Cada função recebe só o que já poderia ver nas telas próprias. */
export async function resumoDe(tx: Consultavel, quem: { funcao: Funcao; restricoes: string[] }) {
  const hoje = dataISO(new Date()), nutri = quem.funcao === "nutricionista", contato = quem.funcao !== "estagiaria";
  const consultas = (await tx.query<NoResumo>(`select c.id, c.paciente_id, p.nome, c.inicio, c.situacao, c.modalidade = 'online' online from app.consulta c join app.paciente p on p.id = c.paciente_id
    where (c.inicio at time zone $1)::date = $2::date and c.situacao <> 'cancelada' order by c.inicio`, [FUSO, hoje])).rows;
  const novos = nutri ? await naPrimeiraSemana(tx, hoje) : [], chamar = contato ? await quemChamar(tx, hoje) : [];
  // Uma pessoa aparece uma vez só, pelo motivo mais recente.
  const atencao = new Map<string, Atencao>();
  for (const n of novos) atencao.set(n.id, { id: n.id, nome: n.nome, motivo: `Recebeu o plano há ${n.dias} dias. Pergunte como foi.` });
  for (const r of chamar) if (!atencao.has(r.id)) atencao.set(r.id, { id: r.id, nome: r.nome, motivo: motivosDe(r, hoje)[0] ?? "" });
  return { hoje, clinica: quem.funcao !== "secretaria", contato, consultas, atencao: [...atencao.values()], anivers: contato ? await aniversarios(tx, hoje, 0) : [], feriado: feriado(hoje), cobra: permite(quem, "recebimentos") };
}
export type Resumo = Awaited<ReturnType<typeof resumoDe>>;
