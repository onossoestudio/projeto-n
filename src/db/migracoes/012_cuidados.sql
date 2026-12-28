-- Alergias, acompanhamento sem peso, retomada na consulta seguinte e contato na primeira semana.

-- ---------------------------------------------------------------- cuidados do paciente
-- Fica fora da ficha cadastral porque é dado de saúde: a secretária não lê.
create table app.cuidado (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null unique,
  alergias jsonb not null default '[]' check (jsonb_typeof(alergias) = 'array' and pg_column_size(alergias) <= 8000),
  sem_alergia boolean not null default false,
  sem_peso boolean not null default false,
  observar text not null default '' check (length(observar) <= 300),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (not (sem_alergia and jsonb_array_length(alergias) > 0)),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
select app.proteger('cuidado', array['nutricionista', 'estagiaria'], array['nutricionista']);

-- Quem confirmou um alimento em conflito com a alergia, quando e por quê. Não muda depois.
create table app.conferencia_alergia (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  plano_id uuid not null,
  conflitos text[] not null check (cardinality(conflitos) between 1 and 400),
  descricao text not null check (length(descricao) <= 8000),
  motivo text not null check (length(btrim(motivo)) between 5 and 1000),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id),
  foreign key (consultorio_id, plano_id) references app.plano(consultorio_id, id)
);
create index on app.conferencia_alergia(plano_id);
select app.proteger('conferencia_alergia', array['nutricionista', 'estagiaria'], '{}', '{}', 'planos');
grant insert (consultorio_id, paciente_id, plano_id, conflitos, descricao, motivo, criado_por) on app.conferencia_alergia to app_usuario;
create policy criar on app.conferencia_alergia for insert to app_usuario with check (consultorio_id = app.consultorio_atual()
  and criado_por = app.usuario_atual() and (select app.funcao_atual()) = 'nutricionista' and app.paciente_visivel(paciente_id)
  and exists (select 1 from app.plano p where p.id = plano_id and p.paciente_id = conferencia_alergia.paciente_id));

-- ---------------------------------------------------------------- retomar na próxima
alter table app.registro_clinico add column retomar text not null default '' check (length(retomar) <= 4000);
create or replace function app.versionar_registro() returns trigger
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
        'conduta', old.conduta, 'retomar', old.retomar, 'origem', old.origem, 'revisado_em', old.revisado_em), coalesce(old.revisado_por, old.criado_por));
    new.versao := old.versao + 1; new.revisado_em := null; new.revisado_por := null;
  elsif new.estado = 'revisado' then
    new.revisado_em := now(); new.revisado_por := app.usuario_atual();
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- primeira semana
-- O contato passa a vencer cinco dias depois da entrega, e não sete.
create or replace function app.liberar_plano(p_id uuid, p_visto timestamptz, p_conteudo jsonb, p_resumo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v app.plano; v_entrega uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  select * into v from app.plano where id = p_id and consultorio_id = app.consultorio_atual() and arquivado_em is null for update;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if v.atualizado_em <> p_visto then raise exception 'mudou_antes' using errcode = '40001'; end if;
  if v.estado <> 'aprovado' then raise exception 'plano_sem_aprovacao' using errcode = '42501'; end if;
  if not exists (select 1 from app.consulta c where c.paciente_id = v.paciente_id and c.consultorio_id = v.consultorio_id and c.situacao = 'realizada') then
    raise exception 'sem_consulta' using errcode = '42501';
  end if;
  update app.plano set estado = 'liberado', liberado_em = now() where id = p_id;
  insert into app.entrega (consultorio_id, paciente_id, tipo, origem_id, titulo, resumo, conteudo, criado_por)
    values (v.consultorio_id, v.paciente_id, 'plano', v.id, v.nome, p_resumo, p_conteudo, app.usuario_atual()) returning id into v_entrega;
  insert into app.revisao_plano (consultorio_id, paciente_id, plano_id, passo, criado_por)
    values (v.consultorio_id, v.paciente_id, v.id, 'liberado', app.usuario_atual());
  update app.tarefa set concluida_em = now() where consultorio_id = v.consultorio_id and paciente_id = v.paciente_id
    and titulo in ('Montar plano alimentar', 'Corrigir plano devolvido') and concluida_em is null;
  if not exists (select 1 from app.tarefa t where t.paciente_id = v.paciente_id and t.titulo = 'Perguntar como foi a primeira semana' and t.concluida_em is null) then
    insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, prazo, origem, criado_por) values
      (v.consultorio_id, v.paciente_id, app.fila('estagiaria', v.paciente_id), 'Perguntar como foi a primeira semana', current_date + 5, 'manual', app.usuario_atual()),
      (v.consultorio_id, v.paciente_id, app.fila('secretaria', v.paciente_id), 'Agendar retorno', current_date + 21, 'manual', app.usuario_atual());
  end if;
  return v_entrega;
end $$;
