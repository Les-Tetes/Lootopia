import { expect, test } from '@playwright/test';

import { logInWithRoles, openInApp } from './sign-in';

/*
Roles of the PWA (issue #29, cahier § 4.3). The API refuses the routes of a missing role (403, its integration tests);
the PWA sends the user back to their own home.
*/
test('CR-1 : un joueur qui ouvre une URL d’administration revient à son accueil', async ({
  page,
}) => {
  await logInWithRoles(page, ['JOUEUR'], '/home');

  await openInApp(page, '/admin');

  await expect(page).toHaveURL('/home');
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Kim' })).toBeVisible();
});

test('un joueur qui ouvre l’espace organisateur revient à son accueil', async ({ page }) => {
  await logInWithRoles(page, ['JOUEUR'], '/home');

  await openInApp(page, '/organizer');

  await expect(page).toHaveURL('/home');
});

test('un visiteur qui ouvre une URL d’administration est renvoyé à la connexion', async ({
  page,
}) => {
  await page.goto('/admin');

  await expect(page).toHaveURL('/login');
});

test('un administrateur arrive sur l’administration et ne voit pas l’espace organisateur', async ({
  page,
}) => {
  await logInWithRoles(page, ['ADMINISTRATEUR', 'JOUEUR'], '/admin');
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });

  await expect(page.getByRole('heading', { level: 1, name: 'Administration' })).toBeVisible();
  await expect(navigation.getByRole('link')).toHaveText(['Administration', 'Espace joueur']);

  await openInApp(page, '/organizer');
  await expect(page).toHaveURL('/admin');
});

test('un organisateur arrive sur son espace et ne voit pas l’administration', async ({ page }) => {
  await logInWithRoles(page, ['JOUEUR', 'ORGANISATEUR'], '/organizer');
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });

  await expect(page.getByRole('heading', { level: 1, name: 'Espace organisateur' })).toBeVisible();
  await expect(navigation.getByRole('link')).toHaveText(['Organisateur', 'Espace joueur']);

  await openInApp(page, '/admin');
  await expect(page).toHaveURL('/organizer');
});
