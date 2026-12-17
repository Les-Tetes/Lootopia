// Integration test of the sign-up (issue #24, CU1.1) on the whole API and a real database.
import { describe, expect, it } from '@jest/globals';

import { PASSWORD, useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp();

describe('POST /auth/register (CU1.1)', () => {
  it('register_validInput_creates201PlayerWithSessionAndRefreshCookie', async () => {
    const body = auth.registration();

    const response = await auth.post('/auth/register', body);

    expect(response.status).toBe(201);
    const json = (await response.json()) as Record<string, unknown>;
    expect(json).toMatchObject({
      expiresIn: 900,
      user: { nickname: body['nickname'], roles: ['JOUEUR'] },
    });
    expect(typeof json['accessToken']).toBe('string');
    expect(JSON.stringify(json)).not.toContain('refresh');
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^refresh_token=[\w-]{43};/u);
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('HttpOnly');
    // Not Secure in development or test only (fail closed); the test app runs as development.
    expect(cookie).not.toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
    const user = await auth.prisma().user.findFirstOrThrow({
      where: { email: body['email'] as string },
      select: { passwordHash: true, termsAcceptedAt: true, roles: true, sessions: true },
    });
    expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/u);
    expect(user.passwordHash).not.toContain(PASSWORD);
    expect(user.termsAcceptedAt).toBeInstanceOf(Date);
    expect(user.roles.map((role) => role.roleCode)).toEqual(['JOUEUR']);
    expect(user.sessions).toHaveLength(1);
    expect(cookie).not.toContain(user.sessions[0]?.tokenHash ?? 'no session');
  });
});

describe('POST /auth/register: invalid input (CU1.1, RG-01, RG-19)', () => {
  it.each([
    ['acceptTerms', { acceptTerms: false }],
    ['acceptTerms', { acceptTerms: undefined }],
    ['confirmMinimumAge', { confirmMinimumAge: false }],
    ['confirmMinimumAge', { confirmMinimumAge: undefined }],
  ])('register_%s_missing_returns400', async (field, override) => {
    const response = await auth.post('/auth/register', auth.registration(override));

    expect(response.status).toBe(400);
    const json = (await response.json()) as { code: string; errors: { field: string }[] };
    expect(json.code).toBe('VALIDATION_FAILED');
    expect(json.errors.map((error) => error.field)).toEqual([field]);
  });

  it('register_noncompliantPassword_returns400ListingMissingCriteria', async () => {
    const response = await auth.post(
      '/auth/register',
      auth.registration({ password: 'abcdefghijkl' }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      errors: [
        {
          field: 'password',
          message: 'The password must contain an uppercase letter, a digit, a special character.',
        },
      ],
    });
  });

  it('register_roleField_returns400AndCreatesNothing', async () => {
    const body = auth.registration({ role: 'ADMINISTRATEUR' });

    const response = await auth.post('/auth/register', body);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ errors: [{ field: 'role' }] });
    await expect(
      auth.prisma().user.count({ where: { email: body['email'] as string } }),
    ).resolves.toBe(0);
  });
});

describe('POST /auth/register: e-mail or nickname used (CU1.1)', () => {
  it('register_emailUsedInAnotherCase_returns409WithoutSayingSo', async () => {
    const { email } = await auth.registeredPlayer();

    const response = await auth.post(
      '/auth/register',
      auth.registration({ email: email.toUpperCase() }),
    );

    expect(response.status).toBe(409);
    const json = (await response.json()) as { code: string; detail: string };
    expect(json.code).toBe('REGISTRATION_REFUSED');
    expect(json.detail).toBe(
      'The account cannot be created with this e-mail address. If you already have an account, log in.',
    );
  });

  it('register_nicknameUsed_returns409OnTheNicknameField', async () => {
    const first = auth.registration();
    await auth.post('/auth/register', first);

    const response = await auth.post(
      '/auth/register',
      auth.registration({ nickname: first['nickname'] }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      code: 'NICKNAME_TAKEN',
      errors: [{ field: 'nickname', message: 'This nickname is already used.' }],
    });
  });

  it('register_usedEmailAndTakenNickname_answersOnTheNicknameOnly', async () => {
    const first = auth.registration();
    await auth.post('/auth/register', first);

    const response = await auth.post(
      '/auth/register',
      auth.registration({ email: first['email'], nickname: first['nickname'] }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ code: 'NICKNAME_TAKEN' });
  });

  it('register_nicknameWithSpace_returns400', async () => {
    const response = await auth.post(
      '/auth/register',
      auth.registration({ nickname: 'Jean Dupont' }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'nickname' }],
    });
  });
});
