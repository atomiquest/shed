#!/usr/bin/env node
// The survivors census (docs/PLAN.md, item 0c: "Census scope", "Census test result", "Census test 2 result", and the
// decision row "Survivors census: Pump.fun, one dated run, after a test (4 Dec)"). One dated run, started by hand
// through .github/workflows/census.yml, never by a push or a schedule. Writes data/census.json; nothing on the page
// reads it yet (the page line is a second step, after the run).
//
// What it counts, for one cut (the run's start, to the minute):
//   M  Pump.fun launches made from 1 Nov 00:00 UTC to the cut that are "still trading" at the run by the scene's rule
//      B, judged as scripts/fetch-snapshot.mjs judges (below). A lower bound: "at least M". K of them were launched
//      more than 7 days before the cut.
//   N  Pump.fun launches made in the same span, counted on Solana by the October method (scripts/sample-30day.mjs):
//      every successful signature of Pump.fun's mint authority, times the share of them that are creations, measured
//      on a seeded random sample of those transactions read in full. "About N", with a 95% interval.
//
// Steps, in the order they run (CoinGecko calls; the cap protects the earlier steps):
//   lists     /onchain/pools/megafilter for the pump-fun and the pumpswap dex, 24-hour volume at least $2,500 (rule B's
//             volume is the token's across its pools, megafilter's a pool's: a token over $5,000 on those two dexes has
//             a pool over $2,500), created since 1 Nov (one age bound, a few minutes wide, then cut in code by
//             pool_created_at: the age filter's clock runs up to 41 s behind, census test 2), sorted by creation time,
//             every page to a short one. Read twice (two passes); a pool either pass lists is a candidate. About 770 to
//             960 calls (census test, 4 Dec 15:23 UTC: 256 to 320 pages and 128 to 160).
//   identity  which candidates are Pump.fun launches, and when: the Pump.fun curve is derived from the mint with no
//             call (census-probe.mjs, curveOf); a pump-fun row at that address is the launch pool itself; for the
//             rest, pools/multi on the derived curves, 50 a call. Launch time = the curve's pool_created_at. Kept: a
//             curve CoinGecko lists as pump-fun, created from 1 Nov to the cut.
//   tokens    tokens/multi with top_pools, 30 a call (as the scene): volume_usd.h24, CoinGecko's main pool (the top pool
//             with the most liquidity) and its reserve, the top pools' 24-hour trades.
//   liquidity every token at the volume bar ($5,000 on volume_usd.h24) read on Solana (lib/onchain-liquidity.js,
//             SOLANA_RPC_URL; quote prices from CoinGecko's token_price) and judged by judgeLiquidity(), with SHED's
//             remembered reading where data/registry.json has the token.
//   lists2    the token's own pool list (tokens/{address}/pools) for every token the read left under the bar after
//             it left its curve, and every token whose read failed; read again where the list names a pool not read.
//   candles   for every token still in (liquidity at the bar or unknown): the scene's candle check. volume_usd.h24 is
//             believed only up to 1.5 times the 4-hour candles of the last 28 hours: the token chart first (one call;
//             if that backs it, every pool the scene would add only backs it more), else the token's pools by address
//             as the scene reads them (its list, then up to 3 more), else the candles of the last 24 hours are v24.
//   signs     the scene's four warning signs for every token trading (M and the liquidity-unknown ones): one
//             tokens/{address}/info call, and the token's pool list where it was not read and calls are left. The
//             sign authority from the token's mint account on Solana (lib/onchain-mint.js, from 6 Dec: one batched
//             getMultipleAccounts read, 100 mints a call, counted against the RPC cap), CoinGecko's two fields where
//             that read fails. data/census.json (4 Dec) was made before this and read CoinGecko's fields.
//   count     N on Solana (no CoinGecko call).
//
//   node scripts/census.mjs                          the real run (COINGECKO_API_KEY in the environment or .env;
//                                                    SOLANA_RPC_URL in the environment or .env, else the public RPC)
//   node scripts/census.mjs --base http://127.0.0.1:PORT/api/v3 --rpc-base http://127.0.0.1:PORT/rpc --out /tmp/x.json
//                                                    offline test against a local stub: loopback only, --out required,
//                                                    the key from the environment only (never .env)
// Options: --cap 4800 (CoinGecko calls, never above 6000; the scope's estimate for this run)  --rpc-cap 6000 (Solana RPC calls, never above 12000)
//          --sample 1000 (transactions read for N's creation share)  --max-minutes 150  --out data/census.json
//          --no-count (skip N; the file then says it is not complete)
//   node scripts/census.mjs --n-only --cut 2026-12-04T21:41:00Z --in data/census.json --out data/census.json
//                                                    N alone again for the same cut (a fixed past span: the same count),
//                                                    no CoinGecko call and no key needed: fills launches and the headline's
//                                                    n, n_low, n_high, n_is_complete, complete and incomplete_because, and
//                                                    leaves every other field byte-identical. Offline: add --rpc-base.
//
// Secrets: the CoinGecko key and SOLANA_RPC_URL (its URL holds a key) are never printed, logged or written: every line
// logged and the output pass through redact(), and the output is checked for both before it is written. Exit 0 only
// when the file is written; the file says whether it is complete (complete, incomplete_because).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readLiquidity, judgeLiquidity, parseTokenPrices, ONCHAIN_RULE, TOKEN_PRICE_MAX } from '../lib/onchain-liquidity.js';
import { SINCE, CENSUS_FLOOR, PAGE, isKey, curveOf, pumpSwapPoolOf } from './census-probe.mjs';
import { readMints, authoritySign, MINT_RULE } from '../lib/onchain-mint.js';

const HOUR = 3600e3, DAY = 24 * HOUR, MIN = 60e3;
const CANDLE = 4 * HOUR, WINDOW = 24 * HOUR;
// Rule B and the warning signs, as scripts/fetch-snapshot.mjs has them (RULES, WARN, POOLS, ONCHAIN). Copied, because
// that script runs its main() when imported; checked at the start of every run against data/snapshot.json's rules and
// warning_signs.thresholds (the scene's last run), and the file says whether they match.
const RULE = { alive_reserve_usd: 5000, volume_24h_usd: 5000, liquidity_unknown_below_usd: 10, h24_max_over_candles: 1.5 };
const WARN = { vol_liq_over: 50, trades_min: 1000, trades_per_trader_over: 100, holders_under: 50, holders_min: 2, holders_max_age_hours: 24, holders_net_buyers_over: 2 };
const POOLS_READ_MAX = 9;      // POOLS.read_max: pools of one launch read by address for its candles
const ONCHAIN = { max_pools: 20, call_ms: 10000, pause_public_ms: 450, pause_ms: 50, batch: 150, batch_seconds: 120 };
const MINT_READ = { max_mints: 2000, max_seconds: 120 }; // the scene's MINT_READ, sized for the census (about 3 calls for 305 tokens)
// The census's own settings.
const HARD_CAP = 6000, HARD_RPC_CAP = 12000;
const GAP_MS = 150;            // the main script's pacing: about 400 calls a minute, under the plan's 500
const MARGIN_H = 0.05;         // the age bound asks 3 minutes past 1 Nov; pool_created_at cuts in code
const MAX_PAGE = 1000;
const BUDGET = { lists: 1400, identity: 200, tokens: 500, prices: 20 }; // the rest share what is left of the cap
const LISTS2_SHARE = 0.4;      // lists2 may use this share of what is left after the liquidity step,
const CANDLE_RESERVE = 1.5;    // after keeping this many calls per token still in for the candle check
const PUMP_MINT_AUTHORITY = 'TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM'; // scripts/sample-30day.mjs
const PUMP_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const COMMON_QUOTES = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';
// getTransaction for N's sample. Version 1: the RPC answers -32015 (not supported by the requesting client) for every
// version-1 transaction asked with 0, and most of the mint authority's transactions are version 1 now (public RPC, 4 Dec:
// 11 of 12 recent ones; lib/onchain-marks.js asks with 1 for the same reason).
const TX_OPTS = { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'finalized' };
// JSON-RPC error codes retried: the node or the provider busy, behind or rate limiting (in full), or a slot or history a
// different node behind the provider may hold (twice). Any other code (-32015, -32602 ...) is an answer: not retried.
const RPC_RETRY = [-32005, -32603, -32002, -32004, -32014, -32016, -32019, -32429];
const RPC_RETRY_FEW = [-32001, -32007, -32009, -32011];
const READ_SHARE = 0.9, WEEK_MIN_SAMPLED = 20; // N only when 90% of the sample is read, overall and in every week with 20 or more sampled

const sleep = ms => new Promise(r => setTimeout(r, ms));
const memo = f => { const c = new Map(); return k => { if (!c.has(k)) c.set(k, f(k)); return c.get(k); }; };
const curve = memo(curveOf), swapPool = memo(pumpSwapPoolOf); // addresses derived from a mint, with no call
const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const addr = id => String(id || '').replace(/^solana_/, '');
const num = v => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) ? n : NaN; };
const round = v => (Number.isFinite(v) ? Math.round(v) : null);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const asCount = v => ((typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) && Number.isSafeInteger(+v) && +v >= 0 ? +v : NaN);
const symbolOf = s => (typeof s === 'string' ? s.slice(0, 32) : null);
const poolRow = p => ({
  address: p?.attributes?.address ?? null, dex: p?.relationships?.dex?.data?.id ?? null,
  created: Date.parse(p?.attributes?.pool_created_at), v24: num(p?.attributes?.volume_usd?.h24), reserve: num(p?.attributes?.reserve_in_usd),
  base: addr(p?.relationships?.base_token?.data?.id), quote: addr(p?.relationships?.quote_token?.data?.id),
  launchpad_details: p?.attributes?.launchpad_details && typeof p.attributes.launchpad_details === 'object' ? p.attributes.launchpad_details : null,
});
function readEnvFile() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}
let redactOut = s => String(s ?? '').replace(/https?:\/\/\S+/g, '[url]'); // main() swaps in its redact(), which also removes both secrets
class Stop extends Error {}       // the call cap, the RPC cap, the time limit or a refused key: nothing more is asked of that service
class StepStop extends Error {}   // this step's own budget: later steps still run
class TokenFail extends Error {}  // one token could not be judged in full: it is left out of every count, with the reason
class RpcFail extends Error { constructor(method, reason) { super(`${method}: ${reason}`); this.reason = reason; } } // reason: a status or a code, never a reply's text

// ---------------------------------------------------------------------------------------------
// The scene's functions, copied from scripts/fetch-snapshot.mjs (same names, same logic)
// ---------------------------------------------------------------------------------------------
function authority(v, kinds) {
  const tally = k => kinds.set(k, (kinds.get(k) || 0) + 1);
  if (v === null || v === undefined) { tally('null'); return null; }
  const raw = String(v).trim(), low = raw.toLowerCase();
  if (low === 'no' || low === 'false' || low === 'none') { tally(low); return 'no'; }
  if (low === 'yes' || low === 'true') { tally(low); return 'yes'; }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(raw)) { tally('an address'); return 'yes'; }
  tally(`other: ${JSON.stringify(low.slice(0, 24).replace(/[^\x20-\x7e]/g, '?'))}`);
  return null;
}
function listedPool(row, mint) {
  const a = row?.attributes || {}, rel = row?.relationships || {}, tx = a.transactions?.h24;
  const buys = asCount(tx?.buys), sells = asCount(tx?.sells);
  const base = addr(rel.base_token?.data?.id), quote = addr(rel.quote_token?.data?.id);
  return {
    address: a.address, name: typeof a.name === 'string' ? a.name : '', dex: typeof rel.dex?.data?.id === 'string' ? rel.dex.data.id : '',
    vol24: parseFloat(a.volume_usd?.h24), trades: Number.isFinite(buys) && Number.isFinite(sells) ? buys + sells : NaN,
    buyers: asCount(tx?.buyers), sellers: asCount(tx?.sellers), traders: asCount(tx?.unique_traders),
    side: base === mint ? 'base' : quote === mint ? 'quote' : null,
  };
}
function tradeFacts(t) {
  const said = (Array.isArray(t.listed) ? t.listed : []).filter(p => Number.isFinite(p.trades));
  if (!said.length) return { from: 'multi', pools: 0, trades: t.trades24, busiest: t.busiest, net: null };
  const vol = p => (Number.isFinite(p.vol24) ? p.vol24 : -1);
  const busiest = said.reduce((a, b) => (vol(b) > vol(a) || (vol(b) === vol(a) && b.trades > a.trades) ? b : a));
  const nets = said.filter(p => Number.isFinite(p.buyers) && Number.isFinite(p.sellers)).map(p => p.buyers - p.sellers);
  return { from: 'list', pools: said.length, trades: said.reduce((n, p) => n + p.trades, 0), busiest, net: nets.length ? Math.max(...nets) : null };
}
function warningFacts(t, a, now, kinds, m) {
  const w = {};
  const g = typeof a.gt_score === 'string' ? parseFloat(a.gt_score) : a.gt_score;
  if (typeof g === 'number' && Number.isFinite(g) && g >= 0 && g <= 100) w.gt = Math.round(g * 10) / 10;
  const h = a.holders && typeof a.holders === 'object' ? a.holders : null;
  const hold = asCount(h?.count);
  if (Number.isFinite(hold)) {
    w.hold = hold;
    const at = typeof h.last_updated === 'string' ? Date.parse(h.last_updated) : NaN;
    if (Number.isFinite(at)) w.ha = Math.max(0, Math.round((now - at) / HOUR * 10) / 10);
  }
  const ma = authority(a.mint_authority, kinds.mint), fa = authority(a.freeze_authority, kinds.freeze);
  if (m && m.ok) {
    w.ma = m.ma; w.fa = m.fa; w.ao = 'chain';
    if (m.tx.length) w.tx = [...m.tx];
    if (Number.isFinite(m.fee)) w.fee = m.fee; // basis points: with the sign (fee in tx), or a fact when fixed
    if (m.fee_fixed) w.feefix = 1;             // no one can change that fee: a fact for the card, not a sign
    if (m.fee_lp) { w.feelp = m.fee_lp; if (m.fee_curve) w.feecv = 1; } // the launchpad's own setting: a fact, not a sign (lib/launchpad-accounts.js)
  } else {
    if (ma) w.ma = ma;
    if (fa) w.fa = fa;
    if (ma || fa) w.ao = 'coingecko';
  }
  const f = tradeFacts(t);
  if (Number.isFinite(f.trades)) w.t24 = f.trades;
  if (f.busiest) {
    if (Number.isFinite(f.busiest.buyers)) w.b24 = f.busiest.buyers;
    if (Number.isFinite(f.busiest.sellers)) w.s24 = f.busiest.sellers;
    if (Number.isFinite(f.busiest.traders)) w.u24 = f.busiest.traders;
    if (Number.isFinite(f.trades) && f.busiest.trades !== f.trades) w.tm24 = f.busiest.trades;
  }
  if (f.from === 'list') w.np = f.pools;
  if (Number.isFinite(f.net) && !(Number.isFinite(w.b24) && Number.isFinite(w.s24) && f.net <= w.b24 - w.s24)) w.nb24 = f.net;
  const r = Math.round(t.liq), v24 = Math.round(t.v24);
  if (t.lq !== 'unknown' && r > 0 && Number.isFinite(v24)) w.vl = Math.round(v24 / r * 10) / 10;
  return w;
}
const netBuyers = w => (Number.isFinite(w.b24) && Number.isFinite(w.s24) ? w.b24 - w.s24 : NaN);
const holdersContradicted = w => Number.isFinite(w.hold) && netBuyers(w) > WARN.holders_net_buyers_over * w.hold;
function warningSignsOf(w) {
  const ws = [], wu = [];
  if (!Number.isFinite(w.vl)) wu.push('vol_liq'); else if (w.vl > WARN.vol_liq_over) ws.push('vol_liq');
  const pt = Number.isFinite(w.tm24) ? w.tm24 : w.t24, bs = w.b24 + w.s24;
  if (!Number.isFinite(pt) || !Number.isFinite(bs) || (bs === 0 && pt > 0)) wu.push('few_traders');
  else if (pt >= WARN.trades_min && pt > WARN.trades_per_trader_over * bs) ws.push('few_traders');
  const few = w.hold < WARN.holders_under;
  if (!(w.hold >= WARN.holders_min) || !(w.ha <= WARN.holders_max_age_hours) || (few && holdersContradicted(w))) wu.push('few_holders'); else if (few) ws.push('few_holders');
  const au = authoritySign(w);
  if (au === 'met') ws.push('authority'); else if (au === 'unmeasured') wu.push('authority');
  return { ws, wu };
}
const infoSaid = a => Number.isFinite(asCount(a?.holders?.count)) || [a?.mint_authority, a?.freeze_authority].some(v => authority(v, new Map()) !== null);
// Two series from the same pool: totals within 2% and the same busiest candle (samePool in the scene).
function samePool(a, b) {
  const sum = s => s.reduce((n, [, x]) => n + x.v, 0), top = s => s.reduce((m, c) => (c[1].v > (m?.[1].v ?? -1) ? c : m), null)?.[0];
  const sa = sum(a), sb = sum(b);
  return Math.abs(sa - sb) <= 0.02 * Math.max(sa, sb) + 1 && top(a) === top(b);
}
// [timestamp s, open, high, low, close, volume] rows to [[start ms, { v, h, c }], ...] by start, from the candle before launch.
function toSeries(rows, created, into = new Map()) {
  for (const [ts, , h, , c, v] of rows) {
    const k = ts * 1000; if (k < created - CANDLE) continue;
    const cur = into.get(k) || { v: 0, h: 0, c };
    cur.v += +v; cur.h = Math.max(cur.h, +h); cur.c = +c; into.set(k, cur);
  }
  return [...into.entries()].sort((a, b) => a[0] - b[0]);
}

// ---------------------------------------------------------------------------------------------
// N: seeded randomness (sfc32 from sha256(seed:purpose), as scripts/sample-30day.mjs), the creation parser, intervals
// ---------------------------------------------------------------------------------------------
function rng(seed, purpose) {
  const h = createHash('sha256').update(`${seed}:${purpose}`).digest();
  let a = h.readUInt32LE(0), b = h.readUInt32LE(4), c = h.readUInt32LE(8), d = h.readUInt32LE(12);
  const next = () => { a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0; let t = (a + b) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 15; i++) next();
  return next;
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58bytes(s) {
  let n = 0n;
  for (const ch of s) { const i = B58.indexOf(ch); if (i < 0) throw new Error('not base58'); n = n * 58n + BigInt(i); }
  const out = [];
  while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') out.push(0); else break; }
  return Buffer.from(out.reverse());
}
const DISC = Object.fromEntries(['create', 'create_v2'].map(n => [createHash('sha256').update(`global:${n}`).digest().subarray(0, 8).toString('hex'), n]));
// The Pump.fun creations in one transaction (getTransaction, json encoding): create or create_v2 of the Pump.fun program,
// top level or inner, with the mint at account 0, the mint authority at 1 and the mint's curve at 2. Failed: null.
export function pumpCreationsIn(tx) {
  const m = tx?.transaction?.message, meta = tx?.meta;
  if (!m || !Array.isArray(m.accountKeys) || !meta || meta.err) return null;
  const keys = [...m.accountKeys, ...(meta.loadedAddresses?.writable || []), ...(meta.loadedAddresses?.readonly || [])].map(k => (typeof k === 'string' ? k : k?.pubkey));
  const ixs = [...(m.instructions || []), ...(meta.innerInstructions || []).flatMap(g => g.instructions || [])];
  const mints = new Set();
  for (const ix of ixs) {
    if (keys[ix.programIdIndex] !== PUMP_PROGRAM || typeof ix.data !== 'string' || !Array.isArray(ix.accounts)) continue;
    let d; try { d = b58bytes(ix.data).subarray(0, 8).toString('hex'); } catch { continue; }
    if (!DISC[d]) continue;
    const acc = ix.accounts.map(i => keys[i]);
    if (acc[1] !== PUMP_MINT_AUTHORITY || !isKey(acc[0])) continue;
    mints.add(acc[0]);
  }
  return [...mints];
}
function wilson(k, n) {
  if (!n) return null;
  const z = 1.959964, p = k / n, z2 = z * z, den = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / den, half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / den;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}
// Creations per listed signature, from the transactions read: the mean and its 95% interval (Wilson when every
// transaction held 0 or 1 creation, else the normal interval of the mean).
export function creationShare(counts) {
  const n = counts.length; if (!n) return null;
  const sum = counts.reduce((s, x) => s + x, 0), mean = sum / n;
  if (counts.every(x => x === 0 || x === 1)) { const [lo, hi] = wilson(sum, n); return { mean, lo, hi, interval: 'Wilson 95%' }; }
  const sd = Math.sqrt(counts.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  return { mean, lo: Math.max(0, mean - 1.959964 * sd / Math.sqrt(n)), hi: mean + 1.959964 * sd / Math.sqrt(n), interval: 'normal 95% (some transactions held more than one creation)' };
}

// ---------------------------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------------------------
async function main() {
  const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
    return acc;
  }, []));
  const intArg = (k, def, max) => Math.max(1, Math.min(max, Number.isFinite(+args[k]) && +args[k] > 0 ? Math.floor(+args[k]) : def));
  const CAP = intArg('cap', 4800, HARD_CAP), RPC_CAP = intArg('rpc-cap', 6000, HARD_RPC_CAP), SAMPLE = intArg('sample', 1000, 3000);
  const MAX_MINUTES = intArg('max-minutes', 150, 170);
  const COUNT = args['no-count'] !== 'true';
  const N_ONLY = args['n-only'] === 'true';
  const loopback = u => { try { const h = new URL(u).hostname; return h === '127.0.0.1' || h === 'localhost'; } catch { return false; } };
  const STUB = args.base && args.base !== 'true' ? args.base : null;
  const RPC_STUB = args['rpc-base'] && args['rpc-base'] !== 'true' ? args['rpc-base'] : null;
  const TEST = !!(STUB || RPC_STUB);
  if (TEST) {
    // N alone calls no CoinGecko, so its offline test needs --rpc-base only
    if ((!N_ONLY && !STUB) || !RPC_STUB || (STUB && !loopback(STUB)) || !loopback(RPC_STUB)) { console.error('--base and --rpc-base are for the offline test only: both (--rpc-base alone with --n-only), and both on 127.0.0.1 or localhost.'); process.exit(1); }
    if (!args.out || args.out === 'true' || /(^|\/)data\/census\.json$/.test(args.out)) { console.error('A test run needs --out, and never writes data/census.json.'); process.exit(1); }
  }
  if (N_ONLY && (!COUNT || !args.cut || args.cut === 'true' || !args.in || args.in === 'true')) { console.error('--n-only needs --cut and --in (the dated run\'s file), and counts N: no --no-count.'); process.exit(1); }
  const BASE = STUB || 'https://pro-api.coingecko.com/api/v3';
  const OUT = args.out && args.out !== 'true' ? args.out : 'data/census.json';
  const envFile = TEST ? {} : readEnvFile(); // against a stub, nothing from .env (a real key never leaves for a local port)
  const KEY = N_ONLY ? '' : process.env.COINGECKO_API_KEY || envFile.COINGECKO_API_KEY || ''; // N alone never calls CoinGecko
  if (!KEY && !N_ONLY) { console.error('Missing COINGECKO_API_KEY. Copy .env.example to .env and add your key.'); process.exit(1); }
  const RPC_SET = TEST ? RPC_STUB : String(process.env.SOLANA_RPC_URL || envFile.SOLANA_RPC_URL || '').trim();
  const RPC_URL = TEST ? RPC_STUB : /^https:\/\/\S+$/.test(RPC_SET) ? RPC_SET : PUBLIC_RPC;
  const KEYED = RPC_URL !== PUBLIC_RPC;
  const RPC_LABEL = TEST ? 'stub' : KEYED ? 'SOLANA_RPC_URL' : 'public';
  const keyInUrl = (() => { try { const u = new URL(RPC_SET); return u.searchParams.get('api-key') || u.searchParams.get('apikey') || ''; } catch { return ''; } })();
  const SECRETS = [KEY, RPC_SET, keyInUrl].filter(s => s && s.length >= 6 && s !== PUBLIC_RPC);
  // Strips the key, the RPC URL, anything shaped like an api-key query, every URL but the public RPC's and
  // CoinGecko's, and the keyed provider's host name.
  const redact = s => {
    let t = String(s ?? '');
    for (const k of SECRETS) t = t.split(k).join('[redacted]');
    return t.replace(/(api[-_]?key|x_cg_pro_api_key)=[^&\s"'<>]+/gi, '[redacted]')
      .replace(/https?:\/\/[^\s"'<>]*/gi, u => (u.startsWith(PUBLIC_RPC) || /^https:\/\/(pro-api\.)?coingecko\.com\//.test(u) ? u : '[url]'))
      .replace(/[a-z0-9.-]*h[e]lius[a-z0-9.-]*/gi, '[rpc-host]');
  };
  const say = (...a) => console.log(redact(a.join(' ')));
  redactOut = redact;

  const T0 = Date.now(), DEADLINE = T0 + MAX_MINUTES * MIN;
  const CUT = N_ONLY ? Date.parse(args.cut) : Math.floor(T0 / MIN) * MIN; // launches before this count; N counts the same span
  const mins = () => ((Date.now() - T0) / MIN).toFixed(1);
  const V = RULE.volume_24h_usd, R = RULE.alive_reserve_usd, U = RULE.liquidity_unknown_below_usd;

  // ---- the scene's rules, as its last run wrote them ----
  let sceneCheck = { file: 'data/snapshot.json', read: false, match: null, differences: [] };
  try {
    const snap = JSON.parse(readFileSync('data/snapshot.json', 'utf8'));
    const want = { alive_reserve_usd: snap.rules?.alive_reserve_usd, volume_24h_usd: snap.rules?.volume_24h_usd, liquidity_unknown_below_usd: snap.rules?.liquidity_unknown_below_usd, h24_max_over_candles: snap.rules?.h24_max_over_candles, ...Object.fromEntries(Object.keys(WARN).map(k => [`warn.${k}`, snap.warning_signs?.thresholds?.[k]])) };
    const have = { ...RULE, ...Object.fromEntries(Object.entries(WARN).map(([k, v]) => [`warn.${k}`, v])) };
    sceneCheck = { file: 'data/snapshot.json', read: true, scene_run: snap.generated_at ?? null, scene_v24_source: snap.v24_source ?? null, liquidity_precedence_matches: snap.rules?.liquidity_precedence === ONCHAIN_RULE.precedence,
      differences: Object.keys(have).filter(k => want[k] !== have[k]).map(k => `${k}: census ${have[k]}, scene ${want[k]}`) };
    sceneCheck.match = !sceneCheck.differences.length && sceneCheck.liquidity_precedence_matches;
  } catch { /* not read: recorded */ }
  let registry = {};
  try { registry = JSON.parse(readFileSync('data/registry.json', 'utf8')).tokens || {}; } catch { /* the census runs without it */ }
  if (!N_ONLY) say(`Census: Pump.fun launches from ${iso(SINCE)} to ${iso(CUT)}. CoinGecko cap ${CAP} calls, RPC cap ${RPC_CAP} (${RPC_LABEL}), ${MAX_MINUTES} min. Scene rules ${sceneCheck.match === true ? 'match' : `DO NOT MATCH (${sceneCheck.differences.join('; ') || (sceneCheck.read ? 'liquidity precedence' : 'snapshot not read')})`}.`);

  // ---- CoinGecko: one call, the probes' cg (pacing, retries, stops) ----
  let calls = 0, lastCall = 0, retries = 0, refusedInARow = 0, downInARow = 0, cgStopped = null;
  const byStep = {}, steps = {};
  let step = null;
  async function cg(path, params = {}) {
    if (cgStopped) throw new Stop(cgStopped);
    const url = `${BASE}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
    let last = { status: 0, body: null, error: 'not sent' };
    for (let attempt = 0; attempt < 4; attempt++) {
      const over = calls >= CAP ? `CoinGecko call cap of ${CAP} reached` : Date.now() > DEADLINE ? `time limit of ${MAX_MINUTES} minutes reached` : null;
      if (over && attempt === 0) { cgStopped = over; throw new Stop(over); }
      if (step && step.used >= step.budget && attempt === 0) throw new StepStop(`step budget of ${step.budget} calls reached`);
      if (over || (step && step.used >= step.budget)) break;
      const wait = lastCall + (STUB ? 5 : GAP_MS) - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall = Date.now(); calls++; if (attempt) retries++;
      if (step) { step.used++; bump(byStep, step.name); }
      try {
        const res = await fetch(url, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
        const text = await res.text();
        let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
        last = { status: res.status, body: res.ok ? body : null, error: res.ok ? (body === null ? 'reply was not JSON' : null) : redact(text.slice(0, 160)) };
        refusedInARow = res.status === 401 || res.status === 403 ? refusedInARow + 1 : 0;
        if (res.status !== 429 && res.status < 500) break;
      } catch (e) { last = { status: 0, body: null, error: e?.name === 'TimeoutError' ? 'timeout' : 'network error' }; }
      if (attempt < 3) await sleep(STUB ? 20 : 1000 * 2 ** attempt);
    }
    downInARow = last.status === 0 || last.status === 429 || last.status >= 500 ? downInARow + 1 : 0;
    if (refusedInARow >= 5) { cgStopped = `CoinGecko refused the key or the plan ${refusedInARow} times in a row (HTTP ${last.status})`; throw new Stop(cgStopped); }
    if (downInARow >= 5) { cgStopped = `CoinGecko did not answer ${downInARow} calls in a row (HTTP ${last.status})`; throw new Stop(cgStopped); }
    return last;
  }
  async function runStep(name, budget, fn) {
    const into = steps[name] = { budget, calls: 0, stopped: null };
    step = { name, budget: Math.max(0, Math.floor(budget)), used: 0 };
    const t = Date.now();
    try { await fn(into); }
    catch (e) {
      into.stopped = e instanceof Stop || e instanceof StepStop ? e.message : `error: ${redact(e?.message || e).slice(0, 160)}`;
      if (!(e instanceof Stop || e instanceof StepStop)) say(`Step ${name} failed: ${redact(e?.stack || e).slice(0, 400)}`);
    }
    into.calls = step.used; into.seconds = +((Date.now() - t) / 1000).toFixed(1); step = null;
    say(`Step ${name}: ${into.calls} CoinGecko calls${into.stopped ? `, stopped (${into.stopped})` : ''}; ${calls} of ${CAP} so far, ${rpcCalls} RPC calls (${mins()} min)`);
  }
  const left = () => Math.max(0, CAP - calls);

  // ---- Solana RPC: the counted fetch the liquidity module uses, and a client for N's listing ----
  let rpcCalls = 0, rpcStopped = null, rpcRefusedInARow = 0;
  const libFetch = (u, o) => {
    if (rpcCalls >= RPC_CAP) { rpcStopped = rpcStopped || `RPC call cap of ${RPC_CAP} reached`; return Promise.reject(new Error('cap')); }
    rpcCalls++; return fetch(u, o);
  };
  // every attempt that did not answer, by method and reason (a status or a code; never the URL or a reply's text)
  const rpcSt = { calls: 0, failures: 0, rate_limited: 0, by_method: {}, not_answered_by_reason: {} }, rpcLast = {};
  async function rpc(method, params, tries = 6) {
    let why = 'not sent';
    const pause = a => sleep(TEST ? 10 : 2000 * 2 ** Math.min(a, 4));
    for (let a = 0; a < tries; a++) {
      if (rpcCalls >= RPC_CAP) { rpcStopped = rpcStopped || `RPC call cap of ${RPC_CAP} reached`; throw new Stop(rpcStopped); }
      if (Date.now() > DEADLINE) throw new Stop(`time limit of ${MAX_MINUTES} minutes reached`);
      const k = KEYED ? '*' : method, gap = TEST ? 0 : KEYED ? 120 : 1100;
      const wait = (rpcLast[k] || 0) + gap - Date.now();
      if (wait > 0) await sleep(wait);
      rpcLast[k] = Date.now(); rpcCalls++; rpcSt.calls++; bump(rpcSt.by_method, method);
      let res, j = null;
      try {
        res = await fetch(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(90e3) });
        rpcRefusedInARow = res.status === 401 || res.status === 403 ? rpcRefusedInARow + 1 : res.ok ? 0 : rpcRefusedInARow;
        if (res.status === 429 || res.status >= 500) {
          why = res.status === 429 ? 'rate limited' : `HTTP ${res.status}`; if (res.status === 429) rpcSt.rate_limited++; else rpcSt.failures++;
          bump(rpcSt.not_answered_by_reason, `${method}: ${why}`);
          const ra = +res.headers.get('retry-after'); await sleep(TEST ? 10 : (ra > 0 ? ra * 1000 : 2000 * 2 ** Math.min(a, 4)) + 300); continue;
        }
        try { j = JSON.parse(await res.text()); } catch { /* not JSON */ }
      } catch (e) { why = e?.name === 'TimeoutError' ? 'timeout' : 'network error'; rpcSt.failures++; bump(rpcSt.not_answered_by_reason, `${method}: ${why}`); await pause(a); continue; }
      if (!res.ok || !j || j.error) {
        rpcSt.failures++;
        const code = j?.error && Number.isSafeInteger(Number(j.error.code)) ? Number(j.error.code) : null;
        why = `HTTP ${res.status}${code !== null ? `, code ${code}` : j?.error ? ', error without a code' : ''}${j ? '' : ', reply not JSON'}`;
        bump(rpcSt.not_answered_by_reason, `${method}: ${why}`);
        if (res.ok && code !== null && (RPC_RETRY.includes(code) || (RPC_RETRY_FEW.includes(code) && a < 2))) { await pause(a); continue; }
        break; // an answer: a 4xx, an error code that won't change, or a reply that is not JSON-RPC
      }
      return j.result;
    }
    throw new RpcFail(method, why); // never the URL or a reply's text
  }

  // ---- N on Solana: the count's object, and the count (the full run and --n-only share both) ----
  const newCount = size => ({ method: `Every successful signature of Pump.fun's mint authority (${PUMP_MINT_AUTHORITY}) with a block time from ${iso(SINCE)} to ${iso(CUT)}, listed with getSignaturesForAddress (1,000 a page, newest first), times the creations per signature measured on a seeded random sample of those signatures (a reservoir of ${size}), each read in full with getTransaction: Pump.fun create or create_v2 instructions naming that authority. Failed signatures are dropped. The October method (scripts/sample-30day.mjs); the interval is the sample's.`,
    reading: `getTransaction with maxSupportedTransactionVersion 1 (version-1 transactions are refused when asked with 0); busy, behind or rate-limiting replies retried with backoff, slot or history errors twice, a null result twice; every transaction left unread then tried once more after a pause. N is given only when at least ${READ_SHARE * 100}% of the sample is read, overall and in every week (7 days from ${iso(SINCE).slice(0, 10)}) with ${WEEK_MIN_SAMPLED} or more sampled: unreadable transactions bunched in time would bias the share. Why each one was not read: sample.unreadable_by_reason (a status or code, never a reply's text).`,
    ran: false, complete: false, stopped: null, pages: 0, signatures_ok: 0, failed_dropped: 0, no_block_time: 0, listed_back_to: null, per_day: {},
    sample: { size: 0, read: 0, unreadable: 0, creations: 0, not_creation: 0, more_than_one: 0, seed: `shed-census-${iso(CUT)}` },
    n: null, n_low: null, n_high: null, interval: null, rpc: RPC_LABEL });
  const weekOf = ms => iso(SINCE + Math.floor((ms - SINCE) / (7 * DAY)) * 7 * DAY).slice(0, 10);
  // one sampled transaction: { cs: creations, version } or { why }
  async function readOne(sig) {
    for (let k = 0; ; k++) {
      let tx;
      try { tx = await rpc('getTransaction', [sig, TX_OPTS]); }
      catch (e) { if (e instanceof Stop) throw e; return { why: e instanceof RpcFail ? e.reason : 'error' }; }
      if (tx === null || tx === undefined) { if (k < 2) { await sleep(TEST ? 5 : 2000); continue; } return { why: 'null result' }; }
      const cs = pumpCreationsIn(tx);
      if (cs) return { cs, version: tx.version === undefined ? 'none' : String(tx.version).slice(0, 12) };
      return { why: tx.meta?.err ? 'transaction failed (meta.err)' : 'reply without its transaction or meta' };
    }
  }
  async function countLaunches(count, SIZE) {
    count.ran = true;
    const draw = rng(count.sample.seed, 'reservoir'), reservoir = [];
    let seen = 0, before = undefined;
    try {
      for (;;) {
        if (Date.now() > DEADLINE) throw new Stop(`time limit of ${MAX_MINUTES} minutes reached`);
        const page = await rpc('getSignaturesForAddress', [PUMP_MINT_AUTHORITY, { limit: 1000, ...(before ? { before } : {}) }]);
        count.pages++;
        if (!Array.isArray(page) || !page.length) break;
        for (const s of page) {
          if (!s?.blockTime) { count.no_block_time++; continue; }
          const ms = s.blockTime * 1000;
          if (ms >= CUT || ms < SINCE) continue;
          if (s.err) { count.failed_dropped++; continue; }
          count.signatures_ok++; bump(count.per_day, iso(ms).slice(0, 10));
          seen++; // reservoir sampling (Algorithm R), seeded: a uniform random sample of the successful signatures
          const one = { sig: s.signature, ms };
          if (reservoir.length < SIZE) reservoir.push(one); else { const j = Math.floor(draw() * seen); if (j < SIZE) reservoir[j] = one; }
        }
        const oldest = page[page.length - 1];
        before = oldest.signature; count.listed_back_to = iso((oldest.blockTime || 0) * 1000);
        if (oldest.blockTime && oldest.blockTime * 1000 < SINCE) break;
        if (count.pages % 100 === 0) say(`  N: ${count.pages} pages, ${count.signatures_ok} successful signatures, back to ${count.listed_back_to} (${mins()} min)`);
      }
      count.listing_complete = true;
      const S = count.sample, got = new Map(), per = [];
      // a provider that refuses (401, 403) ten reads in a row is not asked for the rest: a plan or key matter, not chance
      const read = async sig => (rpcRefusedInARow >= 10 ? { why: 'not asked: the RPC refused the 10 reads before it' } : readOne(sig));
      try {
        for (const one of reservoir) got.set(one.sig, await read(one.sig));
        const firstWhy = {};
        for (const r of got.values()) if (r.why) bump(firstWhy, r.why);
        const again = reservoir.filter(one => got.get(one.sig).why);
        S.second_try = { tried: again.length, read: 0, unreadable_at_first_by_reason: firstWhy };
        if (again.length) {
          await sleep(TEST ? 20 : 30000);
          for (const one of again) { const r = await read(one.sig); got.set(one.sig, r); if (!r.why) S.second_try.read++; }
        }
      } finally { // tallied even when the cap or the time limit stopped the reading
        S.unreadable_by_reason = {}; S.read_by_version = {}; S.by_week = {};
        for (const [day, n] of Object.entries(count.per_day)) { const w = (S.by_week[weekOf(Date.parse(day))] ||= { signatures_ok: 0, sampled: 0, read: 0, unreadable: 0 }); w.signatures_ok += n; }
        for (const one of reservoir) {
          const r = got.get(one.sig) || { why: 'not asked: the reading stopped' }, w = S.by_week[weekOf(one.ms)];
          w.sampled++;
          if (r.why) { S.unreadable++; w.unreadable++; bump(S.unreadable_by_reason, r.why); continue; }
          w.read++; bump(S.read_by_version, r.version);
          per.push(r.cs.length);
          if (r.cs.length === 0) S.not_creation++; else { S.creations += r.cs.length; if (r.cs.length > 1) S.more_than_one++; }
        }
        S.size = reservoir.length; S.read = per.length;
      }
      const shortWeeks = Object.entries(S.by_week).filter(([, w]) => w.sampled >= WEEK_MIN_SAMPLED && w.read < READ_SHARE * w.sampled).map(([k, w]) => `${k} (${w.read} of ${w.sampled})`);
      const reasons = Object.entries(S.unreadable_by_reason).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(', ');
      const weeks = shortWeeks.length ? `under ${READ_SHARE * 100}% read in the week of ${shortWeeks.join(', ')}` : '';
      const sh = creationShare(per);
      if (sh && S.read >= READ_SHARE * S.size && !shortWeeks.length) {
        Object.assign(count, { n: Math.round(count.signatures_ok * sh.mean), n_low: Math.floor(count.signatures_ok * sh.lo), n_high: Math.ceil(count.signatures_ok * sh.hi), interval: sh.interval, creations_per_signature: +sh.mean.toFixed(5) });
        count.complete = true;
      } else if (!count.signatures_ok) { Object.assign(count, { n: 0, n_low: 0, n_high: 0, complete: true }); }
      else if (S.read < READ_SHARE * S.size) count.stopped = `only ${S.read} of the sample's ${S.size} transactions could be read${weeks ? `; ${weeks}` : ''} (unreadable: ${reasons})`;
      else count.stopped = `${S.read} of the sample's ${S.size} transactions read, but ${weeks}: the unread ones are bunched in time (unreadable: ${reasons})`;
    } catch (e) {
      count.stopped = e instanceof Stop ? e.message : redact(e?.message || e).slice(0, 160);
    }
    const S = count.sample;
    say(`N: ${count.signatures_ok} successful signatures in ${count.pages} pages (${count.failed_dropped} failed dropped, ${count.no_block_time} without a block time), back to ${count.listed_back_to}; sample ${S.read} read, ${S.not_creation} not creations, ${S.unreadable} unreadable${S.unreadable ? ` (${Object.entries(S.unreadable_by_reason || {}).map(([k, n]) => `${k}: ${n}`).join(', ')})` : ''}; versions read ${JSON.stringify(S.read_by_version || {})}; N ${count.n ?? 'not given'}${count.n !== null ? ` (${count.n_low} to ${count.n_high})` : ''}${count.stopped ? `; STOPPED: ${count.stopped}` : ''} (${mins()} min)`);
    return count;
  }

  // ======================= N alone again, for the dated run's cut (--n-only) =======================
  if (N_ONLY) {
    const fail = m => { console.error(redact(m)); process.exit(1); };
    let inText = null, prev = null;
    try { inText = readFileSync(args.in, 'utf8'); prev = JSON.parse(inText); } catch { fail(`--in ${args.in}: not read as JSON.`); }
    // the other fields are kept by writing the parsed file back: only safe when that gives back the same bytes
    if (JSON.stringify(prev, null, 1) !== inText) fail(`--in ${args.in} is not as the census writes it: its other fields could not be kept byte-identical.`);
    if (!prev.launches || !prev.headline || !prev.span || !Array.isArray(prev.incomplete_because)) fail(`--in ${args.in} is not a census result.`);
    if (!Number.isFinite(CUT) || CUT % MIN || CUT !== Date.parse(prev.span.launched_before) || Date.parse(prev.span.launched_from) !== SINCE) fail(`--cut must be the dated run's cut, to the minute: its span.launched_before (${prev.span.launched_before}).`);
    const size = args.sample && args.sample !== 'true' ? SAMPLE : Number.isSafeInteger(prev.launches.sample?.size) && prev.launches.sample.size > 0 ? prev.launches.sample.size : SAMPLE;
    say(`Census, N alone for the cut ${iso(CUT)} (the dated run of ${prev.generated_at}): no CoinGecko call. RPC cap ${RPC_CAP} (${RPC_LABEL}), ${MAX_MINUTES} min, a sample of ${size}.`);
    const count = await countLaunches(newCount(size), size);
    const was = prev.launches;
    count.recount = {
      about: 'N counted again alone (--n-only) for the dated run\'s cut, with no CoinGecko call: the span is fixed and past, so the listing and the seeded sample are the dated run\'s (listing_matches_first_run checks it). Outside launches, only the headline\'s n, n_low, n_high and n_is_complete, complete and incomplete_because were rewritten; every other field is the dated run\'s.',
      counted_at: iso(T0),
      listing_matches_first_run: count.listing_complete === true && count.signatures_ok === was.signatures_ok && count.failed_dropped === was.failed_dropped && JSON.stringify(count.per_day) === JSON.stringify(was.per_day),
      method_matches_first_run: count.method === prev.method?.launch_count,
      rpc_calls: rpcCalls, rpc_cap: RPC_CAP, rpc_stopped: rpcStopped, rpc_listing: rpcSt, minutes: +((Date.now() - T0) / MIN).toFixed(1),
      first_run: was.recount?.first_run ?? { stopped: was.stopped ?? null, signatures_ok: was.signatures_ok ?? null, pages: was.pages ?? null, sample: was.sample ?? null, rpc_listing: prev.api?.rpc_listing ?? null },
    };
    prev.launches = count;
    Object.assign(prev.headline, { n: count.n, n_low: count.n_low, n_high: count.n_high, n_is_complete: !!count.complete });
    const why = prev.incomplete_because, at = why.findIndex(x => /^N (not given|was not counted)/.test(x));
    const mine = count.complete ? [] : [`N not given: ${count.stopped || 'the count stopped'}`];
    if (at >= 0) why.splice(at, 1, ...mine); else why.push(...mine);
    prev.complete = !why.length;
    let text = JSON.stringify(prev, null, 1);
    if (SECRETS.some(s => text.includes(s))) { for (const s of SECRETS) text = text.split(s).join('[redacted]'); say('A secret was found in the output and removed before writing: look at the error texts.'); }
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, text);
    say(`Wrote ${OUT}: N ${count.complete ? `${count.n} (${count.n_low} to ${count.n_high})` : 'NOT GIVEN'}; the file is ${prev.complete ? 'COMPLETE' : `NOT COMPLETE (${why.join('; ')})`}. Listing ${count.recount.listing_matches_first_run ? 'matches' : 'DOES NOT MATCH'} the dated run's. ${rpcCalls} RPC calls of ${RPC_CAP}, ${count.recount.minutes} min.`);
    return;
  }

  // ---- state ----
  const pools = new Map();     // address -> row (the latest reading of it)
  const launches = new Map();  // mint -> t
  const counts = {};           // n of every step, filled as the run goes
  const notJudged = {};        // reason -> mints left out of every count
  const leaveOut = (t, reason) => { t.out = reason; (notJudged[reason] ||= []).push(t.mint); };
  const out = {
    generated_at: iso(T0),
    complete: false,
    incomplete_because: [],
    purpose: `${STUB ? 'A TEST against a local stub, not CoinGecko or Solana: never published. ' : ''}The survivors census, one dated run (docs/PLAN.md, item 0c): how many Pump.fun launches since 1 Nov were made (N, counted on Solana) and how many of them were still trading at this run (M, a lower bound) by SHED's rule B, the rule the scene uses. "Still trading" is SHED's label, from CoinGecko data and SHED's own reading of pools on Solana; it is not a CoinGecko field.`,
    attribution: 'Trading data: CoinGecko API (GeckoTerminal onchain endpoints). Launch count: Pump.fun creation transactions on Solana mainnet (Solana RPC). Liquidity: read on Solana by SHED. Labels and counts: SHED\'s.',
    span: { launched_from: iso(SINCE), launched_before: iso(CUT), cut_is: 'the run\'s start, to the minute; launches at or after it are in neither N nor M' },
  };

  // ======================= CoinGecko part =======================
  // ---- lists ----
  const listRuns = [];
  await runStep('lists', BUDGET.lists, async into => {
    into.lists = listRuns;
    let shapeLogged = false;
    for (const pass of [1, 2]) {
      for (const dex of ['pump-fun', 'pumpswap']) {
        const run = { pass, dex, started: iso(Date.now()), pages: 0, rows: 0, new_pools: 0, ended: false, stopped: null, out_of_span: 0 };
        listRuns.push(run);
        const startedAt = Date.now();
        try {
          for (let page = 1; page <= MAX_PAGE; page++) {
            const at = Date.now();
            const r = await cg('/onchain/pools/megafilter', { networks: 'solana', dexes: dex, sort: 'pool_created_at_desc',
              pool_created_hour_max: ((at - SINCE) / HOUR + MARGIN_H).toFixed(5), h24_volume_usd_min: CENSUS_FLOOR, include: 'base_token', page });
            if (r.status === 401 || r.status === 403) { cgStopped = `CoinGecko refused the key or the plan (HTTP ${r.status})`; throw new Stop(cgStopped); } // nothing else can be listed either
            if (r.status !== 200) { run.stopped = `page ${page}: HTTP ${r.status}${r.error ? ` (${String(r.error).slice(0, 80)})` : ''}`; break; }
            const data = Array.isArray(r.body?.data) ? r.body.data : null;
            if (!data) { run.stopped = `page ${page}: reply had no data list`; break; }
            if (!shapeLogged && data[0]) { // field names checked, not guessed
              say(`megafilter row: attributes ${Object.keys(data[0].attributes || {}).join(', ')}; relationships ${Object.keys(data[0].relationships || {}).join(', ')}; included ${[...new Set((r.body.included || []).map(x => x.type))].join(', ') || 'none'}`);
              shapeLogged = true;
            }
            run.pages = page; run.rows += data.length;
            for (const p of data.map(poolRow)) {
              if (!isKey(p.address) || !Number.isFinite(p.created)) continue;
              // a pool created before 1 Nov can't belong to a launch since then (the age bound has a margin); one created
              // after the cut can (a launch that moved to PumpSwap during the run): the launch time decides, in identity
              if (p.created < SINCE) { run.out_of_span++; continue; }
              const had = pools.get(p.address);
              if (!had) run.new_pools++;
              p.first_pass = had ? had.first_pass : pass; p.list = dex;
              pools.set(p.address, p);
            }
            if (data.length < PAGE) { run.ended = true; break; }
          }
          if (!run.ended && !run.stopped) run.stopped = `no short page by page ${MAX_PAGE}`;
        } catch (e) { run.stopped = redact(e?.message || e).slice(0, 160); run.seconds = +((Date.now() - startedAt) / 1000).toFixed(1); throw e; }
        run.seconds = +((Date.now() - startedAt) / 1000).toFixed(1);
        say(`  list ${dex}, pass ${pass}: ${run.pages} pages, ${run.rows} rows, ${run.new_pools} pools new to the census${run.ended ? '' : `, NOT TO ITS END (${run.stopped})`}`);
      }
    }
  });
  {
    const pass1Start = Math.min(...listRuns.filter(r => r.pass === 1).map(r => Date.parse(r.started)));
    const pass2Ran = listRuns.some(r => r.pass === 2 && r.pages > 0);
    const all = [...pools.values()];
    counts.lists = {
      pools: all.length, by_dex: { 'pump-fun': all.filter(p => p.list === 'pump-fun').length, pumpswap: all.filter(p => p.list === 'pumpswap').length },
      every_list_to_its_end: listRuns.length === 4 && listRuns.every(r => r.ended),
      pass_2_found_pools_created_before_pass_1: pass2Ran ? all.filter(p => p.first_pass === 2 && p.created < pass1Start).length : null,
      about_pass_2: 'pools the second pass listed that the first did not, though they were created before the first pass began: either skipped by the first pass while the list moved, or risen over the floor in between. A measure of how much one pass misses; both passes count.',
    };
  }

  // ---- identity ----
  const tokenOf = new Map(); // mint -> { rows: [pool rows] }
  const addRow = (m, p) => { if (!isKey(m) || COMMON_QUOTES.has(m)) return; if (!tokenOf.has(m)) tokenOf.set(m, { rows: [] }); tokenOf.get(m).rows.push(p); };
  let unmatchedPumpRows = 0;
  for (const p of pools.values()) {
    if (p.list === 'pump-fun') {
      const m = [p.base, p.quote].find(x => isKey(x) && curve(x) === p.address);
      if (!m) { unmatchedPumpRows++; continue; }
      addRow(m, p); tokenOf.get(m).curve = p;
    } else { addRow(p.base, p); addRow(p.quote, p); }
  }
  const toLook = [...tokenOf.entries()].filter(([, x]) => !x.curve).map(([m]) => m);
  counts.identity = { tokens_seen: tokenOf.size, pump_fun_rows_not_a_curve: unmatchedPumpRows, curve_seen_in_lists: tokenOf.size - toLook.length, curves_to_look_up: toLook.length, curves_asked: 0, curves_returned: 0, not_a_pump_fun_curve: 0, not_looked_up: 0 };
  await runStep('identity', BUDGET.identity, async () => {
    for (const part of chunk(toLook, 50)) {
      const byCurve = new Map(part.map(m => [curve(m), m]));
      const r = await cg(`/onchain/networks/solana/pools/multi/${[...byCurve.keys()].join(',')}`);
      counts.identity.curves_asked += part.length;
      if (r.status !== 200) { for (const m of part) tokenOf.get(m).lookup = `HTTP ${r.status}`; continue; }
      for (const p of (r.body?.data || []).map(poolRow)) {
        const m = byCurve.get(p.address); if (!m) continue;
        counts.identity.curves_returned++;
        if (p.dex === 'pump-fun' && Number.isFinite(p.created)) tokenOf.get(m).curve = p; else tokenOf.get(m).lookup = `returned as ${p.dex}`;
      }
      for (const m of part) if (!tokenOf.get(m).curve && !tokenOf.get(m).lookup) tokenOf.get(m).lookup = 'not returned';
    }
  });
  for (const [m, x] of tokenOf) {
    if (x.curve) continue;
    if (!x.lookup) { counts.identity.not_looked_up++; continue; }
    if (/^HTTP/.test(x.lookup)) counts.identity.not_looked_up++; else counts.identity.not_a_pump_fun_curve++;
  }
  // a token not looked up could be a Pump.fun launch: it is left out of M, and counted
  let before = 0, after = 0;
  for (const [m, x] of tokenOf) {
    if (!x.curve) { if (!x.lookup || /^HTTP/.test(x.lookup)) { (notJudged['launchpad not looked up (CoinGecko cap or failed call)'] ||= []).push(m); } continue; }
    if (x.curve.created < SINCE) { before++; continue; }
    if (x.curve.created >= CUT) { after++; continue; }
    const reg = registry[m];
    launches.set(m, { mint: m, curve: x.curve.address, created: x.curve.created, curveDone: x.curve.launchpad_details?.completed === true,
      movedTo: isKey(x.curve.launchpad_details?.migrated_destination_pool_address) ? x.curve.launchpad_details.migrated_destination_pool_address : null,
      rows: x.rows, regPools: Array.isArray(reg?.pools) ? reg.pools.filter(isKey) : [], regLiq: reg?.liq ?? null, inRegistry: !!reg, listed: null });
  }
  Object.assign(counts.identity, { pump_fun_launches_before_1_nov: before, pump_fun_launches_after_the_cut: after, pump_fun_launches_in_span: launches.size });

  // ---- tokens ----
  const list = [...launches.values()];
  counts.tokens = { asked: 0, returned: 0, not_returned: 0, at_volume_bar: 0, under_volume_bar: 0, volume_missing: 0 };
  await runStep('tokens', BUDGET.tokens, async () => {
    let shapeLogged = false;
    for (const group of chunk(list, 30)) {
      const r = await cg(`/onchain/networks/solana/tokens/multi/${group.map(t => t.mint).join(',')}`, { include: 'top_pools' });
      counts.tokens.asked += group.length;
      if (r.status !== 200) { for (const t of group) t.multi = `HTTP ${r.status}`; continue; }
      if (!shapeLogged && r.body?.data?.[0]) {
        const a = r.body.data[0].attributes || {}, pa = (r.body.included || []).find(x => x.type === 'pool')?.attributes || {};
        say(`tokens/multi token attributes: ${Object.keys(a).join(', ')}; top_pools attributes: ${Object.keys(pa).join(', ')}`);
        shapeLogged = true;
      }
      const inc = new Map((r.body?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x.attributes]));
      const got = new Map((r.body?.data || []).map(x => [x.attributes?.address || addr(x.id), x]));
      for (const t of group) {
        const tok = got.get(t.mint);
        if (!tok) { t.multi = 'not returned'; continue; }
        t.multi = 'returned';
        // as step 2 of the scene: the main pool is the top pool with the most liquidity; trades from the top pools
        let best = null, trades = NaN, busy = null; t.topPools = [];
        for (const ref of tok.relationships?.top_pools?.data || []) {
          const p = inc.get(ref.id); if (!p) continue;
          if (!best || +p.reserve_in_usd > +best.reserve_in_usd) best = p;
          if (p.address) t.topPools.push({ address: p.address, vol24: parseFloat(p.volume_usd?.h24) || 0 });
          const tx = p.transactions?.h24;
          if (tx && Number.isFinite(+tx.buys) && Number.isFinite(+tx.sells)) {
            const n = +tx.buys + +tx.sells;
            trades = (Number.isFinite(trades) ? trades : 0) + n;
            if (!busy || n > busy.trades) busy = { trades: n, buyers: asCount(tx.buyers), sellers: asCount(tx.sellers), traders: asCount(tx.unique_traders) };
          }
        }
        t.mainPool = best?.address || t.curve;
        t.reserve = +(best?.reserve_in_usd || 0);
        t.trades24 = trades; t.busiest = busy;
        t.vol24 = parseFloat(tok.attributes?.volume_usd?.h24);
        t.symbol = symbolOf(tok.attributes?.symbol);
        t.liqCg = t.reserve;
      }
    }
  });
  for (const t of list) {
    if (t.multi !== 'returned') { leaveOut(t, t.multi === 'not returned' ? 'not returned by tokens/multi' : 'tokens/multi not asked or failed (CoinGecko cap or failed call)'); if (t.multi === 'not returned') counts.tokens.not_returned++; continue; }
    counts.tokens.returned++;
    if (!Number.isFinite(t.vol24)) counts.tokens.volume_missing++; else if (t.vol24 >= V) counts.tokens.at_volume_bar++; else { counts.tokens.under_volume_bar++; t.dropped = 'under the volume bar (volume_usd.h24)'; }
  }

  // ---- liquidity on Solana ----
  const priceCache = {}; let priceCalls = 0, priceFailed = 0;
  const prices = async mints => {
    const ask = mints.filter(m => isKey(m) && !(m in priceCache)).slice(0, TOKEN_PRICE_MAX);
    if (ask.length && priceCalls < BUDGET.prices) {
      priceCalls++;
      try {
        const r = await cg(`/onchain/simple/networks/solana/token_price/${ask.join(',')}`);
        if (r.status === 200) { const got = parseTokenPrices(r.body, ask); for (const m of ask) priceCache[m] = got[m] ?? null; } else priceFailed++;
      } catch (e) { priceFailed++; if (!(e instanceof Stop || e instanceof StepStop)) throw e; }
    }
    return Object.fromEntries(mints.filter(m => priceCache[m] > 0).map(m => [m, priceCache[m]]));
  };
  const poolsKnown = t => [...new Set([t.curve, t.mainPool, ...t.regPools, ...t.rows.map(p => p.address), ...(t.topPools || []).map(p => p.address), t.movedTo, swapPool(t.mint), ...(Array.isArray(t.listed) ? t.listed.map(p => p.address) : [])].filter(isKey))];
  const liqRun = { rpc: RPC_LABEL, batches: 0, read: 0, at_bar: 0, under_bar: 0, failed: 0, failed_by_reason: {}, slot: null, ms: 0, not_read: 0 };
  async function readBatch(ts, why) {
    for (const part of chunk(ts, ONCHAIN.batch)) {
      if (RPC_CAP - rpcCalls < 60) { rpcStopped = rpcStopped || `RPC call cap of ${RPC_CAP} nearly reached`; for (const t of part) t.read = t.read || null; liqRun.not_read += part.length; continue; }
      if (Date.now() > DEADLINE) { liqRun.not_read += part.length; continue; }
      const res = await readLiquidity({ fetch: libFetch, rpcUrl: RPC_URL, tokens: part.map(t => ({ mint: t.mint, pools: poolsKnown(t) })), prices, barUsd: R,
        timeoutMs: ONCHAIN.call_ms, deadline: Math.min(DEADLINE, Date.now() + ONCHAIN.batch_seconds * 1000), pauseMs: STUB ? 0 : KEYED ? ONCHAIN.pause_ms : ONCHAIN.pause_public_ms, maxPools: ONCHAIN.max_pools });
      liqRun.batches++; liqRun.ms += res.ms; if (res.slot) liqRun.slot = Math.max(liqRun.slot || 0, res.slot);
      const capHit = rpcCalls >= RPC_CAP; // the cap reached inside this batch: its failed reads are no reading at all
      for (const t of part) {
        const read = res.results.get(t.mint) || { ok: false, reason: 'not read' };
        if (capHit && !read.ok) { t.read = null; liqRun.not_read++; continue; }
        t.read = read; t.readWhy = why; t.poolsSent = poolsKnown(t);
        const j = judgeLiquidity({ reported: t.liqCg, read, last: t.regLiq, mainPool: t.mainPool, unknownBelow: U, bar: R });
        t.lq = j.lq; t.liq = j.liq; t.lqw = j.lqw ?? null; t.lqm = j.lqm ?? null;
      }
    }
  }
  const atBar = list.filter(t => t.multi === 'returned' && Number.isFinite(t.vol24) && t.vol24 >= V);
  await runStep('liquidity', BUDGET.prices + 5, async () => { await readBatch(atBar, 'first read'); });
  const tally = () => {
    const ts = atBar.filter(t => t.read);
    Object.assign(liqRun, { read: ts.filter(t => t.read.ok).length, at_bar: ts.filter(t => t.read.ok && t.read.usd >= R).length, under_bar: ts.filter(t => t.read.ok && t.read.usd < R).length, failed: ts.filter(t => !t.read.ok).length, failed_by_reason: {} });
    for (const t of ts.filter(t => !t.read.ok)) bump(liqRun.failed_by_reason, String(t.read.reason).slice(0, 90));
  };
  tally();
  // the RPC broken (most first reads failed): no verdict rests on this run's reads; those tokens are left out, and no
  // CoinGecko call is spent on them
  liqRun.most_failed = liqRun.failed >= 10 && liqRun.failed > 0.5 * (liqRun.read + liqRun.failed);
  liqRun.first_read = { read: liqRun.read, failed: liqRun.failed };
  if (liqRun.most_failed) for (const t of atBar) if (t.read && !t.read.ok) { t.read = null; t.readBroken = true; }
  liqRun.price_calls = priceCalls; liqRun.price_calls_failed = priceFailed; liqRun.quote_prices = Object.fromEntries(Object.entries(priceCache).filter(([, v]) => v > 0));

  // ---- lists2: the token's own pool list where the first read could have missed a pool ----
  const listPools = async t => {
    const r = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(t.mint)}/pools`);
    if (r.status === 404) { t.listed = []; return; }
    if (r.status !== 200 || !Array.isArray(r.body?.data)) throw new TokenFail(`pool list: HTTP ${r.status}`);
    const rows = r.body.data, seen = [...new Set(rows.map(p => p?.attributes?.address).filter(a => typeof a === 'string' && /^[A-Za-z0-9]{8,64}$/.test(a)))];
    t.listed = seen.map(a => listedPool(rows.find(p => p?.attributes?.address === a), t.mint));
  };
  const left2 = (t) => t.read && (!t.read.ok || (t.read.usd < R && (t.curveDone || t.mainPool !== t.curve || t.rows.some(p => p.list !== 'pump-fun') || t.read.pools_closed > 0 || isKey(t.movedTo))));
  const want2 = atBar.filter(left2).sort((a, b) => b.vol24 - a.vol24);
  counts.lists2 = { wanted: want2.length, read: 0, failed: 0, new_pools: 0, read_again: 0, now_at_bar: 0, not_read: 0,
    under_bar_on_the_curve_list_not_asked: atBar.filter(t => t.read?.ok && t.read.usd < R && !left2(t)).length };
  const stillIn = atBar.filter(t => t.read && (!t.read.ok || t.read.usd >= R)).length; // passing, or failed (may pass after its list)
  counts.lists2.budget_rule = `${LISTS2_SHARE} of the calls left, after keeping ${CANDLE_RESERVE} a token for the candle check of the ${stillIn} tokens still in`;
  await runStep('lists2', Math.max(0, Math.floor(Math.min(left() * LISTS2_SHARE, left() - CANDLE_RESERVE * stillIn))), async () => {
    const again = [];
    try {
      for (const t of want2) {
        const sent = new Set(t.poolsSent || []);
        try { await listPools(t); counts.lists2.read++; } catch (e) { if (e instanceof TokenFail) { counts.lists2.failed++; t.list2 = e.message; continue; } throw e; }
        const fresh = poolsKnown(t).filter(p => !sent.has(p));
        if (fresh.length) { counts.lists2.new_pools += fresh.length; again.push(t); }
      }
    } finally {
      counts.lists2.read_again = again.length;
      if (again.length) await readBatch(again, 'after its pool list');
      counts.lists2.now_at_bar = again.filter(t => t.read?.ok && t.read.usd >= R).length;
    }
  });
  for (const t of want2) if (t.listed === null && !t.list2) { t.list2 = 'not asked (budget)'; counts.lists2.not_read++; }
  tally();

  // who is still in after the liquidity read; who drops; who can't be judged
  for (const t of atBar) {
    if (t.readBroken) { leaveOut(t, 'liquidity: most reads on Solana failed this run'); continue; }
    if (!t.read) { leaveOut(t, 'liquidity not read (RPC cap or time limit)'); continue; }
    // its list was wanted (under the bar after leaving its curve, or a failed read) and not read: no verdict on less
    if (t.list2) { leaveOut(t, `liquidity: its own pool list was wanted and not read (${t.list2.startsWith('not asked') ? 'CoinGecko budget' : t.list2})`); continue; }
    if (t.lq !== 'unknown' && !(t.liq >= R)) t.dropped = t.lq === 'chain' ? 'liquidity under the bar (read on Solana)' : 'liquidity under the bar (CoinGecko figure stands after a failed read)';
  }

  // ---- candles: the scene's check of volume_usd.h24, for every token still in ----
  const limit = Math.min(1000, Math.ceil((Date.now() - SINCE) / CANDLE) + 12);
  const ohlcv = async path => {
    const r = await cg(path, { aggregate: 4, limit, currency: 'usd' });
    if (r.status === 404) return null;
    if (r.status !== 200) throw new TokenFail(`OHLCV: HTTP ${r.status}`);
    return r.body?.data?.attributes?.ohlcv_list || null;
  };
  const candleRun = { checked: 0, backed_by_the_chart: 0, pools_read: 0, pools_added: 0, backed_with_pools: 0, not_backed: 0, not_backed_under_bar: 0, volume_missing_judged_on_candles: 0, failed: 0, not_checked: 0, lists_read: 0 };
  const inPlay = atBar.filter(t => t.read && !t.out && !t.dropped).sort((a, b) => a.created - b.created); // oldest first: the age split fills first
  // tokens with no volume_usd.h24: the scene judges them on their candles; read on Solana after, if they reach the bar
  const noVol = list.filter(t => t.multi === 'returned' && !Number.isFinite(t.vol24));
  await runStep('candles', left(), async () => {
    for (const t of [...inPlay, ...noVol]) {
      const now = Date.now(), recent = now - WINDOW, recent28 = now - WINDOW - CANDLE;
      const measure = () => { t.candle24 = t.candles.filter(([ts]) => ts >= recent).reduce((s, [, x]) => s + x.v, 0); t.candle28 = t.candles.filter(([ts]) => ts >= recent28).reduce((s, [, x]) => s + x.v, 0); };
      const h24High = () => Number.isFinite(t.vol24) && t.vol24 >= V && t.vol24 > RULE.h24_max_over_candles * t.candle28;
      try {
        const rows = await ohlcv(`/onchain/networks/solana/tokens/${t.mint}/ohlcv/hour`);
        t.chart = toSeries(rows || [], t.created); t.candles = t.chart; t.poolsRead = []; t.chartPool = null; t.poolsTraded = [];
        measure(); candleRun.checked++;
        if (rows && Number.isFinite(t.vol24) && !h24High()) { t.v24 = t.vol24; t.v24From = 'volume_usd.h24'; candleRun.backed_by_the_chart++; continue; }
        // as the scene's history(): its list, then every pool it knows (launch pool, remembered, main, top pools, listed)
        if (t.listed === null) { await listPools(t); candleRun.lists_read++; }
        const kept = [...new Set([t.curve, ...t.regPools].filter(Boolean))];
        const more = [t.mainPool, ...[...(t.topPools || [])].sort((a, b) => b.vol24 - a.vol24).map(p => p.address), ...t.listed.map(p => p.address)].filter(Boolean);
        const known = [...new Set([...kept, ...more])].slice(0, Math.max(kept.length, POOLS_READ_MAX));
        const addPool = async pool => {
          const series = toSeries((await ohlcv(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`)) || [], t.created);
          t.poolsRead.push(pool); candleRun.pools_read++;
          if (!series.some(([, x]) => x.v > 0)) return false;
          t.poolsTraded.push(pool);
          if (!t.chartPool && samePool(series, t.chart)) { t.chartPool = pool; return false; }
          const into = new Map(t.candles.map(([k, x]) => [k, { ...x }]));
          for (const [k, x] of series) { const cur = into.get(k) || { v: 0, h: 0, c: x.c }; cur.v += x.v; cur.h = Math.max(cur.h, x.h); into.set(k, cur); }
          t.candles = [...into.entries()].sort((a, b) => a[0] - b[0]); candleRun.pools_added++;
          return true;
        };
        if (!rows || known.length > 1) for (const pool of known) await addPool(pool);
        measure();
        if (h24High()) { // the scene's h24High step: up to 3 more of its launch pool, main pool and top pools
          const tops = [...(t.topPools || [])].sort((a, b) => b.vol24 - a.vol24).map(p => p.address);
          for (const pool of [...new Set([t.curve, t.mainPool, ...tops].filter(Boolean))].filter(p => !t.poolsRead.includes(p)).slice(0, 3)) await addPool(pool);
          measure();
        }
        if (Number.isFinite(t.vol24) && !h24High()) { t.v24 = t.vol24; t.v24From = 'volume_usd.h24'; candleRun.backed_with_pools++; continue; }
        t.v24 = t.candle24; t.v24From = 'candles (volume_usd.h24 not backed by them)';
        if (!Number.isFinite(t.vol24)) { t.v24From = 'candles (no volume_usd.h24)'; candleRun.volume_missing_judged_on_candles++; } else candleRun.not_backed++;
        if (!(t.v24 >= V)) { t.dropped = 'under the volume bar on its candles'; if (Number.isFinite(t.vol24)) candleRun.not_backed_under_bar++; }
      } catch (e) {
        if (e instanceof TokenFail) { candleRun.failed++; leaveOut(t, `candles not read (${e.message})`); continue; }
        throw e;
      }
    }
  });
  for (const t of inPlay) if (!t.v24From && !t.out) { candleRun.not_checked++; leaveOut(t, 'candle check not made (CoinGecko cap or time limit)'); }
  for (const t of noVol) if (!t.v24From && !t.out) leaveOut(t, 'no volume_usd.h24 and candles not read');
  // a token with no volume_usd.h24 that its candles put at the bar: read on Solana now
  const late = noVol.filter(t => t.v24 >= V && !t.out && !t.read);
  if (late.length) { await readBatch(late, 'after its candles'); for (const t of late) { if (!t.read) leaveOut(t, 'liquidity not read (RPC cap or time limit)'); else if (t.lq !== 'unknown' && !(t.liq >= R)) t.dropped = 'liquidity under the bar'; } }
  for (const t of noVol) if (!t.out && !t.dropped && !(t.v24 >= V)) t.dropped = 'under the volume bar on its candles';

  // ---- the verdict, as the scene: still trading = liquidity known at the bar and v24 at the bar; unknown apart ----
  const judged = list.filter(t => !t.out && t.multi === 'returned');
  const trading = judged.filter(t => !t.dropped && Number.isFinite(t.v24) && t.v24 >= V && (t.lq === 'unknown' || t.liq >= R));
  for (const t of judged) if (!t.dropped && !trading.includes(t)) t.dropped = 'not at both bars';
  const still = trading.filter(t => t.lq !== 'unknown'), unknown = trading.filter(t => t.lq === 'unknown');

  // ---- signs ----
  const signRun = { asked: 0, checked: 0, no_info: 0, failed: 0, not_asked: 0, facts_from_list: 0, facts_from_multi: 0 };
  const kinds = { mint: new Map(), freeze: new Map() };
  // the mint accounts on Solana for the sign authority, one batched read (no CoinGecko call); a failure is per token
  let mints = new Map(), mintRun = { rpc: RPC_LABEL };
  try {
    const order = [...still, ...unknown];
    const r = await readMints({ fetch: libFetch, rpcUrl: RPC_URL, mints: order.map(t => t.mint), maxMints: MINT_READ.max_mints, timeoutMs: ONCHAIN.call_ms,
      deadline: Math.min(DEADLINE, Date.now() + MINT_READ.max_seconds * 1000), pauseMs: STUB ? 0 : KEYED ? ONCHAIN.pause_ms : ONCHAIN.pause_public_ms });
    ({ results: mints } = r); const { results, ...stats } = r; Object.assign(mintRun, stats);
  } catch (e) { mintRun.error = redact(e?.message || e).slice(0, 160); }
  say(`Mint accounts on Solana: ${mintRun.read ?? 0} read, ${mintRun.failed ?? 0} failed, ${mintRun.not_asked ?? 0} not asked; ${mintRun.rpc_calls ?? 0} RPC calls.`);
  await runStep('signs', left(), async () => {
    const order = [...still, ...unknown];
    for (const [i, t] of order.entries()) {
      t.ws = null; t.w = null;
      if (t.listed === null && left() >= 2 * (order.length - i)) { try { await listPools(t); } catch (e) { if (!(e instanceof TokenFail)) throw e; } }
      signRun.asked++;
      const r = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(t.mint)}/info`);
      if (r.status === 404) { signRun.no_info++; continue; }
      const a = r.body?.data?.attributes;
      if (r.status !== 200 || !a || typeof a !== 'object') { signRun.failed++; continue; }
      t.w = warningFacts(t, a, Date.now(), kinds, mints.get(t.mint));
      if (!infoSaid(a)) { t.w = null; signRun.no_info++; continue; }
      ({ ws: t.ws, wu: t.wu } = warningSignsOf(t.w));
      signRun.checked++; if (t.w.np) signRun.facts_from_list++; else signRun.facts_from_multi++;
    }
  });
  signRun.not_asked = still.length + unknown.length - signRun.asked;

  const cgDone = Date.now();
  say(`CoinGecko part done: ${calls} calls, ${still.length} still trading, ${unknown.length} trading with liquidity unknown (${mins()} min).`);

  // ======================= N on Solana =======================
  const count = newCount(SAMPLE);
  if (COUNT) await countLaunches(count, SAMPLE);

  // ======================= the file =======================
  const weekAgo = CUT - 7 * DAY;
  const age = t => ((CUT - t.created) / DAY);
  const band = t => { const d = age(t); return d < 1 ? 'under 1 day' : d < 7 ? '1 to 7 days' : d < 14 ? '7 to 14 days' : '14 days or more'; };
  const bands = ts => ['under 1 day', '1 to 7 days', '7 to 14 days', '14 days or more'].reduce((o, b) => ({ ...o, [b]: ts.filter(t => band(t) === b).length }), {});
  const leftOut = Object.fromEntries(Object.entries(notJudged).map(([k, v]) => [k, v.length]));
  const leftOutTotal = Object.values(leftOut).reduce((s, n) => s + n, 0);
  const listsWhole = counts.lists.every_list_to_its_end;
  const why = out.incomplete_because;
  if (!listsWhole) why.push('a megafilter list was not read to its end: candidates are missing');
  if (counts.identity.not_looked_up) why.push(`${counts.identity.not_looked_up} tokens were not looked up for their launchpad`);
  if (leftOutTotal) why.push(`${leftOutTotal} launches could not be judged in full (left_out)`);
  if (signRun.not_asked || signRun.failed) why.push(`warning signs not checked for ${signRun.not_asked + signRun.failed} tokens trading`);
  if (!COUNT) why.push('N was not counted (--no-count)'); else if (!count.complete) why.push(`N not given: ${count.stopped || 'the count stopped'}`);
  if (sceneCheck.match !== true) why.push('the census\'s copy of rule B does not match the scene\'s last snapshot');
  const mostFailed = liqRun.most_failed;
  if (mostFailed) why.push(`most reads on Solana failed (${liqRun.first_read.failed} of ${liqRun.first_read.read + liqRun.first_read.failed}): those tokens are left out`);
  if (cgStopped) why.push(`CoinGecko: ${cgStopped}`);
  if (rpcStopped) why.push(`Solana RPC: ${rpcStopped}`);
  out.complete = !why.length;
  const tok = t => ({
    m: t.mint, s: t.symbol ?? null, t: iso(t.created), age_days: +age(t).toFixed(2),
    v24: round(t.v24), v24_from: t.v24From, r: round(t.liq), lq: t.lq,
    ...(t.lq === 'chain' && t.read?.ok ? { lq_pool: t.read.pool, lq_program: t.read.program, lq_state: t.read.state } : {}),
    ...(t.lqw ? { lqw: t.lqw } : {}), ...(Number.isFinite(t.lqm) ? { lqm: iso(t.lqm) } : {}),
    rg: round(t.liqCg), p: t.mainPool, in_registry: t.inRegistry,
    ws: t.ws ?? null, ...(t.wu?.length ? { wu: t.wu } : {}), ...(t.w ? { w: t.w } : {}),
  });
  Object.assign(out, {
    headline: {
      about: 'The figures for the page line, all from this run. m: Pump.fun launches from launched_from to launched_before still trading at the run by SHED\'s rule B (liquidity known and at the bar). k: of those, launched more than 7 days before the cut. m is a lower bound ("at least"): see left_out and method.left_out_or_different. n: Pump.fun launches in the same span, counted on Solana ("about"; n_low to n_high is its 95% interval). Never a rate or a percentage: n and m come from different sources and m mixes every age. The UTC time of the run is checked_at.',
      checked_at: iso(cgDone), m: still.length, k: still.filter(t => t.created < weekAgo).length, a_week_or_less: still.filter(t => t.created >= weekAgo).length,
      trading_liquidity_unknown: unknown.length, m_with_warning_signs: still.filter(t => Array.isArray(t.ws) && t.ws.length).length,
      n: count.n, n_low: count.n_low, n_high: count.n_high, m_is_complete: listsWhole && !leftOutTotal && !counts.identity.not_looked_up && !cgStopped && !mostFailed && sceneCheck.match === true, n_is_complete: !!count.complete,
    },
    rules: {
      about: 'Rule B as the scene applies it (scripts/fetch-snapshot.mjs, RULES, WARN), checked against data/snapshot.json at the start of the run (scene_check).',
      ...RULE, warning_thresholds: WARN, authority_onchain: MINT_RULE.text, authority_not_counted: MINT_RULE.not_counted, liquidity_onchain: ONCHAIN_RULE.text, liquidity_precedence: ONCHAIN_RULE.precedence, liquidity_unpriced_curve: ONCHAIN_RULE.unpriced_curve,
      still_trading: 'liquidity known (read on Solana by SHED, or CoinGecko\'s figure where the read failed and it is under the bar, which can only fail a token) at alive_reserve_usd or more, and v24 at volume_24h_usd or more. Trading with liquidity unknown is counted apart (trading_liquidity_unknown), never in m.',
      scene_check: sceneCheck,
    },
    method: {
      included: [
        `Found: every pool CoinGecko's megafilter lists on the pump-fun and pumpswap dexes, created from ${iso(SINCE)} to the cut, with 24-hour volume of $${CENSUS_FLOOR} or more, every page, read twice. A token with $${V} on those two dexes has a pool over $${CENSUS_FLOOR} there.`,
        'A Pump.fun launch: CoinGecko lists a pump-fun pool at the bonding-curve address derived from the mint (the curve is the launch pool); its pool_created_at is the launch time.',
        'v24: tokens/multi volume_usd.h24 (the token, all its pools), believed only up to h24_max_over_candles times its 4-hour candles of the last 28 hours, read as the scene reads them (the token chart, then its pools by address); otherwise its candles of the last 24 hours. No volume_usd.h24: its candles.',
        'Liquidity: every token at the volume bar read on Solana (lib/onchain-liquidity.js, the scene\'s module), judged by judgeLiquidity with SHED\'s remembered reading where data/registry.json holds the token. Pools sent: the curve, CoinGecko\'s main pool and top pools, the pools megafilter listed, the PumpSwap pool derived from the mint, the pool the curve moved to (launchpad_details), the pools the registry remembers, and the token\'s own pool list where it was read.',
        'Warning signs: the scene\'s four signs and thresholds, on every token trading (still trading and liquidity unknown). They never change m. The sign authority from the token\'s mint account read on Solana (counts.signs.authority_from; rules.authority_onchain), CoinGecko\'s mint_authority and freeze_authority where that read failed.',
      ],
      left_out_or_different: [
        'Survivors whose trading is all on other dexes (Meteora, Raydium and others) are not found: megafilter is read for pump-fun and pumpswap only. Undercount only.',
        'The token\'s own pool list is read only for tokens the read left under the bar after leaving the curve, tokens whose read failed, tokens whose volume the chart alone does not back, and tokens trading (for their signs). A token under the bar on its curve is not asked for it (under_bar_on_the_curve_list_not_asked): a pool only that list names would be missed. Undercount only.',
        'The scene\'s run-level check that trusts volume_usd.h24 (tokens under the bar whose candles say otherwise) is not repeated: no candles are read for tokens under the bar. The scene\'s last run trusted it (scene_check.scene_v24_source).',
        'No drop-off dates, pale phase or liquidity at the 24-hour, 7-day and 30-day marks: the census judges now only. A launch more than a week old that trades now did not necessarily trade all week; "lasted a week" in the scene means more.',
        'A pool can be skipped by both passes if the list moved under it twice (counts.lists.pass_2_found_pools_created_before_pass_1 measures one pass\'s misses). Undercount only.',
        'A token CoinGecko lists no pump-fun curve for is not counted as a Pump.fun launch.',
        'Where calls ran short in the signs step, a token\'s trade facts come from tokens/multi\'s top pool, as the scene does where it has no pool list (counts.signs.facts_from_multi). Signs only; never m.',
      ],
      launch_count: count.method,
    },
    counts: { ...counts, liquidity: liqRun, candles: candleRun, signs: { ...signRun, mint_authority_as_sent: Object.fromEntries(kinds.mint), freeze_authority_as_sent: Object.fromEntries(kinds.freeze), mints: mintRun,
        authority_from: (ts => ({ on_solana: ts.filter(t => t.w?.ao === 'chain').length, coingecko: ts.filter(t => t.w?.ao === 'coingecko').length, neither: ts.filter(t => !t.w?.ao).length, fixed_fee_not_a_sign: ts.filter(t => t.w?.feefix === 1).length, launchpad_fee_not_a_sign: ts.filter(t => typeof t.w?.feelp === 'string').length }))([...still, ...unknown].filter(t => Array.isArray(t.ws))) },
      verdict: { launches_in_span: launches.size, judged: judged.length, still_trading: still.length, trading_liquidity_unknown: unknown.length, dropped: judged.length - trading.length, dropped_by_reason: judged.filter(t => t.dropped).reduce((o, t) => (bump(o, t.dropped), o), {}), left_out: leftOutTotal },
      still_trading_by_age: bands(still), trading_liquidity_unknown_by_age: bands(unknown) },
    left_out: { about: 'Launches in the span that could not be judged in full: in no count (neither m nor dropped). By reason; mints for the first 500 of each.', by_reason: leftOut, mints: Object.fromEntries(Object.entries(notJudged).map(([k, v]) => [k, v.slice(0, 500)])) },
    launches: count,
    api: { coingecko_calls: calls, coingecko_cap: CAP, coingecko_retries: retries, coingecko_stopped: cgStopped, by_step: byStep, steps, rpc_calls: rpcCalls, rpc_cap: RPC_CAP, rpc_stopped: rpcStopped, rpc_listing: rpcSt, rpc: RPC_LABEL, minutes: +((Date.now() - T0) / MIN).toFixed(1) },
    still_trading: still.sort((a, b) => a.created - b.created).map(tok),
    trading_liquidity_unknown: unknown.sort((a, b) => a.created - b.created).map(tok),
  });
  let text = JSON.stringify(out, null, 1);
  if (SECRETS.some(s => text.includes(s))) { for (const s of SECRETS) text = text.split(s).join('[redacted]'); say('A secret was found in the output and removed before writing: look at the error texts.'); }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  say(`Wrote ${OUT}: ${out.complete ? 'COMPLETE' : `NOT COMPLETE (${why.join('; ')})`}. ${calls} CoinGecko calls of ${CAP}, ${rpcCalls} RPC calls of ${RPC_CAP}, ${out.api.minutes} min.`);
  say(`Since ${iso(SINCE).slice(0, 10)}: about ${count.n ?? '?'} Pump.fun launches${count.n !== null ? ` (${count.n_low} to ${count.n_high})` : ''}; at ${iso(cgDone)} at least ${still.length} still trading, ${out.headline.k} of them more than a week old; ${unknown.length} more trading with liquidity unknown; ${leftOutTotal} not judged in full.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error('FAILED (no file written): ' + redactOut(e?.stack || e?.message || e).slice(0, 600)); process.exit(1); });
}
