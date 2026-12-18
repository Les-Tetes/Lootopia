import { expect, test } from '@playwright/test';

import { logInWithRoles } from './sign-in';

// The back office requires its roles (P001-014): an account holding both opens both spaces.
const BOTH_SPACES = ['ADMINISTRATEUR', 'JOUEUR', 'ORGANISATEUR'];

test('naviguer met à jour le titre et déplace le focus sur le contenu', async ({ page }) => {
  await logInWithRoles(page, BOTH_SPACES, '/admin');
  await page.getByRole('link', { name: 'Organisateur' }).click();
  await expect(page).toHaveTitle('Espace organisateur - Lootopia');

  await page.getByRole('link', { name: 'Administration' }).click();

  await expect(page).toHaveTitle('Administration - Lootopia');
  await expect(page.locator('#main-content')).toBeFocused();
});

test('le lien « Aller au contenu » est le premier élément atteint au clavier', async ({ page }) => {
  await page.goto('/hunts');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Catalogue des chasses' }),
  ).toBeVisible();

  await page.keyboard.press('Tab');

  await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeFocused();
});

test('le lien « Design system » est absent de la navigation de production', async ({ page }) => {
  await page.goto('/hunts');

  await expect(page.getByRole('link', { name: 'Chasses', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Design system' })).toHaveCount(0);
});

test('la page ne déborde pas à 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('la page de démonstration du design system est absente en production', async ({ page }) => {
  await page.goto('/design-system');

  await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
});

test("les pages de l'espace organisateur se chargent à la demande", async ({ page }) => {
  await logInWithRoles(page, ['JOUEUR', 'ORGANISATEUR'], '/organizer');

  await expect(page.getByRole('heading', { level: 1, name: 'Espace organisateur' })).toBeVisible();
});
