import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

/*
Landing page (mockup J01) and player home (mockup J03). The E2E job serves the built PWA without the API:
the login answer is stubbed with the body of the real route (apps/api/src/auth).
*/
async function logInAsPlayer(page: Page, nickname = 'Kim'): Promise<void> {
  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      json: {
        accessToken: 'header.payload.signature',
        expiresIn: 900,
        user: { id: '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00', nickname, roles: ['JOUEUR'] },
      },
    });
  });
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill('joueur@example.test');
  await page.getByLabel('Mot de passe').fill('Chasse-au-tresor-2026');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL('/home');
}

async function horizontalOverflow(page: Page): Promise<number> {
  return await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test('un visiteur passe de la page de présentation à l’écran de connexion', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Lootopia');
  await expect(page.getByRole('heading', { level: 1, name: 'Lootopia' })).toBeVisible();
  await expect(page.getByText('Chasses au trésor connectées')).toBeVisible();
  await page.getByRole('link', { name: "J'ai déjà un compte" }).click();

  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Se connecter' })).toBeVisible();
});

test('la page de présentation se parcourt au clavier jusqu’à l’inscription', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Lootopia' })).toBeVisible();

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: "Commencer l'aventure" })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL('/register');
});

test('un joueur connecté arrive sur son accueil', async ({ page }) => {
  await logInAsPlayer(page);

  await expect(page).toHaveTitle('Accueil - Lootopia');
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Kim' })).toBeVisible();
  await expect(page.getByText('Aucune chasse en cours.')).toBeVisible();
});

test('la barre du joueur mène à des écrans vides explicites', async ({ page }) => {
  await logInAsPlayer(page);
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });

  await navigation.getByRole('link', { name: 'Mes chasses' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mes chasses' })).toBeVisible();
  await navigation.getByRole('link', { name: 'Chasses', exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Catalogue des chasses' }),
  ).toBeVisible();
  await navigation.getByRole('link', { name: 'Profil' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible();
});

for (const path of ['/home', '/my-hunts', '/profile']) {
  test(`un visiteur qui ouvre ${path} est renvoyé à la connexion`, async ({ page }) => {
    await page.goto(path);

    await expect(page).toHaveURL('/login');
  });
}

test('la page de présentation et l’accueil ne débordent pas à 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: "Commencer l'aventure" })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await logInAsPlayer(page);

  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour Kim' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('un pseudo de 30 caractères ne fait pas déborder l’accueil à 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await logInAsPlayer(page, 'Explorateur_des_Traboules_2026');

  await expect(page.getByRole('heading', { level: 1, name: /^Bonjour Explorateur/ })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('un visiteur sur le catalogue peut se connecter et ne voit que l’entrée Chasses', async ({
  page,
}) => {
  await page.goto('/hunts');
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });

  await expect(navigation.getByRole('link')).toHaveCount(1);
  await expect(navigation.getByRole('link', { name: 'Chasses', exact: true })).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL('/login');
});

test('l’écran « Mes chasses » vide mène au catalogue', async ({ page }) => {
  await logInAsPlayer(page);
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Mes chasses' })
    .click();

  await page.getByRole('main').getByRole('link', { name: 'Découvrir les chasses' }).click();

  await expect(page).toHaveURL('/hunts');
});
