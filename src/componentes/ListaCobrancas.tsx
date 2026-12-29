import Link from "next/link";
import { dataBR, dataISO, reais } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { SQL_A_COBRAR } from "@/nucleo/cobranca";
import { Cobrar } from "./Cobrar";
export type ACobrar = { id: string; paciente_id: string; paciente: string; descricao: string; valor: string; vencimento: string; cobrado_em: string | null };
export const cobrancasDe = async (tx: Consultavel) => (await tx.query<ACobrar>(`select l.id, l.paciente_id, p.nome paciente, l.descricao, l.valor, l.vencimento::text, l.cobrado_em::text
  from app.lancamento l join app.paciente p on p.id = l.paciente_id where ${SQL_A_COBRAR} order by l.vencimento, lower(p.nome) limit 200`, [dataISO(new Date())])).rows;
export function ListaCobrancas({ lista }: { lista: ACobrar[] }) {
  const hoje = dataISO(new Date());
  return <ul className="lista">{lista.map((c) => <li key={c.id} className="linha"><div><Link className="nome" href={`/pacientes/${c.paciente_id}/programa`}>{c.paciente}</Link>
    <p className="suave">{c.descricao}. {c.vencimento < hoje ? `Venceu em ${dataBR(c.vencimento)}` : c.vencimento === hoje ? "Vence hoje" : `Vence em ${dataBR(c.vencimento)}`}{c.cobrado_em && `, última cobrança em ${dataBR(c.cobrado_em)}`}</p>
    {c.vencimento < hoje && <span className="situacao faltou">Atrasado</span>}</div>
    <div className="acoes"><strong className="numero">{reais(c.valor)}</strong><Cobrar id={c.id} /></div></li>)}</ul>;
}
