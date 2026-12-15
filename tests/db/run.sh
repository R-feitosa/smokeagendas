#!/usr/bin/env bash
# Para cada *_test.sql: cria um banco descartável, aplica o shim + migrations e roda.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres npm run test:db
set -euo pipefail
cd "$(dirname "$0")/../.."
# sem os avisos de "drop ... if exists" das migrations idempotentes (erros continuam aparecendo)
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
falhas=0
for teste in tests/db/*_test.sql; do
  DB="agenda_test_$$_$(basename "$teste" .sql)"
  createdb "$DB"
  echo "== $teste"
  if psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/_shim_supabase.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0001_init.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/_shim_0002.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0003_recorrencia_reenvio.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0004_projecao_recorrencia.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0005_equipe.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0006_responsavel_no_lembrete.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0007_apartamentos.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0008_casas_temporada.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0010_vistorias.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0011_vistoria_temporada.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/_shim_storage.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0012_os.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0013_os_equipe_checklist_assinatura.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0014_os_permissoes_gatilhos.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0015_os_fechar_so_com_foto.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0016_os_apartamento.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0017_os_gastos.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0018_vistoria_fotos_basica.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0019_renomeia_escritorio.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0020_os_predio.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0021_agenda_compartilhada.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0022_compartilha_tudo.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0023_eventos_auditorio.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0024_contratos.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0025_estoque.sql \
     && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$teste"; then :; else falhas=$((falhas + 1)); fi
  dropdb --if-exists "$DB"
done
[ "$falhas" -eq 0 ] || { echo "$falhas arquivo(s) de teste falharam"; exit 1; }
