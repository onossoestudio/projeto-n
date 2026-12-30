-- Arquivar guarda quem parou de vir. Excluir leva a ficha para a Lixeira, e só a nutricionista faz isso.
-- Ficha excluída também fica arquivada: tudo o que já ignora arquivado (lembretes, cobranças, links) continua valendo.
alter table app.paciente add column excluido_em timestamptz,
  add constraint paciente_na_lixeira check (excluido_em is null or arquivado_em is not null);
grant update (excluido_em) on app.paciente to app_usuario;

create function app.conferir_exclusao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if app.funcao_atual() is distinct from 'nutricionista' and not (new.excluido_em is null and app.permitido('lixeira')) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  -- O aplicativo do paciente para na hora. Ao restaurar, é preciso convidar de novo.
  if new.excluido_em is not null then
    update app.acesso_app set revogado_em = now() where paciente_id = new.id and consultorio_id = new.consultorio_id and revogado_em is null;
  end if;
  return new;
end $$;
create trigger conferir_exclusao before update of excluido_em on app.paciente
  for each row when (old.excluido_em is distinct from new.excluido_em) execute function app.conferir_exclusao();

-- Fichas da Lixeira sem nada ligado a elas: cadastro repetido ou feito por engano. Só estas podem sair de vez.
-- As ligações vêm do próprio banco: tabela nova entra na conta sozinha.
create function app.pacientes_sem_registro() returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
declare p uuid; l record; tem boolean;
begin
  if app.funcao_atual() is distinct from 'nutricionista' then return; end if;
  for p in select x.id from app.paciente x where x.consultorio_id = app.consultorio_atual() and x.excluido_em is not null loop
    tem := false;
    for l in select c.conrelid::regclass::text tabela, a.attname coluna from pg_catalog.pg_constraint c
        cross join lateral unnest(c.conkey, c.confkey) k(daqui, de_la)
        join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.daqui
        join pg_catalog.pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.de_la and b.attname = 'id'
       where c.contype = 'f' and c.confrelid = 'app.paciente'::regclass loop
      execute format('select exists (select 1 from %s where %I = $1)', l.tabela, l.coluna) into tem using p;
      exit when tem;
    end loop;
    if not tem then return next p; end if;
  end loop;
end $$;
create function app.apagar_paciente(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.funcao_atual() is distinct from 'nutricionista' then raise exception 'sem_permissao' using errcode = '42501'; end if;
  perform 1 from app.paciente where id = p_id and consultorio_id = app.consultorio_atual() and excluido_em is not null for update;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if not exists (select 1 from app.pacientes_sem_registro() s where s = p_id) then raise exception 'paciente_com_registro' using errcode = '23514'; end if;
  delete from app.paciente where id = p_id;
end $$;
revoke execute on function app.conferir_exclusao(), app.pacientes_sem_registro(), app.apagar_paciente(uuid) from public;
grant execute on function app.pacientes_sem_registro(), app.apagar_paciente(uuid) to app_usuario;
