-- Lixeira: excluir de vez um item, vários ou tudo, e limpeza automática depois de 30 dias.
-- A exclusão manual é só da nutricionista e alcança tudo. A automática não toca em registro clínico,
-- que tem prazo legal de guarda (Lei 13.787/2018): esse só sai por decisão dela.

-- O dono de um registro continua fixo para quem usa o app. Só função do próprio banco pode deixá-lo sem paciente.
create or replace function app.fixar_origem() returns trigger
language plpgsql set search_path = '' as $$
declare k text;
begin
  foreach k in array array['id', 'consultorio_id', 'paciente_id', 'criado_por', 'criado_em'] loop
    if to_jsonb(new) -> k is distinct from to_jsonb(old) -> k
       and not (k = 'paciente_id' and to_jsonb(new) ->> k is null and current_user <> 'app_usuario') then
      raise exception 'sem_permissao' using errcode = '42501';
    end if;
  end loop;
  if to_jsonb(new) ? 'atualizado_em' then new.atualizado_em := now(); end if;
  return new;
end $$;

create function app.ficha_vazia(p uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare l record; tem boolean;
begin
  for l in select c.conrelid::regclass::text tabela, a.attname coluna from pg_catalog.pg_constraint c
      cross join lateral unnest(c.conkey, c.confkey) k(daqui, de_la)
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.daqui
      join pg_catalog.pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.de_la and b.attname = 'id'
     where c.contype = 'f' and c.confrelid = 'app.paciente'::regclass loop
    execute format('select exists (select 1 from %s where %I = $1)', l.tabela, l.coluna) into tem using p;
    if tem then return false; end if;
  end loop;
  return true;
end $$;
create or replace function app.pacientes_sem_registro() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select x.id from app.paciente x where app.funcao_atual() = 'nutricionista'
    and x.consultorio_id = app.consultorio_atual() and x.excluido_em is not null and app.ficha_vazia(x.id)
$$;
drop function app.apagar_paciente(uuid);

-- Apaga linhas e tudo o que depende delas. As ligações vêm do próprio banco: tabela nova entra na conta sozinha.
-- Devolve as chaves dos arquivos, para o app tirá-los do depósito.
create function app.apagar_linhas(p_tabela regclass, p_ids uuid[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare l record; v_ids uuid[]; v_chaves text[] := '{}'; v_mais text[];
begin
  if coalesce(cardinality(p_ids), 0) = 0 then return v_chaves; end if;
  for l in select c.conrelid::regclass tabela, a.attname coluna,
        exists (select 1 from pg_catalog.pg_attribute i where i.attrelid = c.conrelid and i.attname = 'id' and i.atttypid = 'uuid'::regtype and not i.attisdropped) tem_id
      from pg_catalog.pg_constraint c
      cross join lateral unnest(c.conkey, c.confkey) k(daqui, de_la)
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.daqui
      join pg_catalog.pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.de_la and b.attname = 'id'
     where c.contype = 'f' and c.confrelid = p_tabela and c.confdeltype = 'a' order by 1, 2 loop
    -- O que já foi recebido e o consumo da IA continuam nas contas, sem dizer de quem eram.
    if l.tabela in ('app.lancamento'::regclass, 'app.uso_ia'::regclass) then
      if l.tabela = 'app.lancamento'::regclass and p_tabela = 'app.paciente'::regclass then
        select array_agg(x.id) into v_ids from app.lancamento x where x.paciente_id = any(p_ids) and x.pago_em is null;
        v_chaves := v_chaves || app.apagar_linhas('app.lancamento', v_ids);
        update app.lancamento set descricao = 'Recebimento de paciente excluído' where paciente_id = any(p_ids);
      end if;
      execute format('update %s set %I = null where %I = any($1)', l.tabela, l.coluna, l.coluna) using p_ids;
    elsif l.tem_id then
      execute format('select array_agg(id) from %s where %I = any($1)', l.tabela, l.coluna) into v_ids using p_ids;
      v_chaves := v_chaves || app.apagar_linhas(l.tabela, v_ids);
    else
      execute format('delete from %s where %I = any($1)', l.tabela, l.coluna) using p_ids;
    end if;
  end loop;
  if p_tabela = 'app.arquivo'::regclass then
    select array_agg(chave) into v_mais from app.arquivo where id = any(p_ids);
  elsif p_tabela = 'app.envio'::regclass then
    select array_agg(chave) into v_mais from app.envio_parte where envio_id = any(p_ids);
  end if;
  execute format('delete from %s where id = any($1)', p_tabela) using p_ids;
  return v_chaves || coalesce(v_mais, '{}');
end $$;

-- Alimento e receita que um plano, modelo, receita ou lista ainda usa, e serviço que um paciente contratou, não saem:
-- sem eles, a conta do plano e o histórico ficariam errados.
create function app.em_uso(p_tabela text, p_id uuid, p_consultorio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_tabela in ('alimento', 'receita') then
      exists (select 1 from app.plano where consultorio_id = p_consultorio and strpos(conteudo::text, p_id::text) > 0)
      or exists (select 1 from app.modelo where consultorio_id = p_consultorio and strpos(conteudo::text, p_id::text) > 0)
      or exists (select 1 from app.receita where consultorio_id = p_consultorio and id <> p_id and strpos(ingredientes::text, p_id::text) > 0)
      or exists (select 1 from app.grupo_equivalente where consultorio_id = p_consultorio and strpos(itens::text, p_id::text) > 0)
    when p_tabela = 'programa' then
      exists (select 1 from app.programa_paciente where programa_id = p_id) or exists (select 1 from app.consulta where servico_id = p_id)
    else false end
$$;

-- Para a tela não prometer que sai em 30 dias o que vai ficar.
create function app.lixeira_em_uso() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select x.id from (select 'alimento' t, id from app.alimento where consultorio_id = app.consultorio_atual() and arquivado_em is not null
    union all select 'receita', id from app.receita where consultorio_id = app.consultorio_atual() and arquivado_em is not null
    union all select 'programa', id from app.programa where consultorio_id = app.consultorio_atual() and arquivado_em is not null) x
   where app.funcao_atual() is not null and app.em_uso(x.t, x.id, app.consultorio_atual())
$$;

-- Um item da Lixeira de um consultório. Nulo: não estava lá, ou está em uso.
create function app.apagar_da_lixeira(p_tabela text, p_id uuid, p_consultorio uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_entregas uuid[];
begin
  if p_tabela <> all (array['paciente', 'plano', 'avaliacao', 'formulario', 'coleta', 'calculo_energetico', 'conduta', 'relatorio', 'nota',
    'arquivo', 'conversa', 'modelo', 'receita', 'alimento', 'grupo_equivalente', 'programa']) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  execute format('select id from app.%I where id = $1 and consultorio_id = $2 and %I is not null for update', p_tabela,
    case p_tabela when 'paciente' then 'excluido_em' else 'arquivado_em' end) into v_id using p_id, p_consultorio;
  if v_id is null or app.em_uso(p_tabela, p_id, p_consultorio) then return null; end if;
  -- A cópia que o paciente recebeu sai junto. A receita entregue é do paciente e fica.
  if p_tabela not in ('paciente', 'receita') then
    select array_agg(e.id) into v_entregas from app.entrega e where e.consultorio_id = p_consultorio and e.origem_id = p_id;
    perform app.apagar_linhas('app.entrega', v_entregas);
  end if;
  return app.apagar_linhas(format('app.%I', p_tabela)::regclass, array[p_id]);
end $$;

create function app.esvaziar_lixeira(p_itens jsonb) returns table (apagados int, ficaram int, chaves text[])
language plpgsql security definer set search_path = '' as $$
declare i record; v text[];
begin
  if app.funcao_atual() is distinct from 'nutricionista' then raise exception 'sem_permissao' using errcode = '42501'; end if;
  apagados := 0; ficaram := 0; chaves := '{}';
  -- Quem usa sai antes do que é usado: plano, modelo e receita antes do alimento.
  for i in select x.tabela, x.id from jsonb_to_recordset(p_itens) x(tabela text, id uuid)
      order by array_position(array['paciente', 'plano', 'modelo', 'grupo_equivalente', 'receita', 'alimento', 'programa'], x.tabela) nulls first limit 500 loop
    -- Já saiu junto com o paciente dela.
    v := app.apagar_da_lixeira(i.tabela, i.id, app.consultorio_atual());
    if v is not null then apagados := apagados + 1; chaves := chaves || v;
    elsif app.em_uso(i.tabela, i.id, app.consultorio_atual()) then ficaram := ficaram + 1;
    end if;
  end loop;
  return next;
end $$;

-- Todo dia: o que está na Lixeira há 30 dias e não é registro clínico. Ficha de paciente, só a que não tem nada dentro.
create function app.rotina_lixeira() returns table (chave text)
language plpgsql security definer set search_path = '' as $$
declare t text; i record; v text[];
begin
  foreach t in array array['nota', 'arquivo', 'conversa', 'modelo', 'grupo_equivalente', 'receita', 'alimento', 'programa', 'paciente'] loop
    for i in execute format('select id, consultorio_id from app.%I where consultorio_id is not null and %I < now() - interval ''30 days'' limit 500', t,
        case t when 'paciente' then 'excluido_em' else 'arquivado_em' end) loop
      if t = 'paciente' and not app.ficha_vazia(i.id) then continue; end if;
      v := app.apagar_da_lixeira(t, i.id, i.consultorio_id);
      return query select unnest(v);
    end loop;
  end loop;
end $$;

revoke execute on function app.fixar_origem(), app.ficha_vazia(uuid), app.pacientes_sem_registro(), app.apagar_linhas(regclass, uuid[]), app.em_uso(text, uuid, uuid), app.lixeira_em_uso(),
  app.apagar_da_lixeira(text, uuid, uuid), app.esvaziar_lixeira(jsonb), app.rotina_lixeira() from public;
grant execute on function app.pacientes_sem_registro(), app.lixeira_em_uso(), app.esvaziar_lixeira(jsonb) to app_usuario;
grant execute on function app.rotina_lixeira() to app_rotina;
