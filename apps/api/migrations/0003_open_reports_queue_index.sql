-- Moderation queue (CU8.6, CU8.9, RG-24): the open reports, oldest first, one page at a time:
--   SELECT ... FROM signalement WHERE statut = 'OUVERT' ORDER BY date_signalement, id_signalement LIMIT $1 OFFSET $2
-- A partial index on the open reports gives the rows already sorted, and replaces the index on statut
-- (only the open reports are ever looked up by status). Measured on the representative dataset
-- (apps/api/scripts/representative-dataset.sql, 5,000 reports, 5 % open): median 0.34 ms -> 0.09 ms.
-- The query must repeat the predicate statut = 'OUVERT' for PostgreSQL to use this index.
CREATE INDEX "signalement_ouvert_date_idx" ON "signalement" ("date_signalement", "id_signalement")
WHERE "statut" = 'OUVERT';

DROP INDEX "signalement_statut_idx";
