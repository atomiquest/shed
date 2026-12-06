// GET /api/info?m=<Solana mint>
// Not called by the page since 3 Dec 2026 (design edit 6, "a lighter card": the card's "CoinGecko's checks" block went);
// kept as a read-only way to look up what CoinGecko says about one token, as the data-analyst does when checking a run.
// CoinGecko's own signals about one token: GT Score (GeckoTerminal's trust score), whether a mint
// or freeze authority is still set, and the holder count with the top 10 holders' share of the supply. They are
// CoinGecko's fields, shown as CoinGecko's; SHED never uses them to judge "still trading" or to drop a launch. (The
// warning signs on tokens still trading are read by the data job, not here, and are labelled as SHED's reading.) Runs on the server (Vercel), so the CoinGecko key never reaches the browser.
//
// Source: /onchain/networks/solana/tokens/{mint}/info (docs, read 3 Dec 2026). One token per call, no batch form;
// CoinGecko refreshes it about every 60 seconds. Only these fields are passed on:
// - gt_score (number, 0 to 100) and gt_score_details (pool, transaction, creation, info, holders; each 0 to 100).
//   How the parts combine is not documented (a changelog example has a score of 92.7 with four parts at 0), so the
//   parts are passed on as CoinGecko gives them and never summed or weighted here.
// - mint_authority, freeze_authority: documented as "string, nullable" ("Mint authority status"); the docs' examples
//   show only "no" and null. Passed on as 'no' (none set), 'yes' (one is set: "yes" or an address) or null (CoinGecko
//   doesn't say). Any other value becomes null and is logged once per instance, so we learn what else it sends.
// - holders.count and holders.distribution_percentage.top_10 (Beta in CoinGecko's docs; "based on total supply and
//   includes all wallet types"), with holders.last_updated as the holders' own time. The card shows the count only:
//   the top-10 share counts bonding-curve and pool accounts as holders, so on a launchpad token it would mislead.
// Left out: is_honeypot (CoinGecko's honeypot check is not supported for Solana), launchpad_details (tokens/multi
// already gives it), developer fields, socials and descriptions (unvetted unless GT Verified).
//
// The data job reads the same endpoint itself, once a run for each token still trading, for SHED's warning signs
// (WARN in scripts/fetch-snapshot.mjs); those are SHED's labels and never go through this function. Since 6 Dec the
// sign authority reads the token's mint account on Solana instead (lib/onchain-mint.js: mint and freeze authority and
// the Token-2022 extensions CoinGecko's fields don't cover), and uses CoinGecko's two fields only where that read
// fails. This function still passes on CoinGecko's fields, as CoinGecko's, so a run can be compared with them; it
// makes no Solana call (the page doesn't call it, and a function that reads Solana would need SOLANA_RPC_URL here).
// Cost: this function is fetched only when a visitor opens a token card. Vercel's edge cache keeps each token's
// reply 10 minutes (then serves it stale for up to an hour while one call refreshes it), and this instance keeps it 10
// minutes too, so each token costs at most about one CoinGecko call per 10 minutes per edge region, whatever the
// number of visitors: about 30,000 calls a month at 1,000 card opens a day, of the plan's 500,000. Failures and
// tokens CoinGecko doesn't know (404) are cached 5 minutes at the edge, failures not at all.
// Only a valid Solana address (base58, 32 to 44 characters) and no other query parameter is accepted, so a request
// can't reach any other CoinGecko path or bust the cache with extra parameters.

const CG = 'https://pro-api.coingecko.com/api/v3';
const TIMEOUT_MS = 8000, KEEP_MS = 10 * 60e3, KEEP_MAX = 2000;
const cache = new Map(); // mint -> { at, body }, lives as long as the server instance
const seen = new Set();  // unrecognised authority values already logged

const isAddr = a => typeof a === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
// a number in 0..100, rounded to 0.1, or null
const score = v => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 10) / 10 : null; };
// an ISO time, or null
const iso = v => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? new Date(t).toISOString() : null; };

// CoinGecko's authority status as 'no', 'yes' or null (unknown).
function authority(v, field) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (s === 'no' || s === 'false' || s === 'none') return 'no';
  if (s === 'yes' || s === 'true' || isAddr(String(v).trim())) return 'yes';
  const k = `${field}:${s.slice(0, 40)}`;
  if (!seen.has(k) && seen.size < 50) { seen.add(k); console.warn(`info: unrecognised ${field} value`, JSON.stringify(s.slice(0, 40).replace(/[^\x20-\x7e]/g, '?'))); }
  return null;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // a good reply is cached 10 minutes, an unknown token 5; failures are not, so the next card open tries again
  res.setHeader('Cache-Control', status === 200 ? 'public, s-maxage=600, stale-while-revalidate=3600' : status === 404 ? 'public, s-maxage=300' : 'no-store');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(res, 405, { error: 'GET only' }); }
  const q = req.query || {};
  const mint = typeof q.m === 'string' ? q.m.trim() : '';
  if (!isAddr(mint) || Object.keys(q).some(k => k !== 'm')) return send(res, 400, { error: "That doesn't look like a Solana token address." });
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return send(res, 500, { error: 'The server has no CoinGecko key set up yet.' });

  const hit = cache.get(mint);
  if (hit && Date.now() - hit.at < KEEP_MS) return send(res, 200, hit.body);

  let r;
  try {
    r = await fetch(`${CG}/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`, {
      headers: { 'x-cg-pro-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const slow = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    console.error('info: CoinGecko call failed:', slow ? 'timeout' : String(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 200));
    return send(res, 502, { error: slow ? 'CoinGecko took too long to answer. Try again in a minute.' : "Couldn't reach CoinGecko. Try again in a minute." });
  }
  if (r.status === 404) return send(res, 404, { error: 'CoinGecko has no info for this token.' });
  if (!r.ok) {
    console.error('info: CoinGecko answered', r.status); // status only, never the body or the URL
    return send(res, 502, { error: "Couldn't read CoinGecko's info for this token. Try again in a minute." });
  }
  let a;
  try { a = (await r.json())?.data?.attributes; } catch { a = null; }
  if (!a || typeof a !== 'object') {
    console.error('info: CoinGecko reply had no attributes');
    return send(res, 502, { error: "Couldn't read CoinGecko's info for this token. Try again in a minute." });
  }

  const det = a.gt_score_details && typeof a.gt_score_details === 'object' ? a.gt_score_details : null;
  const parts = det ? Object.fromEntries(['pool', 'transaction', 'creation', 'info', 'holders'].map(k => [k, score(det[k])]).filter(([, v]) => v !== null)) : {};
  const h = a.holders && typeof a.holders === 'object' ? a.holders : null;
  const rc = h?.count, count = (typeof rc === 'number' || (typeof rc === 'string' && /^\d+$/.test(rc))) && Number.isSafeInteger(+rc) && +rc >= 0 ? +rc : null;
  const body = {
    mint,
    gt_score: score(a.gt_score),
    gt_score_details: Object.keys(parts).length ? parts : null,
    mint_authority: authority(a.mint_authority, 'mint_authority'),
    freeze_authority: authority(a.freeze_authority, 'freeze_authority'),
    // percent of total supply held by the 10 largest holders, any wallet type (CoinGecko's Beta holder data)
    holders: count === null ? null : { count, top10_pct: score(h.distribution_percentage?.top_10), as_of: iso(h.last_updated) },
    as_of: new Date().toISOString(), // when SHED read it from CoinGecko
  };
  if (cache.size >= KEEP_MAX) cache.delete(cache.keys().next().value);
  cache.set(mint, { at: Date.now(), body });
  send(res, 200, body);
}
