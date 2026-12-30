-- A nutricionista também abre o que era sempre fechado. "restricoes" guarda o que ela fechou; "liberacoes", o que ela abriu.
-- Ausente é fechado: ninguém que já está na equipe ganha acesso por esta mudança.
create function app.extras_da_funcao(p_funcao text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_funcao
    when 'secretaria' then array['anamnese', 'prontuario', 'planos', 'avaliacoes', 'exames', 'diario', 'assistente', 'lixeira']
    when 'estagiaria' then array['recebimentos', 'notas', 'documentos', 'assistente', 'lixeira', 'recusas']
    else '{}'::text[] end
$$;
alter table app.membro add column liberacoes text[] not null default '{}', add constraint membro_liberacoes_check check (liberacoes <@ app.extras_da_funcao(funcao));
alter table app.convite add column liberacoes text[] not null default '{}', add constraint convite_liberacoes_check check (liberacoes <@ app.extras_da_funcao(funcao));
grant select (liberacoes) on app.convite to app_usuario;

-- Uma resposta só para "esta pessoa pode?". Área que não é da função, nem foi aberta, é não.
create or replace function app.permitido(p_area text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.funcao_atual() is not null and exists (select 1 from app.membro m
    where m.usuario_id = app.usuario_atual() and m.consultorio_id = app.consultorio_atual() and m.revogado_em is null
      and (m.funcao = 'nutricionista' or p_area = any(m.liberacoes)
        or (p_area = any(app.areas_da_funcao(m.funcao)) and not p_area = any(m.restricoes))))
$$;

-- ---------------------------------------------------------------- convite e permissões
drop function app.criar_convite(text, text, date, text, text, text[]);
create function app.criar_convite(p_email text, p_funcao text, p_termino date, p_hash text, p_nome text default null, p_restricoes text[] default '{}', p_liberacoes text[] default '{}') returns uuid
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
  insert into app.convite (consultorio_id, email, funcao, termino, codigo_hash, criado_por, nome, restricoes, liberacoes)
    values (app.consultorio_atual(), lower(btrim(p_email)), p_funcao,
      case when p_funcao = 'estagiaria' then p_termino end, p_hash, app.usuario_atual(), nullif(btrim(p_nome), ''), coalesce(p_restricoes, '{}'), coalesce(p_liberacoes, '{}'))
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
  insert into app.membro (consultorio_id, usuario_id, funcao, termino, termo_versao, termo_em, restricoes, liberacoes)
    values (v.consultorio_id, app.usuario_atual(), v.funcao, v.termino, p_termo, now(), v.restricoes, v.liberacoes);
  return v.consultorio_id;
end $$;

-- Sem a terceira lista, só muda o que está fechado.
drop function app.definir_restricoes(uuid, text[]);
create function app.definir_restricoes(p_membro uuid, p_areas text[], p_liberacoes text[] default null) returns void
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
  if p_areas is null or not p_areas <@ app.areas_da_funcao(v_funcao) or not coalesce(p_liberacoes, '{}') <@ app.extras_da_funcao(v_funcao) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if v_convite then update app.convite set restricoes = p_areas, liberacoes = coalesce(p_liberacoes, liberacoes) where id = p_membro;
  else update app.membro set restricoes = p_areas, liberacoes = coalesce(p_liberacoes, liberacoes) where id = p_membro; end if;
end $$;

drop function app.meus_acessos();
create function app.meus_acessos() returns table (consultorio_id uuid, consultorio text, funcao text, restricoes text[], liberacoes text[])
language sql stable security definer set search_path = '' as $$
  select c.id, c.nome, m.funcao, m.restricoes, m.liberacoes
    from app.membro m join app.consultorio c on c.id = m.consultorio_id
   where m.usuario_id = app.usuario_atual() and m.revogado_em is null
     and (m.termino is null or m.termino >= (now() at time zone 'America/Sao_Paulo')::date)
   order by m.inicio
$$;

-- ---------------------------------------------------------------- secretária: o que é clínico, só leitura
do $$ declare v text[]; begin
  foreach v slice 1 in array array[
    ['formulario', 'anamnese'], ['registro_clinico', 'prontuario'], ['versao_registro', 'prontuario'],
    ['avaliacao', 'avaliacoes'], ['calculo_energetico', 'avaliacoes'], ['gestacao', 'avaliacoes'], ['coleta', 'exames'],
    ['plano', 'planos'], ['revisao_plano', 'planos'], ['conduta', 'planos'], ['conferencia_alergia', 'planos'],
    ['registro_diario', 'diario'], ['comentario_diario', 'diario'], ['monitoramento', 'diario'], ['envio_monitoramento', 'diario'], ['ajuste_app', 'diario']] loop
    execute format('create policy ler_liberado on app.%I for select to app_usuario using (consultorio_id = app.consultorio_atual()
      and (select app.funcao_atual()) = ''secretaria'' and app.paciente_visivel(paciente_id) and (select app.permitido(%L)))', v[1], v[2]);
  end loop;
  -- O plano mostra o nome e os nutrientes do que está nele.
  foreach v slice 1 in array array[['alimento'], ['medida_caseira'], ['receita'], ['grupo_equivalente']] loop
    execute format('create policy ler_liberado on app.%I for select to app_usuario using ((consultorio_id is null or consultorio_id = app.consultorio_atual())
      and (select app.funcao_atual()) = ''secretaria'' and (select app.permitido(''planos'')))', v[1]);
  end loop;
end $$;
-- Alergias e remédios acompanham quem lê a anamnese, o prontuário ou o plano.
create policy ler_liberado on app.cuidado for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) = 'secretaria' and app.paciente_visivel(paciente_id)
  and ((select app.permitido('anamnese')) or (select app.permitido('prontuario')) or (select app.permitido('planos'))));
-- Anexo comum não diz de que área é: continua fora do alcance da secretária.
create policy ler_liberado on app.arquivo for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) = 'secretaria' and paciente_id is not null and app.paciente_visivel(paciente_id)
  and case when categoria = 'foto_avaliacao' then (select app.permitido('avaliacoes')) when categoria in ('exame', 'laudo') then (select app.permitido('exames'))
    when categoria = 'foto_refeicao' then (select app.permitido('diario')) else false end);

-- ---------------------------------------------------------------- estagiária: dinheiro, documentos e notas
drop policy ler_recebimentos on app.lancamento;
create policy ler_recebimentos on app.lancamento for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and tipo = 'entrada' and paciente_id is not null and cancelado_em is null
  and (select app.funcao_atual()) in ('secretaria', 'estagiaria') and (select app.permitido('recebimentos')) and app.paciente_visivel(paciente_id));
create policy ler_liberado on app.programa for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) = 'estagiaria' and (select app.permitido('recebimentos')));
create policy ler_liberado on app.programa_paciente for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) = 'estagiaria' and app.paciente_visivel(paciente_id) and (select app.permitido('recebimentos')));
create policy ler_liberado on app.programa_uso for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) = 'estagiaria' and app.paciente_visivel(paciente_id) and (select app.permitido('recebimentos')));
create policy ler_liberado on app.link_publico for select to app_usuario using (consultorio_id = app.consultorio_atual() and tipo = 'pagamento'
  and (select app.funcao_atual()) = 'estagiaria' and app.paciente_visivel(paciente_id) and (select app.permitido('recebimentos')));
create policy ler_liberado on app.documento for select to app_usuario using (consultorio_id = app.consultorio_atual() and estado = 'emitido'
  and (select app.funcao_atual()) = 'estagiaria' and app.paciente_visivel(paciente_id) and (select app.permitido('documentos')));
create policy ler_liberado on app.nota for select to app_usuario using (consultorio_id = app.consultorio_atual() and arquivado_em is null
  and (select app.funcao_atual()) = 'estagiaria' and app.paciente_visivel(paciente_id) and (select app.permitido('notas')));

drop policy ler on app.entrega;
create policy ler on app.entrega for select to app_usuario using (consultorio_id = app.consultorio_atual() and app.paciente_visivel(paciente_id)
  and case when tipo = 'documento' then (select app.permitido('documentos')) when tipo = 'avaliacao' then (select app.permitido('avaliacoes'))
    when tipo in ('plano', 'orientacao') then (select app.permitido('planos')) else (select app.funcao_atual()) in ('nutricionista', 'estagiaria') end);

-- Comprovante e PDF assinado: quem tem a chave abre. Trocar ou apagar direto continua só da nutricionista.
drop policy assinado_so_nutricionista on app.arquivo;
drop policy comprovante_sem_estagiaria on app.arquivo;
create policy reservado_ler on app.arquivo as restrictive for select to app_usuario using (case categoria
  when 'comprovante' then (select app.permitido('recebimentos')) when 'documento_assinado' then (select app.permitido('documentos')) else true end);
create policy reservado_criar on app.arquivo as restrictive for insert to app_usuario with check (case categoria
  when 'comprovante' then (select app.permitido('recebimentos')) when 'documento_assinado' then (select app.funcao_atual()) = 'nutricionista' else true end);
create policy reservado_mudar on app.arquivo as restrictive for update to app_usuario
  using (categoria not in ('comprovante', 'documento_assinado') or (select app.funcao_atual()) = 'nutricionista')
  with check (categoria not in ('comprovante', 'documento_assinado') or (select app.funcao_atual()) = 'nutricionista');
create policy reservado_apagar on app.arquivo as restrictive for delete to app_usuario
  using (categoria not in ('comprovante', 'documento_assinado') or (select app.funcao_atual()) = 'nutricionista');

create or replace function app.marcar_pagamento(p_id uuid, p_dia date, p_forma text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria', 'estagiaria']);
  if p_dia > current_date + 1 then raise exception 'data_futura' using errcode = '22023'; end if;
  update app.lancamento set pago_em = p_dia, forma = p_forma
   where id = p_id and consultorio_id = app.consultorio_atual() and cancelado_em is null and pago_em is null
     and (app.funcao_atual() = 'nutricionista' or (tipo = 'entrada' and paciente_id is not null and app.paciente_visivel(paciente_id) and app.permitido('recebimentos')));
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
create or replace function app.marcar_cobranca(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria', 'estagiaria']);
  update app.lancamento set cobrado_em = (now() at time zone 'America/Sao_Paulo')::date
   where id = p_id and consultorio_id = app.consultorio_atual() and tipo = 'entrada' and paciente_id is not null and app.paciente_visivel(paciente_id)
     and cancelado_em is null and pago_em is null and app.permitido('recebimentos');
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
create or replace function app.guardar_comprovante(p_id uuid, p_arquivo uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l app.lancamento; v text;
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria', 'estagiaria']);
  select * into l from app.lancamento where id = p_id and consultorio_id = app.consultorio_atual() and cancelado_em is null
    and (app.funcao_atual() = 'nutricionista' or (tipo = 'entrada' and paciente_id is not null and app.paciente_visivel(paciente_id) and app.permitido('recebimentos'))) for update;
  if not found or (p_arquivo is not null and not exists (select 1 from app.arquivo a where a.id = p_arquivo and a.consultorio_id = l.consultorio_id
      and a.categoria = 'comprovante' and a.paciente_id is not distinct from l.paciente_id
      and not exists (select 1 from app.lancamento o where o.comprovante_id = a.id))) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  update app.lancamento set comprovante_id = p_arquivo where id = l.id;
  if l.comprovante_id is not null then delete from app.arquivo where id = l.comprovante_id returning chave into v; end if;
  return v;
end $$;

-- Quem cobra manda o link de pagamento. Os outros links continuam como estavam.
create or replace function app.criar_link(p_paciente uuid, p_tipo text, p_alvo uuid, p_hash text, p_horas int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_conteudo jsonb := '{}'; v_c uuid := app.consultorio_atual();
begin
  perform app.exigir_funcao(case when p_tipo = 'pagamento' then array['nutricionista', 'secretaria', 'estagiaria'] else array['nutricionista', 'secretaria'] end);
  if not app.paciente_visivel(p_paciente) or p_horas not between 1 and 720 then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if p_tipo = 'pre_consulta' then
    select jsonb_build_object('titulo', m.nome, 'perguntas', coalesce(m.conteudo -> 'perguntas', '[]')) into v_conteudo from app.modelo m
     where m.id = p_alvo and m.consultorio_id = v_c and m.arquivado_em is null and m.tipo in ('pre_consulta', 'anamnese', 'questionario');
  elsif p_tipo = 'documento' then
    perform app.exigir_funcao(array['nutricionista']);
    if not exists (select 1 from app.documento d where d.id = p_alvo and d.paciente_id = p_paciente and d.consultorio_id = v_c and d.estado = 'emitido') then v_conteudo := null; end if;
  elsif p_tipo = 'chamada' then
    if not exists (select 1 from app.consulta c where c.id = p_alvo and c.paciente_id = p_paciente and c.consultorio_id = v_c and c.modalidade = 'online' and c.situacao in ('agendada', 'confirmada')) then v_conteudo := null; end if;
    if not app.teleconsulta_liberada(p_paciente) then raise exception 'falta_termo_teleconsulta' using errcode = '22023'; end if;
  elsif p_tipo = 'pagamento' then
    if not exists (select 1 from app.lancamento l where l.id = p_alvo and l.paciente_id = p_paciente and l.consultorio_id = v_c and l.pago_em is null and l.cancelado_em is null and l.tipo = 'entrada')
       or not app.permitido('recebimentos') then v_conteudo := null; end if;
  elsif p_tipo = 'pesquisa' then
    perform app.exigir_funcao(array['nutricionista']);
    -- Uma resposta por consulta ou programa. O motivo vai junto para a página saber o que perguntar.
    select jsonb_build_object('motivo', x.motivo) into v_conteudo from (
      select 'consulta' motivo from app.consulta c where c.id = p_alvo and c.paciente_id = p_paciente and c.consultorio_id = v_c and c.situacao = 'realizada'
      union all select 'programa' from app.programa_paciente g where g.id = p_alvo and g.paciente_id = p_paciente and g.consultorio_id = v_c
        and (g.encerrado_em is not null or g.fim <= (now() at time zone 'America/Sao_Paulo')::date + 15)) x
     where not exists (select 1 from app.satisfacao s where s.alvo_id = p_alvo);
  else v_conteudo := null; end if;
  if v_conteudo is null then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  -- Um link por vez para cada coisa: o novo cancela o anterior.
  update app.link_publico set cancelado_em = now() where consultorio_id = v_c and paciente_id = p_paciente and tipo = p_tipo and alvo_id = p_alvo and usado_em is null and cancelado_em is null;
  insert into app.link_publico (consultorio_id, paciente_id, tipo, alvo_id, conteudo, codigo_hash, expira_em, criado_por)
    values (v_c, p_paciente, p_tipo, p_alvo, v_conteudo, p_hash, now() + make_interval(hours => p_horas), app.usuario_atual()) returning id into v;
  return v;
end $$;

-- ---------------------------------------------------------------- estagiária: pacientes que recusaram
-- Esta chave passa por cima da escolha do paciente. A decisão e a responsabilidade são da nutricionista, e o texto que o paciente lê diz isso.
create or replace function app.paciente_visivel(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.paciente p
     where p.id = p_id and p.consultorio_id = app.consultorio_atual()
       and (app.funcao_atual() in ('nutricionista', 'secretaria')
            or (app.funcao_atual() = 'estagiaria' and (not p.recusa_estagiaria or app.permitido('recusas')))))
$$;
drop policy ler on app.paciente;
create policy ler on app.paciente for select to app_usuario
  using (consultorio_id = app.consultorio_atual()
    and ((select app.funcao_atual()) in ('nutricionista', 'secretaria')
      or ((select app.funcao_atual()) = 'estagiaria' and (not recusa_estagiaria or (select app.permitido('recusas'))))));

-- ---------------------------------------------------------------- assistente e lixeira, para as duas
-- A conversa continua sendo só de quem escreveu, e o assistente lê com os olhos de quem pergunta.
create policy ler_liberado on app.conversa for select to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.permitido('assistente'))
  and (paciente_id is null or app.paciente_visivel(paciente_id)));
create policy criar_liberado on app.conversa for insert to app_usuario with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual()
  and (select app.permitido('assistente')) and (paciente_id is null or app.paciente_visivel(paciente_id)));
create policy alterar_liberado on app.conversa for update to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.permitido('assistente'))
  and (paciente_id is null or app.paciente_visivel(paciente_id))) with check (consultorio_id = app.consultorio_atual());
create policy ler_liberado on app.uso_ia for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) = 'secretaria' and (select app.permitido('assistente')));
create policy criar_liberado on app.uso_ia for insert to app_usuario with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual()
  and (select app.funcao_atual()) = 'secretaria' and (select app.permitido('assistente')) and (paciente_id is null or app.paciente_visivel(paciente_id)));
create or replace function app.motor_em_uso() returns table (motor text, cifrada text)
language sql stable security definer set search_path = '' as $$
  select m.motor, m.cifrada from app.motor_ia m
   where m.em_uso and m.consultorio_id = app.consultorio_atual() and (app.funcao_atual() in ('nutricionista', 'estagiaria') or app.permitido('assistente'))
$$;

-- Nota e arquivo excluídos continuam visíveis só para a nutricionista, mesmo com a Lixeira aberta para a equipe.
drop policy fora_da_lixeira on app.nota;
create policy fora_da_lixeira on app.nota as restrictive for select to app_usuario
  using (arquivado_em is null or (current_setting('app.lixeira', true) = 'sim' and (select app.funcao_atual()) = 'nutricionista'));
drop policy fora_da_lixeira on app.arquivo;
create policy fora_da_lixeira on app.arquivo as restrictive for select to app_usuario
  using (arquivado_em is null or (current_setting('app.lixeira', true) = 'sim' and (select app.funcao_atual()) = 'nutricionista'));

revoke execute on function app.extras_da_funcao(text), app.criar_convite(text, text, date, text, text, text[], text[]), app.definir_restricoes(uuid, text[], text[]), app.meus_acessos() from public;
grant execute on function app.criar_convite(text, text, date, text, text, text[], text[]), app.definir_restricoes(uuid, text[], text[]), app.meus_acessos() to app_usuario;
