-- Initial schema of Lootopia (specification § 7.2 and § 7.3), applied by `npm run db:migrate`.
-- Until the first production deployment there is no data to keep: a schema change edits this file
-- and local databases are recreated (`docker compose down -v`, then `npm run db:migrate`). After that
-- deployment, this file is frozen and each change is an additive numbered migration (§ 8.9).

-- CreateEnum
CREATE TYPE "statut_compte" AS ENUM ('ACTIF', 'SUSPENDU', 'BANNI', 'ANONYMISE');

-- CreateEnum
CREATE TYPE "statut_demande_orga" AS ENUM ('EN_ATTENTE', 'APPROUVEE', 'REFUSEE');

-- CreateEnum
CREATE TYPE "statut_export" AS ENUM ('EN_COURS', 'DISPONIBLE', 'ECHEC', 'EXPIRE');

-- CreateEnum
CREATE TYPE "statut_chasse" AS ENUM ('BROUILLON', 'PUBLIEE', 'DEPUBLIEE', 'ARCHIVEE', 'SUPPRIMEE');

-- CreateEnum
CREATE TYPE "statut_signalement" AS ENUM ('OUVERT', 'TRAITE', 'REJETE');

-- CreateEnum
CREATE TYPE "statut_participation" AS ENUM ('EN_ATTENTE', 'ACCEPTEE', 'REFUSEE', 'EN_COURS', 'TERMINEE', 'ABANDONNEE', 'EXCLUE');

-- CreateEnum
CREATE TYPE "statut_tentative" AS ENUM ('EN_ATTENTE', 'CORRECTE', 'INCORRECTE');


-- CreateTable
CREATE TABLE "role" (
    "code_role" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("code_role")
);

-- CreateTable
CREATE TABLE "utilisateur" (
    "id_utilisateur" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(254),
    "mdp_hash" TEXT,
    "pseudo" TEXT,
    "avatar_url" TEXT,
    "solde_couronnes" INTEGER NOT NULL DEFAULT 0,
    "statut_compte" "statut_compte" NOT NULL DEFAULT 'ACTIF',
    "fin_suspension" TIMESTAMPTZ(3),
    "motif_sanction" TEXT,
    "cgu_acceptees_le" TIMESTAMPTZ(3) NOT NULL,
    "derniere_connexion_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_creation" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utilisateur_pkey" PRIMARY KEY ("id_utilisateur")
);

-- CreateTable
CREATE TABLE "posseder" (
    "id_utilisateur" UUID NOT NULL,
    "code_role" TEXT NOT NULL,

    CONSTRAINT "posseder_pkey" PRIMARY KEY ("id_utilisateur","code_role")
);

-- CreateTable
CREATE TABLE "session" (
    "id_session" UUID NOT NULL DEFAULT gen_random_uuid(),
    "jeton_hash" TEXT NOT NULL,
    "agent_utilisateur" TEXT,
    "date_creation" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_derniere_utilisation" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_expiration" TIMESTAMPTZ(3) NOT NULL,
    "date_revocation" TIMESTAMPTZ(3),
    "id_utilisateur" UUID NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id_session")
);

-- CreateTable
CREATE TABLE "demande_orga" (
    "id_demande" UUID NOT NULL DEFAULT gen_random_uuid(),
    "motivation" TEXT NOT NULL,
    "statut" "statut_demande_orga" NOT NULL DEFAULT 'EN_ATTENTE',
    "date_demande" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_traitement" TIMESTAMPTZ(3),
    "id_demandeur" UUID NOT NULL,
    "id_admin" UUID,

    CONSTRAINT "demande_orga_pkey" PRIMARY KEY ("id_demande")
);

-- CreateTable
CREATE TABLE "note_orga" (
    "id_note" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contenu" TEXT NOT NULL,
    "date_creation" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_auteur" UUID NOT NULL,
    "id_joueur" UUID NOT NULL,

    CONSTRAINT "note_orga_pkey" PRIMARY KEY ("id_note")
);

-- CreateTable
CREATE TABLE "consentement" (
    "id_consentement" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" TEXT NOT NULL,
    "accorde" BOOLEAN NOT NULL,
    "date_consentement" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_utilisateur" UUID NOT NULL,

    CONSTRAINT "consentement_pkey" PRIMARY KEY ("id_consentement")
);

-- CreateTable
CREATE TABLE "jeton" (
    "id_jeton" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" TEXT NOT NULL,
    "jeton_hash" TEXT NOT NULL,
    "valeur_cible" TEXT,
    "date_expiration" TIMESTAMPTZ(3) NOT NULL,
    "date_utilisation" TIMESTAMPTZ(3),
    "id_utilisateur" UUID NOT NULL,

    CONSTRAINT "jeton_pkey" PRIMARY KEY ("id_jeton")
);

-- CreateTable
CREATE TABLE "demande_export" (
    "id_export" UUID NOT NULL DEFAULT gen_random_uuid(),
    "statut" "statut_export" NOT NULL DEFAULT 'EN_COURS',
    "date_demande" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_generation" TIMESTAMPTZ(3),
    "fichier_url" TEXT,
    "lien_hash" TEXT,
    "lien_expire_le" TIMESTAMPTZ(3),
    "id_utilisateur" UUID NOT NULL,

    CONSTRAINT "demande_export_pkey" PRIMARY KEY ("id_export")
);

-- CreateTable
CREATE TABLE "notification" (
    "id_notification" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "lien_cible" TEXT,
    "date_creation" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_lecture" TIMESTAMPTZ(3),
    "id_utilisateur" UUID NOT NULL,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id_notification")
);

-- CreateTable
CREATE TABLE "journal_audit" (
    "id_action" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type_action" TEXT NOT NULL,
    "type_cible" TEXT NOT NULL,
    "id_cible" TEXT NOT NULL,
    "motif" TEXT,
    "date_action" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_acteur" UUID NOT NULL,

    CONSTRAINT "journal_audit_pkey" PRIMARY KEY ("id_action")
);

-- CreateTable
CREATE TABLE "parametre" (
    "code_parametre" TEXT NOT NULL,
    "valeur" TEXT NOT NULL,
    "date_modification" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_admin" UUID,

    CONSTRAINT "parametre_pkey" PRIMARY KEY ("code_parametre")
);

-- CreateTable
CREATE TABLE "blocage_connexion" (
    "cle" TEXT NOT NULL,
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "premier_echec_le" TIMESTAMPTZ(3) NOT NULL,
    "bloque_jusqu_au" TIMESTAMPTZ(3),

    CONSTRAINT "blocage_connexion_pkey" PRIMARY KEY ("cle")
);

-- CreateTable
CREATE TABLE "chasse" (
    "id_chasse" UUID NOT NULL DEFAULT gen_random_uuid(),
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "visuel_url" TEXT,
    "theme_visuel" TEXT,
    "thematique" TEXT NOT NULL,
    "difficulte" TEXT,
    "duree_estimee" INTEGER,
    "visibilite" TEXT NOT NULL,
    "type_acces" TEXT NOT NULL,
    "code_acces" TEXT,
    "statut" "statut_chasse" NOT NULL DEFAULT 'BROUILLON',
    "zone_depart_libelle" TEXT,
    "zone_depart_latitude" DOUBLE PRECISION,
    "zone_depart_longitude" DOUBLE PRECISION,
    "date_apparition" TIMESTAMPTZ(3),
    "date_debut" TIMESTAMPTZ(3),
    "date_fin" TIMESTAMPTZ(3),
    "nb_places_max" INTEGER,
    "nb_gagnants_max" INTEGER,
    "recompense_couronnes" INTEGER,
    "penalite_indice_s" INTEGER NOT NULL DEFAULT 300,
    "date_publication" TIMESTAMPTZ(3),
    "date_depublication" TIMESTAMPTZ(3),
    "id_organisateur" UUID NOT NULL,

    CONSTRAINT "chasse_pkey" PRIMARY KEY ("id_chasse")
);

-- CreateTable
CREATE TABLE "filtrer" (
    "id_chasse" UUID NOT NULL,
    "id_utilisateur" UUID NOT NULL,
    "type_liste" TEXT NOT NULL,
    "date_ajout" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "filtrer_pkey" PRIMARY KEY ("id_chasse","id_utilisateur")
);

-- CreateTable
CREATE TABLE "signalement" (
    "id_signalement" UUID NOT NULL DEFAULT gen_random_uuid(),
    "motif" TEXT NOT NULL,
    "commentaire" TEXT,
    "statut" "statut_signalement" NOT NULL DEFAULT 'OUVERT',
    "date_signalement" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_traitement" TIMESTAMPTZ(3),
    "id_auteur" UUID NOT NULL,
    "id_chasse" UUID,
    "id_utilisateur_signale" UUID,
    "id_admin" UUID,

    CONSTRAINT "signalement_pkey" PRIMARY KEY ("id_signalement")
);

-- CreateTable
CREATE TABLE "etape" (
    "id_etape" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ordre" INTEGER NOT NULL,
    "titre" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "rayon_validation_m" INTEGER NOT NULL DEFAULT 5,
    "est_cache_finale" BOOLEAN NOT NULL DEFAULT false,
    "mode_validation" TEXT NOT NULL,
    "type_reponse" TEXT,
    "code_qr" TEXT,
    "enigme_question" TEXT,
    "code_attendu" TEXT,
    "essais_max" INTEGER,
    "delai_blocage_min" INTEGER,
    "id_chasse" UUID NOT NULL,

    CONSTRAINT "etape_pkey" PRIMARY KEY ("id_etape")
);

-- CreateTable
CREATE TABLE "option_qcm" (
    "id_option" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ordre" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "est_correcte" BOOLEAN NOT NULL,
    "id_etape" UUID NOT NULL,

    CONSTRAINT "option_qcm_pkey" PRIMARY KEY ("id_option")
);

-- CreateTable
CREATE TABLE "indice" (
    "id_indice" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ordre" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "id_etape" UUID NOT NULL,

    CONSTRAINT "indice_pkey" PRIMARY KEY ("id_indice")
);

-- CreateTable
CREATE TABLE "participation" (
    "id_participation" UUID NOT NULL DEFAULT gen_random_uuid(),
    "statut" "statut_participation" NOT NULL,
    "date_inscription" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_debut" TIMESTAMPTZ(3),
    "date_fin" TIMESTAMPTZ(3),
    "score" INTEGER NOT NULL DEFAULT 0,
    "temps_total_s" INTEGER,
    "temps_neutralise_s" INTEGER NOT NULL DEFAULT 0,
    "rang_arrivee" INTEGER,
    "recompense_attribuee" BOOLEAN NOT NULL DEFAULT false,
    "consentement_gps" BOOLEAN NOT NULL DEFAULT false,
    "consentement_gps_le" TIMESTAMPTZ(3),
    "id_utilisateur" UUID NOT NULL,
    "id_chasse" UUID NOT NULL,

    CONSTRAINT "participation_pkey" PRIMARY KEY ("id_participation")
);

-- CreateTable
CREATE TABLE "valider" (
    "id_participation" UUID NOT NULL,
    "id_etape" UUID NOT NULL,
    "date_validation" TIMESTAMPTZ(3) NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "mode" TEXT NOT NULL,
    "hors_ligne" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "valider_pkey" PRIMARY KEY ("id_participation","id_etape")
);

-- CreateTable
CREATE TABLE "tentative" (
    "id_tentative" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date_tentative" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reponse_texte" TEXT,
    "photo_url" TEXT,
    "statut" "statut_tentative" NOT NULL,
    "id_participation" UUID NOT NULL,
    "id_etape" UUID NOT NULL,
    "id_option" UUID,

    CONSTRAINT "tentative_pkey" PRIMARY KEY ("id_tentative")
);

-- CreateTable
CREATE TABLE "reveler" (
    "id_participation" UUID NOT NULL,
    "id_indice" UUID NOT NULL,
    "date_revelation" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "penalite_s" INTEGER NOT NULL,

    CONSTRAINT "reveler_pkey" PRIMARY KEY ("id_participation","id_indice")
);

-- CreateTable
CREATE TABLE "badge" (
    "id_badge" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nom" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "visuel_url" TEXT,
    "portee" TEXT NOT NULL,
    "condition_obtention" TEXT NOT NULL,
    "date_retrait" TIMESTAMPTZ(3),
    "id_chasse" UUID,

    CONSTRAINT "badge_pkey" PRIMARY KEY ("id_badge")
);

-- CreateTable
CREATE TABLE "obtenir" (
    "id_utilisateur" UUID NOT NULL,
    "id_badge" UUID NOT NULL,
    "date_obtention" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_revocation" TIMESTAMPTZ(3),

    CONSTRAINT "obtenir_pkey" PRIMARY KEY ("id_utilisateur","id_badge")
);

-- CreateIndex
CREATE INDEX "posseder_code_role_idx" ON "posseder"("code_role");

-- CreateIndex
CREATE UNIQUE INDEX "session_jeton_hash_key" ON "session"("jeton_hash");

-- CreateIndex
CREATE INDEX "session_id_utilisateur_idx" ON "session"("id_utilisateur");

-- CreateIndex
CREATE INDEX "demande_orga_id_demandeur_idx" ON "demande_orga"("id_demandeur");

-- CreateIndex
CREATE INDEX "demande_orga_id_admin_idx" ON "demande_orga"("id_admin");

-- CreateIndex
CREATE INDEX "demande_orga_statut_idx" ON "demande_orga"("statut");

-- CreateIndex
CREATE INDEX "note_orga_id_auteur_idx" ON "note_orga"("id_auteur");

-- CreateIndex
CREATE INDEX "note_orga_id_joueur_idx" ON "note_orga"("id_joueur");

-- CreateIndex
-- The current consent of a type is the last row of its history (CU6.1); also the index of the foreign key.
CREATE INDEX "consentement_id_utilisateur_type_date_idx" ON "consentement"("id_utilisateur", "type", "date_consentement" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "jeton_jeton_hash_key" ON "jeton"("jeton_hash");

-- CreateIndex
CREATE INDEX "jeton_id_utilisateur_idx" ON "jeton"("id_utilisateur");

-- CreateIndex
CREATE UNIQUE INDEX "demande_export_lien_hash_key" ON "demande_export"("lien_hash");

-- CreateIndex
CREATE INDEX "demande_export_id_utilisateur_idx" ON "demande_export"("id_utilisateur");

-- CreateIndex
CREATE INDEX "notification_id_utilisateur_date_creation_idx" ON "notification"("id_utilisateur", "date_creation");

-- CreateIndex
CREATE INDEX "journal_audit_id_acteur_idx" ON "journal_audit"("id_acteur");

-- CreateIndex
CREATE INDEX "parametre_id_admin_idx" ON "parametre"("id_admin");

-- CreateIndex
CREATE UNIQUE INDEX "chasse_code_acces_key" ON "chasse"("code_acces");

-- CreateIndex
CREATE INDEX "chasse_id_organisateur_idx" ON "chasse"("id_organisateur");

-- CreateIndex
CREATE INDEX "chasse_statut_idx" ON "chasse"("statut");

-- CreateIndex
CREATE INDEX "filtrer_id_utilisateur_idx" ON "filtrer"("id_utilisateur");

-- CreateIndex
CREATE INDEX "signalement_id_auteur_idx" ON "signalement"("id_auteur");

-- CreateIndex
CREATE INDEX "signalement_id_chasse_idx" ON "signalement"("id_chasse");

-- CreateIndex
CREATE INDEX "signalement_id_utilisateur_signale_idx" ON "signalement"("id_utilisateur_signale");

-- CreateIndex
CREATE INDEX "signalement_id_admin_idx" ON "signalement"("id_admin");

-- CreateIndex
-- Moderation queue (CU8.6, CU8.9, RG-24): the open reports, oldest first, one page at a time:
--   SELECT ... FROM signalement WHERE statut = 'OUVERT' ORDER BY date_signalement, id_signalement LIMIT $1 OFFSET $2
-- A partial index on the open reports gives the rows already sorted, in place of an index on statut
-- (only the open reports are ever looked up by status). Measured on the representative dataset
-- (apps/api/scripts/representative-dataset.sql, 5,000 reports, 5 % open): median 0.34 ms -> 0.09 ms.
-- The query must repeat the predicate statut = 'OUVERT' for PostgreSQL to use this index.
CREATE INDEX "signalement_ouvert_date_idx" ON "signalement" ("date_signalement", "id_signalement")
WHERE "statut" = 'OUVERT';

-- One position per parent (RG-08 relies on the order): the unique constraint is deferred so a reordering
-- can swap positions inside one transaction; its index also serves the ordered reads.
-- Consequences of DEFERRABLE, for the three constraints below (etape, option_qcm, indice): a duplicate
-- is reported by the COMMIT (or SET CONSTRAINTS ... IMMEDIATE), not by the offending statement, so the
-- code that writes these tables must catch SQLSTATE 23505 around the whole database.transaction(...)
-- call, not around a single tx.query; and INSERT ... ON CONFLICT cannot use these constraints
-- (PostgreSQL refuses a deferrable arbiter).
ALTER TABLE "etape" ADD CONSTRAINT "etape_id_chasse_ordre_key" UNIQUE ("id_chasse", "ordre") DEFERRABLE INITIALLY DEFERRED;

-- Same deferred position constraint as etape (see the note above on 23505 at COMMIT).
ALTER TABLE "option_qcm" ADD CONSTRAINT "option_qcm_id_etape_ordre_key" UNIQUE ("id_etape", "ordre") DEFERRABLE INITIALLY DEFERRED;

-- Same deferred position constraint as etape (see the note above on 23505 at COMMIT).
ALTER TABLE "indice" ADD CONSTRAINT "indice_id_etape_ordre_key" UNIQUE ("id_etape", "ordre") DEFERRABLE INITIALLY DEFERRED;

-- CreateIndex
CREATE UNIQUE INDEX "participation_id_utilisateur_id_chasse_key" ON "participation"("id_utilisateur", "id_chasse");

-- CreateIndex
CREATE UNIQUE INDEX "participation_id_chasse_rang_arrivee_key" ON "participation"("id_chasse", "rang_arrivee");

-- CreateIndex
CREATE INDEX "valider_id_etape_idx" ON "valider"("id_etape");

-- CreateIndex
CREATE INDEX "tentative_id_participation_id_etape_idx" ON "tentative"("id_participation", "id_etape");

-- CreateIndex
CREATE INDEX "tentative_id_etape_idx" ON "tentative"("id_etape");

-- CreateIndex
CREATE INDEX "tentative_id_option_idx" ON "tentative"("id_option");

-- CreateIndex
CREATE INDEX "tentative_statut_idx" ON "tentative"("statut");

-- CreateIndex
CREATE INDEX "reveler_id_indice_idx" ON "reveler"("id_indice");

-- CreateIndex
CREATE INDEX "badge_id_chasse_idx" ON "badge"("id_chasse");

-- CreateIndex
CREATE INDEX "obtenir_id_badge_idx" ON "obtenir"("id_badge");

-- AddForeignKey
ALTER TABLE "posseder" ADD CONSTRAINT "posseder_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posseder" ADD CONSTRAINT "posseder_code_role_fkey" FOREIGN KEY ("code_role") REFERENCES "role"("code_role") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demande_orga" ADD CONSTRAINT "demande_orga_id_demandeur_fkey" FOREIGN KEY ("id_demandeur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demande_orga" ADD CONSTRAINT "demande_orga_id_admin_fkey" FOREIGN KEY ("id_admin") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note_orga" ADD CONSTRAINT "note_orga_id_auteur_fkey" FOREIGN KEY ("id_auteur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note_orga" ADD CONSTRAINT "note_orga_id_joueur_fkey" FOREIGN KEY ("id_joueur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentement" ADD CONSTRAINT "consentement_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jeton" ADD CONSTRAINT "jeton_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demande_export" ADD CONSTRAINT "demande_export_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_audit" ADD CONSTRAINT "journal_audit_id_acteur_fkey" FOREIGN KEY ("id_acteur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parametre" ADD CONSTRAINT "parametre_id_admin_fkey" FOREIGN KEY ("id_admin") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chasse" ADD CONSTRAINT "chasse_id_organisateur_fkey" FOREIGN KEY ("id_organisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filtrer" ADD CONSTRAINT "filtrer_id_chasse_fkey" FOREIGN KEY ("id_chasse") REFERENCES "chasse"("id_chasse") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filtrer" ADD CONSTRAINT "filtrer_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signalement" ADD CONSTRAINT "signalement_id_auteur_fkey" FOREIGN KEY ("id_auteur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signalement" ADD CONSTRAINT "signalement_id_chasse_fkey" FOREIGN KEY ("id_chasse") REFERENCES "chasse"("id_chasse") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signalement" ADD CONSTRAINT "signalement_id_utilisateur_signale_fkey" FOREIGN KEY ("id_utilisateur_signale") REFERENCES "utilisateur"("id_utilisateur") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signalement" ADD CONSTRAINT "signalement_id_admin_fkey" FOREIGN KEY ("id_admin") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etape" ADD CONSTRAINT "etape_id_chasse_fkey" FOREIGN KEY ("id_chasse") REFERENCES "chasse"("id_chasse") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "option_qcm" ADD CONSTRAINT "option_qcm_id_etape_fkey" FOREIGN KEY ("id_etape") REFERENCES "etape"("id_etape") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indice" ADD CONSTRAINT "indice_id_etape_fkey" FOREIGN KEY ("id_etape") REFERENCES "etape"("id_etape") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participation" ADD CONSTRAINT "participation_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participation" ADD CONSTRAINT "participation_id_chasse_fkey" FOREIGN KEY ("id_chasse") REFERENCES "chasse"("id_chasse") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "valider" ADD CONSTRAINT "valider_id_participation_fkey" FOREIGN KEY ("id_participation") REFERENCES "participation"("id_participation") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "valider" ADD CONSTRAINT "valider_id_etape_fkey" FOREIGN KEY ("id_etape") REFERENCES "etape"("id_etape") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentative" ADD CONSTRAINT "tentative_id_participation_fkey" FOREIGN KEY ("id_participation") REFERENCES "participation"("id_participation") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentative" ADD CONSTRAINT "tentative_id_etape_fkey" FOREIGN KEY ("id_etape") REFERENCES "etape"("id_etape") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentative" ADD CONSTRAINT "tentative_id_option_fkey" FOREIGN KEY ("id_option") REFERENCES "option_qcm"("id_option") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reveler" ADD CONSTRAINT "reveler_id_participation_fkey" FOREIGN KEY ("id_participation") REFERENCES "participation"("id_participation") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reveler" ADD CONSTRAINT "reveler_id_indice_fkey" FOREIGN KEY ("id_indice") REFERENCES "indice"("id_indice") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "badge" ADD CONSTRAINT "badge_id_chasse_fkey" FOREIGN KEY ("id_chasse") REFERENCES "chasse"("id_chasse") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obtenir" ADD CONSTRAINT "obtenir_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "utilisateur"("id_utilisateur") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obtenir" ADD CONSTRAINT "obtenir_id_badge_fkey" FOREIGN KEY ("id_badge") REFERENCES "badge"("id_badge") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Constraints of the specification (§ 7.3, RG-24) beyond keys and foreign keys.

-- E-mail addresses are unique whatever their case (Alice@x.fr and alice@x.fr collide).
CREATE UNIQUE INDEX "utilisateur_email_lower_key" ON "utilisateur"(lower("email"));

-- Nicknames are unique whatever their case (CU6.1, CU7.7); NULL once the account is anonymized.
-- A nickname generated by an admin reset (CU8.9) can collide: the generator retries on a unique violation.
CREATE UNIQUE INDEX "utilisateur_pseudo_lower_key" ON "utilisateur"(lower("pseudo"));

-- The access check of an avatar file (GET /files/{id}) looks the URL up (CU6.1).
CREATE INDEX "utilisateur_avatar_url_idx" ON "utilisateur"("avatar_url");

-- An anonymized account has no e-mail, password, nickname or avatar; any other account has an e-mail,
-- a password and a nickname (RG-03). Sanction fields are kept (team decision). An OAuth2 sign-in without
-- password (after the MVP) will have to relax this constraint.
ALTER TABLE "utilisateur" ADD CONSTRAINT "utilisateur_donnees_nominatives" CHECK (
    ("statut_compte" = 'ANONYMISE'
        AND "email" IS NULL AND "mdp_hash" IS NULL AND "pseudo" IS NULL AND "avatar_url" IS NULL)
    OR ("statut_compte" <> 'ANONYMISE'
        AND "email" IS NOT NULL AND "mdp_hash" IS NOT NULL AND "pseudo" IS NOT NULL));

-- A granted GPS consent is dated (RG-05).
ALTER TABLE "participation" ADD CONSTRAINT "participation_consentement_gps_date"
    CHECK (NOT "consentement_gps" OR "consentement_gps_le" IS NOT NULL);

-- A validation position is kept or erased as a whole (RG-03, § 8.7).
ALTER TABLE "valider" ADD CONSTRAINT "valider_coordonnees_completes"
    CHECK (("latitude" IS NULL) = ("longitude" IS NULL));

-- Consents (§ 8.7) and the audit log (RG-13) are append-only histories kept as proof: a row is never
-- rewritten (a consent withdrawal is a new row), only deleted by the purge. Every UPDATE and TRUNCATE
-- is rejected, the ON UPDATE CASCADE of the user key included: a later data migration on these tables
-- must disable the triggers explicitly around it. The function reads no table: search_path is irrelevant.
CREATE FUNCTION "reject_history_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: % rejected, insert a new row instead', TG_TABLE_NAME, TG_OP;
END;
$$;
CREATE TRIGGER "consent_append_only" BEFORE UPDATE ON "consentement"
    FOR EACH ROW EXECUTE FUNCTION "reject_history_change"();
CREATE TRIGGER "consent_no_truncate" BEFORE TRUNCATE ON "consentement"
    FOR EACH STATEMENT EXECUTE FUNCTION "reject_history_change"();
CREATE TRIGGER "audit_log_append_only" BEFORE UPDATE ON "journal_audit"
    FOR EACH ROW EXECUTE FUNCTION "reject_history_change"();
CREATE TRIGGER "audit_log_no_truncate" BEFORE TRUNCATE ON "journal_audit"
    FOR EACH STATEMENT EXECUTE FUNCTION "reject_history_change"();

-- A consent is dated by the database at insertion: the application cannot back-date one.
-- clock_timestamp(), not the start of the transaction: a save that waited for the lock of the account
-- row (CU6.1) is dated after the one it waited for. The column keeps milliseconds, so the date is also
-- at least 1 ms after the previous row of the same user and type: the last row is always the current choice.
CREATE FUNCTION "set_consent_date"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    previous TIMESTAMPTZ;
BEGIN
    SELECT max("date_consentement") INTO previous FROM "consentement"
        WHERE "id_utilisateur" = NEW."id_utilisateur" AND "type" = NEW."type";
    NEW."date_consentement" := GREATEST(clock_timestamp(), previous + interval '1 millisecond');
    RETURN NEW;
END;
$$;
CREATE TRIGGER "consent_dated_now" BEFORE INSERT ON "consentement"
    FOR EACH ROW EXECUTE FUNCTION "set_consent_date"();

-- A report targets a hunt or a user account: exactly one of the two.
ALTER TABLE "signalement" ADD CONSTRAINT "signalement_une_seule_cible"
    CHECK (("id_chasse" IS NULL) <> ("id_utilisateur_signale" IS NULL));

-- A user cannot report their own account.
ALTER TABLE "signalement" ADD CONSTRAINT "signalement_pas_auto_signalement"
    CHECK ("id_utilisateur_signale" IS DISTINCT FROM "id_auteur");

-- Numeric domains of the specification (§ 7.2): counters and durations are not negative,
-- limits are positive, coordinates are valid WGS 84 values.
ALTER TABLE "utilisateur" ADD CONSTRAINT "utilisateur_solde_couronnes_positif" CHECK ("solde_couronnes" >= 0);
ALTER TABLE "chasse"
    ADD CONSTRAINT "chasse_valeurs_positives" CHECK (
        "penalite_indice_s" >= 0 AND "recompense_couronnes" >= 0 AND "duree_estimee" > 0
        AND "nb_places_max" > 0 AND "nb_gagnants_max" > 0),
    ADD CONSTRAINT "chasse_zone_depart_coordonnees" CHECK (
        "zone_depart_latitude" BETWEEN -90 AND 90 AND "zone_depart_longitude" BETWEEN -180 AND 180);
ALTER TABLE "etape"
    ADD CONSTRAINT "etape_valeurs_positives" CHECK (
        "rayon_validation_m" > 0 AND "essais_max" > 0 AND "delai_blocage_min" >= 0),
    ADD CONSTRAINT "etape_coordonnees" CHECK (
        "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);
ALTER TABLE "valider" ADD CONSTRAINT "valider_coordonnees" CHECK (
    "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);
ALTER TABLE "participation" ADD CONSTRAINT "participation_valeurs_positives" CHECK (
    "score" >= 0 AND "temps_total_s" >= 0 AND "temps_neutralise_s" >= 0 AND "rang_arrivee" >= 1);
ALTER TABLE "reveler" ADD CONSTRAINT "reveler_penalite_positive" CHECK ("penalite_s" >= 0);

-- One OPEN report per (author, hunt) and per (author, reported user).
CREATE UNIQUE INDEX "signalement_ouvert_auteur_chasse_key" ON "signalement"("id_auteur", "id_chasse")
    WHERE "statut" = 'OUVERT' AND "id_chasse" IS NOT NULL;
CREATE UNIQUE INDEX "signalement_ouvert_auteur_utilisateur_key" ON "signalement"("id_auteur", "id_utilisateur_signale")
    WHERE "statut" = 'OUVERT' AND "id_utilisateur_signale" IS NOT NULL;

-- One export in progress per user (CU6.2: a new request is refused while one is running).
CREATE UNIQUE INDEX "demande_export_en_cours_utilisateur_key" ON "demande_export"("id_utilisateur")
    WHERE "statut" = 'EN_COURS';

-- Reference data: the three roles and the crown reward ceiling of a hunt (RG-25).
INSERT INTO "role" ("code_role", "libelle") VALUES
    ('JOUEUR', 'Joueur'),
    ('ORGANISATEUR', 'Organisateur'),
    ('ADMINISTRATEUR', 'Administrateur');

INSERT INTO "parametre" ("code_parametre", "valeur") VALUES ('PLAFOND_COURONNES_CHASSE', '50');

-- A setting is dated by the database at each change (RG-25: when the crown ceiling changed).
CREATE FUNCTION "set_setting_modification_date"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW."date_modification" := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "setting_dated_now" BEFORE UPDATE ON "parametre"
    FOR EACH ROW EXECUTE FUNCTION "set_setting_modification_date"();

-- Closed lists of codes, taken from the specification, enforced by the database like the statuses
-- (enum types above). A CHECK constraint is used rather than an enum type: adding a code later is
-- a constraint swap, without rewriting the column. Codes still undefined in the specification
-- (chasse.difficulte, notification.type) stay free text.
ALTER TABLE "chasse" ADD CONSTRAINT "chasse_visibilite_code"
    CHECK ("visibilite" IN ('PUBLIQUE', 'PRIVEE')); -- § 5.3: public or private hunt
ALTER TABLE "chasse" ADD CONSTRAINT "chasse_type_acces_code"
    CHECK ("type_acces" IN ('LIBRE', 'SUR_VALIDATION')); -- § 5.2: open or approved by the organiser (CU2.4)
ALTER TABLE "etape" ADD CONSTRAINT "etape_mode_validation_code"
    CHECK ("mode_validation" IN ('POSITION', 'CODE', 'REPONSE')); -- RG-06
ALTER TABLE "etape" ADD CONSTRAINT "etape_type_reponse_code"
    CHECK ("type_reponse" IN ('TEXTE', 'QCM', 'PHOTO')); -- RG-06 (empty outside the answer mode)
ALTER TABLE "valider" ADD CONSTRAINT "valider_mode_code"
    CHECK ("mode" IN ('POSITION', 'CODE', 'REPONSE')); -- RG-06, RG-07
ALTER TABLE "indice" ADD CONSTRAINT "indice_type_code"
    CHECK ("type" IN ('TEXTE', 'IMAGE', 'ZONE')); -- CU3.2: text, image or area on the map
ALTER TABLE "filtrer" ADD CONSTRAINT "filtrer_type_liste_code"
    CHECK ("type_liste" IN ('AUTORISE', 'BLOQUE')); -- § 5.3: whitelist and blacklist
ALTER TABLE "badge" ADD CONSTRAINT "badge_portee_code"
    CHECK ("portee" IN ('GLOBALE', 'CHASSE')); -- CU8.7 global badge, § 5.3 badge of a hunt
ALTER TABLE "consentement" ADD CONSTRAINT "consentement_type_code"
    CHECK ("type" IN ('GEOLOCALISATION', 'NOTIFICATIONS_EMAIL')); -- RG-05, RG-26, CU6.1
ALTER TABLE "jeton" ADD CONSTRAINT "jeton_type_code"
    CHECK ("type" IN ('REINITIALISATION_MDP', 'CHANGEMENT_EMAIL')); -- CU1.4, CU1.5, CU6.1
