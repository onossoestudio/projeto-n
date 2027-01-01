-- O link da chamada vale até um dia depois da consulta. Remarcou para mais tarde: o link que o paciente já tem acompanha.
-- Antecipar não encurta, e link usado, cancelado ou já vencido não volta.
create function app.link_acompanha_consulta() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update app.link_publico set expira_em = new.fim + interval '1 day'
   where tipo = 'chamada' and alvo_id = new.id and consultorio_id = new.consultorio_id
     and usado_em is null and cancelado_em is null and expira_em > now() and expira_em < new.fim + interval '1 day';
  return null;
end $$;
revoke execute on function app.link_acompanha_consulta() from public;
create trigger link_acompanha after update of fim on app.consulta for each row when (new.fim > old.fim) execute function app.link_acompanha_consulta();

-- Consulta a mais de 30 dias recebia um link que vencia antes dela. Troca só o prazo, na função como ela está hoje.
do $mig$
declare d text; v_de text := 'now() + make_interval(hours => p_horas)';
begin
  select pg_catalog.pg_get_functiondef(p.oid) into strict d from pg_catalog.pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'criar_link';
  if (length(d) - length(replace(d, v_de, ''))) <> length(v_de) then raise exception 'criar_link mudou: confira esta migração'; end if;
  execute replace(d, v_de, 'greatest(' || v_de || ', case when p_tipo = ''chamada'' then (select c.fim + interval ''1 day'' from app.consulta c where c.id = p_alvo) end)');
end $mig$;
