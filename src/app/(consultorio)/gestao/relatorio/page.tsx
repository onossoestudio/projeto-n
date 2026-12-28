import { notFound } from "next/navigation";
import { reais } from "@/comum";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Relatório" };
type M = { mes: string; recebido: string; despesas: string; realizadas: number; faltas: number; canceladas: number; novos: number };
export default async function Relatorio() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const meses = await dados(async (tx) => (await tx.query<M>(`select to_char(m, 'MM/YYYY') mes,
      (select coalesce(sum(valor), 0) from app.lancamento where tipo = 'entrada' and cancelado_em is null and date_trunc('month', pago_em) = m) recebido,
      (select coalesce(sum(valor), 0) from app.lancamento where tipo = 'saida' and cancelado_em is null and date_trunc('month', pago_em) = m) despesas,
      (select count(*)::int from app.consulta c join app.paciente p on p.id = c.paciente_id where not p.demonstracao and c.situacao = 'realizada' and date_trunc('month', c.inicio at time zone 'America/Sao_Paulo') = m) realizadas,
      (select count(*)::int from app.consulta c join app.paciente p on p.id = c.paciente_id where not p.demonstracao and c.situacao = 'faltou' and date_trunc('month', c.inicio at time zone 'America/Sao_Paulo') = m) faltas,
      (select count(*)::int from app.consulta c join app.paciente p on p.id = c.paciente_id where not p.demonstracao and c.situacao = 'cancelada' and date_trunc('month', c.inicio at time zone 'America/Sao_Paulo') = m) canceladas,
      (select count(*)::int from app.paciente p where not p.demonstracao and date_trunc('month', p.criado_em at time zone 'America/Sao_Paulo') = m) novos
    from generate_series(date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '11 months', date_trunc('month', now() at time zone 'America/Sao_Paulo'), interval '1 month') m order by m desc`)).rows);
  return <section className="bloco"><h2>Últimos 12 meses</h2><p className="suave">Conta o que foi pago em cada mês. Notas e balanço ficam com o contador.</p>
    <div className="rolagem"><table><thead><tr><th>Mês</th><th>Recebido</th><th>Despesas</th><th>Saldo</th><th>Consultas</th><th>Faltas</th><th>Canceladas</th><th>Pacientes novos</th></tr></thead>
      <tbody>{meses.map((m) => <tr key={m.mes}><td className="numero">{m.mes}</td><td className="numero">{reais(m.recebido)}</td><td className="numero">{reais(m.despesas)}</td><td className="numero">{reais(Number(m.recebido) - Number(m.despesas))}</td><td className="numero">{m.realizadas}</td><td className="numero">{m.faltas}</td><td className="numero">{m.canceladas}</td><td className="numero">{m.novos}</td></tr>)}</tbody></table></div></section>;
}
