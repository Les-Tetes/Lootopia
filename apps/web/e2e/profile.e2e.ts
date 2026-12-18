import { expect, test } from '@playwright/test';

import type { Page, Route } from '@playwright/test';

/*
The API is stubbed with the bodies of the real routes (apps/api/src/profile, covered by its integration tests).
*/
interface Consent {
  granted: boolean;
  changedAt: string | null;
}

const NEVER_CHOSEN: Consent = { granted: false, changedAt: null };

const PROFILE = {
  id: '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00',
  email: 'joueur@example.test',
  nickname: 'Explorateur',
  avatarFileId: null,
  crownBalance: 120,
  createdAt: '2026-03-14T10:00:00.000Z',
  consents: {
    geolocation: NEVER_CHOSEN,
    notificationsEmail: NEVER_CHOSEN,
  },
};

async function stubApi(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/login', async (route: Route) => {
    await route.fulfill({
      status: 200,
      json: {
        accessToken: 'header.payload.signature',
        expiresIn: 900,
        user: { id: PROFILE.id, nickname: PROFILE.nickname, roles: ['JOUEUR'] },
      },
    });
  });
  let profile = PROFILE;
  await page.route('**/api/v1/me', async (route: Route) => {
    if (route.request().method() === 'PATCH') {
      const changes = route.request().postDataJSON() as { nickname: string };
      profile = { ...profile, nickname: changes.nickname };
    }
    await route.fulfill({ status: 200, json: profile });
  });
  await page.route('**/api/v1/me/consents', async (route: Route) => {
    const choice = route.request().postDataJSON() as { geolocation?: boolean };
    if (choice.geolocation !== undefined) {
      const geolocation = { granted: choice.geolocation, changedAt: '2026-03-15T10:00:00.000Z' };
      profile = { ...profile, consents: { ...profile.consents, geolocation } };
    }
    await route.fulfill({ status: 200, json: profile });
  });
}

// The session lives in memory: the player signs in, then the application opens the page without reloading.
async function signInAndOpenTheForm(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill(PROFILE.email);
  await page.getByLabel('Mot de passe').fill('Chasse-au-tresor-2026');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL('/hunts');
  await page.evaluate(() => {
    history.pushState(null, '', '/profile/edit');
    dispatchEvent(new PopStateEvent('popstate'));
  });
}

test('le joueur modifie son pseudo', async ({ page }) => {
  await stubApi(page);
  await signInAndOpenTheForm(page);

  await page.getByLabel('Pseudo').fill('Pirate');
  await page.getByRole('button', { name: 'Enregistrer' }).click();

  await expect(
    page.getByRole('status').filter({ hasText: 'Votre profil a été enregistré.' }),
  ).toBeVisible();
  // The confirmation is shown once: the parameter leaves the address.
  await expect(page).toHaveURL('/profile');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pirate');
});

test('quitter le formulaire modifié demande confirmation', async ({ page }) => {
  await stubApi(page);
  await signInAndOpenTheForm(page);

  await page.getByLabel('Pseudo').fill('Pirate');
  await page.getByRole('link', { name: '← Profil' }).click();

  await expect(
    page.getByRole('alertdialog', { name: 'Abandonner les modifications en cours ?' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(page.getByLabel('Pseudo')).toHaveValue('Pirate');
});

test('le dialogue de sortie se ferme avec Échap et rend le focus au lien', async ({ page }) => {
  await stubApi(page);
  await signInAndOpenTheForm(page);
  await page.getByLabel('Pseudo').fill('Pirate');
  const back = page.getByRole('link', { name: '← Profil' });
  await back.click();
  await expect(page.getByRole('button', { name: 'Continuer la saisie' })).toBeFocused();

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Continuer la saisie' })).toBeFocused();
  await page.keyboard.press('Escape');

  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(back).toBeFocused();
  await expect(page.getByLabel('Pseudo')).toHaveValue('Pirate');
});

test('enregistrer sans modification ne confirme rien', async ({ page }) => {
  await stubApi(page);
  await signInAndOpenTheForm(page);

  await page.getByRole('button', { name: 'Enregistrer' }).click();

  await expect(page).toHaveURL('/profile');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Explorateur');
  await expect(page.getByRole('status')).toBeEmpty();
});

test('un consentement est enregistré dès que le joueur le change', async ({ page }) => {
  await stubApi(page);
  await signInAndOpenTheForm(page);
  const geolocation = page.getByRole('switch', { name: /Position pendant les chasses/ });
  await expect(geolocation).not.toBeChecked();

  await geolocation.click();

  await expect(
    page.getByText('Position pendant les chasses : activé, choix enregistré.'),
  ).toBeVisible();
  await expect(geolocation).toBeChecked();
  // Saved already: leaving asks nothing.
  await page.getByRole('link', { name: '← Profil' }).click();
  await expect(page).toHaveURL('/profile');
});
