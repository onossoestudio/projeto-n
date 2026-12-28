-- Rotinas automáticas, envio de arquivo em partes e lembrete por e-mail.

-- ---------------------------------------------------------------- envio em partes
-- Arquivo grande chega em pedaços de até 4 MB. O pedaço não é um arquivo da ficha: só vira um depois de conferido.
create table app.envio (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  paciente_id uuid,
  avaliacao_id uuid,
  categoria text not null check (categoria in ('anexo', 'exame', 'foto_avaliacao', 'foto_refeicao', 'laudo', 'rotulo', 'audio', 'material', 'marca')),
  nome text not null check (length(btrim(nome)) between 1 and 160),
  tamanho int not null check (tamanho between 1 and 41943040),
  partes int not null check (partes between 1 and 20),
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  foreign key (consultorio_id, paciente_id) references app.paciente(consultorio_id, id)
);
create table app.envio_parte (
  envio_id uuid not null references app.envio(id) on delete cascade,
  n int not null check (n between 0 and 19),
  chave text not null unique check (chave ~ '^[0-9a-f-]{36}$'),
  tamanho int not null check (tamanho between 1 and 4194304),
  primary key (envio_id, n)
);
alter table app.envio enable row level security;
alter table app.envio_parte enable row level security;
-- Cada pessoa só enxerga os próprios envios. A regra do arquivo final é conferida de novo na hora de juntar.
create policy meus on app.envio for all to app_usuario
  using (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and (select app.funcao_atual()) in ('nutricionista', 'estagiaria'))
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and (select app.funcao_atual()) in ('nutricionista', 'estagiaria')
    and (paciente_id is null or app.paciente_visivel(paciente_id)));
create policy meus on app.envio_parte for all to app_usuario
  using (exists (select 1 from app.envio e where e.id = envio_id)) with check (exists (select 1 from app.envio e where e.id = envio_id and n < e.partes));
grant select, delete on app.envio, app.envio_parte to app_usuario;
grant insert (consultorio_id, paciente_id, avaliacao_id, categoria, nome, tamanho, partes, criado_por) on app.envio to app_usuario;
grant insert (envio_id, n, chave, tamanho), update (chave, tamanho) on app.envio_parte to app_usuario;
create function app.limitar_envios() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from app.envio e where e.criado_por = new.criado_por and e.criado_em > now() - interval '1 day') >= 40 then
    raise exception 'muitos_envios' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger limitar before insert on app.envio for each row execute function app.limitar_envios();

-- ---------------------------------------------------------------- lembrete também por e-mail
alter table app.paciente add column aceita_email boolean not null default false;
grant insert (aceita_email), update (aceita_email) on app.paciente to app_usuario;
alter table app.mensagem add column canal text not null default 'whatsapp' check (canal in ('whatsapp', 'email'));
grant insert (canal) on app.mensagem to app_usuario;
drop index app.um_lembrete_por_consulta;
create unique index um_lembrete_por_consulta on app.mensagem(consulta_id, assunto, canal) where situacao <> 'cancelada' and consulta_id is not null;
create or replace function app.exigir_autorizacao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.paciente p where p.id = new.paciente_id and p.arquivado_em is null
     and case new.canal when 'email' then p.aceita_email and p.email is not null else p.aceita_whatsapp and p.telefone is not null end) then
    raise exception 'sem_autorizacao_contato' using errcode = '22023';
  end if;
  return new;
end $$;
create or replace function app.limpar_fila() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'paciente' then
    update app.mensagem set situacao = 'cancelada' where paciente_id = new.id and situacao = 'na_fila'
      and case canal when 'email' then not new.aceita_email or new.email is null else not new.aceita_whatsapp or new.telefone is null end;
  elsif new.situacao = 'cancelada' or new.inicio <> old.inicio then
    update app.mensagem set situacao = 'cancelada' where consulta_id = new.id and situacao in ('na_fila', 'simulada', 'enviada');
  end if;
  return null;
end $$;
drop trigger limpar_fila on app.paciente;
create trigger limpar_fila after update of aceita_whatsapp, aceita_email, email, telefone on app.paciente for each row execute function app.limpar_fila();

-- ---------------------------------------------------------------- rotinas
-- app_rotina não lê tabela nenhuma: só executa as funções rotina_*. Quem chama é o relógio do servidor, com chave própria.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_rotina') then
    create role app_rotina nologin nobypassrls noinherit;
  end if;
end $$;
grant app_rotina to app_servidor with inherit false, set true;
grant usage on schema app to app_rotina;

create table app.rotina_volta (nome text primary key check (length(nome) <= 40), em timestamptz not null default now(), certo_em timestamptz, falhou boolean not null default false);
alter table app.rotina_volta enable row level security;
-- Uma volta por vez: se outra começou há pouco, esta desiste.
create function app.rotina_comecar(p_nome text, p_segundos int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.rotina_volta (nome) values (p_nome)
    on conflict (nome) do update set em = now() where app.rotina_volta.em < now() - make_interval(secs => p_segundos);
  return found;
end $$;
create function app.rotina_terminar(p_nome text, p_certo boolean) returns void
language sql security definer set search_path = '' as $$
  update app.rotina_volta set falhou = not p_certo, certo_em = case when p_certo then now() else certo_em end where nome = p_nome
$$;
create function app.ultima_rotina() returns table (em timestamptz, falhou boolean)
language sql stable security definer set search_path = '' as $$
  select r.certo_em, r.falhou from app.rotina_volta r where r.nome = 'geral' and app.funcao_atual() in ('nutricionista', 'secretaria')
$$;

-- Áudio vencido sai da ficha e a chave volta, para o arquivo ser apagado do depósito.
create function app.rotina_audios() returns table (chave text)
language sql security definer set search_path = '' as $$
  delete from app.arquivo a using app.gravacao g where g.arquivo_id = a.id and g.apagar_audio_em < (now() at time zone 'America/Sao_Paulo')::date returning a.chave
$$;
create function app.rotina_envios() returns table (chave text)
language plpgsql security definer set search_path = '' as $$
begin
  return query select p.chave from app.envio_parte p join app.envio e on e.id = p.envio_id where e.criado_em < now() - interval '1 day';
  delete from app.envio e where e.criado_em < now() - interval '1 day';
end $$;
-- Só consultórios que ligaram o lembrete automático. O texto não leva tipo de consulta nem dado de saúde.
create function app.rotina_consultas(p_ate date) returns table (consulta_id uuid, nome text, como_chamar text, inicio timestamptz, canal text)
language sql stable security definer set search_path = '' as $$
  select c.id, p.nome, p.como_chamar, c.inicio, k.canal
    from app.consulta c join app.paciente p on p.id = c.paciente_id join app.consultorio o on o.id = c.consultorio_id
    cross join (values ('whatsapp'), ('email')) k(canal)
   where o.regras ->> 'lembrete_automatico' = 'true' and c.situacao in ('agendada', 'confirmada') and c.inicio > now()
     and (c.inicio at time zone 'America/Sao_Paulo')::date <= p_ate and p.arquivado_em is null and not p.demonstracao
     and case k.canal when 'email' then p.aceita_email and p.email is not null else p.aceita_whatsapp and p.telefone is not null end
     and not exists (select 1 from app.mensagem m where m.consulta_id = c.id and m.assunto = 'lembrete' and m.canal = k.canal and m.situacao <> 'cancelada')
   order by c.inicio limit 500
$$;
create function app.rotina_lembrete(p_consulta uuid, p_canal text, p_texto text) returns void
language sql security definer set search_path = '' as $$
  insert into app.mensagem (consultorio_id, paciente_id, consulta_id, assunto, canal, texto, criado_por)
  select c.consultorio_id, c.paciente_id, c.id, 'lembrete', p_canal, p_texto, m.usuario_id
    from app.consulta c join app.membro m on m.consultorio_id = c.consultorio_id and m.funcao = 'nutricionista' and m.revogado_em is null
   where c.id = p_consulta on conflict do nothing
$$;
-- Reserva antes de enviar: se o servidor cair no meio, a mensagem não sai duas vezes.
create function app.rotina_emails() returns table (id uuid, para text, texto text, consultorio text)
language sql security definer set search_path = '' as $$
  with l as (select m.id from app.mensagem m where m.canal = 'email' and m.situacao = 'na_fila' and m.enviar_em <= now() and m.tentativas < 3 order by m.enviar_em limit 50 for update skip locked),
    u as (update app.mensagem m set tentativas = m.tentativas + 1, situacao = 'falhou' from l where m.id = l.id returning m.id, m.paciente_id, m.consultorio_id, m.texto)
  select u.id, p.email, u.texto, c.nome from u join app.paciente p on p.id = u.paciente_id join app.consultorio c on c.id = u.consultorio_id where p.email is not null and p.aceita_email
$$;
create function app.rotina_resultado(p_id uuid, p_situacao text, p_externo text) returns void
language sql security definer set search_path = '' as $$
  update app.mensagem set situacao = case when p_situacao = 'falhou' and tentativas < 3 then 'na_fila' else p_situacao end, enviada_em = case when p_situacao in ('enviada', 'simulada') then now() end, externo_id = left(p_externo, 200)
   where id = p_id and canal = 'email' and p_situacao in ('enviada', 'simulada', 'falhou')
$$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
    and (p.proname like 'rotina\_%' or p.proname in ('ultima_rotina', 'limitar_envios')) loop
    execute format('revoke execute on function %s from public', f);
    if f::text like 'app.rotina\_%' then execute format('grant execute on function %s to app_rotina', f); end if;
  end loop;
end $$;
grant execute on function app.ultima_rotina() to app_usuario;
