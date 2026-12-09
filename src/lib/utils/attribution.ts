// First-touch attribution, ported from letterbox. The UTM tags land on a
// marketing page, but registration happens later on a clean URL, so the source
// is carried across that gap in a cookie.
export const ATTRIBUTION_COOKIE = "fz_src";
// 2026-12-09: 90 days, matching letterbox, covers a slow visit-to-signup path.
export const ATTRIBUTION_MAX_AGE = 60 * 60 * 24 * 90;

export type Attribution = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrer: string | null;
  landingPath: string | null;
};

const EMPTY: Attribution = {
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  referrer: null,
  landingPath: null,
};

// Long values are almost always tracking noise, and the cookie must stay well
// inside the 4KB header budget.
const MAX_LEN = 200;

function clean(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, MAX_LEN);

  return trimmed === "" ? null : trimmed;
}

// Only the host: a full referring URL carries paths and queries that are none
// of our business.
function referrerHost(referer: string | null, selfHost: string): string | null {
  if (!referer) return null;

  try {
    const { hostname } = new URL(referer);

    return hostname === selfHost ? null : hostname;
  } catch {
    return null;
  }
}

export function attributionFromRequest(
  url: URL,
  referer: string | null
): Attribution | null {
  const utmSource = clean(url.searchParams.get("utm_source"));
  const utmMedium = clean(url.searchParams.get("utm_medium"));
  const utmCampaign = clean(url.searchParams.get("utm_campaign"));
  const referrer = referrerHost(referer, url.hostname);

  // A direct untagged visit would otherwise write an empty cookie and lock out
  // a later tagged arrival.
  if (!utmSource && !utmMedium && !utmCampaign && !referrer) return null;

  return {
    utmSource,
    utmMedium,
    utmCampaign,
    referrer,
    landingPath: clean(url.pathname),
  };
}

const COOKIE_KEYS: Record<keyof Attribution, string> = {
  utmSource: "utm_source",
  utmMedium: "utm_medium",
  utmCampaign: "utm_campaign",
  referrer: "referrer",
  landingPath: "landing_path",
};

export function serializeAttribution(attribution: Attribution): string {
  const params = new URLSearchParams();

  for (const [field, key] of Object.entries(COOKIE_KEYS)) {
    const value = attribution[field as keyof Attribution];
    if (value) params.set(key, value);
  }

  return params.toString();
}

export function parseAttribution(cookie: string | undefined): Attribution {
  if (!cookie) return EMPTY;

  const params = new URLSearchParams(cookie);
  const attribution = { ...EMPTY };

  for (const [field, key] of Object.entries(COOKIE_KEYS)) {
    attribution[field as keyof Attribution] = clean(params.get(key));
  }

  return attribution;
}

export function hasAttribution(attribution: Attribution): boolean {
  return Object.values(attribution).some(Boolean);
}
