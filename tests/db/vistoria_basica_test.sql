-- Testes da 0018: fotos nas vistorias + vistoria básica aberta à mão. Rode com: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;
create temp table _resultado (teste text, ok boolean);
grant all on _resultado to anon, authenticated, service_role;
set search_path = agenda, public;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'saulo@ex.com'),
  ('00000000-0000-0000-0000-00000000000c', 'ops@ex.com');  -- login do rf-ops, sem agenda
select habilitar_usuario('saulo@ex.com', 'Saulo') \g /dev/null

create temp table _u as
select
  (select u.id from unidades u join predios p on p.id = u.predio_id where p.nome = 'Feitosa 2' and u.numero = '101') as f2_101,
  (select u.id from unidades u join predios p on p.id = u.predio_id where p.nome = 'Feitosa 2' and u.numero = '304') as f2_304,
  (select u.id from unidades u join predios p on p.id = u.predio_id where p.nome = 'Casa da Serra') as casa;
grant select on _u to authenticated;
create temp table _v (nome text primary key, id uuid);
grant all on _v to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null

-- ---------- vistoria básica aberta à mão ----------
-- 101 está OCUPADA: a básica pode ser aberta (o checklist só abre em vaga)
insert into vistorias (unidade_id, modelo, tipo) values ((select f2_101 from _u), 'basica_v1', 'entrada');
insert into _v select 'basica', id from vistorias where unidade_id = (select f2_101 from _u) and modelo = 'basica_v1';
insert into _resultado select 'básica aberta à mão em unidade ocupada (tipo entrada, status aberta)',
  (select modelo = 'basica_v1' and tipo = 'entrada' and status = 'aberta' from vistorias where id = (select id from _v where nome = 'basica'));

do $$ begin
  insert into agenda.vistorias (unidade_id) values ((select f2_101 from _u));
  insert into _resultado values ('checklist à mão continua só em unidade vaga', false);
exception when insufficient_privilege then
  insert into _resultado values ('checklist à mão continua só em unidade vaga', true);
end $$;

do $$ begin
  update agenda.vistorias set status = 'em_andamento' where id = (select id from _v where nome = 'basica');
  insert into _resultado values ('básica não vira checklist em andamento', false);
exception when check_violation then
  insert into _resultado values ('básica não vira checklist em andamento', true);
end $$;

-- vagar com a básica aberta: o checklist automático abre mesmo assim
update unidades set status = 'vago' where id = (select f2_101 from _u);
insert into _resultado select 'vagar com básica aberta: checklist automático também abre',
  (select count(*) = 2 and count(*) filter (where modelo = 'saida_v1' and tipo = 'saida' and status = 'em_andamento') = 1
     from vistorias where unidade_id = (select f2_101 from _u) and status <> 'concluida');

-- voltar a ocupar: some só o checklist em branco; a básica fica
update unidades set status = 'ocupado' where id = (select f2_101 from _u);
insert into _resultado select 'voltar a ocupar não apaga a básica',
  (select count(*) = 1 and bool_and(modelo = 'basica_v1') from vistorias where unidade_id = (select f2_101 from _u));

-- checklist não troca de tipo
update unidades set status = 'vago' where id = (select f2_101 from _u);
insert into _v select 'checklist', id from vistorias where unidade_id = (select f2_101 from _u) and modelo = 'saida_v1';
update vistorias set tipo = 'entrada' where id = (select id from _v where nome = 'checklist');
insert into _resultado select 'checklist continua com tipo saída',
  (select tipo = 'saida' from vistorias where id = (select id from _v where nome = 'checklist'));

-- ---------- concluir a básica ----------
do $$ begin
  update agenda.vistorias set status = 'concluida' where id = (select id from _v where nome = 'basica');
  insert into _resultado values ('básica não conclui sem estado geral', false);
exception when check_violation then
  insert into _resultado values ('básica não conclui sem estado geral', true);
end $$;

do $$ begin
  update agenda.vistorias set status = 'concluida', estado_geral = 'bom' where id = (select id from _v where nome = 'basica');
  insert into _resultado values ('básica não conclui sem foto', false);
exception when check_violation then
  insert into _resultado values ('básica não conclui sem foto', true);
end $$;

-- ---------- fotos ----------
do $$ begin
  insert into agenda.vistoria_fotos (vistoria_id, caminho)
  values ((select id from _v where nome = 'basica'), 'outra-pasta/1.jpg');
  insert into _resultado values ('foto fora da pasta da vistoria recusada', false);
exception when check_violation then
  insert into _resultado values ('foto fora da pasta da vistoria recusada', true);
end $$;

insert into vistoria_fotos (vistoria_id, caminho, legenda, autor_id)
select id, id || '/sala.jpg', 'Sala', '00000000-0000-0000-0000-00000000000c' from _v where nome = 'basica';
insert into _resultado select 'foto incluída; autor carimbado pelo banco (ignora o enviado)',
  (select autor_id = '00000000-0000-0000-0000-00000000000a' and autor_nome = 'Saulo' from vistoria_fotos where legenda = 'Sala');

insert into vistoria_fotos (vistoria_id, caminho, legenda)
select id, id || '/quarto.jpg', 'Quarto' from _v where nome = 'checklist';
insert into _resultado select 'foto também no checklist de saída',
  (select count(*) = 1 from vistoria_fotos where vistoria_id = (select id from _v where nome = 'checklist'));

update vistoria_fotos set legenda = 'Sala (parede norte)' where legenda = 'Sala';
insert into _resultado select 'legenda pode ser editada', (select count(*) = 1 from vistoria_fotos where legenda = 'Sala (parede norte)');

-- storage
insert into storage.objects (bucket_id, name) select 'agenda-vistoria-fotos', id || '/sala.jpg' from _v where nome = 'basica';
insert into _resultado select 'storage: habilitado envia foto na vistoria em andamento',
  (select count(*) = 1 from storage.objects where bucket_id = 'agenda-vistoria-fotos');

-- concluir
update vistorias set status = 'concluida', estado_geral = 'bom', pendencias = 'Sem avarias.' where id = (select id from _v where nome = 'basica');
insert into _resultado select 'básica conclui com estado geral + foto; vistoriador carimbado',
  (select status = 'concluida' and vistoriador_nome = 'Saulo' from vistorias where id = (select id from _v where nome = 'basica'));

do $$ begin
  insert into agenda.vistoria_fotos (vistoria_id, caminho)
  select id, id || '/depois.jpg' from _v where nome = 'basica';
  insert into _resultado values ('vistoria concluída não recebe foto', false);
exception when check_violation then
  insert into _resultado values ('vistoria concluída não recebe foto', true);
end $$;

do $$ begin
  delete from agenda.vistoria_fotos where legenda = 'Sala (parede norte)';
  insert into _resultado values ('vistoria concluída não perde foto', false);
exception when check_violation then
  insert into _resultado values ('vistoria concluída não perde foto', true);
end $$;

do $$ begin
  insert into storage.objects (bucket_id, name) select 'agenda-vistoria-fotos', id || '/x.jpg' from _v where nome = 'basica';
  insert into _resultado values ('storage: não envia em vistoria concluída', false);
exception when insufficient_privilege then
  insert into _resultado values ('storage: não envia em vistoria concluída', true);
end $$;

-- ---------- quem não está habilitado ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \g /dev/null
insert into _resultado select 'não habilitado não vê fotos nem arquivos',
  (select count(*) = 0 from vistoria_fotos) and (select count(*) = 0 from storage.objects);
do $$ begin
  insert into agenda.vistorias (unidade_id, modelo) values ((select f2_304 from _u), 'basica_v1');
  insert into _resultado values ('não habilitado não abre vistoria básica', false);
exception when insufficient_privilege then
  insert into _resultado values ('não habilitado não abre vistoria básica', true);
end $$;
reset role;

-- voltar a ocupar não apaga checklist em branco que já tem foto
update unidades set status = 'ocupado' where id = (select f2_101 from _u);
insert into _resultado select 'checklist em branco com foto não some ao voltar a ocupar',
  (select count(*) = 1 from vistorias where id = (select id from _v where nome = 'checklist'));

insert into _resultado select 'gatilhos novos sem EXECUTE para authenticated',
  not has_function_privilege('authenticated', 'agenda.vistoria_fotos_controlar()', 'execute')
  and not has_function_privilege('authenticated', 'agenda.vistorias_basica_validar()', 'execute');

\echo
select case when ok then 'PASSOU' else 'FALHOU' end as resultado, teste from _resultado;
do $$ begin
  if exists (select 1 from _resultado where not ok) then
    raise exception 'há testes falhando';
  end if;
end $$;
