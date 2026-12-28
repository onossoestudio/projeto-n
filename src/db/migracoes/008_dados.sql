-- Exportação registrada no histórico. Só a nutricionista leva os dados embora.
create function app.registrar_exportacao(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_paciente is not null and not app.paciente_visivel(p_paciente) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id)
    values (app.consultorio_atual(), app.usuario_atual(), 'exportou', case when p_paciente is null then 'exportacao' else 'paciente' end, coalesce(p_paciente::text, app.consultorio_atual()::text));
end $$;
revoke execute on function app.registrar_exportacao(uuid) from public;
grant execute on function app.registrar_exportacao(uuid) to app_usuario;
