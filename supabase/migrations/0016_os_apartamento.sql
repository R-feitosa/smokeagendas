-- Agenda por Voz — 0016: OS ligada ao apartamento (aba Apartamentos)
--
-- os_ordens.unidade_id → agenda.unidades (apartamento, sala ou casa de temporada). Opcional:
-- OS fora de um imóvel (ex.: escritório) fica sem vínculo.
-- os_ordens.unidade_rotulo → "Feitosa 2 · Apto 304", gravado pelo banco no momento do vínculo.
--   Serve de registro: se o prédio/unidade for renomeado depois, o Arquivo continua
--   mostrando onde foi o serviço na época.
-- Unidade com OS registrada não pode ser apagada (FK sem cascata): protege o Arquivo.
-- Trocar o apartamento só enquanto a OS está aberta (OS no Arquivo é travada pela os_validar).
-- A troca entra no histórico como "edição".

alter table agenda.os_ordens
  add column unidade_id     uuid references agenda.unidades (id),
  add column unidade_rotulo text check (char_length(unidade_rotulo) <= 120);

create index os_ordens_unidade_idx on agenda.os_ordens (unidade_id, aberta_em desc) where unidade_id is not null;

comment on column agenda.os_ordens.unidade_id is 'Apartamento/sala/casa da OS (agenda.unidades). Null = sem imóvel.';
comment on column agenda.os_ordens.unidade_rotulo is 'Rótulo do imóvel gravado pelo banco no vínculo ("Prédio · Apto 304"); não muda se o prédio for renomeado depois.';

-- Rótulo calculado no servidor (o app não escolhe o texto)
create function agenda.os_carimbar_unidade() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
begin
  if tg_op = 'UPDATE' and new.unidade_id is not distinct from old.unidade_id then
    new.unidade_rotulo := old.unidade_rotulo;
    return new;
  end if;
  if new.unidade_id is null then
    new.unidade_rotulo := null;   -- desvinculou
    return new;
  end if;
  select case p.tipo_unidade
           when 'imovel' then p.nome
           when 'sala'   then p.nome || ' · Sala ' || u.numero
           else               p.nome || ' · Apto ' || u.numero
         end
    into new.unidade_rotulo
    from agenda.unidades u join agenda.predios p on p.id = u.predio_id
   where u.id = new.unidade_id;
  return new;
end $$;

create trigger os_ordens_carimbar_unidade
  before insert or update on agenda.os_ordens
  for each row execute function agenda.os_carimbar_unidade();

revoke all on function agenda.os_carimbar_unidade() from public, anon, authenticated;
