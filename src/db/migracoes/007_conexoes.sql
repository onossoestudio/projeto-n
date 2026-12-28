-- Blocos G e H: acesso público por código, página, pedidos de horário, mensagens, chamada, gravação, IA e chaves de leitura.

-- app_publico atende quem não tem conta. Não lê tabela nenhuma: só executa as funções publico_*.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_publico') then
    create role app_publico nologin nobypassrls noinherit;
  end if;
end $$;
grant app_publico to app_servidor with inherit false, set true;
grant usage on schema app to app_publico;

-- ---------------------------------------------------------------- limite de uso por visitante
create table app.limite_publico (chave text not null, janela timestamptz not null, vezes int not null default 1, primary key (chave, janela));
alter table app.limite_publico enable row level security;
create function app.publico_limite(p_chave text, p_max int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  delete from app.limite_publico where janela < now() - interval '1 day';
  insert into app.limite_publico (chave, janela) values (left(p_chave, 100), date_trunc('hour', now()))
    on conflict (chave, janela) do update set vezes = app.limite_publico.vezes + 1 returning vezes into v;
  return v <= p_max;
end $$;

-- ---------------------------------------------------------------- link enviado ao paciente
create table app.link_publico (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('pre_consulta', 'documento', 'chamada', 'pagamento')),
  alvo_id uuid,
  conteudo jsonb not null default '{}' check (pg_column_size(conteudo) <= 100000),
  codigo_hash text not null unique check (codigo_hash ~ '^[0-9a-f]{64}$'),
  expira_em timestamptz not null,
  usado_em timestamptz,
  cancelado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.link_publico(consultorio_id, paciente_id);
alter table app.link_publico enable row level security;
create policy ler on app.link_publico for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) in ('nutricionista', 'secretaria') and app.paciente_visivel(paciente_id));
grant select (id, consultorio_id, paciente_id, tipo, alvo_id, expira_em, usado_em, cancelado_em, criado_em) on app.link_publico to app_usuario;
create trigger auditar after insert or update on app.link_publico for each row execute function app.auditar_agrupado();

-- A secretária envia a pré-consulta sem ver as perguntas nem as respostas.
create function app.modelos_pre_consulta() returns table (id uuid, nome text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.nome from app.modelo m where m.consultorio_id = app.consultorio_atual() and m.arquivado_em is null
    and m.tipo in ('pre_consulta', 'anamnese', 'questionario') and app.funcao_atual() in ('nutricionista', 'secretaria') order by m.tipo <> 'pre_consulta', lower(m.nome)
$$;
create function app.criar_link(p_paciente uuid, p_tipo text, p_alvo uuid, p_hash text, p_horas int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_conteudo jsonb := '{}'; v_c uuid := app.consultorio_atual();
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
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
  else v_conteudo := null; end if;
  if v_conteudo is null then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  -- Um link por vez para cada coisa: o novo cancela o anterior.
  update app.link_publico set cancelado_em = now() where consultorio_id = v_c and paciente_id = p_paciente and tipo = p_tipo and alvo_id = p_alvo and usado_em is null and cancelado_em is null;
  insert into app.link_publico (consultorio_id, paciente_id, tipo, alvo_id, conteudo, codigo_hash, expira_em, criado_por)
    values (v_c, p_paciente, p_tipo, p_alvo, v_conteudo, p_hash, now() + make_interval(hours => p_horas), app.usuario_atual()) returning id into v;
  return v;
end $$;
create function app.cancelar_link(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  update app.link_publico set cancelado_em = now() where id = p_id and consultorio_id = app.consultorio_atual() and cancelado_em is null;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

create function app.link_valido(p_hash text, p_tipo text) returns app.link_publico
language sql stable security definer set search_path = '' as $$
  select l from app.link_publico l join app.paciente p on p.id = l.paciente_id
   where l.codigo_hash = p_hash and l.tipo = p_tipo and l.cancelado_em is null and l.expira_em > now() and p.arquivado_em is null
$$;
create function app.publico_abrir(p_hash text, p_tipo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l app.link_publico := app.link_valido(p_hash, p_tipo); v jsonb;
begin
  if l.id is null then return null; end if;
  select jsonb_build_object('consultorio', c.nome, 'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional,
      'paciente', coalesce(p.como_chamar, split_part(p.nome, ' ', 1)), 'usado', l.usado_em is not null) into v
    from app.consultorio c, app.paciente p where c.id = l.consultorio_id and p.id = l.paciente_id;
  if p_tipo = 'pre_consulta' then return v || case when l.usado_em is null then l.conteudo else '{}' end; end if;
  if p_tipo = 'documento' then
    return v || coalesce((select jsonb_build_object('titulo', d.titulo, 'texto', d.texto, 'codigo', d.codigo, 'aceito_em', d.aceito_em, 'aceito_nome', d.aceito_nome) from app.documento d where d.id = l.alvo_id and d.estado = 'emitido'), '{}');
  end if;
  if p_tipo = 'pagamento' then
    return v || coalesce((select jsonb_build_object('descricao', x.descricao, 'valor', x.valor, 'vencimento', x.vencimento, 'pago', x.pago_em is not null, 'pix', c.regras -> 'pix') from app.lancamento x join app.consultorio c on c.id = x.consultorio_id where x.id = l.alvo_id and x.cancelado_em is null), '{}');
  end if;
  return v || coalesce((select jsonb_build_object('consulta', x.id, 'inicio', x.inicio, 'fim', x.fim, 'aberta', x.situacao in ('agendada', 'confirmada') and now() between x.inicio - interval '30 minutes' and x.fim + interval '1 hour') from app.consulta x where x.id = l.alvo_id), '{}');
end $$;
-- As respostas entram na ficha como relato do paciente e avisam a nutricionista.
create function app.publico_responder(p_hash text, p_respostas jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico;
begin
  select x.* into l from app.link_publico x where x.id = (app.link_valido(p_hash, 'pre_consulta')).id for update;
  if l.id is null or l.usado_em is not null then return false; end if;
  insert into app.formulario (consultorio_id, paciente_id, tipo, titulo, data, perguntas, respostas, origem, criado_por)
    values (l.consultorio_id, l.paciente_id, 'pre_consulta', l.conteudo ->> 'titulo', (now() at time zone 'America/Sao_Paulo')::date, l.conteudo -> 'perguntas', p_respostas, 'paciente', l.criado_por);
  insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, criado_por) values (l.consultorio_id, l.paciente_id, 'nutricionista', 'Ler a pré-consulta respondida', l.criado_por);
  update app.link_publico set usado_em = now(), conteudo = '{}' where id = l.id;
  return true;
end $$;
create function app.publico_aceitar(p_hash text, p_nome text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico;
begin
  select x.* into l from app.link_publico x where x.id = (app.link_valido(p_hash, 'documento')).id for update;
  if l.id is null or l.usado_em is not null or length(btrim(p_nome)) not between 5 and 120 then return false; end if;
  update app.documento set aceito_em = now(), aceito_nome = btrim(p_nome) where id = l.alvo_id and estado = 'emitido' and aceito_em is null;
  if not found then return false; end if;
  update app.link_publico set usado_em = now() where id = l.id;
  return true;
end $$;

-- ---------------------------------------------------------------- vaga da lista de espera
create function app.publico_vaga(p_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('consultorio', c.nome, 'inicio', o.inicio, 'fim', o.fim, 'modalidade', o.modalidade, 'expira_em', o.expira_em, 'aberta', o.situacao = 'aberta' and o.expira_em > now(), 'aceita', o.situacao = 'aceita')
    from app.oferta_vaga o join app.consultorio c on c.id = o.consultorio_id where o.codigo_hash = p_hash and o.criado_em > now() - interval '30 days'
$$;
create function app.publico_responder_vaga(p_hash text, p_aceita boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from app.oferta_vaga where codigo_hash = p_hash;
  if v is null then return false; end if;
  perform app.fechar_oferta(v, p_aceita);
  return true;
end $$;

-- ---------------------------------------------------------------- página pública e pedidos de horário
create table app.pagina_publica (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null unique references app.consultorio(id),
  endereco text not null unique check (endereco ~ '^[a-z0-9](-?[a-z0-9]){2,58}$'),
  publicada boolean not null default false,
  na_busca boolean not null default false,
  aceita_pedidos boolean not null default false,
  cidade text check (length(cidade) <= 80),
  uf text check (uf ~ '^[A-Z]{2}$'),
  areas text[] not null default '{}' check (cardinality(areas) <= 12),
  modalidades text[] not null default '{}' check (modalidades <@ array['presencial', 'online']),
  apresentacao text not null default '' check (length(apresentacao) <= 3000),
  -- Horários de atendimento: [{dia: 0 a 6, de: "08:00", ate: "12:00"}]
  horarios jsonb not null default '[]' check (jsonb_typeof(horarios) = 'array' and pg_column_size(horarios) <= 4000),
  duracao int not null default 60 check (duracao between 20 and 180),
  antecedencia_horas int not null default 24 check (antecedencia_horas between 1 and 336),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
select app.proteger('pagina_publica', array['nutricionista', 'secretaria'], array['nutricionista']);

create table app.pedido_horario (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  telefone text not null check (telefone ~ '^\d{10,15}$'),
  email text check (length(email) <= 200),
  modalidade text not null check (modalidade in ('presencial', 'online')),
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  situacao text not null default 'novo' check (situacao in ('novo', 'confirmado', 'recusado')),
  consulta_id uuid,
  criado_em timestamptz not null default now()
);
create index on app.pedido_horario(consultorio_id, situacao, inicio);
alter table app.pedido_horario enable row level security;
create policy ler on app.pedido_horario for select to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
grant select on app.pedido_horario to app_usuario;

create function app.publico_pagina(p_endereco text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('consultorio', c.nome, 'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional, 'contato', c.contato, 'endereco', c.endereco,
      'cidade', g.cidade, 'uf', g.uf, 'areas', g.areas, 'modalidades', g.modalidades, 'apresentacao', g.apresentacao, 'aceita_pedidos', g.aceita_pedidos,
      'horarios', g.horarios, 'duracao', g.duracao, 'antecedencia', g.antecedencia_horas)
    from app.pagina_publica g join app.consultorio c on c.id = g.consultorio_id where g.endereco = lower(p_endereco) and g.publicada
$$;
-- Só diz que o período está ocupado. Nunca por quem, nem por quê.
create function app.publico_ocupado(p_endereco text) returns table (inicio timestamptz, fim timestamptz)
language sql stable security definer set search_path = '' as $$
  with g as (select consultorio_id from app.pagina_publica where endereco = lower(p_endereco) and publicada and aceita_pedidos)
  select x.inicio, x.fim from (
    select c.inicio, c.fim from app.consulta c, g where c.consultorio_id = g.consultorio_id and c.situacao in ('agendada', 'confirmada')
    union all select b.inicio, b.fim from app.bloqueio_agenda b, g where b.consultorio_id = g.consultorio_id
    union all select o.inicio, o.fim from app.oferta_vaga o, g where o.consultorio_id = g.consultorio_id and o.situacao = 'aberta' and o.expira_em > now()
    union all select p.inicio, p.fim from app.pedido_horario p, g where p.consultorio_id = g.consultorio_id and p.situacao = 'novo' and p.criado_em > now() - interval '2 days'
  ) x where x.fim > now() and x.inicio < now() + interval '45 days'
$$;
create function app.publico_pedir(p_endereco text, p_nome text, p_telefone text, p_email text, p_modalidade text, p_inicio timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g app.pagina_publica; v_fim timestamptz; v_local timestamp := p_inicio at time zone 'America/Sao_Paulo';
begin
  select * into g from app.pagina_publica where endereco = lower(p_endereco) and publicada and aceita_pedidos;
  if not found or not p_modalidade = any(g.modalidades) then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(g.consultorio_id::text, 0));
  v_fim := p_inicio + make_interval(mins => g.duracao);
  if p_inicio < now() + make_interval(hours => g.antecedencia_horas) or p_inicio > now() + interval '45 days'
     or not exists (select 1 from jsonb_array_elements(g.horarios) h where (h ->> 'dia')::int = extract(dow from v_local)
       and v_local::time >= (h ->> 'de')::time and v_local::time + make_interval(mins => g.duracao) <= (h ->> 'ate')::time and v_local::time + make_interval(mins => g.duracao) > v_local::time)
     or exists (select 1 from app.publico_ocupado(p_endereco) o where o.inicio < v_fim and o.fim > p_inicio) then
    raise exception 'horario_indisponivel' using errcode = '22023';
  end if;
  insert into app.pedido_horario (consultorio_id, nome, telefone, email, modalidade, inicio, fim) values (g.consultorio_id, btrim(p_nome), p_telefone, p_email, p_modalidade, p_inicio, v_fim);
  return true;
end $$;
-- Pedido público só vira consulta quando alguém do consultório liga a uma ficha.
create function app.confirmar_pedido(p_id uuid, p_paciente uuid, p_tipo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p app.pedido_horario; v uuid; v_paciente uuid := p_paciente;
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  select * into p from app.pedido_horario where id = p_id and consultorio_id = app.consultorio_atual() and situacao = 'novo' for update;
  if not found or (p_paciente is not null and not app.paciente_visivel(p_paciente)) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if v_paciente is null then
    insert into app.paciente (consultorio_id, nome, telefone, email, criado_por) values (p.consultorio_id, p.nome, p.telefone, p.email, app.usuario_atual()) returning id into v_paciente;
    insert into app.interessado (consultorio_id, nome, telefone, email, origem, situacao, paciente_id, respondido_em, criado_por)
      values (p.consultorio_id, p.nome, p.telefone, p.email, 'site', 'virou_paciente', v_paciente, now(), app.usuario_atual());
  end if;
  insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por) values (p.consultorio_id, v_paciente, p_tipo, p.modalidade, p.inicio, p.fim, app.usuario_atual()) returning id into v;
  update app.pedido_horario set situacao = 'confirmado', consulta_id = v where id = p.id;
  return v_paciente;
end $$;
create function app.recusar_pedido(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  update app.pedido_horario set situacao = 'recusado' where id = p_id and consultorio_id = app.consultorio_atual() and situacao = 'novo';
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
create function app.publico_busca(p_texto text, p_uf text, p_modalidade text) returns table (endereco text, profissional text, registro text, cidade text, uf text, areas text[], modalidades text[])
language sql stable security definer set search_path = '' as $$
  select g.endereco, coalesce(c.nome_profissional, c.nome), c.registro_profissional, g.cidade, g.uf, g.areas, g.modalidades
    from app.pagina_publica g join app.consultorio c on c.id = g.consultorio_id
   where g.publicada and g.na_busca and (p_uf is null or g.uf = p_uf) and (p_modalidade is null or p_modalidade = any(g.modalidades))
     and (coalesce(p_texto, '') = '' or strpos(app.sem_acento(concat_ws(' ', c.nome_profissional, c.nome, g.cidade, array_to_string(g.areas, ' '))), app.sem_acento(p_texto)) > 0)
   order by lower(coalesce(c.nome_profissional, c.nome)) limit 60
$$;

-- ---------------------------------------------------------------- mensagens
create table app.mensagem (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  consulta_id uuid,
  assunto text not null check (assunto in ('lembrete', 'confirmacao', 'retorno', 'outro')),
  texto text not null check (length(btrim(texto)) between 2 and 1000),
  enviar_em timestamptz not null default now(),
  situacao text not null default 'na_fila' check (situacao in ('na_fila', 'enviada', 'simulada', 'falhou', 'cancelada')),
  enviada_em timestamptz,
  externo_id text,
  tentativas int not null default 0,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, consulta_id) references app.consulta(consultorio_id, id)
);
create unique index um_lembrete_por_consulta on app.mensagem(consulta_id, assunto) where situacao <> 'cancelada' and consulta_id is not null;
create index on app.mensagem(situacao, enviar_em);
alter table app.mensagem enable row level security;
create policy ler on app.mensagem for select to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria') and app.paciente_visivel(paciente_id));
create policy criar on app.mensagem for insert to app_usuario with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria') and app.paciente_visivel(paciente_id));
create policy alterar on app.mensagem for update to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria')) with check (consultorio_id = app.consultorio_atual());
grant select on app.mensagem to app_usuario;
grant insert (consultorio_id, paciente_id, consulta_id, assunto, texto, enviar_em, criado_por), update (situacao, enviada_em, externo_id, tentativas) on app.mensagem to app_usuario;
-- Sem autorização do paciente, a mensagem nem entra na fila.
create function app.exigir_autorizacao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.paciente p where p.id = new.paciente_id and p.aceita_whatsapp and p.telefone is not null and p.arquivado_em is null) then
    raise exception 'sem_autorizacao_whatsapp' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger exigir_autorizacao before insert on app.mensagem for each row execute function app.exigir_autorizacao();
-- Quem retira a autorização, ou cancela a consulta, não recebe o que já estava na fila.
create function app.limpar_fila() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'paciente' then
    if old.aceita_whatsapp and not new.aceita_whatsapp then update app.mensagem set situacao = 'cancelada' where paciente_id = new.id and situacao = 'na_fila'; end if;
  elsif new.situacao = 'cancelada' or new.inicio <> old.inicio then
    update app.mensagem set situacao = 'cancelada' where consulta_id = new.id and situacao in ('na_fila', 'simulada', 'enviada');
  end if;
  return null;
end $$;
create trigger limpar_fila after update of aceita_whatsapp on app.paciente for each row execute function app.limpar_fila();
create trigger limpar_fila after update of situacao, inicio on app.consulta for each row execute function app.limpar_fila();

-- ---------------------------------------------------------------- agenda externa
create table app.agenda_externa (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null unique references app.consultorio(id),
  saida_hash text unique,
  mostra_nome boolean not null default false,
  -- Endereço secreto que o Google fornece para leitura. Só a nutricionista lê.
  entrada_url text check (entrada_url ~ '^https://calendar\.google\.com/calendar/ical/[^\s]+\.ics$' and length(entrada_url) <= 500),
  lida_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
select app.proteger('agenda_externa', array['nutricionista'], array['nutricionista'], array['nutricionista']);
alter table app.bloqueio_agenda add column externo_uid text;
create unique index um_bloqueio_externo on app.bloqueio_agenda(consultorio_id, externo_uid, inicio) where externo_uid is not null;
grant insert (externo_uid) on app.bloqueio_agenda to app_usuario;
create function app.publico_agenda(p_hash text) returns table (id uuid, inicio timestamptz, fim timestamptz, titulo text, situacao text, atualizado timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.inicio, c.fim, case when a.mostra_nome then p.nome else 'Consulta' end, c.situacao, c.criado_em
    from app.agenda_externa a join app.consulta c on c.consultorio_id = a.consultorio_id join app.paciente p on p.id = c.paciente_id
   where a.saida_hash = p_hash and c.situacao in ('agendada', 'confirmada', 'realizada') and c.inicio > now() - interval '90 days' order by c.inicio limit 2000
$$;

-- ---------------------------------------------------------------- videochamada
create table app.sinal_chamada (
  id bigint generated always as identity primary key,
  consulta_id uuid not null references app.consulta(id),
  de text not null check (de in ('consultorio', 'paciente')),
  dados jsonb not null check (pg_column_size(dados) <= 30000),
  criado_em timestamptz not null default now()
);
create index on app.sinal_chamada(consulta_id, id);
alter table app.sinal_chamada enable row level security;
create function app.trocar_sinal(p_consulta uuid, p_de text, p_dados jsonb, p_desde bigint) returns table (id bigint, dados jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  delete from app.sinal_chamada s where s.criado_em < now() - interval '6 hours';
  if p_dados is not null then
    if (select count(*) from app.sinal_chamada s where s.consulta_id = p_consulta) > 2000 then raise exception 'chamada_cheia' using errcode = '22023'; end if;
    insert into app.sinal_chamada (consulta_id, de, dados) values (p_consulta, p_de, p_dados);
  end if;
  return query select s.id, s.dados from app.sinal_chamada s where s.consulta_id = p_consulta and s.de <> p_de and s.id > p_desde order by s.id limit 200;
end $$;
create function app.sinal_consultorio(p_consulta uuid, p_dados jsonb, p_desde bigint) returns table (id bigint, dados jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  if not exists (select 1 from app.consulta c where c.id = p_consulta and c.consultorio_id = app.consultorio_atual() and c.modalidade = 'online' and c.situacao in ('agendada', 'confirmada') and app.teleconsulta_liberada(c.paciente_id)) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  return query select * from app.trocar_sinal(p_consulta, 'consultorio', p_dados, p_desde);
end $$;
create function app.publico_sinal(p_hash text, p_dados jsonb, p_desde bigint) returns table (id bigint, dados jsonb)
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico := app.link_valido(p_hash, 'chamada');
begin
  if l.id is null or not exists (select 1 from app.consulta c where c.id = l.alvo_id and c.situacao in ('agendada', 'confirmada') and now() between c.inicio - interval '30 minutes' and c.fim + interval '1 hour') then
    raise exception 'chamada_fechada' using errcode = '22023';
  end if;
  return query select * from app.trocar_sinal(l.alvo_id, 'paciente', p_dados, p_desde);
end $$;

-- ---------------------------------------------------------------- gravação
create table app.gravacao (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  modalidade text not null check (modalidade in ('presencial', 'online')),
  arquivo_id uuid references app.arquivo(id) on delete set null,
  segundos int check (segundos between 0 and 28800),
  transcricao text not null default '' check (length(transcricao) <= 400000),
  transcrita_por text check (transcrita_por in ('manual', 'servico', 'simulador')),
  apagar_audio_em date not null default current_date + 30,
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.gravacao(consultorio_id, paciente_id);
select app.proteger('gravacao', array['nutricionista'], array['nutricionista'], array['nutricionista']);
create function app.consentiu(p_paciente uuid, p_tipo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.paciente_visivel(p_paciente) and exists (select 1 from app.termo_aceite t join app.paciente p on p.id = t.paciente_id
    where t.paciente_id = p_paciente and t.consultorio_id = app.consultorio_atual() and t.tipo = p_tipo and t.revogado_em is null
      and p.nascimento is not null and (p.nascimento <= current_date - interval '16 years' or t.responsavel_nome is not null))
$$;
create function app.exigir_consentimento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not app.consentiu(new.paciente_id, 'gravacao_' || new.modalidade) then raise exception 'falta_consentimento_gravacao' using errcode = '22023'; end if;
  return new;
end $$;
create trigger exigir_consentimento before insert on app.gravacao for each row execute function app.exigir_consentimento();

-- ---------------------------------------------------------------- inteligência artificial: uso, limite e conversas
create table app.uso_ia (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid,
  funcao text not null check (length(funcao) <= 40),
  modelo text not null check (length(modelo) <= 60),
  entrada int not null default 0 check (entrada >= 0),
  saida int not null default 0 check (saida >= 0),
  custo_usd numeric(10, 5) not null default 0 check (custo_usd >= 0),
  simulado boolean not null default false,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.uso_ia(consultorio_id, criado_em);
alter table app.uso_ia enable row level security;
create policy ler on app.uso_ia for select to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'estagiaria'));
create policy criar on app.uso_ia for insert to app_usuario with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and (select app.funcao_atual()) in ('nutricionista', 'estagiaria') and (paciente_id is null or app.paciente_visivel(paciente_id)));
grant select, insert on app.uso_ia to app_usuario;

create table app.conversa (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid,
  titulo text not null check (length(btrim(titulo)) between 1 and 120),
  mensagens jsonb not null default '[]' check (jsonb_typeof(mensagens) = 'array' and pg_column_size(mensagens) <= 900000),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
select app.proteger('conversa', array['nutricionista'], array['nutricionista']);
create policy so_minha on app.conversa as restrictive for all to app_usuario using (criado_por = app.usuario_atual());

-- ---------------------------------------------------------------- chave de leitura para o Claude
create table app.chave_leitura (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 60),
  codigo_hash text not null unique check (codigo_hash ~ '^[0-9a-f]{64}$'),
  expira_em timestamptz not null check (expira_em <= criado_em + interval '1 year'),
  usada_em timestamptz,
  cancelada_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now()
);
alter table app.chave_leitura enable row level security;
create policy minhas on app.chave_leitura for all to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista' and criado_por = app.usuario_atual())
  with check (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista' and criado_por = app.usuario_atual());
grant select (id, consultorio_id, nome, expira_em, usada_em, cancelada_em, criado_por, criado_em), insert (consultorio_id, nome, codigo_hash, expira_em, criado_por), update (cancelada_em) on app.chave_leitura to app_usuario;
create trigger auditar after insert or update on app.chave_leitura for each row execute function app.auditar_agrupado();
create function app.publico_chave(p_hash text) returns table (usuario_id text, consultorio_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  return query update app.chave_leitura k set usada_em = now() where k.codigo_hash = p_hash and k.cancelada_em is null and k.expira_em > now() returning k.criado_por, k.consultorio_id;
end $$;

-- ---------------------------------------------------------------- quem pode executar o quê
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
    and p.proname in ('publico_limite','modelos_pre_consulta','criar_link','cancelar_link','link_valido','publico_abrir','publico_responder','publico_aceitar','publico_vaga','publico_responder_vaga','publico_pagina','publico_ocupado','publico_pedir',
      'confirmar_pedido','recusar_pedido','publico_busca','exigir_autorizacao','limpar_fila','publico_agenda','trocar_sinal','sinal_consultorio','publico_sinal','consentiu','exigir_consentimento','publico_chave') loop
    execute format('revoke execute on function %s from public', f);
    if f::text like 'app.publico_%' then execute format('grant execute on function %s to app_publico', f); end if;
  end loop;
end $$;
revoke execute on function app.conferir_documento(text) from app_usuario;
grant execute on function app.conferir_documento(text) to app_publico;
grant execute on function app.modelos_pre_consulta(), app.criar_link(uuid, text, uuid, text, int), app.cancelar_link(uuid), app.confirmar_pedido(uuid, uuid, text), app.recusar_pedido(uuid),
  app.sinal_consultorio(uuid, jsonb, bigint), app.consentiu(uuid, text) to app_usuario;
