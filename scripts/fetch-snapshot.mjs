#!/usr/bin/env node
// Builds data/snapshot.json for SHED from the CoinGecko API (Analyst plan or above).
//
//   node scripts/fetch-snapshot.mjs                 full run, 60 days, five launchpads: about 4,000 to 6,000 calls when
//                                                   the previous snapshot is under 20 hours old (quiet dropped-off
//                                                   tokens are reused); about 5,500 plus one per followed launch if not
//   node scripts/fetch-snapshot.mjs --limit 40      quick test run
//
// Options: --days 60  --per-day 20  --windows 4  --limit 0  --out data/snapshot.json
//          --coverage (force the one-off coverage check)  --coverage-out data/coverage.json
// The API key comes from COINGECKO_API_KEY in the environment or in .env. It is never written to the snapshot.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
const DAYS = +(args.days ?? 60);           // 60 days so 30-day survival can be measured
const PER_DAY = +(args['per-day'] ?? 20);     // launches sampled per launchpad per day
const WINDOWS = +(args.windows ?? 4);         // the day is split into this many windows so samples spread across it
const LIMIT = +(args.limit ?? 0);             // stop after this many tokens (0 = no limit)
const OUT = args.out ?? 'data/snapshot.json';
const REGISTRY = args.registry ?? 'data/registry.json'; // launches followed from birth, grows every run
const FRESH_HOURS = +(args['fresh-hours'] ?? 12);        // each run records launches from this many recent hours
const FRESH_PER_HOUR = +(args['fresh-per-hour'] ?? 2);   // per launchpad; 2 keeps registry growth inside the call budget with five launchpads

const RULES = {
  alive_reserve_usd: 1000,  // main pool must hold at least this much liquidity
  active_volume_usd: 1000,  // a 4-hour candle with at least this volume counts as trading (filters out bot dust)
  quiet_hours: 24,          // no trading for this long means the token has dropped off
};

// Loosening (the pale phase before a scale falls): from the end of the last 4-hour candle in which the
// token traded at least active_volume_usd and at least this share of its own peak candle, until it
// dropped off. Only for tokens that dropped off; still-trading tokens are never loose. Display only.
const LOOSE = { share_of_peak: 0.1 };

// Candidate stricter "still trading" rules, measured on every run and written to snapshot.rule_test.
// Nothing here changes RULES or the scene; atomiquest picks one (docs/PLAN.md). Every option keeps the
// current rule and adds to it, so it can only turn tokens that trade under RULES into dropped-off ones,
// never drop a launch. Activity is judged from the 4-hour token candles, the same way as RULES: a window
// is "active" when it traded at least RULES.active_volume_usd. Trade counts exist only for the last
// 24 hours (main pools' transactions.h24), so trade options change the status now, not past drop-offs.
const RULE_TEST = {
  liquidity_usd: [1000, 2500, 5000, 10000, 25000],
  activity: {
    w1: { windows: 1, label: 'at least 1 active 4-hour window in 24 hours (current rule)' },
    w2: { windows: 2, label: 'at least 2 active 4-hour windows in 24 hours' },
    w3: { windows: 3, label: 'at least 3 active 4-hour windows in 24 hours' },
    v5k: { windows: 1, volume: 5000, label: 'at least 1 active window and $5,000 traded in 24 hours' },
    v10k: { windows: 1, volume: 10000, label: 'at least 1 active window and $10,000 traded in 24 hours' },
    t100: { windows: 1, trades: 100, label: 'at least 1 active window, and 100 trades in the last 24 hours (now only)' },
    w2t100: { windows: 2, trades: 100, label: 'at least 2 active windows, and 100 trades in the last 24 hours (now only)' },
  },
};
// The reuse of quiet dead tokens trusts tokens/multi's volume_usd.h24. It is switched off for the run when
// more than this share of the tokens it would have trusted turn out, from their candles, to have traded.
const REUSE_MAX_CONTRADICTIONS = 0.005;
// Reuse candidates fetched anyway to run that check on. If more than max_changed of them come out different
// from last run (still trading, or another drop-off time), nothing is reused either.
const REUSE_AUDIT = { share: 0.05, min: 50, max_changed: 0.02 };

// CoinGecko DEX ids are not all launch programs: it lists Bonk.fun ('letsbonk-fun') and StonkFun ('stonkfun')
// pools under their own ids, so 'raydium-launchlab' holds only the LaunchLab pools it does not attribute to an
// app. Bags, on Meteora DBC, has its own id too, 'bags-fm' (data/coverage.json, docs/research/launchpads.md).
const LAUNCHPADS = [
  { id: 'pump-fun', name: 'Pump.fun' },
  { id: 'letsbonk-fun', name: 'Bonk.fun' },               // an app on Raydium LaunchLab with its own CoinGecko id
  { id: 'stonkfun', name: 'StonkFun' },                   // an app on Raydium LaunchLab with its own CoinGecko id
  { id: 'raydium-launchlab', name: 'Raydium LaunchLab' }, // LaunchLab pools not attributed to Bonk.fun or StonkFun
  { id: 'meteora-dbc', name: 'Meteora DBC' },             // DBC pools not attributed to an app such as Bags
  { id: 'boop-fun', name: 'Boop.fun' },
];

const KEY = process.env.COINGECKO_API_KEY || readEnv().COINGECKO_API_KEY;
if (!KEY) {
  console.error('Missing COINGECKO_API_KEY. Copy .env.example to .env and add your key.');
  process.exit(1);
}

const BASE = 'https://pro-api.coingecko.com/api/v3';
const GAP_MS = 150; // about 400 calls a minute, under the Analyst plan's 500
const HOUR = 3600e3, DAY = 24 * HOUR;
let calls = 0, lastCall = 0;

function readEnv() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function cg(path, params = {}) {
  const url = `${BASE}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now(); calls++;
    let res;
    try {
      res = await fetch(url, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } });
    } catch (e) {
      await sleep(1000 * 2 ** attempt); continue;
    }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (res.status === 429 || res.status >= 500) { await sleep(1000 * 2 ** attempt); continue; }
    throw new Error(`${res.status} on ${path}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error(`Gave up on ${path} after retries`);
}

const addr = id => String(id || '').replace(/^solana_/, '');
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const evenly = (a, n) => a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.floor(i * a.length / n)]);

// Keep only launchpads whose dex id exists on Solana, and log the launchpad-like ids we see.
// Returns the dex list (id -> name) so the one-off coverage check can reuse it without extra calls.
async function checkDexes() {
  const ids = new Set();
  const names = new Map(); // id -> display name
  let complete = false;
  for (let page = 1; page <= 30; page++) {
    let res;
    try { res = await cg('/onchain/networks/solana/dexes', { page }); }
    catch (e) { console.log(`Dex list stopped at page ${page}: ${redact(e.message)}`); complete = page > 1; break; }
    const rows = res?.data || [];
    rows.forEach(d => { ids.add(d.id); names.set(d.id, d.attributes?.name || ''); });
    if (rows.length === 0) { complete = true; break; }
  }
  const result = { names, complete };
  console.log(`Listed ${ids.size} Solana dex ids${complete ? '' : ' (list may be incomplete)'}`);
  if (!ids.size) return result; // couldn't list them; keep the defaults
  const lookalikes = [...ids].filter(id => /pump|bonk|stonk|launch|dbc|boop|moon|believe|bags|heaven|letsbonk|jup/i.test(id));
  console.log(`Solana dex ids that look like launchpads: ${lookalikes.join(', ') || 'none'}`);
  if (!complete) return result; // only drop launchpads when we know the full list
  for (let i = LAUNCHPADS.length - 1; i >= 0; i--) {
    if (!ids.has(LAUNCHPADS[i].id)) { console.log(`Skipping ${LAUNCHPADS[i].name}: dex id "${LAUNCHPADS[i].id}" not found`); LAUNCHPADS.splice(i, 1); }
  }
  return result;
}

// The previous snapshot's dropped-off tokens, with absolute times, so a token that is still quiet can reuse
// its result instead of fetching its whole history again (see step 3). Still-trading tokens are always refetched.
function loadPrevious(now) {
  const prev = new Map();
  if (!existsSync(OUT)) return prev;
  try {
    const s = JSON.parse(readFileSync(OUT, 'utf8'));
    const at = Date.parse(s.generated_at), ws = Date.parse(s.window_start);
    // Only reuse a snapshot from the last 20 hours: then any 4-hour candle it could not see in full
    // started within the last 24 hours, so it is inside the token's 24-hour volume checked below.
    if (!(now - at <= 20 * HOUR) || JSON.stringify(s.rules) !== JSON.stringify(RULES)) return prev;
    const abs = d => (d === null || d === undefined ? null : ws + d * DAY);
    for (const t of s.tokens || []) {
      if (t.D === null) continue;
      // A drop-off at the previous run's own time was capped there (a launch under an hour old): not final, so not reused.
      if (abs(t.D) >= at - 60e3) continue;
      prev.set(t.m, { death: abs(t.D), loose: abs(t.S), cause: t.c, peak: t.pk, series: t.v || [] });
    }
  } catch (e) { console.log(`Previous snapshot not reused: ${redact(e.message)}`); }
  return prev;
}

async function main() {
  const now = Date.now();
  const prev = loadPrevious(now);
  let dexList = null;
  try { dexList = await checkDexes(); } catch (e) { console.log(`Launchpad check skipped: ${redact(e.message)}`); }
  const windowStart = now - DAYS * DAY;
  const perWindow = Math.max(1, Math.round(PER_DAY / WINDOWS));
  const hours = 24 / WINDOWS;

  // 1. Sample launches: newest pools on each launchpad, window by window, back to DAYS ago.
  const launches = new Map(); // mint -> launch info
  outer: for (const lp of LAUNCHPADS) {
    for (let d = 0; d < DAYS; d++) {
      for (let w = 0; w < WINDOWS; w++) {
        const min = d * 24 + w * hours;
        const page = await cg('/onchain/pools/megafilter', {
          networks: 'solana', dexes: lp.id, sort: 'pool_created_at_desc',
          pool_created_hour_min: min, pool_created_hour_max: min + hours,
          include: 'base_token', page: 1,
        });
        const tokens = new Map((page?.included || []).filter(x => x.type === 'token').map(x => [x.id, x.attributes]));
        for (const pool of evenly(page?.data || [], perWindow)) {
          const mint = addr(pool.relationships?.base_token?.data?.id);
          if (!mint || launches.has(mint)) continue;
          const t = tokens.get(pool.relationships.base_token.data.id) || {};
          launches.set(mint, {
            mint, lp: lp.id, launchPool: pool.attributes.address,
            created: Date.parse(pool.attributes.pool_created_at),
            name: t.name || pool.attributes.name, symbol: t.symbol || '',
          });
          if (LIMIT && launches.size >= LIMIT) break outer;
        }
      }
      process.stdout.write(`\r${lp.name}: day ${d + 1}/${DAYS}, ${launches.size} launches sampled, ${calls} calls`);
      if (d === 0 && ![...launches.values()].some(t => t.lp === lp.id)) { console.log(`\nNo pools found for dex id "${lp.id}", skipping it.`); lp.empty = true; break; }
    }
    process.stdout.write('\n');
  }

  // 1b. Follow launches from birth. Listings drop dead pools over time, so a look-back sample
  //     over-represents survivors. Fresh launches are recorded now and re-checked on every run.
  const registry = existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : { started_at: new Date(now).toISOString(), tokens: {} };
  let added = 0;
  for (const lp of LAUNCHPADS) {
    if (lp.empty) continue; // no pools in the last day (Boop.fun), so none in the last FRESH_HOURS either
    for (let h = 0; h < FRESH_HOURS && !LIMIT; h++) {
      const page = await cg('/onchain/pools/megafilter', {
        networks: 'solana', dexes: lp.id, sort: 'pool_created_at_desc',
        pool_created_hour_min: h, pool_created_hour_max: h + 1, include: 'base_token', page: 1,
      });
      const tokens = new Map((page?.included || []).filter(x => x.type === 'token').map(x => [x.id, x.attributes]));
      for (const pool of evenly(page?.data || [], FRESH_PER_HOUR)) {
        const mint = addr(pool.relationships?.base_token?.data?.id);
        if (!mint || registry.tokens[mint]) continue;
        const t = tokens.get(pool.relationships.base_token.data.id) || {};
        registry.tokens[mint] = { lp: lp.id, launchPool: pool.attributes.address, created: Date.parse(pool.attributes.pool_created_at), name: t.name || pool.attributes.name, symbol: t.symbol || '' };
        added++;
      }
    }
  }
  for (const [mint, r] of Object.entries(registry.tokens)) {
    const prev = launches.get(mint);
    launches.set(mint, { ...(prev || {}), mint, lp: r.lp, launchPool: r.launchPool, created: r.created, name: r.name, symbol: r.symbol, followed: true });
  }
  console.log(`Following ${Object.keys(registry.tokens).length} launches from birth (${added} new this run), ${calls} calls`);

  // 2. Find each token's main pool today. A graduated token moves to a new DEX pool. The same call gives
  //    the token's image, its 24-hour volume and its pools' trade counts, at no extra cost.
  const list = [...launches.values()];
  for (const t of list) { t.mainPool = t.launchPool; t.reserve = 0; t.vol24 = NaN; t.img = null; t.trades24 = NaN; }
  let shapeLogged = false;
  const imgCount = { url: 0, placeholder: 0, none: 0 }, imgHosts = new Map();
  for (const group of chunk(list, 30)) {
    const res = await cg(`/onchain/networks/solana/tokens/multi/${group.map(t => t.mint).join(',')}`, { include: 'top_pools' });
    if (!shapeLogged && res?.data?.[0]) { // field names checked, not guessed (step 3 relies on volume_usd.h24)
      const a = res.data[0].attributes || {};
      const pa = (res.included || []).find(x => x.type === 'pool')?.attributes || {};
      console.log(`tokens/multi token attributes: ${Object.keys(a).join(', ')}; volume_usd: ${JSON.stringify(Object.keys(a.volume_usd || {}))}`);
      console.log(`tokens/multi top_pools attributes: ${Object.keys(pa).join(', ')}; transactions.h24: ${JSON.stringify(Object.keys(pa.transactions?.h24 || {}))}`);
      shapeLogged = true;
    }
    const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x.attributes]));
    for (const tok of res?.data || []) {
      const t = launches.get(tok.attributes?.address || addr(tok.id));
      if (!t) continue;
      let best = null, trades = NaN;
      for (const ref of tok.relationships?.top_pools?.data || []) {
        const p = pools.get(ref.id);
        if (!p) continue;
        if (!best || +p.reserve_in_usd > +best.reserve_in_usd) best = p;
        const tx = p.transactions?.h24;
        if (tx && Number.isFinite(+tx.buys) && Number.isFinite(+tx.sells)) trades = (Number.isFinite(trades) ? trades : 0) + +tx.buys + +tx.sells;
      }
      t.mainPool = best?.address || t.launchPool;
      t.reserve = +(best?.reserve_in_usd || 0);
      t.trades24 = trades; // trades in the last 24 hours, summed over the pools tokens/multi lists (NaN if none says)
      // Token-level 24-hour volume. NaN if the field is missing, and then the token is always refetched.
      t.vol24 = parseFloat(tok.attributes?.volume_usd?.h24);
      t.img = imageUrl(tok.attributes?.image_url);
      const raw = tok.attributes?.image_url;
      if (t.img) { imgCount.url++; const h = t.img.split('/').slice(0, 4).join('/'); imgHosts.set(h, (imgHosts.get(h) || 0) + 1); }
      else if (typeof raw === 'string' && /missing\.png/.test(raw)) imgCount.placeholder++;
      else imgCount.none++;
    }
  }
  console.log(`Main pools found, ${calls} calls`);
  console.log(`Token images: ${imgCount.url} with an image, ${imgCount.placeholder} missing.png placeholders, ${imgCount.none} with none; URL starts: ${[...imgHosts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, n]) => `${h} (${n})`).join(', ') || 'none'}`);
  console.log(`Mint endings (the wallet lookup maps them to launchpads): ${LAUNCHPADS.filter(lp => !lp.empty).map(lp => {
    const ms = list.filter(t => t.lp === lp.id), ends = new Map();
    ms.forEach(t => ends.set(t.mint.slice(-4), (ends.get(t.mint.slice(-4)) || 0) + 1));
    const top = [...ends].sort((a, b) => b[1] - a[1])[0];
    return `${lp.id}: ${top ? `"${top[0]}" ${top[1]}/${ms.length}` : 'none'}`;
  }).join('; ')}`);

  // 3. Trading history: 4-hour token candles from launch to now, across all of the token's pools.
  const limit = Math.min(1000, Math.ceil(DAYS * 6) + 12);
  const candles = async t => {
    const res = await cg(`/onchain/networks/solana/tokens/${t.mint}/ohlcv/hour`, { aggregate: 4, limit, currency: 'usd' });
    let rows = res?.data?.attributes?.ohlcv_list;
    if (!rows) { // fall back to the pools if the token chart is unavailable
      rows = [];
      for (const pool of new Set([t.launchPool, t.mainPool].filter(Boolean))) {
        const r = await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`, { aggregate: 4, limit, currency: 'usd' });
        rows.push(...(r?.data?.attributes?.ohlcv_list || []));
      }
    }
    return rows; // [timestamp, open, high, low, close, volume]
  };
  const recent = now - RULES.quiet_hours * HOUR; // candles starting at or after this lie inside the last 24 hours
  const history = async t => {
    const rows = await candles(t);
    const byTs = new Map();
    for (const [ts, , h, , c, v] of rows) {
      const k = ts * 1000; if (k < t.created - 4 * HOUR) continue;
      const cur = byTs.get(k) || { v: 0, h: 0, c };
      cur.v += +v; cur.h = Math.max(cur.h, +h); cur.c = +c; byTs.set(k, cur);
    }
    const series = [...byTs.entries()].sort((a, b) => a[0] - b[0]);
    const active = series.filter(([, x]) => x.v >= RULES.active_volume_usd);
    const lastActive = active.length ? active[active.length - 1][0] : null;
    const alive = t.reserve >= RULES.alive_reserve_usd && lastActive !== null && lastActive >= recent;
    const death = alive ? null : Math.min(now, Math.max(t.created + HOUR, lastActive !== null ? lastActive + 4 * HOUR : t.created + HOUR));
    const life = series.filter(([ts]) => death === null || ts <= death);
    const maxHigh = Math.max(0, ...life.map(([, x]) => x.h));
    const lastClose = life.length ? life[life.length - 1][1].c : 0;
    const graduated = t.mainPool && t.mainPool !== t.launchPool;
    t.alive = alive; t.death = death; t.fetched = true;
    t.lastActive = lastActive;
    t.candle24 = series.filter(([ts]) => ts >= recent).reduce((s, [, x]) => s + x.v, 0); // 20 to 24 hours of candles
    t.active24 = series.filter(([ts, x]) => ts >= recent && x.v >= RULES.active_volume_usd).length;
    t.opt = ruleOptions(series, t, recent);
    t.peak = Math.max(0, ...life.map(([, x]) => x.v));
    // Loose from the end of the last candle at or above the bar; the launch if no candle reached it;
    // the drop-off itself if that candle was its last trading candle (no measurable pale phase).
    const bar = Math.max(RULES.active_volume_usd, LOOSE.share_of_peak * t.peak);
    const lastStrong = life.filter(([, x]) => x.v >= bar).pop();
    t.loose = alive ? null
      : !lastStrong ? Math.min(death, t.created)
      : lastStrong[0] >= lastActive ? death
      : Math.min(death, Math.max(t.created, lastStrong[0] + 4 * HOUR));
    t.series = downsample(life.map(([, x]) => x.v), 48);
    t.cause = alive ? null
      : !active.length ? 'Never really traded'
      : !graduated ? 'Stalled on the bonding curve'
      : maxHigh > 0 && lastClose / maxHigh < 0.05 ? 'Price fell over 95%'
      : 'Trading dried up';
  };
  // A token can reuse last run's result when it had dropped off and its 24-hour volume is under the bar (no
  // 4-hour candle can have reached the bar since). Fair tokens that lasted over a week are always refetched,
  // because rule_test needs their candles to tell whether a stricter rule would have ended them sooner.
  const fair = t => t.followed || t.created >= now - 14 * DAY;
  const canReuse = t => {
    const p = prev.get(t.mint);
    return !!p && Number.isFinite(t.vol24) && t.vol24 < RULES.active_volume_usd && !(fair(t) && p.death - t.created > 7 * DAY);
  };
  // An audit slice of the candidates (5%, at least 50) is fetched anyway, so the check below always tests
  // the very tokens being reused, even on a run where few others are fetched.
  const candidates = list.filter(canReuse);
  const audit = new Set(evenly(candidates, Math.max(REUSE_AUDIT.min, Math.ceil(REUSE_AUDIT.share * candidates.length))));
  const later = candidates.filter(t => !audit.has(t)), first = list.filter(t => !canReuse(t) || audit.has(t));
  let done = 0;
  const tick = () => { if (++done % 50 === 0) process.stdout.write(`\rHistories: ${done}/${list.length}, ${calls} calls`); };
  for (const t of first) { await history(t); tick(); }
  // The check behind the reuse, on tokens fetched anyway: of those whose volume_usd.h24 was under the bar,
  // how many had a 4-hour candle at or above it in the last 24 hours? That candle lies inside the 24 hours
  // volume_usd.h24 covers, so the answer should be 0. If the field is missing or the check fails, nothing is reused.
  const withH24 = list.filter(t => Number.isFinite(t.vol24)).length;
  const tested = first.filter(t => Number.isFinite(t.vol24) && t.vol24 < RULES.active_volume_usd);
  const contradicts = tested.filter(t => t.lastActive !== null && t.lastActive >= recent).length;
  const auditWrong = [...audit].filter(t => t.alive || Math.abs((t.death ?? 0) - prev.get(t.mint).death) > 60e3).length;
  const h24Ok = withH24 >= 0.5 * list.length && tested.length >= 30 && contradicts <= REUSE_MAX_CONTRADICTIONS * tested.length
    && auditWrong <= REUSE_AUDIT.max_changed * audit.size;
  // How the two 24-hour figures compare where both exist and the candles traded at least the bar.
  const both = first.filter(t => Number.isFinite(t.vol24) && t.candle24 >= RULES.active_volume_usd);
  const ratios = both.map(t => t.vol24 / t.candle24).sort((a, b) => a - b);
  const below = both.filter(t => t.vol24 < 0.9 * t.candle24).length;
  console.log(`\nvolume_usd.h24 present for ${withH24}/${list.length} tokens. Check: ${contradicts} of ${tested.length} fetched tokens with volume_usd.h24 under $${RULES.active_volume_usd} had a 4-hour candle at or above it in the last 24 hours (should be 0; allowed ${Math.floor(REUSE_MAX_CONTRADICTIONS * tested.length)}). Where candles traded $${RULES.active_volume_usd}+ in the last 24 hours (${both.length} tokens): volume_usd.h24 / candle sum median ${ratios.length ? ratios[Math.floor(ratios.length / 2)].toFixed(2) : '-'}, ${below} under 0.9. ${h24Ok ? 'Trusted: reusing' : 'Not trusted: refetching'} ${later.length} quiet dropped-off tokens. Audit: ${audit.size} candidates fetched anyway, ${auditWrong} came out different from last run (should be 0).`);
  let reused = 0;
  for (const t of later) {
    if (h24Ok) {
      const p = prev.get(t.mint);
      t.alive = false; t.death = p.death; t.loose = p.loose; t.cause = p.cause; t.peak = p.peak; t.series = p.series;
      reused++; tick();
    } else { await history(t); tick(); }
  }
  // v24: USD traded in the 24 hours before now. volume_usd.h24 when the check above trusts it (it covers
  // exactly 24 hours and exists for every token, reused or not); otherwise the sum of the 4-hour candles that
  // started in the last 24 hours, which covers 20 to 24 hours and so can come out a little low.
  // It must also not undercount: the candles it is compared with lie inside its 24 hours, so it should rarely
  // come out under them (allowing 10% for the two being read a moment apart).
  const v24Ok = h24Ok && (both.length < 20 || below <= 0.05 * both.length);
  let fromH24 = 0, fromCandles = 0;
  for (const t of list) {
    if (v24Ok && Number.isFinite(t.vol24)) { t.v24 = t.vol24; fromH24++; }
    else if (t.fetched) { t.v24 = t.candle24; fromCandles++; }
    else if (Number.isFinite(t.vol24)) { t.v24 = t.vol24; fromH24++; } // reused, so under the bar either way
    else t.v24 = null;
  }
  process.stdout.write('\n');
  console.log(`Reused ${reused} dropped-off tokens from the previous snapshot (no history call), fetched ${list.length - reused}. v24 from volume_usd.h24: ${fromH24}, from candles: ${fromCandles}. ${calls} calls`);

  // 4. Write the snapshot and the registry.
  if (!LIMIT) { mkdirSync(dirname(REGISTRY), { recursive: true }); writeFileSync(REGISTRY, JSON.stringify(registry)); }
  const day = ts => +((ts - windowStart) / DAY).toFixed(4);
  const scene = list.filter(t => t.created >= windowStart).sort((a, b) => a.created - b.created);
  const snapshot = {
    generated_at: new Date(now).toISOString(),
    window_start: new Date(windowStart).toISOString(),
    window_days: DAYS,
    source: 'CoinGecko API (onchain megafilter; tokens multi for main pool, image and 24-hour volume; token OHLCV)',
    method: { per_launchpad_per_day: PER_DAY, windows_per_day: WINDOWS, fresh_per_hour: FRESH_PER_HOUR, fresh_hours: FRESH_HOURS },
    rules: RULES,
    loosening: LOOSE,
    followed_since: registry.started_at,
    launchpads: LAUNCHPADS.map(lp => ({ id: lp.id, name: lp.name, sampled: list.filter(t => t.lp === lp.id).length })),
    // v24 on each token: 'token' = tokens/multi volume_usd.h24 (exactly 24 hours), 'candles' = 4-hour candles
    // that started in the last 24 hours (20 to 24 hours). reused = dropped-off tokens carried over without a history call.
    v24_source: v24Ok ? 'token' : 'candles',
    run: { reused, h24_check: { tested: tested.length, contradictions: contradicts, trusted: h24Ok, audited: audit.size, audit_changed: auditWrong }, v24_from_token: fromH24, v24_from_candles: fromCandles },
    rule_test: ruleTest(scene, { now, windowStart, fair }),
    tokens: scene.map(t => ({
      s: t.symbol, n: t.name, m: t.mint, lp: t.lp, p: t.mainPool,
      L: day(t.created), D: t.death === null ? null : day(t.death), S: t.loose === null ? null : day(t.loose),
      c: t.cause, pk: Math.round(t.peak), r: Math.round(t.reserve), v: t.series.map(Math.round),
      ...(Number.isFinite(t.v24) ? { v24: Math.round(t.v24) } : {}),
      ...(t.img ? { img: t.img } : {}),
      ...(t.followed ? { f: 1 } : {}),
    })),
    api_calls: calls,
  };
  mkdirSync(dirname(OUT), { recursive: true });
  const text = JSON.stringify(snapshot);
  writeFileSync(OUT, text);
  const alive = snapshot.tokens.filter(t => t.D === null).length;
  const imgBytes = snapshot.tokens.reduce((n, t) => n + (t.img ? t.img.length + 9 : 0), 0);
  console.log(`Wrote ${OUT}: ${snapshot.tokens.length} tokens, ${alive} still trading, ${calls} API calls. ${Math.round(text.length / 1024)} KB (${Math.round(gzipSync(text).length / 1024)} KB gzipped), of which img ${Math.round(imgBytes / 1024)} KB.`);
  logRuleTest(snapshot);

  // 5. One-off coverage check, after the snapshot is safely written. Skipped once data/coverage.json exists.
  const wantCoverage = args.coverage === 'true' || (!LIMIT && !existsSync(COVERAGE_OUT));
  if (wantCoverage) {
    if (!dexList?.names?.size) console.log('Coverage check skipped this run: the Solana dex list was unavailable.');
    else {
      try { await coverageCheck(dexList, list); }
      catch (e) { console.log(`Coverage check failed, nothing written, will retry next run: ${redact(e.message)}`); }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// One-off coverage check (docs/research/launchpads.md, "Still to check with our own data").
// Counts the new pools created in one full day on each launchpad-like Solana dex id, so the README
// can say with numbers why SHED covers these launch programs. Writes data/coverage.json once;
// later runs skip it because the file exists (force with --coverage). Display of results is up to
// the analyst; nothing on the page reads this file.
// ---------------------------------------------------------------------------------------------
const COVERAGE_OUT = args['coverage-out'] ?? 'data/coverage.json';
const COVERAGE = {
  hours_ago: [1, 25],  // pools created 1 to 25 hours ago: one full day, skipping the newest hour while indexing catches up
  day_pages: 10,       // pages tried on the whole-day window before splitting the day into 24 hour windows
  hour_pages: 80,      // pages per hour window before stopping and estimating from the time the pages covered
  budget_calls: 3000,  // most API calls the check may spend, on top of the normal run
  budget_minutes: 25,  // wall-clock limit, so the job stays inside its 60-minute timeout
  max_dexes: 80,       // most dex ids measured
};
const CORE = ['pump-fun', 'raydium-launchlab', 'meteora-dbc'];
// Broad on purpose: when in doubt, a dex id is measured (a quiet one costs one or two calls).
const LAUNCHPAD_HINT = /pump|bonk|launch|lab\b|pad\b|dbc|bond|curve|boop|moon|believe|bags|heaven|jup|studio|virtual|daos|vertigo|sugar|mill|printr|wave|meme|fair|anon|stonk|time|candle|trend|fun\b|\.fun|degen|ape\b|zora|creator|ignition|dynamic|social|coin|mint/i;

// Error text can include a response body. Strip the key from anything logged or written, just in case.
function redact(s) { return String(s ?? '').split(KEY).join('[redacted]'); }

async function coverageCheck(dexList, followedList) {
  const t0 = Date.now(), startCalls = calls;
  const [H0, H1] = COVERAGE.hours_ago;
  const ctx = {
    now: t0, pageSize: 0, shape: null, capPages: [],
    used: () => calls - startCalls,
    over: () => calls - startCalls >= COVERAGE.budget_calls || Date.now() - t0 > COVERAGE.budget_minutes * 60e3,
  };
  const iso = ts => Number.isFinite(ts) ? new Date(ts).toISOString() : null;
  console.log(`Coverage check: counting new pools created ${H0} to ${H1} hours ago.`);

  async function mega(params, page) {
    try {
      const res = await cg('/onchain/pools/megafilter', { networks: 'solana', sort: 'pool_created_at_desc', ...params, page });
      if (!ctx.shape && res?.data?.length) ctx.shape = shapeOf(res); // the raw response's shape, recorded once
      return { rows: res?.data || [] };
    } catch (e) { return { error: redact(e.message) }; }
  }

  // Page one window newest-first until the API runs out of pools, a limit is hit, or a page repeats.
  async function countWindow(dex, hMin, hMax, maxPages, extra = {}) {
    const ids = new Set();
    const w = { hours_ago: [hMin, hMax], pages: 0, pools: 0, ended: null };
    let oldest = Infinity, newest = -Infinity, otherDex = 0;
    for (let page = 1; ; page++) {
      if (page > maxPages) { w.ended = 'our page limit'; break; }
      if (ctx.over()) { w.ended = 'budget or time limit'; break; }
      const r = await mega({ ...(dex ? { dexes: dex } : {}), pool_created_hour_min: hMin, pool_created_hour_max: hMax, ...extra }, page);
      w.pages++;
      if (r.error) { w.ended = page === 1 ? 'error' : 'error after a full page'; w.error = r.error; break; }
      const rows = r.rows;
      if (rows.length > ctx.pageSize) ctx.pageSize = rows.length;
      let fresh = 0;
      for (const p of rows) {
        if (ids.has(p.id)) continue;
        ids.add(p.id); fresh++;
        const d = p.relationships?.dex?.data?.id;
        if (dex && d && d !== dex) otherDex++;
        const ts = Date.parse(p.attributes?.pool_created_at);
        if (Number.isFinite(ts)) { oldest = Math.min(oldest, ts); newest = Math.max(newest, ts); }
      }
      if (rows.length === 0) { w.ended = page === 1 ? 'no pools' : 'empty page after a full page'; break; }
      if (fresh === 0) { w.ended = 'page repeated earlier rows'; break; }
      if (rows.length < ctx.pageSize) { w.ended = 'short page'; break; }
    }
    w.pools = ids.size;
    w.newest = iso(newest); w.oldest = iso(oldest);
    if (otherDex) w.rows_from_other_dexes = otherDex;
    // Exact when the API ran out of pools. An empty page right after a full one is exact only if the
    // pages reached back to within 10 minutes of the window's start; otherwise it may be an API page cap.
    const lower = ctx.now - hMax * HOUR, upper = ctx.now - hMin * HOUR;
    w.exact = w.ended === 'short page' || w.ended === 'no pools'
      || (w.ended === 'empty page after a full page' && oldest - lower <= 10 * 60e3);
    if (!w.exact && ['empty page after a full page', 'page repeated earlier rows', 'error after a full page'].includes(w.ended)) ctx.capPages.push(w.pages - 1);
    const span = (hMax - hMin) * 60, covered = Number.isFinite(oldest) ? Math.min(span, Math.max(1, (upper - oldest) / 60e3)) : 0;
    w.minutes_covered = Math.round(covered);
    // Estimate for a window the pages did not finish: pools seen, scaled by the share of the window they covered.
    w.estimate = w.exact || !covered ? w.pools : Math.round(w.pools * span / covered);
    return { w, ids };
  }

  // Pass 1 for every dex id: the whole day as one window.
  async function dayTry(dex) {
    const { w } = await countWindow(dex, H0, H1, COVERAGE.day_pages);
    return { method: 'whole day in one window', pools_seen: w.pools, estimate: w.estimate, exact: w.exact, windows: [w] };
  }
  // Pass 2, only where pass 1 did not finish: 24 one-hour windows. Falls back to pass 1 if the budget ran out first.
  async function hourByHour(dex, first) {
    const all = new Set(), windows = [];
    for (let h = H0; h < H1; h++) {
      const { w, ids } = await countWindow(dex, h, h + 1, COVERAGE.hour_pages);
      ids.forEach(i => all.add(i)); windows.push(w);
    }
    if (windows.every(w => w.pages === 0)) return { ...first, method: 'whole day in one window (no budget left to split it into hours)' };
    return {
      method: 'hour by hour (the whole-day window did not finish)', whole_day_try: first.windows[0],
      pools_seen: all.size, estimate: windows.reduce((s, w) => s + w.estimate, 0),
      exact: windows.every(w => w.exact), windows,
    };
  }

  // a. Which dex ids to measure: ours first, then every launchpad-like id, by id and name.
  const ours = new Set([...CORE, ...LAUNCHPADS.map(l => l.id)]);
  const lookalike = [...dexList.names].filter(([id, name]) => !ours.has(id) && LAUNCHPAD_HINT.test(`${id} ${name}`)).map(([id]) => id).sort();
  const queue = [...ours, ...lookalike];
  const measured = queue.slice(0, COVERAGE.max_dexes), notMeasured = queue.slice(COVERAGE.max_dexes);

  // b. Unfiltered sample: the newest page of all Solana pools in each hour of the day, tallied by dex id.
  //    This catches a busy launchpad whose id or name the pattern above missed. Also sets the page size.
  const tally = new Map(); let sampled = 0;
  for (let h = H0; h < H1 && !ctx.over(); h++) {
    const r = await mega({ pool_created_hour_min: h, pool_created_hour_max: h + 1 }, 1);
    for (const p of r.rows || []) {
      const d = p.relationships?.dex?.data?.id || 'unknown';
      tally.set(d, (tally.get(d) || 0) + 1); sampled++;
    }
    if (r.rows?.length > ctx.pageSize) ctx.pageSize = r.rows.length;
  }
  console.log(`Coverage: sampled ${sampled} Solana pools across the day, ${ctx.used()} calls`);

  // c. Count each dex id: the whole-day try for all of them first (ours first), then hour by hour where
  //    needed, again ours first, so a busy lookalike cannot spend the budget before a quiet one is measured.
  const results = new Map();
  for (const dex of measured) {
    results.set(dex, ctx.over() ? { method: 'not measured: budget or time limit', pools_seen: 0, estimate: null, exact: false, windows: [] } : await dayTry(dex));
  }
  console.log(`Coverage: whole-day pass done, ${ctx.used()} calls`);
  for (const dex of measured) {
    const first = results.get(dex);
    if (!first.exact && first.windows.length) results.set(dex, await hourByHour(dex, first));
  }
  const counts = measured.map(dex => {
    const res = results.get(dex);
    const caps = [...new Set(res.windows.filter(w => !w.exact).map(w => w.ended))];
    console.log(`Coverage: ${dex}: ${res.pools_seen} pools seen${res.exact ? ' (exact)' : res.estimate != null ? `, about ${res.estimate} estimated` : ''}`);
    return {
      dex, name: dexList.names.get(dex) || LAUNCHPADS.find(l => l.id === dex)?.name || '',
      sampled_by_shed: LAUNCHPADS.some(l => l.id === dex), core: CORE.includes(dex),
      in_dex_list: dexList.names.has(dex),
      ...res, limits_hit: caps,
    };
  });

  // d. Does the default filter hide pools? Page 1 of one hour per core dex, with and without
  //    include_unknown_honeypot_tokens (a documented megafilter flag; the sampler does not set it).
  const honeypot = [];
  for (const dex of CORE) {
    if (ctx.over()) break;
    const a = await countWindow(dex, H0, H0 + 1, 1);
    const b = await countWindow(dex, H0, H0 + 1, 1, { include_unknown_honeypot_tokens: true });
    // Pools only the flagged query returns. Its page can only reach back as far as the default page or
    // less (the flag can add pools, not remove them), so these fall inside the time both pages covered.
    const onlyWithFlag = [...b.ids].filter(id => !a.ids.has(id)).length;
    honeypot.push({ dex, default: pick(a.w), with_flag: pick(b.w), only_with_flag: onlyWithFlag });
  }

  // e. Does the API accept fractional hours? If so, a busy hour that hits a page cap could be split into
  //    15-minute windows and counted exactly in a follow-up. One call; the answer is recorded, not used.
  let fractional = null;
  if (!ctx.over()) {
    const { w } = await countWindow('pump-fun', H0, H0 + 0.25, 1);
    const lower = ctx.now - (H0 + 0.25) * HOUR;
    fractional = { ...pick(w), asked: [H0, H0 + 0.25], oldest_inside_quarter_hour: w.oldest ? Date.parse(w.oldest) >= lower - 60e3 : null };
  }

  // f. Do graduated tokens still list their launchpad pool among top_pools? (The wallet lookup relies on it.)
  //    One tokens/multi call: up to 10 graduated tokens per core launchpad from this run, highest liquidity first.
  const probeTokens = CORE.flatMap(lp => followedList
    .filter(t => t.lp === lp && t.mainPool && t.launchPool && t.mainPool !== t.launchPool)
    .sort((a, b) => (b.reserve || 0) - (a.reserve || 0)).slice(0, 10));
  const topPools = [];
  if (probeTokens.length && !ctx.over()) {
    try {
      const res = await cg(`/onchain/networks/solana/tokens/multi/${probeTokens.map(t => t.mint).join(',')}`, { include: 'top_pools' });
      const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
      for (const tok of res?.data || []) {
        const mint = tok.attributes?.address || addr(tok.id);
        const t = probeTokens.find(x => x.mint === mint); if (!t) continue;
        const list = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean)
          .map(p => ({ address: p.attributes?.address, dex: p.relationships?.dex?.data?.id, reserve_usd: Math.round(+p.attributes?.reserve_in_usd || 0), created: p.attributes?.pool_created_at }));
        topPools.push({
          lp: t.lp, mint, launch_pool: t.launchPool, main_pool: t.mainPool,
          launch_pool_listed: list.some(p => p.address === t.launchPool),
          launchpad_dex_listed: list.some(p => CORE.includes(p.dex)),
          top_pools: list,
        });
      }
    } catch (e) { topPools.push({ error: redact(e.message) }); }
  }

  const capGuess = ctx.capPages.length >= 2 && ctx.capPages.every(p => p === ctx.capPages[0]) ? ctx.capPages[0] : null;
  const out = {
    generated_at: new Date(t0).toISOString(),
    purpose: 'One-off: new pools in one full day on each launchpad-like Solana dex id (docs/research/launchpads.md).',
    day_measured: { from: new Date(t0 - H1 * HOUR).toISOString(), to: new Date(t0 - H0 * HOUR).toISOString(), hours_ago: COVERAGE.hours_ago },
    method: [
      'Endpoint: /onchain/pools/megafilter with networks=solana, dexes=<id>, sort=pool_created_at_desc and pool_created_hour_min/max, paged newest first.',
      'Every dex id is first tried as one 24-hour window (ours first). Where the pages do not run out within day_pages, the day is then split into 24 one-hour windows, each paged up to hour_pages, ours first, until budget_calls or budget_minutes runs out.',
      'A window is exact when the API returned a short or empty page. Otherwise its estimate scales the pools seen by the share of the hour the pages reached back over (minutes_covered), assuming launches were spread evenly within that hour.',
      'Pools, not tokens: on a bonding-curve dex each launch makes one pool, so pools are close to launches. On an AMM such as PumpSwap, new pools are mostly graduations or direct listings, not launches.',
      'Counts are what CoinGecko lists. The megafilter applies its default filters (include_unknown_honeypot_tokens not set, same as the sampler); section honeypot_flag_probe shows whether that hides pools.',
      'Ids were picked from /onchain/networks/solana/dexes by id and name (pattern in launchpad_pattern). all_solana_sample is a check for launchpads the pattern missed: the newest page of all Solana pools in each hour, tallied by dex id; it is the last minutes of each hour, so treat it as a rough mix, not a count.',
    ],
    settings: COVERAGE,
    launchpad_pattern: LAUNCHPAD_HINT.source,
    api: {
      calls: ctx.used(), minutes: +((Date.now() - t0) / 60e3).toFixed(1),
      page_size_seen: ctx.pageSize,
      pages_before_a_suspected_api_cap: capGuess,
      windows_that_stopped_early_at_page: ctx.capPages,
      response_shape: ctx.shape,
    },
    dex_list: { ids: dexList.names.size, complete: !!dexList.complete, measured, not_measured: notMeasured },
    counts,
    all_solana_sample: {
      pools: sampled,
      by_dex: [...tally].sort((a, b) => b[1] - a[1]).map(([dex, n]) => ({ dex, name: dexList.names.get(dex) || '', pools: n, measured: measured.includes(dex) })),
    },
    honeypot_flag_probe: honeypot,
    fractional_hours_probe: fractional,
    top_pools_probe: topPools,
  };
  mkdirSync(dirname(COVERAGE_OUT), { recursive: true });
  writeFileSync(COVERAGE_OUT, JSON.stringify(out, null, 1));
  console.log(`Wrote ${COVERAGE_OUT}: ${counts.length} dex ids measured, ${ctx.used()} API calls for the check.`);
}

function pick(w) { return { pools: w.pools, newest: w.newest, oldest: w.oldest, minutes_covered: w.minutes_covered, ended: w.ended, ...(w.error ? { error: w.error } : {}) }; }

// Keys and small fields of one raw megafilter response, so field names are checked rather than guessed.
function shapeOf(res) {
  const row = res?.data?.[0] || {};
  return {
    top_level_keys: Object.keys(res || {}),
    meta: res?.meta ?? null,
    links: res?.links ?? null,
    row_keys: Object.keys(row),
    row_attribute_keys: Object.keys(row.attributes || {}),
    row_relationship_keys: Object.keys(row.relationships || {}),
  };
}

// The token's own image from tokens/multi, or null for CoinGecko's missing.png placeholder or anything odd.
function imageUrl(v) {
  return typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) && v.length <= 300 && !/missing\.png/i.test(v) ? v : null;
}

// For each activity option in RULE_TEST: [the start of the last 4-hour candle at which it held, whether it
// holds now]. It holds at a candle that traded the bar when the 24 hours ending with that candle (six candles)
// have enough active windows and volume. "Now" uses the candles that started in the last 24 hours, as RULES does.
// With one window and no volume this is exactly RULES: the last active candle, and an active candle in the last day.
function ruleOptions(series, t, recent) {
  const bar = RULES.active_volume_usd, out = {};
  const nowRows = series.filter(([ts]) => ts >= recent);
  const nowActive = nowRows.filter(([, x]) => x.v >= bar).length, nowVol = nowRows.reduce((s, [, x]) => s + x.v, 0);
  for (const [key, a] of Object.entries(RULE_TEST.activity)) {
    let lastQ = null;
    for (let i = series.length - 1; i >= 0 && lastQ === null; i--) {
      const [ts, x] = series[i];
      if (x.v < bar) continue;
      let n = 0, vol = 0;
      for (let j = i; j >= 0 && series[j][0] >= ts - 20 * HOUR; j--) { vol += series[j][1].v; if (series[j][1].v >= bar) n++; }
      if (n >= a.windows && vol >= (a.volume || 0)) lastQ = ts;
    }
    let nowOk = nowActive >= a.windows && nowVol >= (a.volume || 0);
    if (a.trades) nowOk = Number.isFinite(t.trades24) ? nowOk && t.trades24 >= a.trades : null; // null: trade count unknown
    out[key] = [lastQ, nowOk];
  }
  return out;
}

// A token's status under one option: still trading, or the time it dropped off. A token that dropped off under
// RULES drops off under every option, never later. Reused tokens have no candles this run; they dropped off
// under RULES and, if fair, within a week (canReuse), so the option cannot change what rule_test counts for them.
function optionStatus(t, key, minReserve, now) {
  if (!t.opt) return { alive: false, death: t.death };
  const [lastQ, nowOk] = t.opt[key];
  if (t.alive && t.reserve >= minReserve && nowOk === true) return { alive: true, death: null };
  return { alive: false, death: Math.min(now, Math.max(t.created + HOUR, lastQ !== null ? lastQ + 4 * HOUR : t.created + HOUR)) };
}

// snapshot.rule_test: for each option (activity x liquidity), tokens in the scene still trading now, and fair
// launches at least 7 days old that lasted a week (the page's week-one rule: alive, or dropped off more than
// 7 days after launch). Arrays follow liquidity_usd. No option removes a launch: every count is out of the same tokens.
function ruleTest(scene, { now, fair }) {
  const bars = RULE_TEST.liquidity_usd, lps = [...new Set(scene.map(t => t.lp))];
  const judged = scene.filter(t => fair(t) && t.created <= now - 7 * DAY);
  const groups = ['all', ...lps], inG = g => t => g === 'all' || t.lp === g;
  const still = {}, week = {};
  for (const key of Object.keys(RULE_TEST.activity)) {
    still[key] = {}; week[key] = {};
    for (const g of groups) {
      still[key][g] = bars.map(R => scene.filter(inG(g)).filter(t => optionStatus(t, key, R, now).alive).length);
      week[key][g] = bars.map(R => judged.filter(inG(g)).filter(t => { const s = optionStatus(t, key, R, now); return s.alive || s.death - t.created > 7 * DAY; }).length);
    }
  }
  const alive = scene.filter(t => t.alive);
  const q = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? [0.1, 0.25, 0.5, 0.75, 0.9].map(p => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))])) : null; };
  const windows = {};
  alive.forEach(t => { windows[t.active24] = (windows[t.active24] || 0) + 1; });
  return {
    about: 'Candidate stricter still-trading rules, not in use. Each adds to rules (same $1,000 4-hour window bar). still_trading: tokens in the scene still trading now; lasted_week: of judged (fair launches at least 7 days old), how many lasted a week. Arrays follow liquidity_usd. Liquidity is known only now, so it changes who is still trading, not past drop-offs; trade counts likewise.',
    liquidity_usd: bars,
    activity: Object.fromEntries(Object.entries(RULE_TEST.activity).map(([k, a]) => [k, a.label])),
    scene: scene.length,
    judged: Object.fromEntries(groups.map(g => [g, judged.filter(inG(g)).length])),
    still_trading: still,
    lasted_week: week,
    // The tokens still trading under rules today, to judge where a bar falls: 10th, 25th, 50th, 75th, 90th percentiles.
    alive_now: {
      n: alive.length, percentiles: [10, 25, 50, 75, 90],
      reserve_usd: q(alive.map(t => t.reserve)), v24_usd: q(alive.map(t => t.v24)),
      trades24: q(alive.map(t => t.trades24)), trades_unknown: alive.filter(t => !Number.isFinite(t.trades24)).length,
      active_windows_24h: windows,
    },
  };
}

// The log lines to check rule_test by, including that the current rule's row reproduces the scene's own counts.
function logRuleTest(snapshot) {
  const rt = snapshot.rule_test, W = snapshot.window_days;
  const T = snapshot.tokens, fairT = T.filter(t => t.f || t.L >= W - 14), el = fairT.filter(t => t.L <= W - 7);
  const alive = T.filter(t => t.D === null).length, lasted = el.filter(t => t.D === null || t.D - t.L > 7).length;
  const ok = rt.still_trading.w1.all[0] === alive && rt.lasted_week.w1.all[0] === lasted && rt.judged.all === el.length;
  console.log(`rule_test (liquidity bars ${rt.liquidity_usd.join(' / ')}; lasted a week out of ${rt.judged.all} judged fairly). Current rule row matches the snapshot: ${ok ? 'yes' : `NO (snapshot: ${alive} still trading, ${lasted} of ${el.length} lasted a week)`}`);
  for (const k of Object.keys(rt.activity)) console.log(`  ${k.padEnd(7)} still trading ${rt.still_trading[k].all.join(' / ')}; lasted a week ${rt.lasted_week[k].all.join(' / ')}`);
  const a = rt.alive_now;
  console.log(`  still trading now (${a.n}), 10/25/50/75/90th percentiles: liquidity ${a.reserve_usd?.join(' / ')}; v24 ${a.v24_usd?.join(' / ')}; trades24 ${a.trades24?.join(' / ') ?? 'unknown'} (${a.trades_unknown} unknown); active windows in 24h ${JSON.stringify(a.active_windows_24h)}`);
}

function downsample(a, n) {
  if (a.length <= n) return a;
  const out = Array(n).fill(0);
  a.forEach((v, i) => { out[Math.min(n - 1, Math.floor(i * n / a.length))] += v; });
  return out;
}

main().catch(e => { console.error('\nFAILED: ' + redact(e.stack || e.message)); process.exit(1); });
