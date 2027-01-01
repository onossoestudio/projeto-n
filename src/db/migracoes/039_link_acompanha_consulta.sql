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
