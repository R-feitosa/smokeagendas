-- Agenda por Voz — 0021: agenda compartilhada entre logins
--
-- Pedido de 07/12/2026: os logins do Saulo e da Feitosa Imóveis veem a MESMA agenda
-- e o aviso chega nos aparelhos dos dois ao mesmo tempo.
--
-- Modelo: perfis.agenda_de aponta para o perfil "dono" da agenda (nulo = a própria).
-- Um grupo = o dono + todos que apontam para ele. Quem cria o compromisso continua
-- sendo o user_id; o grupo só amplia quem vê, edita e recebe o aviso.
--   * eventos: ver/editar/concluir/excluir dentro do grupo; criar só como si mesmo.
--   * reivindicar_lembretes: uma linha por pessoa do grupo (a função de envio já manda
--     para todos os aparelhos de cada user_id; nada muda nela).
--   * projetar_ocorrencias: o fuso do dono do compromisso é lido por função própria,
--     porque o perfil continua privado (cada um só lê o próprio).
-- Equipe, nome e preferências de aviso continuam por perfil.

alter table agenda.perfis add column if not exists agenda_de uuid references agenda.perfis (id) on delete set null;
alter table agenda.perfis drop constraint if exists perfis_agenda_de_nao_si;
alter table agenda.perfis add constraint perfis_agenda_de_nao_si check (agenda_de is null or agenda_de <> id);
comment on column agenda.perfis.agenda_de is 'Agenda compartilhada: perfil dono da agenda que esta pessoa também usa (nulo = a própria). Só um nível.';

-- só um nível: quem é dono de um grupo não pode apontar para outro (evita cadeias e ciclos)
create or replace function agenda.perfis_validar_agenda_de() returns trigger
language plpgsql security definer set search_path = agenda, pg_catalog as $$
begin
  if new.agenda_de is not null then
    if exists (select 1 from agenda.perfis where id = new.agenda_de and agenda_de is not null) then
      raise exception 'A agenda de destino já é compartilhada de outra pessoa' using errcode = 'check_violation';
    end if;
    if exists (select 1 from agenda.perfis where agenda_de = new.id) then
      raise exception 'Esta pessoa é dona de uma agenda compartilhada' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
revoke all on function agenda.perfis_validar_agenda_de() from public, anon, authenticated;
drop trigger if exists perfis_validar_agenda_de on agenda.perfis;
create trigger perfis_validar_agenda_de before insert or update of agenda_de on agenda.perfis
  for each row execute function agenda.perfis_validar_agenda_de();

-- quem é o dono da agenda desta pessoa (ela mesma, se não divide)
create or replace function agenda.dono_agenda(p_user uuid) returns uuid
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select coalesce(p.agenda_de, p.id) from agenda.perfis p where p.id = p_user
$$;
revoke all on function agenda.dono_agenda(uuid) from public, anon;
grant execute on function agenda.dono_agenda(uuid) to authenticated, service_role;

-- fuso de quem criou o compromisso (o perfil é privado; o fuso não é dado sensível)
create or replace function agenda.fuso_de(p_user uuid) returns text
language sql stable security definer set search_path = agenda, pg_catalog as $$
  select p.fuso from agenda.perfis p where p.id = p_user
$$;
revoke all on function agenda.fuso_de(uuid) from public, anon;
grant execute on function agenda.fuso_de(uuid) to authenticated, service_role;

-- a pessoa NÃO escolhe sozinha a agenda de outra: agenda_de só muda pelo banco (admin)
revoke update (agenda_de) on agenda.perfis from authenticated;

-- ---------- RLS de eventos ----------
drop policy if exists "eventos: tudo do próprio" on agenda.eventos;
drop policy if exists "eventos: ver na agenda compartilhada" on agenda.eventos;
drop policy if exists "eventos: criar como si" on agenda.eventos;
drop policy if exists "eventos: editar na agenda compartilhada" on agenda.eventos;
drop policy if exists "eventos: excluir na agenda compartilhada" on agenda.eventos;

create policy "eventos: ver na agenda compartilhada" on agenda.eventos
  for select to authenticated
  using (agenda.dono_agenda(user_id) = agenda.dono_agenda((select auth.uid())));
create policy "eventos: criar como si" on agenda.eventos
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "eventos: editar na agenda compartilhada" on agenda.eventos
  for update to authenticated
  using (agenda.dono_agenda(user_id) = agenda.dono_agenda((select auth.uid())))
  with check (agenda.dono_agenda(user_id) = agenda.dono_agenda((select auth.uid())));
create policy "eventos: excluir na agenda compartilhada" on agenda.eventos
  for delete to authenticated
  using (agenda.dono_agenda(user_id) = agenda.dono_agenda((select auth.uid())));

-- ---------- aviso para todos do grupo ----------
-- Mesma lógica da 0006 (seleção, marcação e reenvios pelas preferências de quem criou);
-- só a saída muda: uma linha por pessoa do grupo, com o user_id dela.
create or replace function agenda.reivindicar_lembretes(lote integer default 200)
returns table (id uuid, user_id uuid, titulo text, descricao text, inicio timestamptz, fuso text, envio integer,
               responsavel text)
language sql security definer set search_path = agenda, pg_catalog as $$
  with alvo as (
    select e.id
    from agenda.eventos e
    join agenda.perfis p on p.id = e.user_id
    where e.status = 'pendente'
      and e.inicio > now() - interval '2 hours'
      and (
        (e.lembrete_enviado_em is null
         and coalesce(e.adiar_ate, e.inicio - make_interval(mins => e.lembrar_min_antes)) <= now())
        or
        (e.lembrete_enviado_em is not null
         and e.lembretes_enviados <= p.max_reenvios
         and e.lembrete_enviado_em <= now() - make_interval(mins => p.reenviar_a_cada_min))
      )
    order by e.inicio
    limit lote
    for update of e skip locked
  ),
  marcados as (
    update agenda.eventos e
       set lembrete_enviado_em = now(),
           adiar_ate = null,
           lembretes_enviados = e.lembretes_enviados + 1
      from alvo
     where e.id = alvo.id
    returning e.id, e.user_id, e.titulo, e.descricao, e.inicio, e.lembretes_enviados, e.responsavel
  )
  select m.id, d.id as user_id, m.titulo, m.descricao, m.inicio, p.fuso, m.lembretes_enviados as envio, m.responsavel
  from marcados m
  join agenda.perfis p on p.id = m.user_id
  join agenda.perfis d on coalesce(d.agenda_de, d.id) = coalesce(p.agenda_de, p.id)
  order by m.inicio, d.id;
$$;
revoke all on function agenda.reivindicar_lembretes(integer) from public, anon, authenticated;
grant execute on function agenda.reivindicar_lembretes(integer) to service_role;

-- ---------- projeção das repetições (igual à 0005; fuso por função) ----------
create or replace function agenda.projetar_ocorrencias(p_de timestamptz, p_ate timestamptz)
returns table (
  serie_id uuid, ocorrencia_n integer, inicio timestamptz, fim timestamptz, titulo text, descricao text,
  lembrar_min_antes integer, recorrencia text, responsavel text
)
language sql stable security invoker set search_path = agenda, pg_catalog as $$
  with ponta as (
    select e.serie_id, e.serie_ancora, e.ocorrencia_n, e.inicio, e.fim, e.titulo, e.descricao,
           e.lembrar_min_antes, e.recorrencia::text as recorrencia, e.responsavel, agenda.fuso_de(e.user_id) as fuso,
           case e.recorrencia when 'diaria' then interval '1 day'
                              when 'semanal' then interval '7 days'
                              else interval '1 month' end as passo
      from agenda.eventos e
     where e.recorrencia is not null
       and e.proxima_gerada_em is null
       and p_ate > p_de and p_ate - p_de <= interval '62 days'
  ),
  candidatas as (
    select pt.*, k,
           ((pt.serie_ancora at time zone pt.fuso) + k * pt.passo) at time zone pt.fuso as data_k
      from ponta pt,
           generate_series(pt.ocorrencia_n + 1, pt.ocorrencia_n + 5000) as k
     where pt.fuso is not null
  )
  select c.serie_id, c.k, c.data_k, c.data_k + (c.fim - c.inicio), c.titulo, c.descricao,
         c.lembrar_min_antes, c.recorrencia, c.responsavel
    from candidatas c
   where c.data_k >= p_de and c.data_k < p_ate
     and c.data_k > greatest(now(), c.inicio)
     and not exists (select 1 from agenda.eventos x
                      where x.serie_id = c.serie_id and x.ocorrencia_n = c.k)
   order by c.data_k;
$$;
revoke all on function agenda.projetar_ocorrencias(timestamptz, timestamptz) from public, anon;
grant execute on function agenda.projetar_ocorrencias(timestamptz, timestamptz) to authenticated;
