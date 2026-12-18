const HOUR_MS = 60 * 60 * 1000;

// Writes per user and per hour: far above a real use (a few changes), low enough that one account cannot
// keep the image decode queue busy or fill its consent history (kept for the life of the account).
export const PROFILE_WRITE_LIMITS = {
  nickname: { name: 'nickname', limit: 10, windowMs: HOUR_MS },
  avatar: { name: 'avatar', limit: 10, windowMs: HOUR_MS },
  consents: { name: 'consents', limit: 30, windowMs: HOUR_MS },
} as const;
