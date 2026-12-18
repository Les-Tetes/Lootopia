/*
The session restore failed for a reason that says nothing about the session (network, 5xx, 429): the screens
show the visitor state, so the user is told and can retry. Its own module: the restore (session-refresh.ts) sets
it, and a session started meanwhile (login, sign-up, renewal) clears it (auth-session.ts).
*/
const restoreFailure: { failed: boolean; listeners: Set<() => void> } = {
  failed: false,
  listeners: new Set(),
};

export function setRestoreFailed(isFailed: boolean): void {
  if (restoreFailure.failed === isFailed) {
    return;
  }
  restoreFailure.failed = isFailed;
  for (const listener of restoreFailure.listeners) {
    listener();
  }
}

export function subscribeRestoreFailed(listener: () => void): () => void {
  restoreFailure.listeners.add(listener);
  return () => {
    restoreFailure.listeners.delete(listener);
  };
}

export function isRestoreFailed(): boolean {
  return restoreFailure.failed;
}
