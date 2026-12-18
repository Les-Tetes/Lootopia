import { describe, expect, it, jest } from '@jest/globals';
import { Reflector } from '@nestjs/core';

import { createTestEnvironment, TEST_PWA_ORIGIN } from '../config/testing/test-environment';

import { AuthController } from './auth.controller';
import { PUBLIC_ROUTE_KEY } from './public.decorator';

import type { AuthService } from './auth.service';

const reflector = new Reflector();
const handlers: Record<'register' | 'login' | 'refresh', (...parameters: never[]) => unknown> =
  AuthController.prototype;

describe('AuthController public routes', () => {
  it('authController_registerAndLogin_arePublic', () => {
    expect(reflector.get(PUBLIC_ROUTE_KEY, handlers.register)).toBe(true);
    expect(reflector.get(PUBLIC_ROUTE_KEY, handlers.login)).toBe(true);
    expect(reflector.get(PUBLIC_ROUTE_KEY, handlers.refresh)).toBe(true);
  });

  it('authController_class_isNotPublicSoLaterRoutesStayProtected', () => {
    expect(reflector.get(PUBLIC_ROUTE_KEY, AuthController)).toBeUndefined();
  });
});

describe('AuthController.refresh: Origin check (cahier § 8.3)', () => {
  function controllerWithRefresh(): {
    controller: AuthController;
    refresh: ReturnType<typeof jest.fn<(cookie: string | undefined) => Promise<never>>>;
  } {
    const refresh = jest.fn<(cookie: string | undefined) => Promise<never>>();
    const controller = new AuthController(
      { refresh } as unknown as AuthService,
      createTestEnvironment(),
    );
    return { controller, refresh };
  }
  const response = { cookie: jest.fn(), clearCookie: jest.fn() };

  it.each([
    ['foreign', 'https://evil.example'],
    ['missing', undefined],
    ['opaque', 'null'],
    ['same host, other port', 'http://localhost:5174'],
  ])('refresh_%sOrigin_returns403WithoutReadingTheCookie', async (_case, origin) => {
    const { controller, refresh } = controllerWithRefresh();

    const actual = controller.refresh(origin, 'refresh_token=x', response);

    await expect(actual).rejects.toMatchObject({
      status: 403,
      response: { code: 'ORIGIN_REFUSED' },
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(response.clearCookie).not.toHaveBeenCalled();
  });

  it('refresh_pwaOrigin_passesTheCookieToTheService', async () => {
    const { controller, refresh } = controllerWithRefresh();
    refresh.mockRejectedValue(new Error('stop'));

    await expect(controller.refresh(TEST_PWA_ORIGIN, 'refresh_token=x', response)).rejects.toThrow(
      'stop',
    );
    expect(refresh).toHaveBeenCalledWith('x');
  });
});
