-- Bloco F: programa com saldo, financeiro enxuto, lista de espera, família, primeiro contato e retorno.
alter table app.consultorio add column regras jsonb not null default '{"retorno_dias": 30, "prazo_vaga_min": 120, "precos": {}}' check (pg_column_size(regras) <= 4000);
grant update (regras) on app.consultorio to app_usuario;

-- ---------------------------------------------------------------- programa com saldo
create table app.programa (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  descricao text not null default '' check (length(descricao) <= 2000),
  consultas int not null check (consultas between 1 and 60),
  validade_dias int not null check (validade_dias between 7 and 730),
  intervalo_dias int not null default 30 check (intervalo_dias between 1 and 365),
  valor numeric(12, 2) not null check (valor >= 0),
  falta_desconta boolean not null default false,
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, id)
);
select app.proteger('programa', array['nutricionista', 'secretaria'], array['nutricionista']);

-- As condições são copiadas na contratação: mudar o programa depois não muda o que foi combinado.
create table app.programa_paciente (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  programa_id uuid not null,
  nome text not null,
  consultas int not null check (consultas between 1 and 60),
  intervalo_dias int not null,
  falta_desconta boolean not null,
  valor numeric(12, 2) not null check (valor >= 0),
  inicio date not null,
  fim date not null check (fim > inicio),
  encerrado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, id),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, programa_id) references app.programa(consultorio_id, id)
);
create index on app.programa_paciente(consultorio_id, paciente_id);
select app.proteger('programa_paciente', array['nutricionista', 'secretaria'], array['nutricionista']);
revoke insert, update on app.programa_paciente from app_usuario;
grant update (encerrado_em, fim) on app.programa_paciente to app_usuario;

-- Uma linha por consulta descontada. A chave única impede desconto em dobro.
create table app.programa_uso (
  consulta_id uuid primary key,
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  programa_paciente_id uuid not null,
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, consulta_id) references app.consulta(consultorio_id, id),
  foreign key (consultorio_id, programa_paciente_id) references app.programa_paciente(consultorio_id, id)
);
create index on app.programa_uso(programa_paciente_id);
alter table app.programa_uso enable row level security;
create policy ler on app.programa_uso for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and (select app.funcao_atual()) in ('nutricionista', 'secretaria') and app.paciente_visivel(paciente_id));
grant select on app.programa_uso to app_usuario;

-- ---------------------------------------------------------------- financeiro
create table app.custo_fixo (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  valor numeric(12, 2) not null check (valor > 0),
  dia int not null check (dia between 1 and 31),
  inicio date not null,
  fim date check (fim >= inicio),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, id)
);
select app.proteger('custo_fixo', array['nutricionista'], array['nutricionista']);

create table app.lancamento (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  tipo text not null check (tipo in ('entrada', 'saida')),
  descricao text not null check (length(btrim(descricao)) between 2 and 160),
  valor numeric(12, 2) not null check (valor > 0),
  vencimento date not null,
  pago_em date,
  forma text check (forma in ('pix', 'cartao', 'dinheiro', 'transferencia', 'boleto', 'outro')),
  paciente_id uuid,
  consulta_id uuid,
  programa_paciente_id uuid,
  custo_fixo_id uuid,
  mes date check (extract(day from mes) = 1),
  cancelado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((custo_fixo_id is null) = (mes is null)),
  check (tipo = 'entrada' or paciente_id is null),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, consulta_id) references app.consulta(consultorio_id, id),
  foreign key (consultorio_id, programa_paciente_id) references app.programa_paciente(consultorio_id, id),
  foreign key (consultorio_id, custo_fixo_id) references app.custo_fixo(consultorio_id, id)
);
create unique index um_custo_por_mes on app.lancamento(custo_fixo_id, mes) where cancelado_em is null;
create unique index uma_cobranca_por_consulta on app.lancamento(consulta_id) where cancelado_em is null;
create index on app.lancamento(consultorio_id, vencimento);
select app.proteger('lancamento', array['nutricionista'], array['nutricionista']);
-- A secretária vê só o que os pacientes têm a pagar. Despesas e totais não aparecem para ela.
create policy ler_recebimentos on app.lancamento for select to app_usuario using (consultorio_id = app.consultorio_atual()
  and tipo = 'entrada' and paciente_id is not null and cancelado_em is null
  and (select app.funcao_atual()) = 'secretaria' and (select app.permitido('recebimentos')) and app.paciente_visivel(paciente_id));

create function app.marcar_pagamento(p_id uuid, p_dia date, p_forma text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  if p_dia > current_date + 1 then raise exception 'data_futura' using errcode = '22023'; end if;
  update app.lancamento set pago_em = p_dia, forma = p_forma
   where id = p_id and consultorio_id = app.consultorio_atual() and cancelado_em is null and pago_em is null
     and (app.funcao_atual() = 'nutricionista' or (tipo = 'entrada' and paciente_id is not null and app.permitido('recebimentos')));
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

-- Contrata o programa e cria as parcelas. A última recebe a diferença de centavos.
create function app.contratar_programa(p_programa uuid, p_paciente uuid, p_inicio date, p_parcelas int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g app.programa; v uuid; v_parcela numeric(12, 2);
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_parcelas not between 1 and 24 then raise exception 'parcelas_invalidas' using errcode = '22023'; end if;
  select * into g from app.programa where id = p_programa and consultorio_id = app.consultorio_atual() and arquivado_em is null;
  if not found or not app.paciente_visivel(p_paciente) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  insert into app.programa_paciente (consultorio_id, paciente_id, programa_id, nome, consultas, intervalo_dias, falta_desconta, valor, inicio, fim, criado_por)
    values (g.consultorio_id, p_paciente, g.id, g.nome, g.consultas, g.intervalo_dias, g.falta_desconta, g.valor, p_inicio, p_inicio + g.validade_dias, app.usuario_atual())
    returning id into v;
  v_parcela := trunc(g.valor / p_parcelas, 2);
  if v_parcela > 0 then
    insert into app.lancamento (consultorio_id, tipo, descricao, valor, vencimento, paciente_id, programa_paciente_id, criado_por)
      select g.consultorio_id, 'entrada', g.nome || case when p_parcelas > 1 then ', parcela ' || i || ' de ' || p_parcelas else '' end,
             case when i = p_parcelas then g.valor - v_parcela * (p_parcelas - 1) else v_parcela end,
             (p_inicio + make_interval(months => i - 1))::date, p_paciente, v, app.usuario_atual()
        from generate_series(1, p_parcelas) i;
  end if;
  return v;
end $$;

-- Consulta realizada desconta uma vez. Se a falta for desfeita, o saldo volta.
create function app.acertar_consulta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_programa uuid; v_preco numeric;
begin
  if new.situacao = old.situacao then return null; end if;
  if new.situacao not in ('realizada', 'faltou') then
    delete from app.programa_uso where consulta_id = new.id;
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.paciente_id::text, 1));
  select g.id into v_programa from app.programa_paciente g
   where g.paciente_id = new.paciente_id and g.consultorio_id = new.consultorio_id and g.encerrado_em is null
     and (new.inicio at time zone 'America/Sao_Paulo')::date between g.inicio and g.fim
     and (new.situacao = 'realizada' or g.falta_desconta)
     and g.consultas > (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id)
   order by g.fim, g.criado_em limit 1;
  if v_programa is not null then
    insert into app.programa_uso (consulta_id, consultorio_id, paciente_id, programa_paciente_id)
      values (new.id, new.consultorio_id, new.paciente_id, v_programa) on conflict (consulta_id) do nothing;
  elsif new.situacao = 'realizada' and not exists (select 1 from app.programa_uso u where u.consulta_id = new.id) then
    select (c.regras -> 'precos' ->> new.tipo)::numeric into v_preco from app.consultorio c where c.id = new.consultorio_id;
    if v_preco > 0 then
      insert into app.lancamento (consultorio_id, tipo, descricao, valor, vencimento, paciente_id, consulta_id, criado_por)
        values (new.consultorio_id, 'entrada', case new.tipo when 'primeira' then 'Primeira consulta' when 'retorno' then 'Retorno' else 'Avaliação' end,
          v_preco, (new.inicio at time zone 'America/Sao_Paulo')::date, new.paciente_id, new.id, app.usuario_atual())
        on conflict do nothing;
    end if;
  end if;
  return null;
end $$;
create trigger acertar_consulta after update of situacao on app.consulta for each row execute function app.acertar_consulta();

-- ---------------------------------------------------------------- lista de espera
create table app.lista_espera (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('primeira', 'retorno', 'avaliacao')),
  modalidade text check (modalidade in ('presencial', 'online')),
  dias int[] not null default '{}' check (dias <@ array[0, 1, 2, 3, 4, 5, 6]),
  turnos text[] not null default '{}' check (turnos <@ array['manha', 'tarde', 'noite']),
  observacao text check (length(observacao) <= 300),
  saiu_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, id),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create unique index uma_espera_por_paciente on app.lista_espera(paciente_id) where saiu_em is null;
select app.proteger('lista_espera', array['nutricionista', 'secretaria'], array['nutricionista', 'secretaria']);

create table app.oferta_vaga (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  espera_id uuid not null,
  modalidade text not null check (modalidade in ('presencial', 'online')),
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  situacao text not null default 'aberta' check (situacao in ('aberta', 'aceita', 'recusada', 'expirada', 'cancelada')),
  expira_em timestamptz not null,
  codigo_hash text unique,
  consulta_id uuid,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, espera_id) references app.lista_espera(consultorio_id, id),
  -- O mesmo horário nunca fica oferecido a duas pessoas ao mesmo tempo.
  constraint vaga_ja_oferecida exclude using gist (consultorio_id with =, tstzrange(inicio, fim) with &&) where (situacao = 'aberta')
);
select app.proteger('oferta_vaga', array['nutricionista', 'secretaria'], '{}');
revoke select on app.oferta_vaga from app_usuario;
grant select (id, consultorio_id, paciente_id, espera_id, modalidade, inicio, fim, situacao, expira_em, consulta_id, criado_em) on app.oferta_vaga to app_usuario;

create function app.oferecer_vaga(p_espera uuid, p_inicio timestamptz, p_fim timestamptz, p_modalidade text, p_minutos int, p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e app.lista_espera; v uuid;
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  if p_inicio <= now() or p_minutos not between 10 and 2880 then raise exception 'vaga_invalida' using errcode = '22023'; end if;
  select * into e from app.lista_espera where id = p_espera and consultorio_id = app.consultorio_atual() and saiu_em is null;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  update app.oferta_vaga set situacao = 'expirada' where consultorio_id = e.consultorio_id and situacao = 'aberta' and expira_em <= now();
  if exists (select 1 from app.consulta c where c.consultorio_id = e.consultorio_id and c.situacao in ('agendada', 'confirmada', 'realizada') and c.inicio < p_fim and c.fim > p_inicio) then
    raise exception 'horario_ocupado' using errcode = '23P01';
  end if;
  insert into app.oferta_vaga (consultorio_id, paciente_id, espera_id, modalidade, inicio, fim, expira_em, codigo_hash, criado_por)
    values (e.consultorio_id, e.paciente_id, e.id, p_modalidade, p_inicio, p_fim, least(now() + make_interval(mins => p_minutos), p_inicio), p_hash, app.usuario_atual()) returning id into v;
  return v;
end $$;

-- Resposta em um passo só: ou a consulta entra na agenda, ou nada muda.
create function app.fechar_oferta(p_id uuid, p_aceita boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o app.oferta_vaga; v uuid;
begin
  select * into o from app.oferta_vaga where id = p_id for update;
  if not found or o.situacao <> 'aberta' then raise exception 'oferta_encerrada' using errcode = '22023'; end if;
  if o.expira_em <= now() then raise exception 'oferta_vencida' using errcode = '22023'; end if;
  if not p_aceita then
    update app.oferta_vaga set situacao = 'recusada' where id = o.id;
    return null;
  end if;
  insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, situacao, criado_por)
    select o.consultorio_id, o.paciente_id, e.tipo, o.modalidade, o.inicio, o.fim, 'confirmada', o.criado_por from app.lista_espera e where e.id = o.espera_id returning id into v;
  update app.oferta_vaga set situacao = 'aceita', consulta_id = v where id = o.id;
  update app.lista_espera set saiu_em = now() where id = o.espera_id;
  return v;
end $$;
create function app.responder_oferta(p_id uuid, p_aceita boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  if not exists (select 1 from app.oferta_vaga where id = p_id and consultorio_id = app.consultorio_atual()) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  return app.fechar_oferta(p_id, p_aceita);
end $$;
create function app.cancelar_oferta(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  update app.oferta_vaga set situacao = 'cancelada' where id = p_id and consultorio_id = app.consultorio_atual() and situacao = 'aberta';
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

-- ---------------------------------------------------------------- família, primeiro contato e retorno
create table app.vinculo_familiar (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  responsavel_id uuid not null,
  dependente_id uuid not null check (dependente_id <> responsavel_id),
  parentesco text not null check (length(btrim(parentesco)) between 2 and 40),
  paga boolean not null default false,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (responsavel_id, dependente_id),
  foreign key (consultorio_id, responsavel_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, dependente_id) references app.paciente(consultorio_id, id)
);
select app.proteger('vinculo_familiar', array['nutricionista', 'secretaria', 'estagiaria'], array['nutricionista', 'secretaria'], array['nutricionista', 'secretaria']);
create policy visiveis on app.vinculo_familiar as restrictive for all to app_usuario
  using (app.paciente_visivel(responsavel_id) and app.paciente_visivel(dependente_id));

create table app.interessado (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  telefone text check (telefone ~ '^\d{10,15}$'),
  email text check (length(email) <= 200),
  origem text not null check (origem in ('indicacao', 'instagram', 'site', 'busca', 'whatsapp', 'outro')),
  recado text check (length(recado) <= 1000),
  situacao text not null default 'novo' check (situacao in ('novo', 'respondido', 'virou_paciente', 'desistiu')),
  paciente_id uuid,
  respondido_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.interessado(consultorio_id, situacao);
select app.proteger('interessado', array['nutricionista', 'secretaria'], array['nutricionista', 'secretaria']);

-- Quem já foi chamado sai da fila até a data combinada.
create table app.retorno_adiado (
  paciente_id uuid primary key,
  consultorio_id uuid not null references app.consultorio(id),
  ate date not null,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
alter table app.retorno_adiado enable row level security;
create policy tudo on app.retorno_adiado for all to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) in ('nutricionista', 'secretaria') and app.paciente_visivel(paciente_id))
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual());
grant select, insert, update on app.retorno_adiado to app_usuario;

revoke execute on function app.marcar_pagamento(uuid, date, text), app.contratar_programa(uuid, uuid, date, int), app.acertar_consulta(),
  app.oferecer_vaga(uuid, timestamptz, timestamptz, text, int, text), app.fechar_oferta(uuid, boolean), app.responder_oferta(uuid, boolean), app.cancelar_oferta(uuid) from public;
grant execute on function app.marcar_pagamento(uuid, date, text), app.contratar_programa(uuid, uuid, date, int),
  app.oferecer_vaga(uuid, timestamptz, timestamptz, text, int, text), app.responder_oferta(uuid, boolean), app.cancelar_oferta(uuid) to app_usuario;
