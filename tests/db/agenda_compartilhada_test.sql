-- 0021: agenda compartilhada entre logins. Rode com: npm run test:db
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

-- compromissos: um do Saulo vencendo agora, uma série semanal do Saulo, um do Outro vencendo agora
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
insert into eventos (titulo, inicio, lembrar_min_antes) values ('Reunião do Saulo', now() + interval '5 minutes', 10);
insert into eventos (titulo, inicio, lembrar_min_antes, recorrencia) values ('Revisão semanal', now() + interval '2 days', 10, 'semanal');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false) \g /dev/null
insert into eventos (titulo, inicio, lembrar_min_antes) values ('Do Outro', now() + interval '5 minutes', 10);

-- antes de ligar: Feitosa Imóveis não vê nada do Saulo
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false) \g /dev/null
insert into _resultado select 'sem ligação: agendas separadas', (select count(*) = 0 from eventos);

-- a própria pessoa não consegue se ligar à agenda de outra
do $$ begin
  update agenda.perfis set agenda_de = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000a2';
  insert into _resultado values ('app não muda agenda_de', false);
exception when insufficient_privilege then
  insert into _resultado values ('app não muda agenda_de', true);
end $$;
reset role;

-- ligação feita pelo banco (admin)
update perfis set agenda_de = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000a2';

-- cadeia proibida: o Outro não pode apontar para quem já divide a agenda de alguém
do $$ begin
  update agenda.perfis set agenda_de = '00000000-0000-0000-0000-0000000000a2' where id = '00000000-0000-0000-0000-0000000000a3';
  insert into _resultado values ('sem cadeia de agendas', false);
exception when check_violation then
  insert into _resultado values ('sem cadeia de agendas', true);
end $$;
-- e o dono de um grupo não pode virar membro de outro
do $$ begin
  update agenda.perfis set agenda_de = '00000000-0000-0000-0000-0000000000a3' where id = '00000000-0000-0000-0000-0000000000a1';
  insert into _resultado values ('dono não vira membro', false);
exception when check_violation then
  insert into _resultado values ('dono não vira membro', true);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false) \g /dev/null
insert into _resultado select 'Feitosa Imóveis vê a agenda do Saulo (e não a do Outro)',
  (select count(*) >= 2 from eventos) and not exists (select 1 from eventos where user_id <> '00000000-0000-0000-0000-0000000000a1');
insert into _resultado select 'perfil continua privado (só o próprio)', (select count(*) = 1 from perfis);
insert into eventos (titulo, inicio) values ('Criado pela Feitosa Imóveis', now() + interval '1 day');
insert into _resultado select 'quem cria continua sendo o dono do registro',
  (select user_id = '00000000-0000-0000-0000-0000000000a2' from eventos where titulo = 'Criado pela Feitosa Imóveis');
update eventos set inicio = now() + interval '7 minutes' where titulo = 'Reunião do Saulo';
insert into _resultado select 'Feitosa Imóveis edita compromisso do Saulo',
  (select inicio > now() + interval '6 minutes' from eventos where titulo = 'Reunião do Saulo');
do $$ begin
  insert into agenda.eventos (user_id, titulo, inicio) values ('00000000-0000-0000-0000-0000000000a1', 'em nome do Saulo', now());
  insert into _resultado values ('não cria em nome de outro', false);
exception when insufficient_privilege then
  insert into _resultado values ('não cria em nome de outro', true);
end $$;
insert into _resultado select 'projeção: vê as repetições da série do Saulo',
  (select count(*) >= 2 from projetar_ocorrencias(now(), now() + interval '30 days') where titulo = 'Revisão semanal');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
insert into _resultado select 'Saulo vê o que a Feitosa Imóveis criou',
  exists (select 1 from eventos where titulo = 'Criado pela Feitosa Imóveis');
update eventos set status = 'concluido' where titulo = 'Criado pela Feitosa Imóveis';
insert into _resultado select 'Saulo conclui compromisso criado pela Feitosa Imóveis',
  (select status = 'concluido' from eventos where titulo = 'Criado pela Feitosa Imóveis');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false) \g /dev/null
insert into _resultado select 'o Outro segue só com a própria agenda', (select count(*) = 1 from eventos);
do $$ declare n int; begin
  update agenda.eventos set titulo = 'invadido' where titulo = 'Reunião do Saulo';
  get diagnostics n = row_count;
  insert into _resultado values ('o Outro não edita a agenda do Saulo', n = 0);
end $$;
reset role;

-- aviso: força o horário dos dois vencidos e reivindica
update eventos set inicio = now() + interval '5 minutes' where titulo = 'Reunião do Saulo';
set role service_role;
create temp table _lote as select * from agenda.reivindicar_lembretes(50);
reset role;
insert into _resultado select 'aviso do Saulo sai para os 2 logins do grupo',
  (select array_agg(user_id::text order by user_id) from _lote where titulo = 'Reunião do Saulo')
    = array['00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2'];
insert into _resultado select 'aviso do Outro sai só para ele',
  (select array_agg(user_id::text) from _lote where titulo = 'Do Outro') = array['00000000-0000-0000-0000-0000000000a3'];
insert into _resultado select 'compromisso marcado uma vez só (sem aviso duplicado no próximo minuto)',
  (select lembretes_enviados = 1 from eventos where titulo = 'Reunião do Saulo');
set role service_role;
insert into _resultado select 'nada a reenviar logo em seguida', (select count(*) = 0 from agenda.reivindicar_lembretes(50) where titulo = 'Reunião do Saulo');
reset role;

-- desligar: volta a ser separado
update perfis set agenda_de = null where id = '00000000-0000-0000-0000-0000000000a2';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false) \g /dev/null
insert into _resultado select 'desligada: Feitosa Imóveis só vê o que criou',
  (select count(*) = 1 from eventos) and exists (select 1 from eventos where titulo = 'Criado pela Feitosa Imóveis');
reset role;

select teste, ok from _resultado order by ok, teste;
do $$ declare f int; begin
  select count(*) into f from _resultado where not ok;
  if f > 0 then raise exception '% teste(s) falharam', f; end if;
end $$;
