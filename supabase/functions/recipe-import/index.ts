// recipe-import: a recipe from a web link or a photo (docs/SPEC.md §7a).
//
//   POST { action: 'url', url }                       → ImportedRecipe
//   POST { action: 'photo', image (base64), mediaType } → ImportedRecipe (needs an AI key; the
//   app reads photos on the device instead and no longer calls this)
//
// Links: the page's schema.org/Recipe JSON-LD first (no AI, free); if the page has none, Claude
// reads the page text. Photos: Claude reads the image. Nutrition is returned only when the source
// prints it; the app fills the gaps from the food databases by linking each ingredient.
// Secrets: ANTHROPIC_API_KEY (AI paths only). Optional PRO_REQUIRED_FOR_AI=true gates the AI paths.

import { AiUnavailableError, recipeFromPageText, recipeFromPhoto } from '../_shared/deno/claude.ts';
import { CORS_HEADERS, json, readJson, requirePro, requireUser } from '../_shared/deno/http.ts';
import { htmlToText, ogImage, recipeFromHtml } from '../_shared/recipes/jsonld.ts';
import { checkImportUrl, parseImportRequest } from '../_shared/recipes/validate.ts';

const NO_RECIPE_ON_PAGE =
  'No recipe found on that page. If you have it in print, photograph it instead.';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const MAX_HTML_BYTES = 3_000_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; ActiveLifeRecipeImport/1.0)';

class ImportError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** GET with manual redirects, so every hop passes checkImportUrl; body capped at MAX_HTML_BYTES. */
async function fetchPage(start: string): Promise<{ html: string; finalUrl: string }> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await fetch(url, {
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      const location = res.headers.get('location');
      if (!location) throw new ImportError(502, 'That page redirected nowhere.');
      const next = checkImportUrl(new URL(location, url).toString());
      if (!next.ok) throw new ImportError(400, next.error);
      url = next.value.toString();
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new ImportError(502, `That page answered with an error (${res.status}).`);
    }
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('html')) {
      await res.body?.cancel();
      throw new ImportError(400, 'That link isn’t a web page.');
    }
    const reader = res.body?.getReader();
    if (!reader) throw new ImportError(502, 'That page was empty.');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_HTML_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
    return { html: new TextDecoder().decode(bytes), finalUrl: url };
  }
  throw new ImportError(502, 'That page redirected too many times.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const user = await requireUser(req);
  if ('response' in user) return user.response;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const parsed = parseImportRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const request = parsed.value;

  try {
    if (request.action === 'url') {
      const { html, finalUrl } = await fetchPage(request.url);
      const structured = recipeFromHtml(html, finalUrl);
      if (structured) return json(structured);
      const gate = await requirePro(user.jwt);
      if (gate) return gate;
      const text = htmlToText(html);
      if (text.length < 80) return json({ error: NO_RECIPE_ON_PAGE }, 404);
      try {
        const recipe = await recipeFromPageText(text, finalUrl, ogImage(html, finalUrl));
        return recipe ? json(recipe) : json({ error: NO_RECIPE_ON_PAGE }, 404);
      } catch (e) {
        // No AI key on this server: the page simply has no recipe we can read.
        if (e instanceof AiUnavailableError) return json({ error: NO_RECIPE_ON_PAGE }, 404);
        throw e;
      }
    }
    const gate = await requirePro(user.jwt);
    if (gate) return gate;
    const recipe = await recipeFromPhoto(request.image, request.mediaType);
    return recipe ? json(recipe) : json({ error: 'No recipe found in that photo.' }, 404);
  } catch (e) {
    if (e instanceof ImportError) return json({ error: e.message }, e.status);
    if (e instanceof AiUnavailableError) return json({ error: e.message }, 503);
    if (e instanceof DOMException && e.name === 'TimeoutError') {
      return json({ error: 'That page took too long to load.' }, 504);
    }
    console.error('recipe-import:', e);
    return json({ error: 'Import failed, try again.' }, 500);
  }
});
