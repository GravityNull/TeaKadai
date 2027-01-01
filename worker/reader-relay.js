/* ================================================================
   TeaKadai – reader relay (Cloudflare Worker)
   ----------------------------------------------------------------
   Fetches a news article's HTML for the in-app reader view, because
   browsers won't let news.gravitynull.in read another site's page.
   Extraction and ad-stripping happen in the browser (reader/reader.js).

   GET /?url=<https article url>
     200  text/plain  article HTML   (header X-Final-URL = URL after redirects)
     4xx/5xx  JSON {error}           (the app then offers "Open original")

   Guard rails, so this can't be used as an open proxy:
   - only browsers on ALLOWED_ORIGINS get a response (CORS + Origin check)
   - only http(s) URLs on normal ports with a domain name (no IP literals,
     no localhost), checked again on every redirect hop
   - HTML only, max 3 MB, 10 s timeout, no cookies either way
   - served as text/plain + sandbox CSP so it can never render as a page
   - nothing is cached or stored
   ================================================================ */

const DEFAULT_ORIGINS = 'https://news.gravitynull.in,https://gravitynull.in,https://www.gravitynull.in';
const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 10000;
const MAX_REDIRECTS = 5;
const USER_AGENT = 'Mozilla/5.0 (compatible; TeaKadaiReader/1.0; +https://news.gravitynull.in)';

export default {
  async fetch(request, env) {
    const allowed = String((env && env.ALLOWED_ORIGINS) || DEFAULT_ORIGINS)
      .split(',').map(s => s.trim()).filter(Boolean);
    const origin = request.headers.get('Origin') || '';
    const cors = allowed.includes(origin)
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Expose-Headers': 'X-Final-URL', 'Vary': 'Origin' }
      : null;

    if (request.method === 'OPTIONS') {
      if (!cors) return json(403, 'origin not allowed');
      return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
    }
    if (!cors) return json(403, 'origin not allowed');
    if (request.method !== 'GET') return json(405, 'method not allowed', cors);

    let target = checkUrl(new URL(request.url).searchParams.get('url'));
    if (!target) return json(400, 'invalid url', cors);

    try {
      const signal = AbortSignal.timeout(TIMEOUT_MS);
      let res;
      for (let hop = 0; ; hop++) {
        res = await fetch(target.href, {
          method: 'GET',
          redirect: 'manual',
          signal,
          headers: {
            'User-Agent': USER_AGENT,
            'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
            'Accept-Language': 'ta,en-IN;q=0.9,en;q=0.8',
          },
        });
        if (res.status < 300 || res.status > 399) break;
        const loc = res.headers.get('Location');
        if (!loc || hop >= MAX_REDIRECTS) return json(502, 'too many redirects', cors);
        target = checkUrl(new URL(loc, target).href);
        if (!target) return json(400, 'redirected to a blocked url', cors);
      }

      if (!res.ok) return json(502, 'upstream ' + res.status, cors);
      const type = (res.headers.get('Content-Type') || '').toLowerCase();
      if (type && !type.includes('html')) return json(415, 'not an html page', cors);

      const html = await readCapped(res, MAX_BYTES);
      if (html === null) return json(413, 'page too large', cors);

      return new Response(html, {
        status: 200,
        headers: {
          ...cors,
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Cache-Control': 'private, no-store',
          'X-Final-URL': target.href,
        },
      });
    } catch (err) {
      const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
      return json(timedOut ? 504 : 502, timedOut ? 'upstream timeout' : 'fetch failed', cors);
    }
  },
};

/* A URL we are willing to fetch, or null */
export function checkUrl(raw) {
  let u;
  try { u = new URL(String(raw || '')); } catch (e) { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.')) return null;                                   // localhost, intranet names
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return null;         // IPv4 / IPv6 literals
  if (/\.(local|localhost|internal|lan|home|arpa)$/.test(host)) return null;
  u.hash = '';
  return u;
}

/* Read the body as UTF-8 text, giving up (null) past maxBytes */
async function readCapped(res, maxBytes) {
  const len = Number(res.headers.get('Content-Length') || 0);
  if (len > maxBytes) return null;
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { try { await reader.cancel(); } catch (e) {} return null; }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return decode(buf, res.headers.get('Content-Type'));
}

/* Honour a declared charset (header or <meta>), defaulting to UTF-8 */
function decode(buf, contentType) {
  let cs = /charset=["']?([\w-]+)/i.exec(contentType || '');
  if (!cs) cs = /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(buf.subarray(0, 4096)));
  try { return new TextDecoder(cs ? cs[1] : 'utf-8').decode(buf); }
  catch (e) { return new TextDecoder('utf-8').decode(buf); }
}

function json(status, error, cors) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { ...(cors || {}), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
