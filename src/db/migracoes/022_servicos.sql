-- Catálogo de serviços: cada nutricionista dá o nome que quiser. Consulta avulsa, consultoria e acompanhamento por meses
-- usam a mesma tabela dos programas, e por isso o mesmo saldo, as mesmas parcelas e os mesmos pagamentos.
alter table app.programa
  add column formato text not null default 'acompanhamento' check (formato in ('avulsa', 'consultoria', 'acompanhamento')),
  -- Em branco, vale para presencial e online.
  add column modalidade text check (modalidade in ('presencial', 'online')),
  add column validade_meses int check (validade_meses between 1 and 24),
  add column parcelas int not null default 1 check (parcelas between 1 and 24),
  alter column validade_dias drop not null,
  drop constraint programa_consultas_check,
  add constraint programa_consultas_check check (consultas between 0 and 60),
  add constraint programa_validade_check check (num_nonnulls(validade_dias, validade_meses) = 1),
  add constraint programa_avulsa_check check (formato <> 'avulsa' or consultas = 1);
alter table app.programa_paciente
  add column modalidade text check (modalidade in ('presencial', 'online')),
  drop constraint programa_paciente_consultas_check,
  add constraint programa_paciente_consultas_check check (consultas between 0 and 60);

-- ---------------------------------------------------------------- serviço escolhido na agenda
alter table app.consulta add column servico_id uuid,
  add constraint consulta_servico_fkey foreign key (consultorio_id, servico_id) references app.programa(consultorio_id, id);
grant insert (servico_id), update (servico_id) on app.consulta to app_usuario;

-- Só consulta avulsa entra na agenda. Programa de meses tem parcelas próprias e começa na ficha.
create function app.conferir_servico() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.servico_id is not null and (tg_op = 'INSERT' or new.servico_id is distinct from old.servico_id)
     and not exists (select 1 from app.programa s where s.id = new.servico_id and s.consultorio_id = new.consultorio_id and s.formato = 'avulsa' and s.arquivado_em is null) then
    raise exception 'servico_invalido' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger conferir_servico before insert or update of servico_id on app.consulta for each row execute function app.conferir_servico();

-- ---------------------------------------------------------------- contratação
-- Aceita valor combinado e data da primeira parcela. Sem eles, vale o preço do serviço e o dia do início.
drop function app.contratar_programa(uuid, uuid, date, int);
create function app.contratar_programa(p_programa uuid, p_paciente uuid, p_inicio date, p_parcelas int, p_valor numeric default null, p_vencimento date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g app.programa; v uuid; v_valor numeric(12, 2); v_parcela numeric(12, 2); v_primeira date := coalesce(p_vencimento, p_inicio);
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_parcelas is null or p_parcelas not between 1 and 24 then raise exception 'parcelas_invalidas' using errcode = '22023'; end if;
  select * into g from app.programa where id = p_programa and consultorio_id = app.consultorio_atual() and arquivado_em is null;
  if not found or not app.paciente_visivel(p_paciente) then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  v_valor := coalesce(p_valor, g.valor);
  insert into app.programa_paciente (consultorio_id, paciente_id, programa_id, nome, consultas, intervalo_dias, falta_desconta, modalidade, valor, inicio, fim, criado_por)
    values (g.consultorio_id, p_paciente, g.id, g.nome, g.consultas, g.intervalo_dias, g.falta_desconta, g.modalidade, v_valor, p_inicio,
      case when g.validade_meses is null then p_inicio + g.validade_dias else (p_inicio + make_interval(months => g.validade_meses))::date - 1 end, app.usuario_atual())
    returning id into v;
  v_parcela := trunc(v_valor / p_parcelas, 2);
  if v_valor > 0 and v_parcela = 0 then raise exception 'parcelas_invalidas' using errcode = '22023'; end if;
  if v_parcela > 0 then
    insert into app.lancamento (consultorio_id, tipo, descricao, valor, vencimento, paciente_id, programa_paciente_id, criado_por)
      select g.consultorio_id, 'entrada', g.nome || case when p_parcelas > 1 then ', parcela ' || i || ' de ' || p_parcelas else '' end,
             case when i = p_parcelas then v_valor - v_parcela * (p_parcelas - 1) else v_parcela end,
             (v_primeira + make_interval(months => i - 1))::date, p_paciente, v, app.usuario_atual()
        from generate_series(1, p_parcelas) i;
  end if;
  return v;
end $$;

-- ---------------------------------------------------------------- acerto ao encerrar a consulta
-- Primeiro o saldo do que já foi contratado. Sem saldo, o serviço avulso escolhido na agenda. Sem ele, o preço por tipo de consulta.
create or replace function app.acertar_consulta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_programa uuid; v_preco numeric; v_nome text;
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
     and (g.modalidade is null or g.modalidade = new.modalidade)
     and (new.servico_id is null or g.programa_id = new.servico_id)
     and g.consultas > (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id)
   order by g.fim, g.criado_em limit 1;
  if v_programa is not null then
    insert into app.programa_uso (consulta_id, consultorio_id, paciente_id, programa_paciente_id)
      values (new.id, new.consultorio_id, new.paciente_id, v_programa) on conflict (consulta_id) do nothing;
  elsif new.situacao = 'realizada' and not exists (select 1 from app.programa_uso u where u.consulta_id = new.id) then
    if new.servico_id is not null then
      select s.nome, s.valor into v_nome, v_preco from app.programa s where s.id = new.servico_id and s.consultorio_id = new.consultorio_id;
    else
      select (c.regras -> 'precos' ->> new.tipo)::numeric into v_preco from app.consultorio c where c.id = new.consultorio_id;
      v_nome := case new.tipo when 'primeira' then 'Primeira consulta' when 'retorno' then 'Retorno' else 'Avaliação' end;
    end if;
    if v_preco > 0 then
      insert into app.lancamento (consultorio_id, tipo, descricao, valor, vencimento, paciente_id, consulta_id, criado_por)
        values (new.consultorio_id, 'entrada', v_nome, v_preco, (new.inicio at time zone 'America/Sao_Paulo')::date, new.paciente_id, new.id, app.usuario_atual())
        on conflict do nothing;
    end if;
  end if;
  return null;
end $$;

revoke execute on function app.contratar_programa(uuid, uuid, date, int, numeric, date), app.conferir_servico(), app.acertar_consulta() from public;
grant execute on function app.contratar_programa(uuid, uuid, date, int, numeric, date) to app_usuario;
