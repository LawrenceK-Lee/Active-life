// Active Life Pro: which features it covers and whether a user has it. Pure: pass `now` in.
// Access comes from entitlement rows (paid store subscription, or complimentary: granted by the
// owner or redeemed with an access code). See docs/MONETIZATION.md.

export type EntitlementSource = 'store' | 'comp' | 'code';

export interface EntitlementRow {
  source: string;
  starts_at: string;
  expires_at: string | null;
  revoked_at: string | null;
}

export interface ProStatus {
  active: boolean;
  /** How the current access was given; null without Pro. */
  source: EntitlementSource | null;
  /** End of the longest-running live entitlement; null when it doesn't end (or no Pro). */
  expiresAt: string | null;
}

/**
 * Features planned for Pro (docs/MONETIZATION.md). Nothing is locked while PAYWALL_ENABLED is
 * false; the server-side switch for the AI features is the PRO_REQUIRED_FOR_AI function secret.
 */
export const PRO_FEATURES = [
  'recipe_import',
  'meal_web_lookup',
  'week_planner',
  'partner_sharing',
  'advanced_insights',
] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];

export const PAYWALL_ENABLED = false;

function live(row: EntitlementRow, now: number): boolean {
  if (row.revoked_at !== null) return false;
  if (Date.parse(row.starts_at) > now) return false;
  return row.expires_at === null || Date.parse(row.expires_at) > now;
}

const SOURCE_RANK: Record<EntitlementSource, number> = { store: 3, comp: 2, code: 1 };

function isSource(s: string): s is EntitlementSource {
  return s === 'store' || s === 'comp' || s === 'code';
}

export function proStatus(rows: readonly EntitlementRow[], nowIso: string): ProStatus {
  const now = Date.parse(nowIso);
  const active = rows.filter((r) => isSource(r.source) && live(r, now));
  if (active.length === 0) return { active: false, source: null, expiresAt: null };
  const forever = active.filter((r) => r.expires_at === null);
  const pool = forever.length > 0 ? forever : active;
  // A paid subscription is reported over complimentary access, then the latest end date.
  const best = [...pool].sort(
    (a, b) =>
      SOURCE_RANK[b.source as EntitlementSource] - SOURCE_RANK[a.source as EntitlementSource] ||
      Date.parse(b.expires_at ?? '') - Date.parse(a.expires_at ?? ''),
  )[0];
  const latestEnd =
    forever.length > 0
      ? null
      : active.reduce<string | null>(
          (end, r) =>
            end === null || Date.parse(r.expires_at!) > Date.parse(end) ? r.expires_at : end,
          null,
        );
  return { active: true, source: best.source as EntitlementSource, expiresAt: latestEnd };
}

/** True when the feature is usable: always while the paywall is off, else with Pro. */
export function canUse(_feature: ProFeature, status: ProStatus, paywallEnabled = PAYWALL_ENABLED) {
  return !paywallEnabled || status.active;
}

/** Access codes as typed by a person: trimmed, spaces removed, upper-case. */
export function normaliseAccessCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function isAccessCodeShape(code: string): boolean {
  return /^[A-Z0-9-]{6,32}$/.test(code);
}
