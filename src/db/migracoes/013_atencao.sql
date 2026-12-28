-- Resposta de risco no PHQ-9 vira tarefa com outro título, para não esperar a próxima consulta.
create or replace function app.publico_responder(p_hash text, p_respostas jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico;
begin
  select x.* into l from app.link_publico x where x.id = (app.link_valido(p_hash, 'pre_consulta')).id for update;
  if l.id is null or l.usado_em is not null then return false; end if;
  insert into app.formulario (consultorio_id, paciente_id, tipo, titulo, data, perguntas, respostas, origem, criado_por)
    values (l.consultorio_id, l.paciente_id, 'pre_consulta', l.conteudo ->> 'titulo', (now() at time zone 'America/Sao_Paulo')::date, l.conteudo -> 'perguntas', p_respostas, 'paciente', l.criado_por);
  insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, prazo, criado_por) values (l.consultorio_id, l.paciente_id, 'nutricionista',
    case when p_respostas ->> 'phq9_9' ~ '\([1-3]\)$' then 'Ler hoje: respostas que pedem atenção' else 'Ler a pré-consulta respondida' end,
    case when p_respostas ->> 'phq9_9' ~ '\([1-3]\)$' then (now() at time zone 'America/Sao_Paulo')::date end, l.criado_por);
  update app.link_publico set usado_em = now(), conteudo = '{}' where id = l.id;
  return true;
end $$;
