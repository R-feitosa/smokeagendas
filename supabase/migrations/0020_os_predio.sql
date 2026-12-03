-- Agenda por Voz — 0020: OS do prédio inteiro (área comum)
--
-- Pedido de 03/12/2026: na Nova OS, poder escolher o prédio todo ("Feitosa 1"), não só
-- um apartamento. os_ordens.predio_id → agenda.predios.
--   * OS de um apartamento: o banco preenche predio_id com o prédio da unidade.
--   * OS do prédio todo: unidade_id nulo, predio_id preenchido; rótulo "Feitosa 1 · prédio todo".
--   * Sem imóvel: os dois nulos.
-- O rótulo continua sendo gravado pelo banco (substitui a função da 0016).
-- Prédio com OS registrada não pode ser apagado (FK sem cascata), como a unidade.

alter table agenda.os_ordens add column if not exists predio_id uuid references agenda.predios (id);
create index if not exists os_ordens_predio_idx on agenda.os_ordens (predio_id, aberta_em desc) where predio_id is not null;

comment on column agenda.os_ordens.predio_id is 'Prédio da OS. Com unidade_id: o prédio da unidade (preenchido pelo banco). Sem unidade_id: OS do prédio todo.';

create or replace function agenda.os_carimbar_unidade() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
begin
  if tg_op = 'UPDATE'
     and new.unidade_id is not distinct from old.unidade_id
     and new.predio_id is not distinct from old.predio_id then
    new.unidade_rotulo := old.unidade_rotulo;
    return new;
  end if;

  if new.unidade_id is not null then
    select u.predio_id,
           case p.tipo_unidade
             when 'imovel' then p.nome
             when 'sala'   then p.nome || ' · Sala ' || u.numero
             else               p.nome || ' · Apto ' || u.numero
           end
      into new.predio_id, new.unidade_rotulo
      from agenda.unidades u join agenda.predios p on p.id = u.predio_id
     where u.id = new.unidade_id;
  elsif new.predio_id is not null then
    select case when p.tipo_unidade = 'imovel' then p.nome else p.nome || ' · prédio todo' end
      into new.unidade_rotulo
      from agenda.predios p where p.id = new.predio_id;
  else
    new.unidade_rotulo := null;
  end if;
  return new;
end $$;

revoke all on function agenda.os_carimbar_unidade() from public, anon, authenticated;

-- OS antigas ligadas a apartamento ganham o prédio (o rótulo não muda)
update agenda.os_ordens o set predio_id = u.predio_id
  from agenda.unidades u where u.id = o.unidade_id and o.predio_id is null and o.status not in ('concluida', 'cancelada');
