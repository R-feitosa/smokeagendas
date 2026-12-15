-- 0025: estoque do grupo do Saulo, com baixa automática pelo uso em OS/vistoria. Rode com: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;

create temp table _resultado (teste text, ok boolean);
grant all on _resultado to anon, authenticated, service_role;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'saulo@ex.com',   '{}'),
  ('00000000-0000-0000-0000-0000000000a2', 'imoveis@ex.com', '{}'),
  ('00000000-0000-0000-0000-0000000000a3', 'outro@ex.com',   '{}');

set search_path = agenda, public;
set role service_role;
select habilitar_usuario('saulo@ex.com', 'Saulo') \g /dev/null
select habilitar_usuario('imoveis@ex.com', 'Feitosa Imóveis') \g /dev/null
select habilitar_usuario('outro@ex.com', 'Outro') \g /dev/null
reset role;
update perfis set agenda_de = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000a2';
-- a semente da migration roda antes dos perfis existirem no teste: habilita aqui
insert into estoque_habilitados (dono) values ('00000000-0000-0000-0000-0000000000a1');

-- vistoria aberta: unidade de locação que fica vaga abre a vistoria sozinha (0010)
update unidades set status = 'ocupado' where id = (select u.id from unidades u join predios p on p.id = u.predio_id where p.categoria = 'locacao' order by u.id limit 1);
update unidades set status = 'vago' where id = (select u.id from unidades u join predios p on p.id = u.predio_id where p.categoria = 'locacao' order by u.id limit 1);
create temp table _vist as select id from vistorias where status = 'em_andamento' limit 1;
grant select on _vist to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
insert into _resultado select 'Saulo tem estoque', estoque_dono() = '00000000-0000-0000-0000-0000000000a1';

insert into estoque_itens (nome, unidade, minimo, local) values ('  Lâmpada LED 9W ', 'un', 2, 'Depósito');
insert into estoque_itens (nome, unidade) values ('Cimento', 'saco');
insert into _resultado select 'item nasce com saldo zero e nome aparado',
  (select quantidade = 0 and nome = 'Lâmpada LED 9W' and dono = '00000000-0000-0000-0000-0000000000a1' from estoque_itens where nome like 'Lâmpada%');

do $$ begin
  insert into agenda.estoque_itens (nome) values ('lâmpada led 9w');
  insert into _resultado values ('não repete o mesmo nome', false);
exception when unique_violation then
  insert into _resultado values ('não repete o mesmo nome', true);
end $$;

do $$ begin
  update agenda.estoque_itens set quantidade = 50 where nome = 'Cimento';
  insert into _resultado values ('saldo não muda por UPDATE direto', false);
exception when insufficient_privilege then
  insert into _resultado values ('saldo não muda por UPDATE direto', true);
end $$;

insert into estoque_movimentos (item_id, tipo, quantidade, obs)
  select id, 'entrada', 10, 'Saldo inicial' from estoque_itens where nome like 'Lâmpada%';
insert into _resultado select 'entrada soma ao saldo',
  (select quantidade = 10 from estoque_itens where nome like 'Lâmpada%');
insert into _resultado select 'movimento guarda saldo e autor',
  (select saldo_apos = 10 and criado_por_nome = 'Saulo' and dono = '00000000-0000-0000-0000-0000000000a1' from estoque_movimentos);

-- OS aberta pela Feitosa Imóveis (mesmo grupo)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false) \g /dev/null
insert into _resultado select 'Feitosa Imóveis (grupo) vê o estoque', (select count(*) = 2 from estoque_itens);
insert into os_ordens (problema) values ('Lâmpada queimada');
insert into estoque_movimentos (item_id, tipo, quantidade, os_id)
  select i.id, 'uso', 3, o.id from estoque_itens i, os_ordens o where i.nome like 'Lâmpada%' and o.problema = 'Lâmpada queimada';
insert into _resultado select 'uso na OS baixa o saldo na hora',
  (select quantidade = 7 from estoque_itens where nome like 'Lâmpada%');

do $$ begin
  insert into agenda.estoque_movimentos (item_id, tipo, quantidade)
    select id, 'uso', 1 from agenda.estoque_itens where nome like 'Lâmpada%';
  insert into _resultado values ('uso exige OS ou vistoria', false);
exception when check_violation then
  insert into _resultado values ('uso exige OS ou vistoria', true);
end $$;

do $$ begin
  insert into agenda.estoque_movimentos (item_id, tipo, quantidade, os_id)
    select i.id, 'uso', 8, o.id from agenda.estoque_itens i, agenda.os_ordens o where i.nome like 'Lâmpada%' and o.problema = 'Lâmpada queimada';
  insert into _resultado values ('não deixa o saldo ficar negativo', false);
exception when check_violation then
  insert into _resultado values ('não deixa o saldo ficar negativo', (select quantidade = 7 from agenda.estoque_itens where nome like 'Lâmpada%'));
end $$;

-- uso numa vistoria
insert into estoque_movimentos (item_id, tipo, quantidade, vistoria_id)
  select i.id, 'uso', 0.5, (select id from _vist) from estoque_itens i where i.nome like 'Lâmpada%';
insert into _resultado select 'uso na vistoria baixa o saldo (aceita fração)',
  (select quantidade = 6.5 from estoque_itens where nome like 'Lâmpada%');
delete from estoque_movimentos where vistoria_id = (select id from _vist);
insert into _resultado select 'desfazer uso da vistoria devolve',
  (select quantidade = 7 from estoque_itens where nome like 'Lâmpada%');

-- desfazer o uso devolve
insert into estoque_movimentos (item_id, tipo, quantidade, os_id)
  select i.id, 'uso', 1, o.id from estoque_itens i, os_ordens o where i.nome like 'Lâmpada%' and o.problema = 'Lâmpada queimada';
delete from estoque_movimentos where tipo = 'uso' and quantidade = 1;
insert into _resultado select 'desfazer uso devolve ao estoque',
  (select quantidade = 7 from estoque_itens where nome like 'Lâmpada%');

do $$ begin
  delete from agenda.estoque_movimentos where tipo = 'entrada';
  insert into _resultado values ('entrada não se apaga',
    (select count(*) = 1 from agenda.estoque_movimentos where tipo = 'entrada'));
exception when check_violation then
  insert into _resultado values ('entrada não se apaga', true);
end $$;

-- ajuste de contagem (diferença com sinal)
insert into estoque_movimentos (item_id, tipo, quantidade, obs)
  select id, 'ajuste', -2, 'Contagem' from estoque_itens where nome like 'Lâmpada%';
insert into _resultado select 'ajuste aplica a diferença', (select quantidade = 5 from estoque_itens where nome like 'Lâmpada%');

-- OS fechada trava o uso (fecha pelo banco, como admin)
reset role;
update os_ordens set status = 'cancelada', motivo_cancelamento = 'teste' where problema = 'Lâmpada queimada';
set role authenticated;
do $$ begin
  insert into agenda.estoque_movimentos (item_id, tipo, quantidade, os_id)
    select i.id, 'uso', 1, o.id from agenda.estoque_itens i, agenda.os_ordens o where i.nome like 'Lâmpada%' and o.problema = 'Lâmpada queimada';
  insert into _resultado values ('OS fechada não aceita material', false);
exception when check_violation then
  insert into _resultado values ('OS fechada não aceita material', true);
end $$;
do $$ declare n int; begin
  delete from agenda.estoque_movimentos where tipo = 'uso';
  insert into _resultado values ('uso de OS fechada não se desfaz', false);
exception when check_violation then
  insert into _resultado values ('uso de OS fechada não se desfaz', (select quantidade = 5 from agenda.estoque_itens where nome like 'Lâmpada%'));
end $$;

-- tirar da lista
update estoque_itens set ativo = false where nome = 'Cimento';
do $$ begin
  insert into agenda.estoque_movimentos (item_id, tipo, quantidade) select id, 'entrada', 1 from agenda.estoque_itens where nome = 'Cimento';
  insert into _resultado values ('item tirado não recebe movimento', false);
exception when check_violation then
  insert into _resultado values ('item tirado não recebe movimento', true);
end $$;

-- ---------- Outro (fora do grupo) ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false) \g /dev/null
insert into _resultado select 'Outro não tem estoque', estoque_dono() is null;
insert into _resultado select 'Outro não vê itens nem movimentos',
  (select count(*) = 0 from estoque_itens) and (select count(*) = 0 from estoque_movimentos);
do $$ begin
  insert into agenda.estoque_itens (nome) values ('Item do Outro');
  insert into _resultado values ('Outro não cadastra item', false);
exception when not_null_violation or insufficient_privilege then
  insert into _resultado values ('Outro não cadastra item', true);
end $$;
reset role;
create temp table _lamp as select id from estoque_itens where nome like 'Lâmpada%';
grant select on _lamp to authenticated;
set role authenticated;
do $$ begin
  insert into agenda.estoque_movimentos (item_id, tipo, quantidade) select id, 'entrada', 100 from _lamp;
  insert into _resultado values ('Outro não lança no estoque do grupo', false);
exception when insufficient_privilege then
  insert into _resultado values ('Outro não lança no estoque do grupo', true);
end $$;
reset role;
insert into _resultado select 'saldo intacto depois das tentativas do Outro',
  (select quantidade = 5 from estoque_itens where nome like 'Lâmpada%');

select teste, ok from _resultado order by ok, teste;
do $$ declare f int; begin
  select count(*) into f from _resultado where not ok;
  if f > 0 then raise exception '% teste(s) falharam', f; end if;
end $$;
