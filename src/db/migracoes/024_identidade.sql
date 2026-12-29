-- Identidade do consultório na tela: a logo que já ia nos documentos e a tipografia escolhida valem para a equipe e para o paciente.
alter table app.consultorio add column fonte text not null default 'original' check (fonte in ('original', 'classica', 'suave', 'geometrica'));
grant update (fonte) on app.consultorio to app_usuario;

-- A secretária não abre arquivos. A exceção é a logo em uso; a imagem da assinatura continua fechada para ela.
create policy ler_logo on app.arquivo for select to app_usuario
  using (consultorio_id = app.consultorio_atual() and categoria = 'marca' and (select app.funcao_atual()) = 'secretaria'
    and id = (select c.logo_id from app.consultorio c where c.id = app.consultorio_atual()));

create function app.pac_identidade() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return (select jsonb_build_object('fonte', c.fonte, 'logo', c.logo_id) from app.consultorio c where c.id = a.consultorio_id);
end $$;
create function app.pac_logo() returns table (chave text, mime text, nome text, tamanho int)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select f.chave, f.mime, f.nome, f.tamanho from app.consultorio c join app.arquivo f on f.id = c.logo_id and f.consultorio_id = c.id and f.categoria = 'marca' where c.id = a.consultorio_id;
end $$;
revoke execute on function app.pac_identidade(), app.pac_logo() from public;
grant execute on function app.pac_identidade(), app.pac_logo() to app_paciente;
