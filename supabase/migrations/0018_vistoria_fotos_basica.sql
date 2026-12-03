-- Agenda por Voz — 0018: fotos nas vistorias + vistoria básica aberta à mão
--
-- FOTOS (qualquer vistoria: checklist do apartamento, da casa ou básica)
--   agenda.vistoria_fotos   metadados; o arquivo fica no bucket privado agenda-vistoria-fotos
--   caminho: <vistoria_id>/<arquivo>   (mesmo acesso das vistorias: todo usuário habilitado)
--   Vistoria concluída: fotos travadas (não entra nem sai foto) — o registro fica como estava.
--
-- VISTORIA BÁSICA (modelo 'basica_v1'), aberta à mão pelo botão "Nova vistoria básica":
--   imóvel + tipo (entrada | saída | rotina) + data + estado geral (bom | regular | ruim)
--   + observações (coluna pendencias) + fotos. Sem o checklist item a item.
--   Pode ser aberta em qualquer unidade (vaga ou ocupada). Enquanto aberta, fica com
--   status 'aberta' (o checklist usa 'em_andamento'): assim não conflita com o checklist que
--   abre sozinho ao vagar, e o índice/gatilho de vagar da 0010/0011 ficam intactos.
--   Concluir exige estado geral e ao menos 1 foto (banco confere).
--
-- O checklist automático (saida_v1 / temporada_v1) continua igual: o banco escolhe o modelo,
-- tipo sempre 'saida', no máximo um em andamento por unidade.
--
-- Reaplicou a 0011 depois desta? Reaplique a 0018 (a 0011 recria vistorias_modelo sem a básica).

-- ---------------------------------------------------------------
-- Vistoria básica: colunas e regras
-- ---------------------------------------------------------------
alter table agenda.vistorias drop constraint if exists vistorias_tipo_check;
alter table agenda.vistorias drop constraint if exists vistorias_status_check;
alter table agenda.vistorias drop constraint if exists vistorias_status_por_modelo;
alter table agenda.vistorias
  add constraint vistorias_tipo_check check (tipo in ('saida', 'entrada', 'rotina')),
  add constraint vistorias_status_check check (status in ('em_andamento', 'aberta', 'concluida')),
  -- básica: aberta | concluida · checklist: em_andamento | concluida
  add constraint vistorias_status_por_modelo check (
    (modelo = 'basica_v1' and status in ('aberta', 'concluida'))
    or (modelo <> 'basica_v1' and status in ('em_andamento', 'concluida')));
alter table agenda.vistorias add column if not exists estado_geral text check (estado_geral in ('bom', 'regular', 'ruim'));

comment on column agenda.vistorias.estado_geral is 'Vistoria básica: estado geral do imóvel (bom | regular | ruim).';
comment on column agenda.vistorias.pendencias is 'Checklist: pendências e observações finais. Vistoria básica: observações.';

-- Modelo: a básica é pedida pelo app; o resto o banco decide pela categoria do prédio
create or replace function agenda.vistorias_modelo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.modelo = 'basica_v1' then
    if new.tipo not in ('saida', 'entrada', 'rotina') then
      new.tipo := 'rotina';
    end if;
    new.status := 'aberta';
    return new;
  end if;
  new.tipo := 'saida';
  new.modelo := case
    when exists (select 1 from agenda.unidades u join agenda.predios p on p.id = u.predio_id
                  where u.id = new.unidade_id and p.categoria = 'temporada') then 'temporada_v1'
    else 'saida_v1'
  end;
  return new;
end $$;

-- Vagar/ocupar: igual à 0011 (a básica fica com status 'aberta', fora disso).
-- Única mudança: ao voltar a ocupar, só some o checklist em branco E sem fotos.
create or replace function agenda.unidades_vistoria() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'vago' then
    insert into agenda.vistorias (unidade_id) values (new.id)
    on conflict (unidade_id) where status = 'em_andamento' do nothing;
  else
    delete from agenda.vistorias v
     where v.unidade_id = new.id and v.status = 'em_andamento'
       and v.respostas = '{}'::jsonb and v.operacional = '{}'::jsonb
       and v.pendencias is null and v.locatario is null
       and not exists (select 1 from agenda.vistoria_fotos f where f.vistoria_id = v.id);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------
-- Fotos
-- ---------------------------------------------------------------
create table if not exists agenda.vistoria_fotos (
  id            uuid primary key default gen_random_uuid(),
  vistoria_id   uuid not null references agenda.vistorias (id) on delete cascade,
  caminho       text not null unique,
  legenda       text check (char_length(legenda) <= 300),
  tamanho_bytes integer check (tamanho_bytes between 1 and 10485760),
  largura       integer,
  altura        integer,
  autor_id      uuid default auth.uid() references agenda.perfis (id) on delete set null,
  autor_nome    text,
  criado_em     timestamptz not null default now(),
  constraint vistoria_fotos_caminho_coerente check (caminho like vistoria_id::text || '/%')
);

create index if not exists vistoria_fotos_vistoria_idx on agenda.vistoria_fotos (vistoria_id, criado_em);

comment on table agenda.vistoria_fotos is 'Fotos das vistorias (estado do imóvel). Arquivo no bucket agenda-vistoria-fotos; travadas com a vistoria concluída.';

-- Foto só entra/sai com a vistoria em andamento; autor carimbado pelo banco
create or replace function agenda.vistoria_fotos_controlar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  select status into v_status from agenda.vistorias where id = coalesce(new.vistoria_id, old.vistoria_id);
  if not found then
    return coalesce(new, old);   -- vistoria apagada em cascata
  end if;
  if v_status = 'concluida' then
    raise exception 'Vistoria concluída: fotos não podem ser incluídas nem removidas' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' then
    new.autor_id   := auth.uid();
    new.autor_nome := (select p.nome from agenda.perfis p where p.id = auth.uid());
    new.criado_em  := now();
    return new;
  end if;
  return old;
end $$;

drop trigger if exists vistoria_fotos_controlar on agenda.vistoria_fotos;
create trigger vistoria_fotos_controlar
  before insert or delete on agenda.vistoria_fotos
  for each row execute function agenda.vistoria_fotos_controlar();

-- Só a legenda muda depois de enviada
create or replace function agenda.vistoria_fotos_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.vistoria_id is distinct from old.vistoria_id or new.caminho is distinct from old.caminho
     or new.autor_id is distinct from old.autor_id or new.criado_em is distinct from old.criado_em then
    raise exception 'Só a legenda da foto pode ser alterada' using errcode = 'check_violation';
  end if;
  if exists (select 1 from agenda.vistorias v where v.id = new.vistoria_id and v.status = 'concluida') then
    raise exception 'Vistoria concluída: fotos não podem ser alteradas' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists vistoria_fotos_imutavel on agenda.vistoria_fotos;
create trigger vistoria_fotos_imutavel
  before update on agenda.vistoria_fotos
  for each row execute function agenda.vistoria_fotos_imutavel();

-- ---------------------------------------------------------------
-- Regras da vistoria básica ao gravar
--   * checklist não muda de tipo (sempre saída)
--   * concluir a básica exige estado geral e ao menos 1 foto
-- ---------------------------------------------------------------
create or replace function agenda.vistorias_basica_validar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.modelo is distinct from old.modelo then
    raise exception 'O modelo da vistoria não pode ser trocado' using errcode = 'check_violation';
  end if;
  if new.modelo <> 'basica_v1' then
    new.tipo := 'saida';
    return new;
  end if;
  if new.status = 'concluida' and old.status is distinct from 'concluida' then
    if new.estado_geral is null then
      raise exception 'Para concluir a vistoria informe o estado geral do imóvel' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from agenda.vistoria_fotos f where f.vistoria_id = new.id) then
      raise exception 'Para concluir a vistoria anexe ao menos uma foto do imóvel' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

-- nome escolhido para disparar depois de "vistorias_antes" (ordem alfabética): a trava de
-- concluída continua sendo a primeira a valer
drop trigger if exists vistorias_basica_validar on agenda.vistorias;
create trigger vistorias_basica_validar
  before update on agenda.vistorias
  for each row execute function agenda.vistorias_basica_validar();

-- ---------------------------------------------------------------
-- Permissões e RLS
-- ---------------------------------------------------------------
grant insert (unidade_id, modelo, tipo) on agenda.vistorias to authenticated;
grant update (estado_geral, tipo) on agenda.vistorias to authenticated;

-- abrir a básica: qualquer unidade, por quem está habilitado
drop policy if exists "vistorias: abrir básica" on agenda.vistorias;
create policy "vistorias: abrir básica" on agenda.vistorias
  for insert to authenticated
  with check (
    modelo = 'basica_v1'
    and exists (select 1 from agenda.perfis p where p.id = (select auth.uid()))
    and exists (select 1 from agenda.unidades u where u.id = unidade_id)
  );

grant select, insert, delete on agenda.vistoria_fotos to authenticated;
grant update (legenda) on agenda.vistoria_fotos to authenticated;
grant all on agenda.vistoria_fotos to service_role;

alter table agenda.vistoria_fotos enable row level security;

drop policy if exists "vistoria_fotos: habilitados" on agenda.vistoria_fotos;
create policy "vistoria_fotos: habilitados" on agenda.vistoria_fotos
  for all to authenticated
  using (exists (select 1 from agenda.perfis p where p.id = (select auth.uid())))
  with check (exists (select 1 from agenda.perfis p where p.id = (select auth.uid())));

revoke all on function agenda.vistoria_fotos_controlar() from public, anon, authenticated;
revoke all on function agenda.vistoria_fotos_imutavel()  from public, anon, authenticated;
revoke all on function agenda.vistorias_basica_validar() from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Storage: bucket privado; caminho <vistoria_id>/<arquivo>
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agenda-vistoria-fotos', 'agenda-vistoria-fotos', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create or replace function agenda.vistoria_caminho_liberado(p_nome text, p_escrita boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from agenda.perfis p where p.id = auth.uid())
     and exists (
       select 1 from agenda.vistorias v
        where v.id::text = (storage.foldername(p_nome))[1]
          and (not p_escrita or v.status <> 'concluida')
     )
$$;
revoke all on function agenda.vistoria_caminho_liberado(text, boolean) from public, anon;
grant execute on function agenda.vistoria_caminho_liberado(text, boolean) to authenticated, service_role;

drop policy if exists "agenda_vistoria_fotos: ler" on storage.objects;
create policy "agenda_vistoria_fotos: ler" on storage.objects
  for select to authenticated
  using (bucket_id = 'agenda-vistoria-fotos' and agenda.vistoria_caminho_liberado(name, false));

drop policy if exists "agenda_vistoria_fotos: enviar" on storage.objects;
create policy "agenda_vistoria_fotos: enviar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'agenda-vistoria-fotos' and agenda.vistoria_caminho_liberado(name, true));

drop policy if exists "agenda_vistoria_fotos: apagar" on storage.objects;
create policy "agenda_vistoria_fotos: apagar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'agenda-vistoria-fotos' and agenda.vistoria_caminho_liberado(name, true));

notify pgrst, 'reload schema';
