/**
@jest-environment jsdom
*/
import { afterEach, describe, expect, it } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';

import { AppHeader } from '@/components/AppHeader';
import { PlayerNavigation } from '@/components/PlayerNavigation';
import { startSession } from '@/features/auth/auth-session';
import { setAccessToken } from '@/lib/access-token';

import { AdminHomePage } from './AdminHomePage';
import { CataloguePage } from './CataloguePage';
import { LandingPage } from './LandingPage';
import { MyHuntsPage } from './MyHuntsPage';
import { OrganizerHomePage } from './OrganizerHomePage';
import { PlayerHomePage } from './PlayerHomePage';
import { ProfilePage } from './ProfilePage';

import type { JSX } from 'react';

async function renderPage(Page: () => JSX.Element): Promise<void> {
  const rootRoute = createRootRoute();
  const pageRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Page });
  const otherRoutes = ['/register', '/login', '/hunts', '/my-hunts', '/profile'].map((path) =>
    createRoute({ getParentRoute: () => rootRoute, path }),
  );
  const router = createRouter({
    routeTree: rootRoute.addChildren([pageRoute, ...otherRoutes]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1 });
}

function hrefOf(name: string): string | null {
  return screen.getByRole('link', { name }).getAttribute('href');
}

afterEach(() => {
  setAccessToken(null);
  document.title = '';
});

describe('LandingPage', () => {
  it('render_visitor_showsTheMockupTexts', async () => {
    await renderPage(LandingPage);

    expect(screen.getByRole('heading', { level: 1, name: 'Lootopia' })).toBeTruthy();
    expect(screen.getByText('Chasses au trésor connectées')).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Explorez votre ville étape par étape',
      'Gagnez badges et couronnes',
      'Créez vos propres parcours',
    ]);
    expect(document.title).toBe('Lootopia');
  });

  it('render_visitor_leadsToSignUpAndLogin', async () => {
    await renderPage(LandingPage);

    expect(hrefOf("Commencer l'aventure")).toBe('/register');
    expect(hrefOf("J'ai déjà un compte")).toBe('/login');
  });

  it('render_visitor_isTheMainLandmark', async () => {
    await renderPage(LandingPage);

    expect(screen.getByRole('main').id).toBe('main-content');
  });
});

describe('PlayerHomePage', () => {
  it('render_signedInPlayer_greetsThemByNickname', async () => {
    startSession({
      accessToken: 'token',
      expiresIn: 900,
      user: { id: 'user-1', nickname: 'Kim', roles: ['JOUEUR'] },
    });

    await renderPage(PlayerHomePage);

    expect(screen.getByRole('heading', { level: 1, name: 'Bonjour Kim' })).toBeTruthy();
    expect(screen.getByText('Prêt pour une nouvelle quête ?')).toBeTruthy();
    expect(document.title).toBe('Accueil - Lootopia');
  });

  it('render_nicknameWithMarkup_showsItAsPlainText', async () => {
    const nickname = '<img src=x onerror="alert(1)">';
    startSession({
      accessToken: 'token',
      expiresIn: 900,
      user: { id: 'user-1', nickname, roles: ['JOUEUR'] },
    });

    await renderPage(PlayerHomePage);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`Bonjour ${nickname}`);
    expect(document.querySelector('img')).toBeNull();
  });

  it('render_noHuntYet_showsExplicitEmptySectionsLeadingToTheCatalogue', async () => {
    await renderPage(PlayerHomePage);

    expect(screen.getByRole('region', { name: 'Jeu en cours' }).textContent).toContain(
      'Aucune chasse en cours.',
    );
    expect(screen.getByRole('region', { name: 'Prochaines chasses' }).textContent).toContain(
      "Aucune chasse à venir pour l'instant.",
    );
    expect(hrefOf('Découvrir les chasses')).toBe('/hunts');
    expect(hrefOf('Tout voir les chasses')).toBe('/hunts');
  });
});

describe('PlayerNavigation', () => {
  it('render_player_linksToMyHuntsHuntsAndProfile', async () => {
    await renderPage(() => (
      <>
        <h1>Page</h1>
        <PlayerNavigation />
      </>
    ));

    const navigation = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(
      Array.from(navigation.querySelectorAll('a'), (link) => [
        link.textContent,
        link.getAttribute('href'),
      ]),
    ).toEqual([
      ['Mes chasses', '/my-hunts'],
      ['Chasses', '/hunts'],
      ['Profil', '/profile'],
    ]);
  });
});

describe('PlayerNavigation for a visitor', () => {
  it('render_visitor_showsOnlyTheCatalogueEntry', async () => {
    await renderPage(() => (
      <>
        <h1>Page</h1>
        <PlayerNavigation visitor />
      </>
    ));

    const navigation = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(Array.from(navigation.querySelectorAll('a'), (link) => link.textContent)).toEqual([
      'Chasses',
    ]);
  });
});

describe('AppHeader', () => {
  it('render_default_hasNoLoginLink', async () => {
    await renderPage(() => (
      <>
        <AppHeader />
        <h1>Page</h1>
      </>
    ));

    expect(screen.queryByRole('link', { name: 'Se connecter' })).toBeNull();
  });

  it('render_showLogin_linksToTheLoginForm', async () => {
    await renderPage(() => (
      <>
        <AppHeader showLogin />
        <h1>Page</h1>
      </>
    ));

    expect(hrefOf('Se connecter')).toBe('/login');
  });
});

describe('empty screens', () => {
  it.each([
    [
      CataloguePage,
      'Catalogue des chasses',
      /catalogue sera bientôt disponible/,
      "Retour à l'accueil",
    ],
    [MyHuntsPage, 'Mes chasses', /ne participez à aucune chasse/, 'Découvrir les chasses'],
    [ProfilePage, 'Profil', /profil sera bientôt disponible/, "Retour à l'accueil"],
  ])('render_%#_showsTitleMessageAndWayOut', async (Page, title, message, action) => {
    await renderPage(Page);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByRole('link', { name: action })).toBeTruthy();
    expect(document.title).toBe(`${title} - Lootopia`);
  });
});

describe('placeholder homes', () => {
  it('render_organizerHome_explainsThePlaceholder', async () => {
    await renderPage(OrganizerHomePage);

    expect(screen.getByText('Cet espace sera bientôt disponible.')).toBeTruthy();
  });

  it('render_adminHome_explainsThePlaceholder', async () => {
    await renderPage(AdminHomePage);

    expect(screen.getByText('Cet espace sera bientôt disponible.')).toBeTruthy();
  });
});

describe('PlayerNavigation for an organizer or administrator', () => {
  it('render_spaces_addsTheBackOfficeEntries', async () => {
    await renderPage(() => (
      <>
        <h1>Page</h1>
        <PlayerNavigation
          spaces={[
            { to: '/organizer', label: 'Organisateur' },
            { to: '/admin', label: 'Administration' },
          ]}
        />
      </>
    ));

    const navigation = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(
      Array.from(navigation.querySelectorAll('a'), (link) => [
        link.textContent,
        link.getAttribute('href'),
      ]).slice(3),
    ).toEqual([
      ['Organisateur', '/organizer'],
      ['Administration', '/admin'],
    ]);
  });
});
