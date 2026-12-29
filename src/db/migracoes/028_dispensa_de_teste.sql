-- Conta de teste sem segundo fator. Só o dono do banco escreve aqui: nem o app, nem quem usa o app, consegue se dispensar.
-- Vale para uma conta por vez, com data para acabar, e nunca para a nutricionista nem para abrir consultório.
create table identidade.dispensa_segundo_fator (
  usuario_id text primary key references identidade.usuario(id) on delete cascade,
  ate timestamptz not null check (ate <= criado_em + interval '31 days'),
  criado_em timestamptz not null default now()
);
revoke all on identidade.dispensa_segundo_fator from public, app_servidor;

create function app.dispensa_vigente() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from identidade.dispensa_segundo_fator d where d.usuario_id = app.usuario_atual() and d.ate > now())
$$;
revoke execute on function app.dispensa_vigente() from public;
grant execute on function app.dispensa_vigente() to app_usuario;

create or replace function app.funcao_atual() returns text
language sql stable security definer set search_path = '' as $$
  select m.funcao
    from app.membro m
    join identidade.usuario u on u.id = m.usuario_id
   where m.usuario_id = app.usuario_atual()
     and m.consultorio_id = app.consultorio_atual()
     and m.revogado_em is null
     and (m.termino is null or m.termino >= (now() at time zone 'America/Sao_Paulo')::date)
     and u.email_verified and (u.two_factor_enabled or (m.funcao <> 'nutricionista' and app.dispensa_vigente()))
$$;

create or replace function app.aceitar_convite(p_hash text, p_termo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v app.convite;
begin
  if p_termo is null or p_termo !~ '^\d{4}-\d{2}$' then raise exception 'falta_termo_sigilo' using errcode = '22023'; end if;
  select c.* into v from app.convite c
    join identidade.usuario u on u.id = app.usuario_atual()
      and lower(u.email) = c.email and u.email_verified and (u.two_factor_enabled or app.dispensa_vigente())
   where c.codigo_hash = p_hash and c.usado_em is null and c.cancelado_em is null and c.expira_em > now()
   for update of c;
  if not found or exists (select 1 from app.membro m
      where m.consultorio_id = v.consultorio_id and m.usuario_id = app.usuario_atual() and m.revogado_em is null) then
    raise exception 'convite_invalido' using errcode = '22023';
  end if;
  update app.convite set usado_em = now() where id = v.id;
  insert into app.membro (consultorio_id, usuario_id, funcao, termino, termo_versao, termo_em)
    values (v.consultorio_id, app.usuario_atual(), v.funcao, v.termino, p_termo, now());
  return v.consultorio_id;
end $$;
