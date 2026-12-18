/*
A flag, not a secret: « this browser holds a session ». It only lets a page load skip the refresh call of a
visitor who never signed in (no blank wait, no 401 on every visit). The session itself stays in the httpOnly
cookie. Storage can be unavailable (private mode, blocked): then the flag is simply never set.
*/
const HINT_KEY = 'lootopia.session';

export function markSessionHint(): void {
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch {
    // Storage unavailable: the refresh is attempted only after an API call answers 401.
  }
}

export function clearSessionHint(): void {
  try {
    localStorage.removeItem(HINT_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) !== null;
  } catch {
    return false;
  }
}
