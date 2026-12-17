// Request validation and URL safety for the recipe-import Edge Function (pure, unit-tested).

export const MAX_URL_LENGTH = 2048;
/** Base64 of a ~3.7 MB photo. The app resizes before sending, so real photos are far smaller. */
export const MAX_IMAGE_BASE64 = 5_000_000;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export type ImportRequest =
  { action: 'url'; url: string } | { action: 'photo'; image: string; mediaType: ImageType };

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const BLOCKED_HOST_SUFFIXES = [
  '.local',
  '.localhost',
  '.internal',
  '.lan',
  '.home',
  '.corp',
  '.intranet',
];

/**
 * Only public http(s) pages on default ports, by host name. IP literals, localhost and
 * private-network names are refused so the function can't be pointed at internal services.
 * The function re-checks every redirect hop with this too.
 */
export function checkImportUrl(raw: string): ParseResult<URL> {
  if (raw.length > MAX_URL_LENGTH) return { ok: false, error: 'That link is too long.' };
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: 'That doesn’t look like a web address.' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: 'Only http and https links can be imported.' };
  }
  if (url.username || url.password)
    return { ok: false, error: 'Links with a login can’t be imported.' };
  if (url.port && url.port !== '80' && url.port !== '443') {
    return { ok: false, error: 'Links with a custom port can’t be imported.' };
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  const isIpv6 = host.startsWith('[') || host.includes(':');
  if (
    !host.includes('.') ||
    isIpv4 ||
    isIpv6 ||
    host === 'localhost' ||
    BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))
  ) {
    return { ok: false, error: 'That address can’t be imported.' };
  }
  url.hash = '';
  return { ok: true, value: url };
}

/** `{ action: 'url', url }` or `{ action: 'photo', image (base64), mediaType }`. */
export function parseImportRequest(body: unknown): ParseResult<ImportRequest> {
  if (!isRecord(body)) return { ok: false, error: 'Body must be a JSON object.' };
  if (body.action === 'url') {
    if (typeof body.url !== 'string' || body.url.trim() === '') {
      return { ok: false, error: 'Paste a recipe link.' };
    }
    const checked = checkImportUrl(body.url);
    if (!checked.ok) return checked;
    return { ok: true, value: { action: 'url', url: checked.value.toString() } };
  }
  if (body.action === 'photo') {
    if (typeof body.image !== 'string' || body.image.length === 0) {
      return { ok: false, error: '`image` must be a base64 string.' };
    }
    const image = body.image.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (image.length > MAX_IMAGE_BASE64) {
      return { ok: false, error: 'That photo is too large. Try a smaller one.' };
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image))
      return { ok: false, error: '`image` is not valid base64.' };
    const mediaType =
      typeof body.mediaType === 'string' ? body.mediaType.toLowerCase() : 'image/jpeg';
    const normalised = mediaType === 'image/jpg' ? 'image/jpeg' : mediaType;
    if (!(IMAGE_TYPES as readonly string[]).includes(normalised)) {
      return { ok: false, error: 'Use a JPEG, PNG, WebP or GIF photo.' };
    }
    return { ok: true, value: { action: 'photo', image, mediaType: normalised as ImageType } };
  }
  return { ok: false, error: '`action` must be "url" or "photo".' };
}
