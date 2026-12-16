---
title: LOOTOPIA
subtitle: Cahier des charges du prototype
description: Plateforme de création et de participation à des chasses au trésor géolocalisées
client: Out of Cache
objet: Cadrage, spécifications et organisation du prototype (MVP) – projet M2
version: Version 5 – 11 décembre 2026, modifiée le 15 décembre 2026 (annexe C)
equipe: Kyllian RONNE, Keryan HOUSSIN, Isabelle KIM, Tomas MARTINEAU
lang: fr
---

# 1. Contexte et enjeux

## 1.1 Contexte

Out of Cache a mandaté le studio pour réaliser un prototype de Lootopia, une plateforme de création et de participation à des chasses au trésor géolocalisées. Ce prototype doit démontrer la faisabilité et l'intérêt du concept, afin que le client puisse décider de la suite à donner au projet.

Le projet part de zéro : aucun code, backlog ni architecture n'est repris d'un travail antérieur. Le besoin exprimé par le client dépasse volontairement ce qu'une équipe peut livrer dans le temps imparti. L'enjeu principal est donc de retenir un périmètre réaliste et de justifier ce qui en est écarté.

## 1.2 Positionnement

Le MVP relève du développement de produit : un nouvel outil numérique destiné à un public qui pratique déjà la chasse au trésor. L'offre destinée aux partenaires relève de la diversification et interviendra dans un second temps.

## 1.3 Contribution à l'ODD 9

Le projet s'inscrit dans l'objectif de développement durable n° 9 (industrie, innovation et infrastructure) sur trois points :

- **Innovation numérique accessible :** une PWA unique fonctionne sur tous les appareils, sans passer par les magasins d'applications.
- **Infrastructure sobre et ouverte :** cartographie OpenStreetMap et briques open source, sans service propriétaire coûteux.
- **Valorisation des territoires :** les chasses peuvent mettre en avant le patrimoine local, ce qui ouvre la voie à des partenariats institutionnels.

## 1.4 Modèle économique : pistes à arbitrer

Le prototype ne génère aucun revenu et n'a pas à en générer : il sert à décider. Les partenaires étant écartés du MVP (§ 3.2), trois pistes de revenu restent ouvertes pour la suite. Le studio n'en retient aucune à ce stade : l'arbitrage appartient au client et sera préparé dans le bilan du jalon 5.

| **Piste**                    | **Principe**                                                                                                                                                                  | **Ce que le prototype permet d'en dire**                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Abonnement des organisateurs | Le jeu reste gratuit pour les joueurs ; les organisateurs professionnels (offices de tourisme, collectivités, établissements scolaires, entreprises) paient une offre dédiée. | Le rôle Organisateur est déjà attribué par un administrateur (RG-02) : une offre payante s'y greffe sans changer le parcours du joueur. |
| Chasses payantes             | L'organisateur fixe un prix d'inscription ; la plateforme prélève une commission.                                                                                             | Demande un module de paiement, absent du prototype.                                                                                     |
| Partenariats et sponsoring   | Annonces et coupons proposés par des partenaires le long des parcours.                                                                                                        | Volet écarté du MVP (§ 3.2) ; il s'ajoute sans toucher à la fonction première.                                                          |

# 2. Objectifs et critères de réussite

## 2.1 Objectifs

Le MVP prend la forme d'une PWA (Progressive Web App). Il doit démontrer, sur un parcours complet, la création d'une chasse par un organisateur et sa réalisation sur le terrain par un joueur. Les objectifs sont classés par priorité :

| **Priorité** | **Objectif**                   | **Contenu**                                                                                                           |
| :----------: | ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
|      1       | Parcours de jeu sur le terrain | Carte en temps réel, validation des étapes (position, code ou réponse), récompense finale, fonctionnement hors-ligne. |
|      2       | Création de chasses            | Création en plusieurs étapes sur ordinateur, positionnement des repères sur mobile, publication.                      |
|      3       | Sécurité et conformité         | Gestion des rôles (RBAC), respect du RGPD : consentement à la géolocalisation, droit à l'effacement.                  |
|      4       | Gamification et administration | Badges, classements, monnaie virtuelle, modération.                                                                   |

## 2.2 Critères de réussite

Le prototype est jugé réussi si les critères suivants sont démontrés de bout en bout, sans intervention en dehors de l'interface :

| **Réf.** | **Condition de validation observable**                                                                                                                                                                                                                                                                                                                                                                                                             | **Mode de vérification**                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| CR-1     | Un utilisateur crée un compte, se connecte (JWT), et tout accès d'un Joueur à une route Organisateur ou Administrateur retourne 403 Forbidden.                                                                                                                                                                                                                                                                                                     | Tests d'intégration Jest (guards et authentification, RG-01, RG-17) + scénario Playwright.                                            |
| CR-2     | Un joueur consulte uniquement les chasses PUBLIEE (ou rejoint une chasse privée via son code) sans voir les BROUILLON.                                                                                                                                                                                                                                                                                                                             | Tests API Jest (RG-10) + test E2E Playwright.                                                                                         |
| CR-3     | Un organisateur crée une chasse, ajoute au moins 1 étape et 1 cache finale, publie et obtient un QR code ou lien partageable ; une chasse incomplète est refusée.                                                                                                                                                                                                                                                                                  | Tests unitaires/intégration Jest (RG-09, RG-10) + démonstration.                                                                      |
| CR-4     | Le joueur progresse étape par étape (GPS, code ou énigme), débloque les indices dans l'ordre et sa progression persiste après rechargement de la page.                                                                                                                                                                                                                                                                                             | Tests Jest (RG-06, RG-08, RG-15) + test E2E Playwright avec mock de géolocalisation.                                                  |
| CR-5     | La validation de la cache finale termine la participation une seule fois, crédite les couronnes et badges dans l'inventaire et met à jour le classement.                                                                                                                                                                                                                                                                                           | Tests d'intégration Jest (RG-21) + démonstration en direct.                                                                           |
| CR-6     | L'organisateur suit l'avancement des inscrits et gère ses listes et notes privées ; l'admin traite une demande de rôle ou modère une chasse.                                                                                                                                                                                                                                                                                                       | Tests API Jest (cloisonnement RG-11 et RG-16, demande de rôle RG-02, modération RG-14 et RG-23) + démonstration.                      |
| CR-7     | Sur la branche principale, tous les jobs du pipeline sont au vert : aucun secret détecté, aucune vulnérabilité critique ou élevée, couverture de lignes de l'API ≥ 70 %. L'export RGPD génère l'archive attendue. Le score d'accessibilité Lighthouse est ≥ 90 / 100 sur les trois écrans clés (connexion, catalogue, écran de jeu) et trois vérifications WCAG/RGAA y sont validées : contrastes, navigation au clavier, alternatives textuelles. | Pipeline GitHub Actions (quality, security, test, build, e2e) + audit Lighthouse / jsx-a11y + test d'intégration de l'export (CU6.2). |

CR-1 à CR-6 sont des scénarios fonctionnels ; CR-7 est un critère de qualité. Les seuils chiffrés de CR-7 sont repris au § 11.

## 2.3 Recette et décision de poursuite

La recette se déroule en deux temps :

- **Pré-recette interne (jalon 4).** L'équipe déroule CR-1 à CR-7 sur l'environnement de démonstration, avec le jeu de données du § 11.3, et corrige les écarts.
- **Recette client (jalon 5).** Out of Cache valide chaque critère en séance de démonstration. Le résultat est consigné dans un procès-verbal de recette, signé par le client et par le référent du jalon (§ 9.3) : pour chaque critère, « validé », « validé avec réserve » ou « refusé », avec la réserve éventuelle.

Les indicateurs de valeur (§ 2.4) ne sont pas mesurés pendant le prototype. La décision de poursuite repose donc sur les critères de réussite, selon la grille suivante. Elle reste une proposition du studio : la décision appartient au client.

| **Résultat de la recette**                             | **Lecture proposée**                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| CR-1 à CR-7 validés                                    | Faisabilité démontrée : poursuite recommandée, sur la base des évolutions listées au bilan.                |
| CR-1 à CR-5 validés, réserve ou refus sur CR-6 ou CR-7 | Faisabilité démontrée sur le cœur du jeu : poursuite possible, sous réserve de lever les écarts constatés. |
| Un critère parmi CR-1 à CR-5 refusé                    | Le parcours complet n'est pas démontré : nouveau cadrage ou arrêt.                                         |

## 2.4 Indicateurs de valeur

Au-delà de la faisabilité, l'intérêt du concept se mesure à l'usage. Les indicateurs ci-dessous sont définis dès maintenant, pour que le modèle de données (§ 7) permette de les calculer sans développement supplémentaire. Leur mesure et leurs seuils supposent des joueurs réels : ils relèvent d'une phase d'expérimentation postérieure au prototype, à décider au jalon 5.

| **Indicateur**           | **Définition**                                                       | **Source**                       |
| ------------------------ | -------------------------------------------------------------------- | -------------------------------- |
| Chasses publiées         | Nombre de chasses passées au statut PUBLIEE sur la période.          | CHASSE.date_publication          |
| Taux de complétion       | Participations terminées rapportées aux participations commencées.   | PARTICIPATION.statut, date_debut |
| Taux d'abandon           | Participations abandonnées rapportées aux participations commencées. | PARTICIPATION.statut             |
| Durée d'une partie       | Médiane du temps total des participations terminées.                 | PARTICIPATION.temps_total_s      |
| Recours aux indices      | Nombre moyen d'indices révélés par participation terminée.           | REVELER                          |
| Usage du hors-ligne      | Part des validations faites sans réseau.                             | VALIDER.hors_ligne               |
| Satisfaction des joueurs | Questionnaire en fin de parcours, hors application.                  | Enquête                          |

# 3. Périmètre

## 3.1 Fonctionnalités retenues

- **Comptes et rôles :** inscription, connexion, profil, suppression du compte, demande de rôle Organisateur ; trois rôles (Joueur, Organisateur, Administrateur).
- **Création de chasses :** étapes, indices, repères, cache finale, personnalisation, publication, gestion des inscriptions, whitelist et blacklist.
- **Jeu sur le terrain :** catalogue, inscription, carte et géolocalisation en temps réel, validation des étapes, mode hors-ligne.
- **Gamification :** badges globaux et personnalisés, classements, monnaie virtuelle, inventaire.
- **Administration :** modération des comptes et des chasses, traitement des demandes de rôle Organisateur et des signalements, gestion des succès, tableaux de bord.
- **Accessibilité :** au moins trois vérifications démontrées sur le prototype : les contrastes, la navigation au clavier et les alternatives textuelles.

## 3.2 Exclusions et renoncements

| **Élément écarté**        | **Justification**                                                                                                                                                                                      | **Évolution possible**                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Partenaires et sponsoring | Le persona « Partenaire » est identifié, mais l'interface B2B (publicité, coupons) ne contribue pas à démontrer la faisabilité du concept.                                                             | Des annonces pourront être ajoutées sans toucher à la fonction première, la chasse au trésor.                                          |
| Réalité augmentée         | Écartée pour sécuriser une première version fonctionnelle, centrée sur la géolocalisation et la carte en 2D.                                                                                           | L'architecture retenue permet de l'ajouter sans modifier le comportement de l'application, à la manière de Live View dans Google Maps. |
| SEO avancé                | La PWA reste indexable, mais l'accès se fait surtout par lien direct, QR code ou application installée. Aucun temps n'est alloué au référencement technique ni au contenu marketing.                   | À traiter lors d'une mise sur le marché.                                                                                               |
| Notifications push        | Les notifications passent par l'application et par e-mail (RG-26). Le push du navigateur exige, sur iOS, que la PWA soit installée sur l'écran d'accueil (R07) : il n'apporte rien à la démonstration. | À ajouter au centre de notifications existant, sans changer les événements notifiés.                                                   |
| Paiement                  | Aucun flux financier dans le prototype : les couronnes sont une monnaie de jeu, sans valeur marchande.                                                                                                 | Dépend de la piste de revenu retenue par le client (§ 1.4).                                                                            |
| Mise en production        | Le studio livre le code source et un environnement de démonstration. L'installation, l'hébergement et l'exploitation de la plateforme ouverte au public reviennent au client.                          | Le code est livré en conteneurs, avec sa documentation de déploiement (§ 8.9, § 9.7).                                                  |

## 3.3 Canaux d'accès

La répartition visée entre mobile et ordinateur dépend de l'usage :

| **Usage**                                          | **Mobile** | **Ordinateur** |
| -------------------------------------------------- | :--------: | :------------: |
| Administration de la plateforme                    |    0 %     |     100 %      |
| Création et paramétrage des chasses (organisateur) |    50 %    |      50 %      |
| Parcours de jeu sur le terrain (joueur)            |   100 %    |      0 %       |

# 4. Acteurs et droits

## 4.1 Personas

Trois profils ont été identifiés. Les deux premiers sont dans le périmètre du MVP et sont détaillés ci-dessous par contexte d'usage ; le troisième est hors périmètre (§ 3.2).

- **Joueur :** pratique la chasse au trésor et cherche de nouveaux parcours.
- **Organisateur :** conçoit et anime des chasses.
- **Partenaire professionnel ou institutionnel :** identifié, mais hors du périmètre du MVP.

| **Persona**                                          | **Contexte**                                                                           | **Ce qu'il attend**                                                                                                              | **Ce qui le freine**                                                                        |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Camille, 38 ans** – joueuse en famille             | Sorties du week-end avec deux enfants, près de chez elle.                              | Un parcours d'une heure à une heure et demie, une difficulté annoncée, rien à installer, des indices quand les enfants bloquent. | Batterie du téléphone, réseau instable en forêt, consignes trop longues à lire en marchant. |
| **Hugo, 24 ans** – joueur en visite                  | Découvre une ville pendant un court séjour ; scanne un QR code à l'office de tourisme. | Commencer en moins de deux minutes, se repérer sur la carte, garder une trace de sa visite (badge).                              | Création de compte fastidieuse, forfait de données limité.                                  |
| **Nadia, 45 ans** – organisatrice institutionnelle   | Chargée de médiation dans un office de tourisme ; valorise le patrimoine local.        | Créer un parcours sans compétence technique, vérifier chaque repère sur place, suivre la fréquentation.                          | Peu de temps, contenus à faire relire avant publication.                                    |
| **Thomas, 33 ans** – organisateur en milieu scolaire | Enseignant en lycée ; prépare une sortie pédagogique pour une classe.                  | Une chasse privée accessible par code, une liste de participants maîtrisée, le suivi de chaque groupe.                           | Âge des élèves (RG-19), données personnelles des élèves, matériel hétérogène.               |

## 4.2 Rôles applicatifs

| **Rôle**       | **Description**                                                                                    | **Terminal**         |
| -------------- | -------------------------------------------------------------------------------------------------- | -------------------- |
| Joueur         | Utilisateur authentifié. Participe aux chasses, progresse sur le terrain et gagne des récompenses. | Mobile               |
| Organisateur   | Joueur auquel le rôle Organisateur a été attribué. Crée, paramètre, publie et suit ses chasses.    | Mobile et ordinateur |
| Administrateur | Gère les comptes, les rôles et la modération de la plateforme.                                     | Ordinateur           |

Un organisateur conserve toutes les capacités d'un joueur. Un administrateur n'est pas automatiquement organisateur : les deux rôles sont attribués séparément, selon le principe du moindre privilège.

## 4.3 Matrice des droits

| **Fonctionnalité**                                                              | **Joueur** | **Organisateur** | **Administrateur** |
| ------------------------------------------------------------------------------- | :--------: | :--------------: | :----------------: |
| Parcourir le catalogue et jouer                                                 |   **X**    |      **X**       |       **X**        |
| Signaler une chasse ou un compte                                                |   **X**    |      **X**       |       **X**        |
| Demander le rôle Organisateur                                                   |   **X**    |        –         |         –          |
| Créer, modifier et publier ses chasses                                          |     –      |      **X**       |         –          |
| Gérer les inscriptions, la whitelist et la blacklist de ses chasses             |     –      |      **X**       |         –          |
| Créer des badges personnalisés                                                  |     –      |      **X**       |         –          |
| Tenir des notes privées sur les participants                                    |     –      |      **X**       |         –          |
| Traiter les demandes de rôle Organisateur                                       |     –      |        –         |       **X**        |
| Suspendre, bannir ou supprimer un compte ; réinitialiser un pseudo ou un avatar |     –      |        –         |       **X**        |
| Dépublier, republier ou supprimer toute chasse ; traiter les signalements       |     –      |        –         |       **X**        |
| Gérer les succès globaux et le plafond de récompense                            |     –      |        –         |       **X**        |

_Les rôles sont cumulables : un administrateur ne crée des chasses que si le rôle Organisateur lui a aussi été attribué._

## 4.4 Scénarios de référence

- **Organisateur :** création de la chasse sur ordinateur → vérification des coordonnées GPS sur le terrain, depuis un smartphone → publication.
- **Joueur :** inscription par lien ou QR code → validation de chaque étape selon le mode défini par l'organisateur → attribution automatique de la récompense à la fin du parcours.

## 4.5 Regard sur l'existant

Trois solutions couvrent déjà une partie du besoin. Elles confirment qu'un public existe et situent ce que Lootopia apporte.

| **Solution**                                    | **Principe**                                                                                                                                  | **Limite au regard du besoin**                                                                                  | **Ce que Lootopia en retient**                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Geocaching et Adventure Lab** (Geocaching HQ) | Caches physiques repérées par GPS ; Adventure Lab y ajoute des parcours sans boîte physique, joués lieu par lieu dans une application dédiée. | Application native à installer ; la création de parcours Adventure Lab est réservée à certains membres payants. | La progression lieu par lieu, en ordre imposé ou libre.                        |
| **Tèrra Aventura** (Nouvelle-Aquitaine)         | Parcours gratuits portés par les acteurs du tourisme : des énigmes mènent à une cache finale, récompensée par un badge.                       | Parcours conçus par l'opérateur, sur un seul territoire : un organisateur extérieur ne peut pas en créer.       | L'univers de jeu, les badges à collectionner et la valorisation du patrimoine. |
| **Actionbound**                                 | Éditeur de jeux de piste dans le navigateur, joués dans une application : GPS, QR codes, quiz.                                                | Application à installer ; licence payante pour les usages professionnels.                                       | L'éditeur sur ordinateur et la variété des modes de validation.                |

Lootopia se distingue sur trois points : une PWA sans installation, une création ouverte à tout organisateur approuvé par un administrateur (RG-02), et des réponses qui ne quittent jamais le serveur (RG-15).

# 5. Spécifications fonctionnelles

Chaque module décrit les fonctionnalités attendues et les règles de gestion (RG) qui s'y appliquent. Les règles portent un numéro unique, repris dans les cas d'usage (§ 6) et dans le modèle de données (§ 7). Les règles RG-01 à RG-16 conservent leur numéro d'origine ; les règles RG-17 à RG-26, ajoutées en version 5, sont rangées dans le module qu'elles concernent, de même que la règle RG-27, ajoutée après la version 5 (annexe C).

## 5.1 Module 1 – Compte, profil et conformité RGPD

**Fonctionnalités**

- **Création et gestion du compte :** inscription par e-mail et mot de passe ; modification du pseudo, de l'avatar, de l'adresse e-mail et du mot de passe. L'authentification par un fournisseur tiers (OAuth2) et l'e-mail de confirmation d'inscription sont prévus hors MVP.
- **Demande de rôle Organisateur :** tout joueur connecté peut déposer une candidature.
- **Export des données personnelles :** droits d'accès et de portabilité.
- **Suppression du compte :** droit à l'effacement, accessible depuis les paramètres.

**Règles de gestion**

| **Réf.** | **Règle**                            | **Énoncé**                                                                                                                                                                                                                           |
| -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-01    | Mot de passe                         | 12 caractères au minimum, dont une majuscule, un chiffre et un caractère spécial. Le mot de passe est stocké haché avec Argon2id.                                                                                                    |
| RG-02    | Demande de rôle Organisateur         | La demande est créée au statut EN_ATTENTE. Les droits de l'utilisateur ne changent pas tant qu'un administrateur ne l'a pas traitée (APPROUVEE ou REFUSEE).                                                                          |
| RG-03    | Droit à l'effacement                 | La suppression d'un compte efface de façon irréversible les données nominatives, les coordonnées GPS et le contenu des tentatives. Les scores acquis restent dans les classements sous le libellé « Utilisateur anonyme ».           |
| RG-04    | Suppression d'un compte Organisateur | Les chasses publiées de l'organisateur passent au statut ARCHIVEE, sauf si un administrateur les réattribue à un autre organisateur.                                                                                                 |
| RG-19    | Âge minimum                          | La création d'un compte est réservée aux personnes d'au moins 15 ans, qui le déclarent à l'inscription. Le rôle Organisateur est réservé aux personnes majeures, qui l'attestent dans leur demande.                                  |
| RG-20    | Durées de conservation               | Chaque donnée personnelle est conservée pour la durée fixée au § 8.7, puis effacée ou anonymisée par une tâche planifiée. Un compte resté 24 mois sans connexion est anonymisé, après un e-mail de préavis envoyé 30 jours plus tôt. |

## 5.2 Module 2 – Parcours de jeu (Joueur)

**Fonctionnalités**

- **Catalogue et recherche :** chasses publiées présentées en liste ou sur une carte, avec filtres par difficulté, durée, récompense et zone géographique.
- **Inscription :** chasse publique, chasse privée (code, lien ou QR code) ou inscription soumise à la validation de l'organisateur.
- **Interface de jeu :** carte interactive Leaflet centrée sur la position du joueur, étape courante et indices.
- **Validation des étapes et de la cache finale :** par position, par code ou par réponse à une énigme, selon le choix de l'organisateur.
- **Récompenses :** badges, couronnes (monnaie virtuelle), inventaire et classement.

**Règles de gestion**

| **Réf.** | **Règle**                         | **Énoncé**                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RG-05    | Consentement à la géolocalisation | L'accès à la position exige un accord explicite du joueur (opt-in). La position n'est suivie que pendant une partie active.                                                                                                                                                                                                                                                                                                                  |
| RG-06    | Modes de validation               | Pour chaque étape, l'organisateur choisit un mode.<br>**Position :** les coordonnées GPS du joueur se situent dans le rayon défini par l'organisateur (5 m par défaut).<br>**Code :** le joueur saisit le code relevé sur place ou scanne le QR code posé sur le lieu.<br>**Réponse :** le joueur répond à une énigme.<br>Codes et réponses sont comparés par le serveur, sans tenir compte des majuscules, des accents ni des espaces.      |
| RG-07    | Mode hors-ligne                   | Sans réseau, la carte en cache et l'étape courante (consigne, énigme, indices déjà révélés) restent consultables. Une validation par position ou par code faite hors-ligne est enregistrée sur le terminal (IndexedDB) avec son horodatage, puis transmise au serveur et vérifiée par lui au retour de la connexion. L'étape suivante n'est chargée qu'après cette vérification : la progression reprend en ligne.                           |
| RG-08    | Protection des indices            | Les indices de l'étape N+1 restent inaccessibles tant que l'étape N n'est pas validée.                                                                                                                                                                                                                                                                                                                                                       |
| RG-21    | Chronomètre et pénalités          | Une partie commence lorsque le joueur choisit « Commencer » : le chronomètre démarre à cet instant. Chaque indice révélé ajoute la pénalité de temps fixée par l'organisateur pour la chasse (5 minutes par défaut). Le temps total d'une participation est la durée écoulée entre le début de la partie et la validation de la cache finale, augmentée des pénalités et diminuée du temps pendant lequel la chasse a été dépubliée (RG-23). |

## 5.3 Module 3 – Création et gestion des chasses (Organisateur)

**Fonctionnalités**

- **Création et paramétrage :** titre, description, visuel, thématique, visibilité (publique ou privée), type d'accès, date d'apparition au catalogue, dates de début et de fin, pénalité de temps par indice.
- **Éditeur de parcours :** ajout des points d'intérêt sur la carte, depuis un ordinateur, ou par relevé de position sur le terrain, depuis un mobile ; rédaction des énigmes, des indices et de la cache finale.
- **Inscriptions et participants :** acceptation ou refus des demandes, exclusion en cours de partie, whitelist et blacklist.
- **Badges personnalisés :** badges propres à une chasse, attribués lorsque leurs conditions d'obtention sont remplies.
- **Tableau de bord :** nombre d'inscrits, progression par étape, abandons et classement.
- **Notes d'organisation :** commentaires privés sur les joueurs.
- **Communication avec les joueurs :** fonctionnalité optionnelle.

**Règles de gestion**

| **Réf.** | **Règle**                       | **Énoncé**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RG-09    | Conditions de publication       | Une chasse ne passe au statut PUBLIEE que si elle comporte un titre, une zone de départ, au moins une étape et une cache finale assortie de sa récompense. Si une date de fin est renseignée, elle doit être à venir.                                                                                                                                                                                                                                                                                                                |
| RG-10    | Brouillon et verrouillage       | Une chasse au statut BROUILLON n'apparaît pas au catalogue : seules les chasses publiées y figurent, à partir de leur date d'apparition (RG-27). Dès qu'un joueur a commencé une chasse, la structure de son parcours (position des repères, énigmes) ne peut plus être modifiée.                                                                                                                                                                                                                                                    |
| RG-11    | Confidentialité des notes       | Les notes rédigées par un organisateur sur un joueur ne sont visibles que de leur auteur : ni le joueur concerné, ni les autres organisateurs, ni les administrateurs n'y ont accès. Elles sont supprimées ou anonymisées si le joueur supprime son compte.                                                                                                                                                                                                                                                                          |
| RG-12    | Participation de l'organisateur | Un organisateur ne peut pas s'inscrire comme joueur à sa propre chasse.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| RG-22    | Fin d'une chasse                | Une chasse est ouverte tant qu'elle est au statut PUBLIEE et que sa date de fin n'est pas atteinte. À cette date, elle passe au statut ARCHIVEE : plus aucune inscription, validation ni révélation d'indice n'est acceptée, le classement est figé et reste consultable. Une chasse sans date de fin reste ouverte jusqu'à ce que son organisateur l'archive.                                                                                                                                                                       |
| RG-27    | Date d'apparition               | L'organisateur peut fixer la date à partir de laquelle une chasse publiée devient visible des joueurs. Avant cette date, la chasse n'apparaît pas au catalogue, son détail n'est pas consultable et aucune inscription n'est acceptée, y compris par code ou par lien. À partir de cette date, les joueurs peuvent s'y inscrire ; la partie ne peut commencer qu'à la date de début (CU3.6). La date d'apparition ne peut pas être postérieure à la date de début. Sans date d'apparition, la chasse est visible dès sa publication. |

## 5.4 Module 4 – Administration et gouvernance

**Fonctionnalités**

- **Comptes et rôles :** traitement des demandes de rôle Organisateur, attribution et retrait du rôle, suspension, bannissement et réactivation des comptes.
- **Modération des contenus :** dépublication, republication ou suppression des chasses inappropriées, non conformes ou signalées ; traitement des signalements déposés par les joueurs, sur une chasse ou sur un compte ; réinitialisation d'un pseudo ou d'un avatar inapproprié.
- **Gamification :** création et modification des succès globaux, paramétrage de la monnaie virtuelle (plafond de récompense par chasse).
- **Tableau de bord d'administration :** vue d'ensemble des comptes, des demandes, des signalements et des chasses.

**Règles de gestion**

| **Réf.** | **Règle**                                      | **Énoncé**                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RG-13    | Suspension d'un compte                         | Un compte suspendu ne peut ni se connecter ni participer aux chasses pendant toute la durée de la sanction.                                                                                                                                                                                                                                                                                                                       |
| RG-14    | Suppression d'une chasse par un administrateur | L'administrateur peut supprimer sans préavis toute chasse contraire aux conditions d'utilisation. La chasse passe au statut SUPPRIMEE : son contenu n'est plus servi, les badges déjà obtenus restent acquis. L'organisateur en est informé par un e-mail automatique et l'action est tracée (administrateur, date, motif).                                                                                                       |
| RG-23    | Dépublication                                  | Une chasse dépubliée par un administrateur passe au statut DEPUBLIEE : elle sort du catalogue, les inscriptions, les validations et la révélation d'indices sont suspendues, les participations sont conservées. L'organisateur peut en corriger le contenu ; seul un administrateur peut la republier ou la supprimer. À la republication, la durée de la dépublication est retirée du temps total des parties en cours (RG-21). |
| RG-24    | Signalement                                    | Tout utilisateur connecté peut signaler, avec un motif, une chasse publiée ou le compte d'un autre utilisateur dont le pseudo ou l'avatar est inapproprié. Il ne peut avoir qu'un signalement ouvert par chasse et par compte signalé. Un signalement ne change ni le statut de la chasse ni celui du compte : seul un administrateur décide de la suite.                                                                         |
| RG-25    | Plafond de récompense                          | La récompense en couronnes d'une chasse ne peut pas dépasser le plafond fixé par l'administrateur (50 couronnes au lancement de la plateforme). Le contrôle a lieu à la publication ; une modification du plafond est sans effet sur les chasses déjà publiées.                                                                                                                                                                   |

## 5.5 Règles transverses de sécurité

| **Réf.** | **Règle**                   | **Énoncé**                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RG-15    | Non-divulgation du parcours | Le contenu d'une étape (consigne, énigme) n'est envoyé au terminal du joueur qu'après la validation de l'étape précédente. Les coordonnées exactes d'un repère ne sont transmises qu'une fois son étape validée. Les codes et les réponses attendus ne quittent jamais le serveur.                                                                                                                                                 |
| RG-16    | Cloisonnement des données   | Un organisateur n'accède qu'à ses propres chasses, à leur tableau de bord et à ses propres notes.                                                                                                                                                                                                                                                                                                                                  |
| RG-17    | Sessions révocables         | Chaque connexion ouvre une session enregistrée par le serveur : un jeton d'accès valable 15 minutes et un jeton de rafraîchissement à usage unique, renouvelé à chaque utilisation, valable 30 jours. Une session est fermée par la déconnexion, par un changement de mot de passe (pour les autres sessions du compte), par une sanction ou par la suppression du compte. Une session fermée est refusée dès la requête suivante. |
| RG-18    | Limitation des tentatives   | Cinq échecs de connexion pour un même couple (adresse e-mail saisie, adresse IP) bloquent ce couple pendant 15 minutes, que l'adresse corresponde ou non à un compte. Une même adresse IP est en outre limitée à 20 tentatives de connexion par quart d'heure, toutes adresses e-mail confondues.                                                                                                                                  |

## 5.6 Notifications

| **Réf.** | **Règle**              | **Énoncé**                                                                                                                                                                                                                                                                                                                                               |
| -------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RG-26    | Canaux de notification | Tout événement notifié crée une notification dans l'application, consultable depuis le centre de notifications (CU6.3). Les événements qui touchent au compte, à la modération ou aux droits des personnes sont doublés d'un e-mail, toujours envoyé. Les autres e-mails sont facultatifs : l'utilisateur peut les désactiver depuis son profil (CU6.1). |

| **Événement**                                                                           | **Destinataire**      | **Application** | **E-mail** |
| --------------------------------------------------------------------------------------- | --------------------- | :-------------: | :--------: |
| Demande de rôle Organisateur déposée (CU4.1)                                            | Administrateurs       |        ✓        |     –      |
| Demande de rôle approuvée ou refusée (CU8.2)                                            | Joueur                |        ✓        |  Toujours  |
| Demande de participation reçue (CU2.4)                                                  | Organisateur          |        ✓        | Facultatif |
| Participation acceptée, refusée ou exclue (CU7.6)                                       | Joueur                |        ✓        | Facultatif |
| Réponse par photo à traiter (CU3.5)                                                     | Organisateur          |        ✓        | Facultatif |
| Réponse par photo acceptée ou refusée (CU3.5)                                           | Joueur                |        ✓        |     –      |
| Chasse dépubliée, republiée ou supprimée (CU8.6)                                        | Organisateur          |        ✓        |  Toujours  |
| Signalement traité (CU8.6, CU8.9)                                                       | Auteur du signalement |        ✓        |     –      |
| Pseudo ou avatar réinitialisé par un administrateur (CU8.9)                             | Titulaire du compte   |        ✓        |  Toujours  |
| Compte suspendu, banni ou réactivé (CU8.4)                                              | Titulaire du compte   |        –        |  Toujours  |
| Export des données disponible ou en échec (CU6.2)                                       | Joueur                |        ✓        |  Toujours  |
| Mot de passe ou adresse e-mail modifiés, lien de réinitialisation (CU1.4, CU1.5, CU6.1) | Titulaire du compte   |        –        |  Toujours  |
| Préavis d'anonymisation pour inactivité (RG-20)                                         | Titulaire du compte   |        –        |  Toujours  |

# 6. Cas d'usage

## 6.1 Vue d'ensemble

Le diagramme présente les principaux cas d'usage par acteur. Les fiches détaillées suivent, regroupées par rôle : CU1 à CU6 pour le joueur, CU7 pour l'organisateur, CU8 pour l'administrateur. Les cas d'usage ajoutés en version 5 (CU2.7, CU3.6, CU6.3 et CU8.8) portent le numéro qui suit le dernier de leur groupe, afin de ne renuméroter aucune fiche existante. Les cas d'usage CU2.8 et CU8.9, ajoutés après la version 5 (annexe C), suivent la même règle.

![Figure 1 – Diagramme de cas d'usage](figures/cas-usage.svg){.fig-tall alt="Diagramme de cas d'usage : principaux cas d'usage du joueur, de l'organisateur (qui hérite du joueur) et de l'administrateur."}

## 6.2 Cas d'usage Joueur

| **Réf.**                             | **Cas d'usage**                                    |
| ------------------------------------ | -------------------------------------------------- |
| **Compte et authentification**       |                                                    |
| CU1.1                                | Créer un compte                                    |
| CU1.2                                | Se connecter                                       |
| CU1.3                                | Se déconnecter                                     |
| CU1.4                                | Réinitialiser son mot de passe depuis son compte   |
| CU1.5                                | Réinitialiser un mot de passe oublié               |
| CU1.6                                | Supprimer son compte                               |
| **Catalogue et inscription**         |                                                    |
| CU2.1                                | Consulter le catalogue des chasses                 |
| CU2.2                                | Consulter le détail d'une chasse                   |
| CU2.3                                | S'inscrire à une chasse par code                   |
| CU2.4                                | S'inscrire à une chasse                            |
| CU2.5                                | Abandonner une chasse                              |
| CU2.6                                | Consulter le classement d'une chasse               |
| CU2.7                                | Signaler une chasse                                |
| CU2.8                                | Signaler un compte                                 |
| **Jeu sur le terrain**               |                                                    |
| CU3.1                                | Valider une étape                                  |
| CU3.2                                | Consulter un indice                                |
| CU3.3                                | Se repérer sur la carte                            |
| CU3.4                                | Découvrir la cache finale et obtenir sa récompense |
| CU3.5                                | Soumettre une réponse à une étape                  |
| CU3.6                                | Commencer une chasse                               |
| **Candidature au rôle Organisateur** |                                                    |
| CU4.1                                | Demander le rôle Organisateur                      |
| **Récompenses**                      |                                                    |
| CU5.1                                | Consulter son inventaire                           |
| **Profil et données personnelles**   |                                                    |
| CU6.1                                | Gérer son profil                                   |
| CU6.2                                | Exporter ses données personnelles                  |
| CU6.3                                | Consulter ses notifications                        |

### CU1.1 – Créer un compte

::: fiche
Acteur
: Joueur

Objectif
: Obtenir un compte pour participer aux chasses.

Précondition
: Aucune session n'est active.

Postconditions
: - Le compte est créé avec le rôle Joueur. - Le joueur accède au catalogue des chasses.
:::

**Scénario nominal**

1.  L'utilisateur choisit « Créer un compte ».
2.  Le système affiche le formulaire d'inscription par e-mail et mot de passe. L'inscription via OAuth2 est prévue hors MVP.
3.  L'utilisateur saisit ses informations, accepte les CGU et déclare avoir au moins 15 ans (RG-19).
4.  Le système contrôle les données, hache le mot de passe et crée le compte avec le rôle Joueur.
5.  Le système ouvre la session. L'envoi d'un e-mail de confirmation est prévu hors MVP.

**Scénarios alternatifs**

- **Mot de passe non conforme (étape 4) :** le système indique les critères manquants (RG-01).
- **Adresse e-mail déjà utilisée (étape 4) :** le message affiché ne révèle pas l'existence du compte et invite à se connecter.
- **CGU non acceptées ou âge non déclaré (étape 4) :** la création est refusée.

### CU1.2 – Se connecter

::: fiche
Acteur
: Joueur

Objectif
: Ouvrir une session sur son compte.

Précondition
: Aucune session n'est active.

Postcondition
: Une session est ouverte.
:::

**Scénario nominal**

1.  L'utilisateur choisit « Se connecter ».
2.  Il saisit son adresse e-mail et son mot de passe (connexion via OAuth2 hors MVP).
3.  Le système vérifie les identifiants et le statut du compte.
4.  Le système ouvre la session (RG-17) et redirige vers l'accueil correspondant au rôle.

**Scénarios alternatifs**

- **Identifiants invalides (étape 3) :** l'application affiche le message « Identifiants invalides », que l'adresse corresponde ou non à un compte.
- **Échecs répétés (étape 3) :** après cinq tentatives infructueuses depuis une même adresse IP pour une même adresse e-mail, les tentatives de ce couple sont bloquées pendant 15 minutes. Le message de blocage est identique, que l'adresse corresponde ou non à un compte (RG-18).
- **Compte suspendu ou banni (étape 3) :** l'accès est refusé une fois le mot de passe vérifié ; le message précise le motif et, pour une suspension, sa date de fin (RG-13).

### CU1.3 – Se déconnecter

::: fiche
Acteur
: Joueur

Objectif
: Fermer la session en cours.

Précondition
: Une session est active.

Postcondition
: La session est fermée.
:::

**Scénario nominal**

1.  L'utilisateur ouvre son profil et choisit « Se déconnecter ».
2.  L'application demande confirmation.
3.  L'utilisateur confirme ; le système ferme la session (RG-17).

### CU1.4 – Réinitialiser son mot de passe depuis son compte

::: fiche
Acteur
: Joueur

Objectif
: Remplacer son mot de passe depuis son compte, au moyen d'un lien reçu par e-mail.

Précondition
: Le joueur est connecté.

Postcondition
: Le mot de passe est modifié.
:::

**Scénario nominal**

1.  Le joueur ouvre les paramètres de son compte et choisit « Réinitialiser mon mot de passe ».
2.  L'application demande confirmation de l'envoi.
3.  Le joueur confirme.
4.  Le système envoie à l'adresse du compte un lien de réinitialisation à durée de validité limitée.
5.  Le joueur ouvre le lien ; l'application affiche le formulaire de nouveau mot de passe.
6.  Le joueur saisit puis confirme son nouveau mot de passe.
7.  Le système enregistre le mot de passe, invalide le lien, ferme les autres sessions du compte (RG-17) et confirme la modification.

### CU1.5 – Réinitialiser un mot de passe oublié

::: fiche
Acteur
: Joueur

Objectif
: Recevoir un lien de réinitialisation lorsque le mot de passe est oublié.

Précondition
: L'utilisateur n'est pas connecté.

Postcondition
: Si l'adresse correspond à un compte, un e-mail de réinitialisation est envoyé.
:::

**Scénario nominal**

1.  Depuis la page de connexion, l'utilisateur choisit « Mot de passe oublié ».
2.  L'application demande l'adresse e-mail du compte.
3.  L'utilisateur la saisit et valide.
4.  Le système envoie un lien de réinitialisation à cette adresse.
5.  L'application indique qu'un e-mail a été envoyé si l'adresse correspond à un compte. La suite reprend les étapes 5 à 7 de CU1.4.

**Scénario alternatif**

- **Adresse inconnue (étape 3) :** l'application affiche le même message et aucun e-mail n'est envoyé.

### CU1.6 – Supprimer son compte

::: fiche
Acteur
: Joueur

Objectif
: Supprimer son compte et ses données personnelles.

Précondition
: Le joueur est connecté.

Postconditions
: - Les données personnelles sont supprimées et les données de jeu anonymisées (RG-03). - Toutes les sessions du compte sont fermées.
:::

**Scénario nominal**

1.  Le joueur ouvre son profil et demande la suppression de son compte.
2.  L'application demande confirmation.
3.  Le joueur confirme.
4.  Le système supprime les données personnelles et anonymise les données de jeu utiles aux classements et aux statistiques des organisateurs.
5.  Le système ferme toutes les sessions (RG-17).

**Scénario alternatif**

- **Compte Organisateur :** les chasses publiées de l'organisateur sont automatiquement archivées (RG-04).

### CU2.1 – Consulter le catalogue des chasses

::: fiche
Acteur
: Joueur

Objectif
: Parcourir les chasses publiées.

Précondition
: Le joueur est connecté.

Postcondition
: Le catalogue est affiché.
:::

**Scénario nominal**

1.  Le joueur choisit « Chasses » dans la barre de navigation.
2.  Le système liste les chasses publiées dont la date d'apparition est atteinte (RG-27) : titre, description courte, ville ou zone, difficulté, durée estimée, récompense, nombre d'inscrits.
3.  Le joueur filtre par difficulté ou par zone, ou recherche par mot-clé.

**Scénario alternatif**

- **Catalogue vide (étape 2) :** l'application indique qu'aucune chasse n'est disponible.

### CU2.2 – Consulter le détail d'une chasse

::: fiche
Acteur
: Joueur

Objectif
: Prendre connaissance des informations d'une chasse.

Préconditions
: - Le joueur est connecté. - Au moins une chasse est publiée.

Postcondition
: Le détail de la chasse est affiché.
:::

**Scénario nominal**

1.  Depuis le catalogue (CU2.1), le joueur sélectionne une chasse.
2.  Le système affiche la description complète, l'organisateur, la zone de départ sur la carte, le nombre d'étapes, la difficulté, les dates, la récompense et les places restantes.

**Scénario alternatif**

- **Chasse pas encore visible (étape 1) :** avant sa date d'apparition (RG-27), la chasse est introuvable pour les joueurs, même par son lien de partage.

### CU2.3 – S'inscrire à une chasse par code

::: fiche
Acteur
: Joueur

Objectif
: Rejoindre une chasse privée à l'aide de son code d'accès.

Préconditions
: - Le joueur est connecté. - Le joueur dispose d'un code d'accès.

Postcondition
: Le joueur est inscrit à la chasse correspondant au code.
:::

**Scénario nominal**

1.  Depuis le catalogue (CU2.1), le joueur choisit « Rejoindre une chasse privée ».
2.  L'application demande le code d'accès.
3.  Le joueur saisit le code.
4.  Le système vérifie le code et enregistre l'inscription.
5.  L'application confirme l'inscription.

**Scénarios alternatifs**

- **Format incorrect (étape 3) :** l'application signale que le format du code n'est pas valide.
- **Code inconnu (étape 4) :** l'application signale que le code est invalide.
- **Chasse pas encore visible (étape 4) :** avant la date d'apparition de la chasse (RG-27), son code est traité comme un code inconnu.
- **Inscription d'un joueur présent sur la blacklist :** le système refuse l'inscription sans solliciter l'organisateur.

### CU2.4 – S'inscrire à une chasse

::: fiche
Acteur
: Joueur

Objectif
: Rejoindre une chasse du catalogue.

Préconditions
: - Le joueur est connecté. - Au moins une chasse est publiée.

Postcondition
: Le joueur est inscrit à la chasse ou, si l'organisateur valide les inscriptions, sa demande est en attente.
:::

**Scénario nominal**

1.  Le joueur ouvre le détail d'une chasse (CU2.2).
2.  Il choisit « Rejoindre la chasse ».
3.  Le système vérifie les conditions d'inscription.
4.  L'application confirme la prise en compte de l'inscription.

**Scénarios alternatifs**

- **Déjà inscrit (étape 3) :** l'application indique qu'une demande est déjà en cours de traitement.
- **Chasse complète (étape 3) :** l'application indique qu'il ne reste plus de place.
- **Joueur inscrit sur la blacklist (étape 3) :** l'application indique que l'inscription à cette chasse est refusée.
- **Organisateur de la chasse (étape 3) :** l'inscription est refusée (RG-12).
- **Réinscription après abandon :** si la chasse est encore ouverte (RG-22) et qu'il reste des places, la participation est réactivée et la progression repart de la première étape.

### CU2.5 – Abandonner une chasse

::: fiche
Acteur
: Joueur

Objectif
: Quitter une chasse à laquelle le joueur est inscrit.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut En attente, Acceptée ou En cours.

Postconditions
: - La participation est close. - La place est libérée si le nombre de places est limité.
:::

**Scénario nominal**

1.  Le joueur ouvre « Mes chasses » ; l'application liste les chasses auxquelles il est inscrit.
2.  Il sélectionne la chasse, puis « Abandonner la chasse ».
3.  L'application demande confirmation.
4.  Le joueur confirme.
5.  L'application confirme l'abandon et retire la chasse de la liste des chasses en cours.

**Scénarios alternatifs**

- **Annulation (étape 4) :** la fenêtre de confirmation se ferme et la participation reste inchangée.
- **Demande en attente (étape 2) :** le bouton s'intitule « Annuler ma demande ». Après confirmation, la demande disparaît de la liste de l'organisateur.
- **Chasse terminée (étape 2) :** le bouton « Abandonner » n'est pas proposé ; les récompenses restent acquises.
- **Abandon en cours de partie :** la participation passe au statut Abandonnée et sort du classement (CU2.6).

### CU2.6 – Consulter le classement d'une chasse

::: fiche
Acteur
: Joueur

Objectif
: Consulter le classement des participants et y situer sa position.

Préconditions
: - Le joueur est connecté. - La chasse est au statut Publiée ou Archivée. - Pour une chasse privée, le joueur y est inscrit.

Postcondition
: Le classement est affiché ; si le joueur participe, sa position est mise en évidence.
:::

**Scénario nominal**

1.  Le joueur ouvre le détail d'une chasse, depuis le catalogue ou « Mes chasses », puis choisit « Classement ».
2.  Le système établit le classement :
    a. d'abord les joueurs ayant terminé, par temps total croissant (RG-21) ;
    b. puis les joueurs en cours, par nombre d'étapes validées décroissant, puis par date de dernière validation.
3.  Chaque ligne indique le rang, le pseudo, l'avatar, le nombre d'étapes validées et, si la chasse est terminée, le temps total.
4.  Si le joueur est classé, sa ligne est mise en évidence et un raccourci « Voir ma position » est proposé.

**Scénarios alternatifs**

- **Classement vide (étape 2) :** aucun joueur n'a encore validé d'étape ; l'application invite à être le premier à se lancer.
- **Participations exclues ou abandonnées (étape 2) :** elles ne figurent pas dans le classement.
- **Compte supprimé (étape 3) :** la ligne est conservée sous le libellé « Utilisateur anonyme », sans avatar (RG-03).
- **Hors-ligne (étape 2) :** l'application affiche le dernier classement en cache, avec sa date de mise à jour, et tente une actualisation toutes les 5 minutes.

### CU2.7 – Signaler une chasse

::: fiche
Acteur
: Joueur

Objectif
: Alerter les administrateurs sur une chasse inappropriée, non conforme ou dangereuse.

Préconditions
: - Le joueur est connecté. - La chasse est publiée.

Postcondition
: Le signalement est enregistré au statut Ouvert et visible des administrateurs (RG-24).
:::

**Scénario nominal**

1.  Depuis le détail d'une chasse (CU2.2) ou depuis l'écran de jeu, le joueur choisit « Signaler ».
2.  L'application propose une liste de motifs (contenu inapproprié, lieu dangereux ou privé, parcours impraticable, autre) et un commentaire facultatif.
3.  Le joueur choisit un motif et valide.
4.  Le système enregistre le signalement et l'ajoute au tableau de bord d'administration (CU8.1).
5.  L'application confirme la prise en compte. Le joueur est notifié lorsque le signalement est traité (CU8.6).

**Scénarios alternatifs**

- **Signalement déjà ouvert (étape 1) :** le joueur a déjà un signalement en cours sur cette chasse ; l'application l'indique et n'en accepte pas d'autre.
- **Hors-ligne (étape 3) :** l'application indique qu'une connexion est nécessaire.

### CU2.8 – Signaler un compte

::: fiche
Acteur
: Joueur

Objectif
: Alerter les administrateurs sur un compte dont le pseudo ou l'avatar est inapproprié.

Préconditions
: - Le joueur est connecté. - Le compte signalé est celui d'un autre utilisateur et n'est pas anonymisé.

Postcondition
: Le signalement est enregistré au statut Ouvert et visible des administrateurs (RG-24).
:::

**Scénario nominal**

1.  Depuis le classement d'une chasse (CU2.6), le joueur ouvre le menu d'une ligne et choisit « Signaler ce joueur ». Un organisateur dispose de la même action sur la fiche d'un participant (CU7.8).
2.  L'application propose une liste de motifs (pseudo inapproprié, avatar inapproprié, autre) et un commentaire facultatif.
3.  Le joueur choisit un motif et valide.
4.  Le système enregistre le signalement et l'ajoute au tableau de bord d'administration (CU8.1).
5.  L'application confirme la prise en compte. Le joueur est notifié lorsque le signalement est traité (CU8.9).

**Scénarios alternatifs**

- **Signalement déjà ouvert (étape 1) :** le joueur a déjà un signalement en cours sur ce compte ; l'application l'indique et n'en accepte pas d'autre.
- **Son propre compte ou compte anonymisé (étape 1) :** l'action « Signaler ce joueur » n'est pas proposée ; le serveur refuse la requête.
- **Hors-ligne (étape 3) :** l'application indique qu'une connexion est nécessaire.

_L'identité de l'auteur d'un signalement n'est jamais communiquée au titulaire du compte signalé._

### CU3.1 – Valider une étape

::: fiche
Acteur
: Joueur

Objectif
: Valider l'étape courante d'une chasse en cours.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut En cours.

Postcondition
: L'étape est validée et la suivante est débloquée.
:::

**Scénario nominal**

1.  Le joueur consulte l'étape courante : consigne ou énigme, indice de lieu.
2.  Il se rend sur place et soumet sa validation selon le mode défini par l'organisateur (RG-06) :
    a. Position : le terminal transmet la position GPS ;
    b. Code : le joueur saisit le code relevé sur le repère ou scanne le QR code.
3.  Le serveur vérifie la validation.
4.  Le système enregistre l'étape comme validée, avec son horodatage, et débloque l'étape suivante.

_La validation par réponse à une énigme est décrite dans CU3.5._

**Scénarios alternatifs**

- **Géolocalisation refusée ou indisponible (étape 2) :** l'application demande l'autorisation de localisation ; si la demande ne peut pas être affichée, elle renvoie vers les réglages de localisation.
- **Hors-ligne (étape 2) :** la validation est enregistrée sur le terminal avec son horodatage et l'application affiche « Validation en attente de synchronisation ». Au retour du réseau, elle est transmise au serveur, qui la vérifie ; l'étape suivante n'est chargée qu'ensuite (RG-07).
- **Position hors du rayon de validation (étape 3) :** l'application indique que le joueur n'est pas encore au bon endroit.
- **Code incorrect (étape 3) :** l'application indique que le code est incorrect et invite à réessayer.
- **Chasse archivée ou dépubliée (étape 3) :** la validation est refusée et l'application en indique la raison (RG-22, RG-23).

### CU3.2 – Consulter un indice

::: fiche
Acteur
: Joueur

Objectif
: Obtenir un indice sur l'étape courante pour trouver le lieu ou la réponse.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut En cours. - L'étape consultée est l'étape courante : toutes les précédentes sont validées.

Postcondition
: L'indice demandé est affiché.
:::

**Scénario nominal**

1.  Le joueur ouvre la chasse en cours depuis « Mes chasses ».
2.  L'application affiche l'étape courante et la liste de ses indices. Les indices non révélés sont masqués et numérotés.
3.  Le joueur choisit « Révéler l'indice 1 ».
4.  L'application demande confirmation et précise la pénalité de temps qui sera appliquée (RG-21).
5.  Le joueur confirme.
6.  Le serveur vérifie que l'étape est bien l'étape courante du joueur, enregistre la pénalité, puis renvoie l'indice (RG-08).
7.  L'application affiche l'indice selon son type : texte, image ou zone sur la carte.
8.  L'indice suivant devient révélable.

**Scénarios alternatifs**

- **Joueur exclu ou compte suspendu (étape 1) :** l'accès à la chasse, à ses étapes et à ses indices est refusé.
- **Aucun indice (étape 2) :** l'application indique que l'étape n'en comporte pas.
- **Indice déjà révélé (étape 3) :** il s'affiche directement, sans confirmation ni nouvelle pénalité.
- **Chasse archivée ou dépubliée (étape 6) :** la révélation est refusée, aucune pénalité n'est enregistrée et l'application en indique la raison (RG-22, RG-23).
- **Hors-ligne (étape 3) :** seuls les indices déjà révélés restent consultables ; en révéler un nouveau exige une connexion (RG-07).

### CU3.3 – Se repérer sur la carte

::: fiche
Acteur
: Joueur

Objectif
: Visualiser sa position et les repères connus de la chasse pour s'orienter sur le terrain.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut En cours.

Postcondition
: La carte est affichée avec les repères auxquels le joueur a droit et, si la géolocalisation est autorisée, sa position.
:::

**Scénario nominal**

1.  Le joueur ouvre la chasse en cours et choisit l'onglet « Carte ».
2.  Si l'autorisation de géolocalisation n'a pas été donnée au démarrage de la partie (CU3.6), l'application la demande et précise qu'elle ne sert que pendant la partie (RG-05).
3.  Le joueur accepte.
4.  L'application affiche la carte centrée sur le joueur, avec :
    a. sa position, mise à jour en temps réel, et le cercle de précision GPS ;
    b. la zone de départ de la chasse ;
    c. les étapes déjà validées ;
    d. la zone de recherche de l'étape courante, si un indice de type « zone » a été révélé (CU3.2).
5.  Le joueur peut zoomer, se déplacer et revenir à sa position avec « Recentrer ».
6.  Un appui sur un repère validé affiche le titre de l'étape et l'heure de validation.

**Scénarios alternatifs**

- **Géolocalisation refusée (étape 3) :** la carte est centrée sur la zone de départ, sans position du joueur. Un bandeau rappelle que les étapes en mode Position ne pourront pas être validées et propose de réactiver la localisation.
- **Signal GPS faible ou absent (étape 4) :** la dernière position connue est affichée en grisé, avec la mention « Position imprécise ».
- **Hors-ligne (étape 4) :** l'application affiche les tuiles mises en cache par le Service Worker pour la zone de la chasse ; au-delà, la carte reste vide. Le GPS continue de fonctionner, car il ne dépend pas du réseau.
- **Fin ou interruption de la partie :** le suivi GPS s'arrête lorsque le joueur quitte l'écran de la chasse, abandonne (CU2.5) ou termine.

### CU3.4 – Découvrir la cache finale et obtenir sa récompense

::: fiche
Acteur
: Joueur

Objectif
: Terminer la chasse et recevoir la récompense prévue.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut En cours. - Le joueur est à la dernière étape.

Postconditions
: - La participation est au statut Terminée. - La récompense est attribuée une seule fois. - Le résultat est visible de l'organisateur.
:::

**Scénario nominal**

1.  Le système révèle l'indice de la cache finale.
2.  Le joueur trouve la cache et la valide.
3.  Le système passe la participation au statut Terminée, calcule le temps total (RG-21) et le rang d'arrivée.
4.  Le système attribue la récompense prévue (badge, couronnes) et l'ajoute à l'inventaire.
5.  L'application affiche l'écran de résultat.

**Scénario alternatif**

- **Nombre de gagnants limité :** un joueur qui termine après que ce nombre a été atteint ne reçoit que les couronnes.

### CU3.5 – Soumettre une réponse à une étape

::: fiche
Acteur
: Joueur

Objectif
: Valider une étape en répondant à son énigme.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut En cours. - L'étape courante est configurée en mode Réponse.

Postconditions
: - La tentative est enregistrée. - Si la réponse est correcte, l'étape est validée et la suivante est débloquée.
:::

**Scénario nominal**

1.  Le joueur consulte l'étape courante et son énigme.
2.  L'application affiche le champ de réponse prévu par l'organisateur :
    a. texte libre ;
    b. choix multiple (QCM) ;
    c. photo, prise sur place ou importée.
3.  Le joueur soumet sa réponse.
4.  Le serveur la compare à la réponse attendue ; pour un texte libre, la casse, les accents et les espaces superflus sont ignorés.
5.  Le système enregistre la tentative avec son horodatage, valide l'étape et débloque la suivante.

**Scénarios alternatifs**

- **Essais épuisés (étape 3) :** la soumission est bloquée pendant le délai fixé par l'organisateur ; l'application propose de consulter un indice (CU3.2).
- **Hors-ligne (étape 3) :** l'application indique qu'une connexion est nécessaire et conserve la saisie jusqu'au retour du réseau.
- **Réponse incorrecte (étape 4) :** l'application le signale et indique le nombre d'essais restants si une limite est définie.
- **Réponse par photo (étape 4) :** la photo est transmise à l'organisateur et l'étape passe « En attente de validation ». L'organisateur l'accepte ou la refuse ; le joueur est notifié du résultat (RG-26).

### CU3.6 – Commencer une chasse

::: fiche
Acteur
: Joueur

Objectif
: Démarrer la partie d'une chasse à laquelle le joueur est inscrit.

Préconditions
: - Le joueur est connecté. - Sa participation est au statut Acceptée. - La chasse est ouverte (RG-22) et sa date de début est atteinte.

Postconditions
: - La participation est au statut En cours et la date de début de la partie est enregistrée. - Le chronomètre est lancé (RG-21) et le parcours de la chasse est verrouillé (RG-10).
:::

**Scénario nominal**

1.  Le joueur ouvre la chasse depuis « Mes chasses » et choisit « Commencer ».
2.  L'application rappelle les consignes de sécurité (rester attentif à la circulation, respecter les lieux et les propriétés privées) et demande l'autorisation de géolocalisation pour cette partie (RG-05).
3.  Le joueur accepte.
4.  Le système enregistre le consentement, passe la participation au statut En cours et lance le chronomètre.
5.  L'application affiche la première étape.

**Scénarios alternatifs**

- **Géolocalisation refusée (étape 3) :** la partie commence tout de même ; les étapes en mode Position ne pourront pas être validées tant que l'autorisation n'est pas donnée (CU3.3).
- **Chasse non encore ouverte (étape 1) :** le bouton « Commencer » est inactif et l'application affiche la date de début.
- **Hors-ligne (étape 1) :** le démarrage exige une connexion ; l'application l'indique.

### CU4.1 – Demander le rôle Organisateur

::: fiche
Acteur
: Joueur

Objectif
: Solliciter auprès des administrateurs le droit de créer des chasses.

Précondition
: Le joueur est connecté.

Postcondition
: La demande est enregistrée au statut En attente et transmise aux administrateurs (RG-02).
:::

**Scénario nominal**

1.  Le joueur ouvre son profil et choisit « Devenir organisateur ».
2.  Il rédige un court message présentant son projet et, le cas échéant, la structure qu'il représente, et atteste être majeur (RG-19).
3.  Le système enregistre la demande au statut En attente et notifie les administrateurs.

**Scénario alternatif**

- **Demande déjà en attente :** une nouvelle demande est impossible ; l'application signale que la précédente est en cours de traitement.

### CU5.1 – Consulter son inventaire

::: fiche
Acteur
: Joueur

Objectif
: Consulter ses badges, ses succès et son solde de couronnes, la monnaie du jeu.

Précondition
: Le joueur est connecté.

Postcondition
: L'inventaire du joueur est affiché.
:::

**Scénario nominal**

1.  Le joueur ouvre son profil.
2.  Le système récupère les badges obtenus et le solde de couronnes.
3.  L'application affiche :
    a. le solde de couronnes ;
    b. les succès globaux, ceux qui restent à obtenir étant grisés avec leur condition d'obtention ;
    c. les badges personnalisés obtenus, regroupés par chasse ;
    d. le nombre total de badges et de chasses terminées.
4.  Le joueur sélectionne un badge.
5.  L'application en affiche le détail : visuel, nom, description, date d'obtention et, pour un badge personnalisé, la chasse et l'organisateur associés.

**Scénarios alternatifs**

- **Hors-ligne (étape 2) :** l'application affiche le dernier inventaire en cache, avec sa date de mise à jour. Les récompenses obtenues hors-ligne apparaissent après synchronisation.
- **Inventaire vide (étape 3) :** l'application invite à rejoindre une chasse et renvoie vers le catalogue (CU2.1).
- **Chasse archivée ou supprimée (étape 5) :** le badge reste dans l'inventaire ; son détail porte la mention « Chasse archivée » ou « Chasse supprimée », sans lien.

### CU6.1 – Gérer son profil

::: fiche
Acteur
: Joueur

Objectif
: Consulter et modifier les informations de son compte et ses préférences.

Précondition
: Le joueur est connecté.

Postcondition
: Les modifications sont enregistrées.
:::

**Scénario nominal**

1.  Le joueur ouvre son profil et choisit « Modifier mon profil ».
2.  L'application affiche le formulaire prérempli : pseudo, avatar, adresse e-mail, préférences (e-mails de notification facultatifs, autorisation de géolocalisation).
3.  Le joueur modifie un ou plusieurs champs.
4.  Il choisit « Enregistrer ».
5.  Le système contrôle les données et enregistre les modifications.
6.  L'application confirme l'enregistrement et affiche le profil mis à jour.

**Scénarios alternatifs**

- **Avatar non conforme (étape 3) :** le fichier est rejeté ; l'application rappelle les formats et la taille acceptés.
- **Changement d'adresse e-mail (étape 3) :** le système demande le mot de passe actuel, puis envoie un lien de confirmation à la nouvelle adresse et une notification à l'ancienne. L'adresse n'est remplacée qu'après ouverture du lien. Si la nouvelle adresse est déjà utilisée, le message affiché reste le même, pour ne pas révéler l'existence du compte (comme dans CU1.1).
- **Changement de mot de passe (étape 3) :** le joueur saisit son mot de passe actuel, puis deux fois le nouveau. Le système vérifie le premier et la complexité du second (RG-01), enregistre le nouveau mot de passe haché et ferme les autres sessions (RG-17). Si le mot de passe actuel est incorrect, une erreur s'affiche ; les tentatives sont comptées avec la même limite qu'à la connexion (RG-18).
- **Retrait du consentement de géolocalisation (étape 3) :** le système enregistre le retrait. Les étapes en mode Position ne peuvent plus être validées tant que l'autorisation n'est pas rétablie.
- **Abandon de la saisie (étape 4) :** si des modifications sont en cours, l'application demande confirmation avant de les abandonner.
- **Pseudo déjà utilisé (étape 5) :** l'application le signale et conserve les autres saisies.

### CU6.2 – Exporter ses données personnelles

::: fiche
Acteur
: Joueur

Objectif
: Obtenir une copie de ses données personnelles dans un format lisible et réutilisable (droits d'accès et de portabilité, articles 15 et 20 du RGPD).

Précondition
: Le joueur est connecté.

Postconditions
: - Une archive des données du joueur est mise à sa disposition par un lien temporaire. - La demande d'export est journalisée.
:::

**Scénario nominal**

1.  Le joueur ouvre les paramètres de son compte et choisit « Exporter mes données ».
2.  L'application présente le contenu de l'export et demande le mot de passe.
3.  Le joueur saisit son mot de passe et confirme.
4.  Le système enregistre la demande et lance la génération en tâche de fond.
5.  L'application indique que l'export sera bientôt disponible et qu'un e-mail sera envoyé.
6.  Le système génère une archive ZIP contenant :
    a. les données du compte : adresse e-mail, pseudo, avatar, date de création, date d'acceptation des CGU, statut ;
    b. les consentements et préférences (géolocalisation, notifications), avec leurs dates ;
    c. les participations : chasses, dates, statut, score, rang ;
    d. les validations d'étapes : date, mode, coordonnées GPS transmises, validation hors-ligne ou non ;
    e. les tentatives de réponse (texte et photos) et les indices révélés, avec leurs dates et les pénalités appliquées ;
    f. les badges et succès obtenus, avec leurs dates, et le solde de couronnes ;
    g. les demandes de rôle Organisateur et leur statut ; les signalements déposés et leur statut ;
    h. les notifications reçues ;
    i. pour un organisateur, les chasses créées et leur contenu, sans les données personnelles des autres joueurs.
7.  Le système envoie un e-mail contenant un lien de téléchargement sécurisé, valable 48 heures.
8.  Le joueur télécharge l'archive depuis l'application, après authentification.

_L'archive contient les données encore conservées à la date de la demande : les coordonnées GPS et le contenu des tentatives sont effacés 30 jours après la fin de la participation (§ 8.7)._

**Scénarios alternatifs**

- **Export déjà en cours (étape 1) :** l'application affiche l'état de la demande et n'en accepte pas de nouvelle.
- **Mot de passe incorrect (étape 3) :** l'application affiche une erreur et ne lance pas l'export.
- **Échec de la génération (étape 6) :** le système journalise l'erreur, notifie le joueur et l'invite à réessayer ou à contacter le support.
- **Lien expiré (étape 8) :** l'application le signale et propose de relancer un export.

### CU6.3 – Consulter ses notifications

::: fiche
Acteur
: Joueur

Objectif
: Prendre connaissance des événements qui le concernent (RG-26).

Précondition
: Le joueur est connecté.

Postcondition
: Les notifications consultées sont marquées comme lues.
:::

**Scénario nominal**

1.  L'application affiche, dans la barre de navigation, le nombre de notifications non lues.
2.  Le joueur ouvre le centre de notifications.
3.  Le système liste les notifications, de la plus récente à la plus ancienne : nature de l'événement, date, état lu ou non lu.
4.  Le joueur sélectionne une notification ; l'application ouvre l'écran concerné (chasse, participation, demande) et la marque comme lue.

**Scénarios alternatifs**

- **Aucune notification (étape 3) :** l'application l'indique.
- **Tout marquer comme lu (étape 3) :** le joueur marque l'ensemble des notifications comme lues en une action.
- **Hors-ligne (étape 2) :** l'application affiche les dernières notifications en cache, avec leur date de mise à jour.

## 6.3 Cas d'usage Organisateur

L'organisateur dispose en outre de tous les cas d'usage du joueur.

| **Réf.** | **Cas d'usage**                                                |
| -------- | -------------------------------------------------------------- |
| CU7.1    | Créer, paramétrer ou supprimer une chasse                      |
| CU7.2    | Définir le parcours : étapes, indices, repères et cache finale |
| CU7.3    | Personnaliser une chasse et créer des badges                   |
| CU7.4    | Publier une chasse                                             |
| CU7.5    | Suivre sa chasse depuis le tableau de bord                     |
| CU7.6    | Gérer les inscriptions                                         |
| CU7.7    | Gérer la whitelist et la blacklist                             |
| CU7.8    | Tenir des notes privées sur les participants                   |

### CU7.1 – Créer, paramétrer ou supprimer une chasse

::: fiche
Acteur
: Organisateur

Objectif
: Initialiser une chasse, en modifier les paramètres ou la supprimer.

Précondition
: L'utilisateur est connecté et détient le rôle Organisateur.

Postcondition
: La chasse est créée au statut Brouillon, modifiée, supprimée ou archivée.
:::

**Scénario nominal**

1.  L'organisateur ouvre son espace de création et choisit « Créer une nouvelle chasse ».
2.  Il saisit les informations générales : titre, description, thématique (choisie dans une liste prédéfinie), visuel, accès public ou privé, date d'apparition au catalogue (facultative, RG-27), dates de début et de fin, pénalité de temps par indice (RG-21).
3.  Il enregistre ; le système attribue à la chasse le statut Brouillon.

**Scénarios alternatifs**

- **Champs manquants ou invalides (étape 3) :** le titre et la thématique sont obligatoires. Le système signale les champs en erreur et conserve la saisie.
- **Date d'apparition postérieure à la date de début (étape 3) :** l'enregistrement est refusé et le système signale le champ en erreur (RG-27).
- **Suppression :** si aucun joueur n'est inscrit, la chasse est supprimée ; sinon, elle passe au statut Archivée.

### CU7.2 – Définir le parcours : étapes, indices, repères et cache finale

::: fiche
Acteur
: Organisateur

Objectif
: Définir le parcours géographique et les énigmes de la chasse.

Précondition
: La chasse est au statut Brouillon, ou aucun joueur ne l'a encore commencée (RG-10).

Postcondition
: Le parcours comporte au moins une étape et une cache finale.
:::

**Scénario nominal**

1.  L'organisateur ouvre l'éditeur de parcours.
2.  Il place les repères sur la carte ou enregistre sa position GPS sur le terrain.
3.  Pour chaque étape, il rédige la consigne ou l'énigme, ajoute des indices progressifs et choisit le mode de validation : position, code ou réponse (RG-06).
4.  Il positionne la cache finale et définit son code ou son indice.
5.  Le système enregistre le parcours. Positions, codes et réponses ne sont jamais transmis à l'avance aux joueurs (RG-15).

**Scénario alternatif**

- **Chasse déjà commencée :** le système refuse toute modification de la structure du parcours (RG-10).

### CU7.3 – Personnaliser une chasse et créer des badges

::: fiche
Acteur
: Organisateur

Objectif
: Adapter l'apparence de la chasse et lui associer des badges qui lui sont propres.

Précondition
: La chasse est en cours de création ou de modification.

Postcondition
: Le thème visuel et les badges personnalisés sont rattachés à la chasse.
:::

**Scénario nominal**

1.  L'organisateur ouvre la rubrique « Personnalisation et badges ».
2.  Il ajuste la bannière et le thème visuel.
3.  Il crée un badge : image, nom et description.
4.  Il définit les conditions d'obtention du badge ; le système l'attribue aux joueurs qui les remplissent.

**Scénario alternatif**

- **Image non conforme (étape 3) :** le fichier est rejeté si sa taille ou son format n'est pas accepté ; un message d'erreur l'indique.

### CU7.4 – Publier une chasse

::: fiche
Acteur
: Organisateur

Objectif
: Rendre la chasse accessible aux joueurs.

Précondition
: La chasse remplit les conditions de publication (RG-09).

Postcondition
: La chasse est au statut Publiée.
:::

**Scénario nominal**

1.  L'organisateur choisit « Publier la chasse ».
2.  Le système vérifie que le parcours est complet et que la récompense respecte le plafond en vigueur (RG-25).
3.  La chasse passe au statut Publiée et devient visible au catalogue, immédiatement ou à sa date d'apparition si celle-ci est à venir (RG-27). Le système génère un lien de partage et un QR code d'accès ; pour une chasse privée, l'organisateur transmet le code d'accès aux joueurs.

**Scénarios alternatifs**

- **Parcours incomplet (étape 2) :** la publication est bloquée et le système liste les éléments manquants.
- **Récompense supérieure au plafond (étape 2) :** la publication est bloquée et le système indique le plafond en vigueur.
- **Date de fin déjà passée (étape 2) :** la publication est bloquée et le système invite à corriger la date de fin (RG-09).

### CU7.5 – Suivre sa chasse depuis le tableau de bord

::: fiche
Acteur
: Organisateur

Objectif
: Consulter l'avancement et les statistiques de ses chasses.

Précondition
: L'organisateur est connecté.

Postcondition
: Le suivi de ses chasses est affiché.
:::

**Scénario nominal**

1.  L'organisateur ouvre son tableau de bord.
2.  Le système affiche ses chasses avec, pour chacune, le nombre d'inscrits, la répartition des joueurs par étape, le taux d'abandon et le classement. Seules ses propres données lui sont accessibles (RG-16).

**Scénarios alternatifs**

- **Aucune chasse publiée :** le tableau de bord invite à créer ou à publier une chasse.
- **Chasse dépubliée :** le tableau de bord l'indique, avec le motif donné par l'administrateur. L'organisateur corrige le contenu, puis en informe l'administration par le point de contact indiqué dans l'e-mail reçu ; un administrateur republie la chasse après vérification (RG-23, CU8.6).

### CU7.6 – Gérer les inscriptions

::: fiche
Acteur
: Organisateur

Objectif
: Accepter ou refuser les demandes de participation, exclure un participant.

Précondition
: La chasse est publiée.

Postcondition
: Le statut de la participation est mis à jour : Acceptée, Refusée ou Exclue.
:::

**Scénario nominal**

1.  L'organisateur consulte les demandes de participation reçues.
2.  Il accepte ou refuse chaque demande.
3.  Le système enregistre la décision et notifie le joueur (RG-26).

**Scénario alternatif**

- **Exclusion en cours de partie :** l'organisateur sélectionne un participant et choisit « Exclure ». Le système clôt sa participation et lui retire l'accès à la chasse.

### CU7.7 – Gérer la whitelist et la blacklist

::: fiche
Acteur
: Organisateur

Objectif
: Garantir ou interdire l'accès de certains joueurs à une chasse.

Précondition
: L'organisateur est connecté.

Postcondition
: Les listes d'accès de la chasse sont mises à jour.
:::

**Scénario nominal**

1.  L'organisateur ouvre la gestion des listes d'accès.
2.  Il ajoute le pseudo d'un joueur à la whitelist (accès garanti) ou à la blacklist (inscription bloquée).
3.  Le système enregistre la règle d'accès.

### CU7.8 – Tenir des notes privées sur les participants

::: fiche
Acteur
: Organisateur

Objectif
: Consigner des remarques personnelles sur un participant.

Précondition
: L'organisateur consulte la fiche d'un participant à l'une de ses chasses.

Postcondition
: La note est enregistrée ; elle n'est visible que de son auteur (RG-11).
:::

**Scénario nominal**

1.  L'organisateur ouvre « Note privée » sur la fiche d'un joueur.
2.  Il saisit son commentaire et valide.
3.  Le système enregistre la note.

**Scénario alternatif**

- **Suppression :** l'organisateur peut supprimer une note qu'il a rédigée.

## 6.4 Cas d'usage Administrateur

| **Réf.** | **Cas d'usage**                               |
| -------- | --------------------------------------------- |
| CU8.1    | Consulter le tableau de bord d'administration |
| CU8.2    | Traiter une demande de rôle Organisateur      |
| CU8.3    | Attribuer ou retirer le rôle Organisateur     |
| CU8.4    | Suspendre, bannir ou réactiver un compte      |
| CU8.5    | Supprimer un compte utilisateur               |
| CU8.6    | Modérer une chasse                            |
| CU8.7    | Gérer les succès globaux                      |
| CU8.8    | Paramétrer la monnaie virtuelle               |
| CU8.9    | Traiter le signalement d'un compte            |

### CU8.1 – Consulter le tableau de bord d'administration

::: fiche
Acteur
: Administrateur

Objectif
: Disposer d'une vue d'ensemble des demandes de rôle, des signalements, des comptes et des chasses.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le tableau de bord d'administration est affiché.
:::

**Scénario nominal**

1.  L'administrateur ouvre l'espace d'administration.
2.  Le système affiche les demandes de rôle Organisateur en attente, les signalements ouverts, sur les chasses et sur les comptes (RG-24), la liste des comptes avec leur statut et la liste des chasses.
3.  L'administrateur filtre ou recherche un compte ou une chasse, puis ouvre sa fiche.

**Scénario alternatif**

- **Accès sans le rôle Administrateur :** le serveur rejette la requête et l'utilisateur est renvoyé vers son accueil.

### CU8.2 – Traiter une demande de rôle Organisateur

::: fiche
Acteur
: Administrateur

Objectif
: Approuver ou refuser la candidature d'un joueur.

Préconditions
: - L'utilisateur est connecté et détient le rôle Administrateur. - Une demande est au statut En attente.

Postconditions
: - La demande est au statut Approuvée ou Refusée ; l'administrateur traitant et la date sont enregistrés. - En cas d'approbation, le joueur détient le rôle Organisateur.
:::

**Scénario nominal**

1.  L'administrateur ouvre une demande en attente et lit le message du candidat.
2.  Il approuve la demande.
3.  Le système passe la demande au statut Approuvée, attribue le rôle Organisateur au joueur et enregistre l'administrateur traitant et la date (RG-02).
4.  Le système notifie le joueur (RG-26).

**Scénario alternatif**

- **Refus (étape 2) :** la demande passe au statut Refusée, les droits du joueur restent inchangés et il en est notifié.

### CU8.3 – Attribuer ou retirer le rôle Organisateur

::: fiche
Acteur
: Administrateur

Objectif
: Modifier le rôle d'un compte en dehors de la procédure de demande.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le rôle Organisateur est ajouté au compte ou lui est retiré.
:::

**Scénario nominal**

1.  L'administrateur ouvre la fiche d'un compte.
2.  Il attribue le rôle Organisateur.
3.  Le système met à jour les rôles du compte et trace l'action.

**Scénario alternatif**

- **Retrait du rôle :** l'utilisateur ne conserve que le rôle Joueur. Ses chasses publiées sont archivées ou réattribuées, comme le prévoit RG-04.

### CU8.4 – Suspendre, bannir ou réactiver un compte

::: fiche
Acteur
: Administrateur

Objectif
: Sanctionner un compte qui enfreint les conditions d'utilisation, ou lever une sanction.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le statut du compte est mis à jour ; pour une suspension, la date de fin est enregistrée.
:::

**Scénario nominal**

1.  L'administrateur ouvre la fiche d'un compte.
2.  Il choisit la sanction, suspension avec une date de fin ou bannissement définitif, et en indique le motif.
3.  Le système met à jour le statut du compte, enregistre le motif, ferme ses sessions (RG-17) et informe le titulaire par e-mail (RG-26).
4.  Pendant la sanction, le compte ne peut ni se connecter ni participer aux chasses (RG-13). Le motif lui est indiqué s'il tente de se connecter (CU1.2).

**Scénarios alternatifs**

- **Fin de suspension :** à la date prévue, le compte redevient actif sans intervention.
- **Réactivation :** l'administrateur lève la sanction avant son terme ; le compte redevient actif.

### CU8.5 – Supprimer un compte utilisateur

::: fiche
Acteur
: Administrateur

Objectif
: Supprimer le compte d'un joueur ou d'un organisateur.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le compte est supprimé dans les conditions prévues par RG-03.
:::

**Scénario nominal**

1.  L'administrateur ouvre la fiche du compte et demande sa suppression.
2.  L'application demande confirmation.
3.  L'administrateur confirme.
4.  Le système supprime les données nominatives, anonymise les données de jeu (RG-03) et ferme les sessions du compte.

**Scénario alternatif**

- **Compte Organisateur :** avant la suppression, l'administrateur archive les chasses publiées de l'organisateur ou les réattribue à un autre organisateur (RG-04).

### CU8.6 – Modérer une chasse

::: fiche
Acteur
: Administrateur

Objectif
: Retirer une chasse contraire aux conditions d'utilisation et traiter les signalements qui la visent.

Préconditions
: - L'utilisateur est connecté et détient le rôle Administrateur. - La chasse est publiée ou dépubliée.

Postcondition
: La chasse est dépubliée, republiée ou supprimée ; l'organisateur en est informé et les signalements concernés sont clos.
:::

**Scénario nominal**

1.  L'administrateur ouvre la fiche d'une chasse inappropriée, non conforme ou signalée (CU2.7).
2.  Il choisit de la supprimer et saisit le motif.
3.  Le système passe la chasse au statut Supprimée et trace l'action : administrateur, date, motif (RG-14).
4.  Le système informe l'organisateur par un e-mail automatique.
5.  Les signalements ouverts sur cette chasse passent au statut Traité ; leurs auteurs en sont notifiés.

**Scénarios alternatifs**

- **Dépublication :** l'administrateur retire la chasse du catalogue sans la supprimer ; elle passe au statut Dépubliée (RG-23). L'organisateur en est informé de la même façon, avec le motif.
- **Republication :** une fois le contenu corrigé par l'organisateur, l'administrateur republie la chasse. Elle revient au statut Publiée ; les inscriptions et les validations reprennent. La durée de la dépublication est retirée du temps total des parties en cours (RG-21).
- **Signalement non fondé :** l'administrateur classe le signalement sans suite (statut Rejeté) sans modifier la chasse ; son auteur en est notifié.
- **Badges déjà obtenus :** ils restent dans l'inventaire des joueurs, avec la mention « Chasse supprimée » (CU5.1).

### CU8.7 – Gérer les succès globaux

::: fiche
Acteur
: Administrateur

Objectif
: Créer et tenir à jour les succès communs à toute la plateforme.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le succès est créé, modifié ou retiré.
:::

**Scénario nominal**

1.  L'administrateur ouvre la gestion des succès.
2.  Il crée un succès : nom, description, visuel et condition d'obtention.
3.  Le système enregistre le succès avec une portée globale. Il apparaît dans l'inventaire de tous les joueurs, grisé tant qu'il n'est pas obtenu (CU5.1).

**Scénarios alternatifs**

- **Modification ou retrait :** l'administrateur modifie un succès existant ou le retire de la liste.
- **Visuel non conforme (étape 2) :** le fichier est rejeté si sa taille ou son format n'est pas accepté.

### CU8.8 – Paramétrer la monnaie virtuelle

::: fiche
Acteur
: Administrateur

Objectif
: Fixer le nombre maximal de couronnes qu'une chasse peut attribuer en récompense.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le plafond de récompense est mis à jour et la modification est tracée.
:::

**Scénario nominal**

1.  L'administrateur ouvre « Paramètres de la monnaie ».
2.  Le système affiche le plafond en vigueur et la date de sa dernière modification.
3.  L'administrateur saisit le nouveau plafond et valide.
4.  Le système enregistre la valeur et trace l'action dans le journal d'audit.
5.  Le nouveau plafond s'applique aux publications à venir (RG-25).

**Scénarios alternatifs**

- **Valeur invalide (étape 3) :** le plafond doit être un nombre entier strictement positif ; sinon, la saisie est refusée.
- **Chasses déjà publiées :** elles conservent leur récompense, même si elle dépasse le nouveau plafond.

### CU8.9 – Traiter le signalement d'un compte

::: fiche
Acteur
: Administrateur

Objectif
: Faire cesser l'affichage d'un pseudo ou d'un avatar inapproprié et traiter les signalements qui visent le compte.

Précondition
: L'utilisateur est connecté et détient le rôle Administrateur.

Postcondition
: Le pseudo ou l'avatar du compte est réinitialisé, ou le signalement est classé ; le titulaire du compte en est informé et les signalements concernés sont clos.
:::

**Scénario nominal**

1.  L'administrateur ouvre un signalement de compte depuis le tableau de bord (CU8.1), puis la fiche du compte signalé.
2.  Il choisit « Réinitialiser le pseudo », « Réinitialiser l'avatar » ou les deux, et saisit le motif.
3.  Le système remplace le pseudo par un pseudo neutre généré (« Joueur » suivi d'un numéro), supprime l'avatar et trace l'action : administrateur, date, motif.
4.  Le système informe le titulaire du compte, avec le motif (RG-26) ; celui-ci peut choisir un nouveau pseudo ou un nouvel avatar depuis son profil (CU6.1).
5.  Les signalements ouverts sur ce compte passent au statut Traité ; leurs auteurs en sont notifiés.

**Scénarios alternatifs**

- **Signalement non fondé :** l'administrateur classe le signalement sans suite (statut Rejeté) sans modifier le compte ; son auteur en est notifié.
- **Sanction :** si le manquement le justifie, l'administrateur suspend ou bannit en outre le compte (CU8.4).
- **Réinitialisation sans signalement :** l'administrateur dispose des mêmes actions depuis la fiche de tout compte.

# 7. Modèle de données

## 7.1 Modèle conceptuel

Le modèle compte vingt-quatre relations, auxquelles s'ajoute une table technique (§ 7.2). Pour rester lisible à l'impression, il est présenté en deux vues qui partagent l'entité UTILISATEUR : les comptes, la sécurité et l'administration d'une part (Figure 2), les chasses et le jeu d'autre part (Figure 3). Les attributs détaillés figurent dans le schéma relationnel du § 7.2.

| **Vue**                                        | **Entités**                                                                                                                      | **Associations porteuses de données** |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Figure 2 – Comptes, sécurité et administration | UTILISATEUR, ROLE, SESSION, JETON, CONSENTEMENT, DEMANDE_EXPORT, DEMANDE_ORGA, NOTE_ORGA, NOTIFICATION, JOURNAL_AUDIT, PARAMETRE | –                                     |
| Figure 3 – Chasses et jeu                      | UTILISATEUR (rappel), CHASSE, ETAPE, INDICE, OPTION_QCM, PARTICIPATION, TENTATIVE, BADGE, SIGNALEMENT                            | FILTRER, VALIDER, RÉVÉLER, OBTENIR    |

Les cardinalités suivent la notation Merise : elles se lisent du côté de l'entité. « 0,n » près d'UTILISATEUR, sur l'association OUVRIR, signifie qu'un utilisateur ouvre de zéro à plusieurs sessions ; « 1,1 » près de SESSION, qu'une session appartient à un utilisateur et à un seul.

::: paysage
![Figure 2 – Modèle conceptuel de données : comptes, sécurité et administration](figures/mcd-comptes.svg){.fig-page alt="Modèle conceptuel, première vue : UTILISATEUR, ROLE, SESSION, JETON, CONSENTEMENT, DEMANDE_EXPORT, DEMANDE_ORGA, NOTE_ORGA, NOTIFICATION, JOURNAL_AUDIT et PARAMETRE, avec leurs associations et cardinalités."}
:::

::: paysage
![Figure 3 – Modèle conceptuel de données : chasses et jeu](figures/mcd-jeu.svg){.fig-page alt="Modèle conceptuel, seconde vue : UTILISATEUR, CHASSE, ETAPE, INDICE, OPTION_QCM, PARTICIPATION, TENTATIVE, BADGE et SIGNALEMENT, avec les associations VALIDER, REVELER, OBTENIR et FILTRER et leurs cardinalités."}
:::

## 7.2 Schéma relationnel

Les clés primaires sont soulignées ; les clés étrangères sont précédées de #.

| **Relation**          | **Attributs**                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ROLE**              | [code_role]{.underline}, libelle                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **UTILISATEUR**       | [id_utilisateur]{.underline}, email, mdp_hash, pseudo, avatar_url, solde_couronnes, statut_compte, fin_suspension, motif_sanction, cgu_acceptees_le, derniere_connexion_le, date_creation                                                                                                                                                                                                                                                                           |
| **POSSEDER**          | [#id_utilisateur]{.underline}, [#code_role]{.underline}                                                                                                                                                                                                                                                                                                                                                                                                             |
| **SESSION**           | [id_session]{.underline}, jeton_hash, agent_utilisateur, date_creation, date_derniere_utilisation, date_expiration, date_revocation (facultatif), #id_utilisateur                                                                                                                                                                                                                                                                                                   |
| **DEMANDE_ORGA**      | [id_demande]{.underline}, motivation, statut, date_demande, date_traitement, #id_demandeur, #id_admin (facultatif)                                                                                                                                                                                                                                                                                                                                                  |
| **NOTE_ORGA**         | [id_note]{.underline}, contenu, date_creation, #id_auteur, #id_joueur                                                                                                                                                                                                                                                                                                                                                                                               |
| **CONSENTEMENT**      | [id_consentement]{.underline}, type, accorde, date_consentement, #id_utilisateur                                                                                                                                                                                                                                                                                                                                                                                    |
| **JETON**             | [id_jeton]{.underline}, type, jeton_hash, valeur_cible (facultatif), date_expiration, date_utilisation, #id_utilisateur                                                                                                                                                                                                                                                                                                                                             |
| **DEMANDE_EXPORT**    | [id_export]{.underline}, statut, date_demande, date_generation, fichier_url, lien_hash, lien_expire_le, #id_utilisateur                                                                                                                                                                                                                                                                                                                                             |
| **NOTIFICATION**      | [id_notification]{.underline}, type, message, lien_cible (facultatif), date_creation, date_lecture (facultatif), #id_utilisateur                                                                                                                                                                                                                                                                                                                                    |
| **JOURNAL_AUDIT**     | [id_action]{.underline}, type_action, type_cible, id_cible, motif, date_action, #id_acteur                                                                                                                                                                                                                                                                                                                                                                          |
| **PARAMETRE**         | [code_parametre]{.underline}, valeur, date_modification, #id_admin (facultatif)                                                                                                                                                                                                                                                                                                                                                                                     |
| **CHASSE**            | [id_chasse]{.underline}, titre, description, visuel_url, theme_visuel, thematique, difficulte, duree_estimee, visibilite, type_acces, code_acces, statut, zone_depart_libelle, zone_depart_latitude, zone_depart_longitude, date_apparition (facultatif), date_debut, date_fin (facultatif), nb_places_max (facultatif), nb_gagnants_max (facultatif), recompense_couronnes, penalite_indice_s, date_publication, date_depublication (facultatif), #id_organisateur |
| **FILTRER**           | [#id_chasse]{.underline}, [#id_utilisateur]{.underline}, type_liste, date_ajout                                                                                                                                                                                                                                                                                                                                                                                     |
| **SIGNALEMENT**       | [id_signalement]{.underline}, motif, commentaire (facultatif), statut, date_signalement, date_traitement (facultatif), #id_auteur, #id_chasse (facultatif), #id_utilisateur_signale (facultatif), #id_admin (facultatif) — une seule des deux cibles, chasse ou utilisateur signalé, est renseignée                                                                                                                                                                 |
| **ETAPE**             | [id_etape]{.underline}, ordre, titre, latitude, longitude, rayon_validation_m, est_cache_finale, mode_validation, type_reponse, code_qr, enigme_question, code_attendu, essais_max (facultatif), delai_blocage_min (facultatif), #id_chasse                                                                                                                                                                                                                         |
| **OPTION_QCM**        | [id_option]{.underline}, ordre, libelle, est_correcte, #id_etape                                                                                                                                                                                                                                                                                                                                                                                                    |
| **INDICE**            | [id_indice]{.underline}, ordre, type, contenu, #id_etape                                                                                                                                                                                                                                                                                                                                                                                                            |
| **PARTICIPATION**     | [id_participation]{.underline}, statut, date_inscription, date_debut, date_fin, score, temps_total_s, temps_neutralise_s, rang_arrivee, recompense_attribuee, consentement_gps, consentement_gps_le, #id_utilisateur, #id_chasse — couple (id_utilisateur, id_chasse) unique ; couple (id_chasse, rang_arrivee) unique                                                                                                                                              |
| **VALIDER**           | [#id_participation]{.underline}, [#id_etape]{.underline}, date_validation, latitude (facultatif), longitude (facultatif), mode, hors_ligne                                                                                                                                                                                                                                                                                                                          |
| **TENTATIVE**         | [id_tentative]{.underline}, date_tentative, reponse_texte (facultatif), photo_url (facultatif), statut, #id_participation, #id_etape, #id_option (facultatif)                                                                                                                                                                                                                                                                                                       |
| **REVELER**           | [#id_participation]{.underline}, [#id_indice]{.underline}, date_revelation, penalite_s                                                                                                                                                                                                                                                                                                                                                                              |
| **BADGE**             | [id_badge]{.underline}, nom, description, visuel_url, portee, condition_obtention, date_retrait, #id_chasse (facultatif)                                                                                                                                                                                                                                                                                                                                            |
| **OBTENIR**           | [#id_utilisateur]{.underline}, [#id_badge]{.underline}, date_obtention, date_revocation                                                                                                                                                                                                                                                                                                                                                                             |
| **BLOCAGE_CONNEXION** | [cle]{.underline}, echecs, premier_echec_le, bloque_jusqu_au (facultatif) — table technique, sans lien avec UTILISATEUR : la clé est l'empreinte du couple (adresse e-mail saisie, adresse IP)                                                                                                                                                                                                                                                                      |

## 7.3 Prise en compte des règles de gestion

| **Règle**               | **Traduction dans le modèle**                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rôles**               | ROLE et UTILISATEUR sont liés par une relation n-n (POSSEDER) : un administrateur n'est pas nécessairement organisateur.                                                                                                                                                                                                                                   |
| **RG-01**               | UTILISATEUR.mdp_hash : mot de passe stocké haché avec Argon2id ; complexité contrôlée par l'API.                                                                                                                                                                                                                                                           |
| **RG-02**               | DEMANDE_ORGA.statut : EN_ATTENTE, puis APPROUVEE ou REFUSEE ; administrateur traitant tracé (#id_admin).                                                                                                                                                                                                                                                   |
| **RG-03**               | statut_compte = ANONYMISE ; données nominatives vidées, coordonnées de VALIDER et contenu de TENTATIVE effacés, participations conservées pour le classement.                                                                                                                                                                                              |
| **RG-04**               | CHASSE.statut = ARCHIVEE, ou changement de #id_organisateur par un administrateur.                                                                                                                                                                                                                                                                         |
| **RG-05**               | PARTICIPATION.consentement_gps et consentement_gps_le : la position n'est collectée qu'avec ce consentement et pendant une partie active. Les consentements donnés depuis le profil sont historisés dans CONSENTEMENT (CU6.1).                                                                                                                             |
| **RG-06**               | ETAPE.mode_validation : position (rayon_validation_m, 5 par défaut), code (code_qr) ou réponse (enigme_question, code_attendu). En mode réponse, ETAPE.type_reponse précise le format (texte libre, QCM, photo) ; les choix d'un QCM sont dans OPTION_QCM. Les champs sans objet pour le mode choisi restent vides.                                        |
| **RG-07**               | VALIDER.hors_ligne, date_validation et coordonnées : le serveur revérifie la validation à la synchronisation. L'horodatage du terminal est retenu s'il est cohérent (postérieur à la validation précédente, antérieur à la réception) ; sinon, l'heure de réception fait foi. La clé (id_participation, id_etape) empêche qu'un renvoi crée un doublon.    |
| **RG-08**               | ETAPE.ordre et VALIDER : les indices de l'étape N+1 ne sont servis que si l'étape N est validée. Chaque indice révélé est enregistré dans REVELER, avec la pénalité de temps appliquée (CU3.2).                                                                                                                                                            |
| **RG-09**               | Contrôle applicatif avant le passage à PUBLIEE : titre, zone de départ (CHASSE.zone_depart_\*), au moins une étape, dont une marquée est_cache_finale, et récompense renseignée ; CHASSE.date_fin vide ou à venir.                                                                                                                                         |
| **RG-10**               | CHASSE.statut : BROUILLON, PUBLIEE, DEPUBLIEE, ARCHIVEE ou SUPPRIMEE ; parcours verrouillé dès qu'une participation a commencé (PARTICIPATION.date_debut renseignée).                                                                                                                                                                                      |
| **RG-11**               | NOTE_ORGA liée à son auteur (#id_auteur) ; filtrage par auteur dans l'API.                                                                                                                                                                                                                                                                                 |
| **RG-12**               | Contrôle applicatif à l'inscription : le joueur n'est pas l'organisateur de la chasse (CHASSE.#id_organisateur).                                                                                                                                                                                                                                           |
| **RG-13**               | statut_compte = SUSPENDU et fin_suspension, ou BANNI (CU8.4) ; UTILISATEUR.motif_sanction porte le motif affiché à la connexion, l'historique restant dans JOURNAL_AUDIT.                                                                                                                                                                                  |
| **RG-14**               | CHASSE.statut = SUPPRIMEE (suppression logique) : la ligne est conservée, BADGE.#id_chasse reste valide. E-mail automatique à l'organisateur ; action tracée dans JOURNAL_AUDIT (#id_acteur, date_action, motif).                                                                                                                                          |
| **RG-15**               | Filtrage dans l'API : le contenu d'une étape n'est renvoyé qu'après la validation de la précédente ; ETAPE.latitude et longitude ne sont renvoyées qu'une fois l'étape validée ; code_qr, code_attendu et OPTION_QCM.est_correcte ne sont jamais renvoyés au joueur.                                                                                       |
| **RG-16**               | Filtrage dans l'API par #id_organisateur (chasses, tableau de bord) et par #id_auteur (notes).                                                                                                                                                                                                                                                             |
| **RG-17**               | SESSION : une ligne par session ouverte. Le jeton de rafraîchissement n'est stocké que haché (jeton_hash) et remplacé à chaque renouvellement ; date_revocation ferme la session. Le jeton d'accès porte l'identifiant de session, contrôlé à chaque requête.                                                                                              |
| **RG-18**               | BLOCAGE_CONNEXION : compteur d'échecs par couple (adresse e-mail saisie, adresse IP), indépendant de l'existence du compte. Ni l'adresse e-mail ni l'adresse IP ne sont stockées en clair. La limite par adresse IP est tenue en mémoire par l'API.                                                                                                        |
| **RG-19**               | Contrôle applicatif : UTILISATEUR.cgu_acceptees_le horodate l'acceptation des CGU et la déclaration d'âge ; DEMANDE_ORGA.date_demande horodate l'attestation de majorité.                                                                                                                                                                                  |
| **RG-20**               | UTILISATEUR.derniere_connexion_le pour l'inactivité ; purges et anonymisations exécutées par des tâches planifiées (§ 8.7 et § 8.9).                                                                                                                                                                                                                       |
| **RG-21**               | PARTICIPATION.date_debut (début de la partie), temps_neutralise_s (temps passé en dépublication) et temps_total_s, égal à la durée de la partie, moins le temps neutralisé, plus les pénalités ; CHASSE.penalite_indice_s (300 par défaut) ; REVELER.penalite_s conserve la pénalité appliquée, même si l'organisateur modifie ensuite celle de la chasse. |
| **RG-22**               | CHASSE.date_fin : une tâche planifiée passe la chasse à ARCHIVEE à l'échéance ; l'API refuse en outre toute inscription, validation ou révélation d'indice au-delà de cette date.                                                                                                                                                                          |
| **RG-23**               | CHASSE.statut = DEPUBLIEE et CHASSE.date_depublication ; dépublication et republication tracées dans JOURNAL_AUDIT. À la republication, la durée écoulée depuis date_depublication est ajoutée à PARTICIPATION.temps_neutralise_s de chaque participation EN_COURS, puis date_depublication est vidée.                                                     |
| **RG-24**               | SIGNALEMENT.statut : OUVERT, puis TRAITE ou REJETE. La cible est une chasse (#id_chasse) ou un compte (#id_utilisateur_signale) : une contrainte impose qu'une seule des deux soit renseignée. Un seul signalement OUVERT par couple (id_auteur, id_chasse) et par couple (id_auteur, id_utilisateur_signale), garanti par deux index uniques partiels.    |
| **RG-25**               | PARAMETRE, code PLAFOND_COURONNES_CHASSE (valeur initiale : 50) ; contrôle applicatif de CHASSE.recompense_couronnes à la publication.                                                                                                                                                                                                                     |
| **RG-26**               | NOTIFICATION : une ligne par événement et par destinataire, date_lecture vide tant qu'elle n'est pas lue. La préférence d'e-mails facultatifs est historisée dans CONSENTEMENT (type NOTIFICATIONS_EMAIL).                                                                                                                                                 |
| **RG-27**               | CHASSE.date_apparition (facultatif) : filtrage dans l'API. Une chasse PUBLIEE dont la date d'apparition n'est pas atteinte est traitée comme absente pour les joueurs (catalogue, détail, inscription, code d'accès). Contrôle applicatif : date_apparition antérieure ou égale à date_debut.                                                              |
| **CU1.4, CU1.5, CU6.1** | JETON : liens de réinitialisation du mot de passe et de confirmation d'un changement d'adresse e-mail (valeur_cible), à durée limitée et invalidés après usage (date_utilisation).                                                                                                                                                                         |
| **CU2.2, CU2.4, CU3.4** | CHASSE.date_debut, date_fin, nb_places_max et nb_gagnants_max ; PARTICIPATION.temps_total_s, rang_arrivee et recompense_attribuee (récompense attribuée une seule fois).                                                                                                                                                                                   |
| **CU3.5**               | ETAPE.essais_max et delai_blocage_min ; chaque soumission est enregistrée dans TENTATIVE (statut EN_ATTENTE pour une photo, jusqu'à la décision de l'organisateur).                                                                                                                                                                                        |
| **CU6.2**               | DEMANDE_EXPORT : statut de la génération, archive et lien de téléchargement valable 48 heures (lien_hash, lien_expire_le) ; la demande est journalisée dans JOURNAL_AUDIT.                                                                                                                                                                                 |
| **CU7.3, CU8.7**        | BADGE.condition_obtention ; BADGE.date_retrait pour un succès retiré de la liste.                                                                                                                                                                                                                                                                          |
| **CU8.3, CU8.4, CU8.8** | Attribution ou retrait de rôle, suspension, bannissement, réactivation et modification du plafond de récompense tracés dans JOURNAL_AUDIT.                                                                                                                                                                                                                 |
| **CU8.9**               | UTILISATEUR.pseudo remplacé par un pseudo neutre généré, UTILISATEUR.avatar_url vidé et fichier supprimé ; réinitialisation tracée dans JOURNAL_AUDIT.                                                                                                                                                                                                     |

## 7.4 Traçabilité des règles de gestion

| **Règle métier**                                                         | **Entités / Champs MCD concernés**                                               | **Contrôle attendu côté API (NestJS) & Règle Base**                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Verrouillage de parcours (RG-10)**                                     | CHASSE.statut, PARTICIPATION, ETAPE                                              | Blocage des requêtes POST/PATCH/DELETE sur les étapes et repères dès qu'une PARTICIPATION a démarré (date_debut renseignée).                                                                                                                                                                 |
| **Révélation séquentielle des indices (RG-08, RG-15)**                   | ETAPE.ordre, INDICE.ordre, VALIDER                                               | L'API ne renvoie jamais les coordonnées exactes, codes attendus ni les indices de l'étape N+1 tant que l'étape N n'est pas enregistrée dans VALIDER.                                                                                                                                         |
| **Validation hors-ligne et resynchronisation (RG-07)**                   | VALIDER.hors_ligne, VALIDER.latitude, VALIDER.longitude, VALIDER.date_validation | Horodatage local lors de la validation terrain sans réseau (IndexedDB), puis revalidation systématique côté serveur (rayon GPS, ordre d'étape, unicité) lors de la synchronisation.                                                                                                          |
| **Cloisonnement des notes d'organisation (RG-11, RG-16)**                | NOTE_ORGA.id_auteur, NOTE_ORGA.id_joueur                                         | Filtrage strict par id_auteur = currentUser.id dans le service NestJS ; aucun endpoint ne les expose au joueur, aux autres organisateurs ou aux administrateurs.                                                                                                                             |
| **Anonymisation et droit à l'oubli (RGPD) (RG-03, RG-11)**               | UTILISATEUR.statut_compte, PARTICIPATION, NOTE_ORGA                              | Passage à ANONYMISE, effacement des champs nominatifs (email, pseudo, avatar_url, mdp_hash), suppression ou anonymisation des notes associées tout en conservant l'historique statistique de classement.                                                                                     |
| **Gouvernance RBAC et moindre privilège (RG-02, RG-16)**                 | ROLE, POSSEDER, DEMANDE_ORGA.statut                                              | Guards NestJS (@Roles()) vérifiant les rôles à chaque appel API ; un ADMIN ne dispose pas des droits ORGANISATEUR par défaut ; traçabilité de l'administrateur traitant sur DEMANDE_ORGA.                                                                                                    |
| **Sessions révocables et limitation des tentatives (RG-17, RG-18)**      | SESSION, BLOCAGE_CONNEXION                                                       | Guard d'authentification : jeton d'accès valide et session non révoquée à chaque appel ; rotation du jeton de rafraîchissement à chaque renouvellement ; compteur d'échecs consulté avant toute vérification de mot de passe.                                                                |
| **Cycle de vie et modération d'une chasse (RG-14, RG-22, RG-23, RG-27)** | CHASSE.statut, CHASSE.date_apparition, CHASSE.date_fin, JOURNAL_AUDIT            | Transitions de statut réservées au rôle prévu (Figure 4) ; inscriptions, validations et révélations d'indice refusées hors du statut PUBLIEE ou après date_fin ; chasse absente des réponses faites aux joueurs avant date_apparition ; chaque action de modération écrit une ligne d'audit. |

## 7.5 Glossaire des statuts

Chaque statut a un code, utilisé dans la base de données et l'API, et un libellé, affiché dans l'application et dans le présent document. Les deux formes désignent le même statut.

| **Code**                                               | **Libellé**              | **Signification**                                                                                                                                                                            | **Référence**       |
| ------------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| **Chasse (CHASSE.statut)**                             |                          |                                                                                                                                                                                              |                     |
| BROUILLON                                              | Brouillon                | Chasse en cours de création, absente du catalogue.                                                                                                                                           | RG-10, CU7.1        |
| PUBLIEE                                                | Publiée                  | Chasse visible au catalogue et ouverte aux inscriptions, à partir de sa date d'apparition si elle en a une.                                                                                  | RG-09, RG-27, CU7.4 |
| DEPUBLIEE                                              | Dépubliée                | Chasse retirée du catalogue par un administrateur ; inscriptions et validations suspendues jusqu'à sa republication.                                                                         | RG-23, CU8.6        |
| ARCHIVEE                                               | Archivée                 | Chasse close : date de fin atteinte, suppression par l'organisateur alors que des joueurs y étaient inscrits, ou suppression du compte de son organisateur. Le classement reste consultable. | RG-04, RG-22, CU7.1 |
| SUPPRIMEE                                              | Supprimée                | Chasse supprimée par un administrateur ; son contenu n'est plus servi.                                                                                                                       | RG-14, CU8.6        |
| **Participation (PARTICIPATION.statut)**               |                          |                                                                                                                                                                                              |                     |
| EN_ATTENTE                                             | En attente               | Demande d'inscription soumise à la validation de l'organisateur.                                                                                                                             | CU2.4, CU7.6        |
| ACCEPTEE                                               | Acceptée                 | Joueur inscrit, partie non commencée.                                                                                                                                                        | CU2.4, CU7.6        |
| REFUSEE                                                | Refusée                  | Demande refusée par l'organisateur.                                                                                                                                                          | CU7.6               |
| EN_COURS                                               | En cours                 | Partie commencée (date_debut renseignée) ; le parcours est verrouillé.                                                                                                                       | RG-10, CU3.6        |
| TERMINEE                                               | Terminée                 | Cache finale validée ; temps total et rang calculés.                                                                                                                                         | CU3.4               |
| ABANDONNEE                                             | Abandonnée               | Le joueur a quitté la chasse ; il sort du classement.                                                                                                                                        | CU2.5, CU2.6        |
| EXCLUE                                                 | Exclue                   | Participation close par l'organisateur ; le joueur perd l'accès à la chasse.                                                                                                                 | CU7.6               |
| **Demande de rôle Organisateur (DEMANDE_ORGA.statut)** |                          |                                                                                                                                                                                              |                     |
| EN_ATTENTE                                             | En attente               | Demande déposée, non traitée ; les droits ne changent pas.                                                                                                                                   | RG-02, CU4.1        |
| APPROUVEE                                              | Approuvée                | Rôle Organisateur attribué.                                                                                                                                                                  | RG-02, CU8.2        |
| REFUSEE                                                | Refusée                  | Droits inchangés.                                                                                                                                                                            | RG-02, CU8.2        |
| **Compte (UTILISATEUR.statut_compte)**                 |                          |                                                                                                                                                                                              |                     |
| ACTIF                                                  | Actif                    | Compte utilisable.                                                                                                                                                                           | CU8.4               |
| SUSPENDU                                               | Suspendu                 | Connexion et participation impossibles jusqu'à fin_suspension.                                                                                                                               | RG-13, CU8.4        |
| BANNI                                                  | Banni                    | Sanction définitive.                                                                                                                                                                         | CU8.4               |
| ANONYMISE                                              | Anonymisé                | Compte supprimé ; scores conservés sous « Utilisateur anonyme ».                                                                                                                             | RG-03               |
| **Tentative de réponse (TENTATIVE.statut)**            |                          |                                                                                                                                                                                              |                     |
| EN_ATTENTE                                             | En attente de validation | Réponse par photo transmise à l'organisateur.                                                                                                                                                | CU3.5               |
| CORRECTE                                               | Correcte                 | Réponse acceptée ; l'étape est validée.                                                                                                                                                      | CU3.5               |
| INCORRECTE                                             | Incorrecte               | Réponse refusée ; un essai est décompté.                                                                                                                                                     | CU3.5               |
| **Signalement (SIGNALEMENT.statut)**                   |                          |                                                                                                                                                                                              |                     |
| OUVERT                                                 | Ouvert                   | Signalement déposé, en attente de traitement.                                                                                                                                                | RG-24, CU2.7, CU2.8 |
| TRAITE                                                 | Traité                   | Signalement suivi d'une dépublication ou d'une suppression (chasse), ou d'une réinitialisation du pseudo ou de l'avatar (compte).                                                            | CU8.6, CU8.9        |
| REJETE                                                 | Rejeté                   | Signalement classé sans suite.                                                                                                                                                               | CU8.6, CU8.9        |
| **Export des données (DEMANDE_EXPORT.statut)**         |                          |                                                                                                                                                                                              |                     |
| EN_COURS                                               | En cours                 | Archive en cours de génération ; aucune nouvelle demande acceptée.                                                                                                                           | CU6.2               |
| DISPONIBLE                                             | Disponible               | Archive téléchargeable pendant 48 heures.                                                                                                                                                    | CU6.2               |
| ECHEC                                                  | Échec                    | Génération impossible ; le joueur est invité à réessayer.                                                                                                                                    | CU6.2               |
| EXPIRE                                                 | Expiré                   | Lien de téléchargement périmé.                                                                                                                                                               | CU6.2               |

## 7.6 Cycles de vie

Les transitions ci-dessous reprennent les cas d'usage et les règles de gestion cités sur chaque flèche.

![Figure 4 – Diagramme d'états d'une chasse](figures/etats-chasse.svg){alt="Diagramme d'états d'une chasse : BROUILLON, PUBLIEE, DEPUBLIEE, ARCHIVEE, SUPPRIMEE et suppression physique d'une chasse sans inscrit."}

Le parcours d'une chasse est verrouillé dès qu'une participation a commencé (RG-10), quel que soit son statut.

![Figure 5 – Diagramme d'états d'une participation](figures/etats-participation.svg){alt="Diagramme d'états d'une participation : EN_ATTENTE, ACCEPTEE, REFUSEE, EN_COURS, TERMINEE, ABANDONNEE, EXCLUE."}

## 7.7 Correspondance avec le schéma Prisma

Le § 11.2 impose un code en anglais. Le schéma relationnel reste en français, langue du métier et du présent document : la correspondance est portée par le schéma Prisma, dont les modèles et les champs sont nommés en anglais et reliés aux tables et colonnes françaises par `@@map` et `@map`.

```prisma
model Hunt {
  id          String     @id @default(uuid()) @map("id_chasse")
  title       String     @map("titre")
  status      HuntStatus @default(DRAFT) @map("statut")
  organizerId String     @map("id_organisateur")
  organizer   User       @relation(fields: [organizerId], references: [id])
  steps       Step[]

  @@map("chasse")
}

enum HuntStatus {
  DRAFT       @map("BROUILLON")
  PUBLISHED   @map("PUBLIEE")
  UNPUBLISHED @map("DEPUBLIEE")
  ARCHIVED    @map("ARCHIVEE")
  DELETED     @map("SUPPRIMEE")
}
```

| **Table**         | **Modèle Prisma**  | **Table**     | **Modèle Prisma** |
| ----------------- | ------------------ | ------------- | ----------------- |
| UTILISATEUR       | `User`             | CHASSE        | `Hunt`            |
| ROLE              | `Role`             | FILTRER       | `AccessListEntry` |
| POSSEDER          | `UserRole`         | SIGNALEMENT   | `Report`          |
| SESSION           | `Session`          | ETAPE         | `Step`            |
| DEMANDE_ORGA      | `OrganizerRequest` | OPTION_QCM    | `ChoiceOption`    |
| NOTE_ORGA         | `OrganizerNote`    | INDICE        | `Hint`            |
| CONSENTEMENT      | `Consent`          | PARTICIPATION | `Participation`   |
| JETON             | `Token`            | VALIDER       | `StepValidation`  |
| DEMANDE_EXPORT    | `DataExport`       | TENTATIVE     | `Attempt`         |
| NOTIFICATION      | `Notification`     | REVELER       | `HintReveal`      |
| JOURNAL_AUDIT     | `AuditLog`         | BADGE         | `Badge`           |
| PARAMETRE         | `Setting`          | OBTENIR       | `UserBadge`       |
| BLOCAGE_CONNEXION | `LoginThrottle`    |               |                   |

# 8. Architecture et choix techniques

## 8.1 Stack technique

| **Domaine**                       | **Choix**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Front-end**                     | React, Vite et TypeScript, sous forme de PWA. Une seule famille de bibliothèques, TanStack, pour la navigation (TanStack Router), les données serveur (TanStack Query : cache, relance, état hors-ligne) et les formulaires (TanStack Form) ; Zod pour la validation des saisies ; Tailwind CSS et composants accessibles Radix UI (shadcn/ui) ; vite-plugin-pwa (Workbox) pour le Service Worker.                                                                                                                                               |
| **Back-end**                      | NestJS (TypeScript, Node.js LTS)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Données**                       | PostgreSQL ; ORM Prisma, pour des migrations versionnées et typées                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Cartographie**                  | Leaflet, OpenStreetMap et API Geolocation du navigateur ; distances calculées par la formule de Haversine (§ 8.8)                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Authentification et sécurité**  | JWT (jeton d'accès) et sessions révocables enregistrées en base (jeton de rafraîchissement, RG-17), hachage Argon2id, contrôle d'accès par rôle (Guards NestJS), en-têtes de sécurité (Helmet), limitation de débit (@nestjs/throttler)                                                                                                                                                                                                                                                                                                          |
| **Hors-ligne**                    | Service Workers et IndexedDB                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Fichiers**                      | Volume disque du serveur ; fichiers servis par l'API après contrôle d'accès ; images réencodées avec sharp (redimensionnement, suppression des métadonnées)                                                                                                                                                                                                                                                                                                                                                                                      |
| **Tâches de fond**                | File de tâches portée par PostgreSQL (pg-boss) : export des données, envoi des e-mails, tâches planifiées (§ 8.9)                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **E-mails**                       | Envoi par SMTP (Nodemailer) ; Mailpit en développement et en CI ; offre gratuite d'un service d'envoi pour la démonstration. Le fournisseur de production est choisi par le client : seuls les paramètres SMTP changent.                                                                                                                                                                                                                                                                                                                         |
| **Journalisation et supervision** | Journaux structurés en JSON (Pino), identifiant de corrélation par requête, route de contrôle `/health`, sonde de disponibilité externe                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Documentation de l'API**        | OpenAPI 3, générée à partir du code par @nestjs/swagger (§ 8.6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Déploiement**                   | Conteneurs Docker orchestrés par Docker Compose sur le serveur de l'équipe ; reverse proxy Caddy, avec certificat HTTPS automatique (§ 8.9)                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Intégration et qualité**        | GitHub Actions (pipeline découpé en 5 jobs : quality, security, test, build, e2e, complétés par un job de release) ; ESLint (incluant eslint-plugin-jsx-a11y pour les contrôles d'accessibilité WCAG/RGAA) et Prettier (`--check`) ; vérification de typage TypeScript (`tsc --noEmit`) et validation du schéma Prisma (prisma validate / prisma generate) ; Gitleaks et npm audit (détection de secrets et audit des vulnérabilités) ; Jest (tests unitaires et d'intégration API avec PostgreSQL isolé) et Playwright (tests de bout en bout). |

## 8.2 Choix d'une PWA

Par rapport à des applications natives, la PWA apporte trois avantages :

- **Base de code unique :** une seule application à maintenir pour le web, le mobile et l'ordinateur.
- **Indépendance vis-à-vis des magasins d'applications :** ni frais annuels Apple ou Google, ni délai de validation.
- **Fonctionnement hors-ligne :** les Service Workers mettent en cache la carte et l'étape courante du parcours en cas de perte de réseau sur le terrain (RG-07).

## 8.3 Sécurité et RGPD

- **Authentification :** mots de passe hachés (RG-01), blocage temporaire après cinq échecs de connexion (RG-18), messages d'erreur qui ne révèlent pas l'existence d'un compte.
- **Contrôle d'accès :** droits vérifiés par le serveur pour chaque rôle (§ 4.3) et cloisonnement des données (RG-16).
- **Géolocalisation :** consentement explicite et suivi limité à la partie active (RG-05).
- **Droits des personnes :** suppression définitive du compte (RG-03), export des données (CU6.2) et point de contact pour toute demande. Les traitements, leurs bases légales et leurs durées de conservation sont détaillés au § 8.7.
- **Journaux :** masquage ou anonymisation des données personnelles dans les logs.
- **Validation des entrées et erreurs :** contrôle systématique des données entrantes côté API (DTO / class-validator), requêtes paramétrées via Prisma et gestion centralisée des exceptions HTTP sans exposition de stack traces en production.

**Sessions (RG-17)**

- **Jeton d'accès :** JWT signé, valable 15 minutes. Il porte l'identifiant de l'utilisateur, ses rôles et l'identifiant de sa session. La PWA le garde en mémoire, jamais dans le stockage local, et l'envoie dans l'en-tête `Authorization`.
- **Jeton de rafraîchissement :** valeur aléatoire, valable 30 jours, posée dans un cookie `httpOnly`, `Secure`, `SameSite=Strict`, limité au chemin `/api/v1/auth`. Le serveur n'en conserve que l'empreinte (SESSION.jeton_hash). Il est remplacé à chaque renouvellement ; la présentation d'un jeton déjà utilisé révèle un vol et ferme la session.
- **Révocation :** à chaque requête, le Guard d'authentification vérifie que la session n'est pas révoquée et que le compte est actif. Une déconnexion, une sanction ou une suppression de compte prend donc effet dès la requête suivante, sans attendre l'expiration du jeton d'accès.
- **CSRF :** seules les routes `/auth/refresh` et `/auth/logout` lisent le cookie. Elles sont protégées par `SameSite=Strict` et par le contrôle de l'en-tête `Origin`. Toutes les autres routes exigent l'en-tête `Authorization`, qu'un site tiers ne peut pas forger.
- **Rechargement de la page :** le jeton d'accès étant perdu, la PWA en demande un nouveau par `/auth/refresh`. Sans réseau, elle affiche l'étape courante en cache et garde la validation en file jusqu'au retour de la connexion (RG-07).

**Limitation des tentatives (RG-18)**

Le blocage par compte seul permettrait à un tiers de verrouiller le compte d'autrui, et son message révélerait l'existence du compte. Le compteur porte donc sur le couple (adresse e-mail saisie, adresse IP), que l'adresse corresponde ou non à un compte : la réponse est la même dans les deux cas, et le titulaire qui se connecte depuis une autre adresse IP n'est pas bloqué. Une limite par adresse IP (20 tentatives par quart d'heure) couvre l'essai d'un même mot de passe sur de nombreux comptes. Une limite globale de débit s'applique en outre à toute l'API.

**Couverture de l'OWASP Top 10:2025**

| **Risque**                                  | **Mesures prévues**                                                                                                                                                                                                                                       |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A01 – Broken Access Control                 | Guards par rôle sur chaque route (§ 4.3) ; filtrage par propriétaire (RG-16) ; identifiants non devinables (UUID) ; CORS limité à l'origine de la PWA ; tests d'autorisation par rôle dans la CI (CR-1).                                                  |
| A02 – Security Misconfiguration             | En-têtes posés par Helmet (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy limitant la géolocalisation à l'application) ; configuration validée au démarrage ; documentation Swagger et traces d'erreur désactivées en production. |
| A03 – Software Supply Chain Failures        | npm audit bloquant sur les vulnérabilités critiques ou élevées ; fichier de verrouillage versionné et installation par `npm ci` ; images Docker et actions GitHub à version fixée.                                                                        |
| A04 – Cryptographic Failures                | HTTPS obligatoire (HSTS) ; Argon2id pour les mots de passe ; jetons, liens et clés de blocage stockés sous forme d'empreinte ; secrets hors du dépôt (Gitleaks).                                                                                          |
| A05 – Injection                             | Validation des entrées par liste blanche (DTO / class-validator) ; requêtes paramétrées (Prisma) ; échappement par React et CSP ; contrôle du type réel des fichiers reçus.                                                                               |
| A06 – Insecure Design                       | Validations vérifiées par le serveur et non-divulgation du parcours (RG-15) ; moindre privilège (§ 4.2) ; nombre d'essais limité ; analyse des risques (§ 10).                                                                                            |
| A07 – Authentication Failures               | Politique de mot de passe (RG-01) ; sessions révocables et rotation du jeton de rafraîchissement (RG-17) ; limitation des tentatives (RG-18) ; messages génériques.                                                                                       |
| A08 – Software or Data Integrity Failures   | Branche principale protégée, relecture obligatoire avant fusion (§ 11.1) ; pipeline obligatoire ; images construites par la CI ; migrations versionnées.                                                                                                  |
| A09 – Security Logging & Alerting Failures  | Journal d'audit des actions d'administration (JOURNAL_AUDIT) ; journaux structurés sans donnée personnelle en clair ; alerte en cas d'indisponibilité ou de pic d'échecs de connexion.                                                                    |
| A10 – Mishandling of Exceptional Conditions | Filtre d'exceptions global et format d'erreur unique (§ 8.6) ; refus par défaut si un contrôle d'accès échoue ; délais d'expiration sur les appels sortants (SMTP) ; reprises bornées des tâches de fond.                                                 |

## 8.4 Vue de contexte

La vue de contexte situe le prototype parmi ses utilisateurs et les services externes qu'il sollicite. Elle reprend la stack du § 8.1.

![Figure 6 – Vue de contexte](figures/contexte.svg){alt="Vue de contexte : les trois rôles utilisent la PWA, qui appelle l'API NestJS reliée à PostgreSQL et au volume de fichiers ; services externes : géolocalisation du navigateur, tuiles OpenStreetMap, envoi d'e-mails."}

## 8.5 Diagrammes de séquence

Les quatre diagrammes suivants décrivent les échanges les plus sensibles du prototype : l'authentification, le renouvellement et la révocation d'une session, la validation d'une étape et la synchronisation d'une validation faite hors-ligne.

![Figure 7 – Authentification (CU1.2)](figures/seq-authentification.svg){.fig-seq alt="Diagramme de séquence de la connexion : contrôle du blocage, de l'existence du compte et du mot de passe, puis du statut du compte, création de la session et émission des jetons."}

![Figure 8 – Renouvellement et révocation d'une session (RG-17)](figures/seq-session.svg){.fig-seq alt="Diagramme de séquence : renouvellement du jeton d'accès par rotation du jeton de rafraîchissement, détection d'un jeton réutilisé, puis révocation des sessions lors d'une sanction."}

![Figure 9 – Validation d'une étape (CU3.1, CU3.4, CU3.5)](figures/seq-validation.svg){.fig-seq alt="Diagramme de séquence de la validation d'une étape par position, code ou réponse : contrôle des essais, comparaison, enregistrement."}

![Figure 10 – Synchronisation d'une validation hors-ligne (RG-07)](figures/seq-hors-ligne.svg){.fig-seq alt="Diagramme de séquence : mise en file IndexedDB d'une validation faite sans réseau, puis transmission et vérification par le serveur au retour du réseau, avant le chargement de l'étape suivante."}

## 8.6 Contrat et routes de l'API

**Conventions**

- **Forme :** API REST en JSON, préfixée par `/api/v1`. Les identifiants sont des UUID ; les dates sont au format ISO 8601, en UTC.
- **Erreurs :** toute erreur est renvoyée au format _Problem Details_ (RFC 9457, type `application/problem+json`) : `type`, `title`, `status`, `detail`, `instance`, complétés par un `code` applicatif stable (par exemple `HUNT_LOCKED`) et, pour une erreur de validation, par la liste `errors` des champs en cause.
- **Codes de statut :** 400 pour une entrée invalide, 401 sans session valide, 403 pour un rôle insuffisant, 404 pour une ressource absente ou non visible de l'appelant, 409 pour un conflit d'état (chasse verrouillée, joueur déjà inscrit), 429 lorsqu'une limite de débit ou de tentatives est atteinte.
- **Pagination :** les listes acceptent `page` et `limit` (20 par défaut, 100 au plus) et renvoient `{ data, meta: { page, limit, total } }`.
- **Documentation :** la description OpenAPI 3 est générée à partir des contrôleurs et des DTO. L'interface Swagger est exposée sur `/api/docs` hors production ; le fichier `openapi.json` est produit par la CI à chaque build.
- **Fichiers :** envoi en `multipart/form-data` ; formats JPEG, PNG et WebP, 5 Mo au plus. Le serveur contrôle le type réel du fichier, le réencode et en retire les métadonnées (une photo peut contenir une position GPS), puis l'enregistre sous un nom aléatoire. Les fichiers sont servis par `GET /files/{id}`, qui applique les mêmes droits que la ressource à laquelle ils sont rattachés.

**Routes**

Les routes ci-dessous découlent des cas d'usage (§ 6) et des règles de gestion (§ 5). Elles sont nommées en anglais, comme le code (§ 11.2). Le rôle indiqué est vérifié par le serveur à chaque appel (§ 4.3) ; un organisateur ou un administrateur dispose aussi des routes du joueur.

| **Méthode**                    | **Route**                                         | **Rôle minimal** | **Référence**              |
| ------------------------------ | ------------------------------------------------- | ---------------- | -------------------------- |
| **Authentification et compte** |                                                   |                  |                            |
| POST                           | `/auth/register`                                  | Public           | CU1.1, RG-01, RG-19        |
| POST                           | `/auth/login`                                     | Public           | CU1.2, RG-13, RG-18        |
| POST                           | `/auth/refresh`                                   | Public (cookie)  | RG-17                      |
| POST                           | `/auth/logout`                                    | Public (cookie)  | CU1.3, RG-17               |
| POST                           | `/auth/password/forgot`                           | Public           | CU1.5                      |
| POST                           | `/auth/password/reset`                            | Public           | CU1.4, CU1.5               |
| POST                           | `/auth/email/confirm`                             | Public           | CU6.1                      |
| POST                           | `/me/password/reset-link`                         | Joueur           | CU1.4                      |
| GET, PATCH                     | `/me`                                             | Joueur           | CU6.1                      |
| PUT                            | `/me/avatar`                                      | Joueur           | CU6.1                      |
| PUT                            | `/me/password`                                    | Joueur           | CU6.1, RG-01               |
| POST                           | `/me/email`                                       | Joueur           | CU6.1                      |
| PUT                            | `/me/consents`                                    | Joueur           | CU6.1, RG-05, RG-26        |
| DELETE                         | `/me`                                             | Joueur           | CU1.6, RG-03, RG-04        |
| POST                           | `/me/exports`                                     | Joueur           | CU6.2                      |
| GET                            | `/me/exports/{id}`                                | Joueur           | CU6.2                      |
| GET                            | `/me/exports/{id}/download`                       | Joueur           | CU6.2                      |
| GET                            | `/me/inventory`                                   | Joueur           | CU5.1                      |
| GET, PATCH                     | `/me/notifications[/{id}]`                        | Joueur           | CU6.3, RG-26               |
| POST                           | `/me/notifications/read-all`                      | Joueur           | CU6.3                      |
| POST                           | `/me/organizer-requests`                          | Joueur           | CU4.1, RG-02, RG-19        |
| **Catalogue et inscription**   |                                                   |                  |                            |
| GET                            | `/hunts`                                          | Joueur           | CU2.1, RG-10, RG-27        |
| GET                            | `/hunts/{id}`                                     | Joueur           | CU2.2, RG-27               |
| POST                           | `/hunts/join-by-code`                             | Joueur           | CU2.3, RG-27               |
| POST                           | `/hunts/{id}/participations`                      | Joueur           | CU2.4, RG-12, RG-22, RG-27 |
| POST                           | `/hunts/{id}/reports`                             | Joueur           | CU2.7, RG-24               |
| POST                           | `/users/{id}/reports`                             | Joueur           | CU2.8, RG-24               |
| GET                            | `/me/participations`                              | Joueur           | CU2.5                      |
| POST                           | `/participations/{id}/abandon`                    | Joueur           | CU2.5                      |
| GET                            | `/hunts/{id}/leaderboard`                         | Joueur           | CU2.6                      |
| **Jeu sur le terrain**         |                                                   |                  |                            |
| POST                           | `/participations/{id}/start`                      | Joueur           | CU3.6, RG-05, RG-21        |
| GET                            | `/participations/{id}`                            | Joueur           | CU3.1, CU3.3, RG-08, RG-15 |
| POST                           | `/participations/{id}/steps/{stepId}/validations` | Joueur           | CU3.1, CU3.4, RG-06, RG-07 |
| POST                           | `/participations/{id}/steps/{stepId}/attempts`    | Joueur           | CU3.5                      |
| POST                           | `/participations/{id}/hints/{hintId}/reveal`      | Joueur           | CU3.2, RG-08, RG-21, RG-22 |
| GET                            | `/files/{id}`                                     | Joueur           | § 8.6                      |
| **Organisateur**               |                                                   |                  |                            |
| GET                            | `/organizer/hunts`                                | Organisateur     | CU7.5, RG-16               |
| POST                           | `/organizer/hunts`                                | Organisateur     | CU7.1                      |
| GET, PATCH                     | `/organizer/hunts/{id}`                           | Organisateur     | CU7.1, CU7.3               |
| PUT                            | `/organizer/hunts/{id}/cover`                     | Organisateur     | CU7.1, CU7.3               |
| DELETE                         | `/organizer/hunts/{id}`                           | Organisateur     | CU7.1                      |
| GET, POST, PATCH, DELETE       | `/organizer/hunts/{id}/steps[/{stepId}]`          | Organisateur     | CU7.2, RG-10, RG-15        |
| GET, POST, PATCH, DELETE       | `/organizer/steps/{stepId}/hints[/{hintId}]`      | Organisateur     | CU7.2                      |
| PUT                            | `/organizer/steps/{stepId}/hints/{hintId}/image`  | Organisateur     | CU7.2                      |
| GET, POST, PATCH, DELETE       | `/organizer/hunts/{id}/badges[/{badgeId}]`        | Organisateur     | CU7.3                      |
| PUT                            | `/organizer/hunts/{id}/badges/{badgeId}/image`    | Organisateur     | CU7.3                      |
| POST                           | `/organizer/hunts/{id}/publish`                   | Organisateur     | CU7.4, RG-09, RG-25        |
| GET                            | `/organizer/hunts/{id}/dashboard`                 | Organisateur     | CU7.5, RG-16               |
| GET                            | `/organizer/hunts/{id}/participations`            | Organisateur     | CU7.6                      |
| PATCH                          | `/organizer/participations/{id}`                  | Organisateur     | CU7.6                      |
| GET, PATCH                     | `/organizer/attempts[/{id}]`                      | Organisateur     | CU3.5                      |
| GET, POST, DELETE              | `/organizer/hunts/{id}/access-lists`              | Organisateur     | CU7.7                      |
| GET, POST, DELETE              | `/organizer/notes[/{id}]`                         | Organisateur     | CU7.8, RG-11               |
| **Administration**             |                                                   |                  |                            |
| GET                            | `/admin/dashboard`                                | Administrateur   | CU8.1                      |
| GET                            | `/admin/users`, `/admin/hunts`                    | Administrateur   | CU8.1                      |
| GET                            | `/admin/organizer-requests`                       | Administrateur   | CU8.1, CU8.2               |
| PATCH                          | `/admin/organizer-requests/{id}`                  | Administrateur   | CU8.2, RG-02               |
| PUT, DELETE                    | `/admin/users/{id}/roles/organizer`               | Administrateur   | CU8.3                      |
| POST, DELETE                   | `/admin/users/{id}/sanctions`                     | Administrateur   | CU8.4, RG-13               |
| POST                           | `/admin/users/{id}/profile-reset`                 | Administrateur   | CU8.9                      |
| DELETE                         | `/admin/users/{id}`                               | Administrateur   | CU8.5, RG-03, RG-04        |
| PATCH                          | `/admin/hunts/{id}/owner`                         | Administrateur   | RG-04                      |
| POST                           | `/admin/hunts/{id}/unpublish`                     | Administrateur   | CU8.6, RG-23               |
| POST                           | `/admin/hunts/{id}/republish`                     | Administrateur   | CU8.6, RG-23               |
| DELETE                         | `/admin/hunts/{id}`                               | Administrateur   | CU8.6, RG-14               |
| GET, PATCH                     | `/admin/reports[/{id}]`                           | Administrateur   | CU8.1, CU8.6, CU8.9, RG-24 |
| GET, POST, PATCH, DELETE       | `/admin/achievements[/{id}]`                      | Administrateur   | CU8.7                      |
| PUT                            | `/admin/achievements/{id}/image`                  | Administrateur   | CU8.7                      |
| GET, PATCH                     | `/admin/settings[/{code}]`                        | Administrateur   | CU8.8, RG-25               |
| **Exploitation**               |                                                   |                  |                            |
| GET                            | `/health`                                         | Public           | § 8.9                      |

La photo d'une réponse (CU3.5) est envoyée avec la tentative, sur la route `/attempts`, en `multipart/form-data`.

## 8.7 Protection des données personnelles

**Rôles.** Out of Cache, qui exploitera la plateforme, est responsable de traitement. Pendant le prototype, le studio agit comme sous-traitant : il héberge les données de l'environnement de démonstration sur un serveur situé dans l'Union européenne et n'y accède que pour les besoins du projet. Le tableau ci-dessous est la proposition du studio ; les bases légales et les durées sont à faire valider par le client avant toute ouverture au public.

| **Données**                                                                    | **Finalité**                                      | **Base légale**                    | **Conservation**                                                                                    |
| ------------------------------------------------------------------------------ | ------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| Compte : adresse e-mail, pseudo, avatar, mot de passe haché                    | Gestion du compte, accès au jeu                   | Exécution du contrat (CGU)         | Durée de vie du compte ; anonymisation à la suppression ou après 24 mois sans connexion (RG-20)     |
| Participations, validations (date et mode), indices révélés, badges, couronnes | Déroulement du jeu, classements                   | Exécution du contrat               | Durée de vie du compte, puis conservées sous forme anonyme (RG-03)                                  |
| Coordonnées GPS des validations                                                | Vérifier une validation, traiter une contestation | Consentement (RG-05)               | 30 jours après la fin de la participation ; effacement immédiat à la suppression du compte          |
| Contenu des tentatives : texte, photo                                          | Validation par l'organisateur, contestation       | Exécution du contrat               | 30 jours après la fin de la participation ; effacement immédiat à la suppression du compte          |
| Consentements et préférences                                                   | Preuve du consentement                            | Obligation légale                  | Durée de vie du compte                                                                              |
| Sessions, jetons à usage unique                                                | Sécurité des accès                                | Intérêt légitime                   | Purge 7 jours après expiration, usage ou révocation                                                 |
| Compteurs de blocage (empreintes, sans adresse en clair)                       | Protection contre les essais de mots de passe     | Intérêt légitime                   | 24 heures                                                                                           |
| Journal d'audit                                                                | Traçabilité des actions d'administration          | Intérêt légitime                   | 12 mois                                                                                             |
| Demandes d'export                                                              | Droit d'accès et de portabilité                   | Obligation légale                  | Archive supprimée à l'expiration du lien (48 heures) ; trace de la demande conservée 12 mois        |
| Notifications                                                                  | Information de l'utilisateur                      | Exécution du contrat               | 90 jours                                                                                            |
| Signalements                                                                   | Modération des contenus et des comptes            | Intérêt légitime                   | 12 mois après leur traitement                                                                       |
| Notes privées des organisateurs                                                | Organisation des chasses                          | Intérêt légitime de l'organisateur | Jusqu'à leur suppression par leur auteur ou à la suppression du compte du joueur (RG-11) ; voir R13 |
| Journaux techniques, sans donnée personnelle en clair                          | Exploitation et sécurité                          | Intérêt légitime                   | 6 mois                                                                                              |

- **Minimisation.** La position affichée sur la carte reste sur le terminal du joueur. Elle n'est transmise au serveur qu'au moment d'une validation par position, et seulement si le joueur y a consenti pour la partie en cours (RG-05). Aucun suivi continu n'est enregistré.
- **Anonymisation.** À la suppression d'un compte, l'adresse e-mail, le pseudo, l'avatar et le mot de passe sont effacés, les coordonnées GPS et le contenu des tentatives sont supprimés, les sessions sont fermées et les notes qui visent le joueur sont supprimées. Les participations restent, rattachées à un compte au statut ANONYMISE.
- **Droits des personnes.** Accès et portabilité par l'export (CU6.2), effacement (CU1.6), rectification et retrait du consentement depuis le profil (CU6.1). La politique de confidentialité indique un point de contact pour toute autre demande.
- **Mineurs.** En France, un mineur peut consentir seul au traitement de ses données par un service en ligne à partir de 15 ans : c'est le seuil retenu pour créer un compte (RG-19). L'âge est déclaré par l'utilisateur ; ce contrôle déclaratif est jugé proportionné pour un prototype qui ne s'adresse pas spécifiquement aux enfants. Un usage scolaire avec des élèves plus jeunes passerait par le compte d'un adulte et sort du périmètre.
- **Durées.** Les durées retenues pour le journal d'audit et les journaux techniques suivent la recommandation de la CNIL sur la journalisation (six mois à un an).

## 8.8 Géolocalisation, carte et hors-ligne

- **Calcul de distance.** La distance entre la position transmise et le repère est calculée dans l'API par la formule de Haversine. À l'échelle d'un rayon de validation de quelques mètres à quelques dizaines de mètres, son écart avec un calcul géodésique exact est négligeable devant l'imprécision du GPS. Une étape en mode Position est validée si cette distance est inférieure ou égale à ETAPE.rayon_validation_m.
- **Filtre par zone.** Le catalogue filtre d'abord les chasses par un rectangle englobant sur les coordonnées de la zone de départ, qui s'appuie sur un index classique, puis trie le résultat par distance.
- **Pourquoi pas PostGIS.** Prisma ne gère pas nativement les types géographiques : PostGIS imposerait des requêtes SQL écrites à la main, hors du typage de l'ORM, pour un volume de quelques dizaines de chasses. Les coordonnées restant stockées en latitude et longitude, PostGIS pourra être ajouté plus tard sans changer le modèle.
- **Précision.** Le cercle de précision du GPS est affiché au joueur ; le rayon de validation est réglable par étape, et les modes Code et Réponse restent disponibles là où le GPS est peu fiable (R05). Le rayon par défaut (5 m) est du même ordre que l'erreur courante d'un GPS de téléphone : l'organisateur l'élargit là où le terrain l'exige (CU7.2).
- **Tuiles.** Seules les tuiles réellement consultées sont mises en cache, conformément aux conditions d'usage des serveurs OpenStreetMap ; le fournisseur de tuiles est un paramètre de configuration (R08).
- **Contenu du cache hors-ligne (RG-07).** L'application elle-même, les tuiles consultées, l'étape courante avec ses indices déjà révélés, le dernier classement, le dernier inventaire et les dernières notifications. La file d'attente contient au plus une validation : celle de l'étape courante.

## 8.9 Déploiement et exploitation {.nouvelle-page}

Le prototype est déployé sur le serveur de l'équipe, sous forme de conteneurs. Cet environnement sert à la pré-recette, à la recette et aux démonstrations. La mise en production n'entre pas dans la prestation (§ 3.2) : les conteneurs et la procédure décrits ici sont remis au client, qui les réutilise sur l'infrastructure de son choix.

![Figure 11 – Vue de déploiement](figures/deploiement.svg){alt="Vue de déploiement : sur le serveur, Caddy termine HTTPS, sert la PWA et relaie les appels vers l'API NestJS, reliée à PostgreSQL et au volume de fichiers ; GitHub Actions construit les images et déploie ; une sauvegarde quotidienne est copiée hors du serveur."}

| **Conteneur**     | **Rôle**                                                                                                                       | **Données persistantes**    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| `proxy` (Caddy)   | Termine HTTPS avec un certificat obtenu et renouvelé automatiquement ; sert les fichiers de la PWA ; relaie `/api` vers l'API. | Certificats                 |
| `api` (NestJS)    | API REST et exécution des tâches de fond (pg-boss).                                                                            | Volume des fichiers envoyés |
| `db` (PostgreSQL) | Base de données de l'application et file de tâches.                                                                            | Volume de la base           |

| **Environnement** | **Usage**                             | **Particularités**                                                                                  |
| ----------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Local             | Développement                         | Docker Compose ; Mailpit pour lire les e-mails ; jeu de données de test (§ 11.3).                   |
| CI                | Vérification de chaque pull request   | Services éphémères de GitHub Actions ; base PostgreSQL de test recréée à chaque exécution.          |
| Démonstration     | Pré-recette, recette et démonstration | Serveur de l'équipe, HTTPS, jeu de données de démonstration ; version figée avant le jalon 5 (R16). |

- **Secrets.** Aucun secret dans le dépôt (contrôle Gitleaks). Les secrets de déploiement sont des secrets GitHub Actions ; ceux de l'application sont dans un fichier d'environnement présent sur le seul serveur, lisible par le seul compte de service. Tout secret exposé est renouvelé (R14).
- **Livraison.** À chaque version (§ 11.4), la CI construit les images, les publie dans le registre de conteneurs de GitHub, puis déploie par SSH : sauvegarde de la base, application des migrations (`prisma migrate deploy`), redémarrage des conteneurs, contrôle de `/health`.
- **Retour arrière.** Redéploiement de l'image précédente. Pendant le prototype, les migrations sont additives (ajout de tables ou de colonnes) : l'image précédente reste compatible avec le schéma courant.
- **Sauvegardes.** Les fichiers et la base résident sur une seule machine. Un export de la base et une archive du volume de fichiers sont produits chaque nuit, copiés hors du serveur et conservés 7 jours. Une restauration complète est testée avant le jalon 5 (R17).
- **Supervision.** La route `/health` contrôle l'API et sa connexion à la base. Une sonde externe l'interroge à intervalle régulier et alerte l'équipe par e-mail. Le détail de la supervision est arrêté au jalon 4.

| **Tâche de fond**                                                        | **Déclenchement**           | **Référence** |
| ------------------------------------------------------------------------ | --------------------------- | ------------- |
| Génération de l'archive d'export                                         | À la demande                | CU6.2         |
| Envoi des e-mails                                                        | À la demande, avec reprises | RG-26         |
| Archivage des chasses arrivées à leur date de fin                        | Toutes les 5 minutes        | RG-22         |
| Levée des suspensions arrivées à leur terme                              | Toutes les 5 minutes        | CU8.4         |
| Purge des coordonnées GPS et du contenu des tentatives                   | Chaque nuit                 | § 8.7         |
| Purge des sessions, jetons, exports, notifications et signalements échus | Chaque nuit                 | § 8.7         |
| Préavis puis anonymisation des comptes inactifs                          | Chaque nuit                 | RG-20         |
| Sauvegarde de la base et des fichiers                                    | Chaque nuit                 | R17           |

# 9. Organisation du projet

## 9.1 Parties prenantes

Out of Cache commande le prototype et décide de la poursuite du projet. Le studio réunit quatre membres polyvalents. Aucun rôle n'est attribué à une personne de façon permanente : chaque membre pilote des tickets, relit ceux des autres et tient à son tour le rôle de référent de jalon. Le code est produit par des agents IA (§ 9.5), qui sont un outil et non un acteur du projet : ils n'apparaissent donc pas dans la matrice RACI (§ 9.3).

## 9.2 Démarche et jalons

Le projet suit cinq jalons. Chacun est validé avant le passage au suivant et son échéance est ferme.

| **Jalon**            | **Contenu**                                                                                                                                                         | **Échéance**     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| **1. Cadrage**       | Analyse des besoins et personas, périmètre, renoncements et critères de réussite, cahier des charges.                                                               | 27 novembre 2026 |
| **2. Conception**    | Parcours utilisateur et maquettes, règles de gestion, architecture, modèle de données, backlog, stratégie de tests.                                                 | 18 décembre 2026 |
| **3. Construction**  | Authentification et rôles, interface PWA et carte, API et persistance, relecture du code et tests unitaires.                                                        | 12 février 2027  |
| **4. Consolidation** | CI/CD et conteneurisation, sécurité et RGPD, tests de bout en bout, supervision, documentation ; centre de notifications, signalement et paramétrage de la monnaie. | 23 avril 2027    |
| **5. Démonstration** | Démonstration au client, bilan et limites, décision de poursuite.                                                                                                   | 29 juin 2027     |

Pendant la construction, les fonctionnalités sont réalisées dans l'ordre de leurs dépendances : comptes utilisateurs, tableau de bord d'administration, demande de rôle Organisateur, puis création et publication des chasses, parcours de jeu sur le terrain et gamification.

Les maquettes mobiles des écrans clés (catalogue, écran de jeu, carte, validation d'une étape, écran de résultat) sont présentées au client au jalon 2. La construction du parcours de jeu ne commence qu'une fois l'ergonomie mobile validée par lui.

## 9.3 Matrice RACI

_R : réalise · A : approuve et rend compte · C : consulté · I : informé_

Les responsabilités sont portées par des rôles, que les quatre membres tiennent tour à tour :

- **Référent de jalon :** un membre de l'équipe, désigné à l'ouverture de chaque jalon. Il tient le registre des risques, suit le prévu et le réalisé (§ 9.6) et rend compte au client. Le rôle change de titulaire à chaque jalon. Le référent du jalon 2 (Conception) est Keryan HOUSSIN.
- **Pilote :** le membre à qui un ticket ou un livrable est attribué. Il rédige le ticket, lance l'agent IA, vérifie le résultat, ouvre la pull request et répond du travail livré.
- **Relecteur :** un autre membre, qui relit la pull request et en approuve la fusion. Il doit pouvoir expliquer le code relu et partage avec le pilote la responsabilité du code fusionné.
- **Équipe :** les autres membres.

Chaque attribution laisse une trace vérifiable : le pilote est l'assigné du ticket et l'auteur de la pull request ; le relecteur est l'auteur de son approbation, exigée par la protection de la branche principale (§ 11.1) ; le référent de chaque jalon est inscrit au journal des décisions.

| **Activité**                                  | **Client** | **Référent de jalon** | **Pilote** | **Relecteur** | **Équipe** |
| --------------------------------------------- | :--------: | :-------------------: | :--------: | :-----------: | :--------: |
| **1. Cadrage**                                |            |                       |            |               |            |
| Analyse des besoins et personas               |     C      |         **A**         |   **R**    |       C       |     C      |
| Périmètre, renoncements, critères de réussite |   **A**    |         **R**         |     C      |       C       |     C      |
| Cahier des charges                            |     C      |         **A**         |   **R**    |     **R**     |     C      |
| **2. Conception**                             |            |                       |            |               |            |
| Parcours utilisateur et maquettes             |   **A**    |         **R**         |   **R**    |       C       |     C      |
| Règles de gestion                             |     C      |         **A**         |   **R**    |     **R**     |     C      |
| Architecture et choix des technologies        |     I      |         **A**         |   **R**    |     **R**     |     C      |
| Modèle de données (MCD, MLD)                  |     I      |         **A**         |   **R**    |     **R**     |     C      |
| Backlog et découpage en tickets               |     C      |         **A**         |   **R**    |       C       |   **R**    |
| Stratégie de tests                            |     I      |         **A**         |   **R**    |     **R**     |     C      |
| **3. Construction**                           |            |                       |            |               |            |
| Authentification et rôles (RBAC)              |     I      |           I           |  **A, R**  |     **R**     |     C      |
| Interface PWA et carte                        |     I      |           I           |  **A, R**  |     **R**     |     C      |
| API et persistance                            |     I      |           I           |  **A, R**  |     **R**     |     C      |
| Relecture du code (pull requests)             |     I      |           I           |   **A**    |     **R**     |     I      |
| Tests unitaires et tests d'API                |     I      |           I           |  **A, R**  |     **R**     |     I      |
| **4. Consolidation**                          |            |                       |            |               |            |
| CI/CD et conteneurisation                     |     I      |         **A**         |   **R**    |     **R**     |     C      |
| Sécurité et RGPD                              |     C      |         **A**         |   **R**    |     **R**     |     C      |
| Tests de bout en bout (Playwright)            |     I      |         **A**         |   **R**    |     **R**     |     C      |
| Logs et supervision                           |     I      |         **A**         |   **R**    |     **R**     |     I      |
| Documentation technique                       |     I      |         **A**         |   **R**    |     **R**     |     C      |
| **5. Démonstration**                          |            |                       |            |               |            |
| Préparation de la démonstration               |     C      |         **A**         |   **R**    |       C       |   **R**    |
| Recette et procès-verbal (§ 2.3)              |   **A**    |         **R**         |     C      |       C       |     C      |
| Bilan, limites et suites du projet            |     C      |         **A**         |   **R**    |       C       |   **R**    |
| Décision de poursuite du projet               |   **A**    |         **R**         |     I      |       I       |     I      |

## 9.4 Livrables

- Note de cadrage et cahier des charges (présent document), avec l'analyse des risques et la matrice RACI
- Parcours utilisateur et maquettes
- Modèle de données (MCD, MLD) et règles de gestion
- Code source de la PWA et de l'API, avec le pipeline CI/CD
- Rapports de tests (unitaires, API, bout en bout)
- Documentation technique
- Démonstration finale, procès-verbal de recette et bilan

## 9.5 Production de code assistée par IA

Le code du prototype est produit par des agents IA (Claude Code), sous le contrôle de l'équipe. La production suit trois temps :

| **Étape**                    | **Responsable**               | **Contenu**                                                                                      |
| ---------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------ |
| **1. Cadrage et conception** | Équipe                        | Architecture, arbitrages techniques, cas d'usage, maquettes et découpage en tickets.             |
| **2. Génération**            | Agent IA, lancé par le pilote | Traitement des tickets dans le respect des normes de développement et des contrôles du pipeline. |
| **3. Revue et intégration**  | Pilote et relecteur           | Revue de code systématique de chaque livrable, validation fonctionnelle, puis fusion.            |

Outils : GitHub Actions pour l'intégration continue, suites de tests automatisés pour l'assurance qualité.

L'IA est également utilisée pour mettre en forme et corriger les documents de rendu (orthographe, grammaire, cohérence de la rédaction et de la mise en page). Chaque document fait ensuite l'objet d'une dernière relecture humaine par l'équipe avant sa remise.

## 9.6 Charge et coût

Le code étant produit par des agents IA, la charge de l'équipe porte sur le cadrage des tickets, la relecture, les tests sur le terrain et la tenue des livrables. Chaque membre y consacre 5 heures par semaine, en parallèle de ses études et de son activité professionnelle, soit 20 heures par semaine pour l'équipe. Le jalon 1, déjà réalisé, a mobilisé les quatre membres pendant 5 jours, soit 20 jours de travail.

| **Jalon**        | **Période**                        | **Semaines** | **Capacité** | **Jours** | **Coût HT**  |
| ---------------- | ---------------------------------- | :----------: | :----------: | :-------: | :----------: |
| 1. Cadrage       | jusqu'au 27 novembre 2026          |      –       |    140 h     |   20,0    |   16 000 €   |
| 2. Conception    | 27 novembre → 18 décembre 2026     |      3       |     60 h     |    8,6    |   6 857 €    |
| 3. Construction  | 18 décembre 2026 → 12 février 2027 |      8       |    160 h     |   22,9    |   18 286 €   |
| 4. Consolidation | 12 février → 23 avril 2027         |      10      |    200 h     |   28,6    |   22 857 €   |
| 5. Démonstration | 23 avril → 29 juin 2027            |      9       |    180 h     |   25,7    |   20 571 €   |
| **Total**        |                                    |              |  **740 h**   | **105,7** | **84 571 €** |

Le coût valorise cette charge à un taux journalier moyen (TJM) de 800 € hors taxes, pour une journée de 7 heures. Les 20 jours du jalon 1 et les 600 heures des jalons 2 à 5 (85,7 jours) représentent 105,7 jours, soit 84 571 €. Ce taux est forfaitaire. Il comprend les abonnements aux agents IA et tout ce que demandent les démonstrations : serveur, nom de domaine, envoi d'e-mails. Aucun autre montant n'est facturé au client pendant le prototype.

La capacité des jalons 2 à 5 est brute : les congés ne sont pas déduits. Elle est répartie par lot dans le budget prévisionnel ci-dessous, à réviser lors du découpage en tickets du jalon 2.

| **Jalon**            | **Lot**                                                                          | **Budget** |
| -------------------- | -------------------------------------------------------------------------------- | :--------: |
| **2. Conception**    | Parcours utilisateur et maquettes                                                |    20 h    |
|                      | Backlog et estimation des tickets                                                |    16 h    |
|                      | Compléments du cahier des charges et du modèle                                   |    12 h    |
|                      | Stratégie de tests                                                               |    6 h     |
|                      | Marge                                                                            |    6 h     |
| **3. Construction**  | Socle : dépôt, pipeline, schéma Prisma, jeu de données                           |    16 h    |
|                      | Comptes, sessions et profil (module 1)                                           |    24 h    |
|                      | Administration : rôles, comptes, sanctions                                       |    16 h    |
|                      | Création et publication des chasses (module 3)                                   |    32 h    |
|                      | Parcours de jeu en ligne : catalogue, inscription, carte, validations (module 2) |    40 h    |
|                      | Gamification : badges, classement, couronnes, inventaire                         |    12 h    |
|                      | Marge                                                                            |    20 h    |
| **4. Consolidation** | Mode hors-ligne et synchronisation                                               |    32 h    |
|                      | Export, purges et anonymisation                                                  |    28 h    |
|                      | Sécurité : en-têtes, limitations, revue OWASP                                    |    20 h    |
|                      | Déploiement, sauvegardes, supervision                                            |    32 h    |
|                      | Tests de bout en bout et accessibilité                                           |    44 h    |
|                      | Notifications, signalement (chasses et comptes), paramétrage de la monnaie       |    13 h    |
|                      | Documentation technique                                                          |    16 h    |
|                      | Marge                                                                            |    15 h    |
| **5. Démonstration** | Tests sur le terrain et corrections                                              |    80 h    |
|                      | Pré-recette, jeu de données, répétitions                                         |    40 h    |
|                      | Bilan, limites et suites                                                         |    30 h    |
|                      | Marge                                                                            |    30 h    |

Les trois ajouts de la version 5 (centre de notifications, signalement, paramétrage de la monnaie) sont réalisés au jalon 4, afin de réserver le jalon 3 au parcours à démontrer. Le signalement des comptes, ajouté après la version 5 (annexe C), y est réalisé aussi : ses 5 heures sont prises sur la marge du jalon 4. Les marges sont de 20 heures au jalon 3 (12,5 % de sa capacité) et de 15 heures au jalon 4 (7,5 %) : elles restent le point de vigilance du planning (R01, R02).

**Suivi du prévu et du réalisé.** Chaque ticket porte une estimation en heures (cadrage, relecture, tests) et le temps réellement passé. À chaque jalon, le référent consolide l'écart par lot et le consigne au journal des décisions. Un dépassement qui consomme la marge d'un jalon déclenche la réduction de périmètre prévue par R01.

**Périmètre de la prestation.** Le studio livre le code source et le fait fonctionner sur un environnement de démonstration. La mise en production n'en fait pas partie : l'installation, l'hébergement et l'exploitation de la plateforme reviennent au client (§ 3.2). Le tableau distingue ce que le TJM couvre de ce qui restera à sa charge ; le studio ne chiffre pas ces postes, dont le montant dépend de la fréquentation visée.

| **Poste**                    | **Pendant le prototype**                                                                | **En production, à la charge du client**                       |
| ---------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Hébergement                  | Serveur de démonstration de l'équipe : inclus dans le TJM.                              | Serveur ou offre managée, dimensionnés selon la fréquentation. |
| Nom de domaine et certificat | Sous-domaine de l'équipe et certificat gratuit, obtenu automatiquement : inclus.        | Nom de domaine du client.                                      |
| E-mails                      | Offre gratuite d'un service d'envoi, suffisante pour les démonstrations.                | Fournisseur à choisir par le client, facturé au volume.        |
| Fonds de carte               | Serveurs de tuiles OpenStreetMap, gratuits dans le respect de leurs conditions d'usage. | Fournisseur de tuiles payant ou tuiles auto-hébergées (R08).   |
| Stockage des fichiers        | Disque du serveur de démonstration : inclus.                                            | Stockage objet, facturé au volume.                             |
| Agents IA                    | Abonnements : inclus dans le TJM.                                                       | À prévoir pour la maintenance évolutive.                       |

## 9.7 Propriété, réversibilité et responsabilités

- **Propriété.** À la recette finale, le code source, son historique Git, la documentation et les maquettes sont remis au client, qui en devient propriétaire. Les composants tiers restent soumis à leurs licences open source ; leur inventaire est vérifié au jalon 4. Les données de la plateforme appartiennent au client, responsable de traitement (§ 8.7).
- **Livraison.** La prestation s'arrête à la remise du code et à la démonstration : la mise en production est conduite par le client, avec la documentation de déploiement fournie (§ 3.2, § 8.9).
- **Réversibilité.** Le client reçoit le dépôt, les images de conteneurs, un export complet de la base, l'archive des fichiers et la documentation de déploiement. L'ensemble se réinstalle sur toute infrastructure capable d'exécuter Docker et PostgreSQL, sans dépendre d'un service propriétaire.
- **Hébergement.** L'environnement de démonstration et ses données sont hébergés dans l'Union européenne.
- **Responsabilités.** Elles seront fixées par les conditions d'utilisation, à rédiger avec le client et à faire valider par son conseil juridique. Le studio propose les principes suivants :
  - l'organisateur répond des contenus qu'il publie et du choix des lieux : lieux accessibles au public, aucune propriété privée sans accord, aucun lieu dangereux ; il indique dans la description les conditions de praticabilité du parcours (horaires, jeu de nuit, accessibilité) ;
  - le joueur reste responsable de sa sécurité et du respect des règles de circulation ; les consignes lui sont rappelées au démarrage de chaque partie (CU3.6) ;
  - la plateforme héberge des contenus créés par les organisateurs : elle agit sur signalement (CU2.7) et par modération (CU8.6) ;
  - les comptes sont réservés aux personnes d'au moins 15 ans, le rôle Organisateur aux personnes majeures (RG-19).

# 10. Analyse des risques

## 10.1 Méthode

Les risques ont été identifiés à partir du périmètre retenu, des choix techniques et de l'organisation du projet. Chacun est coté selon sa probabilité (P) et sa gravité (G), de 1 à 4. Leur produit donne la criticité (C), qui fixe le niveau de traitement. La cotation porte sur le risque brut, avant application des mesures de prévention.

| **Note** | **Probabilité** | **Gravité**                                                              |
| :------: | --------------- | ------------------------------------------------------------------------ |
|    1     | Improbable      | Mineure : gêne sans effet sur les scénarios à démontrer (§ 2.2)          |
|    2     | Peu probable    | Significative : une fonctionnalité secondaire est dégradée               |
|    3     | Probable        | Majeure : un scénario à démontrer est compromis                          |
|    4     | Très probable   | Critique : la démonstration ou la conformité du prototype est compromise |

| **Criticité** | **Niveau** | **Traitement**                                        |
| :-----------: | ---------- | ----------------------------------------------------- |
|     1 à 3     | Faible     | Surveillance.                                         |
|     4 à 8     | Modérée    | Mesures de prévention planifiées et plan B identifié. |
|    9 à 16     | Élevée     | Traitement prioritaire et suivi à chaque jalon.       |

Pour chaque risque, le registre indique les mesures de prévention, le plan B à appliquer si le risque se réalise et le rôle chargé de son suivi (§ 9.3).

::: {.paysage .registre}

## 10.2 Registre des risques

| **Réf.**                   | **Risque**                                                                                                                                                                                                                                                                                                                   | **P** | **G** | **C**  | **Prévention**                                                                                                                                                                                                                                             | **Plan B**                                                                                                                                                                                                                                    | **Pilote**                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---: | :---: | :----: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **Projet**                 |                                                                                                                                                                                                                                                                                                                              |       |       |        |                                                                                                                                                                                                                                                            |                                                                                                                                                                                                                                               |                              |
| **R01**                    | **Périmètre trop large.** Le besoin du client dépasse la capacité de l'équipe et le MVP retenu reste étendu : gamification complète, trois modes de validation, hors-ligne et, depuis la version 5, centre de notifications, signalement et paramétrage de la monnaie. Les scénarios à démontrer risquent d'être incomplets. |   4   |   4   | **16** | Objectifs classés en quatre priorités (§ 2.1). Renoncements actés avec le client (§ 3.2). Ajouts de la version 5 planifiés au jalon 4, après le parcours à démontrer (§ 9.6). Revue du périmètre à chaque jalon.                                           | Retirer d'abord les ajouts de la version 5 (centre de notifications, signalement, paramétrage de la monnaie), puis les éléments de priorité 4 (monnaie virtuelle, classements, badges personnalisés), puis les réponses par QCM et par photo. | Référent de jalon            |
| **R02**                    | **Dérive du planning.** La charge est sous-estimée alors que la capacité est de 20 heures par semaine (§ 9.6) et que les échéances sont fermes : un livrable remis en retard est considéré comme non rendu.                                                                                                                  |   3   |   3   | **9**  | Découpage en tickets courts, estimés en heures. Comparaison du prévu et du réalisé à chaque jalon (§ 9.6). Dépôt préparé au plus tard la veille de l'échéance.                                                                                             | Remettre à l'heure l'état disponible. Reporter le reliquat au jalon suivant en réduisant le périmètre selon R01.                                                                                                                              | Référent de jalon            |
| **R03**                    | **Indisponibilité d'un membre de l'équipe.** La capacité de relecture baisse d'un quart et des tickets restent sans pilote ou sans relecteur.                                                                                                                                                                                |   2   |   3   | **6**  | Rôles partagés : tout membre peut piloter ou relire tout ticket (§ 9.3). Documentation technique tenue à jour. Normes de développement communes (§ 11).                                                                                                    | Redistribuer les tickets. Réduire le périmètre selon R01.                                                                                                                                                                                     | Référent de jalon            |
| **R04**                    | **Écart avec les attentes du client.** Le client attend des fonctionnalités écartées (réalité augmentée, espace partenaires) ou juge le prototype insuffisant pour décider.                                                                                                                                                  |   2   |   3   | **6**  | Périmètre, renoncements et critères de réussite approuvés par le client au cadrage (§ 9.3). Critères formulés en scénarios vérifiables (§ 2.2). Maquettes validées avant la construction (§ 9.2).                                                          | Présenter au bilan les évolutions possibles et leurs conditions. Arbitrage du client sur la suite.                                                                                                                                            | Référent de jalon            |
| **Technique**              |                                                                                                                                                                                                                                                                                                                              |       |       |        |                                                                                                                                                                                                                                                            |                                                                                                                                                                                                                                               |                              |
| **R05**                    | **Précision GPS insuffisante.** En ville dense, sous couvert végétal ou en intérieur, l'écart de position dépasse le rayon de validation et l'étape ne peut pas être validée.                                                                                                                                                |   4   |   3   | **12** | Rayon de validation paramétrable (5 m par défaut, à élargir par l'organisateur selon le terrain). Cercle de précision affiché au joueur. Repérage des étapes sur le terrain par l'organisateur. Modes Code et Réponse disponibles.                         | Configurer les étapes sensibles en validation par code. Pour la démonstration, parcours testé sur site au préalable.                                                                                                                          | Pilote des tickets concernés |
| **R06**                    | **Défaut de synchronisation hors-ligne.** Une validation est perdue, dupliquée ou rejetée au retour du réseau ; la progression n'est pas restaurée après un rechargement.                                                                                                                                                    |   3   |   3   | **9**  | Hors-ligne limité à l'étape courante : la file contient au plus une validation (RG-07). Resynchronisation idempotente, revérifiée par le serveur. Tests en mode avion intégrés à la recette.                                                               | Limiter le hors-ligne à la consultation de la carte et de l'étape courante ; validations en ligne uniquement.                                                                                                                                 | Pilote des tickets concernés |
| **R07**                    | **Limites des PWA sur iOS.** Géolocalisation et stockage hors-ligne plus restreints que sur Android, installation moins directe.                                                                                                                                                                                             |   3   |   2   | **6**  | Tests sur iPhone dès le jalon Construction. Suivi GPS limité à l'écran de jeu actif. Cache limité à la zone de la chasse.                                                                                                                                  | Démonstration sur Android. Limites iOS documentées dans le bilan.                                                                                                                                                                             | Pilote des tickets concernés |
| **R08**                    | **Conditions d'usage des tuiles OpenStreetMap.** Les serveurs de tuiles publics interdisent le préchargement de zones pour un usage hors-ligne ; un usage non conforme peut être bloqué sans préavis.                                                                                                                        |   2   |   3   | **6**  | Ne mettre en cache que les tuiles réellement consultées. Fournisseur de tuiles configurable. Attribution OpenStreetMap affichée.                                                                                                                           | Basculer vers un fournisseur de tuiles qui autorise le hors-ligne, ou vers des tuiles auto-hébergées.                                                                                                                                         | Pilote des tickets concernés |
| **R09**                    | **Triche.** Position GPS falsifiée, partage de codes entre joueurs, lecture des réponses dans le code de l'application.                                                                                                                                                                                                      |   3   |   2   | **6**  | Validations vérifiées par le serveur. Codes et réponses jamais envoyés au terminal ; contenu des étapes suivantes jamais transmis à l'avance (RG-08, RG-15). Nombre d'essais limité.                                                                       | Exclusion du joueur par l'organisateur (CU7.6), ce qui le retire du classement. La falsification de position ne peut pas être totalement empêchée dans un navigateur : risque résiduel accepté pour le MVP.                                   | Pilote des tickets concernés |
| **R10**                    | **Code généré par IA mal maîtrisé.** Tout le code est produit par des agents IA : régressions, incohérences ou failles peuvent s'y glisser, et l'équipe peut fusionner un code qu'elle ne sait pas expliquer.                                                                                                                |   4   |   3   | **12** | Tickets cadrés par l'équipe. Revue systématique avant fusion : le relecteur doit pouvoir expliquer le code. Tests automatisés dans la CI.                                                                                                                  | Rejet de la pull request. Reprise manuelle du ticket.                                                                                                                                                                                         | Référent de jalon            |
| **R11**                    | **Contrôles de qualité ou d'audit bloquants.** Des règles ESLint/Prettier trop strictes, des erreurs de typage ou des faux positifs sur npm audit bloquent les fusions à l'approche d'un jalon.                                                                                                                              |   3   |   2   | **6**  | Exécution rapide du job quality (ESLint, Prettier, tsc, Prisma) et du job security (Gitleaks, npm audit ciblé sur les failles critiques/élevées) à chaque pull request. Règles calibrées en équipe.                                                        | Dérogation ponctuelle validée par le référent de jalon et consignée dans le journal des décisions ; correction planifiée au jalon suivant.                                                                                                    | Référent de jalon            |
| **Sécurité et conformité** |                                                                                                                                                                                                                                                                                                                              |       |       |        |                                                                                                                                                                                                                                                            |                                                                                                                                                                                                                                               |                              |
| **R12**                    | **Non-conformité RGPD.** Position collectée sans consentement ou en dehors d'une partie, effacement incomplet, données personnelles présentes dans les logs.                                                                                                                                                                 |   2   |   4   | **8**  | Consentement explicite et suivi limité à la partie active (RG-05). Anonymisation à la suppression (RG-03). Durées de conservation et purges automatiques (§ 8.7). Logs masqués. Export des données (CU6.2). Registre des données personnelles tenu à jour. | Correction prioritaire. Purge des données collectées à tort.                                                                                                                                                                                  | Référent de jalon            |
| **R13**                    | **Notes privées sur les joueurs.** Ces notes sont du texte libre portant sur des personnes identifiées : des propos excessifs sont possibles, et elles ne figurent pas dans l'export alors que le joueur peut en demander l'accès.                                                                                           |   2   |   3   | **6**  | Rappel à la saisie : remarques factuelles uniquement. Mention dans la politique de confidentialité. Suppression avec le compte du joueur (RG-11). Traitement à faire valider au regard du droit d'accès.                                                   | Retirer la fonctionnalité du MVP.                                                                                                                                                                                                             | Référent de jalon            |
| **R14**                    | **Faille de sécurité.** Mot de passe lisible, secret présent dans le dépôt, action réservée accessible à un rôle qui n'y a pas droit.                                                                                                                                                                                        |   2   |   4   | **8**  | Hachage Argon2id. Secrets conservés hors du dépôt. Rôles contrôlés par le serveur (Guards). Tests d'autorisation par rôle dans la CI. Limitation des tentatives de connexion (RG-18). Sessions révocables (RG-17).                                         | Correctif immédiat. Révocation des sessions et renouvellement des secrets exposés.                                                                                                                                                            | Pilote des tickets concernés |
| **R15**                    | **Contenu inapproprié ou parcours dangereux.** Une chasse publie un contenu illicite ou conduit les joueurs vers un lieu privé ou dangereux.                                                                                                                                                                                 |   2   |   3   | **6**  | Rôle Organisateur accordé par un administrateur (RG-02). Conditions d'utilisation acceptées à l'inscription. Signalement par les joueurs (CU2.7). Modération par l'administrateur (RG-14, RG-23).                                                          | Dépublication ou suppression immédiate de la chasse (CU8.6). Suspension du compte (CU8.4).                                                                                                                                                    | Référent de jalon            |
| **Démonstration**          |                                                                                                                                                                                                                                                                                                                              |       |       |        |                                                                                                                                                                                                                                                            |                                                                                                                                                                                                                                               |                              |
| **R16**                    | **Échec de la démonstration.** L'environnement déployé est indisponible le jour de la démonstration, ou n'est pas servi en HTTPS, indispensable à la géolocalisation et au Service Worker.                                                                                                                                   |   2   |   4   | **8**  | Déploiement automatisé (CI/CD, conteneurs). Certificat HTTPS automatique (§ 8.9). Version de démonstration figée avant l'échéance. Jeu de données de démonstration. Répétition complète.                                                                   | Vidéo du parcours enregistrée à l'avance. Démonstration sur un environnement local.                                                                                                                                                           | Référent de jalon            |
| **R17**                    | **Perte de données.** La base et les fichiers résident sur un seul serveur : une panne ou une erreur de manipulation efface les données de démonstration.                                                                                                                                                                    |   2   |   3   | **6**  | Sauvegarde nocturne copiée hors du serveur. Restauration testée avant le jalon 5 (§ 8.9). Jeu de données de démonstration rejouable.                                                                                                                       | Réinstallation à partir de la dernière sauvegarde ou du jeu de données de démonstration.                                                                                                                                                      | Référent de jalon            |
| :::                        |

## 10.3 Matrice de criticité

::: matrice

| **Gravité ↓ · Probabilité →** | **1 – Improbable** |     **2 – Peu probable**     | **3 – Probable** | **4 – Très probable** |
| ----------------------------- | :----------------: | :--------------------------: | :--------------: | :-------------------: |
| **4 – Critique**              |                    |        R12, R14, R16         |                  |          R01          |
| **3 – Majeure**               |                    | R03, R04, R08, R13, R15, R17 |     R02, R06     |       R05, R10        |
| **2 – Significative**         |                    |                              |  R07, R09, R11   |                       |
| **1 – Mineure**               |                    |                              |                  |                       |
| :::                           |

Un risque atteint la criticité maximale (16) : l'étendue du périmètre (R01). Deux autres atteignent 12 : la précision du GPS (R05) et la maîtrise du code généré par IA (R10). Deux autres encore sont élevés (9) : la dérive du planning (R02) et la synchronisation hors-ligne (R06). Ces cinq risques sont traités en priorité ; les douze autres sont de niveau modéré.

## 10.4 Suivi

Le référent de jalon tient le registre. À chaque jalon, l'équipe revoit les cotations, vérifie que les mesures de prévention sont en place et ajoute les risques apparus depuis le jalon précédent. Tout déclenchement d'un plan B est consigné dans le journal des décisions.

# 11. Normes de développement

## 11.1 Commits et branches

Les messages de commit et les noms de branches suivent la convention Conventional Commits :

```
<type>[contexte optionnel]: <description courte à l'impératif>
```

| **Type** | **Usage**                                                                    |
| -------- | ---------------------------------------------------------------------------- |
| feat     | Ajout ou évolution d'une fonctionnalité                                      |
| fix      | Correction d'un bug                                                          |
| docs     | Ajout ou mise à jour de la documentation                                     |
| style    | Mise en forme du code, sans changement de comportement                       |
| refactor | Modification du code qui n'est ni un correctif ni un ajout de fonctionnalité |
| perf     | Amélioration des performances                                                |
| test     | Ajout ou correction de tests                                                 |
| build    | Modification du processus de build                                           |
| ci       | Modification de la configuration d'intégration continue                      |
| chore    | Autres tâches de maintenance                                                 |

Les branches reprennent le même type en préfixe, suivi d'une description courte en minuscules, en anglais, dont les mots sont séparés par des tirets :

```
<type>/<description-courte>
```

Exemples : `feat/email-sign-up`, `fix/leaderboard-sort`, `ci/set-up-project-ci`.

**Stratégie de branches**

- **Branche principale :** `main` est la seule branche durable. Elle est protégée et reste déployable à tout moment.
- **Branches de travail :** une branche courte par ticket, ouverte depuis `main` et supprimée après fusion.
- **Fusion :** uniquement par pull request, lorsque le pipeline est au vert, que toutes les conversations sont résolues et qu'un membre autre que le pilote du ticket a approuvé la relecture. La fusion se fait par _squash_, avec un titre conforme à Conventional Commits.
- **Protection :** aucun envoi direct sur `main`, y compris pour les administrateurs du dépôt ; l'historique n'est jamais réécrit.

## 11.2 Qualité du code

- **Langue :** le code, les variables et les noms de fonctions sont rédigés en anglais. Les routes de l'API et les modèles Prisma suivent la même règle ; les tables et les colonnes de la base restent en français et sont reliées aux modèles par `@@map` et `@map` (§ 7.7).
- **Lint et formatage :** conformité stricte aux règles ESLint (incluant eslint-plugin-jsx-a11y côté React pour l'accessibilité WCAG/RGAA) et vérification du formatage via Prettier (`--check`).
- **Typage et intégrité du schéma :** compilation TypeScript stricte sans erreur (`tsc --noEmit`) sur le front-end et le back-end, et validation du schéma Prisma (prisma validate + prisma generate).
- **Sécurité et dépendances :** aucun secret versionné dans le dépôt (contrôle automatisé via Gitleaks) et absence de vulnérabilité critique ou élevée dans les dépendances (npm audit).
- **Validation des builds :** compilation de production (vite build et nest build) réussie avant toute fusion.
- **Couverture :** la couverture de lignes des tests de l'API est d'au moins 70 % ; en dessous, le job de test échoue.
- **Accessibilité :** le niveau visé est WCAG 2.1 AA, référence du RGAA 4.1.2 en vigueur à la date du présent document. Le score d'accessibilité Lighthouse est d'au moins 90 / 100 sur les trois écrans clés (connexion, catalogue, écran de jeu).

## 11.3 Tests

Un plan de tests est défini avant le développement de chaque fonctionnalité.

- **Tests unitaires et d'intégration (Jest) :** exécution sur le back-end (NestJS avec base PostgreSQL de test isolée dans la CI pour valider l'authentification, les droits RBAC, le verrouillage de parcours et le RGPD) et sur les composants critiques du front-end (React).
- **Tests de bout en bout (Playwright) :** exécutés sur les pull requests, avant la fusion sur la branche principale pour valider les parcours critiques de référence (CR-1 à CR-7).
- **Tests manuels :** validation par déroulement de scénarios (notamment sur terminal mobile pour le GPS et le mode hors-ligne).
- **Jeu de données de test :** un script de peuplement Prisma crée, de façon reproductible, un compte par rôle, un compte suspendu, une chasse publique publiée de trois étapes (une par mode de validation) avec sa cache finale, une chasse privée accessible par code et une chasse au statut Brouillon. Il sert aux tests de bout en bout, à la pré-recette et à la démonstration (R16, R17).

## 11.4 Versionnement

Les versions suivent Semantic Versioning (`MAJEUR.MINEUR.CORRECTIF`). Elles sont déduites des messages de commit : un `fix` incrémente le correctif, un `feat` incrémente la version mineure, un changement incompatible incrémente la version majeure. Tant que le prototype n'est pas recetté, les versions restent en `0.x`.

À chaque fusion sur `main`, le job de release (outil release-please) tient à jour une pull request de version qui calcule le prochain numéro et complète le journal des changements (`CHANGELOG.md`). Sa fusion pose le tag `vX.Y.Z` et déclenche la livraison sur l'environnement de démonstration (§ 8.9). La version remise à chaque jalon est identifiée par son tag.

## 11.5 Pipeline d'intégration continue (CI)

- **quality** : installation (avec cache), ESLint, Prettier (`--check`), `tsc --noEmit`, prisma validate.
- **security** : scan de secrets (Gitleaks) + audit des dépendances (npm audit).
- **test-back et test-front** : exécution des suites Jest (avec conteneur PostgreSQL de test pour l'API), contrôle du seuil de couverture (§ 11.2) et génération du rapport de tests.
- **build** : compilation de production du front-end (vite build) et du back-end (nest build).
- **e2e** : exécution des scénarios Playwright sur les pull requests avant fusion, suivie de l'audit Lighthouse des trois écrans clés.
- **release** : sur `main` uniquement, mise à jour de la pull request de version, puis, à sa fusion, tag, publication des images et déploiement (§ 11.4).

## 11.6 Définition de « terminé »

Un ticket est terminé lorsque toutes les conditions suivantes sont réunies :

- ses critères d'acceptation sont remplis et vérifiés par le pilote, sur mobile pour les écrans de jeu ;
- les tests qui le couvrent sont écrits et le pipeline est au vert ;
- un relecteur, capable d'expliquer le code, a approuvé la pull request ;
- la description OpenAPI et la documentation concernées sont à jour ;
- le temps passé est saisi sur le ticket (§ 9.6) ;
- la branche est fusionnée dans `main`.

# 12. Note de cadrage

Cette note de cadrage synthétise les orientations stratégiques arrêtées au jalon 1. Les spécifications détaillées des modules, les règles de gestion, le modèle de données, l'analyse complète des risques (R01 à R17) et les normes de qualité/CI sont détaillés dans les sections 4 à 11 du présent cahier des charges.

| **Rubrique**             | **Synthèse**                                                                                                                                                                                                                                                                                       | **Détail**        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| **Contexte**             | Out of Cache a mandaté le studio pour réaliser un prototype de Lootopia, plateforme de création et de participation à des chasses au trésor géolocalisées. Le projet part de zéro.                                                                                                                 | § 1               |
| **Enjeu**                | Le besoin du client dépasse ce qui peut être livré dans le temps imparti. Il faut retenir un périmètre réaliste, justifier ce qui est écarté et démontrer la faisabilité du concept pour que le client décide de la suite.                                                                         | § 1               |
| **Objectif**             | Livrer un MVP sous forme de PWA qui démontre un parcours complet : un organisateur crée une chasse, un joueur la réalise sur le terrain. Priorités, dans l'ordre : parcours de jeu, création de chasses, sécurité et conformité, gamification et administration.                                   | § 2.1             |
| **Critères de réussite** | Sept critères vérifiables (CR-1 à CR-7) : six scénarios démontrés de bout en bout, de la création du compte à la modération par l'administrateur, et un critère de qualité (pipeline, export RGPD, accessibilité). Ils sont validés par le client sur procès-verbal de recette.                    | § 2.2 et 2.3      |
| **Périmètre retenu**     | Comptes et rôles, création de chasses, jeu sur le terrain avec mode hors-ligne, gamification, administration, accessibilité.                                                                                                                                                                       | § 3.1             |
| **Renoncements**         | Partenaires et sponsoring, réalité augmentée, SEO avancé, notifications push, paiement, mise en production. Les deux premiers pourront être ajoutés plus tard sans modifier le cœur du jeu.                                                                                                        | § 3.2             |
| **Organisation**         | Out of Cache commande le prototype et décide de la poursuite. Le studio réunit quatre membres polyvalents, qui tiennent tour à tour les rôles de référent de jalon, de pilote et de relecteur. Le code est produit par des agents IA ; chaque livrable est relu par un second membre avant fusion. | § 9.1, 9.3 et 9.5 |
| **Charge et coût**       | 20 jours de cadrage au jalon 1, puis 20 heures par semaine pour l'équipe du jalon 2 au jalon 5 (600 heures, soit 85,7 jours). Au TJM de 800 € hors taxes, agents IA et moyens de démonstration compris : 84 571 € pour 105,7 jours.                                                                | § 9.6             |
| **Jalons**               | Cadrage : 27 novembre 2026. Conception : 18 décembre 2026. Construction : 12 février 2027. Consolidation : 23 avril 2027. Démonstration : 29 juin 2027.                                                                                                                                            | § 9.2             |
| **Livrables**            | Cahier des charges, parcours utilisateur et maquettes, modèle de données, code source avec pipeline CI/CD, rapports de tests, documentation technique, démonstration finale et procès-verbal de recette.                                                                                           | § 9.4             |
| **Risques majeurs**      | Périmètre trop large (R01), puis précision du GPS (R05) et maîtrise du code généré par IA (R10), puis dérive du planning (R02) et synchronisation hors-ligne (R06). Parades : priorisation et renoncements, validation par code en secours, revue de code et tests automatisés.                    | § 10              |
| **Choix techniques**     | PWA en React, Vite et TypeScript ; API NestJS ; base PostgreSQL ; cartographie Leaflet et OpenStreetMap ; authentification JWT avec sessions révocables et contrôle d'accès par rôle ; conteneurs Docker sur le serveur de l'équipe.                                                               | § 8               |

# Annexe A – Décisions arrêtées en version 5 {.annexe}

Cette annexe récapitule les points que la version précédente laissait ouverts et la décision retenue pour chacun.

| **Sujet**                        | **Décision**                                                                                                                                                       | **Détail**              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| **Choix techniques**             |                                                                                                                                                                    |                         |
| Langue du schéma                 | Code, routes et modèles Prisma en anglais ; tables et colonnes en français, reliées par `@map`.                                                                    | § 7.7, § 11.2           |
| Sessions et révocation           | Sessions enregistrées en base, jeton de rafraîchissement haché et renouvelé à chaque usage, jeton d'accès de 15 minutes.                                           | RG-17, § 8.3, Figure 8  |
| Stockage des jetons              | Jeton de rafraîchissement en cookie `httpOnly` ; jeton d'accès en mémoire.                                                                                         | § 8.3                   |
| Hors-ligne et non-divulgation    | Seule l'étape courante est disponible hors-ligne ; une validation au plus en file ; la progression reprend en ligne.                                               | RG-07, RG-15, Figure 10 |
| Limitation des tentatives        | Compteur par couple (adresse e-mail, adresse IP), identique que le compte existe ou non ; limite par adresse IP.                                                   | RG-18, § 8.3            |
| Hachage des mots de passe        | Argon2id.                                                                                                                                                          | RG-01                   |
| Géographie                       | Formule de Haversine dans l'API ; PostGIS écarté pour le prototype.                                                                                                | § 8.8                   |
| Fichiers                         | Volume disque du serveur, servis par l'API ; métadonnées des images retirées.                                                                                      | § 8.1, § 8.6            |
| Tâches de fond                   | File de tâches dans PostgreSQL.                                                                                                                                    | § 8.1, § 8.9            |
| Contrat d'API                    | Erreurs au format RFC 9457, pagination, documentation OpenAPI.                                                                                                     | § 8.6                   |
| Déploiement                      | Conteneurs sur le serveur de l'équipe, HTTPS automatique, sauvegardes nocturnes.                                                                                   | § 8.9                   |
| **Fonctionnel**                  |                                                                                                                                                                    |                         |
| Dépublication                    | Nouveau statut DEPUBLIEE ; seul un administrateur republie.                                                                                                        | RG-23, CU8.6            |
| Suppression par l'administrateur | Suppression logique : statut SUPPRIMEE.                                                                                                                            | RG-14                   |
| Fin d'une chasse                 | Passage à ARCHIVEE à la date de fin.                                                                                                                               | RG-22                   |
| Début d'une partie               | Action explicite « Commencer ».                                                                                                                                    | CU3.6, RG-21            |
| Pénalité d'un indice             | Fixée par chasse par l'organisateur, 5 minutes par défaut ; ajoutée au temps total.                                                                                | RG-21                   |
| Signalement                      | Signalement minimal par les joueurs, traité par l'administrateur.                                                                                                  | RG-24, CU2.7            |
| Notifications                    | Centre de notifications dans l'application, doublé d'un e-mail selon l'événement.                                                                                  | RG-26, CU6.3            |
| Monnaie virtuelle                | Plafond de récompense par chasse, fixé par l'administrateur ; 50 couronnes au lancement.                                                                           | RG-25, CU8.8            |
| Chronomètre et dépublication     | La durée d'une dépublication est retirée du temps total des parties en cours.                                                                                      | RG-21, RG-23            |
| Motif d'une sanction             | Attribut dédié dans UTILISATEUR ; historique dans le journal d'audit.                                                                                              | § 7.3                   |
| **Qualité et conformité**        |                                                                                                                                                                    |                         |
| Seuils de CR-7                   | Couverture ≥ 70 % sur l'API ; Lighthouse accessibilité ≥ 90 / 100.                                                                                                 | § 2.2, § 11.2           |
| Références CR vers RG            | CR-4, CR-5 et CR-6 complétés ; ligne RBAC du § 7.4 corrigée.                                                                                                       | § 2.2, § 7.4            |
| Versionnement                    | Semantic Versioning automatisé à partir des commits.                                                                                                               | § 11.4                  |
| Branches                         | Une branche par ticket, `main` protégée, définition de « terminé ».                                                                                                | § 11.1, § 11.6          |
| Âge minimum                      | 15 ans, déclaratif ; rôle Organisateur réservé aux majeurs.                                                                                                        | RG-19                   |
| Conservation                     | Durée fixée pour chaque donnée ; coordonnées GPS et contenu des tentatives effacés après 30 jours.                                                                 | RG-20, § 8.7            |
| **Client et projet**             |                                                                                                                                                                    |                         |
| Valeur et poursuite              | Indicateurs définis, mesurés après le prototype ; décision fondée sur les critères de réussite.                                                                    | § 2.3, § 2.4            |
| Modèle économique                | Trois pistes présentées ; arbitrage laissé au client.                                                                                                              | § 1.4                   |
| Utilisateurs et existant         | Quatre personas ; trois solutions existantes comparées.                                                                                                            | § 4.1, § 4.5            |
| Recette                          | Validation par le client, sur procès-verbal.                                                                                                                       | § 2.3                   |
| Responsabilités                  | Rôles tournants : référent de jalon (Keryan HOUSSIN pour le jalon 2), pilote, relecteur.                                                                           | § 9.3                   |
| Charge et coût                   | 105,7 jours du jalon 1 au jalon 5, soit 84 571 € HT au TJM de 800 €, agents IA et moyens de démonstration compris ; budget par lot ; suivi du prévu et du réalisé. | § 9.6                   |
| Mise en production               | Hors prestation : le studio livre le code et un environnement de démonstration.                                                                                    | § 3.2, § 9.7            |
| Propriété et réversibilité       | Code et données remis au client ; environnement de démonstration hébergé dans l'Union européenne.                                                                  | § 9.7                   |

# Annexe B – Références {.annexe}

**Protection des données**

- Règlement (UE) 2016/679 du 27 avril 2016 (RGPD), notamment ses articles 6, 7, 8, 15, 17, 20 et 28.
- Loi n° 78-17 du 6 janvier 1978 modifiée, dite Informatique et Libertés, article 45 (consentement des mineurs).
- CNIL, _Recommandation 4 : rechercher le consentement d'un parent pour les mineurs de moins de 15 ans_ – <https://www.cnil.fr/fr/recommandation-4-rechercher-le-consentement-dun-parent-pour-les-mineurs-de-moins-de-15-ans>
- CNIL, recommandation relative à la journalisation (délibération n° 2021-122 du 14 octobre 2021) – <https://www.cnil.fr/fr/la-cnil-publie-une-recommandation-relative-aux-mesures-de-journalisation>

**Sécurité**

- OWASP, _Top 10:2025_ – <https://owasp.org/Top10/2025/>
- OWASP, _Password Storage Cheat Sheet_ – <https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html>

**Interfaces et accessibilité**

- IETF, RFC 9457, _Problem Details for HTTP APIs_ – <https://www.rfc-editor.org/rfc/rfc9457>
- W3C, _Web Content Accessibility Guidelines (WCAG) 2.1_.
- DINUM, _Référentiel général d'amélioration de l'accessibilité (RGAA)_, version 4.1.2 – <https://accessibilite.numerique.gouv.fr/>

**Développement**

- _Conventional Commits 1.0.0_ – <https://www.conventionalcommits.org/fr/>
- _Semantic Versioning 2.0.0_ – <https://semver.org/lang/fr/>
- OpenStreetMap Foundation, _Tile Usage Policy_ – <https://operations.osmfoundation.org/policies/tiles/>

**Solutions existantes (§ 4.5)**

- Geocaching HQ, _Adventure Lab_ – <https://www.geocaching.com/sites/adventure-lab/>
- _Tèrra Aventura_ – <https://www.terra-aventura.fr>
- _Actionbound_ – <https://actionbound.com>

# Annexe C – Modifications apportées après la version 5 {.annexe}

Cette annexe liste les changements de fond décidés par l'équipe le 15 décembre 2026, après la remise de la version 5. Le reste du document est inchangé.

| **Sujet**                   | **Modification**                                                                                                                                               | **Détail**                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Rayon de validation         | Valeur par défaut ramenée de 15 m à 5 m ; le rayon reste réglable par étape. La cotation de R05 n'a pas été révisée : à réexaminer par l'équipe.               | RG-06, § 7.3, § 8.8, R05                                                    |
| Bibliothèques du front      | Une seule famille, TanStack (Router, Query, Form), avec Zod ; React Router et React Hook Form sont retirés.                                                    | § 8.1                                                                       |
| Date d'apparition           | Nouvelle date, facultative, à partir de laquelle une chasse publiée est visible et ouverte aux inscriptions ; distincte de la date de début, qui ouvre le jeu. | RG-27, RG-10, CU2.1, CU2.2, CU2.3, CU7.1, CU7.4, § 7.2, § 7.3, § 7.5, § 8.6 |
| Signalement d'un compte     | Le signalement est étendu aux comptes (pseudo ou avatar inapproprié) ; l'administrateur peut réinitialiser un pseudo ou un avatar.                             | RG-24, RG-26, CU2.8, CU8.9, § 4.3, § 7.2, § 7.3, § 7.5, § 8.6               |
| Indices d'une chasse fermée | La révélation d'un indice est refusée sur une chasse archivée ou dépubliée.                                                                                    | RG-22, RG-23, CU3.2, § 7.3, § 7.4                                           |
| Publication et date de fin  | Une chasse dont la date de fin est déjà passée ne peut pas être publiée.                                                                                       | RG-09, CU7.4, § 7.3                                                         |
| Charge                      | Le signalement des comptes ajoute 5 heures au jalon 4, prises sur sa marge (15 heures au lieu de 20).                                                          | § 9.6                                                                       |

Les figures (diagramme de cas d'usage, modèle conceptuel, diagramme d'états) n'ont pas été régénérées : elles ne montrent ni CU2.8, ni CU8.9, ni l'attribut date_apparition, ni la seconde cible de SIGNALEMENT.
