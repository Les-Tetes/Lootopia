import { expect, test } from '@playwright/test';

test('une route inconnue affiche « Page introuvable »', async ({ page }) => {
  await page.goto('/route-qui-n-existe-pas');

  await expect(page.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeVisible();
  await expect(page.getByRole('link', { name: "Retour à l'accueil" })).toHaveAttribute('href', '/');
});
