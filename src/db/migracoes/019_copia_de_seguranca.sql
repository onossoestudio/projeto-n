-- Cópia de segurança. Sai uma tabela por vez, só pelo papel do relógio, e o servidor cifra antes de mandar para fora.
create function app.rotina_copia_tabelas() returns table (tabela text)
language sql stable security definer set search_path = '' as $$
  select n.nspname || '.' || c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where c.relkind = 'r' and n.nspname in ('app', 'identidade')
     -- Sessões, códigos e contagens vencem sozinhos: guardar só aumentaria o risco.
     and n.nspname || '.' || c.relname not in ('identidade.sessao', 'identidade.verificacao', 'identidade.limite', 'app.limite_publico', 'app.envio', 'app.envio_parte', 'app.rotina_volta')
   order by 1
$$;
create function app.rotina_copia(p_tabela text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if p_tabela not in (select t.tabela from app.rotina_copia_tabelas() t) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %I.%I x', split_part(p_tabela, '.', 1), split_part(p_tabela, '.', 2)) into v;
  return v;
end $$;
create function app.ultima_copia() returns table (em timestamptz, falhou boolean)
language sql stable security definer set search_path = '' as $$
  select r.certo_em, r.falhou from app.rotina_volta r where r.nome = 'copia' and app.funcao_atual() = 'nutricionista'
$$;
revoke all on function app.rotina_copia_tabelas(), app.rotina_copia(text), app.ultima_copia() from public;
grant execute on function app.rotina_copia_tabelas(), app.rotina_copia(text) to app_rotina;
grant execute on function app.ultima_copia() to app_usuario;
