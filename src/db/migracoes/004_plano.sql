-- Blocos D e E: alimentos, receitas, equivalentes, plano com revisão, entrega, conduta, documentos e marca.

-- ---------------------------------------------------------------- alimentos
create table app.alimento (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid references app.consultorio(id),
  fonte text not null check (length(fonte) <= 80),
  codigo text,
  nome text not null check (length(btrim(nome)) between 2 and 240),
  grupo text check (length(grupo) <= 80),
  nutrientes jsonb not null check (pg_column_size(nutrientes) <= 8000),
  medidas jsonb not null default '[]' check (pg_column_size(medidas) <= 8000),
  arquivado_em timestamptz,
  criado_por text references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((consultorio_id is null) = (criado_por is null)),
  unique nulls not distinct (consultorio_id, fonte, codigo, nome)
);
select app.proteger('alimento', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria']);
-- A base pública não tem dono: todos leem, ninguém altera.
drop policy ler on app.alimento;
create policy ler on app.alimento for select to app_usuario
  using ((consultorio_id is null or consultorio_id = app.consultorio_atual()) and (select app.funcao_atual()) in ('nutricionista', 'estagiaria'));
create function app.sem_acento(t text) returns text language sql immutable set search_path = '' as
$$ select translate(lower(t), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') $$;
create index on app.alimento(consultorio_id);

-- Medida caseira do jeito da nutricionista, também para os alimentos da base pública.
create table app.medida_caseira (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  alimento_id uuid not null references app.alimento(id),
  nome text not null check (length(btrim(nome)) between 1 and 80),
  gramas numeric not null check (gramas > 0 and gramas <= 5000),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  unique (consultorio_id, alimento_id, nome)
);
select app.proteger('medida_caseira', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria']);

create table app.receita (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  rendimento numeric not null default 1 check (rendimento > 0 and rendimento <= 200),
  porcao text check (length(porcao) <= 80),
  ingredientes jsonb not null default '[]' check (jsonb_typeof(ingredientes) = 'array' and pg_column_size(ingredientes) <= 60000),
  preparo text not null default '' check (length(preparo) <= 8000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
select app.proteger('receita', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria']);

create table app.grupo_equivalente (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  itens jsonb not null default '[]' check (jsonb_typeof(itens) = 'array' and pg_column_size(itens) <= 60000),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
select app.proteger('grupo_equivalente', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria']);

-- ---------------------------------------------------------------- plano
create table app.plano (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  nome text not null check (length(btrim(nome)) between 2 and 120),
  dias int[] not null default '{0,1,2,3,4,5,6}' check (dias <@ array[0,1,2,3,4,5,6] and cardinality(dias) between 1 and 7),
  conteudo jsonb not null default '{"refeicoes": []}' check (pg_column_size(conteudo) <= 400000),
  meta jsonb not null default '{}' check (pg_column_size(meta) <= 4000),
  com_ia boolean not null default false,
  estado text not null default 'rascunho' check (estado in ('rascunho', 'em_revisao', 'aprovado', 'liberado')),
  comentario text check (length(comentario) <= 4000),
  aprovado_em timestamptz,
  aprovado_por text references identidade.usuario(id),
  liberado_em timestamptz,
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (consultorio_id, id),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.plano(consultorio_id, paciente_id);
create index on app.plano(consultorio_id, estado) where arquivado_em is null;
select app.proteger('plano', array['nutricionista', 'estagiaria'], array['nutricionista', 'estagiaria'], '{}', 'planos');
-- Estado e aprovação só mudam pelas funções abaixo.
revoke insert, update on app.plano from app_usuario;
grant insert (consultorio_id, paciente_id, nome, dias, conteudo, meta, com_ia, criado_por) on app.plano to app_usuario;
grant update (nome, dias, conteudo, meta, com_ia, arquivado_em) on app.plano to app_usuario;

create table app.revisao_plano (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  plano_id uuid not null references app.plano(id),
  passo text not null check (passo in ('enviado', 'devolvido', 'aprovado', 'liberado', 'reaberto')),
  comentario text,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now()
);
create index on app.revisao_plano(plano_id, criado_em);
select app.proteger('revisao_plano', array['nutricionista', 'estagiaria'], '{}', '{}', 'planos');

-- O que foi entregue fica guardado como era no dia, mesmo que o plano mude depois.
create table app.entrega (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('plano', 'documento', 'material')),
  origem_id uuid not null,
  titulo text not null,
  resumo text check (length(resumo) <= 1000),
  conteudo jsonb not null check (pg_column_size(conteudo) <= 900000),
  retirado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.entrega(consultorio_id, paciente_id, criado_em desc);
select app.proteger('entrega', array['nutricionista', 'estagiaria'], '{}');
grant update (retirado_em) on app.entrega to app_usuario;
create policy retirar on app.entrega for update to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista') with check (consultorio_id = app.consultorio_atual());

-- Mudou o plano depois de enviado, aprovado ou liberado: volta a rascunho e pede nova aprovação.
create function app.reabrir_plano() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.estado <> 'rascunho' and new.estado = old.estado
     and (new.conteudo, new.dias, new.nome) is distinct from (old.conteudo, old.dias, old.nome) then
    new.estado := 'rascunho'; new.aprovado_em := null; new.aprovado_por := null;
    insert into app.revisao_plano (consultorio_id, paciente_id, plano_id, passo, criado_por)
      values (new.consultorio_id, new.paciente_id, new.id, 'reaberto', app.usuario_atual());
  end if;
  return new;
end $$;
create trigger reabrir before update on app.plano for each row execute function app.reabrir_plano();

create function app.mover_plano(p_id uuid, p_passo text, p_comentario text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v app.plano; v_novo text; v_quem text;
begin
  select * into v from app.plano where id = p_id and consultorio_id = app.consultorio_atual() and arquivado_em is null for update;
  if not found or not app.paciente_visivel(v.paciente_id) or not app.permitido('planos') then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if p_passo = 'enviado' then
    perform app.exigir_funcao(array['estagiaria', 'nutricionista']);
    if v.estado <> 'rascunho' then raise exception 'passo_invalido' using errcode = '22023'; end if;
    v_novo := 'em_revisao';
    insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, origem, criado_por)
      values (v.consultorio_id, v.paciente_id, 'nutricionista', 'Revisar plano alimentar', 'manual', app.usuario_atual());
  elsif p_passo = 'devolvido' then
    perform app.exigir_funcao(array['nutricionista']);
    if v.estado <> 'em_revisao' then raise exception 'passo_invalido' using errcode = '22023'; end if;
    if length(btrim(coalesce(p_comentario, ''))) < 3 then raise exception 'falta_comentario' using errcode = '22023'; end if;
    v_novo := 'rascunho';
    insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, origem, criado_por)
      values (v.consultorio_id, v.paciente_id, 'estagiaria', 'Corrigir plano devolvido', 'manual', app.usuario_atual());
  elsif p_passo = 'aprovado' then
    perform app.exigir_funcao(array['nutricionista']);
    if v.estado not in ('rascunho', 'em_revisao') then raise exception 'passo_invalido' using errcode = '22023'; end if;
    v_novo := 'aprovado';
  else raise exception 'passo_invalido' using errcode = '22023';
  end if;
  update app.plano set estado = v_novo, comentario = case when p_passo = 'devolvido' then btrim(p_comentario) when p_passo = 'enviado' then comentario end,
    aprovado_em = case when v_novo = 'aprovado' then now() end, aprovado_por = case when v_novo = 'aprovado' then app.usuario_atual() end where id = p_id;
  if p_passo in ('devolvido', 'aprovado') then
    update app.tarefa set concluida_em = now() where consultorio_id = v.consultorio_id and paciente_id = v.paciente_id
      and titulo = 'Revisar plano alimentar' and concluida_em is null;
  end if;
  insert into app.revisao_plano (consultorio_id, paciente_id, plano_id, passo, comentario, criado_por)
    values (v.consultorio_id, v.paciente_id, v.id, p_passo, nullif(btrim(p_comentario), ''), app.usuario_atual());
end $$;

-- Quem recebe cada fila: se não houver a pessoa, fica com a nutricionista.
create function app.fila(p_funcao text, p_paciente uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from app.membro m join app.paciente p on p.id = p_paciente
    where m.consultorio_id = app.consultorio_atual() and m.funcao = p_funcao and m.revogado_em is null
      and (m.termino is null or m.termino >= current_date) and (p_funcao <> 'estagiaria' or not p.recusa_estagiaria))
    then p_funcao else 'nutricionista' end
$$;

create function app.liberar_plano(p_id uuid, p_visto timestamptz, p_conteudo jsonb, p_resumo text) returns uuid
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
      (v.consultorio_id, v.paciente_id, app.fila('estagiaria', v.paciente_id), 'Perguntar como foi a primeira semana', current_date + 7, 'manual', app.usuario_atual()),
      (v.consultorio_id, v.paciente_id, app.fila('secretaria', v.paciente_id), 'Agendar retorno', current_date + 21, 'manual', app.usuario_atual());
  end if;
  return v_entrega;
end $$;

-- ---------------------------------------------------------------- conduta e documentos
create table app.conduta (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  tipo text not null check (tipo in ('suplemento', 'manipulado', 'fitoterapico', 'orientacao', 'meta')),
  titulo text not null check (length(btrim(titulo)) between 2 and 160),
  conteudo jsonb not null default '{}' check (pg_column_size(conteudo) <= 40000),
  incluir boolean not null default true,
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.conduta(consultorio_id, paciente_id);
select app.proteger('conduta', array['nutricionista', 'estagiaria'], array['nutricionista'], '{}', 'planos');

create table app.documento (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  categoria text not null check (categoria in ('atestado', 'relatorio', 'encaminhamento', 'recibo', 'contrato', 'pedido_exames', 'termo', 'livre')),
  titulo text not null check (length(btrim(titulo)) between 2 and 160),
  texto text not null default '' check (length(texto) <= 40000),
  com_ia boolean not null default false,
  estado text not null default 'rascunho' check (estado in ('rascunho', 'emitido', 'anulado')),
  emitido_em timestamptz,
  codigo text unique check (codigo ~ '^[A-Z2-9]{12}$'),
  resumo_hash text,
  assinante text,
  registro text,
  aceito_em timestamptz,
  aceito_nome text,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.documento(consultorio_id, paciente_id);
select app.proteger('documento', array['nutricionista'], array['nutricionista']);
revoke insert, update on app.documento from app_usuario;
grant insert (consultorio_id, paciente_id, categoria, titulo, texto, com_ia, criado_por) on app.documento to app_usuario;
grant update (titulo, texto, com_ia) on app.documento to app_usuario;
create function app.documento_fechado() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.estado <> 'rascunho' and (new.titulo, new.texto, new.categoria, new.com_ia) is distinct from (old.titulo, old.texto, old.categoria, old.com_ia) then
    raise exception 'documento_emitido' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger fechado before update on app.documento for each row execute function app.documento_fechado();

create function app.emitir_documento(p_id uuid, p_codigo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v app.documento;
begin
  perform app.exigir_funcao(array['nutricionista']);
  select * into v from app.documento where id = p_id and consultorio_id = app.consultorio_atual() for update;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if v.estado <> 'rascunho' then raise exception 'documento_emitido' using errcode = '42501'; end if;
  if v.texto ~ '\[[^\]]*\]|_{3,}' or length(btrim(v.texto)) < 5 then raise exception 'documento_com_lacuna' using errcode = '22023'; end if;
  update app.documento d set estado = 'emitido', emitido_em = now(), codigo = p_codigo,
    assinante = u.name, registro = c.registro_profissional,
    resumo_hash = encode(sha256(convert_to(d.titulo || E'\n' || d.texto || E'\n' || u.name || E'\n' || coalesce(c.registro_profissional, ''), 'UTF8')), 'hex')
    from identidade.usuario u, app.consultorio c where d.id = p_id and u.id = app.usuario_atual() and c.id = d.consultorio_id;
end $$;
create function app.anular_documento(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.documento set estado = 'anulado' where id = p_id and consultorio_id = app.consultorio_atual() and estado = 'emitido';
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
-- Página pública de conferência: confirma que existe e se vale, sem revelar paciente nem conteúdo.
create function app.conferir_documento(p_codigo text) returns table (categoria text, estado text, emitido_em timestamptz, assinante text, registro text, resumo_hash text)
language sql stable security definer set search_path = '' as $$
  select d.categoria, d.estado, d.emitido_em, d.assinante, d.registro, d.resumo_hash from app.documento d
   where d.codigo = upper(p_codigo) and d.estado in ('emitido', 'anulado')
$$;

-- ---------------------------------------------------------------- marca do consultório nos documentos
alter table app.consultorio
  add column nome_profissional text check (length(nome_profissional) <= 120),
  add column contato text check (length(contato) <= 300),
  add column endereco text check (length(endereco) <= 300),
  add column logo_id uuid references app.arquivo(id) on delete set null,
  add column assinatura_id uuid references app.arquivo(id) on delete set null,
  add column folha jsonb not null default '{}' check (pg_column_size(folha) <= 4000);
grant update (nome_profissional, contato, endereco, logo_id, assinatura_id, folha) on app.consultorio to app_usuario;

revoke execute on function app.sem_acento(text), app.reabrir_plano(), app.mover_plano(uuid, text, text), app.fila(text, uuid),
  app.liberar_plano(uuid, timestamptz, jsonb, text), app.documento_fechado(), app.emitir_documento(uuid, text),
  app.anular_documento(uuid), app.conferir_documento(text) from public;
grant execute on function app.sem_acento(text), app.mover_plano(uuid, text, text), app.liberar_plano(uuid, timestamptz, jsonb, text),
  app.emitir_documento(uuid, text), app.anular_documento(uuid), app.conferir_documento(text) to app_usuario;
