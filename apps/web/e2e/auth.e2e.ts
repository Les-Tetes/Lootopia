import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import type { Page, Route } from '@playwright/test';

/*
The E2E job serves the built PWA only, without the API and its database: the API answers are
stubbed here with the same bodies as the real routes (apps/api/src/auth, covered by its integration tests).
*/
// Generated per run, compliant with RG-01.
const TEST_PLAYER = { email: 'joueur@example.test', password: `Aa1!${randomUUID()}` };

function session(nickname: string): object {
  return {
    accessToken: 'header.payload.signature',
    expiresIn: 900,
    user: { id: '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00', nickname, roles: ['JOUEUR'] },
  };
}

async function stubLogin(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/login', async (route: Route) => {
    const body = route.request().postDataJSON() as { email: string; password: string };
    if (body.email === TEST_PLAYER.email && body.password === TEST_PLAYER.password) {
      await route.fulfill({ status: 200, json: session('Joueur de test') });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 401, title: 'Unauthorized', code: 'INVALID_CREDENTIALS' }),
    });
  });
}

test('un visiteur crée son compte puis arrive sur le catalogue', async ({ page }) => {
  await page.route('**/api/v1/auth/register', async (route: Route) => {
    await route.fulfill({ status: 201, json: session('Explorateur') });
  });
  await page.goto('/');

  await page.getByRole('link', { name: 'Créer un compte' }).click();
  await page.getByLabel('Adresse e-mail').fill('nouveau@example.test');
  await page.getByLabel('Pseudo').fill('Explorateur');
  await page.getByLabel('Mot de passe').fill('Chasse-au-tresor-2026');
  await page.getByLabel('J’accepte les conditions générales d’utilisation').check();
  await page.getByLabel('Je déclare avoir au moins 15 ans').check();
  await expect(page.getByText(/servent à gérer votre compte/)).toBeVisible();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();

  await expect(page).toHaveURL('/hunts');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Catalogue des chasses' }),
  ).toBeVisible();
});

test('le joueur de test se connecte et arrive sur le catalogue', async ({ page }) => {
  await stubLogin(page);
  await page.goto('/login');

  await page.getByLabel('Adresse e-mail').fill(TEST_PLAYER.email);
  await page.getByLabel('Mot de passe').fill(TEST_PLAYER.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();

  await expect(page).toHaveURL('/hunts');
  const token = await page.evaluate(
    () => JSON.stringify(localStorage) + JSON.stringify(sessionStorage),
  );
  expect(token).not.toContain('header.payload.signature');
});

test('des identifiants invalides affichent « Identifiants invalides »', async ({ page }) => {
  await stubLogin(page);
  await page.goto('/login');

  await page.getByLabel('Adresse e-mail').fill(TEST_PLAYER.email);
  await page.getByLabel('Mot de passe').fill('Mauvais-mot-de-passe-1');
  await page.getByRole('button', { name: 'Se connecter' }).click();

  await expect(page.getByRole('alert')).toHaveText('Identifiants invalides.');
  await expect(page).toHaveURL('/login');
});

test('la limite de débit s’affiche en français', async ({ page }) => {
  await page.route('**/api/v1/auth/login', async (route: Route) => {
    await route.fulfill({
      status: 429,
      contentType: 'application/problem+json',
      headers: { 'Retry-After': '30' },
      body: JSON.stringify({
        status: 429,
        title: 'Too Many Requests',
        detail: 'Too many requests, try again later.',
        code: 'TOO_MANY_REQUESTS',
      }),
    });
  });
  await page.goto('/login');

  await page.getByLabel('Adresse e-mail').fill(TEST_PLAYER.email);
  await page.getByLabel('Mot de passe').fill(TEST_PLAYER.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Trop de requêtes en peu de temps. Patientez un moment avant de réessayer.',
  );
});

test('un joueur connecté qui revient sur le formulaire est renvoyé au catalogue', async ({
  page,
}) => {
  await stubLogin(page);
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill(TEST_PLAYER.email);
  await page.getByLabel('Mot de passe').fill(TEST_PLAYER.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL('/hunts');

  await page.getByRole('link', { name: 'Accueil' }).click();
  await expect(page.getByRole('link', { name: 'Créer un compte' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Accéder à mon espace' }).click();

  await expect(page).toHaveURL('/hunts');
});

test('un envoi refusé place le focus sur le premier champ en erreur', async ({ page }) => {
  await page.goto('/login');

  await page.getByRole('button', { name: 'Se connecter' }).click();

  await expect(page.getByLabel('Adresse e-mail')).toBeFocused();
  await expect(page.getByText('Saisissez votre adresse e-mail.')).toBeVisible();
});

// RG-17: the access token is lost on a reload; the PWA gets a new one from the refresh cookie.
async function stubRefresh(page: Page, isLoggedIn: () => boolean): Promise<string[]> {
  const origins: string[] = [];
  await page.route('**/api/v1/auth/refresh', async (route: Route) => {
    origins.push(route.request().headers()['origin'] ?? '');
    if (isLoggedIn()) {
      await route.fulfill({ status: 200, json: session('Joueur de test') });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 401, title: 'Unauthorized', code: 'UNAUTHENTICATED' }),
    });
  });
  return origins;
}

test('le joueur connecté recharge la page et reste connecté', async ({ page, baseURL }) => {
  const state = { isLoggedIn: false };
  const origins = await stubRefresh(page, () => state.isLoggedIn);
  await stubLogin(page);
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill(TEST_PLAYER.email);
  await page.getByLabel('Mot de passe').fill(TEST_PLAYER.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL('/hunts');
  state.isLoggedIn = true;
  await page.reload();
  await page.getByRole('link', { name: 'Accueil' }).click();

  await expect(page.getByRole('link', { name: 'Accéder à mon espace' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Créer un compte' })).toHaveCount(0);
  expect(origins.at(-1)).toBe(baseURL);
});

test('sans session valide, un rechargement laisse le visiteur déconnecté', async ({ page }) => {
  await stubRefresh(page, () => false);

  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Créer un compte' })).toBeVisible();
});

async function rememberSession(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Same flag as src/features/auth/session-hint.ts.
    if (location.pathname !== '/login' || !location.search.includes('expired')) {
      localStorage.setItem('lootopia.session', '1');
    }
  });
}

test('un visiteur qui ne s’est jamais connecté ne déclenche aucun renouvellement', async ({
  page,
}) => {
  const origins = await stubRefresh(page, () => true);

  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Créer un compte' })).toBeVisible();
  expect(origins).toHaveLength(0);
});

test('pendant la restauration de la session, une page d’attente annoncée remplace le blanc', async ({
  page,
}) => {
  await rememberSession(page);
  await page.route('**/api/v1/auth/refresh', async (route: Route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ status: 200, json: session('Joueur de test') });
  });

  await page.goto('/');

  await expect(page.getByRole('main').getByRole('status')).toHaveText('Chargement…');
  await expect(page.getByRole('link', { name: 'Accéder à mon espace' })).toBeVisible();
});

test('sans réseau au chargement, un message propose de réessayer puis rétablit la session', async ({
  page,
}) => {
  await rememberSession(page);
  const state = { isOnline: false };
  await page.route('**/api/v1/auth/refresh', async (route: Route) => {
    if (state.isOnline) {
      await route.fulfill({ status: 200, json: session('Joueur de test') });
      return;
    }
    await route.abort('connectionrefused');
  });

  await page.goto('/');
  await expect(page.getByText('Connexion impossible : votre session')).toBeVisible();
  state.isOnline = true;
  await page.getByRole('button', { name: 'Réessayer' }).click();

  await expect(page.getByRole('link', { name: 'Accéder à mon espace' })).toBeVisible();
  await expect(page.getByText('Connexion impossible')).toHaveCount(0);
});

test('la fin de session dans un onglet renvoie l’autre onglet à la connexion avec un message', async ({
  context,
}) => {
  const first = await context.newPage();
  await rememberSession(first);
  await stubRefresh(first, () => true);
  await first.goto('/');
  await expect(first.getByRole('link', { name: 'Accéder à mon espace' })).toBeVisible();

  const second = await context.newPage();
  await stubRefresh(second, () => false);
  await second.goto('/');

  await expect(first).toHaveURL('/login?session=expired');
  const notice = first.getByText('Votre session a expiré. Reconnectez-vous pour continuer.');
  await expect(notice).toBeVisible();
  await expect(notice).toBeFocused();
});
