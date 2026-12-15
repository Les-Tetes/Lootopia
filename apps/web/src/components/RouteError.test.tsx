/**
@jest-environment jsdom
*/
import { describe, expect, it, jest } from '@jest/globals';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { RouteError } from './RouteError';

describe('RouteError', () => {
  it('retryButton_click_resetsRouteWithoutReloadingThePage', async () => {
    const reset = jest.fn();
    const rootRoute = createRootRoute({ component: () => <RouteError reset={reset} /> });
    const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/'] }) });
    const invalidate = jest.spyOn(router, 'invalidate');
    render(<RouterProvider router={router} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

    expect(reset).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});
