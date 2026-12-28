-- Quem está arquivado não ocupa a agenda: não se arquiva com consulta marcada, nem se marca para arquivado.
-- As duas travas usam a mesma fila da agenda, para dois pedidos simultâneos não passarem um pelo outro.
create function app.conferir_arquivamento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.consultorio_id::text, 0));
  if exists (select 1 from app.consulta c where c.paciente_id = new.id and c.inicio > now() and c.situacao in ('agendada', 'confirmada')) then
    raise exception 'consulta_futura' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger conferir_arquivamento before update of arquivado_em on app.paciente
  for each row when (old.arquivado_em is null and new.arquivado_em is not null) execute function app.conferir_arquivamento();

create function app.conferir_paciente_ativo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.consultorio_id::text, 0));
  if exists (select 1 from app.paciente p where p.id = new.paciente_id and p.arquivado_em is not null) then
    raise exception 'paciente_arquivado' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger conferir_paciente_ativo before insert or update of inicio, paciente_id on app.consulta
  for each row when (new.situacao in ('agendada', 'confirmada')) execute function app.conferir_paciente_ativo();

revoke execute on function app.conferir_arquivamento(), app.conferir_paciente_ativo() from public;
