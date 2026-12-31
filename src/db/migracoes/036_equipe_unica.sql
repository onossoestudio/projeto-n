-- Secretária e estagiária viram uma função só: equipe. O que cada pessoa faz é decidido pela nutricionista, chave por chave.
-- As regras deixam de perguntar o cargo e passam a perguntar a chave. Sem chave ligada, é não.
create or replace function app.areas_da_funcao(p_funcao text) returns text[]
language sql immutable set search_path = '' as $$ select '{}'::text[] $$;
alter table app.membro drop constraint membro_liberacoes_check, drop constraint membro_funcao_check, drop constraint membro_check;
alter table app.convite drop constraint convite_liberacoes_check, drop constraint convite_funcao_check, drop constraint convite_check;
alter table app.tarefa drop constraint tarefa_destinada_a_check;
do $$ declare r record; begin
  for r in select conrelid::regclass::text t, conname n from pg_catalog.pg_constraint
    where contype = 'c' and conrelid in ('app.membro'::regclass, 'app.convite'::regclass) and pg_catalog.pg_get_constraintdef(oid) like '%restricoes%' loop
    execute format('alter table %s drop constraint %I', r.t, r.n);
  end loop;
end $$;

-- Cada pessoa continua com o que já fazia. Leitura clínica aberta para secretária não vira escrita sozinha: fica fechada até a nutricionista ligar.
create function pg_temp.chaves(p_funcao text, p_fechadas text[], p_abertas text[]) returns text[] language sql as $$
  select coalesce(array_agg(distinct a), '{}') from (
    select unnest(case p_funcao when 'secretaria' then array['agenda', 'cadastro', 'pre_consulta', 'recebimentos']
      else array['anamnese', 'prontuario', 'avaliacoes', 'exames', 'planos', 'diario', 'biblioteca'] end) a
    except select unnest(p_fechadas)
    union select x from unnest(p_abertas) x where p_funcao = 'estagiaria' or x in ('assistente', 'lixeira')) s
$$;
update app.membro set liberacoes = pg_temp.chaves(funcao, restricoes, liberacoes), restricoes = '{}', funcao = 'equipe' where funcao <> 'nutricionista';
update app.convite set liberacoes = pg_temp.chaves(funcao, restricoes, liberacoes), restricoes = '{}', funcao = 'equipe';
update app.tarefa set destinada_a = 'equipe' where destinada_a <> 'nutricionista';

create or replace function app.extras_da_funcao(p_funcao text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_funcao when 'equipe' then array['agenda', 'cadastro', 'pre_consulta', 'recebimentos', 'anamnese', 'prontuario', 'avaliacoes', 'exames',
    'planos', 'diario', 'biblioteca', 'notas', 'documentos', 'recusas', 'assistente', 'lixeira'] else '{}'::text[] end
$$;
alter table app.membro add constraint membro_funcao_check check (funcao in ('nutricionista', 'equipe')),
  add constraint membro_liberacoes_check check (liberacoes <@ app.extras_da_funcao(funcao)), add constraint membro_restricoes_check check (restricoes = '{}');
alter table app.convite add constraint convite_funcao_check check (funcao = 'equipe'),
  add constraint convite_liberacoes_check check (liberacoes <@ app.extras_da_funcao(funcao)), add constraint convite_restricoes_check check (restricoes = '{}');
alter table app.tarefa add constraint tarefa_destinada_a_check check (destinada_a in ('nutricionista', 'equipe'));

-- ---------------------------------------------------------------- quem vê o paciente
-- A equipe vê a ficha para marcar e falar com a pessoa. A parte clínica respeita quem não quer a equipe no atendimento.
create or replace function app.paciente_visivel(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.funcao_atual() is not null and exists (select 1 from app.paciente p where p.id = p_id and p.consultorio_id = app.consultorio_atual())
$$;
create function app.clinica_visivel(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.funcao_atual() is not null and exists (select 1 from app.paciente p where p.id = p_id and p.consultorio_id = app.consultorio_atual()
    and (not p.recusa_estagiaria or app.permitido('recusas')))
$$;
revoke execute on function app.clinica_visivel(uuid) from public;
grant execute on function app.clinica_visivel(uuid) to app_usuario;

-- ---------------------------------------------------------------- regras por chave
create function pg_temp.regra(p_tabela text, p_nome text, p_para text, p_usa text, p_confere text default null) returns void language plpgsql as $$
begin
  execute format('drop policy if exists %I on app.%I', p_nome, p_tabela);
  execute format('create policy %I on app.%I for %s to app_usuario', p_nome, p_tabela, p_para)
    || case when p_usa is not null then ' using (consultorio_id = app.consultorio_atual() and ' || p_usa || ')' else '' end
    || case when p_confere is not null then ' with check (consultorio_id = app.consultorio_atual()' || p_confere || ')' else '' end;
end $$;
create function pg_temp.pode(variadic p_areas text[]) returns text language sql as $$
  select '(' || string_agg(format('(select app.permitido(%L))', a), ' or ') || ')' from unnest(p_areas) a
$$;
do $$
declare v text[]; t text; meu text := ' and criado_por = app.usuario_atual() and ';
  ficha text := ' and (paciente_id is null or app.paciente_visivel(paciente_id))'; clinica text := ' and (paciente_id is null or app.clinica_visivel(paciente_id))';
  nutri text := '(select app.funcao_atual()) = ''nutricionista'''; categoria text; ler text; escrever text;
begin
  -- Lê, cria rascunho e altera. Aprovar continua só da nutricionista, na trava da tabela.
  foreach v slice 1 in array array[['avaliacao', 'avaliacoes'], ['calculo_energetico', 'avaliacoes'], ['gestacao', 'avaliacoes'], ['coleta', 'exames'], ['plano', 'planos'], ['encaminhamento', 'prontuario']] loop
    execute format('drop policy if exists ler_liberado on app.%I', v[1]);
    perform pg_temp.regra(v[1], 'ler', 'select', pg_temp.pode(v[2]) || clinica);
    perform pg_temp.regra(v[1], 'criar', 'insert', null, meu || pg_temp.pode(v[2]) || clinica);
    perform pg_temp.regra(v[1], 'alterar', 'update', pg_temp.pode(v[2]) || clinica, '');
  end loop;
  -- Só leitura para a equipe.
  foreach v slice 1 in array array[['formulario', 'anamnese'], ['registro_clinico', 'prontuario'], ['versao_registro', 'prontuario'], ['revisao_plano', 'planos'], ['conduta', 'planos'],
    ['conferencia_alergia', 'planos'], ['registro_diario', 'diario'], ['comentario_diario', 'diario'], ['monitoramento', 'diario'], ['envio_monitoramento', 'diario'], ['ajuste_app', 'diario']] loop
    execute format('drop policy if exists ler_liberado on app.%I', v[1]);
    perform pg_temp.regra(v[1], 'ler', 'select', pg_temp.pode(v[2]) || clinica);
  end loop;
  drop policy ler_liberado on app.cuidado;
  perform pg_temp.regra('cuidado', 'ler', 'select', pg_temp.pode('anamnese', 'prontuario', 'planos') || clinica);
  perform pg_temp.regra('documento', 'ler_liberado', 'select', 'estado = ''emitido'' and ' || pg_temp.pode('documentos') || clinica);
  perform pg_temp.regra('nota', 'ler_liberado', 'select', 'arquivado_em is null and ' || pg_temp.pode('notas') || clinica);
  perform pg_temp.regra('entrega', 'ler', 'select', 'case when tipo = ''documento'' then ' || pg_temp.pode('documentos') || ' when tipo = ''avaliacao'' then ' || pg_temp.pode('avaliacoes')
    || ' when tipo = ''exame'' then ' || pg_temp.pode('exames') || ' else ' || pg_temp.pode('planos') || ' end' || clinica);

  -- Biblioteca: quem monta plano precisa ler. Cadastrar é de quem tem a chave da Biblioteca.
  foreach t in array array['alimento', 'medida_caseira', 'receita', 'grupo_equivalente'] loop
    execute format('drop policy if exists ler_liberado on app.%I', t); execute format('drop policy ler on app.%I', t);
    execute format('create policy ler on app.%I for select to app_usuario using ((consultorio_id is null or consultorio_id = app.consultorio_atual()) and %s)', t, pg_temp.pode('biblioteca', 'planos'));
    perform pg_temp.regra(t, 'criar', 'insert', null, meu || pg_temp.pode('biblioteca'));
    perform pg_temp.regra(t, 'alterar', 'update', pg_temp.pode('biblioteca'), '');
  end loop;
  perform pg_temp.regra('medida_caseira', 'apagar', 'delete', pg_temp.pode('biblioteca'));
  perform pg_temp.regra('modelo', 'ler', 'select', '((tipo = ''mensagem'' and (select app.funcao_atual()) is not null) or ' || pg_temp.pode('biblioteca', 'planos', 'anamnese') || ')');

  -- Agenda
  perform pg_temp.regra('bloqueio_agenda', 'criar', 'insert', null, meu || pg_temp.pode('agenda'));
  perform pg_temp.regra('bloqueio_agenda', 'apagar', 'delete', pg_temp.pode('agenda'));
  perform pg_temp.regra('consulta', 'criar', 'insert', null, ' and situacao = ''agendada''' || meu || pg_temp.pode('agenda') || ficha);
  perform pg_temp.regra('consulta', 'alterar', 'update', pg_temp.pode('agenda'), '');
  perform pg_temp.regra('lista_espera', 'ler', 'select', pg_temp.pode('agenda') || ficha);
  perform pg_temp.regra('lista_espera', 'criar', 'insert', null, meu || pg_temp.pode('agenda') || ficha);
  perform pg_temp.regra('lista_espera', 'alterar', 'update', pg_temp.pode('agenda') || ficha, '');
  perform pg_temp.regra('oferta_vaga', 'ler', 'select', pg_temp.pode('agenda') || ficha);
  perform pg_temp.regra('pedido_horario', 'ler', 'select', pg_temp.pode('agenda'));
  perform pg_temp.regra('retorno_adiado', 'tudo', 'all', pg_temp.pode('agenda') || ficha, meu || pg_temp.pode('agenda') || ficha);
  perform pg_temp.regra('pagina_publica', 'ler', 'select', pg_temp.pode('agenda', 'cadastro'));

  -- Cadastro e contato
  perform pg_temp.regra('paciente', 'ler', 'select', '(select app.funcao_atual()) is not null');
  perform pg_temp.regra('paciente', 'criar', 'insert', null, meu || pg_temp.pode('cadastro'));
  perform pg_temp.regra('paciente', 'alterar', 'update', pg_temp.pode('cadastro'), '');
  perform pg_temp.regra('termo_aceite', 'ler', 'select', pg_temp.pode('cadastro', 'agenda'));
  perform pg_temp.regra('termo_aceite', 'criar', 'insert', null, ' and registrado_por = app.usuario_atual() and ' || pg_temp.pode('cadastro'));
  perform pg_temp.regra('termo_aceite', 'alterar', 'update', pg_temp.pode('cadastro'), '');
  perform pg_temp.regra('vinculo_familiar', 'ler', 'select', '(select app.funcao_atual()) is not null');
  perform pg_temp.regra('vinculo_familiar', 'criar', 'insert', null, meu || pg_temp.pode('cadastro'));
  perform pg_temp.regra('vinculo_familiar', 'alterar', 'update', pg_temp.pode('cadastro'), '');
  perform pg_temp.regra('vinculo_familiar', 'apagar', 'delete', pg_temp.pode('cadastro'));
  perform pg_temp.regra('interessado', 'ler', 'select', pg_temp.pode('cadastro') || ficha);
  perform pg_temp.regra('interessado', 'criar', 'insert', null, meu || pg_temp.pode('cadastro') || ficha);
  perform pg_temp.regra('interessado', 'alterar', 'update', pg_temp.pode('cadastro') || ficha, '');
  perform pg_temp.regra('acesso_app', 'ler', 'select', pg_temp.pode('cadastro') || ficha);
  perform pg_temp.regra('mensagem', 'ler', 'select', pg_temp.pode('cadastro', 'agenda', 'pre_consulta') || ' and app.paciente_visivel(paciente_id)');
  perform pg_temp.regra('mensagem', 'criar', 'insert', null, meu || pg_temp.pode('cadastro', 'agenda', 'pre_consulta') || ' and app.paciente_visivel(paciente_id)');
  perform pg_temp.regra('mensagem', 'alterar', 'update', pg_temp.pode('cadastro', 'agenda', 'pre_consulta'), '');

  -- Dinheiro
  drop policy ler_liberado on app.programa; drop policy ler_liberado on app.programa_paciente; drop policy ler_liberado on app.programa_uso; drop policy ler_liberado on app.link_publico;
  -- A lista de serviços aparece também para marcar consulta.
  perform pg_temp.regra('programa', 'ler', 'select', pg_temp.pode('recebimentos', 'agenda'));
  perform pg_temp.regra('programa_paciente', 'ler', 'select', pg_temp.pode('recebimentos') || ficha);
  perform pg_temp.regra('programa_uso', 'ler', 'select', pg_temp.pode('recebimentos') || ficha);
  perform pg_temp.regra('lancamento', 'ler_recebimentos', 'select', 'tipo = ''entrada'' and paciente_id is not null and cancelado_em is null and ' || pg_temp.pode('recebimentos') || ficha);
  perform pg_temp.regra('link_publico', 'ler', 'select', 'case tipo when ''pagamento'' then ' || pg_temp.pode('recebimentos') || ' when ''pre_consulta'' then ' || pg_temp.pode('pre_consulta')
    || ' when ''chamada'' then ' || pg_temp.pode('agenda') || ' when ''documento'' then ' || pg_temp.pode('documentos', 'cadastro') || ' else ' || pg_temp.pode('cadastro') || ' end' || ficha);

  -- IA: quem usa precisa somar o próprio gasto, senão o limite do mês não segura.
  drop policy ler_liberado on app.uso_ia; drop policy criar_liberado on app.uso_ia;
  perform pg_temp.regra('uso_ia', 'ler', 'select', pg_temp.pode('assistente', 'planos', 'exames', 'avaliacoes', 'biblioteca'));
  perform pg_temp.regra('uso_ia', 'criar', 'insert', null, meu || pg_temp.pode('assistente', 'planos', 'exames', 'avaliacoes', 'biblioteca') || ficha);

  -- Arquivos: cada um segue a chave da área a que pertence. Som de consulta é só da nutricionista.
  categoria := 'case categoria when ''foto_avaliacao'' then ' || pg_temp.pode('avaliacoes') || ' when ''exame'' then ' || pg_temp.pode('exames') || ' when ''laudo'' then ' || pg_temp.pode('exames')
    || ' when ''foto_refeicao'' then ' || pg_temp.pode('diario') || ' when ''anexo'' then ' || pg_temp.pode('prontuario') || ' when ''rotulo'' then ' || pg_temp.pode('biblioteca', 'planos')
    || ' when ''comprovante'' then ' || pg_temp.pode('recebimentos') || ' and paciente_id is not null';
  ler := categoria || ' when ''material'' then ' || pg_temp.pode('biblioteca', 'planos') || ' when ''documento_assinado'' then ' || pg_temp.pode('documentos') || ' else ' || nutri || ' end';
  escrever := '(' || nutri || ' or ' || categoria || ' when ''material'' then ' || pg_temp.pode('biblioteca') || ' else false end)';
  ler := '(' || nutri || ' or ' || ler || ')';
  drop policy ler_liberado on app.arquivo; drop policy ler_comprovante on app.arquivo; drop policy criar_comprovante on app.arquivo;
  ficha := ' and (paciente_id is null or case when categoria = ''comprovante'' then app.paciente_visivel(paciente_id) else app.clinica_visivel(paciente_id) end)';
  perform pg_temp.regra('arquivo', 'ler', 'select', ler || ficha);
  perform pg_temp.regra('arquivo', 'criar', 'insert', null, meu || escrever || ficha);
  perform pg_temp.regra('arquivo', 'alterar', 'update', escrever || ficha, '');
  perform pg_temp.regra('arquivo', 'ler_logo', 'select', 'categoria = ''marca'' and (select app.funcao_atual()) is not null and id = (select c.logo_id from app.consultorio c where c.id = app.consultorio_atual())');
  drop policy meus_comprovantes on app.envio;
  perform pg_temp.regra('envio', 'meus', 'all', 'criado_por = app.usuario_atual() and (select app.funcao_atual()) is not null', meu || escrever || ficha);
end $$;

-- ---------------------------------------------------------------- funções
-- Tarefa vai para a equipe quando há nela quem possa fazer; senão, fica com a nutricionista. Os nomes antigos dizem o tipo de tarefa: clínica ou de agenda.
create or replace function app.fila(p_funcao text, p_paciente uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from app.membro m join app.paciente p on p.id = p_paciente
    where m.consultorio_id = app.consultorio_atual() and m.funcao = 'equipe' and m.revogado_em is null
      and (m.termino is null or m.termino >= (now() at time zone 'America/Sao_Paulo')::date)
      and case p_funcao when 'estagiaria' then 'planos' = any(m.liberacoes) and (not p.recusa_estagiaria or 'recusas' = any(m.liberacoes)) else 'agenda' = any(m.liberacoes) end)
    then 'equipe' else 'nutricionista' end
$$;
create or replace function app.modelos_pre_consulta() returns table (id uuid, nome text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.nome from app.modelo m where m.consultorio_id = app.consultorio_atual() and m.arquivado_em is null
    and m.tipo in ('pre_consulta', 'anamnese', 'questionario') and app.permitido('pre_consulta') order by m.tipo <> 'pre_consulta', lower(m.nome)
$$;
create or replace function app.motor_em_uso() returns table (motor text, cifrada text)
language sql stable security definer set search_path = '' as $$
  select m.motor, m.cifrada from app.motor_ia m where m.em_uso and m.consultorio_id = app.consultorio_atual() and (app.permitido('assistente') or app.permitido('planos') or app.permitido('exames') or app.permitido('avaliacoes') or app.permitido('biblioteca'))
$$;
create or replace function app.cancelar_link(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'equipe']);
  update app.link_publico set cancelado_em = now() where id = p_id and consultorio_id = app.consultorio_atual() and cancelado_em is null
    and app.permitido(case tipo when 'pagamento' then 'recebimentos' when 'pre_consulta' then 'pre_consulta' when 'chamada' then 'agenda' else 'cadastro' end);
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
create or replace function app.criar_convite(p_email text, p_funcao text, p_termino date, p_hash text, p_nome text default null, p_restricoes text[] default '{}', p_liberacoes text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'codigo_invalido' using errcode = '22023'; end if;
  if p_termino <= current_date or p_termino > current_date + 730 then raise exception 'termino_invalido' using errcode = '22023'; end if;
  update app.convite set cancelado_em = now()
   where consultorio_id = app.consultorio_atual() and email = lower(btrim(p_email)) and usado_em is null and cancelado_em is null;
  insert into app.convite (consultorio_id, email, funcao, termino, codigo_hash, criado_por, nome, restricoes, liberacoes)
    values (app.consultorio_atual(), lower(btrim(p_email)), p_funcao, p_termino, p_hash, app.usuario_atual(), nullif(btrim(p_nome), ''), coalesce(p_restricoes, '{}'), coalesce(p_liberacoes, '{}'))
    returning id into v_id;
  return v_id;
end $$;

-- O resto destas funções não muda: só o nome da função e, na parte clínica, quem é visível.
create function pg_temp.trocar(p_nome text, variadic p_pares text[]) returns void language plpgsql as $$
declare d text; i int;
begin
  select pg_catalog.pg_get_functiondef(p.oid) into strict d from pg_catalog.pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = p_nome;
  for i in 1 .. cardinality(p_pares) by 2 loop
    if position(p_pares[i] in d) = 0 then raise exception 'trecho não encontrado em %: %', p_nome, p_pares[i]; end if;
    d := replace(d, p_pares[i], p_pares[i + 1]);
  end loop;
  execute d;
end $$;
do $$ declare f text; begin
  foreach f in array array['cancelar_oferta', 'confirmar_pedido', 'oferecer_vaga', 'recusar_pedido', 'responder_oferta'] loop
    perform pg_temp.trocar(f, $q$app.exigir_funcao(array['nutricionista', 'secretaria'])$q$, $q$app.exigir_funcao(case when app.permitido('agenda') then array['nutricionista', 'equipe'] else '{}' end)$q$);
  end loop;
  foreach f in array array['marcar_pagamento', 'marcar_cobranca', 'guardar_comprovante'] loop
    perform pg_temp.trocar(f, $q$array['nutricionista', 'secretaria', 'estagiaria']$q$, $q$array['nutricionista', 'equipe']$q$);
  end loop;
  perform pg_temp.trocar('criar_link', $q$case when p_tipo = 'pagamento' then array['nutricionista', 'secretaria', 'estagiaria'] else array['nutricionista', 'secretaria'] end$q$, $q$array['nutricionista', 'equipe']$q$);
  perform pg_temp.trocar('ultima_rotina', $q$'secretaria'$q$, $q$'equipe'$q$);
  perform pg_temp.trocar('mover_plano', $q$array['estagiaria', 'nutricionista']$q$, $q$array['equipe', 'nutricionista']$q$,
    $q$v.paciente_id, 'estagiaria', 'Corrigir$q$, $q$v.paciente_id, app.fila('estagiaria', v.paciente_id), 'Corrigir$q$, 'app.paciente_visivel(', 'app.clinica_visivel(');
end $$;
create or replace function app.encerrar_consulta(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v app.consulta;
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.consulta set situacao = 'realizada'
   where id = p_id and consultorio_id = app.consultorio_atual() and situacao in ('agendada', 'confirmada')
   returning * into v;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  insert into app.tarefa (consultorio_id, paciente_id, consulta_id, destinada_a, titulo, origem, criado_por)
    values (v.consultorio_id, v.paciente_id, v.id, app.fila('estagiaria', v.paciente_id), 'Montar plano alimentar', 'consulta', app.usuario_atual());
end $$;

-- As funções de apoio desta migração não ficam na conexão.
do $$ declare r record; begin
  for r in select oid::regprocedure f from pg_catalog.pg_proc where pronamespace = pg_catalog.pg_my_temp_schema() loop execute format('drop function %s', r.f); end loop;
end $$;
