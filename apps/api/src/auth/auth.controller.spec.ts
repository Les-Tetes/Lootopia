import { describe, expect, it } from '@jest/globals';
import { Reflector } from '@nestjs/core';

import { AuthController } from './auth.controller';
import { PUBLIC_ROUTE_KEY } from './public.decorator';

const reflector = new Reflector();
const handlers: Record<'register' | 'login', (...parameters: never[]) => unknown> =
  AuthController.prototype;

describe('AuthController public routes', () => {
  it('authController_registerAndLogin_arePublic', () => {
    expect(reflector.get(PUBLIC_ROUTE_KEY, handlers.register)).toBe(true);
    expect(reflector.get(PUBLIC_ROUTE_KEY, handlers.login)).toBe(true);
  });

  it('authController_class_isNotPublicSoLaterRoutesStayProtected', () => {
    expect(reflector.get(PUBLIC_ROUTE_KEY, AuthController)).toBeUndefined();
  });
});
