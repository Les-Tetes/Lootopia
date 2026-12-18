import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient } from '@tanstack/react-query';

import { startSession } from '@/features/auth/auth-session';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-error';

import {
  PartialSaveError,
  profileQueryKey,
  saveConsentAndCache,
  saveProfile,
  saveProfileAndCache,
} from './profile-api';
import { aProfile } from './profile-test-data';

import type { Profile } from './profile-api';

const request = jest.spyOn(api, 'request');

const STALE_ANSWER_DELAY_MS = 20;

async function wait(milliseconds: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

// A GET /me answered after the save, with the profile as it was before.
async function answerLater(): Promise<Profile> {
  await wait(STALE_ANSWER_DELAY_MS);
  return aProfile();
}

afterEach(() => {
  jest.clearAllMocks();
});

describe('saveProfile', () => {
  it('saveProfile_nicknameOnly_sendsOnlyThePatch', async () => {
    request.mockResolvedValue(aProfile({ nickname: 'Pirate' }));

    const saved = await saveProfile({ nickname: 'Pirate' });

    expect(request.mock.calls).toEqual([['PATCH', '/me', { nickname: 'Pirate' }]]);
    expect(saved?.nickname).toBe('Pirate');
  });

  it('saveProfile_noChange_sendsNothing', async () => {
    const saved = await saveProfile({});

    expect(request).not.toHaveBeenCalled();
    expect(saved).toBeUndefined();
  });

  it('saveProfile_avatar_sendsTheFileAsMultipart', async () => {
    request.mockResolvedValue(aProfile());
    const avatar = new File(['png'], 'avatar.png', { type: 'image/png' });

    await saveProfile({ avatar });

    const [method, path, body] = request.mock.calls[0] ?? [];
    expect([method, path]).toEqual(['PUT', '/me/avatar']);
    expect((body as FormData).get('file')).toBe(avatar);
  });

  it('saveProfile_nicknameRefused_sendsNothingElse', async () => {
    request.mockRejectedValue(new Error('refused'));
    const avatar = new File(['png'], 'avatar.png', { type: 'image/png' });

    await expect(saveProfile({ nickname: 'Pris', avatar })).rejects.toThrow('refused');

    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe('saveProfileAndCache', () => {
  it('saveProfileAndCache_saved_cachesTheSavedProfile', async () => {
    const queryClient = new QueryClient();
    request.mockResolvedValue(aProfile({ nickname: 'Pirate' }));

    await saveProfileAndCache(queryClient, { nickname: 'Pirate' });

    expect(queryClient.getQueryData(profileQueryKey())).toEqual(aProfile({ nickname: 'Pirate' }));
  });

  it('saveProfileAndCache_laterRequestFails_keepsTheProfileSavedSoFar', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(profileQueryKey(), aProfile());
    request.mockResolvedValueOnce(aProfile({ nickname: 'Pirate' }));
    request.mockRejectedValueOnce(new Error('image refused'));
    const avatar = new File(['not an image'], 'avatar.png', { type: 'image/png' });

    await expect(
      saveProfileAndCache(queryClient, { nickname: 'Pirate', avatar }),
    ).rejects.toBeInstanceOf(PartialSaveError);

    expect(queryClient.getQueryData(profileQueryKey())).toEqual(aProfile({ nickname: 'Pirate' }));
  });

  it('saveProfileAndCache_consentSavedMeanwhile_keepsTheCachedConsents', async () => {
    const queryClient = new QueryClient();
    const withdrawn: Profile['consents'] = {
      geolocation: { granted: false, changedAt: '2026-03-15T10:00:00.000Z' },
      notificationsEmail: { granted: false, changedAt: null },
    };
    queryClient.setQueryData(profileQueryKey(), aProfile({ consents: withdrawn }));
    request.mockResolvedValue(aProfile({ nickname: 'Pirate' }));

    await saveProfileAndCache(queryClient, { nickname: 'Pirate' });

    expect(queryClient.getQueryData(profileQueryKey())).toEqual(
      aProfile({ nickname: 'Pirate', consents: withdrawn }),
    );
  });

  it('saveProfileAndCache_profileFetchInFlight_staleResultDoesNotOverwriteTheSavedProfile', async () => {
    const queryClient = new QueryClient();
    const staleFetch = queryClient.query({ queryKey: profileQueryKey(), queryFn: answerLater });
    request.mockResolvedValue(aProfile({ nickname: 'Pirate' }));

    await saveProfileAndCache(queryClient, { nickname: 'Pirate' });
    await Promise.allSettled([staleFetch, wait(STALE_ANSWER_DELAY_MS * 2)]);

    expect(queryClient.getQueryData(profileQueryKey())).toEqual(aProfile({ nickname: 'Pirate' }));
  });
});

describe('saveProfileAndCache: no answer (security review)', () => {
  const noAnswer = new ApiError({ status: 0, code: 'NETWORK_ERROR', title: 'Network error' });

  it('saveProfileAndCache_noAnswer_marksTheProfileToReadAgainAndThrows', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(profileQueryKey(), aProfile());
    request.mockRejectedValue(noAnswer);

    await expect(saveProfileAndCache(queryClient, { nickname: 'Pirate' })).rejects.toBe(noAnswer);

    expect(queryClient.getQueryState(profileQueryKey())?.isInvalidated).toBe(true);
  });

  it('saveProfileAndCache_avatarWithoutAnswerAfterNickname_cachesTheNicknameThenReadsAgain', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(profileQueryKey(), aProfile());
    request.mockResolvedValueOnce(aProfile({ nickname: 'Pirate' }));
    request.mockRejectedValueOnce(noAnswer);
    const avatar = new File(['png'], 'avatar.png', { type: 'image/png' });

    await expect(
      saveProfileAndCache(queryClient, { nickname: 'Pirate', avatar }),
    ).rejects.toBeInstanceOf(PartialSaveError);

    expect(queryClient.getQueryData(profileQueryKey())).toEqual(aProfile({ nickname: 'Pirate' }));
    expect(queryClient.getQueryState(profileQueryKey())?.isInvalidated).toBe(true);
  });

  it('saveProfileAndCache_answeredRefusal_keepsTheProfileValid', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(profileQueryKey(), aProfile());
    request.mockRejectedValue(
      new ApiError({ status: 409, code: 'NICKNAME_TAKEN', title: 'Conflit' }),
    );

    await expect(saveProfileAndCache(queryClient, { nickname: 'Pirate' })).rejects.toBeInstanceOf(
      ApiError,
    );

    expect(queryClient.getQueryState(profileQueryKey())?.isInvalidated).toBe(false);
  });
});

describe('saveConsentAndCache', () => {
  it('saveConsentAndCache_oneConsent_sendsOnlyItAndCachesTheProfile', async () => {
    const queryClient = new QueryClient();
    const stored = aProfile({
      consents: {
        geolocation: { granted: true, changedAt: '2026-03-14T10:00:00.000Z' },
        notificationsEmail: { granted: true, changedAt: '2026-03-15T10:00:00.000Z' },
      },
    });
    request.mockResolvedValue(stored);

    await saveConsentAndCache(queryClient, 'notificationsEmail', true);

    expect(request.mock.calls).toEqual([['PUT', '/me/consents', { notificationsEmail: true }]]);
    expect(queryClient.getQueryData(profileQueryKey())).toEqual(stored);
  });

  it('saveConsentAndCache_requestFails_marksTheProfileToReadAgainAndThrows', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(profileQueryKey(), aProfile());
    const failure = new ApiError({ status: 0, code: 'NETWORK_ERROR', title: 'Network error' });
    request.mockRejectedValue(failure);

    await expect(saveConsentAndCache(queryClient, 'geolocation', false)).rejects.toBe(failure);

    expect(queryClient.getQueryState(profileQueryKey())?.isInvalidated).toBe(true);
  });

  it('saveConsentAndCache_profileFetchInFlight_staleResultDoesNotOverwriteTheSavedChoice', async () => {
    const queryClient = new QueryClient();
    const staleFetch = queryClient.query({ queryKey: profileQueryKey(), queryFn: answerLater });
    const stored = aProfile({
      consents: {
        geolocation: { granted: false, changedAt: '2026-03-15T10:00:00.000Z' },
        notificationsEmail: { granted: false, changedAt: null },
      },
    });
    request.mockResolvedValue(stored);

    await saveConsentAndCache(queryClient, 'geolocation', false);
    await Promise.allSettled([staleFetch, wait(STALE_ANSWER_DELAY_MS * 2)]);

    expect(queryClient.getQueryData(profileQueryKey())).toEqual(stored);
  });
});

describe('saveProfile: partial save', () => {
  it('saveProfile_laterRequestFails_tellsWhichPartsAreSaved', async () => {
    request.mockResolvedValueOnce(aProfile({ nickname: 'Pirate' }));
    request.mockRejectedValueOnce(new Error('image refused'));
    const avatar = new File(['x'], 'avatar.png', { type: 'image/png' });

    await expect(saveProfile({ nickname: 'Pirate', avatar })).rejects.toMatchObject({
      name: 'PartialSaveError',
      saved: ['nickname'],
      reason: new Error('image refused'),
    });
  });
});

describe('profileQueryKey', () => {
  it('profileQueryKey_anotherUserSignsIn_changes', () => {
    startSession({
      accessToken: 'token-a',
      expiresIn: 900,
      user: { id: 'user-a', nickname: 'A', roles: [] },
    });
    const firstKey = profileQueryKey();

    startSession({
      accessToken: 'token-b',
      expiresIn: 900,
      user: { id: 'user-b', nickname: 'B', roles: [] },
    });

    expect(profileQueryKey()).not.toEqual(firstKey);
  });
});
