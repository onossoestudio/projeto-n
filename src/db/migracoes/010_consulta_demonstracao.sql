-- Consulta passada de ficha fictícia. Já nasce realizada: não gera cobrança, tarefa nem desconto de programa.
create function app.consulta_demonstracao(p_paciente uuid, p_inicio timestamptz, p_tipo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_inicio > now() - interval '1 hour' or not exists (
    select 1 from app.paciente p where p.id = p_paciente and p.consultorio_id = app.consultorio_atual() and p.demonstracao) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  -- Horário já usado por uma consulta de verdade: a fictícia fica de fora.
  if exists (select 1 from app.consulta c where c.consultorio_id = app.consultorio_atual() and c.situacao in ('agendada', 'confirmada', 'realizada')
      and c.inicio < p_inicio + interval '1 hour' and c.fim > p_inicio)
    or exists (select 1 from app.bloqueio_agenda b where b.consultorio_id = app.consultorio_atual()
      and b.inicio < p_inicio + interval '1 hour' and b.fim > p_inicio) then return; end if;
  insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, situacao, criado_por)
    values (app.consultorio_atual(), p_paciente, p_tipo, 'presencial', p_inicio, p_inicio + interval '1 hour', 'realizada', app.usuario_atual());
end $$;
revoke all on function app.consulta_demonstracao(uuid, timestamptz, text) from public;
grant execute on function app.consulta_demonstracao(uuid, timestamptz, text) to app_usuario;
