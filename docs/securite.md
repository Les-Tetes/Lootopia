# Sécurité de l'API

Mesures transverses de sécurité de l'API (cahier des charges § 8.3) et revue des dix risques de
l'OWASP Top 10:2025. Le code est dans `apps/api/src/configure-app.ts`, `apps/api/src/http/security.ts`,
`apps/api/src/http/rate-limit.module.ts`, `apps/api/src/config/environment.ts` et
`apps/api/src/logging/`.

## En-têtes de sécurité

Helmet pose ses en-têtes sur toutes les réponses de l'API, erreurs, 404, 429 et prévols CORS compris :

| En-tête | Valeur |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'` ; `img-src` et `connect-src` : `'self'` et l'origine du fournisseur de tuiles (`MAP_TILE_ORIGIN`), plus `data:` et `blob:` pour `img-src` (`blob:` : images de `GET /files/{id}` affichées par une URL d'objet, composant `ProtectedImage`) ; `font-src 'self' data:` ; `style-src 'self'` (plus `'unsafe-inline'` seulement quand Swagger UI, qui en a besoin, est servie : hors production) ; `object-src 'none'`, `frame-ancestors 'self'`, `upgrade-insecure-requests` (sauf quand Swagger UI est servie, en développement sur http). Aucune autre origine externe. |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (HTTPS terminé par Caddy, § 8.9) |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `geolocation=(self)` : la géolocalisation est réservée à l'application (posé par l'API, Helmet ne le gère pas) |

Helmet retire aussi `X-Powered-By` et pose ses autres en-têtes par défaut (`X-Frame-Options`,
`Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy: same-origin`...). Une route peut poser un en-tête plus
strict pour ses propres réponses (par exemple les fichiers servis par `GET /files/{id}`).

**Limite : ces en-têtes ne couvrent que les réponses de l'API.** La page de la PWA est servie par Caddy en
démonstration (§ 8.9) et par Vite en développement : c'est sur elle que la CSP (tuiles autorisées, rien d'autre
d'externe) et `Permissions-Policy` protègent réellement l'utilisateur. Caddy doit poser les mêmes en-têtes sur la PWA,
avec `connect-src` couvrant l'API (P001-069, #84) : décision requise de l'équipe (voir la PR).

## CORS

Seule l'origine de la PWA (`PWA_ORIGIN`) reçoit `Access-Control-Allow-Origin`. Une autre origine ne le reçoit pas : le
navigateur refuse de lui donner la réponse. Les cookies ne sont pas autorisés en requête cross-origin : en démonstration
la PWA et l'API partagent la même origine (Caddy relaie `/api`), et en développement Vite relaie `/api` vers l'API.

## Limite de débit globale

`@nestjs/throttler` limite chaque adresse IP cliente à `RATE_LIMIT` requêtes par fenêtre de
`RATE_LIMIT_WINDOW_SECONDS` secondes (60 par 60 s par défaut), avec un seul compteur par client pour toutes les routes,
`/health` comprise. Au-delà, l'API répond `429` au format *Problem Details* (`code: TOO_MANY_REQUESTS`) avec l'en-tête
`Retry-After` (en secondes). Les réponses portent aussi `X-RateLimit-Limit`, `X-RateLimit-Remaining` et
`X-RateLimit-Reset`, lisibles par la PWA en CORS.

- Les compteurs sont en mémoire : ils valent pour une seule instance de l'API (le cas du prototype, § 8.9) et repartent
  de zéro à chaque redémarrage. Ils ne sont ni écrits sur disque ni journalisés.
- La clé d'un compteur est l'empreinte SHA-256 de l'adresse IP : l'adresse n'est pas gardée en clair. C'est une
  pseudonymisation, pas une anonymisation (l'espace des adresses IPv4 se parcourt). Un compteur est supprimé au premier
  balayage (toutes les 60 s) après la fin de sa fenêtre : une adresse reste au plus une fenêtre plus 60 s.
- Une réponse `429` ne contient aucune donnée personnelle : texte fixe, chemin sans la chaîne de requête.
- Une route inconnue (404) n'atteint aucun contrôleur, donc aucun garde : elle n'est pas comptée. De même, un prévol
  CORS (`OPTIONS`, répondu par le middleware CORS) et un corps refusé par le lecteur JSON (400 JSON invalide, 413 trop
  gros) sont répondus avant le garde. Ces réponses coûtent peu (pas de base de données) ; une limite en amont, dans
  Caddy (P001-069, #84), couvrirait aussi ce trafic.
- Derrière Caddy, l'adresse vue par l'API est celle du proxy : `TRUSTED_PROXY_HOPS=1` fait lire l'adresse du client dans
  `X-Forwarded-For` (réglage `trust proxy` d'Express). À 0 (défaut, API jointe directement), cet en-tête est ignoré, car un
  client pourrait le forger. Le déploiement (P001-069, #84) doit le régler (au plus 5) : laissé à 0 derrière Caddy, tous
  les joueurs partagent la même adresse, donc 20 connexions par quart d'heure pour tout le site (RG-18, ci-dessous).
- `POST /auth/login` a en plus ses propres limites (RG-18, P001-012) : cinq échecs pour un même couple (adresse e-mail
  saisie, adresse IP) bloquent ce couple 15 minutes, et une adresse IP a droit à 20 tentatives par quart d'heure. Réponse
  `429` (`code: LOGIN_BLOCKED`), identique que l'adresse corresponde ou non à un compte. Un client IPv6 est compté par
  bloc /64, car il peut changer d'adresse dans son bloc ; la limite globale compte encore par adresse exacte. Détail :
  [docs/api.md](api.md#authentification).
- Envois de fichiers (renvoyé par la PR #107, P001-007) : la limite globale couvre aussi la route d'envoi. Le nombre
  d'envois en cours et une part équitable par utilisateur demandent l'authentification : à traiter avec elle
  (ticket à planifier).

## Configuration validée au démarrage

L'API refuse de démarrer (message clair, code de sortie 1) si une variable obligatoire manque ou est invalide :
`DATABASE_URL`, `PWA_ORIGIN`, `MAP_TILE_ORIGIN`. `DATABASE_POOL_MAX` (taille du pool de connexions, 10 par défaut), `RATE_LIMIT`,
`RATE_LIMIT_WINDOW_SECONDS` et `TRUSTED_PROXY_HOPS` sont facultatives, mais une valeur invalide arrête aussi l'API : elles n'acceptent que des chiffres (`1e1`, `0x1` ou `1.0`
sont refusés) et `TRUSTED_PROXY_HOPS` vaut au plus 5. Avec `NODE_ENV=production`, `PWA_ORIGIN` et `MAP_TILE_ORIGIN`
doivent être en https ; un modèle d'URL de tuiles dans l'hôte (`https://{s}.tile…`) est refusé, car une CSP ne peut pas
le contenir. Les variables sont décrites dans `apps/api/.env.example`.

## Journaux

Le logger de l'application (`RedactingLogger`, posé par `main.ts`) passe chaque message, chaque paramètre structuré
(`logger.log('…', { email })`) et chaque pile par `redactSensitiveText`, ceux de Nest compris (erreur au démarrage des
modules), ainsi que le contexte d'une ligne : la valeur des clés contenant `password`, `passwd`, `passphrase`, `pwd`,
`token`, `secret`, `authorization`, `credential`, `apikey`/`api_key`/`api-key` ou `cookie` (y compris derrière un
guillemet échappé, JSON dans une chaîne) (variantes comme
`accessToken`, `passwordHash` ou `refresh_token_hash` comprises), l'en-tête `Authorization` quel que soit son schéma, les
jetons `Bearer`, les identifiants `Basic` et les JSON Web Tokens écrits sans leur clé, le mot de passe d'une URL (`postgresql://user:…@host`, utilisateur vide compris), les coordonnées GPS
(clés `lat`, `lng`, `lon`, `latitude`, `longitude`, `coordinates`) et les adresses e-mail sont masqués.

Limites, à connaître :

- Le masquage repose sur des motifs : il masque parfois un peu trop, et une donnée écrite sous une forme imprévue (clé
  inconnue, objet journalisé sur plusieurs lignes) pourrait passer. Le mieux reste de ne pas journaliser de donnée
  personnelle.
- Les adresses IP ne sont pas masquées par motif : l'API ne journalise aujourd'hui aucune adresse IP cliente (pas de
  journal d'accès). Un futur journal d'accès devra décider s'il les garde, sous quelle forme et combien de temps (P001-071, #86).
- Le mode JSON du logger de Nest contournerait le masquage : `RedactingLogger` le refuse (erreur à la première ligne).
  Une exception non rattrapée est affichée par Node lui-même, sans passer par le logger.
- Les journaux JSON (Pino) et l'identifiant de corrélation relèvent
  de P001-071 (#86) : ils reprendront ce masquage.

Une erreur de base de données (`DatabaseError` du pilote `pg`) n'est journalisée que par sa classe, son code SQLSTATE et sa pile (P001-003, P001-082) : son message et son détail peuvent reprendre des valeurs de la ligne.

## Rôles de base de données

Le code ne fixe aucun rôle : chaque commande lit `DATABASE_URL`. Le déploiement (P001-069, #84) doit en donner deux,
au moindre privilège :

- **migration** (`npm run db:migrate`) : propriétaire du schéma, seul à pouvoir créer ou modifier les tables et à
  écrire dans `migration_schema` (nom et empreinte SHA-256 de chaque fichier appliqué) ;
- **API** (`npm start`) : `SELECT`, `INSERT`, `UPDATE`, `DELETE` sur les tables de l'application et `USAGE` sur le
  schéma, sans droit de DDL ni aucun droit sur `migration_schema`. Une injection SQL ou un hôte d'API compromis ne
  peut alors ni supprimer une table ni réécrire une empreinte pour faire passer un fichier de migration modifié.

En développement local, un seul rôle (celui de `docker-compose.yml`) sert aux deux. Les `GRANT` du rôle de l'API ne
sont pas dans `0001_init.sql` : ils dépendent des noms de rôles de la plateforme, choisis au déploiement (décision de
l'équipe). TLS se règle dans `DATABASE_URL` (`?sslmode=verify-full`, avec le certificat de l'autorité si besoin), jamais
dans le code.

Chaque connexion de l'API s'ouvre avec `statement_timeout` (10 s) et `idle_in_transaction_session_timeout` (15 s) en
paramètres de démarrage : une requête bloquée ou une transaction abandonnée libère sa connexion. Derrière PgBouncer,
ajouter ces deux paramètres à `ignore_startup_parameters` et poser les mêmes valeurs sur le rôle de l'API
(`ALTER ROLE … SET statement_timeout = '10s'`), seul réglage qui tienne en mode transaction.

`npm run db:migrate` n'applique que les fichiers `NNNN_nom.sql` du dossier `migrations` livré avec le script (chemin
résolu depuis le script, pas depuis le dossier courant), chacun dans sa transaction, sous verrou consultatif ; un
fichier qui contient lui-même `BEGIN`, `COMMIT`, `ROLLBACK` ou `CONCURRENTLY` est refusé avant toute connexion. En
cas d'échec, il n'affiche que la classe et le code SQLSTATE d'une erreur de connexion ou d'authentification, et le
message d'une erreur SQL du fichier (jamais son détail, qui peut reprendre des valeurs de ligne).

## Revue OWASP Top 10:2025

État de chaque mesure du § 8.3 : **fait** (déjà livré), **ce ticket** (P001-063, #78) ou **ticket futur**.

| Risque | Mesure (§ 8.3) | État |
| --- | --- | --- |
| A01 – Broken Access Control | Guards par rôle sur chaque route, refus par défaut | Ticket futur : P001-014 (#29) |
| | Filtrage par propriétaire (RG-16) | Ticket futur : chaque route concernée, avec P001-014 (#29) |
| | Identifiants non devinables (UUID) | Fait : modèle de données (P001-002) |
| | CORS limité à l'origine de la PWA | Ce ticket |
| | Tests d'autorisation par rôle dans la CI | Ticket futur : P001-014 (#29) |
| A02 – Security Misconfiguration | En-têtes Helmet (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy) | Ce ticket |
| | Configuration validée au démarrage | Fait pour `DATABASE_URL` (P001-001, P001-003) ; ce ticket pour les nouvelles variables |
| | Swagger désactivé en production | Fait : servi seulement si `NODE_ENV` vaut `development` ou `test` (P001-003) |
| | Pas de trace d'erreur en production | Fait : 500 générique, pile dans les journaux seulement (P001-003) |
| A03 – Software Supply Chain Failures | npm audit bloquant | Ticket futur : P001-067 (#82), P001-079 (#104) |
| | Fichier de verrouillage versionné, `npm ci` | Fait ; scripts d'installation sur liste blanche (`.npmrc`, `allowScripts`) |
| | Images Docker et actions GitHub à version fixée | Fait pour les images de `compose.yaml` (empreinte) ; actions GitHub fixées par étiquette de version : empreinte à voir avec P001-067 (#82) ; images de l'application : P001-069 (#84) |
| A04 – Cryptographic Failures | HTTPS obligatoire (HSTS) | HSTS : ce ticket ; HTTPS (Caddy) : P001-069 (#84) |
| | Argon2id pour les mots de passe | Ticket futur : P001-009 (#24) |
| | Jetons, liens et clés de blocage stockés sous forme d'empreinte | Fait dans le modèle (colonnes d'empreinte, P001-002) ; usage : P001-010, P001-011, P001-015 (#25, #26, #30) |
| | Secrets hors du dépôt (Gitleaks) | `.env` non versionné : fait ; Gitleaks en CI : P001-067 (#82) |
| A05 – Injection | Validation des entrées par liste blanche (DTO / class-validator) | Fait (P001-003) |
| | Requêtes SQL paramétrées (pilote `pg`, aucune valeur concaténée au texte SQL) | Fait (P001-001, P001-002, P001-082) |
| | Échappement par React et CSP | React : fait ; CSP : ce ticket |
| | Contrôle du type réel des fichiers reçus | Fait : P001-007 (#22, PR #107) |
| A06 – Insecure Design | Validations vérifiées par le serveur, non-divulgation du parcours (RG-15) | Ticket futur : P001-046 à P001-050 (#61 à #65) |
| | Moindre privilège (§ 4.2) | Ticket futur : P001-014 (#29) |
| | Nombre d'essais limité | Limite globale : ce ticket ; tentatives de connexion : fait, P001-012 (#27) |
| | Analyse des risques (§ 10) | Fait : cahier des charges |
| A07 – Authentication Failures | Politique de mot de passe (RG-01) | Ticket futur : P001-009 (#24) |
| | Sessions révocables, rotation du jeton de rafraîchissement (RG-17) | Ticket futur : P001-010, P001-011 (#25, #26) |
| | Limitation des tentatives (RG-18) | Fait : P001-012 (#27) |
| | Messages génériques | Ticket futur : P001-010, P001-015 (#25, #30) |
| A08 – Software or Data Integrity Failures | Branche protégée, relecture obligatoire avant fusion | Fait (§ 11.1, réglages du dépôt) |
| | Pipeline obligatoire | Fait (workflows de qualité et de tests) |
| | Images construites par la CI | Ticket futur : P001-069 (#84) |
| | Migrations versionnées (fichiers SQL numérotés, empreinte SHA-256 vérifiée, P001-082) | Fait (P001-001, P001-082) |
| A09 – Security Logging & Alerting Failures | Journal d'audit des actions d'administration | Table : fait (P001-002) ; écriture : tickets d'administration (#40 à #43, #73) |
| | Journaux structurés sans donnée personnelle en clair | Masquage : ce ticket ; journaux JSON (Pino) : P001-071 (#86) |
| | Alerte en cas d'indisponibilité ou de pic d'échecs de connexion | Ticket futur : P001-071 (#86) |
| A10 – Mishandling of Exceptional Conditions | Filtre d'exceptions global, format d'erreur unique | Fait (P001-003) |
| | Refus par défaut si un contrôle d'accès échoue | Ticket futur : P001-014 (#29) |
| | Délais d'expiration sur les appels sortants (SMTP) | Ticket futur : P001-006 (#21) ; base de données : fait (délais de connexion et de requête) |
| | Reprises bornées des tâches de fond | Ticket futur : P001-006 (#21) |
