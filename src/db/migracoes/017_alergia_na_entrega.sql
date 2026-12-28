-- Orientação, suplemento e receita também podem ser entregues fora do plano. A mesma trava de alergia vale para eles.
alter table app.conferencia_alergia alter column plano_id drop not null;
alter table app.conferencia_alergia add column item text check (item ~ '^(orientacao|receita):[0-9a-f-]{36}$');
alter table app.conferencia_alergia add constraint plano_ou_item check ((plano_id is null) <> (item is null));
create index on app.conferencia_alergia(paciente_id, item) where item is not null;
grant insert (item) on app.conferencia_alergia to app_usuario;
drop policy criar on app.conferencia_alergia;
create policy criar on app.conferencia_alergia for insert to app_usuario with check (consultorio_id = app.consultorio_atual()
  and criado_por = app.usuario_atual() and (select app.funcao_atual()) = 'nutricionista' and app.paciente_visivel(paciente_id)
  and case when plano_id is not null then exists (select 1 from app.plano p where p.id = plano_id and p.paciente_id = conferencia_alergia.paciente_id)
    when item like 'orientacao:%' then exists (select 1 from app.conduta c where c.id = split_part(item, ':', 2)::uuid and c.paciente_id = conferencia_alergia.paciente_id)
    else exists (select 1 from app.receita r where r.id = split_part(item, ':', 2)::uuid) end);
