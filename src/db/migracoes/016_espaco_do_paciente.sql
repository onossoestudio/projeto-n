-- Espaço do paciente: acesso próprio, o que foi entregue, diário, monitoramento e avisos.
-- app_paciente não lê tabela nenhuma. Tudo passa pelas funções pac_*, que só enxergam a ficha ligada ao acesso de quem pede.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_paciente') then
    create role app_paciente nologin nobypassrls noinherit;
  end if;
end $$;
grant app_paciente to app_servidor with inherit false, set true;
grant usage on schema app to app_paciente;

-- ---------------------------------------------------------------- acesso
create table app.acesso_app (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  email text not null check (length(email) between 3 and 254 and email = lower(email)),
  codigo_hash text not null unique check (codigo_hash ~ '^[0-9a-f]{64}$'),
  convite_expira_em timestamptz not null default now() + interval '7 days',
  usuario_id text references identidade.usuario(id),
  aceito_em timestamptz,
  politica_em timestamptz,
  termina_em date,
  revogado_em timestamptz,
  visto_em timestamptz,
  tratamento text check (length(btrim(tratamento)) between 1 and 60),
  avisos jsonb not null default '{}' check (jsonb_typeof(avisos) = 'object' and pg_column_size(avisos) <= 1000),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  check ((usuario_id is null) = (aceito_em is null)),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create unique index um_acesso_por_paciente on app.acesso_app(paciente_id) where revogado_em is null;
create index on app.acesso_app(usuario_id) where revogado_em is null;
select app.proteger('acesso_app', array['nutricionista', 'secretaria'], '{}');
-- O resumo do convite e as preferências do paciente não saem do banco.
revoke select on app.acesso_app from app_usuario;
grant select (id, consultorio_id, paciente_id, email, convite_expira_em, aceito_em, termina_em, revogado_em, visto_em, criado_em) on app.acesso_app to app_usuario;

create table app.ajuste_app (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null unique,
  meta_agua int check (meta_agua between 200 and 8000),
  mostrar_calorias boolean not null default false,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
select app.proteger('ajuste_app', array['nutricionista', 'estagiaria'], array['nutricionista']);

-- Só a nutricionista convida: quem convida escolhe o e-mail que vai enxergar dado de saúde.
create function app.convidar_app(p_paciente uuid, p_email text, p_hash text, p_termina date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_email text := lower(btrim(p_email));
begin
  perform app.exigir_funcao(array['nutricionista']);
  if not exists (select 1 from app.paciente p where p.id = p_paciente and p.consultorio_id = app.consultorio_atual() and p.arquivado_em is null) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  if p_termina is not null and p_termina <= current_date then raise exception 'termino_invalido' using errcode = '22023'; end if;
  if exists (select 1 from app.membro m join identidade.usuario u on u.id = m.usuario_id
      where m.consultorio_id = app.consultorio_atual() and m.revogado_em is null and m.funcao <> 'nutricionista' and lower(u.email) = v_email) then
    raise exception 'email_da_equipe' using errcode = '22023';
  end if;
  if exists (select 1 from app.acesso_app a where a.paciente_id = p_paciente and a.revogado_em is null and a.aceito_em is not null) then
    raise exception 'acesso_ja_aceito' using errcode = '22023';
  end if;
  update app.acesso_app set revogado_em = now() where paciente_id = p_paciente and revogado_em is null;
  insert into app.acesso_app (consultorio_id, paciente_id, email, codigo_hash, termina_em, criado_por)
    values (app.consultorio_atual(), p_paciente, v_email, p_hash, p_termina, app.usuario_atual()) returning id into v;
  return v;
end $$;
create function app.encerrar_app(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.acesso_app set revogado_em = now() where paciente_id = p_paciente and consultorio_id = app.consultorio_atual() and revogado_em is null;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
create function app.termino_app(p_paciente uuid, p_termina date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_termina is not null and p_termina < current_date then raise exception 'termino_invalido' using errcode = '22023'; end if;
  update app.acesso_app set termina_em = p_termina where paciente_id = p_paciente and consultorio_id = app.consultorio_atual() and revogado_em is null;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

-- ---------------------------------------------------------------- avisos e inscrições
create table app.aviso (
  id uuid primary key default gen_random_uuid(),
  acesso_id uuid not null references app.acesso_app(id) on delete cascade,
  tipo text not null check (tipo in ('agua', 'refeicao', 'consulta', 'monitoramento', 'plano', 'material', 'avaliacao', 'interacao')),
  chave text not null check (length(chave) <= 120),
  -- Sem nome e sem conteúdo clínico: o texto pode aparecer na tela bloqueada.
  texto text not null check (length(texto) <= 160),
  rota text not null check (rota ~ '^/app(/[a-z0-9-]+)*$'),
  lido_em timestamptz,
  enviado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (acesso_id, chave)
);
create index on app.aviso(acesso_id, criado_em desc);
create index on app.aviso(criado_em) where enviado_em is null;
alter table app.aviso enable row level security;
create table app.inscricao_push (
  id uuid primary key default gen_random_uuid(),
  usuario_id text not null references identidade.usuario(id) on delete cascade,
  -- Só os serviços de aviso dos navegadores. Endereço livre faria o servidor chamar qualquer lugar.
  endereco text not null unique check (length(endereco) <= 1000 and endereco ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  chave_publica text not null check (chave_publica ~ '^[A-Za-z0-9_-]{87}$'),
  segredo text not null check (segredo ~ '^[A-Za-z0-9_-]{22}$'),
  criado_em timestamptz not null default now()
);
create index on app.inscricao_push(usuario_id);
alter table app.inscricao_push enable row level security;

-- Interna: escreve o aviso para quem tem acesso vigente. Sem acesso, não faz nada.
create function app.avisar_paciente(p_paciente uuid, p_tipo text, p_chave text, p_texto text, p_rota text, p_lido boolean default false) returns void
language sql security definer set search_path = '' as $$
  insert into app.aviso (acesso_id, tipo, chave, texto, rota, lido_em)
  select a.id, p_tipo, p_chave, p_texto, p_rota, case when p_lido then now() end from app.acesso_app a
   where a.paciente_id = p_paciente and a.revogado_em is null and a.aceito_em is not null
     and (a.termina_em is null or a.termina_em >= (now() at time zone 'America/Sao_Paulo')::date)
  on conflict (acesso_id, chave) do nothing
$$;

-- ---------------------------------------------------------------- entregas
alter table app.entrega drop constraint entrega_tipo_check;
alter table app.entrega add constraint entrega_tipo_check check (tipo in ('plano', 'documento', 'material', 'avaliacao', 'receita', 'orientacao'));
-- Documento entregue continua só da nutricionista, como o documento de origem. Avaliação segue a permissão da área.
drop policy ler on app.entrega;
create policy ler on app.entrega for select to app_usuario using (consultorio_id = app.consultorio_atual() and app.paciente_visivel(paciente_id)
  and ((select app.funcao_atual()) = 'nutricionista' or ((select app.funcao_atual()) = 'estagiaria' and tipo <> 'documento'
    and (tipo <> 'avaliacao' or (select app.permitido('avaliacoes'))) and (tipo not in ('plano', 'orientacao') or (select app.permitido('planos'))))));
alter table app.entrega add column arquivo_id uuid references app.arquivo(id) on delete set null;
-- Tudo o que não é plano também só chega por um ato da nutricionista, e a origem é conferida aqui.
create function app.entregar(p_paciente uuid, p_tipo text, p_origem uuid, p_titulo text, p_conteudo jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_arquivo uuid; v_ok boolean;
begin
  perform app.exigir_funcao(array['nutricionista']);
  if not exists (select 1 from app.paciente p where p.id = p_paciente and p.consultorio_id = app.consultorio_atual()) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  v_ok := case p_tipo
    when 'avaliacao' then exists (select 1 from app.avaliacao x where x.id = p_origem and x.paciente_id = p_paciente and x.arquivado_em is null)
    when 'documento' then exists (select 1 from app.documento x where x.id = p_origem and x.paciente_id = p_paciente and x.estado = 'emitido')
    when 'orientacao' then exists (select 1 from app.conduta x where x.id = p_origem and x.paciente_id = p_paciente and x.arquivado_em is null)
    when 'receita' then exists (select 1 from app.receita x where x.id = p_origem and x.consultorio_id = app.consultorio_atual() and x.arquivado_em is null)
    when 'material' then exists (select 1 from app.arquivo x where x.id = p_origem and x.consultorio_id = app.consultorio_atual() and x.arquivado_em is null
      and ((x.categoria = 'material' and x.paciente_id is null) or (x.categoria = 'anexo' and x.paciente_id = p_paciente)))
    else false end;
  if not coalesce(v_ok, false) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if p_tipo = 'material' then v_arquivo := p_origem; end if;
  -- Entregar de novo troca a versão anterior, sem apagar o que saiu.
  update app.entrega set retirado_em = now() where paciente_id = p_paciente and tipo = p_tipo and origem_id = p_origem and retirado_em is null;
  insert into app.entrega (consultorio_id, paciente_id, tipo, origem_id, titulo, conteudo, arquivo_id, criado_por)
    values (app.consultorio_atual(), p_paciente, p_tipo, p_origem, left(p_titulo, 160), coalesce(p_conteudo, '{}'), v_arquivo, app.usuario_atual()) returning id into v;
  return v;
end $$;
-- Documento anulado deixa de aparecer para o paciente.
create function app.anulado_sai() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'anulado' and old.estado <> 'anulado' then
    update app.entrega set retirado_em = now() where tipo = 'documento' and origem_id = new.id and retirado_em is null;
  end if;
  return null;
end $$;
create trigger anulado_sai after update of estado on app.documento for each row execute function app.anulado_sai();
create function app.avisar_entrega() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.avisar_paciente(new.paciente_id, case new.tipo when 'plano' then 'plano' when 'avaliacao' then 'avaliacao' else 'material' end, 'entrega:' || new.id,
    case new.tipo when 'plano' then 'Seu plano foi atualizado.' when 'avaliacao' then 'Uma avaliação foi liberada.' else 'Há um material novo para você.' end,
    case new.tipo when 'plano' then '/app/plano' when 'avaliacao' then '/app/evolucao' else '/app/materiais' end);
  return null;
end $$;
create trigger avisar after insert on app.entrega for each row execute function app.avisar_entrega();
create function app.avisar_consulta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.inicio > now() and (tg_op = 'INSERT' or new.inicio <> old.inicio or (new.situacao = 'cancelada' and old.situacao <> 'cancelada')) then
    perform app.avisar_paciente(new.paciente_id, 'consulta', 'consulta:' || new.id || ':' || new.situacao || ':' || extract(epoch from new.inicio)::bigint,
      case when new.situacao = 'cancelada' then 'Uma consulta foi cancelada.' when tg_op = 'INSERT' then 'Uma consulta foi marcada.' else 'Uma consulta mudou de horário.' end, '/app/consultas');
  end if;
  return null;
end $$;
create trigger avisar after insert or update of inicio, situacao on app.consulta for each row execute function app.avisar_consulta();

-- ---------------------------------------------------------------- diário
create table app.registro_diario (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  categoria text not null check (categoria in ('refeicao', 'exercicio', 'agua', 'outro')),
  refeicao text check (length(refeicao) <= 80),
  comentario text check (length(comentario) <= 1000),
  ml int check (ml between 50 and 3000),
  arquivo_id uuid references app.arquivo(id) on delete set null,
  com_foto boolean not null default false,
  quando timestamptz not null,
  reacao text check (reacao in ('gostei', 'forca', 'atencao')),
  reacao_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  check ((categoria = 'agua') = (ml is not null)),
  check (categoria = 'agua' or com_foto or length(btrim(coalesce(comentario, ''))) > 0),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.registro_diario(consultorio_id, quando desc);
create index on app.registro_diario(paciente_id, quando desc);
create table app.comentario_diario (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  registro_id uuid not null references app.registro_diario(id) on delete cascade,
  da_equipe boolean not null,
  texto text not null check (length(btrim(texto)) between 1 and 1000),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.comentario_diario(registro_id, criado_em);
select app.proteger('registro_diario', array['nutricionista', 'estagiaria'], '{}'), app.proteger('comentario_diario', array['nutricionista', 'estagiaria'], '{}');
create function app.reagir_diario(p_id uuid, p_reacao text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.registro_diario set reacao = p_reacao, reacao_em = case when p_reacao is not null then now() end
   where id = p_id and consultorio_id = app.consultorio_atual() and categoria <> 'agua' returning paciente_id into v;
  if v is null then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if p_reacao is not null then perform app.avisar_paciente(v, 'interacao', 'reacao:' || p_id, 'Há uma resposta no seu diário.', '/app/diario'); end if;
end $$;
create function app.comentar_diario(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare v app.registro_diario; c uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  select * into v from app.registro_diario where id = p_id and consultorio_id = app.consultorio_atual();
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  insert into app.comentario_diario (consultorio_id, paciente_id, registro_id, da_equipe, texto, criado_por)
    values (v.consultorio_id, v.paciente_id, v.id, true, p_texto, app.usuario_atual()) returning id into c;
  perform app.avisar_paciente(v.paciente_id, 'interacao', 'comentario:' || c, 'Há uma resposta no seu diário.', '/app/diario');
end $$;

-- ---------------------------------------------------------------- monitoramento
create table app.monitoramento (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  titulo text not null check (length(btrim(titulo)) between 2 and 120),
  perguntas jsonb not null check (jsonb_typeof(perguntas) = 'array' and jsonb_array_length(perguntas) between 1 and 60 and pg_column_size(perguntas) <= 60000),
  frequencia text not null check (frequencia in ('uma', 'diaria', 'semanal', 'quinzenal', 'mensal')),
  inicio date not null,
  hora time not null default '09:00',
  termino date,
  prazo_horas int not null default 48 check (prazo_horas between 1 and 720),
  -- Só gera envio que ainda estava no prazo a partir daqui: criar, retomar ou reagendar não produz atraso falso.
  vale_desde timestamptz not null default now(),
  pausado_em timestamptz,
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (termino is null or termino >= inicio),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.monitoramento(consultorio_id, paciente_id);
select app.proteger('monitoramento', array['nutricionista', 'estagiaria'], array['nutricionista']);
create table app.envio_monitoramento (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  monitoramento_id uuid not null references app.monitoramento(id),
  dia date not null,
  titulo text not null,
  perguntas jsonb not null,
  respostas jsonb check (jsonb_typeof(respostas) = 'object' and pg_column_size(respostas) <= 200000),
  vence_em timestamptz not null,
  respondido_em timestamptz,
  visto_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  check ((respostas is null) = (respondido_em is null)),
  unique (monitoramento_id, dia),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.envio_monitoramento(consultorio_id, paciente_id, criado_em desc);
select app.proteger('envio_monitoramento', array['nutricionista', 'estagiaria'], '{}');
grant update (visto_em) on app.envio_monitoramento to app_usuario;
create policy ver on app.envio_monitoramento for update to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista') with check (consultorio_id = app.consultorio_atual());

-- Interna. Cria os envios que já chegaram a sua hora, com cópia das perguntas. Repetir não duplica.
-- O mês é contado sempre a partir do primeiro envio: quem começa no dia 31 cai no último dia do mês curto e volta ao 31.
create function app.gerar_envios(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  for e in
    insert into app.envio_monitoramento (consultorio_id, paciente_id, monitoramento_id, dia, titulo, perguntas, vence_em, criado_por)
    select m.consultorio_id, m.paciente_id, m.id, d.dia, m.titulo, m.perguntas, d.em + make_interval(hours => m.prazo_horas), m.criado_por
      from app.monitoramento m
      join app.paciente p on p.id = m.paciente_id and p.arquivado_em is null
      join app.acesso_app a on a.paciente_id = m.paciente_id and a.revogado_em is null and a.aceito_em is not null and (a.termina_em is null or a.termina_em >= (now() at time zone 'America/Sao_Paulo')::date)
      cross join lateral (
        select x.dia, (x.dia + m.hora) at time zone 'America/Sao_Paulo' em from (
          select case m.frequencia when 'mensal' then (m.inicio + make_interval(months => n))::date
              else m.inicio + n * case m.frequencia when 'semanal' then 7 when 'quinzenal' then 14 else 1 end end dia
            from generate_series(0, case when m.frequencia = 'uma' then 0 else least(3650, greatest(0, current_date - m.inicio + 1)) end) n) x) d
     where (p_paciente is null or m.paciente_id = p_paciente) and m.arquivado_em is null and m.pausado_em is null
       and d.em <= now() and d.em + make_interval(hours => m.prazo_horas) > greatest(m.vale_desde, a.aceito_em) and (m.termino is null or d.dia <= m.termino)
    on conflict (monitoramento_id, dia) do nothing returning id, paciente_id, vence_em
  loop
    if e.vence_em > now() then
      perform app.avisar_paciente(e.paciente_id, 'monitoramento', 'envio:' || e.id, 'Há perguntas para você responder.', '/app/monitoramento');
    end if;
  end loop;
end $$;
create function app.gerar_envios_daqui() returns void
language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if app.funcao_atual() is null then return; end if;
  for p in select distinct m.paciente_id from app.monitoramento m where m.consultorio_id = app.consultorio_atual() and m.arquivado_em is null loop
    perform app.gerar_envios(p);
  end loop;
end $$;

-- ---------------------------------------------------------------- o que o paciente pode fazer
-- Interna: a ficha de quem pede, ou erro. É a única porta: toda função pac_* de conteúdo começa por ela.
create function app.pac_ficha() returns app.acesso_app
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app;
begin
  select x.* into a from app.acesso_app x join identidade.usuario u on u.id = x.usuario_id
   where x.id = nullif(current_setting('app.acesso_id', true), '')::uuid and x.usuario_id = app.usuario_atual()
     and x.revogado_em is null and x.aceito_em is not null and u.email_verified
     and (x.termina_em is null or x.termina_em >= (now() at time zone 'America/Sao_Paulo')::date);
  if not found then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return a;
end $$;
create function app.pac_perfis() returns table (id uuid, nome text, consultorio text)
language sql stable security definer set search_path = '' as $$
  select x.id, coalesce(x.tratamento, p.como_chamar, p.nome), c.nome from app.acesso_app x join app.paciente p on p.id = x.paciente_id join app.consultorio c on c.id = x.consultorio_id
    join identidade.usuario u on u.id = x.usuario_id
   where x.usuario_id = app.usuario_atual() and x.revogado_em is null and x.aceito_em is not null and u.email_verified
     and (x.termina_em is null or x.termina_em >= (now() at time zone 'America/Sao_Paulo')::date)
   order by x.aceito_em
$$;
-- Quem abre o convite sem conta vê só quem convidou e o começo do e-mail que precisa usar.
create function app.publico_convite_app(p_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('consultorio', c.nome, 'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional,
      'email', regexp_replace(a.email, '^(.{1,2})[^@]*@', '\1•••@'))
    from app.acesso_app a join app.consultorio c on c.id = a.consultorio_id
   where a.codigo_hash = p_hash and a.revogado_em is null and a.aceito_em is null and a.convite_expira_em > now()
$$;
-- E-mail confirmado prova quem é: depois de entrar, o convite aparece sozinho, mesmo em outro aparelho.
create function app.pac_convites() returns table (id uuid, consultorio text, profissional text, registro text)
language sql stable security definer set search_path = '' as $$
  select a.id, c.nome, coalesce(c.nome_profissional, c.nome), c.registro_profissional from app.acesso_app a join app.consultorio c on c.id = a.consultorio_id
    join identidade.usuario u on u.id = app.usuario_atual() and u.email_verified and lower(u.email) = a.email
   where a.revogado_em is null and a.aceito_em is null and a.convite_expira_em > now() order by a.criado_em
$$;
create function app.pac_aceitar(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  update app.acesso_app a set usuario_id = u.id, aceito_em = now(), politica_em = now()
    from identidade.usuario u
   where u.id = app.usuario_atual() and u.email_verified and lower(u.email) = a.email
     and a.id = p_id and a.revogado_em is null and a.aceito_em is null and a.convite_expira_em > now()
  returning a.id into v;
  if v is null then raise exception 'convite_app_invalido' using errcode = '22023'; end if;
  return v;
end $$;
create function app.pac_inicio() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); r jsonb;
begin
  update app.acesso_app set visto_em = now() where id = a.id and (visto_em is null or visto_em < now() - interval '10 minutes');
  perform app.gerar_envios(a.paciente_id);
  select jsonb_build_object('nome', p.nome, 'tratamento', coalesce(a.tratamento, p.como_chamar, split_part(p.nome, ' ', 1)), 'consultorio', c.nome,
      'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional, 'contato', c.contato,
      'meta_agua', j.meta_agua, 'calorias', coalesce(j.mostrar_calorias, false) and not coalesce(k.sem_peso, false), 'sem_peso', coalesce(k.sem_peso, false),
      'avisos', a.avisos, 'termina_em', a.termina_em, 'recusa_estagiaria', p.recusa_estagiaria,
      'agendar', (select g.endereco from app.pagina_publica g where g.consultorio_id = a.consultorio_id and g.publicada and g.aceita_pedidos),
      'novos', (select count(*) from app.aviso v where v.acesso_id = a.id and v.lido_em is null),
      'pendentes', (select count(*) from app.envio_monitoramento e where e.paciente_id = a.paciente_id and e.respondido_em is null and e.vence_em > now()))
    into r from app.paciente p join app.consultorio c on c.id = p.consultorio_id left join app.ajuste_app j on j.paciente_id = p.id left join app.cuidado k on k.paciente_id = p.id
   where p.id = a.paciente_id;
  return r;
end $$;
-- A fonte do plano é material de trabalho da nutricionista e não sai daqui.
create function app.pac_entregas(p_tipos text[]) returns table (id uuid, tipo text, titulo text, resumo text, criado_em timestamptz, dias jsonb, origem uuid, arquivo uuid, mime text)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select e.id, e.tipo, e.titulo, e.resumo, e.criado_em, coalesce(e.conteudo -> 'dias', to_jsonb(l.dias)), e.origem_id, e.arquivo_id, f.mime
    from app.entrega e left join app.plano l on e.tipo = 'plano' and l.id = e.origem_id left join app.arquivo f on f.id = e.arquivo_id
   where e.paciente_id = a.paciente_id and e.retirado_em is null and e.tipo = any(p_tipos) order by e.criado_em desc limit 300;
end $$;
create function app.pac_entrega(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); r jsonb;
begin
  select (e.conteudo - 'fonte') || jsonb_build_object('id', e.id, 'tipo', e.tipo, 'titulo', e.titulo, 'resumo', e.resumo, 'criado_em', e.criado_em, 'agua', e.conteudo -> 'fonte' -> 'agua', 'refeicoes', jsonb_array_length(coalesce(e.conteudo -> 'fonte' -> 'refeicoes', '[]'))) into r
    from app.entrega e where e.id = p_id and e.paciente_id = a.paciente_id and e.retirado_em is null;
  return r;
end $$;
create function app.pac_diario(p_antes timestamptz, p_categoria text, p_limite int) returns table (id uuid, categoria text, refeicao text, comentario text, ml int, arquivo uuid, quando timestamptz, reacao text, comentarios jsonb, recente boolean)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select d.id, d.categoria, d.refeicao, d.comentario, d.ml, d.arquivo_id, d.quando, d.reacao,
      coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'equipe', c.da_equipe, 'texto', c.texto, 'em', c.criado_em) order by c.criado_em) from app.comentario_diario c where c.registro_id = d.id), '[]'),
      d.criado_em > now() - interval '1 day'
    from app.registro_diario d where d.paciente_id = a.paciente_id and (p_antes is null or d.quando < p_antes)
     and case when p_categoria is null then d.categoria <> 'agua' else d.categoria = p_categoria end
   order by d.quando desc limit least(p_limite, 100);
end $$;
create function app.pac_agua(p_dia date) returns int
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return (select coalesce(sum(d.ml), 0)::int from app.registro_diario d where d.paciente_id = a.paciente_id and d.categoria = 'agua' and (d.quando at time zone 'America/Sao_Paulo')::date = p_dia);
end $$;
create function app.pac_registrar(p_categoria text, p_refeicao text, p_comentario text, p_ml int, p_quando timestamptz, p_foto jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); f uuid; v uuid;
begin
  if p_quando > now() + interval '10 minutes' or p_quando < now() - interval '30 days' then raise exception 'data_do_diario' using errcode = '22023'; end if;
  if (select count(*) from app.registro_diario d where d.paciente_id = a.paciente_id and d.criado_em > now() - interval '1 day') >= 80 then raise exception 'muitos_registros' using errcode = '22023'; end if;
  if p_foto is not null then
    if p_foto ->> 'mime' not in ('image/jpeg', 'image/png', 'image/webp') then raise exception 'sem_permissao' using errcode = '42501'; end if;
    insert into app.arquivo (consultorio_id, paciente_id, categoria, nome, mime, tamanho, chave, criado_por)
      values (a.consultorio_id, a.paciente_id, 'foto_refeicao', 'Foto do diário', p_foto ->> 'mime', (p_foto ->> 'tamanho')::int, p_foto ->> 'chave', a.usuario_id) returning id into f;
  end if;
  insert into app.registro_diario (consultorio_id, paciente_id, categoria, refeicao, comentario, ml, arquivo_id, com_foto, quando, criado_por)
    values (a.consultorio_id, a.paciente_id, p_categoria, nullif(btrim(p_refeicao), ''), nullif(btrim(p_comentario), ''), p_ml, f, f is not null, least(p_quando, now()), a.usuario_id) returning id into v;
  return v;
end $$;
-- Apagar de vez só no primeiro dia: depois disso o registro já pode ter orientado a consulta.
create function app.pac_apagar_registro(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); d app.registro_diario; v text;
begin
  delete from app.registro_diario x where x.id = p_id and x.paciente_id = a.paciente_id and x.criado_em > now() - interval '1 day' returning * into d;
  if not found then raise exception 'registro_antigo' using errcode = '22023'; end if;
  if d.arquivo_id is not null then delete from app.arquivo where id = d.arquivo_id returning chave into v; end if;
  return v;
end $$;
-- Desfaz o último copo do dia.
create function app.pac_desfazer_agua() returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  delete from app.registro_diario where id = (select d.id from app.registro_diario d where d.paciente_id = a.paciente_id and d.categoria = 'agua'
    and (d.quando at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date and d.criado_em > now() - interval '1 day' order by d.quando desc limit 1);
end $$;
create function app.pac_comentar(p_id uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  if (select count(*) from app.comentario_diario c where c.criado_por = a.usuario_id and c.criado_em > now() - interval '1 day') >= 60 then raise exception 'muitos_registros' using errcode = '22023'; end if;
  insert into app.comentario_diario (consultorio_id, paciente_id, registro_id, da_equipe, texto, criado_por)
    select a.consultorio_id, a.paciente_id, d.id, false, p_texto, a.usuario_id from app.registro_diario d where d.id = p_id and d.paciente_id = a.paciente_id;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
create function app.pac_envios() returns table (id uuid, titulo text, criado_em timestamptz, vence_em timestamptz, respondido_em timestamptz, perguntas jsonb, respostas jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select e.id, e.titulo, e.criado_em, e.vence_em, e.respondido_em, e.perguntas, e.respostas from app.envio_monitoramento e
   where e.paciente_id = a.paciente_id and (e.respondido_em is not null or e.vence_em > now()) order by e.respondido_em desc nulls first, e.vence_em limit 60;
end $$;
create function app.pac_responder(p_id uuid, p_respostas jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  update app.envio_monitoramento set respostas = p_respostas, respondido_em = now()
   where id = p_id and paciente_id = a.paciente_id and respondido_em is null and vence_em > now();
  if not found then raise exception 'envio_encerrado' using errcode = '22023'; end if;
end $$;
create function app.pac_consultas() returns table (id uuid, inicio timestamptz, fim timestamptz, tipo text, modalidade text, situacao text, link text)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select c.id, c.inicio, c.fim, c.tipo, c.modalidade, c.situacao, case when c.fim > now() and c.situacao in ('agendada', 'confirmada') then c.link_chamada end
    from app.consulta c where c.paciente_id = a.paciente_id order by c.inicio desc limit 100;
end $$;
create function app.pac_avisos() returns table (id uuid, tipo text, texto text, rota text, novo boolean, criado_em timestamptz)
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select v.id, v.tipo, v.texto, v.rota, v.lido_em is null, v.criado_em from app.aviso v where v.acesso_id = a.id and v.tipo not in ('agua', 'refeicao') order by v.criado_em desc limit 40;
end $$;
create function app.pac_ler_avisos() returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  update app.aviso set lido_em = now() where acesso_id = a.id and lido_em is null;
end $$;
create function app.pac_preferencias(p_tratamento text, p_avisos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  update app.acesso_app set tratamento = nullif(btrim(p_tratamento), ''), avisos = p_avisos where id = a.id;
end $$;
create function app.pac_estagiaria(p_recusa boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  update app.paciente set recusa_estagiaria = p_recusa where id = a.paciente_id;
end $$;
create function app.pac_inscrever(p_endereco text, p_chave text, p_segredo text) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  -- O mesmo aparelho pode trocar de conta: vale a última que ligou os avisos nele.
  insert into app.inscricao_push (usuario_id, endereco, chave_publica, segredo) values (a.usuario_id, p_endereco, p_chave, p_segredo)
    on conflict (endereco) do update set usuario_id = excluded.usuario_id, chave_publica = excluded.chave_publica, segredo = excluded.segredo, criado_em = now();
  delete from app.inscricao_push where id in (select i.id from app.inscricao_push i where i.usuario_id = a.usuario_id order by i.criado_em desc offset 8);
end $$;
create function app.pac_desinscrever(p_endereco text) returns void
language sql security definer set search_path = '' as $$
  delete from app.inscricao_push where endereco = p_endereco and usuario_id = app.usuario_atual()
$$;
-- Só a própria foto do diário, o material entregue e as fotos que fazem parte de uma entrega.
create function app.pac_arquivo(p_id uuid) returns table (chave text, mime text, nome text, tamanho int)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select f.chave, f.mime, f.nome, f.tamanho from app.arquivo f where f.id = p_id and f.consultorio_id = a.consultorio_id
    and (exists (select 1 from app.registro_diario d where d.arquivo_id = f.id and d.paciente_id = a.paciente_id)
      or exists (select 1 from app.entrega e where e.paciente_id = a.paciente_id and e.retirado_em is null
        and (e.arquivo_id = f.id or e.conteudo -> 'folha' -> 'blocos' @> jsonb_build_array(jsonb_build_object('t', 'foto', 'arquivo', f.id::text)))));
end $$;
-- Marca do consultório para o PDF do que já foi entregue.
create function app.pac_marca() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return (select jsonb_build_object('consultorio', c.nome, 'profissional', coalesce(c.nome_profissional, (select u.name from app.membro m join identidade.usuario u on u.id = m.usuario_id where m.consultorio_id = c.id and m.funcao = 'nutricionista' and m.revogado_em is null limit 1), c.nome),
      'registro', c.registro_profissional, 'contato', c.contato, 'endereco', c.endereco, 'ajustes', c.folha,
      'logo', (select f.chave from app.arquivo f where f.id = c.logo_id), 'assinatura', (select f.chave from app.arquivo f where f.id = c.assinatura_id))
    from app.consultorio c where c.id = a.consultorio_id);
end $$;
create function app.pac_sair_do_consultorio() returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  update app.acesso_app set revogado_em = now() where id = a.id;
  insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, prazo, criado_por) values (a.consultorio_id, a.paciente_id, 'nutricionista', 'Paciente encerrou o acesso ao aplicativo', current_date + 7, a.usuario_id);
end $$;
-- Excluir a conta tira o acesso, o e-mail e a senha na hora. O prontuário tem prazo legal próprio e fica com o consultório.
create function app.pac_excluir_conta() returns void
language plpgsql security definer set search_path = '' as $$
declare u text := app.usuario_atual(); x app.acesso_app;
begin
  if u is null or not exists (select 1 from app.acesso_app where usuario_id = u) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if exists (select 1 from app.membro where usuario_id = u) then raise exception 'conta_da_equipe' using errcode = '22023'; end if;
  for x in update app.acesso_app set revogado_em = now() where usuario_id = u and revogado_em is null returning * loop
    insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, prazo, criado_por) values (x.consultorio_id, x.paciente_id, 'nutricionista', 'Paciente excluiu a conta: conferir o que precisa ser guardado', current_date + 30, u);
  end loop;
  update app.acesso_app set email = 'excluida-' || id || '@conta.invalid', tratamento = null where usuario_id = u;
  delete from app.inscricao_push where usuario_id = u;
  delete from identidade.sessao where user_id = u;
  delete from identidade.conta where user_id = u;
  delete from identidade.segundo_fator where user_id = u;
  update identidade.usuario set name = 'Conta excluída', email = 'excluida-' || id || '@conta.invalid', email_verified = false, image = null, two_factor_enabled = false where id = u;
end $$;

-- ---------------------------------------------------------------- relógio
create function app.rotina_app() returns void
language plpgsql security definer set search_path = '' as $$
declare v_agora timestamp := now() at time zone 'America/Sao_Paulo'; r record;
begin
  perform app.gerar_envios(null);
  -- Consulta de amanhã.
  for r in select c.id, c.paciente_id, c.inicio from app.consulta c where c.situacao in ('agendada', 'confirmada') and (c.inicio at time zone 'America/Sao_Paulo')::date = v_agora::date + 1 loop
    perform app.avisar_paciente(r.paciente_id, 'consulta', 'vespera:' || r.id || ':' || extract(epoch from r.inicio)::bigint, 'Você tem uma consulta amanhã.', '/app/consultas');
  end loop;
  -- Água e refeição valem só na hora: não ficam no sino, e só para quem ligou o aviso.
  if extract(hour from v_agora) in (10, 14, 17) then
    for r in select a.paciente_id from app.acesso_app a left join app.ajuste_app j on j.paciente_id = a.paciente_id
      where a.revogado_em is null and a.aceito_em is not null and a.avisos ->> 'agua' = 'true'
        and coalesce(j.meta_agua, 2000) > (select coalesce(sum(d.ml), 0) from app.registro_diario d where d.paciente_id = a.paciente_id and d.categoria = 'agua' and (d.quando at time zone 'America/Sao_Paulo')::date = v_agora::date) loop
      perform app.avisar_paciente(r.paciente_id, 'agua', 'agua:' || v_agora::date || ':' || extract(hour from v_agora), 'Hora de beber água.', '/app', true);
    end loop;
  end if;
  for r in
    with vale as (select distinct on (e.paciente_id) e.paciente_id, e.conteudo -> 'folha' -> 'blocos' blocos
        from app.entrega e join app.acesso_app a on a.paciente_id = e.paciente_id and a.revogado_em is null and a.aceito_em is not null and a.avisos ->> 'refeicao' = 'true'
        left join app.plano l on l.id = e.origem_id
       where e.tipo = 'plano' and e.retirado_em is null and coalesce(e.conteudo -> 'dias', to_jsonb(l.dias)) @> to_jsonb(extract(dow from v_agora)::int)
       order by e.paciente_id, e.criado_em desc),
      horas as (select v.paciente_id, substring(b ->> 'texto' from ', ([0-2][0-9]:[0-5][0-9])$') h from vale v cross join lateral jsonb_array_elements(v.blocos) b where b ->> 't' = 'titulo')
    select x.paciente_id, x.h from horas x where x.h ~ '^([01][0-9]|2[0-3]):' and v_agora::time between x.h::time and x.h::time + interval '20 minutes' and x.h < '23:40' loop
    perform app.avisar_paciente(r.paciente_id, 'refeicao', 'refeicao:' || v_agora::date || ':' || r.h, 'Hora de uma refeição do seu plano.', '/app', true);
  end loop;
  delete from app.aviso where criado_em < now() - interval '120 days';
end $$;
-- Reserva antes de enviar. Aviso velho não sai: chegar horas depois confunde mais do que ajuda.
create function app.rotina_avisos() returns table (endereco text, chave_publica text, segredo text, tipo text, texto text, rota text)
language sql security definer set search_path = '' as $$
  with l as (select v.id from app.aviso v where v.enviado_em is null and v.criado_em > now() - interval '12 hours' order by v.criado_em limit 300 for update skip locked),
    u as (update app.aviso v set enviado_em = now() from l where v.id = l.id returning v.acesso_id, v.tipo, v.texto, v.rota)
  select i.endereco, i.chave_publica, i.segredo, u.tipo, u.texto, u.rota from u
    join app.acesso_app a on a.id = u.acesso_id and a.revogado_em is null and coalesce(a.avisos ->> u.tipo, case when u.tipo in ('agua', 'refeicao') then 'false' else 'true' end) = 'true'
    join app.inscricao_push i on i.usuario_id = a.usuario_id
$$;
create function app.rotina_inscricao_morta(p_endereco text) returns void
language sql security definer set search_path = '' as $$ delete from app.inscricao_push where endereco = p_endereco $$;

-- ---------------------------------------------------------------- quem pode executar o quê
do $$
declare f regprocedure; n name;
begin
  for f, n in select p.oid::regprocedure, p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace s on s.oid = p.pronamespace where s.nspname = 'app'
    and (p.proname like 'pac\_%' or p.proname in ('rotina_app', 'rotina_avisos', 'rotina_inscricao_morta', 'publico_convite_app', 'convidar_app', 'encerrar_app', 'termino_app', 'avisar_paciente', 'entregar', 'anulado_sai',
      'avisar_entrega', 'avisar_consulta', 'reagir_diario', 'comentar_diario', 'gerar_envios', 'gerar_envios_daqui')) loop
    execute format('revoke execute on function %s from public', f);
    if n like 'pac\_%' and n <> 'pac_ficha' then execute format('grant execute on function %s to app_paciente', f);
    elsif n like 'rotina\_%' then execute format('grant execute on function %s to app_rotina', f);
    elsif n = 'publico_convite_app' then execute format('grant execute on function %s to app_publico', f);
    elsif n in ('convidar_app', 'encerrar_app', 'termino_app', 'entregar', 'reagir_diario', 'comentar_diario', 'gerar_envios_daqui') then execute format('grant execute on function %s to app_usuario', f);
    end if;
  end loop;
end $$;
