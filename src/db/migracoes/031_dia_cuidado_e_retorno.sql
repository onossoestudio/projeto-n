-- Remédios em uso, relatório de evolução e pesquisa de satisfação.

-- ---------------------------------------------------------------- remédios em uso
-- Fica com as alergias, que a secretária não lê.
alter table app.cuidado add column medicamentos jsonb not null default '[]' check (jsonb_typeof(medicamentos) = 'array' and pg_column_size(medicamentos) <= 8000);
alter table app.cuidado add column sem_medicamento boolean not null default false;
alter table app.cuidado add constraint cuidado_remedio_check check (not (sem_medicamento and jsonb_array_length(medicamentos) > 0));

-- ---------------------------------------------------------------- relatório de evolução
create table app.relatorio (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  inicio date not null,
  fim date not null,
  conquistas text not null default '' check (length(conquistas) <= 3000),
  mensagem text not null default '' check (length(mensagem) <= 3000),
  arquivado_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim > inicio),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.relatorio(consultorio_id, paciente_id, criado_em desc);
select app.proteger('relatorio', array['nutricionista'], array['nutricionista']);

alter table app.entrega drop constraint entrega_tipo_check;
alter table app.entrega add constraint entrega_tipo_check check (tipo in ('plano', 'documento', 'material', 'avaliacao', 'receita', 'orientacao', 'relatorio'));
create or replace function app.entregar(p_paciente uuid, p_tipo text, p_origem uuid, p_titulo text, p_conteudo jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_arquivo uuid; v_ok boolean;
begin
  perform app.exigir_funcao(array['nutricionista']);
  if not exists (select 1 from app.paciente p where p.id = p_paciente and p.consultorio_id = app.consultorio_atual()) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  v_ok := case p_tipo
    when 'avaliacao' then exists (select 1 from app.avaliacao x where x.id = p_origem and x.paciente_id = p_paciente and x.arquivado_em is null)
    when 'documento' then exists (select 1 from app.documento x where x.id = p_origem and x.paciente_id = p_paciente and x.estado = 'emitido')
    when 'orientacao' then exists (select 1 from app.conduta x where x.id = p_origem and x.paciente_id = p_paciente and x.arquivado_em is null)
    when 'relatorio' then exists (select 1 from app.relatorio x where x.id = p_origem and x.paciente_id = p_paciente and x.arquivado_em is null)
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

-- ---------------------------------------------------------------- pesquisa de satisfação
-- Só a nutricionista lê. Quem responde fica sabendo disso na própria página.
create table app.satisfacao (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  motivo text not null check (motivo in ('consulta', 'programa')),
  alvo_id uuid not null,
  atendimento int not null check (atendimento between 1 and 5),
  rotina int not null check (rotina between 1 and 5),
  comentario text not null default '' check (length(comentario) <= 1000),
  lida_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  unique (alvo_id),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.satisfacao(consultorio_id, criado_em desc);
select app.proteger('satisfacao', array['nutricionista'], '{}');
grant update (lida_em) on app.satisfacao to app_usuario;
create policy ler_marcar on app.satisfacao for update to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista')
  with check (consultorio_id = app.consultorio_atual());

alter table app.link_publico drop constraint link_publico_tipo_check;
alter table app.link_publico add constraint link_publico_tipo_check check (tipo in ('pre_consulta', 'documento', 'chamada', 'pagamento', 'pesquisa'));

create or replace function app.criar_link(p_paciente uuid, p_tipo text, p_alvo uuid, p_hash text, p_horas int) returns uuid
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

create or replace function app.publico_abrir(p_hash text, p_tipo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l app.link_publico := app.link_valido(p_hash, p_tipo); v jsonb;
begin
  if l.id is null then return null; end if;
  select jsonb_build_object('consultorio', c.nome, 'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional,
      'paciente', coalesce(p.como_chamar, split_part(p.nome, ' ', 1)), 'usado', l.usado_em is not null) into v
    from app.consultorio c, app.paciente p where c.id = l.consultorio_id and p.id = l.paciente_id;
  if p_tipo in ('pre_consulta', 'pesquisa') then return v || case when l.usado_em is null then l.conteudo else '{}' end; end if;
  if p_tipo = 'documento' then
    return v || coalesce((select jsonb_build_object('titulo', d.titulo, 'texto', d.texto, 'codigo', d.codigo, 'aceito_em', d.aceito_em, 'aceito_nome', d.aceito_nome) from app.documento d where d.id = l.alvo_id and d.estado = 'emitido'), '{}');
  end if;
  if p_tipo = 'pagamento' then
    return v || coalesce((select jsonb_build_object('descricao', x.descricao, 'valor', x.valor, 'vencimento', x.vencimento, 'pago', x.pago_em is not null, 'pix', c.regras -> 'pix') from app.lancamento x join app.consultorio c on c.id = x.consultorio_id where x.id = l.alvo_id and x.cancelado_em is null), '{}');
  end if;
  return v || coalesce((select jsonb_build_object('consulta', x.id, 'inicio', x.inicio, 'fim', x.fim, 'aberta', x.situacao in ('agendada', 'confirmada') and now() between x.inicio - interval '30 minutes' and x.fim + interval '1 hour') from app.consulta x where x.id = l.alvo_id), '{}');
end $$;

create function app.publico_avaliar(p_hash text, p_atendimento int, p_rotina int, p_comentario text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico;
begin
  select x.* into l from app.link_publico x where x.id = (app.link_valido(p_hash, 'pesquisa')).id for update;
  if l.id is null or l.usado_em is not null then return false; end if;
  insert into app.satisfacao (consultorio_id, paciente_id, motivo, alvo_id, atendimento, rotina, comentario, criado_por)
    values (l.consultorio_id, l.paciente_id, l.conteudo ->> 'motivo', l.alvo_id, p_atendimento, p_rotina, btrim(coalesce(p_comentario, '')), l.criado_por) on conflict (alvo_id) do nothing;
  update app.link_publico set usado_em = now(), conteudo = '{}' where id = l.id;
  return true;
end $$;
revoke execute on function app.publico_avaliar(text, int, int, text) from public;
grant execute on function app.publico_avaliar(text, int, int, text) to app_publico;
