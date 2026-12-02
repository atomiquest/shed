// GET /api/logo?u=<image URL>
// A same-origin copy of a token's logo, so the token card can draw it and still be saved or copied as a picture
// (both logo hosts refuse cross-origin loading, and a logo drawn straight from them blocks the canvas export).
// Fetches only https URLs on CoinGecko's and GeckoTerminal's image hosts, follows redirects only to those hosts, and
// passes on only PNG, JPEG, WebP or GIF (told by the file's first bytes, never SVG), at most 2 MB. Vercel's edge
// cache keeps each logo a day, so a slow first load from the image host happens once.

const HOSTS = new Set(['assets.geckoterminal.com', 'coin-images.coingecko.com', 'assets.coingecko.com']);
const MAX_BYTES = 2 * 1024 * 1024, MAX_REDIRECTS = 3, TIMEOUT_MS = 8000;

// a URL we may fetch: https on one of HOSTS, default port, no user name or password
function allowed(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname) || u.port || u.username || u.password) return null;
  return u;
}

// the image type from the file's first bytes; null for anything else (SVG, HTML, ...)
function sniff(b) {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length >= 6 && /^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return 'image/gif';
  return null;
}

function fail(res, status, error) {
  // failures are never cached, so a logo that was slow or missing once can load next time
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify({ error }));
}

// A logo the image host couldn't give us (missing, too slow, too big, not an image): a 1 x 1 transparent GIF with
// status 200, so the browser logs no error and the card shows its plain scale. The reason is in X-Logo-Error, and
// nothing is cached, so the next card tries again.
const BLANK = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
function noLogo(res, status, error) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Content-Length', String(BLANK.length));
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Logo-Error', `${status} ${error}`);
  res.end(BLANK);
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return fail(res, 405, 'GET only'); }
  let url = allowed(String(req.query?.u || ''));
  if (!url) return fail(res, 400, 'Only https logos from CoinGecko or GeckoTerminal');

  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    let r;
    for (let hop = 0; ; hop++) {
      r = await fetch(url, { redirect: 'manual', signal: ctl.signal, headers: { Accept: 'image/png,image/jpeg,image/webp,image/gif' } });
      if (r.status < 300 || r.status >= 400) break;
      const next = allowed(new URL(r.headers.get('location') || '', url).href);
      if (!next || hop >= MAX_REDIRECTS) return noLogo(res, 502, 'The logo moved somewhere we do not fetch from');
      url = next;
    }
    if (!r.ok) return noLogo(res, r.status === 404 ? 404 : 502, `The image host answered ${r.status}`);
    if (+r.headers.get('content-length') > MAX_BYTES) return noLogo(res, 413, 'The logo is over 2 MB');

    // read at most MAX_BYTES
    const parts = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > MAX_BYTES) { ctl.abort(); return noLogo(res, 413, 'The logo is over 2 MB'); }
      parts.push(chunk);
    }
    const body = Buffer.concat(parts.map(c => Buffer.from(c)));
    const type = sniff(body);
    if (!type) return noLogo(res, 415, 'Not a PNG, JPEG, WebP or GIF image');

    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Length', String(body.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    noLogo(res, 504, e?.name === 'AbortError' ? 'The image host took too long' : 'Could not fetch the logo');
  } finally {
    clearTimeout(timer);
  }
}
