/**
@jest-environment jsdom
*/
import { describe, expect, it } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';

import { RoleDeniedNotice } from './RoleDeniedNotice';

async function renderAt(url: string): Promise<void> {
  const rootRoute = createRootRoute({ component: RoleDeniedNotice });
  const home = createRoute({ getParentRoute: () => rootRoute, path: '/home' });
  const router = createRouter({
    routeTree: rootRoute.addChildren([home]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  render(<RouterProvider router={router} />);
  await router.load();
}

describe('RoleDeniedNotice', () => {
  it('render_deniedAdmin_announcesWhyInAStatusRegion', async () => {
    await renderAt('/home?denied=admin');
    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('administrateurs');
  });

  it('render_deniedOrganizer_announcesWhyInAStatusRegion', async () => {
    await renderAt('/home?denied=organizer');
    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('organisateurs');
  });

  it('render_unknownValue_showsNothing', async () => {
    await renderAt('/home?denied=x');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
