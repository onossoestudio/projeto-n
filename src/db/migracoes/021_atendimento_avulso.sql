-- Quem atende sem agendamento não tem consulta na agenda. O registro escrito e revisado também prova que houve atendimento.
-- Papel em branco, rascunho e documento importado não contam.
create or replace function app.liberar_plano(p_id uuid, p_visto timestamptz, p_conteudo jsonb, p_resumo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v app.plano; v_entrega uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  select * into v from app.plano where id = p_id and consultorio_id = app.consultorio_atual() and arquivado_em is null for update;
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  if v.atualizado_em <> p_visto then raise exception 'mudou_antes' using errcode = '40001'; end if;
  if v.estado <> 'aprovado' then raise exception 'plano_sem_aprovacao' using errcode = '42501'; end if;
  if not exists (select 1 from app.consulta c where c.paciente_id = v.paciente_id and c.consultorio_id = v.consultorio_id and c.situacao = 'realizada')
     and not exists (select 1 from app.registro_clinico r where r.paciente_id = v.paciente_id and r.consultorio_id = v.consultorio_id and r.consulta_id is null
       and r.estado = 'revisado' and r.origem <> 'documento' and btrim(r.relatado || r.medido || r.hipotese || r.conduta) <> '') then
    raise exception 'sem_consulta' using errcode = '42501';
  end if;
  update app.plano set estado = 'liberado', liberado_em = now() where id = p_id;
  insert into app.entrega (consultorio_id, paciente_id, tipo, origem_id, titulo, resumo, conteudo, criado_por)
    values (v.consultorio_id, v.paciente_id, 'plano', v.id, v.nome, p_resumo, p_conteudo, app.usuario_atual()) returning id into v_entrega;
  insert into app.revisao_plano (consultorio_id, paciente_id, plano_id, passo, criado_por)
    values (v.consultorio_id, v.paciente_id, v.id, 'liberado', app.usuario_atual());
  update app.tarefa set concluida_em = now() where consultorio_id = v.consultorio_id and paciente_id = v.paciente_id
    and titulo in ('Montar plano alimentar', 'Corrigir plano devolvido') and concluida_em is null;
  if not exists (select 1 from app.tarefa t where t.paciente_id = v.paciente_id and t.titulo = 'Perguntar como foi a primeira semana' and t.concluida_em is null) then
    insert into app.tarefa (consultorio_id, paciente_id, destinada_a, titulo, prazo, origem, criado_por) values
      (v.consultorio_id, v.paciente_id, app.fila('estagiaria', v.paciente_id), 'Perguntar como foi a primeira semana', current_date + 5, 'manual', app.usuario_atual()),
      (v.consultorio_id, v.paciente_id, app.fila('secretaria', v.paciente_id), 'Agendar retorno', current_date + 21, 'manual', app.usuario_atual());
  end if;
  return v_entrega;
end $$;
