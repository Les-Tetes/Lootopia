-- Representative dataset for the database measures of P001-082 (CLAUDE.md, « Mesurer avant d'appliquer »).
-- Load it into an EMPTY, migrated, local database only, never into a shared one:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/scripts/representative-dataset.sql
-- Volume: about ten times the prototype target (cahier § 8: « quelques dizaines de chasses »), so that
-- the plans show how each query grows: 20,000 accounts, 400 hunts of 8 steps, 40,000 participations,
-- 200,000 attempts, 60,000 sessions (half expired), 5,000 reports, 200,000 notifications.
-- Deterministic: setseed() gives the same rows on every run.
BEGIN;

SELECT setseed(0.82);

INSERT INTO utilisateur (email, mdp_hash, pseudo, cgu_acceptees_le, derniere_connexion_le)
SELECT 'player' || n || '@example.test', 'argon2-hash', 'player_' || n,
       now() - (n % 700) * interval '1 day', now() - (n % 90) * interval '1 day'
FROM generate_series(1, 20000) AS n;

INSERT INTO posseder (id_utilisateur, code_role)
SELECT id_utilisateur, 'JOUEUR' FROM utilisateur;

CREATE TEMP TABLE numbered_user AS
SELECT row_number() OVER (ORDER BY id_utilisateur) AS n, id_utilisateur FROM utilisateur;
CREATE INDEX ON numbered_user (n);

INSERT INTO chasse (titre, thematique, visibilite, type_acces, statut, date_apparition, date_publication,
                    duree_estimee, recompense_couronnes, id_organisateur)
SELECT 'Hunt ' || n, 'history', CASE WHEN n % 10 = 0 THEN 'PRIVEE' ELSE 'PUBLIQUE' END, 'LIBRE',
       (CASE WHEN n % 5 = 0 THEN 'BROUILLON' WHEN n % 17 = 0 THEN 'ARCHIVEE' ELSE 'PUBLIEE' END)::statut_chasse,
       CASE WHEN n % 7 = 0 THEN now() + interval '3 days' END,
       CASE WHEN n % 5 <> 0 THEN now() - (n % 365) * interval '1 day' END,
       60 + n % 60, n % 50, (SELECT id_utilisateur FROM numbered_user WHERE numbered_user.n = 1 + (h.n % 200))
FROM generate_series(1, 400) AS h(n);

CREATE TEMP TABLE numbered_hunt AS
SELECT row_number() OVER (ORDER BY id_chasse) AS n, id_chasse FROM chasse;
CREATE INDEX ON numbered_hunt (n);

INSERT INTO etape (ordre, titre, latitude, longitude, mode_validation, id_chasse)
SELECT s, 'Step ' || s, 48.8 + random() / 10, 2.3 + random() / 10, 'POSITION', id_chasse
FROM chasse, generate_series(1, 8) AS s;

-- 100 participants per hunt, each player in two hunts.
INSERT INTO participation (statut, id_utilisateur, id_chasse, score, date_debut)
SELECT (CASE WHEN p % 3 = 0 THEN 'TERMINEE' ELSE 'EN_COURS' END)::statut_participation,
       u.id_utilisateur, h.id_chasse, p % 1000, now() - (p % 300) * interval '1 day'
FROM generate_series(1, 40000) AS p
JOIN numbered_user AS u ON u.n = 1 + (p % 20000)
JOIN numbered_hunt AS h ON h.n = 1 + ((p / 20000 + p) % 400);

-- Five attempts per participation, on the steps of its hunt.
INSERT INTO tentative (statut, id_participation, id_etape, date_tentative)
SELECT (CASE WHEN a = 5 THEN 'CORRECTE' ELSE 'INCORRECTE' END)::statut_tentative, pa.id_participation,
       e.id_etape, now() - a * interval '1 minute'
FROM participation AS pa
CROSS JOIN generate_series(1, 5) AS a
JOIN etape AS e ON e.id_chasse = pa.id_chasse AND e.ordre = a;

-- Three sessions per account, half of them expired.
INSERT INTO session (jeton_hash, date_expiration, id_utilisateur, date_creation)
SELECT md5(u.n || '-' || s), now() + CASE WHEN (u.n + s) % 2 = 0 THEN -1 ELSE 1 END * (u.n % 30) * interval '1 day',
       u.id_utilisateur, now() - (u.n % 60) * interval '1 day'
FROM numbered_user AS u CROSS JOIN generate_series(1, 3) AS s;

-- 5,000 reports on hunts, 5 % still open.
INSERT INTO signalement (motif, statut, id_auteur, id_chasse, date_signalement)
SELECT 'Other', (CASE WHEN r % 20 = 0 THEN 'OUVERT' ELSE 'TRAITE' END)::statut_signalement,
       u.id_utilisateur, h.id_chasse, now() - (r % 500) * interval '1 hour'
FROM generate_series(1, 5000) AS r
JOIN numbered_user AS u ON u.n = 1 + (r * 7 % 20000)
JOIN numbered_hunt AS h ON h.n = 1 + (r % 400);

INSERT INTO notification (type, message, id_utilisateur, date_creation)
SELECT 'HUNT_UPDATE', 'Message ' || x, u.id_utilisateur, now() - x * interval '1 hour'
FROM numbered_user AS u CROSS JOIN generate_series(1, 10) AS x;

COMMIT;

ANALYZE;
