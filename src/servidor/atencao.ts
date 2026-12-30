import "server-only";
import { dataBR, somarDias } from "@/comum";
import type { Consultavel } from "@/db/conexao";
type Pessoa = { id: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean };
export type Chamar = Pessoa & { ultima: string | null; faltou: string | null; saldo: number | null; consultas: number | null; fim: string | null; intervalo: number };
/** Quem não tem consulta marcada e passou do prazo, faltou ou está com programa acabando. */
export const quemChamar = async (tx: Consultavel, hoje: string) => (await tx.query<Chamar>(`select * from (
    select p.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, g.saldo, g.consultas, g.fim::text,
      (select max((c.inicio at time zone 'America/Sao_Paulo')::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'realizada') ultima,
      (select max((c.inicio at time zone 'America/Sao_Paulo')::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'faltou') faltou,
      coalesce(g.intervalo_dias, (select (regras ->> 'retorno_dias')::int from app.consultorio), 30) intervalo
    from app.paciente p left join lateral (select x.fim, x.intervalo_dias, x.consultas, x.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = x.id)::int saldo
      from app.programa_paciente x where x.paciente_id = p.id and x.encerrado_em is null and x.fim >= $1::date order by x.fim limit 1) g on true
    where p.arquivado_em is null and not p.demonstracao
      and not exists (select 1 from app.consulta c where c.paciente_id = p.id and c.situacao in ('agendada', 'confirmada') and c.inicio > now())
      and not exists (select 1 from app.retorno_adiado a where a.paciente_id = p.id and a.ate > $1::date)) x
    where x.ultima::date + x.intervalo <= $1::date or x.faltou > coalesce(x.ultima, '') or (x.saldo > 0 or x.consultas = 0) and x.fim::date - 15 <= $1::date
    order by coalesce(x.ultima, x.faltou) limit 200`, [hoje])).rows;
export const motivosDe = (r: Chamar, hoje: string) => [r.faltou && r.faltou > (r.ultima ?? "") && `Faltou em ${dataBR(r.faltou)}.`, r.ultima && somarDias(r.ultima, r.intervalo) <= hoje && `Retorno previsto para ${dataBR(somarDias(r.ultima, r.intervalo))}.`,
  (r.saldo || r.consultas === 0) && r.fim && somarDias(r.fim, -15) <= hoje && `Serviço termina em ${dataBR(r.fim)}${r.saldo ? ` com ${r.saldo} ${r.saldo === 1 ? "consulta" : "consultas"} no saldo` : ""}.`].filter((m): m is string => !!m);

export type Novo = Pessoa & { tarefa: string; dias: number; observar: string | null };
/** Quem recebeu o plano há 5 dias ou mais e ainda não foi perguntado. Some quando a tarefa é concluída. */
export const naPrimeiraSemana = async (tx: Consultavel, hoje: string) => (await tx.query<Novo>(`
    select t.id tarefa, p.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, ($1::date - (t.criado_em at time zone 'America/Sao_Paulo')::date)::int dias, (select c.observar from app.cuidado c where c.paciente_id = p.id) observar
      from app.tarefa t join app.paciente p on p.id = t.paciente_id
     where t.titulo = 'Perguntar como foi a primeira semana' and t.concluida_em is null and p.arquivado_em is null and not p.demonstracao
       and (t.criado_em at time zone 'America/Sao_Paulo')::date <= $1::date - 5 order by t.criado_em limit 100`, [hoje])).rows;

export type Aniversario = Pessoa & { dia: string; faz: number };
/** Aniversários de hoje até o número de dias pedido. Quem nasceu em 29 de fevereiro comemora em 1º de março nos anos comuns. */
export const aniversarios = async (tx: Consultavel, hoje: string, dias: number) => (await tx.query<Aniversario>(`
    select p.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, d::date::text dia, (extract(year from d) - extract(year from p.nascimento))::int faz
      from generate_series($1::date, $1::date + $2::int, interval '1 day') d
      join app.paciente p on to_char(p.nascimento, 'MMDD') = to_char(d, 'MMDD')
        or (to_char(p.nascimento, 'MMDD') = '0229' and to_char(d, 'MMDD') = '0301' and to_char(d - interval '1 day', 'MMDD') = '0228')
     where p.arquivado_em is null and not p.demonstracao and extract(year from d) > extract(year from p.nascimento) order by d, lower(p.nome) limit 200`, [hoje, dias])).rows;
