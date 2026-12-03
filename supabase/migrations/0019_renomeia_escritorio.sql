-- Agenda por Voz — 0019: "Escritório Moradas" passa a se chamar "Escritório Roneely Feitosa"
--
-- Pedido de 02/12/2026. Só o nome muda (id, unidade, status, histórico, vistorias e OS
-- continuam ligados ao mesmo imóvel). A carga da 0008 foi atualizada com o nome novo para
-- que reaplicá-la não recrie o nome antigo.
-- Idempotente: se o nome novo já existir, não faz nada.

update agenda.predios
   set nome = 'Escritório Roneely Feitosa'
 where nome = 'Escritório Moradas'
   and not exists (select 1 from agenda.predios where nome = 'Escritório Roneely Feitosa');
