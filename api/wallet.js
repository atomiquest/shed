// GET /api/wallet?address=<solana address>
// Finds the launchpad tokens a wallet holds or held, and whether each is still trading.
// Runs on the server (Vercel), so the CoinGecko key never reaches the browser.

const CG = 'https://pro-api.coingecko.com/api/v3';
const RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
// CoinGecko DEX ids. Bonk.fun ('letsbonk-fun') and StonkFun ('stonkfun') have their own ids; 'raydium-launchlab'
// holds the other LaunchLab pools (docs/research/launchpads.md).
const LAUNCHPADS = ['pump-fun', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab', 'meteora-dbc', 'boop-fun'];
// Vanity mint suffixes. tokens/multi's top_pools does not list a graduated token's launch pool (0 of 26 checked,
// data/coverage.json), so a graduated token is recognised only by its suffix; others are missed.
const SUFFIX = [['pump', 'pump-fun'], ['bonk', 'letsbonk-fun'], ['boop', 'boop-fun']];
// "Still trading", rule B, as in scripts/fetch-snapshot.mjs: the main pool holds at least alive_reserve_usd of liquidity
// and at least volume_24h_usd of the token traded in the last 24 hours (volume_usd.h24). Liquidity is the main pool's
// reserve_in_usd (lq 'pool'). Under liquidity_unknown_below_usd it is not a measurement (CoinGecko reports about $0 for Meteora DBC
// pools and most DAMM v2 pools they move to, even while they trade): lq 'unknown', judged by trading alone, and
// the page labels it. The drop-off day comes from daily candles: the end of the last UTC day in which the token
// traded volume_24h_usd (the scene uses rolling 24 hours on 4-hour candles; daily candles reach back further for
// older wallet tokens).
// volume_usd.h24 is believed only when the candles back it, as in the script (rules.h24_backed): at volume_24h_usd
// or more it may be at most h24_max_over_candles times the daily candles since the start of yesterday (UTC), which
// hold all of the last 24 hours. The token chart reads only the most liquid pool, so the main pool's candles are
// added where they differ; still over, the token is judged on today's candle (the hours since 00:00 UTC) instead.
const RULES = { alive_reserve_usd: 5000, volume_24h_usd: 5000, liquidity_unknown_below_usd: 10, h24_max_over_candles: 1.5 };
const MAX_MINTS = 120, MAX_TOKENS = 40, DAY = 864e5;

const cache = new Map(); // address -> { at, body }, lives as long as the server instance

export default async function handler(req, res) {
  const address = String(req.query?.address || '').trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return send(res, 400, { error: "That doesn't look like a Solana address. Check it and try again." });
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return send(res, 500, { error: 'The server has no CoinGecko key set up yet.' });

  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < 15 * 60e3) return send(res, 200, hit.body);

  try {
    const mints = await walletMints(address);
    // the cap keeps the likely launchpad tokens: mints ending in pump or bonk (the launchpads' vanity suffixes) go first
    const likely = m => /(pump|bonk)$/.test(m) ? 0 : 1;
    const order = mints.map((m, i) => [likely(m), i, m]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    const tokens = await launchpadTokens(order.slice(0, MAX_MINTS), key);
    const body = { address, checked: Math.min(mints.length, MAX_MINTS), total: mints.length, tokens, rules: RULES, generated_at: new Date().toISOString() };
    cache.set(address, { at: Date.now(), body });
    send(res, 200, body);
  } catch (e) {
    console.error(e);
    send(res, 502, { error: "Couldn't read that wallet right now. Try again in a minute." });
  }
}

function send(res, status, body) {
  res.setHeader('Content-Type', 'application/json');
  if (status === 200) res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
  res.status(status).send(JSON.stringify(body));
}

// Every token account the wallet has, including ones it has sold down to zero.
async function walletMints(owner) {
  const seen = new Set();
  for (const programId of TOKEN_PROGRAMS) {
    const r = await fetch(RPC, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { programId }, { encoding: 'jsonParsed' }] }),
    });
    const j = await r.json();
    if (j.error) throw new Error('RPC: ' + j.error.message);
    for (const acc of j.result?.value || []) {
      const mint = acc.account?.data?.parsed?.info?.mint;
      if (mint) seen.add(mint);
    }
  }
  return [...seen];
}

async function cg(path, params, key) {
  const url = `${CG}${path}?${new URLSearchParams(params)}`;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' } });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 800 * 2 ** i)); continue; }
    throw new Error(`CoinGecko ${r.status} on ${path}`);
  }
  return null;
}

const addr = id => String(id || '').replace(/^solana_/, '');
// The token's own image, or null for CoinGecko's missing.png placeholder or anything odd (same test as the data script).
// a CoinGecko coin id as the API gives it (lowercase letters, digits and hyphens), or null
const coinId = v => (typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(v) ? v : null);
const imageUrl = v => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) && v.length <= 300 && !/missing\.png/i.test(v) ? v : null);

// Daily candles as { ts ms, h, c, v } by time, or null if the chart is unavailable.
const toDays = r => {
  const rows = r?.data?.attributes?.ohlcv_list;
  return rows ? rows.map(([ts, , h, , c, v]) => ({ ts: ts * 1000, h: +h, c: +c, v: +v })).sort((x, y) => x.ts - y.ts) : null;
};
// Two charts of the same pool: totals within 2% and the same busiest day (as samePool in the script).
function samePool(a, b) {
  const sum = s => s.reduce((n, d) => n + d.v, 0), top = s => s.reduce((m, d) => (d.v > (m?.v ?? -1) ? d : m), null)?.ts;
  const sa = sum(a), sb = sum(b);
  return Math.abs(sa - sb) <= 0.02 * Math.max(sa, sb) + 1 && top(a) === top(b);
}

async function launchpadTokens(mints, key) {
  const found = [];
  for (let i = 0; i < mints.length; i += 30) {
    const res = await cg(`/onchain/networks/solana/tokens/multi/${mints.slice(i, i + 30).join(',')}`, { include: 'top_pools' }, key);
    const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
    for (const tok of res?.data || []) {
      const mint = tok.attributes?.address || addr(tok.id);
      const mine = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean);
      const lpPool = mine.find(p => LAUNCHPADS.includes(p.relationships?.dex?.data?.id));
      const lp = lpPool?.relationships.dex.data.id || SUFFIX.find(([s]) => mint.endsWith(s))?.[1];
      if (!lp || !mine.length) continue;
      const main = mine.reduce((a, b) => (+b.attributes.reserve_in_usd > +a.attributes.reserve_in_usd ? b : a));
      const created = Math.min(...mine.map(p => Date.parse(p.attributes.pool_created_at)).filter(Number.isFinite));
      // Token-level 24-hour volume (all its pools); NaN if missing, then the main pool's own figure is used.
      const vol24 = parseFloat(tok.attributes?.volume_usd?.h24);
      found.push({ mint, lp, name: tok.attributes?.name, symbol: tok.attributes?.symbol, main, created, img: imageUrl(tok.attributes?.image_url), cg: coinId(tok.attributes?.coingecko_coin_id), vol24 });
    }
  }
  found.sort((a, b) => b.created - a.created);

  const now = Date.now(), out = [];
  for (const t of found.slice(0, MAX_TOKENS)) {
    const a = t.main.attributes;
    const poolDays = async () => toDays(await cg(`/onchain/networks/solana/pools/${a.address}/ohlcv/day`, { limit: 1000, currency: 'usd' }, key));
    let days = toDays(await cg(`/onchain/networks/solana/tokens/${t.mint}/ohlcv/day`, { limit: 1000, currency: 'usd' }, key));
    const fromPool = !days; // the token chart was unavailable: the main pool's own candles
    if (fromPool) days = (await poolDays()) || [];
    const liq = +a.reserve_in_usd || 0;
    const lq = liq >= RULES.liquidity_unknown_below_usd ? 'pool' : 'unknown';
    let vol24 = Number.isFinite(t.vol24) ? t.vol24 : +(a.volume_usd?.h24 || 0);
    // Not backed by the candles (see RULES): add the main pool's candles where they differ, then judge again.
    const since = from => days.filter(d => d.ts >= from).reduce((n, d) => n + d.v, 0);
    const yesterday = Math.floor((now - DAY) / DAY) * DAY;
    const high = () => vol24 >= RULES.volume_24h_usd && vol24 > RULES.h24_max_over_candles * since(yesterday);
    if (high() && !fromPool) {
      const pd = await poolDays();
      if (pd?.length && !samePool(pd, days)) {
        const by = new Map(days.map(d => [d.ts, { ...d }]));
        for (const d of pd) { const cur = by.get(d.ts); if (cur) { cur.v += d.v; cur.h = Math.max(cur.h, d.h); } else by.set(d.ts, { ...d }); }
        days = [...by.values()].sort((x, y) => x.ts - y.ts);
      }
    }
    if (high()) vol24 = since(now - DAY);
    const active = days.filter(d => d.v >= RULES.volume_24h_usd); // days that held the volume bar
    const lastActive = active.length ? active[active.length - 1].ts : null;
    const alive = (lq === 'unknown' || liq >= RULES.alive_reserve_usd) && vol24 >= RULES.volume_24h_usd;
    const death = alive ? null : Math.min(now, Math.max(t.created + 3600e3, lastActive !== null ? lastActive + DAY : t.created + 3600e3));
    const life = days.filter(d => d.ts >= t.created - DAY && (death === null || d.ts <= death));
    const maxHigh = Math.max(0, ...life.map(d => d.h));
    const lastClose = life.length ? life[life.length - 1].c : 0;
    const graduated = !LAUNCHPADS.includes(t.main.relationships?.dex?.data?.id);
    out.push({
      s: t.symbol || '', n: t.name || t.symbol || '', m: t.mint, lp: t.lp, p: a.address,
      L: t.created, D: death,
      c: alive ? null : vol24 >= RULES.volume_24h_usd ? `${lq === 'pool' ? 'Main pool' : 'Pools'} under $${RULES.alive_reserve_usd.toLocaleString('en-US')} of liquidity`
        : !active.length ? 'Never really traded' : !graduated ? 'Stalled on the bonding curve'
        : maxHigh > 0 && lastClose / maxHigh < 0.05 ? 'Price fell over 95%' : 'Trading dried up',
      pk: Math.round(Math.max(0, ...life.map(d => d.v))), r: Math.round(liq), lq,
      v: life.slice(-48).map(d => Math.round(d.v)),
      v24: Math.round(vol24),
      ...(t.img ? { img: t.img } : {}),
      ...(t.cg ? { cg: t.cg } : {}),
    });
  }
  return out;
}
