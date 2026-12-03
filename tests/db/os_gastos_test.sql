-- Testes da 0017: gastos informados ao fechar a OS. Rode com: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;

create temp table _resultado (teste text, ok boolean);
grant all on _resultado to anon, authenticated, service_role;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'saulo@ex.com');
set search_path = agenda, public;
set role service_role;
select habilitar_usuario('saulo@ex.com', 'Saulo') \g /dev/null
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null

-- duas OS prontas para fechar (foto antes + depois)
insert into os_ordens (tecnico, problema) values ('Saulo', 'Pia'), ('Toyota', 'Lâmpada');
insert into os_fotos (os_id, momento, caminho) select id, m, user_id || '/' || id || '/' || m || '/1.jpg'
  from os_ordens, unnest(array['antes', 'depois']) m;

do $$ begin
  update agenda.os_ordens set status = 'concluida' where problema = 'Pia';
  insert into _resultado values ('não fecha sem responder se teve gasto', false);
exception when check_violation then
  insert into _resultado values ('não fecha sem responder se teve gasto', true);
end $$;

do $$ begin
  update agenda.os_ordens set status = 'concluida', teve_gasto = true where problema = 'Pia';
  insert into _resultado values ('"Sim" sem itens não fecha', false);
exception when check_violation then
  insert into _resultado values ('"Sim" sem itens não fecha', true);
end $$;

do $$ begin
  update agenda.os_ordens set gastos = '[{"descricao":"Sifão","valor":0}]' where problema = 'Pia';
  insert into _resultado values ('gasto com valor zero recusado', false);
exception when check_violation then
  insert into _resultado values ('gasto com valor zero recusado', true);
end $$;

do $$ begin
  update agenda.os_ordens set gastos = '[{"descricao":"","valor":10}]' where problema = 'Pia';
  insert into _resultado values ('gasto sem descrição recusado', false);
exception when check_violation then
  insert into _resultado values ('gasto sem descrição recusado', true);
end $$;

do $$ begin
  update agenda.os_ordens set teve_gasto = false, gastos = '[{"descricao":"Sifão","valor":10}]' where problema = 'Pia';
  insert into _resultado values ('"Não" com itens é recusado', false);
exception when check_violation then
  insert into _resultado values ('"Não" com itens é recusado', true);
end $$;

do $$ begin
  update agenda.os_ordens set gasto_total = 1 where problema = 'Pia';
  insert into _resultado values ('total não pode ser informado pelo app', false);
exception when generated_always then
  insert into _resultado values ('total não pode ser informado pelo app', true);
end $$;

update os_ordens set status = 'concluida', teve_gasto = true,
  gastos = '[{"descricao":"Sifão","valor":35.9},{"descricao":"Mão de obra","valor":80}]'
where problema = 'Pia';
insert into _resultado select 'fecha com gastos; total calculado pelo banco (115,90)',
  (select status = 'concluida' and gasto_total = 115.90 from os_ordens where problema = 'Pia');

update os_ordens set status = 'concluida', teve_gasto = false where problema = 'Lâmpada';
insert into _resultado select 'fecha com "não teve gasto"; total zero',
  (select status = 'concluida' and gasto_total = 0 from os_ordens where problema = 'Lâmpada');

do $$ begin
  update agenda.os_ordens set gastos = '[{"descricao":"Sifão","valor":1}]' where problema = 'Pia';
  insert into _resultado values ('gastos travados no Arquivo', false);
exception when check_violation then
  insert into _resultado values ('gastos travados no Arquivo', true);
end $$;
reset role;

insert into _resultado select 'gatilho de gastos sem EXECUTE para authenticated',
  not has_function_privilege('authenticated', 'agenda.os_validar_gasto()', 'execute');

\echo
select case when ok then 'PASSOU' else 'FALHOU' end as resultado, teste from _resultado;
do $$ begin
  if exists (select 1 from _resultado where not ok) then
    raise exception 'há testes falhando';
  end if;
end $$;
