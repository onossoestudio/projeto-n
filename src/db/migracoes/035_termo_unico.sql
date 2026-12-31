-- Um termo só para o atendimento. A pessoa lê um documento e escolhe cada autorização, que continua valendo e sendo retirada em separado.
alter table app.documento
  add column autorizacoes text[] check (cardinality(autorizacoes) > 0 and autorizacoes <@ array['teleconsulta', 'gravacao_presencial', 'gravacao_online', 'uso_de_ia']),
  add column aceito_autorizacoes text[],
  add constraint escolheu_do_que_foi_oferecido check (aceito_autorizacoes is null or (autorizacoes is not null and aceito_em is not null and aceito_autorizacoes <@ autorizacoes));
-- Só entra na criação: depois de criado o documento, a lista não muda.
grant insert (autorizacoes) on app.documento to app_usuario;

alter table app.termo_aceite drop constraint termo_aceite_meio_check;
alter table app.termo_aceite
  add constraint termo_aceite_meio_check check (meio in ('assinado', 'verbal', 'link')),
  add column documento_id uuid references app.documento(id) on delete set null,
  add constraint link_tem_documento check (meio = 'link' or documento_id is null);

create or replace function app.publico_abrir(p_hash text, p_tipo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l app.link_publico := app.link_valido(p_hash, p_tipo); v jsonb;
begin
  if l.id is null then return null; end if;
  select jsonb_build_object('consultorio', c.nome, 'profissional', coalesce(c.nome_profissional, c.nome), 'registro', c.registro_profissional,
      'paciente', coalesce(p.como_chamar, split_part(p.nome, ' ', 1)), 'usado', l.usado_em is not null) into v
    from app.consultorio c, app.paciente p where c.id = l.consultorio_id and p.id = l.paciente_id;
  if p_tipo in ('pre_consulta', 'pesquisa') then return v || case when l.usado_em is null then l.conteudo else '{}' end; end if;
  if p_tipo = 'documento' then
    return v || coalesce((select jsonb_build_object('titulo', d.titulo, 'texto', d.texto, 'codigo', d.codigo, 'aceito_em', d.aceito_em, 'aceito_nome', d.aceito_nome,
      'autorizacoes', d.autorizacoes, 'aceito_autorizacoes', d.aceito_autorizacoes) from app.documento d where d.id = l.alvo_id and d.estado = 'emitido'), '{}');
  end if;
  if p_tipo = 'pagamento' then
    return v || coalesce((select jsonb_build_object('descricao', x.descricao, 'valor', x.valor, 'vencimento', x.vencimento, 'pago', x.pago_em is not null, 'pix', c.regras -> 'pix') from app.lancamento x join app.consultorio c on c.id = x.consultorio_id where x.id = l.alvo_id and x.cancelado_em is null), '{}');
  end if;
  return v || coalesce((select jsonb_build_object('consulta', x.id, 'inicio', x.inicio, 'fim', x.fim, 'aberta', x.situacao in ('agendada', 'confirmada') and now() between x.inicio - interval '30 minutes' and x.fim + interval '1 hour') from app.consulta x where x.id = l.alvo_id), '{}');
end $$;

-- O aceite pelo link vale como a escolha mais nova: troca o que estava registrado para as mesmas autorizações, e o antigo fica no histórico.
drop function app.publico_aceitar(text, text);
create function app.publico_aceitar(p_hash text, p_nome text, p_autorizacoes text[] default '{}') returns boolean
language plpgsql security definer set search_path = '' as $$
declare l app.link_publico; d app.documento; v_menor boolean; v_escolha text[] := coalesce(p_autorizacoes, '{}');
begin
  select x.* into l from app.link_publico x where x.id = (app.link_valido(p_hash, 'documento')).id for update;
  if l.id is null or l.usado_em is not null or length(btrim(p_nome)) not between 5 and 120 then return false; end if;
  select x.* into d from app.documento x where x.id = l.alvo_id and x.estado = 'emitido' and x.aceito_em is null for update;
  if d.id is null or not v_escolha <@ coalesce(d.autorizacoes, '{}') then return false; end if;
  update app.documento set aceito_em = now(), aceito_nome = btrim(p_nome), aceito_autorizacoes = case when d.autorizacoes is not null then v_escolha end where id = d.id;
  if d.autorizacoes is not null then
    select p.nascimento > current_date - interval '16 years' into v_menor from app.paciente p where p.id = d.paciente_id;
    update app.termo_aceite set revogado_em = now() where paciente_id = d.paciente_id and consultorio_id = d.consultorio_id and tipo = any(d.autorizacoes) and revogado_em is null;
    insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, responsavel_nome, registrado_por, documento_id)
      select d.consultorio_id, d.paciente_id, t, '2026-12-unico', 'link', case when v_menor then btrim(p_nome) end, l.criado_por, d.id from (select distinct unnest(v_escolha) t) x;
  end if;
  update app.link_publico set usado_em = now() where id = l.id;
  return true;
end $$;
revoke execute on function app.publico_aceitar(text, text, text[]) from public;
grant execute on function app.publico_aceitar(text, text, text[]) to app_publico;

-- Anular o termo retira o que foi autorizado por ele.
create or replace function app.anular_documento(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir_funcao(array['nutricionista']);
  update app.documento set estado = 'anulado' where id = p_id and consultorio_id = app.consultorio_atual() and estado = 'emitido';
  if not found then raise exception 'nao_encontrado' using errcode = 'P0002'; end if;
  update app.termo_aceite set revogado_em = now() where documento_id = p_id and revogado_em is null;
end $$;
