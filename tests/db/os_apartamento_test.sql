-- Testes da 0016: OS ligada ao apartamento. Rode com: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;

create temp table _resultado (teste text, ok boolean);
grant all on _resultado to anon, authenticated, service_role;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'saulo@ex.com');
set search_path = agenda, public;
set role service_role;
select habilitar_usuario('saulo@ex.com', 'Saulo') \g /dev/null
reset role;

-- um prédio de teste com uma unidade e uma casa de temporada
insert into predios (nome, tipo_unidade, ordem) values ('Teste OS', 'apartamento', 999);
insert into unidades (predio_id, numero) select id, '302' from predios where nome = 'Teste OS';
insert into predios (nome, tipo_unidade, categoria, ordem) values ('Casa Teste', 'imovel', 'temporada', 999);
insert into unidades (predio_id, numero) select id, '1' from predios where nome = 'Casa Teste';

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null

insert into os_ordens (tecnico, problema, unidade_id, unidade_rotulo)
select 'Toyota', 'Vazamento na pia', u.id, 'FORJADO' from unidades u join predios p on p.id = u.predio_id
where p.nome = 'Teste OS' and u.numero = '302';
insert into _resultado select 'rótulo do apartamento gravado pelo banco (ignora o enviado)',
  (select unidade_rotulo = 'Teste OS · Apto 302' from os_ordens where problema = 'Vazamento na pia');

insert into os_ordens (problema) values ('Sem imóvel');
insert into _resultado select 'OS sem apartamento continua permitida',
  (select unidade_id is null and unidade_rotulo is null from os_ordens where problema = 'Sem imóvel');

update os_ordens set unidade_id = (select u.id from unidades u join predios p on p.id = u.predio_id where p.nome = 'Casa Teste')
where problema = 'Sem imóvel';
insert into _resultado select 'vincular depois: casa de temporada usa o nome da casa',
  (select unidade_rotulo = 'Casa Teste' from os_ordens where problema = 'Sem imóvel');

update os_ordens set problema = 'Sem imóvel (editado)' where problema = 'Sem imóvel';
insert into _resultado select 'editar outro campo não mexe no rótulo',
  (select unidade_rotulo = 'Casa Teste' from os_ordens where problema = 'Sem imóvel (editado)');

update os_ordens set unidade_id = null, predio_id = null where problema = 'Sem imóvel (editado)';
insert into _resultado select 'desvincular (apartamento e prédio) limpa o rótulo',
  (select unidade_rotulo is null from os_ordens where problema = 'Sem imóvel (editado)');

-- fecha a OS do apto 302 (fotos antes e depois) e tenta trocar o apartamento
insert into os_fotos (os_id, momento, caminho) select id, 'antes', user_id || '/' || id || '/antes/1.jpg' from os_ordens where problema = 'Vazamento na pia';
insert into os_fotos (os_id, momento, caminho) select id, 'depois', user_id || '/' || id || '/depois/1.jpg' from os_ordens where problema = 'Vazamento na pia';
update os_ordens set status = 'concluida', teve_gasto = false where problema = 'Vazamento na pia';
do $$ begin
  update agenda.os_ordens set unidade_id = null where problema = 'Vazamento na pia';
  insert into _resultado values ('OS no Arquivo não troca de apartamento', false);
exception when check_violation then
  insert into _resultado values ('OS no Arquivo não troca de apartamento', true);
end $$;

insert into _resultado select 'histórico registra o vínculo como edição',
  (select count(*) >= 1 from os_historico h join os_ordens o on o.id = h.os_id
   where o.problema = 'Sem imóvel (editado)' and h.acao = 'edicao');
reset role;

-- renomear o prédio não muda o registro da OS arquivada
update predios set nome = 'Teste OS Renomeado' where nome = 'Teste OS';
insert into _resultado select 'renomear o prédio preserva o rótulo do registro',
  (select unidade_rotulo = 'Teste OS · Apto 302' from os_ordens where problema = 'Vazamento na pia');

-- apagar unidade com OS registrada é recusado (protege o Arquivo)
do $$ begin
  delete from agenda.unidades u using agenda.predios p where p.id = u.predio_id and p.nome = 'Teste OS Renomeado';
  insert into _resultado values ('unidade com OS registrada não pode ser apagada', false);
exception when foreign_key_violation then
  insert into _resultado values ('unidade com OS registrada não pode ser apagada', true);
end $$;

-- ---------- 0020: OS do prédio todo ----------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
insert into os_ordens (problema, predio_id) select 'Portão da garagem', id from predios where nome = 'Teste OS Renomeado';
insert into _resultado select 'OS do prédio todo: rótulo "Prédio · prédio todo" e sem unidade',
  (select unidade_id is null and unidade_rotulo = 'Teste OS Renomeado · prédio todo' from os_ordens where problema = 'Portão da garagem');
insert into _resultado select 'OS de apartamento ganha o prédio preenchido pelo banco',
  (select o.predio_id = u.predio_id from os_ordens o join unidades u on u.id = o.unidade_id where o.problema = 'Vazamento na pia');
-- trocar de prédio todo para um apartamento: prédio e rótulo seguem a unidade
update os_ordens set unidade_id = (select u.id from unidades u join predios p on p.id = u.predio_id where p.nome = 'Casa Teste')
where problema = 'Portão da garagem';
insert into _resultado select 'trocar para apartamento: prédio e rótulo acompanham',
  (select unidade_rotulo = 'Casa Teste' and predio_id = (select id from predios where nome = 'Casa Teste') from os_ordens where problema = 'Portão da garagem');
-- voltar para o prédio todo
update os_ordens set unidade_id = null, predio_id = (select id from predios where nome = 'Teste OS Renomeado') where problema = 'Portão da garagem';
insert into _resultado select 'voltar para prédio todo funciona',
  (select unidade_id is null and unidade_rotulo = 'Teste OS Renomeado · prédio todo' from os_ordens where problema = 'Portão da garagem');
reset role;
do $$ begin
  delete from agenda.predios where nome = 'Teste OS Renomeado';
  insert into _resultado values ('prédio com OS registrada não pode ser apagado', false);
exception when foreign_key_violation then
  insert into _resultado values ('prédio com OS registrada não pode ser apagado', true);
end $$;

insert into _resultado select 'gatilho do rótulo sem EXECUTE para authenticated',
  not has_function_privilege('authenticated', 'agenda.os_carimbar_unidade()', 'execute');

\echo
select case when ok then 'PASSOU' else 'FALHOU' end as resultado, teste from _resultado;
do $$ begin
  if exists (select 1 from _resultado where not ok) then
    raise exception 'há testes falhando';
  end if;
end $$;
