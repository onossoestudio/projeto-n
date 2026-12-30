-- Diário: o que a pessoa comeu, com quantidade, registro sem foto e correção depois. Lista de substituição e resumo por mês no espaço do paciente.

-- ---------------------------------------------------------------- porções do registro
alter table app.registro_diario add column porcoes jsonb not null default '[]' check (jsonb_typeof(porcoes) = 'array' and jsonb_array_length(porcoes) <= 40 and pg_column_size(porcoes) <= 24000);
alter table app.registro_diario add column editado_em timestamptz;
-- Antes era preciso foto ou comentário. Agora basta dizer a refeição ou o que comeu.
do $$
declare n name;
begin
  select conname into strict n from pg_catalog.pg_constraint where conrelid = 'app.registro_diario'::regclass and contype = 'c' and pg_catalog.pg_get_constraintdef(oid) like '%com_foto%';
  execute format('alter table app.registro_diario drop constraint %I', n);
end $$;
alter table app.registro_diario add constraint registro_diz_algo check (categoria = 'agua' or com_foto or length(btrim(coalesce(comentario, ''))) > 0
  or porcoes <> '[]' or (categoria = 'refeicao' and refeicao is not null));
alter table app.registro_diario add constraint porcoes_na_refeicao check (categoria = 'refeicao' or porcoes = '[]');

drop function app.pac_registrar(text, text, text, int, timestamptz, jsonb);
create function app.pac_registrar(p_categoria text, p_refeicao text, p_comentario text, p_ml int, p_quando timestamptz, p_foto jsonb, p_porcoes jsonb default '[]') returns uuid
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
  insert into app.registro_diario (consultorio_id, paciente_id, categoria, refeicao, comentario, ml, arquivo_id, com_foto, quando, criado_por, porcoes)
    values (a.consultorio_id, a.paciente_id, p_categoria, nullif(btrim(p_refeicao), ''), nullif(btrim(p_comentario), ''), p_ml, f, f is not null, least(p_quando, now()), a.usuario_id, coalesce(p_porcoes, '[]')) returning id into v;
  return v;
end $$;

-- Correção pelo próprio paciente, por 30 dias. Fica marcada, e a nutricionista vê que mudou.
-- Foto só troca ou sai no primeiro dia, como o registro inteiro. Depois disso, só entra onde não havia.
create function app.pac_editar_registro(p_id uuid, p_refeicao text, p_comentario text, p_quando timestamptz, p_porcoes jsonb, p_foto jsonb, p_sem_foto boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); d app.registro_diario; f uuid; v text;
begin
  select * into d from app.registro_diario x where x.id = p_id and x.paciente_id = a.paciente_id and x.categoria <> 'agua' for update;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if d.criado_em < now() - interval '30 days' then raise exception 'registro_fechado' using errcode = '22023'; end if;
  if p_quando is distinct from d.quando and (p_quando is null or p_quando > now() + interval '10 minutes' or p_quando < d.criado_em - interval '30 days') then raise exception 'data_do_diario' using errcode = '22023'; end if;
  f := d.arquivo_id;
  if p_foto is not null or p_sem_foto then
    if d.arquivo_id is not null and d.criado_em < now() - interval '1 day' then raise exception 'foto_antiga' using errcode = '22023'; end if;
    f := null;
  end if;
  if p_foto is not null then
    if p_foto ->> 'mime' not in ('image/jpeg', 'image/png', 'image/webp') then raise exception 'sem_permissao' using errcode = '42501'; end if;
    if (select count(*) from app.arquivo x where x.paciente_id = a.paciente_id and x.categoria = 'foto_refeicao' and x.criado_em > now() - interval '1 day') >= 80 then raise exception 'muitos_registros' using errcode = '22023'; end if;
    insert into app.arquivo (consultorio_id, paciente_id, categoria, nome, mime, tamanho, chave, criado_por)
      values (a.consultorio_id, a.paciente_id, 'foto_refeicao', 'Foto do diário', p_foto ->> 'mime', (p_foto ->> 'tamanho')::int, p_foto ->> 'chave', a.usuario_id) returning id into f;
  end if;
  update app.registro_diario set refeicao = nullif(btrim(p_refeicao), ''), comentario = nullif(btrim(p_comentario), ''), quando = least(p_quando, greatest(now(), quando)), porcoes = coalesce(p_porcoes, '[]'),
    arquivo_id = f, com_foto = case when p_foto is not null then true when p_sem_foto then false else com_foto end, editado_em = now() where id = d.id;
  if d.arquivo_id is not null and f is distinct from d.arquivo_id then delete from app.arquivo where id = d.arquivo_id returning chave into v; end if;
  return v;
end $$;

drop function app.pac_diario(timestamptz, text, int);
create function app.pac_diario(p_antes timestamptz, p_categoria text, p_limite int) returns table (id uuid, categoria text, refeicao text, comentario text, ml int, arquivo uuid, quando timestamptz, reacao text, comentarios jsonb, recente boolean, porcoes jsonb, editado timestamptz, editavel boolean)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select d.id, d.categoria, d.refeicao, d.comentario, d.ml, d.arquivo_id, d.quando, d.reacao,
      coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'equipe', c.da_equipe, 'texto', c.texto, 'em', c.criado_em) order by c.criado_em) from app.comentario_diario c where c.registro_id = d.id), '[]'),
      d.criado_em > now() - interval '1 day', d.porcoes, d.editado_em, d.criado_em > now() - interval '30 days'
    from app.registro_diario d where d.paciente_id = a.paciente_id and (p_antes is null or d.quando < p_antes)
     and case when p_categoria is null then d.categoria <> 'agua' else d.categoria = p_categoria end
   order by d.quando desc limit least(p_limite, 100);
end $$;

-- Um mês contra o outro: quanto registrou e quanta água anotou, só do próprio paciente.
create function app.pac_meses() returns table (mes text, registros int, dias int, agua int)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query with l as (select (d.quando at time zone 'America/Sao_Paulo')::date dia, d.categoria, d.ml from app.registro_diario d where d.paciente_id = a.paciente_id)
    select to_char(l.dia, 'YYYY-MM'), count(*) filter (where l.categoria <> 'agua')::int, count(distinct l.dia) filter (where l.categoria <> 'agua')::int,
      (sum(l.ml) / nullif(count(distinct l.dia) filter (where l.categoria = 'agua'), 0))::int
      from l group by 1 order by 1 limit 240;
end $$;

-- ---------------------------------------------------------------- lista de substituição
alter table app.entrega drop constraint entrega_tipo_check;
alter table app.entrega add constraint entrega_tipo_check check (tipo in ('plano', 'documento', 'material', 'avaliacao', 'receita', 'orientacao', 'relatorio', 'substituicao', 'exame'));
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
    when 'exame' then exists (select 1 from app.coleta x where x.id = p_origem and x.paciente_id = p_paciente and x.arquivado_em is null and x.estado = 'revisado')
    when 'receita' then exists (select 1 from app.receita x where x.id = p_origem and x.consultorio_id = app.consultorio_atual() and x.arquivado_em is null)
    when 'material' then exists (select 1 from app.arquivo x where x.id = p_origem and x.consultorio_id = app.consultorio_atual() and x.arquivado_em is null
      and ((x.categoria = 'material' and x.paciente_id is null) or (x.categoria = 'anexo' and x.paciente_id = p_paciente)))
    -- Uma lista por paciente: a origem é a própria ficha, e entregar de novo troca a anterior.
    when 'substituicao' then p_origem = p_paciente
    else false end;
  if not coalesce(v_ok, false) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if p_tipo = 'material' then v_arquivo := p_origem; end if;
  -- Entregar de novo troca a versão anterior, sem apagar o que saiu.
  update app.entrega set retirado_em = now() where paciente_id = p_paciente and tipo = p_tipo and origem_id = p_origem and retirado_em is null;
  insert into app.entrega (consultorio_id, paciente_id, tipo, origem_id, titulo, conteudo, arquivo_id, criado_por)
    values (app.consultorio_atual(), p_paciente, p_tipo, p_origem, left(p_titulo, 160), coalesce(p_conteudo, '{}'), v_arquivo, app.usuario_atual()) returning id into v;
  return v;
end $$;
create or replace function app.avisar_entrega() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.avisar_paciente(new.paciente_id, case new.tipo when 'plano' then 'plano' when 'avaliacao' then 'avaliacao' else 'material' end, 'entrega:' || new.id,
    case new.tipo when 'plano' then 'Seu plano foi atualizado.' when 'avaliacao' then 'Uma avaliação foi liberada.' when 'substituicao' then 'Sua lista de substituição foi atualizada.' when 'exame' then 'Um resultado de exame foi liberado.' else 'Há um material novo para você.' end,
    case new.tipo when 'plano' then '/app/plano' when 'avaliacao' then '/app/avaliacoes' when 'substituicao' then '/app/substituicoes' when 'exame' then '/app/exames' when 'orientacao' then '/app/prescricoes' when 'receita' then '/app/receitas' else '/app/materiais' end);
  return null;
end $$;

-- Quem lê o resultado de exame entregue é quem lê os exames. A lista de trocas acompanha o plano.
drop policy ler on app.entrega;
create policy ler on app.entrega for select to app_usuario using (consultorio_id = app.consultorio_atual() and app.paciente_visivel(paciente_id)
  and case when tipo = 'documento' then (select app.permitido('documentos')) when tipo = 'avaliacao' then (select app.permitido('avaliacoes')) when tipo = 'exame' then (select app.permitido('exames'))
    when tipo in ('plano', 'orientacao', 'substituicao') then (select app.permitido('planos')) else (select app.funcao_atual()) in ('nutricionista', 'estagiaria') end);

-- ---------------------------------------------------------------- conversa entre paciente e nutricionista
alter table app.ajuste_app add column conversa boolean not null default true;
create table app.recado (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid not null,
  da_equipe boolean not null,
  texto text not null check (length(btrim(texto)) between 1 and 2000),
  lido_em timestamptz,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create index on app.recado(paciente_id, criado_em desc);
create index on app.recado(consultorio_id, criado_em) where lido_em is null and not da_equipe;
-- Só a nutricionista lê. Escrever e marcar como lida passa pelas funções abaixo, dos dois lados.
select app.proteger('recado', array['nutricionista'], '{}');

create function app.mandar_recado(p_paciente uuid, p_texto text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  if not exists (select 1 from app.paciente p where p.id = p_paciente and p.consultorio_id = app.consultorio_atual() and p.arquivado_em is null) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if not exists (select 1 from app.acesso_app a where a.paciente_id = p_paciente and a.revogado_em is null and a.aceito_em is not null
    and (a.termina_em is null or a.termina_em >= (now() at time zone 'America/Sao_Paulo')::date)) then raise exception 'sem_acesso_app' using errcode = '22023'; end if;
  insert into app.recado (consultorio_id, paciente_id, da_equipe, texto, criado_por) values (app.consultorio_atual(), p_paciente, true, btrim(p_texto), app.usuario_atual()) returning id into v;
  -- Quem responde já leu o que veio antes.
  update app.recado set lido_em = now() where paciente_id = p_paciente and not da_equipe and lido_em is null;
  perform app.avisar_paciente(p_paciente, 'interacao', 'recado:' || v, 'Há uma mensagem nova na sua conversa.', '/app/conversa');
  return v;
end $$;
create function app.ler_recados(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.recado set lido_em = now() where paciente_id = p_paciente and consultorio_id = app.consultorio_atual() and not da_equipe and lido_em is null;
end $$;

create function app.pac_recados(p_antes timestamptz, p_limite int) returns table (id uuid, equipe boolean, texto text, em timestamptz, lido boolean)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select r.id, r.da_equipe, r.texto, r.criado_em, r.lido_em is not null from app.recado r
    where r.paciente_id = a.paciente_id and (p_antes is null or r.criado_em < p_antes) order by r.criado_em desc limit least(p_limite, 100);
end $$;
create function app.pac_mandar_recado(p_texto text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); v uuid;
begin
  if exists (select 1 from app.ajuste_app j where j.paciente_id = a.paciente_id and not j.conversa) then raise exception 'conversa_fechada' using errcode = '22023'; end if;
  if (select count(*) from app.recado r where r.paciente_id = a.paciente_id and not r.da_equipe and r.criado_em > now() - interval '1 day') >= 60 then raise exception 'muitos_recados' using errcode = '22023'; end if;
  insert into app.recado (consultorio_id, paciente_id, da_equipe, texto, criado_por) values (a.consultorio_id, a.paciente_id, false, btrim(p_texto), a.usuario_id) returning id into v;
  return v;
end $$;
create function app.pac_ler_recados() returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  update app.recado set lido_em = now() where paciente_id = a.paciente_id and da_equipe and lido_em is null;
  update app.aviso set lido_em = now() where acesso_id = a.id and rota = '/app/conversa' and lido_em is null;
end $$;

-- ---------------------------------------------------------------- pré-consulta e vídeo por dentro do espaço
create function app.pac_previas() returns table (id uuid, titulo text, vence_em timestamptz, perguntas jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select l.id, coalesce(l.conteudo ->> 'titulo', 'Pré-consulta'), l.expira_em, coalesce(l.conteudo -> 'perguntas', '[]') from app.link_publico l
    where l.paciente_id = a.paciente_id and l.tipo = 'pre_consulta' and l.usado_em is null and l.cancelado_em is null and l.expira_em > now() order by l.expira_em limit 20;
end $$;
-- O mesmo envio do link: respondido aqui, o link também deixa de valer.
create function app.pac_responder_previa(p_id uuid, p_respostas jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); l app.link_publico;
begin
  select x.* into l from app.link_publico x where x.id = p_id and x.paciente_id = a.paciente_id and x.tipo = 'pre_consulta' and x.usado_em is null and x.cancelado_em is null and x.expira_em > now() for update;
  if not found then raise exception 'envio_encerrado' using errcode = '22023'; end if;
  if not app.publico_responder(l.codigo_hash, p_respostas) then raise exception 'envio_encerrado' using errcode = '22023'; end if;
end $$;
create function app.avisar_previa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.avisar_paciente(new.paciente_id, 'monitoramento', 'previa:' || new.id, 'Há um questionário para responder antes da consulta.', '/app/monitoramento');
  return null;
end $$;
create trigger avisar_previa after insert on app.link_publico for each row when (new.tipo = 'pre_consulta') execute function app.avisar_previa();

-- A pessoa entra na chamada sem depender do link enviado. Vale só para a consulta dela, com o termo aceito, da meia hora antes até uma hora depois.
create function app.pac_abrir_chamada(p_consulta uuid, p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); c app.consulta;
begin
  select * into c from app.consulta x where x.id = p_consulta and x.paciente_id = a.paciente_id and x.modalidade = 'online' and x.situacao in ('agendada', 'confirmada');
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if now() not between c.inicio - interval '30 minutes' and c.fim + interval '1 hour' then raise exception 'chamada_fechada' using errcode = '22023'; end if;
  if not exists (select 1 from app.termo_aceite t join app.paciente p on p.id = t.paciente_id where t.paciente_id = a.paciente_id and t.tipo = 'teleconsulta' and t.revogado_em is null
      and p.nascimento is not null and (p.nascimento <= current_date - interval '16 years' or t.responsavel_nome is not null)) then raise exception 'falta_termo_teleconsulta' using errcode = '22023'; end if;
  if (select count(*) from app.link_publico l where l.alvo_id = c.id and l.criado_por = a.usuario_id and l.criado_em > now() - interval '1 day') >= 40 then raise exception 'muitos_registros' using errcode = '22023'; end if;
  -- O link que a nutricionista mandou continua valendo. Só sai o que a própria pessoa abriu antes.
  update app.link_publico set cancelado_em = now() where alvo_id = c.id and tipo = 'chamada' and criado_por = a.usuario_id and cancelado_em is null;
  insert into app.link_publico (consultorio_id, paciente_id, tipo, alvo_id, codigo_hash, expira_em, criado_por) values (a.consultorio_id, a.paciente_id, 'chamada', c.id, p_hash, c.fim + interval '1 hour', a.usuario_id);
end $$;

create or replace function app.pac_inicio() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha(); r jsonb;
begin
  update app.acesso_app set visto_em = now() where id = a.id and (visto_em is null or visto_em < now() - interval '10 minutes');
  perform app.gerar_envios(a.paciente_id);
  select jsonb_build_object('nome', p.nome, 'tratamento', coalesce(a.tratamento, p.como_chamar, split_part(p.nome, ' ', 1)), 'consultorio', c.nome,
      'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional, 'contato', c.contato,
      'meta_agua', j.meta_agua, 'calorias', coalesce(j.mostrar_calorias, false) and not coalesce(k.sem_peso, false), 'sem_peso', coalesce(k.sem_peso, false),
      'conversa', coalesce(j.conversa, true), 'recados', (select count(*) from app.recado m where m.paciente_id = a.paciente_id and m.da_equipe and m.lido_em is null),
      'avisos', a.avisos, 'termina_em', a.termina_em, 'recusa_estagiaria', p.recusa_estagiaria,
      'agendar', (select g.endereco from app.pagina_publica g where g.consultorio_id = a.consultorio_id and g.publicada and g.aceita_pedidos),
      'novos', (select count(*) from app.aviso v where v.acesso_id = a.id and v.lido_em is null),
      'pendentes', (select count(*) from app.envio_monitoramento e where e.paciente_id = a.paciente_id and e.respondido_em is null and e.vence_em > now())
        + (select count(*) from app.link_publico l where l.paciente_id = a.paciente_id and l.tipo = 'pre_consulta' and l.usado_em is null and l.cancelado_em is null and l.expira_em > now()))
    into r from app.paciente p join app.consultorio c on c.id = p.consultorio_id left join app.ajuste_app j on j.paciente_id = p.id left join app.cuidado k on k.paciente_id = p.id
   where p.id = a.paciente_id;
  return r;
end $$;

do $$ declare f text; begin
  foreach f in array array['pac_registrar(text, text, text, int, timestamptz, jsonb, jsonb)', 'pac_editar_registro(uuid, text, text, timestamptz, jsonb, jsonb, boolean)', 'pac_diario(timestamptz, text, int)', 'pac_meses()',
    'pac_recados(timestamptz, int)', 'pac_mandar_recado(text)', 'pac_ler_recados()', 'pac_previas()', 'pac_responder_previa(uuid, jsonb)', 'pac_abrir_chamada(uuid, text)'] loop
    execute format('revoke execute on function app.%s from public', f); execute format('grant execute on function app.%s to app_paciente', f);
  end loop;
end $$;
revoke execute on function app.mandar_recado(uuid, text), app.ler_recados(uuid), app.avisar_previa() from public;
grant execute on function app.mandar_recado(uuid, text), app.ler_recados(uuid) to app_usuario;
