-- Agenda por Voz — 0015: OS básica — fechar exige só as fotos
--
-- O formulário da OS passou a ser básico (Funcionário, Problema, Relato e foto do antes).
-- Regra de fechamento pedida: "só fecha quando mandar a foto do problema resolvido".
-- Continua garantido pelo trigger os_validar: ≥1 foto de ANTES e ≥1 de DEPOIS (resolvido)
-- e checklist sem pendência (OS básica não tem checklist).
-- Sai a exigência de descrever o serviço executado (campo opcional agora).
--
-- Mapa dos campos usados pela OS básica:
--   Funcionário → os_ordens.tecnico · Problema → os_ordens.problema · Relato → os_ordens.observacoes

alter table agenda.os_ordens drop constraint os_concluida_tem_servico;

comment on column agenda.os_ordens.tecnico     is 'OS básica: Funcionário responsável (texto livre; sugestões = perfis.equipe)';
comment on column agenda.os_ordens.problema    is 'OS básica: Problema (resumo)';
comment on column agenda.os_ordens.observacoes is 'OS básica: Relato do problema';
comment on table  agenda.os_ordens is 'Ordens de serviço. Fechar (concluida) exige foto de ANTES e do problema resolvido (DEPOIS) — trigger os_validar. Concluídas = Arquivo (só leitura).';
