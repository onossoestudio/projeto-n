-- Terreno das integrações que ainda esperam conta em fornecedor: WhatsApp, pagamento online e documento assinado com certificado.
-- Sem as chaves no servidor, nada aqui é chamado.

-- ---------------------------------------------------------------- WhatsApp
alter table app.mensagem add column entregue_em timestamptz;
create index on app.mensagem(externo_id) where externo_id is not null;
-- O WhatsApp às vezes devolve o número brasileiro sem o nono dígito. Compara DDD e os oito finais.
create function app.fone_chave(p text) returns text
language sql immutable set search_path = '' as $$
  select case when n ~ '^55\d{10,11}$' then substr(n, 3, 2) || right(n, 8) when n ~ '^\d{10,11}$' then left(n, 2) || right(n, 8) else n end
    from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') n) x
$$;
-- Reserva antes de enviar, como no e-mail. Lembrete de consulta que já começou não sai mais.
create function app.rotina_whatsapps() returns table (id uuid, para text, nome text, como_chamar text, inicio timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  update app.mensagem m set situacao = 'cancelada' from app.consulta c where c.id = m.consulta_id and m.canal = 'whatsapp' and m.situacao = 'na_fila' and c.inicio <= now();
  return query with l as (select m.id from app.mensagem m join app.consulta c on c.id = m.consulta_id join app.paciente p on p.id = m.paciente_id
      where m.canal = 'whatsapp' and m.assunto = 'lembrete' and m.situacao = 'na_fila' and m.enviar_em <= now() and m.tentativas < 3
        and c.situacao in ('agendada', 'confirmada') and p.aceita_whatsapp and p.telefone is not null and p.arquivado_em is null and not p.demonstracao
      order by m.enviar_em limit 20 for update of m skip locked),
    u as (update app.mensagem m set tentativas = m.tentativas + 1, situacao = 'falhou' from l where m.id = l.id returning m.id, m.paciente_id, m.consulta_id)
  select u.id, p.telefone, p.nome, p.como_chamar, c.inicio from u join app.paciente p on p.id = u.paciente_id join app.consulta c on c.id = u.consulta_id;
end $$;
-- Só volta para a fila quando o WhatsApp recusou de fato. Sem resposta, não se sabe se saiu: repetir poderia mandar duas vezes.
create function app.rotina_whatsapp_resultado(p_id uuid, p_situacao text, p_externo text, p_repetir boolean) returns void
language sql security definer set search_path = '' as $$
  update app.mensagem set situacao = case when p_situacao = 'falhou' and p_repetir and tentativas < 3 then 'na_fila' else p_situacao end,
      enviada_em = case when p_situacao = 'enviada' then now() end, externo_id = left(p_externo, 200)
   where id = p_id and canal = 'whatsapp' and situacao = 'falhou' and p_situacao in ('enviada', 'falhou')
$$;
create function app.rotina_whatsapp_situacao(p_externo text, p_situacao text) returns void
language sql security definer set search_path = '' as $$
  update app.mensagem set situacao = case when p_situacao = 'failed' and entregue_em is null then 'falhou' else situacao end,
      entregue_em = case when p_situacao in ('delivered', 'read') then coalesce(entregue_em, now()) else entregue_em end
   where externo_id = p_externo and canal = 'whatsapp' and situacao = 'enviada' and p_situacao in ('delivered', 'read', 'failed')
$$;
-- SAIR vale para todas as fichas com aquele número. SIM só confirma quando não há dúvida de qual consulta é.
create function app.rotina_whatsapp_resposta(p_de text, p_contexto text, p_acao text) returns int
language plpgsql security definer set search_path = '' as $$
declare v uuid[]; n int := 0; f text := case when p_de ~ '^55\d{10,11}$' then app.fone_chave(p_de) end;
begin
  -- Número escondido ou de outro país só é reconhecido pela mensagem que respondeu: um número estrangeiro pode ter os mesmos dígitos de um daqui.
  if f is null and p_contexto is null then return 0; end if;
  if p_acao = 'sair' then
    update app.paciente p set aceita_whatsapp = false where p.aceita_whatsapp and (app.fone_chave(p.telefone) = f
      or (f is null and p.id in (select m.paciente_id from app.mensagem m where m.externo_id = p_contexto and m.canal = 'whatsapp')));
    get diagnostics n = row_count;
  elsif p_acao = 'confirmar' then
    select array_agg(distinct c.id) into v from app.mensagem m join app.consulta c on c.id = m.consulta_id join app.paciente p on p.id = m.paciente_id
     where m.canal = 'whatsapp' and m.situacao = 'enviada' and c.inicio > now() and c.situacao = 'agendada' and p.arquivado_em is null
       and (f is null or app.fone_chave(p.telefone) = f) and (p_contexto is null or m.externo_id = p_contexto);
    if cardinality(v) = 1 then
      update app.consulta set situacao = 'confirmada' where id = v[1] and situacao = 'agendada';
      get diagnostics n = row_count;
    end if;
  end if;
  return n;
end $$;

-- ---------------------------------------------------------------- pagamento online
create table app.cobranca_online (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  lancamento_id uuid not null references app.lancamento(id),
  valor numeric(12, 2) not null check (valor > 0),
  externo_id text check (length(externo_id) <= 200),
  url text check (url ~ '^https://' and length(url) <= 1000),
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);
create index on app.cobranca_online(lancamento_id);
-- Um registro por pagamento do fornecedor: aviso repetido não dá baixa duas vezes.
create table app.pagamento_online (
  externo_id text primary key check (length(externo_id) <= 100),
  consultorio_id uuid not null references app.consultorio(id),
  cobranca_id uuid not null references app.cobranca_online(id),
  situacao text not null check (length(situacao) <= 40),
  valor numeric(12, 2) not null,
  devolvido numeric(12, 2) not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on app.pagamento_online(cobranca_id);
alter table app.cobranca_online enable row level security;
alter table app.pagamento_online enable row level security;
create policy ler on app.cobranca_online for select to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista');
create policy ler on app.pagamento_online for select to app_usuario using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista');
grant select on app.cobranca_online, app.pagamento_online to app_usuario;

-- Quem abriu o link de pagamento começa a cobrança. O valor sai do lançamento, nunca do navegador.
create function app.publico_cobrar(p_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico := app.link_valido(p_hash, 'pagamento'); x app.lancamento; k app.cobranca_online; v_c app.consultorio;
begin
  if l.id is null then return null; end if;
  select * into x from app.lancamento where id = l.alvo_id and tipo = 'entrada' and pago_em is null and cancelado_em is null for update;
  if x.id is null then return null; end if;
  select * into v_c from app.consultorio where id = x.consultorio_id;
  select * into k from app.cobranca_online where lancamento_id = x.id and valor = x.valor and url is not null and expira_em > now() + interval '30 minutes' order by criado_em desc limit 1;
  if k.id is null then
    if (select count(*) from app.cobranca_online where lancamento_id = x.id and criado_em > now() - interval '1 day') >= 10 then return null; end if;
    insert into app.cobranca_online (consultorio_id, lancamento_id, valor, expira_em) values (x.consultorio_id, x.id, x.valor, l.expira_em) returning * into k;
  end if;
  return jsonb_build_object('id', k.id, 'valor', k.valor, 'url', k.url, 'expira', k.expira_em, 'consultorio', v_c.nome, 'parcelas', coalesce((v_c.regras -> 'cartao' ->> 'parcelas')::int, 1));
end $$;
create function app.publico_cobranca_pronta(p_hash text, p_id uuid, p_externo text, p_url text) returns void
language sql security definer set search_path = '' as $$
  update app.cobranca_online k set externo_id = p_externo, url = p_url where k.id = p_id and k.url is null and k.lancamento_id = (app.link_valido(p_hash, 'pagamento')).alvo_id
$$;
-- Dá baixa só quando o valor bate e a cobrança ainda está aberta. O resto vira tarefa para a nutricionista conferir.
create function app.rotina_pagamento(p_externo text, p_cobranca uuid, p_situacao text, p_valor numeric, p_devolvido numeric, p_forma text, p_dia date) returns text
language plpgsql security definer set search_path = '' as $$
declare k app.cobranca_online; x app.lancamento; a app.pagamento_online; v_tarefa text; v_dona text; v text := 'registrado';
begin
  select * into k from app.cobranca_online where id = p_cobranca;
  if k.id is null then return 'desconhecido'; end if;
  select * into x from app.lancamento where id = k.lancamento_id for update;
  select * into a from app.pagamento_online where externo_id = p_externo;
  if a.externo_id is not null and (a.cobranca_id <> k.id or (a.situacao, a.devolvido) is not distinct from (p_situacao, p_devolvido)) then return 'repetido'; end if;
  insert into app.pagamento_online (externo_id, consultorio_id, cobranca_id, situacao, valor, devolvido) values (p_externo, k.consultorio_id, k.id, p_situacao, p_valor, p_devolvido)
    on conflict (externo_id) do update set situacao = excluded.situacao, devolvido = excluded.devolvido, atualizado_em = now();
  if p_situacao in ('refunded', 'charged_back', 'in_mediation') or p_devolvido > coalesce(a.devolvido, 0) then
    v_tarefa := 'Conferir pagamento online devolvido ou contestado'; v := 'conferir';
  elsif p_situacao = 'approved' and a.situacao is distinct from 'approved' then
    if x.pago_em is null and x.cancelado_em is null and x.valor = p_valor then
      update app.lancamento set pago_em = least(p_dia, (now() at time zone 'America/Sao_Paulo')::date), forma = p_forma where id = x.id; v := 'baixado';
    else v_tarefa := 'Conferir pagamento online: valor diferente ou cobrança já encerrada'; v := 'conferir'; end if;
  end if;
  if v_tarefa is not null then
    select usuario_id into v_dona from app.membro where consultorio_id = k.consultorio_id and funcao = 'nutricionista' and revogado_em is null order by inicio limit 1;
    insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, prazo, criado_por) values (k.consultorio_id, x.paciente_id, 'nutricionista', v_tarefa, (now() at time zone 'America/Sao_Paulo')::date, coalesce(v_dona, x.criado_por));
  end if;
  return v;
end $$;

-- ---------------------------------------------------------------- documento assinado com certificado
alter table app.arquivo drop constraint arquivo_categoria_check, add constraint arquivo_categoria_check
  check (categoria in ('anexo', 'exame', 'foto_avaliacao', 'foto_refeicao', 'laudo', 'rotulo', 'audio', 'material', 'marca', 'documento_assinado'));
alter table app.envio drop constraint envio_categoria_check, add constraint envio_categoria_check
  check (categoria in ('anexo', 'exame', 'foto_avaliacao', 'foto_refeicao', 'laudo', 'rotulo', 'audio', 'material', 'marca', 'documento_assinado'));
-- Documento é só da nutricionista. O PDF assinado segue a mesma regra.
create policy assinado_so_nutricionista on app.arquivo as restrictive for all to app_usuario
  using (categoria <> 'documento_assinado' or (select app.funcao_atual()) = 'nutricionista') with check (categoria <> 'documento_assinado' or (select app.funcao_atual()) = 'nutricionista');
alter table app.documento add column assinado_id uuid references app.arquivo(id) on delete set null, add column assinado_em timestamptz;
create function app.anexar_assinado(p_documento uuid, p_arquivo uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.documento d set assinado_id = a.id, assinado_em = now() from app.arquivo a
   where d.id = p_documento and d.consultorio_id = app.consultorio_atual() and d.estado = 'emitido'
     and a.id = p_arquivo and a.consultorio_id = d.consultorio_id and a.paciente_id = d.paciente_id and a.categoria = 'documento_assinado' and a.mime = 'application/pdf';
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;
-- Documento entregue leva junto o PDF assinado, quando existe.
create function app.levar_assinado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tipo = 'documento' then new.arquivo_id := (select d.assinado_id from app.documento d where d.id = new.origem_id and d.paciente_id = new.paciente_id); end if;
  return new;
end $$;
create trigger levar_assinado before insert on app.entrega for each row execute function app.levar_assinado();

-- ---------------------------------------------------------------- quem pode executar o quê
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
    and p.proname in ('fone_chave', 'rotina_whatsapps', 'rotina_whatsapp_resultado', 'rotina_whatsapp_situacao', 'rotina_whatsapp_resposta', 'publico_cobrar', 'publico_cobranca_pronta', 'rotina_pagamento', 'anexar_assinado', 'levar_assinado') loop
    execute format('revoke execute on function %s from public', f);
    if f::text like 'app.publico\_%' then execute format('grant execute on function %s to app_publico', f); end if;
    if f::text like 'app.rotina\_%' then execute format('grant execute on function %s to app_rotina', f); end if;
  end loop;
end $$;
grant execute on function app.anexar_assinado(uuid, uuid) to app_usuario;
