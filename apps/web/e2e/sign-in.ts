import { expect } from '@playwright/test';

import type { Page } from '@playwright/test';

/*
Shared steps of the E2E scenarios that need a session. The E2E job serves the built PWA without the API: the login
answer is stubbed with the body of the real route (apps/api/src/auth), with the given roles.
*/
export async function logInWithRoles(
  page: Page,
  roles: string[],
  expectedHome: string,
): Promise<void> {
  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      json: {
        accessToken: 'header.payload.signature',
        expiresIn: 900,
        user: { id: '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00', nickname: 'Kim', roles },
      },
    });
  });
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill('compte@example.test');
  await page.getByLabel('Mot de passe').fill('Chasse-au-tresor-2026');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(expectedHome);
}

/*
Opens a URL in the running PWA, as if typed in the address bar, but without reloading the page: the session lives in
memory, a reload would end it (restoring it on reload comes with P001-011).
*/
export async function openInApp(page: Page, path: string): Promise<void> {
  await page.evaluate((target) => {
    history.pushState({}, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}
