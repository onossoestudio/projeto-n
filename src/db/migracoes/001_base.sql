-- Base segura: identidade, consultório, equipe, pacientes, agenda, tarefas e auditoria.
-- O banco nega por padrão. Nada aqui fica nos esquemas expostos pela API do Supabase.

create extension if not exists btree_gist;

create schema identidade;
create schema app;

-- Papéis. app_servidor é o login do sistema: cuida de contas e só chega aos dados
-- do consultório assumindo app_usuario, que obedece às regras de cada linha.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_usuario') then
    create role app_usuario nologin nobypassrls noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'app_servidor') then
    create role app_servidor nologin nobypassrls noinherit;
  end if;
end $$;
grant app_usuario to app_servidor with inherit false, set true;

revoke all on schema identidade, app from public;
grant usage on schema identidade to app_servidor;
grant usage on schema app to app_usuario;
alter default privileges in schema app revoke execute on functions from public;
alter default privileges revoke execute on functions from public;

-- ---------------------------------------------------------------- identidade
create table identidade.usuario (
  id text primary key,
  name text not null check (length(name) between 1 and 120),
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  two_factor_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table identidade.sessao (
  id text primary key,
  user_id text not null references identidade.usuario(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on identidade.sessao(user_id);
create table identidade.conta (
  id text primary key,
  user_id text not null references identidade.usuario(id) on delete cascade,
  account_id text not null,
  provider_id text not null,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index on identidade.conta(user_id);
create table identidade.verificacao (
  id text primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on identidade.verificacao(identifier);
create table identidade.segundo_fator (
  id text primary key,
  user_id text not null references identidade.usuario(id) on delete cascade,
  secret text not null,
  backup_codes text not null,
  verified boolean not null default true,
  failed_verification_count integer not null default 0,
  locked_until timestamptz
);
create index on identidade.segundo_fator(user_id);
create table identidade.limite (
  id text primary key,
  key text not null unique,
  count integer not null,
  last_request bigint not null
);
grant select, insert, update, delete on all tables in schema identidade to app_servidor;

-- ---------------------------------------------------------------- tabelas
create table app.consultorio (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  registro_profissional text not null check (length(btrim(registro_profissional)) between 3 and 30),
  fuso text not null default 'America/Sao_Paulo',
  criado_em timestamptz not null default now()
);

create table app.membro (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  usuario_id text not null references identidade.usuario(id),
  funcao text not null check (funcao in ('nutricionista', 'secretaria', 'estagiaria')),
  inicio timestamptz not null default now(),
  termino date,
  revogado_em timestamptz,
  check (funcao <> 'estagiaria' or termino is not null)
);
create unique index um_acesso_ativo_por_pessoa on app.membro(consultorio_id, usuario_id) where revogado_em is null;
create unique index uma_nutricionista_por_consultorio on app.membro(consultorio_id) where funcao = 'nutricionista' and revogado_em is null;
create index on app.membro(usuario_id);

create table app.convite (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  email text not null check (length(email) between 3 and 254 and email = lower(email)),
  funcao text not null check (funcao in ('secretaria', 'estagiaria')),
  termino date,
  codigo_hash text not null unique,
  expira_em timestamptz not null default now() + interval '3 days',
  usado_em timestamptz,
  cancelado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  check (funcao <> 'estagiaria' or termino is not null)
);

create table app.paciente (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  como_chamar text check (length(como_chamar) <= 60),
  nascimento date check (nascimento > '1900-01-01'),
  sexo text check (sexo in ('feminino', 'masculino')),
  email text check (length(email) <= 254),
  telefone text check (telefone ~ '^[0-9]{10,15}$'),
  anotacao_administrativa text check (length(anotacao_administrativa) <= 2000),
  aceita_whatsapp boolean not null default false,
  recusa_estagiaria boolean not null default false,
  demonstracao boolean not null default false,
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  criado_por text not null references identidade.usuario(id),
  unique (consultorio_id, id)
);
create index on app.paciente(consultorio_id, lower(nome));

create table app.termo_aceite (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('teleconsulta', 'gravacao_presencial', 'gravacao_online', 'uso_de_ia')),
  versao text not null check (length(versao) <= 30),
  meio text not null check (meio in ('assinado', 'verbal')),
  responsavel_nome text check (length(btrim(responsavel_nome)) between 2 and 120),
  aceito_em timestamptz not null default now(),
  registrado_por text not null references identidade.usuario(id),
  revogado_em timestamptz,
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.termo_aceite(consultorio_id, paciente_id);

create table app.consulta (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('primeira', 'retorno', 'avaliacao')),
  modalidade text not null check (modalidade in ('presencial', 'online')),
  inicio timestamptz not null,
  fim timestamptz not null,
  link_chamada text check (link_chamada ~ '^https://[^\s]+$' and length(link_chamada) <= 500),
  situacao text not null default 'agendada'
    check (situacao in ('agendada', 'confirmada', 'realizada', 'faltou', 'cancelada')),
  criado_em timestamptz not null default now(),
  criado_por text not null references identidade.usuario(id),
  check (fim > inicio and fim <= inicio + interval '8 hours'),
  check (link_chamada is null or modalidade = 'online'),
  unique (consultorio_id, id),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  constraint horario_ocupado exclude using gist (
    consultorio_id with =, tstzrange(inicio, fim) with &&
  ) where (situacao in ('agendada', 'confirmada', 'realizada'))
);
create index on app.consulta(consultorio_id, inicio);
create index on app.consulta(consultorio_id, paciente_id);

create table app.bloqueio_agenda (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  inicio timestamptz not null,
  fim timestamptz not null,
  motivo text check (length(motivo) <= 120),
  criado_por text not null references identidade.usuario(id),
  check (fim > inicio and fim <= inicio + interval '60 days')
);
create index on app.bloqueio_agenda(consultorio_id, inicio);

create table app.tarefa (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid,
  consulta_id uuid,
  destinada_a text not null check (destinada_a in ('nutricionista', 'secretaria', 'estagiaria')),
  titulo text not null check (length(btrim(titulo)) between 2 and 160),
  origem text not null default 'manual' check (origem in ('manual', 'consulta')),
  prazo date,
  concluida_em timestamptz,
  concluida_por text references identidade.usuario(id),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, consulta_id) references app.consulta(consultorio_id, id)
);
create index on app.tarefa(consultorio_id, destinada_a) where concluida_em is null;

create table app.auditoria (
  id bigint generated always as identity primary key,
  consultorio_id uuid not null,
  usuario_id text,
  acao text not null,
  alvo text not null,
  alvo_id text,
  campos text[],
  quando timestamptz not null default now()
);
create index on app.auditoria(consultorio_id, quando desc);

-- ---------------------------------------------------------------- quem está pedindo
create function app.usuario_atual() returns text
language sql stable set search_path = '' as
$$ select nullif(current_setting('app.usuario_id', true), '') $$;

create function app.consultorio_atual() returns uuid
language sql stable set search_path = '' as
$$ select nullif(current_setting('app.consultorio_id', true), '')::uuid $$;

-- Só devolve função com acesso vigente, e-mail confirmado e segundo fator ligado.
create function app.funcao_atual() returns text
language sql stable security definer set search_path = '' as $$
  select m.funcao
    from app.membro m
    join identidade.usuario u on u.id = m.usuario_id
   where m.usuario_id = app.usuario_atual()
     and m.consultorio_id = app.consultorio_atual()
     and m.revogado_em is null
     and (m.termino is null or m.termino >= (now() at time zone 'America/Sao_Paulo')::date)
     and u.email_verified and u.two_factor_enabled
$$;

create function app.exigir_funcao(permitidas text[]) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not coalesce(app.funcao_atual() = any(permitidas), false) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end $$;

create function app.paciente_visivel(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.paciente p
     where p.id = p_id and p.consultorio_id = app.consultorio_atual()
       and (app.funcao_atual() in ('nutricionista', 'secretaria')
            or (app.funcao_atual() = 'estagiaria' and not p.recusa_estagiaria)))
$$;

-- ---------------------------------------------------------------- regras por linha
alter table app.consultorio enable row level security;
alter table app.membro enable row level security;
alter table app.convite enable row level security;
alter table app.paciente enable row level security;
alter table app.termo_aceite enable row level security;
alter table app.consulta enable row level security;
alter table app.bloqueio_agenda enable row level security;
alter table app.tarefa enable row level security;
alter table app.auditoria enable row level security;

create policy ler on app.consultorio for select to app_usuario
  using (id = app.consultorio_atual() and (select app.funcao_atual()) is not null);
create policy alterar on app.consultorio for update to app_usuario
  using (id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista')
  with check (id = app.consultorio_atual());

create policy ler on app.membro for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) is not null);

create policy ler on app.convite for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista');

create policy ler on app.paciente for select to app_usuario
  using (consultorio_id = app.consultorio_atual()
    and ((select app.funcao_atual()) in ('nutricionista', 'secretaria')
      or ((select app.funcao_atual()) = 'estagiaria' and not recusa_estagiaria)));
create policy criar on app.paciente for insert to app_usuario
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual()
    and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
create policy alterar on app.paciente for update to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria'))
  with check (consultorio_id = app.consultorio_atual());

create policy ler on app.termo_aceite for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
create policy criar on app.termo_aceite for insert to app_usuario
  with check (consultorio_id = app.consultorio_atual() and registrado_por = app.usuario_atual()
    and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
create policy alterar on app.termo_aceite for update to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria'))
  with check (consultorio_id = app.consultorio_atual());

create policy ler on app.consulta for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and app.paciente_visivel(paciente_id));
create policy criar on app.consulta for insert to app_usuario
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual()
    and situacao = 'agendada' and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
create policy alterar on app.consulta for update to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria'))
  with check (consultorio_id = app.consultorio_atual());

create policy ler on app.bloqueio_agenda for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) is not null);
create policy criar on app.bloqueio_agenda for insert to app_usuario
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual()
    and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
create policy apagar on app.bloqueio_agenda for delete to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));

create policy ler on app.tarefa for select to app_usuario
  using (consultorio_id = app.consultorio_atual()
    and ((select app.funcao_atual()) = 'nutricionista'
      or (destinada_a = (select app.funcao_atual())
        and (paciente_id is null or app.paciente_visivel(paciente_id)))));
create policy criar on app.tarefa for insert to app_usuario
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual()
    and origem = 'manual' and concluida_em is null and (select app.funcao_atual()) is not null
    and (paciente_id is null or app.paciente_visivel(paciente_id)));
create policy alterar on app.tarefa for update to app_usuario
  using (consultorio_id = app.consultorio_atual()
    and ((select app.funcao_atual()) = 'nutricionista'
      or (destinada_a = (select app.funcao_atual())
        and (paciente_id is null or app.paciente_visivel(paciente_id)))))
  with check (consultorio_id = app.consultorio_atual());

create policy ler on app.auditoria for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista');

-- Permissões por coluna: o que não está aqui não pode ser lido nem gravado.
grant select on app.consultorio, app.membro, app.paciente, app.termo_aceite, app.consulta,
  app.bloqueio_agenda, app.tarefa, app.auditoria to app_usuario;
grant select (id, consultorio_id, email, funcao, termino, expira_em, usado_em, cancelado_em, criado_em)
  on app.convite to app_usuario;
grant update (nome, registro_profissional) on app.consultorio to app_usuario;
grant insert (consultorio_id, nome, como_chamar, nascimento, sexo, email, telefone,
  anotacao_administrativa, aceita_whatsapp, recusa_estagiaria, criado_por) on app.paciente to app_usuario;
grant update (nome, como_chamar, nascimento, sexo, email, telefone, anotacao_administrativa,
  aceita_whatsapp, recusa_estagiaria, arquivado_em) on app.paciente to app_usuario;
grant insert (consultorio_id, paciente_id, tipo, versao, meio, responsavel_nome, registrado_por)
  on app.termo_aceite to app_usuario;
grant update (revogado_em) on app.termo_aceite to app_usuario;
grant insert (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, link_chamada, criado_por)
  on app.consulta to app_usuario;
grant update (inicio, fim, tipo, modalidade, link_chamada, situacao) on app.consulta to app_usuario;
grant insert (consultorio_id, inicio, fim, motivo, criado_por) on app.bloqueio_agenda to app_usuario;
grant delete on app.bloqueio_agenda to app_usuario;
grant insert (consultorio_id, paciente_id, destinada_a, titulo, prazo, criado_por) on app.tarefa to app_usuario;
grant update (concluida_em) on app.tarefa to app_usuario;

-- ---------------------------------------------------------------- gatilhos
-- Consulta e bloqueio nunca ocupam o mesmo horário, mesmo com dois pedidos simultâneos.
create function app.conferir_horario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.consultorio_id::text, 0));
  if tg_table_name = 'consulta' then
    if new.situacao in ('agendada', 'confirmada') and exists (
      select 1 from app.bloqueio_agenda b
       where b.consultorio_id = new.consultorio_id and b.inicio < new.fim and b.fim > new.inicio) then
      raise exception 'horario_bloqueado' using errcode = '23P01';
    end if;
  elsif exists (
    select 1 from app.consulta c
     where c.consultorio_id = new.consultorio_id and c.situacao in ('agendada', 'confirmada')
       and c.inicio < new.fim and c.fim > new.inicio) then
    raise exception 'horario_com_consulta' using errcode = '23P01';
  end if;
  return new;
end $$;
create trigger conferir_horario before insert or update on app.consulta
  for each row execute function app.conferir_horario();
create trigger conferir_horario before insert or update on app.bloqueio_agenda
  for each row execute function app.conferir_horario();

-- Consulta realizada é fato registrado: só a nutricionista encerra, e depois não muda.
create function app.conferir_situacao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.situacao = 'realizada' then
    raise exception 'consulta_encerrada' using errcode = '42501';
  end if;
  if new.situacao = 'realizada' and app.funcao_atual() is distinct from 'nutricionista' then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger conferir_situacao before update on app.consulta
  for each row execute function app.conferir_situacao();

create function app.assinar_conclusao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.concluida_em is not null then
    new.concluida_em := now();
    new.concluida_por := app.usuario_atual();
  else
    new.concluida_por := null;
  end if;
  return new;
end $$;
create trigger assinar_conclusao before update on app.tarefa
  for each row execute function app.assinar_conclusao();

create function app.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_novo jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_velho jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_linha jsonb := coalesce(v_novo, v_velho);
  v_campos text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_campos
      from jsonb_each(v_novo) n where n.value is distinct from v_velho -> n.key;
    if v_campos is null then return null; end if;
  end if;
  insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id, campos)
  values (
    case when tg_table_name = 'consultorio' then (v_linha ->> 'id')::uuid else (v_linha ->> 'consultorio_id')::uuid end,
    app.usuario_atual(),
    case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'removeu' end,
    tg_table_name, v_linha ->> 'id', v_campos);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['consultorio','membro','convite','paciente','termo_aceite','consulta','bloqueio_agenda','tarefa'] loop
    execute format('create trigger auditar after insert or update or delete on app.%I for each row execute function app.auditar()', t);
  end loop;
end $$;

create function app.auditoria_imutavel() returns trigger
language plpgsql set search_path = '' as
$$ begin raise exception 'auditoria_imutavel' using errcode = '42501'; end $$;
create trigger imutavel before update or delete or truncate on app.auditoria
  for each statement execute function app.auditoria_imutavel();

-- ---------------------------------------------------------------- operações
create function app.meus_acessos() returns table (consultorio_id uuid, consultorio text, funcao text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.nome, m.funcao
    from app.membro m join app.consultorio c on c.id = m.consultorio_id
   where m.usuario_id = app.usuario_atual() and m.revogado_em is null
     and (m.termino is null or m.termino >= (now() at time zone 'America/Sao_Paulo')::date)
   order by m.inicio
$$;

create function app.equipe() returns table (membro_id uuid, nome text, email text, funcao text, termino date)
language sql stable security definer set search_path = '' as $$
  select m.id, u.name, case when app.funcao_atual() = 'nutricionista' then u.email end, m.funcao, m.termino
    from app.membro m join identidade.usuario u on u.id = m.usuario_id
   where m.consultorio_id = app.consultorio_atual() and app.funcao_atual() is not null and m.revogado_em is null
   order by m.inicio
$$;

create function app.criar_consultorio(p_nome text, p_registro text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('novo:' || coalesce(app.usuario_atual(), ''), 0));
  if not exists (select 1 from identidade.usuario u
     where u.id = app.usuario_atual() and u.email_verified and u.two_factor_enabled) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if exists (select 1 from app.membro m
     where m.usuario_id = app.usuario_atual() and m.funcao = 'nutricionista' and m.revogado_em is null) then
    raise exception 'consultorio_ja_existe' using errcode = '23505';
  end if;
  insert into app.consultorio (nome, registro_profissional)
    values (btrim(p_nome), btrim(p_registro)) returning id into v_id;
  insert into app.membro (consultorio_id, usuario_id, funcao)
    values (v_id, app.usuario_atual(), 'nutricionista');
  return v_id;
end $$;

create function app.criar_convite(p_email text, p_funcao text, p_termino date, p_hash text) returns uuid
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
  insert into app.convite (consultorio_id, email, funcao, termino, codigo_hash, criado_por)
    values (app.consultorio_atual(), lower(btrim(p_email)), p_funcao,
      case when p_funcao = 'estagiaria' then p_termino end, p_hash, app.usuario_atual())
    returning id into v_id;
  return v_id;
end $$;

create function app.cancelar_convite(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.convite set cancelado_em = now()
   where id = p_id and consultorio_id = app.consultorio_atual() and usado_em is null and cancelado_em is null;
end $$;

-- A mesma resposta para código inexistente, vencido, usado ou de outra pessoa.
create function app.aceitar_convite(p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v app.convite;
begin
  select c.* into v from app.convite c
    join identidade.usuario u on u.id = app.usuario_atual()
      and lower(u.email) = c.email and u.email_verified and u.two_factor_enabled
   where c.codigo_hash = p_hash and c.usado_em is null and c.cancelado_em is null and c.expira_em > now()
   for update of c;
  if not found or exists (select 1 from app.membro m
      where m.consultorio_id = v.consultorio_id and m.usuario_id = app.usuario_atual() and m.revogado_em is null) then
    raise exception 'convite_invalido' using errcode = '22023';
  end if;
  update app.convite set usado_em = now() where id = v.id;
  insert into app.membro (consultorio_id, usuario_id, funcao, termino)
    values (v.consultorio_id, app.usuario_atual(), v.funcao, v.termino);
  return v.consultorio_id;
end $$;

create function app.encerrar_acesso(p_membro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.membro set revogado_em = now()
   where id = p_membro and consultorio_id = app.consultorio_atual()
     and funcao <> 'nutricionista' and revogado_em is null;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

-- Encerra a consulta e entrega o próximo passo a quem vai cuidar dele.
create function app.encerrar_consulta(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v app.consulta; v_para text;
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.consulta set situacao = 'realizada'
   where id = p_id and consultorio_id = app.consultorio_atual() and situacao in ('agendada', 'confirmada')
   returning * into v;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  select case when not p.recusa_estagiaria and exists (
      select 1 from app.membro m where m.consultorio_id = p.consultorio_id and m.funcao = 'estagiaria'
        and m.revogado_em is null and m.termino >= current_date) then 'estagiaria' else 'nutricionista' end
    into v_para from app.paciente p where p.id = v.paciente_id;
  insert into app.tarefa (consultorio_id, paciente_id, consulta_id, destinada_a, titulo, origem, criado_por)
    values (v.consultorio_id, v.paciente_id, v.id, v_para, 'Montar plano alimentar', 'consulta', app.usuario_atual());
end $$;

-- Termo vigente e, para menor de 16 anos, nome do responsável.
create function app.teleconsulta_liberada(p_paciente uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.paciente_visivel(p_paciente) and exists (
    select 1 from app.termo_aceite t join app.paciente p on p.id = t.paciente_id
     where t.paciente_id = p_paciente and t.consultorio_id = app.consultorio_atual()
       and t.tipo = 'teleconsulta' and t.revogado_em is null and p.nascimento is not null
       and (p.nascimento <= current_date - interval '16 years' or t.responsavel_nome is not null))
$$;

create function app.registrar_leitura(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.paciente_visivel(p_paciente) then
    insert into app.auditoria (consultorio_id, usuario_id, acao, alvo, alvo_id)
      values (app.consultorio_atual(), app.usuario_atual(), 'abriu', 'paciente', p_paciente::text);
  end if;
end $$;

revoke execute on all functions in schema app from public;
grant execute on function
  app.usuario_atual(), app.consultorio_atual(), app.funcao_atual(), app.paciente_visivel(uuid),
  app.meus_acessos(), app.equipe(), app.criar_consultorio(text, text),
  app.criar_convite(text, text, date, text), app.cancelar_convite(uuid), app.aceitar_convite(text),
  app.encerrar_acesso(uuid), app.encerrar_consulta(uuid), app.teleconsulta_liberada(uuid),
  app.registrar_leitura(uuid)
  to app_usuario;
