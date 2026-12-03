-- Agenda por Voz — 0017: gastos da OS, informados ao fechar
--
-- Ao fechar a OS a pessoa responde "Teve algum gasto?":
--   Não → teve_gasto = false, gastos = []
--   Sim → teve_gasto = true,  gastos = [{descricao: "Sifão", valor: 35.90}, …] (1 a 30 itens)
-- gasto_total é calculado pelo banco (soma dos itens) — o app não informa o total.
--
-- Regras garantidas no banco:
--   • Fechar (status → concluida) exige ter respondido (teve_gasto não nulo);
--     se "Sim", ao menos um item com descrição e valor > 0.
--   • "Não" com itens é recusado (coerência).
--   • OS no Arquivo continua travada (os_validar): gastos não mudam depois de fechar.

-- Estrutura: [{descricao: texto 1..200, valor: número > 0 e ≤ 10.000.000}]
create function agenda.os_gastos_validos(g jsonb) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select jsonb_typeof(g) = 'array' and jsonb_array_length(g) <= 30 and not exists (
    select 1 from jsonb_array_elements(g) e
    where jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e -> 'descricao') is distinct from 'string'
       or char_length(btrim(e ->> 'descricao')) not between 1 and 200
       or jsonb_typeof(e -> 'valor') is distinct from 'number'
       or (e ->> 'valor')::numeric <= 0
       or (e ->> 'valor')::numeric > 10000000)
$$;

create function agenda.os_soma_gastos(g jsonb) returns numeric
language sql immutable set search_path = pg_catalog as $$
  select coalesce(round(sum((e ->> 'valor')::numeric), 2), 0)
    from jsonb_array_elements(case when jsonb_typeof(g) = 'array' then g else '[]'::jsonb end) e
$$;

alter table agenda.os_ordens
  add column teve_gasto  boolean,
  add column gastos      jsonb not null default '[]'::jsonb,
  add column gasto_total numeric(12, 2) generated always as (agenda.os_soma_gastos(gastos)) stored,
  add constraint os_gastos_validos check (agenda.os_gastos_validos(gastos)),
  add constraint os_gastos_coerentes check (teve_gasto is not false or jsonb_array_length(gastos) = 0);

comment on column agenda.os_ordens.teve_gasto is 'Resposta ao fechar: teve gasto? null = ainda não respondido (obrigatório para fechar).';
comment on column agenda.os_ordens.gastos is 'Itens de gasto: [{descricao, valor}] (com o quê e quanto).';
comment on column agenda.os_ordens.gasto_total is 'Soma dos gastos (calculada pelo banco).';

-- Fechar exige a resposta sobre gastos
create function agenda.os_validar_gasto() returns trigger
language plpgsql set search_path = agenda, pg_catalog as $$
begin
  if new.status = 'concluida' and old.status is distinct from 'concluida' then
    if new.teve_gasto is null then
      raise exception 'Para fechar a OS % informe se teve algum gasto', old.numero using errcode = 'check_violation';
    end if;
    if new.teve_gasto and jsonb_array_length(new.gastos) = 0 then
      raise exception 'Para fechar a OS % informe com o quê e quanto foi gasto', old.numero using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger os_ordens_validar_gasto
  before update on agenda.os_ordens
  for each row execute function agenda.os_validar_gasto();

revoke all on function agenda.os_validar_gasto() from public, anon, authenticated;
revoke all on function agenda.os_gastos_validos(jsonb), agenda.os_soma_gastos(jsonb) from public, anon;
grant execute on function agenda.os_gastos_validos(jsonb), agenda.os_soma_gastos(jsonb) to authenticated, service_role;
