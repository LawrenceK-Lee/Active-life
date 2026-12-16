// Password policy for new accounts (single source of truth for the sign-up checklist).
// Keep in step with supabase/config.jsonc (minimum_password_length, password_requirements).

export interface PasswordRule {
  id: 'length' | 'lower' | 'upper' | 'digit';
  label: string;
  test: (pw: string) => boolean;
}

export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: `At least ${MIN_PASSWORD_LENGTH} characters`,
    test: (pw) => pw.length >= MIN_PASSWORD_LENGTH,
  },
  { id: 'lower', label: 'A lowercase letter', test: (pw) => /[a-z]/.test(pw) },
  { id: 'upper', label: 'An uppercase letter', test: (pw) => /[A-Z]/.test(pw) },
  { id: 'digit', label: 'A number', test: (pw) => /[0-9]/.test(pw) },
];

export interface PasswordRuleResult {
  id: PasswordRule['id'];
  label: string;
  met: boolean;
}

export interface PasswordCheck {
  rules: PasswordRuleResult[];
  ok: boolean;
}

export function checkPassword(pw: string): PasswordCheck {
  const rules = PASSWORD_RULES.map((r) => ({ id: r.id, label: r.label, met: r.test(pw) }));
  return { rules, ok: rules.every((r) => r.met) };
}

// ---------------------------------------------------------------------------
// Server-side weak-password errors (Supabase `weak_password`) → plain English.
// ---------------------------------------------------------------------------

export const WEAK_PASSWORD_FALLBACK =
  "That password isn't strong enough. Try a longer one with a mix of letters and numbers.";

// Characters Supabase lists when the "symbols" requirement is on.
const SYMBOL_IN_LIST = /[!@#$%^&*()_+=[\]{};'\\:"|<>?/`~]/;

/** Maps a Supabase weak-password error (message + optional `reasons`) to a friendly message. */
export function weakPasswordMessage(message: string, reasons?: readonly string[] | null): string {
  const m = message.toLowerCase();
  const found = new Set(reasons ?? []);
  if (found.size === 0) {
    if (/at least \d+ characters/.test(m)) found.add('length');
    if (m.includes('character of each')) found.add('characters');
    if (m.includes('pwned') || m.includes('breach') || m.includes('leaked')) found.add('pwned');
  }

  const parts: string[] = [];
  if (found.has('length')) {
    const n = /at least (\d+) characters/.exec(m)?.[1] ?? String(MIN_PASSWORD_LENGTH);
    parts.push(`Password must be at least ${n} characters.`);
  }
  if (found.has('characters')) {
    // Only look at the list after "each:" so the sentence's own punctuation doesn't count.
    const list = message.split(/each:/i)[1] ?? '';
    parts.push(
      SYMBOL_IN_LIST.test(list)
        ? 'Password needs a lowercase letter, an uppercase letter, a number and a symbol.'
        : 'Password needs a lowercase letter, an uppercase letter and a number.',
    );
  }
  if (found.has('pwned')) {
    parts.push('This password has appeared in a data breach. Please choose a different one.');
  }
  return parts.length > 0 ? parts.join(' ') : WEAK_PASSWORD_FALLBACK;
}
