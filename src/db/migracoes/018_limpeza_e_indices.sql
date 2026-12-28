-- Índices para as telas da ficha e limpeza do que já venceu.
create index on app.nota (paciente_id, criado_em desc);
create index on app.encaminhamento (paciente_id);
create index on app.tarefa (paciente_id);
create index on app.tarefa (consulta_id);
create index on app.mensagem (paciente_id);
create index on app.lancamento (paciente_id);
create index on app.conversa (paciente_id);
create index on app.registro_clinico (consulta_id);
create index on app.gravacao (arquivo_id);
create index on app.registro_diario (arquivo_id);
create index on app.entrega (arquivo_id);
create index on app.arquivo (avaliacao_id);
create index on app.vinculo_familiar (dependente_id);
create index on app.medida_caseira (alimento_id);

-- Sessão vencida, código usado e contagem antiga não servem para nada e guardam endereço de rede.
create function app.rotina_limpeza() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from identidade.sessao where expires_at < now();
  delete from identidade.verificacao where expires_at < now() - interval '1 day';
  delete from identidade.limite where last_request < (extract(epoch from now()) * 1000)::bigint - 86400000;
  delete from app.limite_publico where janela < now() - interval '1 day';
end $$;
revoke all on function app.rotina_limpeza() from public;
grant execute on function app.rotina_limpeza() to app_rotina;
