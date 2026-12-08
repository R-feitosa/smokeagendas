-- Agenda por Voz — 0022: o grupo da agenda compartilhada (0021) divide TUDO
--
-- Pedido de 08/12/2026: "compartilha todas as informações com os 2 logins".
-- Agenda, apartamentos e vistorias já eram comuns; aqui entram:
--   * Ordens de Serviço: quem é do grupo de quem abriu vê, edita, fecha, cancela,
--     mexe nas fotos (inclusive arquivos no Storage, via os_pode_acessar), histórico e gastos.
--   * Casas com dono (predios.editavel_por): qualquer um do grupo do dono altera o status.
--   * Equipe (perfis.equipe): mudar a lista num login muda nos outros do grupo.
-- Quem não está em grupo (ex.: Aldo) continua exatamente como antes.

-- ---------- quem é do mesmo grupo ----------
create or replace function agenda.mesmo_grupo(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select p_a is not null and p_b is not null
     and coalesce(agenda.dono_agenda(p_a) = agenda.dono_agenda(p_b), false)
$$;
revoke all on function agenda.mesmo_grupo(uuid, uuid) from public, anon;
grant execute on function agenda.mesmo_grupo(uuid, uuid) to authenticated, service_role;

-- logins do meu grupo (eu incluído) — o app usa para saber se pode alterar uma casa
create or replace function agenda.meu_grupo() returns setof uuid
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select p.id from agenda.perfis p where agenda.mesmo_grupo(p.id, auth.uid())
$$;
revoke all on function agenda.meu_grupo() from public, anon;
grant execute on function agenda.meu_grupo() to authenticated;

-- ---------- Ordens de Serviço ----------
create or replace function agenda.os_pode_acessar(p_os uuid) returns boolean
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select exists (
    select 1 from agenda.os_ordens o
    where o.id = p_os
      and (o.user_id = auth.uid()
           or agenda.mesmo_grupo(o.user_id, auth.uid())
           or (o.tecnico_id = auth.uid() and (o.equipe_id is null or agenda.os_papel(o.equipe_id) is not null))
           or (o.equipe_id is not null and agenda.os_papel(o.equipe_id) = 'gestor'))
  )
$$;

drop policy if exists "os: ver (dono, técnico, gestor)" on agenda.os_ordens;
drop policy if exists "os: editar (dono, técnico, gestor)" on agenda.os_ordens;
drop policy if exists "os: ver (dono, grupo, técnico, gestor)" on agenda.os_ordens;
drop policy if exists "os: editar (dono, grupo, técnico, gestor)" on agenda.os_ordens;

create policy "os: ver (dono, grupo, técnico, gestor)" on agenda.os_ordens
  for select to authenticated
  using (user_id = (select auth.uid())
         or agenda.mesmo_grupo(user_id, (select auth.uid()))
         or (tecnico_id = (select auth.uid()) and (equipe_id is null or agenda.os_papel(equipe_id) is not null))
         or (equipe_id is not null and agenda.os_papel(equipe_id) = 'gestor'));

create policy "os: editar (dono, grupo, técnico, gestor)" on agenda.os_ordens
  for update to authenticated
  using (user_id = (select auth.uid())
         or agenda.mesmo_grupo(user_id, (select auth.uid()))
         or (tecnico_id = (select auth.uid()) and (equipe_id is null or agenda.os_papel(equipe_id) is not null))
         or (equipe_id is not null and agenda.os_papel(equipe_id) = 'gestor'))
  with check (user_id = (select auth.uid())
         or agenda.mesmo_grupo(user_id, (select auth.uid()))
         or (tecnico_id = (select auth.uid()) and (equipe_id is null or agenda.os_papel(equipe_id) is not null))
         or (equipe_id is not null and agenda.os_papel(equipe_id) = 'gestor'));

-- "quem abriu" passa a valer para o grupo de quem abriu (atribuir técnico, trocar equipe, cancelar)
create or replace function agenda.os_validar_equipe() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
declare
  v_uid    uuid := auth.uid();
  v_gestor boolean;
  v_dono   boolean;
begin
  if v_uid is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_dono := v_uid = old.user_id or agenda.mesmo_grupo(v_uid, old.user_id);
  end if;

  if tg_op = 'UPDATE' and (new.equipe_id is distinct from old.equipe_id or new.tecnico_id is distinct from old.tecnico_id) then
    v_gestor := old.equipe_id is not null and agenda.os_papel(old.equipe_id) = 'gestor';
    if not v_dono and not v_gestor then
      raise exception 'Só quem abriu a OS ou o gestor da equipe pode atribuir técnico ou trocar a equipe'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.equipe_id is not null
     and (tg_op = 'INSERT' or new.equipe_id is distinct from old.equipe_id)
     and agenda.os_papel(new.equipe_id) is null then
    raise exception 'Você não é membro desta equipe' using errcode = 'check_violation';
  end if;

  if new.tecnico_id is not null and (tg_op = 'INSERT' or new.tecnico_id is distinct from old.tecnico_id
                                     or new.equipe_id is distinct from old.equipe_id) then
    if new.equipe_id is null then
      if new.tecnico_id <> new.user_id and not agenda.mesmo_grupo(new.tecnico_id, new.user_id) then
        raise exception 'Sem equipe, a OS só pode ser atribuída a quem a abriu' using errcode = 'check_violation';
      end if;
    elsif not exists (select 1 from agenda.os_membros where equipe_id = new.equipe_id and user_id = new.tecnico_id) then
      raise exception 'O técnico precisa ser membro da equipe da OS' using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'UPDATE' and new.status = 'cancelada' and old.status <> 'cancelada'
     and not v_dono and not (old.equipe_id is not null and agenda.os_papel(old.equipe_id) = 'gestor') then
    raise exception 'Só quem abriu a OS ou o gestor pode cancelar' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function agenda.os_validar_equipe() from public, anon, authenticated;

-- ---------- casas com dono ----------
-- (a coluna vem da 0009; garantida aqui para a migration aplicar em qualquer base — no rf-ops não muda nada)
alter table agenda.predios
  add column if not exists editavel_por uuid references agenda.perfis (id) on delete set null,
  add column if not exists editavel_por_nome text;
drop policy if exists "unidades: habilitados mudam o status" on agenda.unidades;
create policy "unidades: habilitados mudam o status" on agenda.unidades
  for update to authenticated
  using (exists (select 1 from agenda.perfis p where p.id = (select auth.uid()))
         and exists (select 1 from agenda.predios pr
                      where pr.id = unidades.predio_id
                        and (pr.editavel_por is null or pr.editavel_por = (select auth.uid())
                             or agenda.mesmo_grupo(pr.editavel_por, (select auth.uid())))))
  with check (exists (select 1 from agenda.perfis p where p.id = (select auth.uid()))
         and exists (select 1 from agenda.predios pr
                      where pr.id = unidades.predio_id
                        and (pr.editavel_por is null or pr.editavel_por = (select auth.uid())
                             or agenda.mesmo_grupo(pr.editavel_por, (select auth.uid())))));

-- ---------- equipe sincronizada no grupo ----------
create or replace function agenda.perfis_sincronizar_equipe() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
begin
  if pg_trigger_depth() > 1 then
    return null;  -- a cópia feita aqui não se propaga de novo
  end if;
  update agenda.perfis p set equipe = new.equipe
   where p.id <> new.id and agenda.mesmo_grupo(p.id, new.id) and p.equipe is distinct from new.equipe;
  return null;
end $$;
revoke all on function agenda.perfis_sincronizar_equipe() from public, anon, authenticated;
drop trigger if exists perfis_sincronizar_equipe on agenda.perfis;
create trigger perfis_sincronizar_equipe after update of equipe on agenda.perfis
  for each row when (new.equipe is distinct from old.equipe)
  execute function agenda.perfis_sincronizar_equipe();

-- ao entrar num grupo, a pessoa recebe a equipe do dono
create or replace function agenda.perfis_equipe_ao_entrar() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
begin
  if new.agenda_de is not null and new.agenda_de is distinct from old.agenda_de then
    new.equipe := (select d.equipe from agenda.perfis d where d.id = new.agenda_de);
  end if;
  return new;
end $$;
revoke all on function agenda.perfis_equipe_ao_entrar() from public, anon, authenticated;
drop trigger if exists perfis_equipe_ao_entrar on agenda.perfis;
create trigger perfis_equipe_ao_entrar before update of agenda_de on agenda.perfis
  for each row execute function agenda.perfis_equipe_ao_entrar();
