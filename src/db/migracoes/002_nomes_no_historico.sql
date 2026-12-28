-- O histórico precisa mostrar o nome também de quem já saiu da equipe. Só a nutricionista consulta.
create function app.nomes_do_historico() returns table (usuario_id text, nome text)
language sql stable security definer set search_path = '' as $$
  select distinct m.usuario_id, u.name
    from app.membro m join identidade.usuario u on u.id = m.usuario_id
   where m.consultorio_id = app.consultorio_atual() and app.funcao_atual() = 'nutricionista'
$$;
revoke execute on function app.nomes_do_historico() from public;
grant execute on function app.nomes_do_historico() to app_usuario;
