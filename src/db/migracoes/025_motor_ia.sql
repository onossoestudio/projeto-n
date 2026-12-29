-- Cada consultório escolhe a IA e, se quiser, usa a própria chave. A chave entra cifrada pelo servidor; o banco nunca vê o texto dela.
create table app.motor_ia (
  id uuid primary key default gen_random_uuid(),
  consultorio_id uuid not null references app.consultorio(id),
  motor text not null check (motor in ('Claude', 'GPT', 'Gemini')),
  cifrada text check (length(cifrada) between 40 and 1000),
  final text check (length(final) = 4),
  em_uso boolean not null default false,
  criado_por text not null references identidade.usuario(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((cifrada is null) = (final is null)),
  unique (consultorio_id, motor)
);
create unique index um_motor_em_uso on app.motor_ia (consultorio_id) where em_uso;
alter table app.motor_ia enable row level security;
create policy da_nutricionista on app.motor_ia for all to app_usuario
  using (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista')
  with check (consultorio_id = app.consultorio_atual() and (select app.funcao_atual()) = 'nutricionista' and criado_por is not null);
-- O texto cifrado não sai em leitura comum: só pela função abaixo, e só o da IA em uso.
grant select (id, consultorio_id, motor, final, em_uso, criado_por, criado_em, atualizado_em), insert (consultorio_id, motor, cifrada, final, criado_por),
  update (cifrada, final, em_uso), delete on app.motor_ia to app_usuario;
create trigger a_fixar_origem before update on app.motor_ia for each row execute function app.fixar_origem();
create trigger auditar after insert or update or delete on app.motor_ia for each row execute function app.auditar_agrupado();

create function app.motor_em_uso() returns table (motor text, cifrada text)
language sql stable security definer set search_path = '' as $$
  select m.motor, m.cifrada from app.motor_ia m
   where m.em_uso and m.consultorio_id = app.consultorio_atual() and app.funcao_atual() in ('nutricionista', 'estagiaria')
$$;
revoke execute on function app.motor_em_uso() from public;
grant execute on function app.motor_em_uso() to app_usuario;
