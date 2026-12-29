-- O convite da equipe aparece para quem entrou com o e-mail convidado, mesmo sem o código do link (ele se perde ao trocar de aba).
-- As exigências são as de sempre: e-mail confirmado e segundo fator. Aceitar passa pela mesma função do link.
create function app.meus_convites() returns table (id uuid, consultorio text, funcao text)
language sql stable security definer set search_path = '' as $$
  select c.id, k.nome, c.funcao from app.convite c
    join app.consultorio k on k.id = c.consultorio_id
    join identidade.usuario u on u.id = app.usuario_atual()
      and lower(u.email) = c.email and u.email_verified and (u.two_factor_enabled or app.dispensa_vigente())
   where c.usado_em is null and c.cancelado_em is null and c.expira_em > now()
     and not exists (select 1 from app.membro m
      where m.consultorio_id = c.consultorio_id and m.usuario_id = u.id and m.revogado_em is null)
   order by c.criado_em desc
$$;
create function app.aceitar_meu_convite(p_id uuid, p_termo text) returns uuid
language sql security definer set search_path = '' as $$
  select app.aceitar_convite((select c.codigo_hash from app.convite c where c.id = p_id), p_termo)
$$;
revoke execute on function app.meus_convites(), app.aceitar_meu_convite(uuid, text) from public;
grant execute on function app.meus_convites(), app.aceitar_meu_convite(uuid, text) to app_usuario;
