-- Bloco C: modelos, formulários, prontuário com versões, avaliações, cálculo, exames, gestação e arquivos.

create index auditoria_por_alvo on app.auditoria(consultorio_id, alvo_id, quando desc);

-- Salvamento automático gera muitas gravações iguais: agrupa a mesma pessoa, no mesmo item e campos, por 10 minutos.
create function app.auditar_agrupado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_campos text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_campos
      from jsonb_each(to_jsonb(new)) n
     where n.value is distinct from to_jsonb(old) -> n.key and n.key <> 'atualizado_em';
    if v_campos is null then return null; end if;
    if not ('estado' = any(v_campos)) and exists (
      select 1 from app.auditoria a
       where a.consultorio_id = new.consultorio_id and a.alvo_id = new.id::text and a.alvo = tg_table_name
         and a.usuario_id is not distinct from app.usuario_atual() and a.acao = 'alterou'
         and a.quando > now() - interval '10 minutes' and a.campos @> v_campos) then
      return null;
    end if;
    insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id, campos)
      values (new.consultorio_id, app.usuario_atual(), 'alterou', tg_table_name, new.id::text, v_campos);
  elsif tg_op = 'INSERT' then
    insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id)
      values (new.consultorio_id, app.usuario_atual(), 'criou', tg_table_name, new.id::text);
  else
    insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id)
      values (old.consultorio_id, app.usuario_atual(), 'removeu', tg_table_name, old.id::text);
  end if;
  return null;
end $$;

create or replace function app.registrar_leitura(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.paciente_visivel(p_paciente) and not exists (
    select 1 from app.auditoria a
     where a.consultorio_id = app.consultorio_atual() and a.alvo_id = p_paciente::text and a.acao = 'abriu'
       and a.usuario_id = app.usuario_atual() and a.quando > now() - interval '10 minutes') then
    insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id)
      values (app.consultorio_atual(), app.usuario_atual(), 'abriu', 'paciente', p_paciente::text);
  end if;
end $$;

-- Dono, paciente, autor e data de criação nunca mudam depois de gravados.
create function app.fixar_origem() returns trigger
language plpgsql set search_path = '' as $$
declare k text;
begin
  foreach k in array array['id', 'consultorio_id', 'paciente_id', 'criado_por', 'criado_em'] loop
    if to_jsonb(new) -> k is distinct from to_jsonb(old) -> k then
      raise exception 'sem_permissao' using errcode = '42501';
    end if;
  end loop;
  if to_jsonb(new) ? 'atualizado_em' then new.atualizado_em := now(); end if;
  return new;
end $$;

-- Estagiária trabalha em rascunho: não aprova e não mexe no que já foi aprovado.
create function app.travar_aprovado() returns trigger
language plpgsql set search_path = '' as $$
begin
  if app.funcao_atual() is distinct from 'nutricionista'
     and (new.estado in ('aprovado', 'revisado') or (tg_op = 'UPDATE' and old.estado in ('aprovado', 'revisado'))) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return new;
end $$;

-- A nutricionista pode restringir cada área da equipe. Nunca ampliar além da função.
alter table app.membro add column restricoes text[] not null default '{}'
  check (restricoes <@ array['recebimentos', 'anamnese', 'prontuario', 'avaliacoes', 'exames', 'planos', 'contato']);
create function app.permitido(p_area text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.membro m
    where m.usuario_id = app.usuario_atual() and m.consultorio_id = app.consultorio_atual() and m.revogado_em is null
      and (m.funcao = 'nutricionista' or not p_area = any(m.restricoes)))
$$;
create function app.definir_restricoes(p_membro uuid, p_areas text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.membro set restricoes = p_areas
   where id = p_membro and consultorio_id = app.consultorio_atual() and funcao <> 'nutricionista' and revogado_em is null;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

-- Aplica o mesmo pacote de proteção a cada tabela nova. Só o dono do banco executa.
create function app.proteger(tabela text, leem text[], escrevem text[], apagam text[] default '{}', area text default null) returns void
language plpgsql set search_path = '' as $$
declare v_paciente text := ''; v_dono text := 'consultorio_id = app.consultorio_atual()';
begin
  if exists (select 1 from pg_catalog.pg_attribute
    where attrelid = ('app.' || quote_ident(tabela))::regclass and attname = 'paciente_id' and not attisdropped) then
    v_paciente := ' and (paciente_id is null or app.paciente_visivel(paciente_id))';
  end if;
  if area is not null then v_paciente := v_paciente || format(' and (select app.permitido(%L))', area); end if;
  execute format('alter table app.%I enable row level security', tabela);
  execute format('create policy ler on app.%I for select to app_usuario using (%s and (select app.funcao_atual()) = any(%L)%s)',
    tabela, v_dono, leem, v_paciente);
  execute format('grant select on app.%I to app_usuario', tabela);
  if cardinality(escrevem) > 0 then
    execute format('create policy criar on app.%I for insert to app_usuario with check (%s and criado_por = app.usuario_atual() and (select app.funcao_atual()) = any(%L)%s)',
      tabela, v_dono, escrevem, v_paciente);
    execute format('create policy alterar on app.%I for update to app_usuario using (%s and (select app.funcao_atual()) = any(%L)%s) with check (%s)',
      tabela, v_dono, escrevem, v_paciente, v_dono);
    execute format('grant insert, update on app.%I to app_usuario', tabela);
  end if;
  if cardinality(apagam) > 0 then
    execute format('create policy apagar on app.%I for delete to app_usuario using (%s and (select app.funcao_atual()) = any(%L)%s)',
      tabela, v_dono, apagam, v_paciente);
    execute format('grant delete on app.%I to app_usuario', tabela);
  end if;
  execute format('create trigger a_fixar_origem before update on app.%I for each row execute function app.fixar_origem()', tabela);
  execute format('create trigger auditar after insert or update or delete on app.%I for each row execute function app.auditar_agrupado()', tabela);
end $$;

-- ---------------------------------------------------------------- biblioteca
create table app.modelo (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  tipo text not null check (tipo in ('anamnese', 'pre_consulta', 'questionario', 'plano', 'refeicao', 'orientacao', 'mensagem',
    'suplemento', 'manipulado', 'fitoterapico', 'documento', 'pedido_exames')),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  perfil text check (length(perfil) <= 80),
  instrucoes text check (length(instrucoes) <= 4000),
  conteudo jsonb not null check (pg_column_size(conteudo) <= 400000),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on app.modelo(consultorio_id, tipo);
select app.proteger('modelo', array['nutricionista', 'secretaria', 'estagiaria'], array['nutricionista']);
drop policy ler on app.modelo;
create policy ler on app.modelo for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and ((select app.funcao_atual()) in ('nutricionista', 'estagiaria') or ((select app.funcao_atual()) = 'secretaria' and tipo = 'mensagem')));

-- ---------------------------------------------------------------- formulários respondidos
create table app.formulario (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('anamnese', 'pre_consulta', 'questionario')),
  titulo text not null check (length(btrim(titulo)) between 2 and 120),
  data date not null,
  perguntas jsonb not null check (pg_column_size(perguntas) <= 100000),
  respostas jsonb not null default '{}' check (pg_column_size(respostas) <= 200000),
  resultado jsonb,
  origem text not null default 'manual' check (origem in ('manual', 'paciente', 'ia', 'documento')),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.formulario(consultorio_id, paciente_id, data desc);
select app.proteger('formulario', array['nutricionista', 'estagiaria'], array['nutricionista'], '{}', 'anamnese');

-- ---------------------------------------------------------------- prontuário
create table app.registro_clinico (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  consulta_id uuid,
  data date not null,
  titulo text not null check (length(btrim(titulo)) between 2 and 120),
  relatado text not null default '' check (length(relatado) <= 40000),
  medido text not null default '' check (length(medido) <= 20000),
  hipotese text not null default '' check (length(hipotese) <= 20000),
  conduta text not null default '' check (length(conduta) <= 20000),
  fontes jsonb,
  origem text not null default 'manual' check (origem in ('manual', 'ia', 'documento')),
  estado text not null default 'rascunho' check (estado in ('rascunho', 'revisado')),
  versao int not null default 1,
  revisado_em timestamptz,
  revisado_por text references identidade.usuario(id),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, consulta_id) references app.consulta(consultorio_id, id)
);
create index on app.registro_clinico(consultorio_id, paciente_id, data desc);
create table app.versao_registro (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  registro_id uuid not null references app.registro_clinico(id),
  versao int not null,
  conteudo jsonb not null,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  unique (registro_id, versao)
);
select app.proteger('registro_clinico', array['nutricionista', 'estagiaria'], array['nutricionista'], '{}', 'prontuario');
select app.proteger('versao_registro', array['nutricionista', 'estagiaria'], '{}', '{}', 'prontuario');

-- Registro revisado não é sobrescrito. Para mudar, volta a rascunho, e a versão anterior fica guardada.
create function app.versionar_registro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.versao := 1; new.estado := 'rascunho'; new.revisado_em := null; new.revisado_por := null;
    return new;
  end if;
  new.versao := old.versao; new.revisado_em := old.revisado_em; new.revisado_por := old.revisado_por;
  if old.estado = 'revisado' then
    if new.estado = 'revisado' then raise exception 'registro_revisado' using errcode = '42501'; end if;
    insert into app.versao_registro (consultorio_id, paciente_id, registro_id, versao, conteudo, criado_por)
      values (old.consultorio_id, old.paciente_id, old.id, old.versao, jsonb_build_object(
        'titulo', old.titulo, 'data', old.data, 'relatado', old.relatado, 'medido', old.medido, 'hipotese', old.hipotese,
        'conduta', old.conduta, 'origem', old.origem, 'revisado_em', old.revisado_em), coalesce(old.revisado_por, old.criado_por));
    new.versao := old.versao + 1; new.revisado_em := null; new.revisado_por := null;
  elsif new.estado = 'revisado' then
    new.revisado_em := now(); new.revisado_por := app.usuario_atual();
  end if;
  return new;
end $$;
create trigger versionar before insert or update on app.registro_clinico for each row execute function app.versionar_registro();

-- ---------------------------------------------------------------- avaliações e cálculo
create table app.avaliacao (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  data date not null,
  medidas jsonb not null check (pg_column_size(medidas) <= 40000),
  metodo text not null default 'nenhum' check (metodo in ('nenhum', 'bioimpedancia', 'dobras', 'ultrassom', 'densitometria', 'foto')),
  protocolo text check (length(protocolo) <= 80),
  gordura numeric check (gordura >= 1 and gordura <= 75),
  origem text not null default 'manual' check (origem in ('manual', 'documento', 'ia')),
  observacao text check (length(observacao) <= 4000),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.avaliacao(consultorio_id, paciente_id, data desc);
select app.proteger('avaliacao', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], '{}', 'avaliacoes');

create table app.calculo_energetico (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  nome text not null check (length(btrim(nome)) between 2 and 120),
  data date not null,
  entradas jsonb not null check (pg_column_size(entradas) <= 20000),
  resultado jsonb not null check (pg_column_size(resultado) <= 20000),
  estado text not null default 'rascunho' check (estado in ('rascunho', 'aprovado')),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.calculo_energetico(consultorio_id, paciente_id, data desc);
select app.proteger('calculo_energetico', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], '{}', 'avaliacoes');
create trigger travar_aprovado before insert or update on app.calculo_energetico for each row execute function app.travar_aprovado();

create table app.gestacao (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  base text not null check (base in ('dum', 'ultrassom', 'dpp')),
  data_base date not null,
  semanas int check (semanas between 0 and 42),
  dias int check (dias between 0 and 6),
  peso_anterior numeric check (peso_anterior between 25 and 350),
  altura numeric check (altura between 100 and 230),
  gemelar boolean not null default false,
  encerrada_em date,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (base <> 'ultrassom' or (semanas is not null and dias is not null)),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create unique index uma_gestacao_ativa on app.gestacao(paciente_id) where encerrada_em is null;
select app.proteger('gestacao', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], '{}', 'avaliacoes');

-- ---------------------------------------------------------------- exames
create table app.coleta (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  data date not null,
  laboratorio text check (length(laboratorio) <= 120),
  resultados jsonb not null default '[]' check (jsonb_typeof(resultados) = 'array' and pg_column_size(resultados) <= 200000),
  origem text not null default 'manual' check (origem in ('manual', 'documento')),
  estado text not null default 'rascunho' check (estado in ('rascunho', 'revisado')),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.coleta(consultorio_id, paciente_id, data desc);
select app.proteger('coleta', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], '{}', 'exames');
create trigger travar_aprovado before insert or update on app.coleta for each row execute function app.travar_aprovado();

-- ---------------------------------------------------------------- arquivos
create table app.arquivo (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid,
  categoria text not null check (categoria in ('anexo', 'exame', 'foto_avaliacao', 'foto_refeicao', 'laudo', 'rotulo', 'audio', 'material', 'marca')),
  nome text not null check (length(btrim(nome)) between 1 and 160),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/ogg')),
  tamanho int not null check (tamanho between 1 and 41943040),
  chave text not null unique check (chave ~ '^[0-9a-f-]{36}$'),
  avaliacao_id uuid references app.avaliacao(id),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.arquivo(consultorio_id, paciente_id);
select app.proteger('arquivo', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], array['nutricionista']);

-- ---------------------------------------------------------------- tags, notas e dúvidas da estagiária
alter table app.paciente add column tags text[] not null default '{}' check (cardinality(tags) <= 20);
grant insert (tags), update (tags) on app.paciente to app_usuario;

create table app.nota (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  texto text not null check (length(btrim(texto)) between 1 and 4000),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
select app.proteger('nota', array['nutricionista'], array['nutricionista'], array['nutricionista']);

create table app.encaminhamento (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  duvida text not null check (length(btrim(duvida)) between 3 and 4000),
  resposta text check (length(resposta) <= 4000),
  respondido_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
select app.proteger('encaminhamento', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria']);
create function app.responder_duvida() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.resposta := null; new.respondido_em := null; return new; end if;
  if app.funcao_atual() is distinct from 'nutricionista' or new.duvida <> old.duvida then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  new.respondido_em := case when new.resposta is null then null else now() end;
  return new;
end $$;
create trigger responder before insert or update on app.encaminhamento for each row execute function app.responder_duvida();

grant execute on function app.permitido(text), app.definir_restricoes(uuid, text[]) to app_usuario;
revoke execute on function app.responder_duvida(), app.permitido(text), app.definir_restricoes(uuid, text[]) from public;
revoke execute on function app.proteger(text, text[], text[], text[], text), app.auditar_agrupado(), app.fixar_origem(),
  app.travar_aprovado(), app.versionar_registro() from public;
