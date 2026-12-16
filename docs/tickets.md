# Format des tickets GitHub

Tout ticket (issue GitHub) de Lootopia suit le format ci-dessous, pour qu'un membre de l'équipe ou un agent IA puisse le traiter sans autre contexte.

## Titre

```
P001-<n° du ticket> <résumé de la tâche>
```

- `P001` : identifiant du projet.
- `<n° du ticket>` : numéro sur trois chiffres (`001`, `059`, `072`…).
- `<résumé de la tâche>` : une phrase courte qui dit ce que fait la tâche.

Exemples :

- `P001-072 show who climbed a route`
- `P001-059 reset password from the login screen`

## Corps

Le corps contient quatre sections, dans cet ordre.

### 1. Contexte

Une ou deux phrases : où ça se passe dans l'application, ce que ça fait et pourquoi.

### 2. Comportement attendu

Une liste, avec :

- une règle par puce ;
- les textes exacts de l'interface entre guillemets ;
- les cas limites : liste vide, erreur, pas de droits, au-delà de N éléments…

### 3. Données

Ce qu'il faut côté backend (table, fonction, droits d'accès) et les règles de sécurité à tester.
Si le backend ne change pas, on écrit « aucun changement ».

### 4. Tests et doc

Ce que les tests doivent couvrir, et la documentation à mettre à jour.

## Modèle

```markdown
## Contexte

<Où, quoi, pourquoi, en une ou deux phrases.>

## Comportement attendu

- <Règle 1, avec les textes de l'interface « entre guillemets ».>
- <Règle 2.>
- <Cas limite : liste vide, erreur, pas de droits, au-delà de N éléments…>

## Données

<Tables, fonctions, droits d'accès, règles de sécurité à tester, ou « aucun changement ».>

## Tests et doc

- <Ce que les tests unitaires et bout en bout doivent couvrir.>
- <Documentation à mettre à jour.>
```
