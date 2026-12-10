-- Agenda por Voz — 0024: contratos a partir de moldes
--
-- Pedido de 10/12/2026: em vez de mandar o molde e os dados do morador para o ChatGPT,
-- o colaborador escolhe o molde, digita só os dados novos e o app gera o contrato (PDF/Word).
--
--   * contrato_modelos: os moldes (campos + texto com {{campos}}). Só leitura no app;
--     o conteúdo é carregado direto no banco (o repositório do código é público,
--     então o texto dos contratos NÃO fica no Git).
--   * contratos: cada contrato feito, com uma CÓPIA do molde usado (o contrato não
--     muda se o molde mudar depois) e os dados digitados. Vê quem fez e o grupo
--     da agenda compartilhada (0021/0022) — dados pessoais não vão para outros logins.
--   * predios.endereco / nome_documento: preenchem sozinhos o endereço e o nome
--     oficial do imóvel no contrato.

alter table agenda.predios
  add column if not exists endereco text check (endereco is null or char_length(endereco) <= 300),
  add column if not exists nome_documento text check (nome_documento is null or char_length(nome_documento) <= 120);
comment on column agenda.predios.endereco is 'Endereço do imóvel como sai nos contratos';
comment on column agenda.predios.nome_documento is 'Nome oficial nos contratos (ex.: Residencial Feitosa III); vazio = usa o nome';

-- ---------- moldes ----------
create table if not exists agenda.contrato_modelos (
  id            uuid primary key default gen_random_uuid(),
  chave         text not null unique check (chave ~ '^[a-z0-9_]{2,40}$'),
  nome          text not null check (char_length(btrim(nome)) between 1 and 80),
  descricao     text check (descricao is null or char_length(descricao) <= 300),
  ordem         integer not null default 0,
  imovel        jsonb,
  campos        jsonb not null default '[]' check (jsonb_typeof(campos) = 'array'),
  corpo         jsonb not null default '[]' check (jsonb_typeof(corpo) = 'array'),
  regras        jsonb not null default '[]' check (jsonb_typeof(regras) = 'array'),
  ativo         boolean not null default true,
  atualizado_em timestamptz not null default now()
);
comment on table agenda.contrato_modelos is 'Moldes de contrato (aba Contratos). Conteúdo carregado no banco, não no Git.';

alter table agenda.contrato_modelos enable row level security;
grant select on agenda.contrato_modelos to authenticated;
grant all on agenda.contrato_modelos to service_role;

drop policy if exists "moldes: habilitados leem" on agenda.contrato_modelos;
create policy "moldes: habilitados leem" on agenda.contrato_modelos
  for select to authenticated
  using (ativo and exists (select 1 from agenda.perfis p where p.id = (select auth.uid())));

-- ---------- contratos feitos ----------
create table if not exists agenda.contratos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references agenda.perfis (id) on delete cascade,
  criado_por_nome text,
  modelo_id       uuid references agenda.contrato_modelos (id) on delete set null,
  modelo          jsonb not null check (jsonb_typeof(modelo) = 'object'),
  unidade_id      uuid references agenda.unidades (id) on delete set null,
  titulo          text not null check (char_length(btrim(titulo)) between 1 and 200),
  valores         jsonb not null default '{}' check (jsonb_typeof(valores) = 'object'),
  enviado_em      timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
comment on table agenda.contratos is 'Contratos gerados pelo app: cópia do molde + dados digitados (dados pessoais: só quem fez e o grupo).';
create index if not exists contratos_user_idx on agenda.contratos (user_id, criado_em desc);
create index if not exists contratos_unidade_idx on agenda.contratos (unidade_id) where unidade_id is not null;

alter table agenda.contratos enable row level security;
grant select, insert, delete on agenda.contratos to authenticated;
grant update (titulo, valores, unidade_id, enviado_em) on agenda.contratos to authenticated;
grant all on agenda.contratos to service_role;

drop policy if exists "contratos: ver (quem fez e grupo)" on agenda.contratos;
create policy "contratos: ver (quem fez e grupo)" on agenda.contratos
  for select to authenticated
  using (user_id = (select auth.uid()) or agenda.mesmo_grupo(user_id, (select auth.uid())));

drop policy if exists "contratos: criar como si" on agenda.contratos;
create policy "contratos: criar como si" on agenda.contratos
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from agenda.perfis p where p.id = (select auth.uid())));

drop policy if exists "contratos: editar (quem fez e grupo)" on agenda.contratos;
create policy "contratos: editar (quem fez e grupo)" on agenda.contratos
  for update to authenticated
  using (user_id = (select auth.uid()) or agenda.mesmo_grupo(user_id, (select auth.uid())))
  with check (user_id = (select auth.uid()) or agenda.mesmo_grupo(user_id, (select auth.uid())));

drop policy if exists "contratos: excluir (quem fez e grupo)" on agenda.contratos;
create policy "contratos: excluir (quem fez e grupo)" on agenda.contratos
  for delete to authenticated
  using (user_id = (select auth.uid()) or agenda.mesmo_grupo(user_id, (select auth.uid())));

-- nome de quem fez (perfis só mostra o próprio) e carimbo de alteração
create or replace function agenda.contratos_carimbar() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por_nome := (select p.nome from agenda.perfis p where p.id = new.user_id);
    new.criado_em := now();
  end if;
  new.atualizado_em := now();
  return new;
end $$;
revoke all on function agenda.contratos_carimbar() from public, anon, authenticated;
drop trigger if exists contratos_carimbar on agenda.contratos;
create trigger contratos_carimbar before insert or update on agenda.contratos
  for each row execute function agenda.contratos_carimbar();
