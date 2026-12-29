-- Cobrança no dia a dia: dia em que a cobrança saiu, comprovante guardado no pagamento, categoria da despesa e parcelas combinadas uma a uma.
alter table app.lancamento
  add column cobrado_em date,
  add column comprovante_id uuid references app.arquivo(id) on delete set null,
  add column categoria text check (length(btrim(categoria)) between 2 and 60),
  add constraint lancamento_cobrado_entrada_check check (cobrado_em is null or tipo = 'entrada'),
  add constraint lancamento_categoria_saida_check check (categoria is null or tipo = 'saida');
create index on app.lancamento (comprovante_id);
alter table app.custo_fixo add column categoria text check (length(btrim(categoria)) between 2 and 60);

-- ---------------------------------------------------------------- cobrança enviada
create function app.marcar_cobranca(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  update app.lancamento set cobrado_em = (now() at time zone 'America/Sao_Paulo')::date
   where id = p_id and consultorio_id = app.consultorio_atual() and tipo = 'entrada' and paciente_id is not null
     and cancelado_em is null and pago_em is null and app.permitido('recebimentos');
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
end $$;

-- ---------------------------------------------------------------- comprovante
alter table app.arquivo drop constraint arquivo_categoria_check, add constraint arquivo_categoria_check
  check (categoria in ('anexo', 'exame', 'foto_avaliacao', 'foto_refeicao', 'laudo', 'rotulo', 'audio', 'material', 'marca', 'documento_assinado', 'comprovante'));
alter table app.envio drop constraint envio_categoria_check, add constraint envio_categoria_check
  check (categoria in ('anexo', 'exame', 'foto_avaliacao', 'foto_refeicao', 'laudo', 'rotulo', 'audio', 'material', 'marca', 'documento_assinado', 'comprovante'));
-- Comprovante é dinheiro, não prontuário: a estagiária não abre. A secretária abre só este tipo de arquivo, e só com acesso aos recebimentos.
create policy comprovante_sem_estagiaria on app.arquivo as restrictive for all to app_usuario
  using (categoria <> 'comprovante' or (select app.funcao_atual()) in ('nutricionista', 'secretaria'))
  with check (categoria <> 'comprovante' or (select app.funcao_atual()) in ('nutricionista', 'secretaria'));
create policy ler_comprovante on app.arquivo for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and categoria = 'comprovante' and paciente_id is not null and app.paciente_visivel(paciente_id)
    and (select app.funcao_atual()) = 'secretaria' and (select app.permitido('recebimentos')));
create policy criar_comprovante on app.arquivo for insert to app_usuario
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and categoria = 'comprovante' and paciente_id is not null
    and app.paciente_visivel(paciente_id) and (select app.funcao_atual()) = 'secretaria' and (select app.permitido('recebimentos')));
create policy meus_comprovantes on app.envio for all to app_usuario
  using (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and categoria = 'comprovante' and (select app.funcao_atual()) = 'secretaria')
  with check (consultorio_id = app.consultorio_atual() and criado_por = app.usuario_atual() and categoria = 'comprovante' and paciente_id is not null
    and app.paciente_visivel(paciente_id) and (select app.funcao_atual()) = 'secretaria' and (select app.permitido('recebimentos')));

-- Guarda, troca ou tira (sem arquivo). Devolve a chave do que saiu, para o depósito também ser limpo.
create function app.guardar_comprovante(p_id uuid, p_arquivo uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l app.lancamento; v text;
begin
  perform app.exigir_funcao(array['nutricionista', 'secretaria']);
  select * into l from app.lancamento where id = p_id and consultorio_id = app.consultorio_atual() and cancelado_em is null
    and (app.funcao_atual() = 'nutricionista' or (tipo = 'entrada' and paciente_id is not null and app.permitido('recebimentos'))) for update;
  if not found or (p_arquivo is not null and not exists (select 1 from app.arquivo a where a.id = p_arquivo and a.consultorio_id = l.consultorio_id
      and a.categoria = 'comprovante' and a.paciente_id is not distinct from l.paciente_id
      and not exists (select 1 from app.lancamento o where o.comprovante_id = a.id))) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  update app.lancamento set comprovante_id = p_arquivo where id = l.id;
  if l.comprovante_id is not null then delete from app.arquivo where id = l.comprovante_id returning chave into v; end if;
  return v;
end $$;

-- ---------------------------------------------------------------- contratação com parcelas combinadas
-- p_lista traz cada parcela com valor e vencimento, e a entrada marcada. Sem ela, parcelas iguais, uma por mês.
drop function app.contratar_programa(uuid, uuid, date, int, numeric, date);
create function app.contratar_programa(p_programa uuid, p_paciente uuid, p_inicio date, p_parcelas int, p_valor numeric default null, p_vencimento date default null, p_lista jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g app.programa; v uuid; v_valor numeric(12, 2); v_parcela numeric(12, 2); v_primeira date := coalesce(p_vencimento, p_inicio); v_entradas int; v_resto int;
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
  if p_lista is not null then
    if jsonb_typeof(p_lista) <> 'array' or jsonb_array_length(p_lista) not between 1 and 25 then raise exception 'parcelas_invalidas' using errcode = '22023'; end if;
    select count(*) filter (where coalesce(x.entrada, false)), count(*) filter (where not coalesce(x.entrada, false)) into v_entradas, v_resto
      from jsonb_to_recordset(p_lista) x(valor numeric, vencimento date, entrada boolean);
    if v_entradas > 1 or v_resto > 24 or exists (select 1 from jsonb_to_recordset(p_lista) x(valor numeric, vencimento date) where x.valor is null or x.valor < 0.01 or x.valor <> round(x.valor, 2) or x.vencimento is null) then
      raise exception 'parcelas_invalidas' using errcode = '22023';
    end if;
    if (select sum(x.valor) from jsonb_to_recordset(p_lista) x(valor numeric)) <> v_valor then raise exception 'soma_das_parcelas' using errcode = '22023'; end if;
    insert into app.lancamento (consultorio_id, tipo, descricao, valor, vencimento, paciente_id, programa_paciente_id, criado_por)
      select g.consultorio_id, 'entrada', g.nome || case when x.entrada then ', entrada' when v_resto > 1 then ', parcela ' || x.n || ' de ' || v_resto when v_entradas > 0 then ', restante' else '' end,
             x.valor, x.vencimento, p_paciente, v, app.usuario_atual()
        from (select y.valor, y.vencimento, coalesce(y.entrada, false) entrada, row_number() over (partition by coalesce(y.entrada, false) order by y.vencimento) n
                from jsonb_to_recordset(p_lista) y(valor numeric, vencimento date, entrada boolean)) x;
    return v;
  end if;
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

revoke execute on function app.contratar_programa(uuid, uuid, date, int, numeric, date, jsonb), app.marcar_cobranca(uuid), app.guardar_comprovante(uuid, uuid) from public;
grant execute on function app.contratar_programa(uuid, uuid, date, int, numeric, date, jsonb), app.marcar_cobranca(uuid), app.guardar_comprovante(uuid, uuid) to app_usuario;
