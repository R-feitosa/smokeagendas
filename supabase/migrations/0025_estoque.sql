-- Agenda por Voz — 0025: estoque da Feitosa Imóveis
--
-- Pedido de 15/12/2026: aba "Estoque" para o Saulo controlar o que há no estoque e
-- dizer, numa OS ou numa vistoria, o que foi usado — com baixa automática do saldo.
--
--   agenda.estoque_habilitados  grupos (dono da agenda, ver 0021) que têm estoque.
--                               Só o banco/admin inclui; semeado com o Saulo.
--   agenda.estoque_itens        o item (nome, unidade, saldo, mínimo, onde fica).
--   agenda.estoque_movimentos   toda mudança de saldo: entrada | uso | ajuste.
--
-- Regras garantidas no banco:
--   * Só o grupo dono vê e mexe (Saulo + quem divide a agenda com ele). Os outros
--     logins não veem nada, nem sabem que o estoque existe.
--   * O saldo (quantidade) só muda por movimento: o app não grava o saldo direto.
--   * "uso" exige uma OS ou uma vistoria e baixa o saldo na hora; nunca deixa negativo.
--   * Uso só entra/sai enquanto a OS está aberta (não concluída/cancelada) ou a vistoria
--     não foi concluída. Desfazer um uso devolve a quantidade ao estoque.
--   * Entradas e ajustes não se apagam (o histórico fica); erro se corrige com ajuste.

-- ---------- quem tem estoque ----------
create table if not exists agenda.estoque_habilitados (
  dono uuid primary key references agenda.perfis (id) on delete cascade
);
comment on table agenda.estoque_habilitados is 'Grupos (dono da agenda) que usam o estoque. Incluir só pelo banco.';
alter table agenda.estoque_habilitados enable row level security;
revoke all on agenda.estoque_habilitados from public, anon, authenticated;
grant all on agenda.estoque_habilitados to service_role;

-- o dono do estoque de quem está logado (null = esta pessoa não tem estoque)
create or replace function agenda.estoque_dono() returns uuid
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select h.dono from agenda.estoque_habilitados h where h.dono = agenda.dono_agenda(auth.uid())
$$;
revoke all on function agenda.estoque_dono() from public, anon;
grant execute on function agenda.estoque_dono() to authenticated, service_role;

-- ---------- itens ----------
create table if not exists agenda.estoque_itens (
  id                  uuid primary key default gen_random_uuid(),
  dono                uuid not null default agenda.estoque_dono() references agenda.perfis (id) on delete cascade,
  nome                text not null check (char_length(btrim(nome)) between 1 and 120),
  unidade             text not null default 'un'
                        check (unidade in ('un', 'pç', 'par', 'cx', 'pct', 'rolo', 'lata', 'saco', 'm', 'm²', 'kg', 'L')),
  quantidade          numeric(12, 2) not null default 0 check (quantidade >= 0),
  minimo              numeric(12, 2) check (minimo is null or minimo >= 0),
  local               text check (local is null or char_length(local) <= 120),
  obs                 text check (obs is null or char_length(obs) <= 500),
  ativo               boolean not null default true,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now()
);
comment on column agenda.estoque_itens.quantidade is 'Saldo atual. Só muda por agenda.estoque_movimentos.';
comment on column agenda.estoque_itens.minimo is 'Abaixo ou igual a isto o app avisa "estoque baixo" (opcional).';
comment on column agenda.estoque_itens.ativo is 'false = tirado da lista (o histórico continua).';

create unique index if not exists estoque_itens_nome_uq on agenda.estoque_itens (dono, lower(btrim(nome))) where ativo;
create index if not exists estoque_itens_dono_idx on agenda.estoque_itens (dono, ativo);

-- saldo nasce zero (entra pelo movimento "Saldo inicial") e não muda por UPDATE direto
create or replace function agenda.estoque_itens_validar() returns trigger
language plpgsql set search_path = agenda, pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    new.quantidade := 0;
  elsif new.quantidade is distinct from old.quantidade and current_setting('agenda.estoque_mov', true) is distinct from 'on' then
    raise exception 'O saldo do estoque só muda por entrada, uso ou ajuste' using errcode = 'check_violation';
  end if;
  new.nome := btrim(new.nome);
  new.atualizado_em := now();
  return new;
end $$;
revoke all on function agenda.estoque_itens_validar() from public, anon, authenticated;
drop trigger if exists estoque_itens_validar on agenda.estoque_itens;
create trigger estoque_itens_validar before insert or update on agenda.estoque_itens
  for each row execute function agenda.estoque_itens_validar();

alter table agenda.estoque_itens enable row level security;
revoke all on agenda.estoque_itens from public, anon, authenticated;
grant select on agenda.estoque_itens to authenticated;
grant insert (nome, unidade, minimo, local, obs) on agenda.estoque_itens to authenticated;
grant update (nome, unidade, minimo, local, obs, ativo) on agenda.estoque_itens to authenticated;
grant all on agenda.estoque_itens to service_role;

drop policy if exists "estoque_itens: o grupo dono vê" on agenda.estoque_itens;
create policy "estoque_itens: o grupo dono vê" on agenda.estoque_itens
  for select to authenticated using (dono = (select agenda.estoque_dono()));
drop policy if exists "estoque_itens: o grupo dono cadastra" on agenda.estoque_itens;
create policy "estoque_itens: o grupo dono cadastra" on agenda.estoque_itens
  for insert to authenticated with check (dono = (select agenda.estoque_dono()));
drop policy if exists "estoque_itens: o grupo dono edita" on agenda.estoque_itens;
create policy "estoque_itens: o grupo dono edita" on agenda.estoque_itens
  for update to authenticated
  using (dono = (select agenda.estoque_dono()))
  with check (dono = (select agenda.estoque_dono()));

-- ---------- movimentos ----------
create table if not exists agenda.estoque_movimentos (
  id              uuid primary key default gen_random_uuid(),
  item_id         uuid not null references agenda.estoque_itens (id) on delete cascade,
  dono            uuid not null references agenda.perfis (id) on delete cascade,
  tipo            text not null check (tipo in ('entrada', 'uso', 'ajuste')),
  -- entrada/uso: quanto (> 0). ajuste: diferença com sinal (contagem nova − saldo antigo)
  quantidade      numeric(12, 2) not null check (quantidade <> 0),
  saldo_apos      numeric(12, 2) not null,
  os_id           uuid references agenda.os_ordens (id) on delete cascade,
  vistoria_id     uuid references agenda.vistorias (id) on delete cascade,
  obs             text check (obs is null or char_length(obs) <= 300),
  criado_por      uuid default auth.uid() references agenda.perfis (id) on delete set null,
  criado_por_nome text,
  criado_em       timestamptz not null default now(),
  constraint estoque_mov_positivo check (tipo = 'ajuste' or quantidade > 0),
  constraint estoque_mov_destino check (
    case tipo
      when 'uso' then num_nonnulls(os_id, vistoria_id) = 1
      else os_id is null and vistoria_id is null
    end)
);
create index if not exists estoque_mov_item_idx on agenda.estoque_movimentos (item_id, criado_em desc);
create index if not exists estoque_mov_os_idx on agenda.estoque_movimentos (os_id) where os_id is not null;
create index if not exists estoque_mov_vistoria_idx on agenda.estoque_movimentos (vistoria_id) where vistoria_id is not null;

-- a OS/vistoria ainda aceita lançar ou desfazer uso?
create or replace function agenda.estoque_destino_aberto(p_os uuid, p_vistoria uuid) returns boolean
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select case
    when p_os is not null then exists (
      select 1 from agenda.os_ordens o where o.id = p_os and o.status not in ('concluida', 'cancelada'))
    when p_vistoria is not null then exists (
      select 1 from agenda.vistorias v where v.id = p_vistoria and v.status <> 'concluida')
    else true
  end
$$;
revoke all on function agenda.estoque_destino_aberto(uuid, uuid) from public, anon, authenticated;

-- aplica o movimento no saldo (trava a linha do item: dois usos ao mesmo tempo não furam o saldo)
create or replace function agenda.estoque_mov_aplicar() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
declare
  v_item  agenda.estoque_itens;
  v_delta numeric(12, 2);
  v_novo  numeric(12, 2);
begin
  if tg_op = 'INSERT' then
    select * into v_item from agenda.estoque_itens where id = new.item_id for update;
    if not found then
      raise exception 'Item do estoque não encontrado' using errcode = 'foreign_key_violation';
    end if;
    if auth.uid() is not null and v_item.dono is distinct from agenda.estoque_dono() then
      raise exception 'Você não tem acesso a este estoque' using errcode = 'insufficient_privilege';
    end if;
    if not v_item.ativo then
      raise exception 'O item % foi tirado do estoque', v_item.nome using errcode = 'check_violation';
    end if;
    if new.tipo = 'uso' then
      if new.os_id is not null and auth.uid() is not null and not agenda.os_pode_acessar(new.os_id) then
        raise exception 'Você não tem acesso a esta OS' using errcode = 'insufficient_privilege';
      end if;
      if not agenda.estoque_destino_aberto(new.os_id, new.vistoria_id) then
        raise exception 'Esta % já foi fechada: não dá para lançar material', case when new.os_id is not null then 'OS' else 'vistoria' end
          using errcode = 'check_violation';
      end if;
    end if;
    v_delta := case new.tipo when 'uso' then -new.quantidade else new.quantidade end;
    v_novo := v_item.quantidade + v_delta;
    if v_novo < 0 then
      raise exception 'Estoque insuficiente: há % % de %', trim_scale(v_item.quantidade), v_item.unidade, v_item.nome
        using errcode = 'check_violation';
    end if;
    new.dono := v_item.dono;
    new.saldo_apos := v_novo;
    new.criado_por := auth.uid();
    new.criado_por_nome := (select p.nome from agenda.perfis p where p.id = auth.uid());
    new.criado_em := now();
    perform set_config('agenda.estoque_mov', 'on', true);
    update agenda.estoque_itens set quantidade = v_novo where id = v_item.id;
    perform set_config('agenda.estoque_mov', 'off', true);
    return new;
  end if;

  -- DELETE: só desfaz uso, enquanto a OS/vistoria está aberta; devolve ao estoque.
  -- Sem login (admin/cascata de item ou OS apagados pelo banco) não há trava.
  if old.tipo <> 'uso' then
    if auth.uid() is null then
      return old;
    end if;
    raise exception 'Entrada e ajuste não se apagam: corrija com um ajuste de contagem' using errcode = 'check_violation';
  end if;
  if auth.uid() is not null and not agenda.estoque_destino_aberto(old.os_id, old.vistoria_id) then
    raise exception 'Esta % já foi fechada: o material usado não pode mais ser tirado', case when old.os_id is not null then 'OS' else 'vistoria' end
      using errcode = 'check_violation';
  end if;
  perform set_config('agenda.estoque_mov', 'on', true);
  update agenda.estoque_itens set quantidade = quantidade + old.quantidade where id = old.item_id;
  perform set_config('agenda.estoque_mov', 'off', true);
  return old;
end $$;
revoke all on function agenda.estoque_mov_aplicar() from public, anon, authenticated;
drop trigger if exists estoque_mov_aplicar on agenda.estoque_movimentos;
create trigger estoque_mov_aplicar before insert or delete on agenda.estoque_movimentos
  for each row execute function agenda.estoque_mov_aplicar();

alter table agenda.estoque_movimentos enable row level security;
revoke all on agenda.estoque_movimentos from public, anon, authenticated;
grant select, delete on agenda.estoque_movimentos to authenticated;
grant insert (item_id, tipo, quantidade, os_id, vistoria_id, obs) on agenda.estoque_movimentos to authenticated;
grant all on agenda.estoque_movimentos to service_role;

drop policy if exists "estoque_mov: o grupo dono vê" on agenda.estoque_movimentos;
create policy "estoque_mov: o grupo dono vê" on agenda.estoque_movimentos
  for select to authenticated using (dono = (select agenda.estoque_dono()));
-- o dono real é preenchido pelo gatilho a partir do item (que já confere o acesso)
drop policy if exists "estoque_mov: o grupo dono lança" on agenda.estoque_movimentos;
create policy "estoque_mov: o grupo dono lança" on agenda.estoque_movimentos
  for insert to authenticated with check (dono = (select agenda.estoque_dono()));
drop policy if exists "estoque_mov: o grupo dono desfaz uso" on agenda.estoque_movimentos;
create policy "estoque_mov: o grupo dono desfaz uso" on agenda.estoque_movimentos
  for delete to authenticated using (dono = (select agenda.estoque_dono()) and tipo = 'uso');

-- ---------- semente: o grupo do Saulo tem estoque ----------
do $$
declare
  v_saulo uuid;
  v_qtd   integer;
begin
  select count(*), min(id::text)::uuid into v_qtd, v_saulo from agenda.perfis where lower(btrim(nome)) = 'saulo';
  if v_qtd = 1 then
    insert into agenda.estoque_habilitados (dono) values (agenda.dono_agenda(v_saulo)) on conflict do nothing;
  else
    raise notice 'Estoque: esperado 1 perfil "Saulo", encontrados % — nenhum grupo habilitado', v_qtd;
  end if;
end $$;

notify pgrst, 'reload schema';
