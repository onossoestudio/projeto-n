-- A nutricionista escolhe o que cada pessoa da equipe faz, já no convite. A escolha só fecha portas: nunca abre além da função.
alter table app.membro drop constraint membro_restricoes_check, add constraint membro_restricoes_check
  check (restricoes <@ array['agenda', 'cadastro', 'pre_consulta', 'recebimentos', 'anamnese', 'prontuario', 'avaliacoes', 'exames', 'planos', 'diario', 'biblioteca', 'contato']);
alter table app.convite add column restricoes text[] not null default '{}';
grant select (restricoes) on app.convite to app_usuario;

create function app.areas_da_funcao(p_funcao text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_funcao
    when 'secretaria' then array['agenda', 'cadastro', 'pre_consulta', 'recebimentos']
    when 'estagiaria' then array['anamnese', 'prontuario', 'avaliacoes', 'exames', 'planos', 'diario', 'biblioteca', 'contato']
    else '{}'::text[] end
$$;
alter table app.convite add constraint convite_restricoes_check check (restricoes <@ app.areas_da_funcao(funcao));

drop function app.criar_convite(text, text, date, text, text);
create function app.criar_convite(p_email text, p_funcao text, p_termino date, p_hash text, p_nome text default null, p_restricoes text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'codigo_invalido' using errcode = '22023'; end if;
  if p_funcao = 'estagiaria' and (p_termino is null or p_termino <= current_date or p_termino > current_date + 730) then
    raise exception 'termino_invalido' using errcode = '22023';
  end if;
  update app.convite set cancelado_em = now()
   where consultorio_id = app.consultorio_atual() and email = lower(btrim(p_email))
     and usado_em is null and cancelado_em is null;
  insert into app.convite (consultorio_id, email, funcao, termino, codigo_hash, criado_por, nome, restricoes)
    values (app.consultorio_atual(), lower(btrim(p_email)), p_funcao,
      case when p_funcao = 'estagiaria' then p_termino end, p_hash, app.usuario_atual(), nullif(btrim(p_nome), ''), coalesce(p_restricoes, '{}'))
    returning id into v_id;
  return v_id;
end $$;

create or replace function app.aceitar_convite(p_hash text, p_termo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v app.convite;
begin
  if p_termo is null or p_termo !~ '^\d{4}-\d{2}$' then raise exception 'falta_termo_sigilo' using errcode = '22023'; end if;
  select c.* into v from app.convite c
    join identidade.usuario u on u.id = app.usuario_atual()
      and lower(u.email) = c.email and u.email_verified and (u.two_factor_enabled or app.dispensa_vigente())
   where c.codigo_hash = p_hash and c.usado_em is null and c.cancelado_em is null and c.expira_em > now()
   for update of c;
  if not found or exists (select 1 from app.membro m
      where m.consultorio_id = v.consultorio_id and m.usuario_id = app.usuario_atual() and m.revogado_em is null) then
    raise exception 'convite_invalido' using errcode = '22023';
  end if;
  update app.convite set usado_em = now() where id = v.id;
  insert into app.membro (consultorio_id, usuario_id, funcao, termino, termo_versao, termo_em, restricoes)
    values (v.consultorio_id, app.usuario_atual(), v.funcao, v.termino, p_termo, now(), v.restricoes);
  return v.consultorio_id;
end $$;

-- Vale para quem já entrou e para o convite que ainda espera resposta.
create or replace function app.definir_restricoes(p_membro uuid, p_areas text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_funcao text; v_convite boolean := false;
begin
  perform app.exigir_funcao(array['nutricionista']);
  select m.funcao into v_funcao from app.membro m
   where m.id = p_membro and m.consultorio_id = app.consultorio_atual() and m.funcao <> 'nutricionista' and m.revogado_em is null for update;
  if not found then
    select c.funcao into v_funcao from app.convite c
     where c.id = p_membro and c.consultorio_id = app.consultorio_atual() and c.usado_em is null and c.cancelado_em is null for update;
    if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
    v_convite := true;
  end if;
  if p_areas is null or not p_areas <@ app.areas_da_funcao(v_funcao) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if v_convite then update app.convite set restricoes = p_areas where id = p_membro;
  else update app.membro set restricoes = p_areas where id = p_membro; end if;
end $$;

drop function app.meus_acessos();
create function app.meus_acessos() returns table (consultorio_id uuid, consultorio text, funcao text, restricoes text[])
language sql stable security definer set search_path = '' as $$
  select c.id, c.nome, m.funcao, m.restricoes
    from app.membro m join app.consultorio c on c.id = m.consultorio_id
   where m.usuario_id = app.usuario_atual() and m.revogado_em is null
     and (m.termino is null or m.termino >= (now() at time zone 'America/Sao_Paulo')::date)
   order by m.inicio
$$;

-- A conferência fica na tabela, então vale também para as funções que escrevem em nome da pessoa.
-- Paciente, link público e rotina não têm função na equipe e seguem as regras deles.
create function app.exigir_area() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if app.funcao_atual() is not null and not app.permitido(tg_argv[0]) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
do $$ declare t text; begin
  foreach t in array array['consulta', 'bloqueio_agenda', 'lista_espera', 'oferta_vaga', 'pedido_horario'] loop
    execute format('create trigger a_area before insert or update or delete on app.%I for each row execute function app.exigir_area(''agenda'')', t);
  end loop;
  foreach t in array array['paciente', 'termo_aceite', 'vinculo_familiar'] loop
    execute format('create trigger a_area before insert or update or delete on app.%I for each row execute function app.exigir_area(''cadastro'')', t);
  end loop;
  foreach t in array array['alimento', 'medida_caseira', 'receita', 'grupo_equivalente'] loop
    execute format('create trigger a_area before insert or update or delete on app.%I for each row execute function app.exigir_area(''biblioteca'')', t);
  end loop;
  foreach t in array array['registro_diario', 'comentario_diario', 'monitoramento', 'envio_monitoramento'] loop
    execute format('create policy area_diario on app.%I as restrictive for select to app_usuario using ((select app.permitido(''diario'')))', t);
  end loop;
end $$;
create trigger a_area_pre before insert or update on app.link_publico for each row when (new.tipo = 'pre_consulta') execute function app.exigir_area('pre_consulta');
create trigger a_area_chamada before insert or update on app.link_publico for each row when (new.tipo = 'chamada') execute function app.exigir_area('agenda');

-- O anexo segue a área a que pertence.
create policy area_do_anexo on app.arquivo as restrictive for all to app_usuario
  using (case when categoria = 'foto_avaliacao' then (select app.permitido('avaliacoes')) when categoria in ('exame', 'laudo') then (select app.permitido('exames'))
    when categoria = 'foto_refeicao' then (select app.permitido('diario')) else true end)
  with check (case when categoria = 'foto_avaliacao' then (select app.permitido('avaliacoes')) when categoria in ('exame', 'laudo') then (select app.permitido('exames'))
    when categoria = 'foto_refeicao' then (select app.permitido('diario')) else true end);

revoke execute on function app.areas_da_funcao(text), app.criar_convite(text, text, date, text, text, text[]), app.meus_acessos(), app.exigir_area() from public;
grant execute on function app.criar_convite(text, text, date, text, text, text[]), app.meus_acessos() to app_usuario;
