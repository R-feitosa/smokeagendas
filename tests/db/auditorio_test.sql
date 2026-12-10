-- Testes dos eventos do auditório (0023). Rode com: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;
create temp table _resultado (teste text, ok boolean);
grant all on _resultado to anon, authenticated, service_role;
set search_path = agenda, public;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@ex.com'),
  ('00000000-0000-0000-0000-00000000000b', 'bia@ex.com');
select habilitar_usuario('ana@ex.com', 'Ana') \g /dev/null
select habilitar_usuario('bia@ex.com', 'Bia') \g /dev/null

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null
insert into eventos (titulo, inicio) values ('reunião comum', now() + interval '2 days');
insert into eventos (titulo, inicio, tipo) values ('palestra', now() + interval '3 days', 'auditorio');
insert into eventos (titulo, inicio, tipo, recorrencia) values ('treinamento semanal', now() + interval '1 day', 'auditorio', 'semanal');

insert into _resultado select 'sem tipo = compromisso (o que já existe não muda)',
  (select tipo from eventos where titulo = 'reunião comum') = 'compromisso';
insert into _resultado select 'evento do auditório gravado como auditorio',
  (select tipo from eventos where titulo = 'palestra') = 'auditorio';

do $$ begin
  insert into agenda.eventos (titulo, inicio, tipo) values ('x', now() + interval '1 day', 'festa');
  insert into _resultado values ('tipo inválido é recusado', false);
exception when check_violation then
  insert into _resultado values ('tipo inválido é recusado', true);
end $$;

-- repetição gravada (horizonte de 7 dias) e projetada herdam o tipo
insert into _resultado select 'repetições gravadas herdam auditorio',
  (select count(*) >= 1 and bool_and(tipo = 'auditorio') from eventos
    where serie_id = (select serie_id from eventos where titulo = 'treinamento semanal' and ocorrencia_n = 0)
      and ocorrencia_n > 0);
insert into _resultado select 'projeção do calendário devolve o tipo',
  (select count(*) >= 1 and bool_and(tipo = 'auditorio')
     from projetar_ocorrencias(now(), now() + interval '50 days') where titulo = 'treinamento semanal');

-- trocar o tipo depois (corrigir o que a IA entendeu)
update eventos set tipo = 'compromisso' where titulo = 'palestra';
insert into _resultado select 'tipo pode ser corrigido na edição',
  (select tipo from eventos where titulo = 'palestra') = 'compromisso';
update eventos set tipo = 'auditorio' where titulo = 'palestra';

-- outra pessoa fora do grupo não vê
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
insert into _resultado select 'fora do grupo não vê os eventos do auditório',
  (select count(*) from eventos where tipo = 'auditorio') = 0;
reset role;

-- no mesmo grupo (0021) vê
update perfis set agenda_de = '00000000-0000-0000-0000-00000000000a' where id = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
insert into _resultado select 'no mesmo grupo vê os eventos do auditório',
  (select count(*) from eventos where tipo = 'auditorio') >= 2;
reset role;

\echo
select case when ok then 'PASSOU' else 'FALHOU' end as resultado, teste from _resultado;
do $$ begin
  if exists (select 1 from _resultado where not ok) then raise exception 'há testes falhando'; end if;
end $$;
