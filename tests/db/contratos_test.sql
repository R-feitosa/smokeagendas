-- 0023: moldes e contratos. Rode com: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;

create temp table _resultado (teste text, ok boolean);
grant all on _resultado to anon, authenticated, service_role;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'saulo@ex.com',   '{}'),
  ('00000000-0000-0000-0000-0000000000a2', 'imoveis@ex.com', '{}'),
  ('00000000-0000-0000-0000-0000000000a3', 'outro@ex.com',   '{}'),
  ('00000000-0000-0000-0000-0000000000a4', 'semperfil@ex.com', '{}');

set search_path = agenda, public;
set role service_role;
select habilitar_usuario('saulo@ex.com', 'Saulo') \g /dev/null
select habilitar_usuario('imoveis@ex.com', 'Feitosa Imóveis') \g /dev/null
select habilitar_usuario('outro@ex.com', 'Outro') \g /dev/null
-- molde carregado pelo banco (o app não escreve moldes)
insert into contrato_modelos (chave, nome, campos, corpo) values
  ('teste', 'Molde de teste', '[{"chave":"nome","rotulo":"Nome","tipo":"texto"}]', '[{"t":"p","texto":"Olá {{nome}}"}]');
insert into contrato_modelos (chave, nome, ativo) values ('velho', 'Molde desativado', false);
reset role;
update perfis set agenda_de = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000a2';

set role authenticated;
-- ---------- Saulo ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
insert into _resultado select 'habilitado vê só os moldes ativos', (select count(*) = 1 from contrato_modelos);
do $$ begin
  insert into agenda.contrato_modelos (chave, nome) values ('hack', 'x');
  insert into _resultado values ('app não cria molde', false);
exception when insufficient_privilege then insert into _resultado values ('app não cria molde', true);
end $$;
insert into contratos (modelo_id, modelo, titulo, valores)
  select id, jsonb_build_object('nome', nome, 'campos', campos, 'corpo', corpo), 'Teste - Fulano', '{"nome":"Fulano"}'
    from contrato_modelos where chave = 'teste';
insert into _resultado select 'contrato gravado com nome de quem fez',
  (select criado_por_nome = 'Saulo' and user_id = '00000000-0000-0000-0000-0000000000a1' from contratos);
do $$ begin
  insert into agenda.contratos (user_id, modelo, titulo) values ('00000000-0000-0000-0000-0000000000a3', '{}', 'em nome de outro');
  insert into _resultado values ('não cria contrato em nome de outro', false);
exception when insufficient_privilege then insert into _resultado values ('não cria contrato em nome de outro', true);
end $$;
do $$ begin
  update agenda.contratos set modelo = '{"forjado":true}';
  insert into _resultado values ('cópia do molde não se altera', false);
exception when insufficient_privilege then insert into _resultado values ('cópia do molde não se altera', true);
end $$;

-- ---------- Feitosa Imóveis (mesmo grupo) ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false) \g /dev/null
insert into _resultado select 'grupo vê o contrato do Saulo', (select count(*) = 1 from contratos);
update contratos set enviado_em = now(), valores = '{"nome":"Fulano da Silva"}';
insert into _resultado select 'grupo marca enviado e corrige dados',
  (select enviado_em is not null and valores->>'nome' = 'Fulano da Silva' and atualizado_em >= criado_em from contratos);

-- ---------- Outro (fora do grupo) ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false) \g /dev/null
insert into _resultado select 'fora do grupo não vê dados pessoais do contrato', (select count(*) = 0 from contratos);
insert into _resultado select 'fora do grupo usa os moldes', (select count(*) = 1 from contrato_modelos);
do $$ declare n int; begin
  delete from agenda.contratos; get diagnostics n = row_count;
  insert into _resultado values ('fora do grupo não exclui', n = 0);
end $$;

-- ---------- login sem perfil na agenda ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', false) \g /dev/null
insert into _resultado select 'sem perfil não lê moldes', (select count(*) = 0 from contrato_modelos);
do $$ begin
  insert into agenda.contratos (modelo, titulo) values ('{}', 'x');
  insert into _resultado values ('sem perfil não cria contrato', false);
exception when insufficient_privilege or foreign_key_violation then insert into _resultado values ('sem perfil não cria contrato', true);
end $$;

-- ---------- Saulo exclui ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
delete from contratos;
insert into _resultado select 'quem fez exclui', (select count(*) = 0 from contratos);
insert into _resultado select 'prédio tem endereço e nome do documento',
  (select count(*) = 2 from information_schema.columns where table_schema = 'agenda' and table_name = 'predios' and column_name in ('endereco', 'nome_documento'));
reset role;

select teste, ok from _resultado order by ok, teste;
do $$ declare f int; begin
  select count(*) into f from _resultado where not ok;
  if f > 0 then raise exception '% teste(s) falharam', f; end if;
end $$;
