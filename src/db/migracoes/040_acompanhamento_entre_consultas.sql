-- Monitoramento: dias da semana, intervalos de 3 e 4 semanas, datas escolhidas, e-mail, lembrete antes do prazo e aviso de fim do serviço.
alter table app.monitoramento drop constraint monitoramento_frequencia_check;
alter table app.monitoramento
  add constraint monitoramento_frequencia_check check (frequencia in ('uma', 'diaria', 'dias', 'semanal', 'quinzenal', 'tres_semanas', 'quatro_semanas', 'mensal', 'datas')),
  add column dias smallint[] check (dias <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] and cardinality(dias) between 1 and 7),
  add column datas date[] check (cardinality(datas) between 1 and 60),
  -- Os que já existem continuam sem e-mail: quem decide é a nutricionista.
  add column por_email boolean not null default false,
  add constraint monitoramento_agenda_check check ((frequencia = 'dias') = (dias is not null) and (frequencia = 'datas') = (datas is not null));
alter table app.envio_monitoramento add column lembrado_em timestamptz, add column email_em timestamptz;
alter table app.mensagem drop constraint mensagem_assunto_check;
alter table app.mensagem add constraint mensagem_assunto_check check (assunto in ('lembrete', 'confirmacao', 'retorno', 'outro', 'perguntas', 'servico'));

-- Interna. Os dias em que um monitoramento manda perguntas, até hoje.
create function app.dias_de_envio(m app.monitoramento) returns setof date
language sql stable set search_path = '' as $$
  select x.dia from (
    select unnest(m.datas) dia where m.frequencia = 'datas'
    union
    select case when m.frequencia = 'mensal' then (m.inicio + make_interval(months => n))::date
        else m.inicio + n * case m.frequencia when 'semanal' then 7 when 'quinzenal' then 14 when 'tres_semanas' then 21 when 'quatro_semanas' then 28 else 1 end end
      from generate_series(0, case when m.frequencia = 'uma' then 0 else least(3650, greatest(0, current_date - m.inicio + 1)) end) n
     where m.frequencia <> 'datas') x
   where (m.frequencia <> 'dias' or extract(dow from x.dia)::smallint = any(m.dias)) and (m.frequencia = 'datas' or m.termino is null or x.dia <= m.termino)
$$;
create or replace function app.gerar_envios(p_paciente uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  for e in
    insert into app.envio_monitoramento (consultorio_id, paciente_id, monitoramento_id, dia, titulo, perguntas, vence_em, criado_por)
    select m.consultorio_id, m.paciente_id, m.id, d.dia, m.titulo, m.perguntas, d.em + make_interval(hours => m.prazo_horas), m.criado_por
      from app.monitoramento m
      join app.paciente p on p.id = m.paciente_id and p.arquivado_em is null
      join app.acesso_app a on a.paciente_id = m.paciente_id and a.revogado_em is null and a.aceito_em is not null and (a.termina_em is null or a.termina_em >= (now() at time zone 'America/Sao_Paulo')::date)
      cross join lateral (select x.dia, (x.dia + m.hora) at time zone 'America/Sao_Paulo' em from app.dias_de_envio(m) x(dia)) d
     where (p_paciente is null or m.paciente_id = p_paciente) and m.arquivado_em is null and m.pausado_em is null
       and d.em <= now() and d.em + make_interval(hours => m.prazo_horas) > greatest(m.vale_desde, a.aceito_em)
    on conflict (monitoramento_id, dia) do nothing returning id, paciente_id, vence_em
  loop
    if e.vence_em > now() then
      perform app.avisar_paciente(e.paciente_id, 'monitoramento', 'envio:' || e.id, 'Há perguntas para você responder.', '/app/monitoramento');
    end if;
  end loop;
end $$;

-- Interna. Um e-mail administrativo, sem motivo nem dado de saúde, só para quem autorizou. Recusa de limite ou de autorização não para os outros.
create function app.por_correio(p_paciente uuid, p_assunto text, p_texto text, p_por text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.mensagem (consultorio_id, paciente_id, assunto, canal, texto, criado_por)
    select p.consultorio_id, p.id, p_assunto, 'email', p_texto, p_por from app.paciente p
     where p.id = p_paciente and p.arquivado_em is null and not p.demonstracao and p.aceita_email and p.email is not null;
  return found;
exception when raise_exception or invalid_parameter_value or insufficient_privilege then return false;
end $$;
-- Perguntas novas por e-mail, um lembrete só antes do prazo e o aviso de que o serviço está no fim. Repetir não duplica.
create function app.rotina_acompanhar(p_base text) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v_local timestamp := now() at time zone 'America/Sao_Paulo'; v_link text := E'\n' || rtrim(p_base, '/') || '/app';
begin
  if p_base !~ '^https?://[a-z0-9.:-]+/?$' then raise exception 'endereco_invalido' using errcode = '22023'; end if;
  for r in
    update app.envio_monitoramento e set email_em = now() from app.monitoramento m
     where m.id = e.monitoramento_id and m.por_email and m.arquivado_em is null and m.pausado_em is null
       and e.email_em is null and e.respondido_em is null and e.vence_em > now() and e.criado_em > now() - interval '1 day'
    returning e.paciente_id, e.vence_em, e.criado_por
  loop
    perform app.por_correio(r.paciente_id, 'perguntas', 'Olá! Há perguntas para você responder até ' || to_char(r.vence_em at time zone 'America/Sao_Paulo', 'DD/MM, às HH24:MI') || '.' || v_link || '/monitoramento', r.criado_por);
  end loop;
  -- No último quarto do prazo, no máximo um dia antes, e nunca de madrugada.
  if extract(hour from v_local) between 7 and 21 then
    for r in
      update app.envio_monitoramento e set lembrado_em = now() from app.monitoramento m
       where m.id = e.monitoramento_id and m.arquivado_em is null and m.pausado_em is null and e.lembrado_em is null and e.respondido_em is null and e.vence_em > now()
         and e.vence_em - now() <= least(interval '24 hours', make_interval(hours => m.prazo_horas) / 4) and e.criado_em < now() - interval '1 hour'
      returning e.id, e.paciente_id, e.vence_em, e.criado_por, m.por_email
    loop
      perform app.avisar_paciente(r.paciente_id, 'monitoramento', 'lembrete:' || r.id, 'Ainda dá tempo de responder às perguntas.', '/app/monitoramento');
      if r.por_email then
        perform app.por_correio(r.paciente_id, 'perguntas', 'Olá! Ainda dá tempo: as perguntas ficam abertas até ' || to_char(r.vence_em at time zone 'America/Sao_Paulo', 'DD/MM, às HH24:MI') || '.' || v_link || '/monitoramento', r.criado_por);
      end if;
    end loop;
    -- Só o consultório que ligou, só serviço de um mês ou mais e só quem ainda não tem outro em seguida.
    for r in
      update app.programa_paciente g set fim_avisado = g.fim from app.consultorio c
       where c.id = g.consultorio_id and c.regras ->> 'aviso_renovacao' = 'true' and g.encerrado_em is null and g.fim - g.inicio >= 28
         and g.fim between v_local::date and v_local::date + 7 and g.fim_avisado is distinct from g.fim
         and not exists (select 1 from app.programa_paciente x where x.paciente_id = g.paciente_id and x.id <> g.id and x.encerrado_em is null and x.fim > g.fim)
         and exists (select 1 from app.paciente p where p.id = g.paciente_id and p.arquivado_em is null)
      returning g.id, g.paciente_id, g.fim, g.criado_por
    loop
      perform app.avisar_paciente(r.paciente_id, 'consulta', 'fim:' || r.id || ':' || r.fim, 'Seu acompanhamento vai até ' || to_char(r.fim, 'DD/MM') || '. Fale com o consultório para continuar.', '/app/consultas');
      perform app.por_correio(r.paciente_id, 'servico', 'Olá! Seu acompanhamento vai até ' || to_char(r.fim, 'DD/MM') || '. Para continuar, fale com o consultório.' || v_link, r.criado_por);
    end loop;
  end if;
end $$;
alter table app.programa_paciente add column fim_avisado date;
revoke execute on function app.dias_de_envio(app.monitoramento), app.por_correio(uuid, text, text, text), app.rotina_acompanhar(text) from public;
grant execute on function app.rotina_acompanhar(text) to app_rotina;
