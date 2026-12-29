-- Equipe: convite com nome, prazo de 7 dias e termo de sigilo aceito por quem entra.
alter table app.convite add column nome text check (length(btrim(nome)) between 2 and 120);
alter table app.convite alter column expira_em set default now() + interval '7 days';
grant select (nome) on app.convite to app_usuario;
alter table app.membro add column termo_versao text check (termo_versao ~ '^\d{4}-\d{2}$'), add column termo_em timestamptz;

drop function app.criar_convite(text, text, date, text);
create function app.criar_convite(p_email text, p_funcao text, p_termino date, p_hash text, p_nome text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.exigir_funcao(array['nutricionista']);
  if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'codigo_invalido' using errcode = '22023'; end if;
  if p_funcao = 'estagiaria' and (p_termino is null or p_termino <= current_date or p_termino > current_date + 730) then
    raise exception 'termino_invalido' using errcode = '22023';
  end if;
  update app.convite set cancelado_em = now()
   where consultorio_id = app.consultorio_atual() and email = lower(btrim(p_email))
     and usado_em is null and cancelado_em is null;
  insert into app.convite (consultorio_id, email, funcao, termino, codigo_hash, criado_por, nome)
    values (app.consultorio_atual(), lower(btrim(p_email)), p_funcao,
      case when p_funcao = 'estagiaria' then p_termino end, p_hash, app.usuario_atual(), nullif(btrim(p_nome), ''))
    returning id into v_id;
  return v_id;
end $$;

-- Sem aceitar o termo de sigilo, ninguém entra. A resposta para convite inválido continua sempre igual.
drop function app.aceitar_convite(text);
create function app.aceitar_convite(p_hash text, p_termo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v app.convite;
begin
  if p_termo is null or p_termo !~ '^\d{4}-\d{2}$' then raise exception 'falta_termo_sigilo' using errcode = '22023'; end if;
  select c.* into v from app.convite c
    join identidade.usuario u on u.id = app.usuario_atual()
      and lower(u.email) = c.email and u.email_verified and u.two_factor_enabled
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
revoke execute on function app.criar_convite(text, text, date, text, text), app.aceitar_convite(text, text) from public;
grant execute on function app.criar_convite(text, text, date, text, text), app.aceitar_convite(text, text) to app_usuario;
create index auditoria_por_pessoa on app.auditoria(consultorio_id, usuario_id, quando desc);

-- Lixeira: nota e arquivo deixam de sumir na hora. O que está nela some de todas as telas, menos da própria Lixeira.
alter table app.nota add column arquivado_em timestamptz;
create policy fora_da_lixeira on app.nota as restrictive for select to app_usuario
  using (arquivado_em is null or current_setting('app.lixeira', true) = 'sim');
create policy fora_da_lixeira on app.arquivo as restrictive for select to app_usuario
  using (arquivado_em is null or current_setting('app.lixeira', true) = 'sim');

-- O espaço do paciente lê por funções próprias: arquivo na lixeira também não abre lá.
create or replace function app.pac_arquivo(p_id uuid) returns table (chave text, mime text, nome text, tamanho int)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select f.chave, f.mime, f.nome, f.tamanho from app.arquivo f where f.id = p_id and f.consultorio_id = a.consultorio_id and f.arquivado_em is null
    and (exists (select 1 from app.registro_diario d where d.arquivo_id = f.id and d.paciente_id = a.paciente_id)
      or exists (select 1 from app.entrega e where e.paciente_id = a.paciente_id and e.retirado_em is null
        and (e.arquivo_id = f.id or e.conteudo -> 'folha' -> 'blocos' @> jsonb_build_array(jsonb_build_object('t', 'foto', 'arquivo', f.id::text)))));
end $$;
create or replace function app.pac_entregas(p_tipos text[]) returns table (id uuid, tipo text, titulo text, resumo text, criado_em timestamptz, dias jsonb, origem uuid, arquivo uuid, mime text)
language plpgsql stable security definer set search_path = '' as $$
declare a app.acesso_app := app.pac_ficha();
begin
  return query select e.id, e.tipo, e.titulo, e.resumo, e.criado_em, coalesce(e.conteudo -> 'dias', to_jsonb(l.dias)), e.origem_id, f.id, f.mime
    from app.entrega e left join app.plano l on e.tipo = 'plano' and l.id = e.origem_id left join app.arquivo f on f.id = e.arquivo_id and f.arquivado_em is null
   where e.paciente_id = a.paciente_id and e.retirado_em is null and e.tipo = any(p_tipos) order by e.criado_em desc limit 300;
end $$;

-- Medidas caseiras dos alimentos da TACO. Fonte: Guia alimentar para a população brasileira, Ministério da Saúde, 2006, Anexo C
-- (tabela de Sonia Tucunduva Philippi, FSP/USP, e PINHEIRO et al., 2005). Reprodução permitida com a fonte e sem fim comercial.
update app.alimento a set medidas = jsonb_build_array(jsonb_build_object('nome', m.medida, 'gramas', m.gramas))
  from (values
    ('Arroz, tipo 1, cozido', 'colher de sopa', 31.25),
    ('Arroz, integral, cozido', 'colher de sopa', 33),
    ('Batata, inglesa, cozida', 'unidade', 135),
    ('Batata, doce, cozida', 'colher de servir', 100),
    ('Mandioca, cozida', 'colher de sopa', 32),
    ('Cará, cozido', 'colher de sopa', 36),
    ('Polenta, pré-cozida', 'fatia', 95),
    ('Pão, trigo, francês', 'unidade', 50),
    ('Pão, trigo, forma, integral', 'fatia', 21.5),
    ('Pão, de queijo, assado', 'unidade', 58),
    ('Torrada, pão francês', 'fatia', 5.5),
    ('Biscoito, salgado, cream cracker', 'unidade', 6.5),
    ('Biscoito, doce, maisena', 'unidade', 5),
    ('Aveia, flocos, crua', 'colher de sopa', 15),
    ('Cereal matinal, milho', 'xícara de chá', 43),
    ('Farinha, de mandioca, torrada', 'colher de sopa', 16),
    ('Milho, verde, enlatado, drenado', 'colher de sopa', 20.3),
    ('Abóbora, cabotian, cozida', 'colher de sopa', 35),
    ('Abobrinha, italiana, cozida', 'colher de sopa', 27),
    ('Acelga, crua', 'colher de sopa', 10),
    ('Agrião, cru', 'ramo', 6),
    ('Alface, crespa, crua', 'folha', 8),
    ('Berinjela, cozida', 'colher de sopa', 30),
    ('Beterraba, cozida', 'fatia', 14.3),
    ('Beterraba, crua', 'colher de sopa', 21),
    ('Brócolis, cozido', 'colher de sopa', 13.3),
    ('Cenoura, cozida', 'fatia', 5),
    ('Cenoura, crua', 'colher de servir', 38),
    ('Chuchu, cozido', 'colher de sopa', 22.8),
    ('Couve-flor, cozida', 'ramo', 23),
    ('Couve, manteiga, refogada', 'colher de servir', 42),
    ('Pepino, cru', 'colher de sopa', 29),
    ('Pimentão, verde, cru', 'fatia', 7),
    ('Rabanete, cru', 'unidade', 30),
    ('Repolho, branco, cru', 'colher de sopa', 12),
    ('Repolho, roxo, cru', 'colher de sopa', 12),
    ('Rúcula, crua', 'ramo', 6),
    ('Tomate, com semente, cru', 'fatia', 20),
    ('Abacate, cru', 'colher de sopa', 30),
    ('Abacaxi, cru', 'fatia', 130),
    ('Acerola, crua', 'unidade', 7),
    ('Ameixa, crua', 'unidade', 35),
    ('Banana, prata, crua', 'unidade', 86),
    ('Caju, cru', 'unidade', 58.8),
    ('Caqui, chocolate, cru', 'unidade', 113),
    ('Carambola, crua', 'unidade', 110),
    ('Goiaba, vermelha, com casca, crua', 'unidade', 190),
    ('Jabuticaba, crua', 'unidade', 7),
    ('Kiwi, cru', 'unidade', 77),
    ('Laranja, pêra, crua', 'unidade', 137),
    ('Maçã, Fuji, com casca, crua', 'unidade', 130),
    ('Mamão, Formosa, cru', 'fatia', 160),
    ('Mamão, Papaia, cru', 'unidade', 283),
    ('Manga, Haden, crua', 'fatia', 22),
    ('Melancia, crua', 'fatia', 148),
    ('Melão, cru', 'fatia', 115),
    ('Mexerica, Rio, crua', 'unidade', 148),
    ('Morango, cru', 'unidade', 24),
    ('Pêra, Williams, crua', 'unidade', 133),
    ('Pêssego, Aurora, cru', 'unidade', 113),
    ('Uva, Itália, crua', 'unidade', 12.4),
    ('Feijão, carioca, cozido', 'concha', 86),
    ('Feijão, preto, cozido', 'concha', 80),
    ('Feijão, jalo, cozido', 'concha', 86),
    ('Feijão, rajado, cozido', 'concha', 86),
    ('Feijão, roxo, cozido', 'concha', 86),
    ('Lentilha, cozida', 'colher de sopa', 24),
    ('Iogurte, natural', 'copo de requeijão', 220),
    ('Iogurte, natural, desnatado', 'copo de requeijão', 220),
    ('Leite, de cabra', 'copo de requeijão', 182),
    ('Leite, de vaca, integral, pó', 'colher de sopa', 13),
    ('Leite, de vaca, desnatado, pó', 'colher de sopa', 11.5),
    ('Queijo, minas, frescal', 'fatia', 40),
    ('Queijo, mozarela', 'fatia', 15),
    ('Queijo, prato', 'fatia', 20),
    ('Queijo, parmesão', 'colher de sopa', 10),
    ('Queijo, ricota', 'fatia', 50),
    ('Queijo, requeijão, cremoso', 'colher de sopa', 30),
    ('Carne, bovina, contra-filé, sem gordura, grelhado', 'bife', 64),
    ('Carne, bovina, patinho, sem gordura, grelhado', 'bife', 64),
    ('Carne, bovina, acém, moído, cozido', 'colher de sopa', 18),
    ('Carne, bovina, fígado, grelhado', 'bife', 100),
    ('Carne, bovina, seca, cozida', 'pedaço', 20),
    ('Frango, peito, sem pele, grelhado', 'filé', 100),
    ('Frango, sobrecoxa, sem pele, assada', 'unidade', 100),
    ('Merluza, filé, assado', 'filé', 100),
    ('Ovo, de galinha, inteiro, cozido/10minutos', 'unidade', 45),
    ('Sardinha, conserva em óleo', 'unidade', 41.5),
    ('Atum, conserva em óleo', 'colher de sopa', 45),
    ('Peru, congelado, assado', 'fatia', 48),
    ('Azeite, de oliva, extra virgem', 'colher de sopa', 7.6),
    ('Azeite, de dendê', 'colher de sopa', 12.3),
    ('Óleo, de canola', 'colher de sopa', 8),
    ('Óleo, de girassol', 'colher de sopa', 8),
    ('Óleo, de milho', 'colher de sopa', 8),
    ('Óleo, de soja', 'colher de sopa', 8),
    ('Manteiga, com sal', 'colher de sopa', 19.6),
    ('Açúcar, cristal', 'colher de sopa', 28),
    ('Açúcar, refinado', 'colher de sopa', 28),
    ('Açúcar, mascavo', 'colher de sopa', 25),
    ('Mel, de abelha', 'colher de sopa', 15),
    ('Melado', 'colher de sopa', 16),
    ('Doce, de leite, cremoso', 'colher de sopa', 40),
    ('Goiaba, doce em pasta', 'fatia', 90)
  ) as m(nome, medida, gramas) where a.consultorio_id is null and a.fonte = 'TACO' and a.nome = m.nome;
