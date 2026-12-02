#!/usr/bin/env node
// Builds data/snapshot.json for SHED from the CoinGecko API (Analyst plan or above).
//
//   node scripts/fetch-snapshot.mjs                 full run (about 6,000 calls, 60 days)
//   node scripts/fetch-snapshot.mjs --limit 40      quick test run
//
// Options: --days 60  --per-day 20  --windows 4  --limit 0  --out data/snapshot.json
// The API key comes from COINGECKO_API_KEY in the environment or in .env. It is never written to the snapshot.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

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
const FRESH_PER_HOUR = +(args['fresh-per-hour'] ?? 4);   // per launchpad

const RULES = {
  alive_reserve_usd: 1000,  // main pool must hold at least this much liquidity
  active_volume_usd: 1000,  // a 4-hour candle with at least this volume counts as trading (filters out bot dust)
  quiet_hours: 24,          // no trading for this long means the token has dropped off
};

// Loosening (the pale phase before a scale falls): from the end of the last 4-hour candle in which the
// token traded at least active_volume_usd and at least this share of its own peak candle, until it
// dropped off. Only for tokens that dropped off; still-trading tokens are never loose. Display only.
const LOOSE = { share_of_peak: 0.1 };

const LAUNCHPADS = [
  { id: 'pump-fun', name: 'Pump.fun' },
  { id: 'raydium-launchlab', name: 'LetsBonk (Raydium LaunchLab)' },
  { id: 'meteora-dbc', name: 'Meteora DBC' },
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
async function checkDexes() {
  const ids = new Set();
  let complete = false;
  for (let page = 1; page <= 30; page++) {
    let res;
    try { res = await cg('/onchain/networks/solana/dexes', { page }); }
    catch (e) { console.log(`Dex list stopped at page ${page}: ${e.message}`); complete = page > 1; break; }
    const rows = res?.data || [];
    rows.forEach(d => ids.add(d.id));
    if (rows.length === 0) { complete = true; break; }
  }
  console.log(`Listed ${ids.size} Solana dex ids${complete ? '' : ' (list may be incomplete)'}`);
  if (!ids.size) return; // couldn't list them; keep the defaults
  const lookalikes = [...ids].filter(id => /pump|bonk|launch|dbc|boop|moon|believe|bags|heaven|letsbonk|jup/i.test(id));
  console.log(`Solana dex ids that look like launchpads: ${lookalikes.join(', ') || 'none'}`);
  if (!complete) return; // only drop launchpads when we know the full list
  for (let i = LAUNCHPADS.length - 1; i >= 0; i--) {
    if (!ids.has(LAUNCHPADS[i].id)) { console.log(`Skipping ${LAUNCHPADS[i].name}: dex id "${LAUNCHPADS[i].id}" not found`); LAUNCHPADS.splice(i, 1); }
  }
}

async function main() {
  const now = Date.now();
  try { await checkDexes(); } catch (e) { console.log(`Launchpad check skipped: ${e.message}`); }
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
      if (d === 0 && ![...launches.values()].some(t => t.lp === lp.id)) { console.log(`\nNo pools found for dex id "${lp.id}", skipping it.`); break; }
    }
    process.stdout.write('\n');
  }

  // 1b. Follow launches from birth. Listings drop dead pools over time, so a look-back sample
  //     over-represents survivors. Fresh launches are recorded now and re-checked on every run.
  const registry = existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : { started_at: new Date(now).toISOString(), tokens: {} };
  let added = 0;
  for (const lp of LAUNCHPADS) {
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

  // 2. Find each token's main pool today. A graduated token moves to a new DEX pool.
  const list = [...launches.values()];
  for (const group of chunk(list, 30)) {
    const res = await cg(`/onchain/networks/solana/tokens/multi/${group.map(t => t.mint).join(',')}`, { include: 'top_pools' });
    const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x.attributes]));
    for (const tok of res?.data || []) {
      const t = launches.get(tok.attributes?.address || addr(tok.id));
      if (!t) continue;
      let best = null;
      for (const ref of tok.relationships?.top_pools?.data || []) {
        const p = pools.get(ref.id);
        if (p && (!best || +p.reserve_in_usd > +best.reserve_in_usd)) best = p;
      }
      t.mainPool = best?.address || t.launchPool;
      t.reserve = +(best?.reserve_in_usd || 0);
    }
  }
  console.log(`Main pools found, ${calls} calls`);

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
  let done = 0;
  for (const t of list) {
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
    const alive = t.reserve >= RULES.alive_reserve_usd && lastActive !== null && lastActive >= now - RULES.quiet_hours * HOUR;
    const death = alive ? null : Math.min(now, Math.max(t.created + HOUR, lastActive !== null ? lastActive + 4 * HOUR : t.created + HOUR));
    const life = series.filter(([ts]) => death === null || ts <= death);
    const maxHigh = Math.max(0, ...life.map(([, x]) => x.h));
    const lastClose = life.length ? life[life.length - 1][1].c : 0;
    const graduated = t.mainPool && t.mainPool !== t.launchPool;
    t.alive = alive; t.death = death;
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
    if (++done % 50 === 0) process.stdout.write(`\rHistories: ${done}/${list.length}, ${calls} calls`);
  }
  process.stdout.write('\n');

  // 4. Write the snapshot and the registry.
  if (!LIMIT) { mkdirSync(dirname(REGISTRY), { recursive: true }); writeFileSync(REGISTRY, JSON.stringify(registry)); }
  const day = ts => +((ts - windowStart) / DAY).toFixed(4);
  const snapshot = {
    generated_at: new Date(now).toISOString(),
    window_start: new Date(windowStart).toISOString(),
    window_days: DAYS,
    source: 'CoinGecko API (onchain megafilter, tokens multi, token OHLCV)',
    method: { per_launchpad_per_day: PER_DAY, windows_per_day: WINDOWS },
    rules: RULES,
    loosening: LOOSE,
    followed_since: registry.started_at,
    launchpads: LAUNCHPADS.map(lp => ({ ...lp, sampled: list.filter(t => t.lp === lp.id).length })),
    tokens: list.filter(t => t.created >= windowStart).sort((a, b) => a.created - b.created).map(t => ({
      s: t.symbol, n: t.name, m: t.mint, lp: t.lp, p: t.mainPool,
      L: day(t.created), D: t.death === null ? null : day(t.death), S: t.loose === null ? null : day(t.loose),
      c: t.cause, pk: Math.round(t.peak), r: Math.round(t.reserve), v: t.series.map(Math.round),
      ...(t.followed ? { f: 1 } : {}),
    })),
    api_calls: calls,
  };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(snapshot));
  const alive = snapshot.tokens.filter(t => t.D === null).length;
  console.log(`Wrote ${OUT}: ${snapshot.tokens.length} tokens, ${alive} still trading, ${calls} API calls.`);
}

function downsample(a, n) {
  if (a.length <= n) return a;
  const out = Array(n).fill(0);
  a.forEach((v, i) => { out[Math.min(n - 1, Math.floor(i * n / a.length))] += v; });
  return out;
}

main().catch(e => { console.error('\nFAILED: ' + (e.stack || e.message)); process.exit(1); });
