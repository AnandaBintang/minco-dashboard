export const maxFailedSignIns = 5;
export const signInWindowMs = 15 * 60 * 1000;

/**
 * Slows password guessing: each account gets a few attempts per window. An
 * attempt is counted before the password is checked, so parallel guesses cannot
 * slip past the limit.
 *
 * ponytail: in memory and per account, so a restart resets it and someone who
 * knows an email can lock it for a window; add per-IP limits at the proxy if the
 * dashboard is exposed beyond the team.
 */
export function createLimiter() {
  const attempts = new Map<string, { count: number; ends: number }>();
  return {
    /** Counts one sign-in attempt and reports whether it is allowed. */
    attempt(account: string, now = Date.now()): boolean {
      for (const [key, window] of attempts) if (now > window.ends) attempts.delete(key);
      const window = attempts.get(account) ?? { count: 0, ends: now + signInWindowMs };
      attempts.set(account, window);
      if (window.count >= maxFailedSignIns) return false;
      window.count++;
      return true;
    },
    /** Clears an account after a successful sign in. */
    forget(account: string): void {
      attempts.delete(account);
    },
  };
}
