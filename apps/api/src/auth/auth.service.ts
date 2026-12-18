// Sign-up (CU1.1) and login (CU1.2): both open a session (RG-17) and return its tokens.
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

import { sanctionError } from './account-status';
import { LoginThrottle } from './login-throttle';
import { PasswordHasher } from './password-hasher';
import {
  ACCESS_TOKEN_LIFETIME_SECONDS,
  AccessTokenService,
  createRefreshToken,
} from './session-tokens';

import type { AccountStatus } from '../generated/prisma/client';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';

export const PLAYER_ROLE = 'JOUEUR';
// The User-Agent is only shown to the user in a list of sessions: a long one is cut.
const MAX_USER_AGENT_LENGTH = 512;

export interface SessionUser {
  id: string;
  nickname: string;
  roles: string[];
}

// What the controller sends back: the body, and the refresh token for the cookie.
export interface OpenedSession {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
  refreshToken: { value: string; expiresAt: Date };
}

interface LoginCandidate {
  id: string;
  passwordHash: string | null;
  nickname: string | null;
  accountStatus: AccountStatus;
  suspensionEndsAt: Date | null;
  sanctionReason: string | null;
}

// CU1.2: the same answer whether the e-mail matches no account or the password is wrong.
function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({ code: 'INVALID_CREDENTIALS', detail: 'Invalid credentials.' });
}

// CU1.1: the message does not say that the address is used; it invites to log in.
function registrationRefused(): ConflictException {
  return new ConflictException({
    code: 'REGISTRATION_REFUSED',
    detail:
      'The account cannot be created with this e-mail address. If you already have an account, log in.',
  });
}

function nicknameTaken(): ConflictException {
  return new ConflictException({
    code: 'NICKNAME_TAKEN',
    detail: 'This nickname is already used.',
    errors: [{ field: 'nickname', message: 'This nickname is already used.' }],
  });
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class AuthService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly accessTokens: AccessTokenService,
    private readonly loginThrottle: LoginThrottle,
  ) {}

  // lower(email) = lower($1) uses the unique index on lower(email) (see schema.prisma).
  private async findLoginCandidate(email: string): Promise<LoginCandidate | undefined> {
    // PostgreSQL text cannot hold U+0000: such an e-mail matches no account (401, never a 500).
    if (email.includes('\0')) {
      return undefined;
    }
    const rows = await this.prisma.$queryRaw<LoginCandidate[]>`
      SELECT id_utilisateur AS "id", mdp_hash AS "passwordHash", pseudo AS "nickname",
             statut_compte::text AS "accountStatus", fin_suspension AS "suspensionEndsAt",
             motif_sanction AS "sanctionReason"
      FROM utilisateur WHERE lower(email) = lower(${email.trim()})`;
    const row = rows[0];
    return row === undefined
      ? undefined
      : { ...row, accountStatus: toAccountStatus(row.accountStatus) };
  }

  // Nickname first: when both are used, the answer does not tell that the address has an account.
  private async assertAvailable(email: string, nickname: string): Promise<void> {
    const [taken] = await this.prisma.$queryRaw<{ email: boolean; nickname: boolean }[]>`
      SELECT
        EXISTS (SELECT 1 FROM utilisateur WHERE lower(email) = lower(${email})) AS "email",
        EXISTS (SELECT 1 FROM utilisateur WHERE lower(pseudo) = lower(${nickname})) AS "nickname"`;
    if (taken?.nickname === true) {
      throw nicknameTaken();
    }
    if (taken?.email === true) {
      throw registrationRefused();
    }
  }

  private sessionData(
    refreshToken: ReturnType<typeof createRefreshToken>,
    userAgent: string | undefined,
  ): { tokenHash: string; userAgent: string | null; expiresAt: Date } {
    return {
      tokenHash: refreshToken.hash,
      userAgent: userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
      expiresAt: refreshToken.expiresAt,
    };
  }

  private async openedSession(
    user: SessionUser,
    sessionId: string,
    refreshToken: ReturnType<typeof createRefreshToken>,
  ): Promise<OpenedSession> {
    return {
      accessToken: await this.accessTokens.sign({
        sub: user.id,
        roles: user.roles,
        sid: sessionId,
      }),
      expiresIn: ACCESS_TOKEN_LIFETIME_SECONDS,
      user,
      refreshToken: { value: refreshToken.value, expiresAt: refreshToken.expiresAt },
    };
  }

  // Undefined when the credentials match no usable account.
  private async checkCredentials(input: LoginDto): Promise<LoginCandidate | undefined> {
    const candidate = await this.findLoginCandidate(input.email);
    // Without a usable account, a dummy hash is checked: same work, same delay, same answer.
    const isPasswordValid =
      candidate === undefined || candidate.passwordHash === null
        ? await this.passwords.verifyDummy(input.password)
        : await this.passwords.verify(candidate.passwordHash, input.password);
    return isPasswordValid && candidate?.accountStatus !== 'ANONYMIZED' ? candidate : undefined;
  }

  public async register(input: RegisterDto, userAgent: string | undefined): Promise<OpenedSession> {
    // Hashed before the checks: a used address answers after the same delay as a new one.
    const passwordHash = await this.passwords.hash(input.password);
    await this.assertAvailable(input.email, input.nickname);
    const now = new Date();
    const refreshToken = createRefreshToken(now);
    let created: { id: string; sessions: { id: string }[] };
    try {
      // One nested write, so one transaction: the user, its Player role and its first session.
      created = await this.prisma.user.create({
        data: {
          email: input.email,
          passwordHash,
          nickname: input.nickname,
          termsAcceptedAt: now,
          lastLoginAt: now,
          roles: { create: { roleCode: PLAYER_ROLE } },
          sessions: { create: this.sessionData(refreshToken, userAgent) },
        },
        select: { id: true, sessions: { select: { id: true } } },
      });
    } catch (error: unknown) {
      // Two sign-ups at the same time: the unique indexes on lower(email) and lower(pseudo) decide.
      if (isUniqueViolation(error)) {
        await this.assertAvailable(input.email, input.nickname);
        // The competing sign-up was rolled back meanwhile: refused all the same, never a 500.
        throw registrationRefused();
      }
      throw error;
    }
    const sessionId = created.sessions[0]?.id ?? '';
    const user = { id: created.id, nickname: input.nickname, roles: [PLAYER_ROLE] };
    return await this.openedSession(user, sessionId, refreshToken);
  }

  public async login(
    input: LoginDto,
    ip: string,
    userAgent: string | undefined,
  ): Promise<OpenedSession> {
    // Blocked after too many failures (RG-18): refused before any password check.
    const candidate = await this.loginThrottle.attempt(
      input.email,
      ip,
      async () => await this.checkCredentials(input),
    );
    if (candidate === undefined) {
      throw invalidCredentials();
    }
    // The status is only revealed once the password is verified (CU1.2, RG-13).
    const now = new Date();
    const sanction = sanctionError(candidate, now);
    if (sanction !== undefined) {
      throw sanction;
    }
    const refreshToken = createRefreshToken(now);
    const [, session, roles] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: candidate.id },
        data: { lastLoginAt: now },
        select: { id: true },
      }),
      this.prisma.session.create({
        data: { ...this.sessionData(refreshToken, userAgent), userId: candidate.id },
        select: { id: true },
      }),
      this.prisma.userRole.findMany({
        where: { userId: candidate.id },
        select: { roleCode: true },
        orderBy: { roleCode: 'asc' },
      }),
    ]);
    const user = {
      id: candidate.id,
      nickname: candidate.nickname ?? '',
      roles: roles.map((role) => role.roleCode),
    };
    return await this.openedSession(user, session.id, refreshToken);
  }
}

// The raw query reads the database codes (ACTIF, SUSPENDU...): back to the Prisma names.
const ACCOUNT_STATUS_BY_CODE = new Map<string, AccountStatus>([
  ['ACTIF', 'ACTIVE'],
  ['SUSPENDU', 'SUSPENDED'],
  ['BANNI', 'BANNED'],
  ['ANONYMISE', 'ANONYMIZED'],
]);

function toAccountStatus(code: string): AccountStatus {
  // An unknown code is refused like a ban (fail closed).
  return ACCOUNT_STATUS_BY_CODE.get(code) ?? 'BANNED';
}
