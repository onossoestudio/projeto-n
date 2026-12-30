/** Quem ouvir: a consulta mais recente de cada pessoa e o serviço que terminou. Uma linha por pessoa. */
export const SQL_PEDIR = `select distinct on (x.paciente_id) x.*, exists (select 1 from app.link_publico k where k.tipo = 'pesquisa' and k.alvo_id = x.alvo and k.usado_em is null and k.cancelado_em is null and k.expira_em > now()) enviado from (
    select g.id alvo, 'programa' motivo, g.paciente_id, p.nome, g.fim::text quando, 0 ordem from app.programa_paciente g join app.paciente p on p.id = g.paciente_id
     where p.arquivado_em is null and not p.demonstracao and g.fim between (now() at time zone 'America/Sao_Paulo')::date - 30 and (now() at time zone 'America/Sao_Paulo')::date + 15
    union all select c.id, 'consulta', c.paciente_id, p.nome, (c.inicio at time zone 'America/Sao_Paulo')::date::text, 1 from app.consulta c join app.paciente p on p.id = c.paciente_id
     where p.arquivado_em is null and not p.demonstracao and c.situacao = 'realizada' and c.inicio > now() - interval '14 days') x
   where not exists (select 1 from app.satisfacao s where s.alvo_id = x.alvo or s.paciente_id = x.paciente_id and s.criado_em > now() - interval '30 days')
   order by x.paciente_id, x.ordem, x.quando desc limit 100`;
export const NOTAS = ["Muito ruim", "Ruim", "Razoável", "Bom", "Muito bom"] as const;
