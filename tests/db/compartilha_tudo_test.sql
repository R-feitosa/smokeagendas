-- 0022: o grupo da agenda compartilhada divide OS, casas e equipe. Rode com: npm run test:db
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
update perfis set equipe = array['Toyota', 'Aristides'] where nome = 'Saulo';
update perfis set equipe = array['Zé'] where nome = 'Outro';

-- ligar: ao entrar no grupo, a Feitosa Imóveis recebe a equipe do Saulo
update perfis set agenda_de = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000a2';
insert into _resultado select 'ao entrar no grupo, recebe a equipe do dono',
  (select equipe = array['Toyota', 'Aristides'] from perfis where nome = 'Feitosa Imóveis');

-- casa com dono (Saulo)
create temp table _casa as
  select u.id from unidades u join predios p on p.id = u.predio_id where p.categoria = 'temporada' limit 1;
grant select on _casa to authenticated;
update predios set editavel_por = '00000000-0000-0000-0000-0000000000a1', editavel_por_nome = 'Saulo'
 where categoria = 'temporada';

-- OS aberta pelo Saulo
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
insert into os_ordens (problema, observacoes) values ('Vazamento do Saulo', 'pia');
create temp table _os as select id, user_id from os_ordens where problema = 'Vazamento do Saulo';

-- ---------- Feitosa Imóveis ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false) \g /dev/null
insert into _resultado select 'vê a OS aberta pelo Saulo', exists (select 1 from os_ordens where problema = 'Vazamento do Saulo');
insert into _resultado select 'vê o histórico da OS do Saulo', exists (select 1 from os_historico where os_id = (select id from _os));
insert into _resultado select 'pode ler/enviar fotos da OS do Saulo (Storage)',
  os_caminho_liberado((select user_id || '/' || id || '/antes/x.jpg' from _os), false)
  and os_caminho_liberado((select user_id || '/' || id || '/depois/y.jpg' from _os), true);
update os_ordens set observacoes = 'pia da cozinha' where id = (select id from _os);
insert into _resultado select 'edita a OS do Saulo', (select observacoes = 'pia da cozinha' from os_ordens where id = (select id from _os));
update os_ordens set status = 'cancelada', motivo_cancelamento = 'teste' where id = (select id from _os);
insert into _resultado select 'cancela a OS do Saulo (como quem abriu)', (select status = 'cancelada' from os_ordens where id = (select id from _os));
insert into os_ordens (problema) values ('Aberta pela Feitosa Imóveis');
update unidades set status = case status when 'vago' then 'ocupado' else 'vago' end where id = (select id from _casa);
insert into _resultado select 'altera a casa que era só do Saulo',
  (select atualizado_por_nome = 'Feitosa Imóveis' from unidades where id = (select id from _casa));
update perfis set equipe = array['Toyota', 'Aristides', 'Meirinha'] where id = '00000000-0000-0000-0000-0000000000a2';
insert into _resultado select 'meu_grupo devolve os 2 logins', (select count(*) = 2 from meu_grupo());

-- ---------- Saulo ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
insert into _resultado select 'Saulo vê a OS aberta pela Feitosa Imóveis', exists (select 1 from os_ordens where problema = 'Aberta pela Feitosa Imóveis');
insert into _resultado select 'equipe alterada num login aparece no outro',
  (select equipe = array['Toyota', 'Aristides', 'Meirinha'] from perfis);

-- ---------- Outro (fora do grupo) ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false) \g /dev/null
insert into _resultado select 'Outro não vê OS do grupo', (select count(*) = 0 from os_ordens);
insert into _resultado select 'Outro não lê fotos da OS do grupo',
  not os_caminho_liberado((select user_id || '/' || id || '/antes/x.jpg' from _os), false);
do $$ declare n int; begin
  update agenda.unidades set status = 'vago' where id = (select id from _casa);
  get diagnostics n = row_count;
  insert into _resultado values ('Outro não altera a casa do Saulo', n = 0);
end $$;
insert into _resultado select 'equipe do Outro não muda', (select equipe = array['Zé'] from perfis);
insert into _resultado select 'meu_grupo do Outro é só ele', (select count(*) = 1 from meu_grupo());
reset role;

select teste, ok from _resultado order by ok, teste;
do $$ declare f int; begin
  select count(*) into f from _resultado where not ok;
  if f > 0 then raise exception '% teste(s) falharam', f; end if;
end $$;
