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

  await expect(page).toHaveURL('/home?denied=admin');
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Kim' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('réservé aux administrateurs');
  await expect(page.getByRole('link', { name: 'Administration' })).toHaveCount(0);
});

test('un joueur qui ouvre l’espace organisateur revient à son accueil', async ({ page }) => {
  await logInWithRoles(page, ['JOUEUR'], '/home');

  await openInApp(page, '/organizer');

  await expect(page).toHaveURL('/home?denied=organizer');
  await expect(page.getByRole('status')).toContainText('réservé aux organisateurs');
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
  await expect(page).toHaveURL('/admin?denied=organizer');
  await expect(page.getByRole('status')).toContainText('réservé aux organisateurs');
});

test('un organisateur arrive sur son espace et ne voit pas l’administration', async ({ page }) => {
  await logInWithRoles(page, ['JOUEUR', 'ORGANISATEUR'], '/organizer');
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });

  await expect(page.getByRole('heading', { level: 1, name: 'Espace organisateur' })).toBeVisible();
  await expect(navigation.getByRole('link')).toHaveText(['Organisateur', 'Espace joueur']);

  await openInApp(page, '/admin');
  await expect(page).toHaveURL('/organizer?denied=admin');
  await expect(page.getByRole('status')).toContainText('réservé aux administrateurs');
});

test('un administrateur organisateur passe de l’espace joueur aux deux espaces et revient', async ({
  page,
}) => {
  await logInWithRoles(page, ['ADMINISTRATEUR', 'JOUEUR', 'ORGANISATEUR'], '/admin');
  await page.getByRole('link', { name: 'Espace joueur' }).click();
  await expect(page).toHaveURL('/home');
  const bar = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(bar.getByRole('link', { name: 'Organisateur' })).toBeVisible();
  await bar.getByRole('link', { name: 'Administration' }).click();
  await expect(page).toHaveURL('/admin');
  await expect(
    page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', {
      name: 'Administration',
    }),
  ).toHaveAttribute('aria-current', 'page');
});

test('un joueur simple ne voit aucune entrée vers les espaces organisateur et administration', async ({
  page,
}) => {
  await logInWithRoles(page, ['JOUEUR'], '/home');
  const bar = page.getByRole('navigation', { name: 'Navigation principale' });

  await expect(bar.getByRole('link')).toHaveText(['Mes chasses', 'Chasses', 'Profil']);
});
