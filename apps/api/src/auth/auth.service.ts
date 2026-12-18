// Sign-up (CU1.1) and login (CU1.2): both open a session (RG-17) and return its tokens.
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';

import { isUniqueViolation } from '../database/database-errors';

import { sanctionError } from './account-status';
import { AuthRepository, PLAYER_ROLE } from './auth.repository';
import { PasswordHasher } from './password-hasher';
import {
  ACCESS_TOKEN_LIFETIME_SECONDS,
  AccessTokenService,
  createRefreshToken,
  formatRefreshToken,
  parseRefreshToken,
} from './session-tokens';

import type { LoginCandidate, NewSession } from './auth.repository';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';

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

// CU1.2: the same answer whether the e-mail matches no account or the password is wrong.
function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({ code: 'INVALID_CREDENTIALS', detail: 'Invalid credentials.' });
}

// Every refused refresh: the PWA only learns that it must log in again (same answer as the guard).
function sessionRefused(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'UNAUTHENTICATED',
    detail: 'A valid session is required.',
  });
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

@Injectable()
export class AuthService {
  public constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordHasher,
    private readonly accessTokens: AccessTokenService,
  ) {}

  private async findLoginCandidate(email: string): Promise<LoginCandidate | undefined> {
    // PostgreSQL text cannot hold U+0000: such an e-mail matches no account (401, never a 500).
    return email.includes('\0')
      ? undefined
      : await this.repository.findLoginCandidate(email.trim());
  }

  // Nickname first: when both are used, the answer does not tell that the address has an account.
  private async assertAvailable(email: string, nickname: string): Promise<void> {
    const taken = await this.repository.findTakenIdentifiers(email, nickname);
    if (taken.nickname) {
      throw nicknameTaken();
    }
    if (taken.email) {
      throw registrationRefused();
    }
  }

  private sessionData(
    refreshToken: ReturnType<typeof createRefreshToken>,
    userAgent: string | undefined,
  ): NewSession {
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
      refreshToken: {
        value: formatRefreshToken(sessionId, refreshToken.value),
        expiresAt: refreshToken.expiresAt,
      },
    };
  }

  public async register(input: RegisterDto, userAgent: string | undefined): Promise<OpenedSession> {
    // Hashed before the checks: a used address answers after the same delay as a new one.
    const passwordHash = await this.passwords.hash(input.password);
    await this.assertAvailable(input.email, input.nickname);
    const now = new Date();
    const refreshToken = createRefreshToken(now);
    let created: { userId: string; sessionId: string };
    try {
      created = await this.repository.createPlayer({
        email: input.email,
        passwordHash,
        nickname: input.nickname,
        createdAt: now,
        session: this.sessionData(refreshToken, userAgent),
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
    const user = { id: created.userId, nickname: input.nickname, roles: [PLAYER_ROLE] };
    return await this.openedSession(user, created.sessionId, refreshToken);
  }

  public async login(input: LoginDto, userAgent: string | undefined): Promise<OpenedSession> {
    const candidate = await this.findLoginCandidate(input.email);
    // Without a usable account, a dummy hash is checked: same work, same delay, same answer.
    const isPasswordValid =
      candidate === undefined || candidate.passwordHash === null
        ? await this.passwords.verifyDummy(input.password)
        : await this.passwords.verify(candidate.passwordHash, input.password);
    if (!isPasswordValid || candidate === undefined || candidate.accountStatus === 'ANONYMIZED') {
      throw invalidCredentials();
    }
    // The status is only revealed once the password is verified (CU1.2, RG-13).
    const now = new Date();
    const sanction = sanctionError(candidate, now);
    if (sanction !== undefined) {
      throw sanction;
    }
    const refreshToken = createRefreshToken(now);
    const { sessionId, roles } = await this.repository.openSession(
      candidate.id,
      now,
      this.sessionData(refreshToken, userAgent),
    );
    const user = { id: candidate.id, nickname: candidate.nickname ?? '', roles };
    return await this.openedSession(user, sessionId, refreshToken);
  }

  /*
  Renewal of a session (RG-17, Figure 8): the cookie's token is replaced by a new one (single use)
  and a new access token is signed. A reused token closes the session; a closed or expired session,
  an inactive account or an unknown token answer 401.
  */
  public async refresh(cookieValue: string | undefined): Promise<OpenedSession> {
    const presented = parseRefreshToken(cookieValue);
    if (presented === undefined) {
      throw sessionRefused();
    }
    const now = new Date();
    const next = createRefreshToken(now);
    const outcome = await this.repository.rotateSession({
      sessionId: presented.sessionId,
      presentedHash: presented.secretHash,
      next: { tokenHash: next.hash, expiresAt: next.expiresAt },
      now,
    });
    if (outcome.status !== 'ROTATED') {
      throw sessionRefused();
    }
    return await this.openedSession(outcome.user, presented.sessionId, next);
  }
}
