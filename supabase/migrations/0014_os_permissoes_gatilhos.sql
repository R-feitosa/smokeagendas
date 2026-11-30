-- Agenda por Voz — 0014: funções de gatilho da OS não ficam executáveis por ninguém
--
-- Apontado pelo Security Advisor do Supabase após a 0012/0013 (lint 0028/0029).
-- Não era explorável (anon não tem USAGE no schema agenda e o Postgres recusa chamar
-- função de gatilho fora de gatilho), mas o certo é não conceder: em schema novo as
-- funções nascem com EXECUTE para PUBLIC. Gatilhos continuam disparando normalmente
-- (o EXECUTE só é conferido ao criar o gatilho, não a cada disparo).
--
-- Ficam liberadas para `authenticated`, de propósito:
--   os_definir_membro / os_remover_membro / os_minhas_equipes  → chamadas pelo app (checam gestor)
--   os_papel / os_pode_acessar / os_caminho_liberado            → usadas dentro das policies (RLS)
--   os_checklist_valido                                         → usada na CHECK da tabela

revoke all on function agenda.os_antes_inserir()       from public, anon, authenticated;
revoke all on function agenda.os_validar()             from public, anon, authenticated;
revoke all on function agenda.os_validar_equipe()      from public, anon, authenticated;
revoke all on function agenda.os_registrar_historico() from public, anon, authenticated;
revoke all on function agenda.os_fotos_controlar()     from public, anon, authenticated;
revoke all on function agenda.os_fotos_imutavel()      from public, anon, authenticated;

revoke all on function agenda.os_checklist_valido(jsonb) from public, anon;
grant execute on function agenda.os_checklist_valido(jsonb) to authenticated, service_role;
