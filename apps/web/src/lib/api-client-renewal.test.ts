/**
@jest-environment node
*/
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createApiClient } from './api-client';
import { ApiError } from './api-error';

// Renewal of the session on a 401 (RG-17): once, then the call is sent again with the new token.
const fetchMock = jest.spyOn(globalThis, 'fetch');

function unauthorized(): Response {
  return Response.json(
    { status: 401, title: 'Unauthorized', code: 'UNAUTHENTICATED' },
    {
      status: 401,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  );
}

// A client whose token changes when the session is renewed; `renewed` tells what the renewal resolves.
function renewingClient(isRenewed: boolean): {
  client: ReturnType<typeof createApiClient>;
  renewSession: ReturnType<typeof jest.fn<() => Promise<boolean>>>;
} {
  const token = { value: 'expired-token' };
  const canReplay = jest.fn(async () => {
    token.value = 'new-token';
    await Promise.resolve();
    return isRenewed;
  });
  const client = createApiClient({
    baseUrl: '/api/v1',
    getAccessToken: () => token.value,
    renewSession: canReplay,
  });
  return { client, renewSession: canReplay };
}

async function canAlwaysReplay(): Promise<boolean> {
  await Promise.resolve();
  return true;
}

function clientReportingLoss(): {
  client: ReturnType<typeof createApiClient>;
  onSessionLost: ReturnType<typeof jest.fn<() => void>>;
} {
  const onSessionLost = jest.fn<() => void>();
  const client = createApiClient({
    baseUrl: '/api/v1',
    getAccessToken: () => 'token',
    renewSession: canAlwaysReplay,
    onSessionLost,
  });
  return { client, onSessionLost };
}

function authorizationOfCall(index: number): string | null {
  return new Headers(fetchMock.mock.calls.at(index)?.[1]?.headers).get('Authorization');
}

beforeEach(() => {
  fetchMock.mockReset();
});

afterAll(() => {
  fetchMock.mockRestore();
});

describe('apiClient: renewal of the session on a 401', () => {
  it('request_401ThenRenewed_replaysOnceWithTheNewToken', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(Response.json({ id: 1 }));
    const { client, renewSession } = renewingClient(true);

    const actual = await client.request('POST', '/hunts/1/join', { code: 'X' });

    expect(actual).toEqual({ id: 1 });
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authorizationOfCall(0)).toBe('Bearer expired-token');
    expect(authorizationOfCall(1)).toBe('Bearer new-token');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe('{"code":"X"}');
  });

  it('request_replayAnswers401Again_throwsWithoutASecondRenewal', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(unauthorized());
    const { client, renewSession } = renewingClient(true);

    const actual = client.request('GET', '/me');

    await expect(actual).rejects.toMatchObject({ status: 401 });
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('request_renewalRefused_throwsTheOriginal401WithoutReplay', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized());
    const { client } = renewingClient(false);

    const actual = client.request('GET', '/me');

    await expect(actual).rejects.toBeInstanceOf(ApiError);
    await expect(actual).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('request_401OfAnAuthRoute_isNotRenewed', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized());
    const { client, renewSession } = renewingClient(true);

    await expect(client.request('POST', '/auth/login', {})).rejects.toMatchObject({ status: 401 });
    expect(renewSession).not.toHaveBeenCalled();
  });

  it('request_403_isNotRenewed', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    const { client, renewSession } = renewingClient(true);

    await expect(client.request('GET', '/admin/users')).rejects.toMatchObject({ status: 403 });
    expect(renewSession).not.toHaveBeenCalled();
  });

  it('requestBlob_401ThenRenewed_replaysWithTheNewToken', async () => {
    fetchMock
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(new Response(new Blob(['image'])));
    const { client } = renewingClient(true);

    const actual = await client.requestBlob('/files/1');

    expect(await actual.text()).toBe('image');
    expect(authorizationOfCall(1)).toBe('Bearer new-token');
  });

  it('request_withoutRenewSession_throwsThe401', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized());
    const client = createApiClient({ baseUrl: '/api/v1', getAccessToken: () => 'token' });

    await expect(client.request('GET', '/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('apiClient: session closed between the renewal and the replay', () => {
  it('request_replayAnswers401Again_reportsTheLostSession', async () => {
    fetchMock.mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(unauthorized());
    const { client, onSessionLost } = clientReportingLoss();

    await expect(client.request('GET', '/me')).rejects.toMatchObject({ status: 401 });
    expect(onSessionLost).toHaveBeenCalledTimes(1);
  });

  it('request_replayAnswers500_doesNotReportALostSession', async () => {
    fetchMock
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    const { client, onSessionLost } = clientReportingLoss();

    await expect(client.request('GET', '/me')).rejects.toMatchObject({ status: 500 });
    expect(onSessionLost).not.toHaveBeenCalled();
  });
});
