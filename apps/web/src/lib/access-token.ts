/*
The access token lives in memory only (never in localStorage), as long as the authentication
tickets have not decided otherwise.
*/
const session: { accessToken: string | null } = { accessToken: null };

export function getAccessToken(): string | null {
  return session.accessToken;
}

export function setAccessToken(accessToken: string | null): void {
  session.accessToken = accessToken;
}
