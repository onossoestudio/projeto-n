import Link from "next/link";
import { notFound } from "next/navigation";
import { dataISO, maiuscula, reais } from "@/comum";
import { GraficoAno, PorCategoria } from "@/componentes/GraficoAno";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Relatório" };
type M = { mes: string; recebido: string; despesas: string; realizadas: number; faltas: number; canceladas: number; novos: number };
export default async function Relatorio({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const pedido = (await searchParams).ano ?? "", este = Number(dataISO(new Date()).slice(0, 4)), ano = /^20\d{2}$/.test(pedido) ? Number(pedido) : este;
  const { meses, doAno, categorias } = await dados(async (tx) => ({
    doAno: (await tx.query<{ m: number; tipo: string; total: string }>("select extract(month from pago_em)::int m, tipo, sum(valor) total from app.lancamento where cancelado_em is null and pago_em >= make_date($1::int, 1, 1) and pago_em < make_date($1::int + 1, 1, 1) group by 1, 2", [ano])).rows,
    categorias: (await tx.query<{ nome: string; total: string }>("select coalesce(min(categoria), 'Sem categoria') nome, sum(valor) total from app.lancamento where tipo = 'saida' and cancelado_em is null and pago_em >= make_date($1::int, 1, 1) and pago_em < make_date($1::int + 1, 1, 1) group by lower(btrim(categoria)) order by 2 desc", [ano])).rows.map((c) => ({ nome: c.nome, total: Number(c.total) })),
    meses: (await tx.query<M>(`select to_char(m, 'MM/YYYY') mes,
      (select coalesce(sum(valor), 0) from app.lancamento where tipo = 'entrada' and cancelado_em is null and date_trunc('month', pago_em) = m) recebido,
      (select coalesce(sum(valor), 0) from app.lancamento where tipo = 'saida' and cancelado_em is null and date_trunc('month', pago_em) = m) despesas,
      (select count(*)::int from app.consulta c join app.paciente p on p.id = c.paciente_id where not p.demonstracao and c.situacao = 'realizada' and date_trunc('month', c.inicio at time zone 'America/Sao_Paulo') = m) realizadas,
      (select count(*)::int from app.consulta c join app.paciente p on p.id = c.paciente_id where not p.demonstracao and c.situacao = 'faltou' and date_trunc('month', c.inicio at time zone 'America/Sao_Paulo') = m) faltas,
      (select count(*)::int from app.consulta c join app.paciente p on p.id = c.paciente_id where not p.demonstracao and c.situacao = 'cancelada' and date_trunc('month', c.inicio at time zone 'America/Sao_Paulo') = m) canceladas,
      (select count(*)::int from app.paciente p where not p.demonstracao and p.excluido_em is null and date_trunc('month', p.criado_em at time zone 'America/Sao_Paulo') = m) novos
    from generate_series(date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '11 months', date_trunc('month', now() at time zone 'America/Sao_Paulo'), interval '1 month') m order by m desc`)).rows,
  }));
  const soma = (tipo: string, m?: number) => doAno.filter((x) => x.tipo === tipo && (!m || x.m === m)).reduce((s, x) => s + Math.round(Number(x.total) * 100), 0) / 100;
  const nomes = Array.from({ length: 12 }, (_, i) => maiuscula(new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(ano, i, 1)))));
  return <><section className="bloco"><div className="linha"><h2>Ano de {ano}</h2><div className="acoes"><Link className="botao discreto" href={`/gestao/relatorio?ano=${ano - 1}`}>Ano anterior</Link>{ano < este && <Link className="botao discreto" href={`/gestao/relatorio?ano=${ano + 1}`}>Próximo ano</Link>}</div></div>
      <dl className="resumo"><div><dt>Recebido</dt><dd>{reais(soma("entrada"))}</dd></div><div><dt>Despesas</dt><dd>{reais(soma("saida"))}</dd></div><div><dt>Saldo</dt><dd>{reais(soma("entrada") - soma("saida"))}</dd></div></dl>
      <GraficoAno ano={ano} meses={nomes.map((nome, i) => ({ nome, recebido: soma("entrada", i + 1), despesas: soma("saida", i + 1) }))} /></section>
    <section className="bloco"><h2>Para onde vai o dinheiro</h2>{categorias.length ? <PorCategoria lista={categorias} /> : <p className="vazio">Nenhuma despesa paga em {ano}.</p>}</section>
    <section className="bloco"><h2>Últimos 12 meses</h2><p className="suave">Conta o que foi pago em cada mês. Notas e balanço ficam com o contador.</p>
    <div className="rolagem"><table><thead><tr><th>Mês</th><th>Recebido</th><th>Despesas</th><th>Saldo</th><th>Consultas</th><th>Faltas</th><th>Canceladas</th><th>Pacientes novos</th></tr></thead>
      <tbody>{meses.map((m) => <tr key={m.mes}><td className="numero">{m.mes}</td><td className="numero">{reais(m.recebido)}</td><td className="numero">{reais(m.despesas)}</td><td className="numero">{reais(Number(m.recebido) - Number(m.despesas))}</td><td className="numero">{m.realizadas}</td><td className="numero">{m.faltas}</td><td className="numero">{m.canceladas}</td><td className="numero">{m.novos}</td></tr>)}</tbody></table></div></section></>;
}
