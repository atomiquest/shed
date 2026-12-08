#!/usr/bin/env node
// The warning-signs recheck (docs/PLAN.md, "Ideas from a look at the track, 6 Dec", item 1; atomiquest's pick). One
// read-only, hand-run recheck, started through .github/workflows/census-recheck.yml (workflow_dispatch only), never by a
// push or a schedule. Writes data/census-recheck.json; leaves data/census.json and data/registry.json as they are.
//
// What it asks: the survivors census (data/census.json, cut 2026-12-04T21:41Z) found 280 Pump.fun launches still trading
// by rule B, 31 of them with warning signs (ws non-empty). A week or more after that cut, how many of each group still
// trade by the same rule B? Each group as "N of M" with its Wilson 95% range, and a two-sided Fisher exact test between
// them. The result is written whichever way it comes out.
//
// The groups are fixed at the cut: "with warning signs" is ws non-empty in census.json (31, asserted), "without" is
// every other token of the 280 (249, including the 1 whose signs could not be checked at the cut, ws null). Signs are
// never recomputed.
//
// Each token is judged as scripts/census.mjs judged it (rule B: the main pool holds at least $5,000 and at least $5,000
// traded in the last 24 hours), with the census's steps for a known token (the census's discovery steps, megafilter and
// identity, are not needed: the tokens are known):
//   curves    pools/multi on the Pump.fun curves derived from the mints, 50 a call: launchpad_details (complete, the pool
//             it moved to), which the census had from its lists
//   tokens    tokens/multi with top_pools, 30 a call: volume_usd.h24, CoinGecko's main pool (the top pool with the most
//             liquidity) and its reserve; tokens it does not return asked again with include_inactive_source=true (as
//             scripts/sample-30day.mjs; a token gone quiet a week after it traded must not slip out of the count)
//   liquidity every token at the volume bar read on Solana (lib/onchain-liquidity.js, as it is; quote prices from
//             CoinGecko's token_price, as the census) and judged by judgeLiquidity() with SHED's remembered reading where
//             data/registry.json holds the token. Reads that failed on the RPC itself are read once more after a pause.
//   lists2    the token's own pool list where the census would read it (a read that failed, or under the bar after
//             leaving its curve); read again where the list names a pool not read
//   candles   the census's candle check of volume_usd.h24 (believed up to 1.5 times the 4-hour candles of the last 28
//             hours: the token chart, then the token's pools by address, else the last 24 hours of candles are v24)
//
// Call estimate (made 6 Dec, before any run; the census of 4 Dec used 1.36 CoinGecko calls a token in its candle step):
//   CoinGecko: curves 6 + tokens/multi 10 (+1 to 2 with include_inactive_source) + token_price 1 to 5 (at most 20)
//              + lists2 up to 1 a token the read leaves under the bar or failed (about 50 to 150; at most 280)
//              + candles about 1.4 a token still in after liquidity (about 150 to 400)
//              = about 250 to 650 calls. Cap 1,500 (--cap; never above 2,500), at about 400 a minute (the plan allows 500).
//   Solana RPC: getMultipleAccounts, 100 accounts a call: pools, then vaults, then quote mints, in 2 batches of up to
//              150 tokens; about 35 calls for the first read, up to as many again for the second try and the reads after
//              a pool list: about 35 to 130 calls. Cap 600 (--rpc-cap; never above 1,500).
//   Time: about 3 to 8 minutes. Deadline 30 minutes (--max-minutes; never above 45); the workflow stops the job at 50.
//
// The own-market rule (design edit 67, 7 Dec; lib/own-market.js) is NOT used for the verdicts: they keep the census's rule,
// so the recheck stays comparable with the cut of 4 Dec. counts.own_market and the last log line say whether that rule
// would change any of the 280, and which way: from the pools' sides in the replies the recheck already reads (tokens/multi
// top pools, and the pool lists it reads), with the tokens whose liquidity came from, or failed on, another token's
// market read again on Solana from their own pools (prices from the run's cache: no CoinGecko call).
//
// What is counted apart, per group, and kept out of N and M (M = tokens judged by rule B: still trading or dropped off):
//   liquidity unknown  rule B can't value the liquidity of a token trading at the volume bar (a pool on a program SHED
//                      doesn't decode, a curve whose quote token has no CoinGecko price, CoinGecko's figure at the bar
//                      with the read failed): the census counted these apart from m too. Fisher is also given with them
//                      counted as still trading and as not, and signs_tell needs the same answer all three ways.
//   could not judge    a read failed (tokens/multi, a pool list, the candles, the RPC after its second try), or a cap or
//                      the deadline stopped the run before the token was judged. complete is false when there are more
//                      than TOLERANCE of them in a group.
//
//   node scripts/census-recheck.mjs                 the real run, from 2026-12-11T21:41Z (COINGECKO_API_KEY and
//                                                   SOLANA_RPC_URL in the environment or .env; no SOLANA_RPC_URL: public RPC)
//   node scripts/census-recheck.mjs --base http://127.0.0.1:PORT/api/v3 --rpc-base http://127.0.0.1:PORT/rpc --out /tmp/x.json
//                                                   offline test against a local stub: loopback only, --out required (never
//                                                   data/census-recheck.json), the key from the environment only
//   node scripts/census-recheck.mjs --dry-run       (or DRY_RUN=1) the whole path on any day, today's data, the same real
//                                                   calls, the judging and the output built in memory; writes no file and
//                                                   prints only what went in and whether each stage ran: the two groups'
//                                                   sizes and ages, the registry's share of them, each stage completed or
//                                                   stopped, the calls (rounded up) and minutes, whether the output was
//                                                   built and would be complete. Never a verdict, a count of verdicts, a
//                                                   share, a range, a p, a token's state or address (see dryRunReport).
// Options: --cap 1500  --rpc-cap 600  --max-minutes 30  --out data/census-recheck.json
//          --overwrite (replace a complete result already in --out; a one-off recheck is not run again to pick a result)
// RECHECK_NOW (an ISO time) sets the clock for the offline test only: the script refuses it outside a test against a
// loopback stub, and in GitHub Actions. The workflow never sets it.
// Tests: node scripts/census-recheck.test.mjs (no network).
//
// Secrets: the CoinGecko key and SOLANA_RPC_URL (its URL holds a key) are never printed, logged or written: every line
// logged and every error passes through redact(), and the output is checked for both before it is written.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readLiquidity, judgeLiquidity, parseTokenPrices, ONCHAIN_RULE, TOKEN_PRICE_MAX } from '../lib/onchain-liquidity.js';
import { poolRow, ownMarket, ownVolume, OWN_MARKET_RULE } from '../lib/own-market.js';
import { SINCE, isKey, curveOf, pumpSwapPoolOf } from './census-probe.mjs'; // pure helpers; that script's main() runs only when started itself

const HOUR = 3600e3, DAY = 24 * HOUR, MIN = 60e3;
const CANDLE = 4 * HOUR, WINDOW = 24 * HOUR;
// The census this recheck belongs to: asserted on every run.
export const EXPECT = { cut: '2026-12-04T21:41:00.000Z', tokens: 280, with: 31, without: 249 };
export const EARLIEST = Date.parse(EXPECT.cut) + 7 * DAY; // 2026-12-11T21:41:00Z
// Rule B as scripts/census.mjs has it (RULE), checked on every run against data/census.json's rules.
const RULE = { alive_reserve_usd: 5000, volume_24h_usd: 5000, liquidity_unknown_below_usd: 10, h24_max_over_candles: 1.5 };
const POOLS_READ_MAX = 9;
const ONCHAIN = { max_pools: 20, call_ms: 10000, pause_public_ms: 450, pause_ms: 50, batch: 150, batch_seconds: 120 };
export const CAPS = { cg: 1500, cg_max: 2500, rpc: 600, rpc_max: 1500, minutes: 30, minutes_max: 45 };
const GAP_MS = 150;            // about 400 CoinGecko calls a minute, under the plan's 500
const BUDGET = { curves: 20, tokens: 30, prices: 20 };
const LISTS2_SHARE = 0.4, CANDLE_RESERVE = 1.5; // as the census
const RETRY_PAUSE_MS = 20000;  // before reading again the tokens whose read failed on the RPC itself
// could not judge, per group, above which the file is not complete: 2% of the group, at least 1
export const TOLERANCE = { with: 1, without: 4 };
export const LEVEL = 0.95, Z = 1.959963984540054;
const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';
// A read that failed on the RPC itself (lib/onchain-liquidity.js's fixed reasons), not on what the accounts hold.
const TRANSIT = /(no reply|out of time|HTTP \d+|RPC error|reply had no result|timeout|reply was not JSON|network error|reply not as expected|read stopped|^not read$)/;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const addr = id => String(id || '').replace(/^solana_/, '');
const round = v => (Number.isFinite(v) ? Math.round(v) : null);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
class Stop extends Error {}       // a cap, the deadline or a refused key: nothing more is asked of that service
class StepStop extends Error {}   // this step's own budget
class TokenFail extends Error {}  // one token could not be judged
export class Refuse extends Error {} // the run must not start: nothing is called, nothing written

// ---------------------------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------------------------
// Wilson score interval for k of n at LEVEL (scripts/census.mjs's wilson, with z to full precision). n 0: null.
export function wilson(k, n, z = Z) {
  if (!n) return null;
  const p = k / n, z2 = z * z, den = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / den, half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / den;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}
const logFact = (() => { const c = [0]; return n => { for (let i = c.length; i <= n; i++) c[i] = c[i - 1] + Math.log(i); return c[n]; }; })();
// Two-sided Fisher exact test of [[a, b], [c, d]]: the sum of the hypergeometric probabilities of every table with the
// same margins that is no more likely than the one seen (the usual definition, as scipy.stats.fisher_exact; a relative
// tolerance of 1e-7 counts ties as ties). A table with an empty row or column has p 1.
export function fisherExact(a, b, c, d) {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  if (!r1 || !r2 || !c1 || c1 === n) return 1;
  const lp = x => logFact(r1) + logFact(r2) + logFact(c1) + logFact(n - c1) - logFact(n) - logFact(x) - logFact(r1 - x) - logFact(c1 - x) - logFact(r2 - c1 + x);
  const seen = lp(a);
  let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const l = lp(x); if (l <= seen + 1e-7) p += Math.exp(l); }
  return Math.min(1, p);
}
// One comparison of the two groups: each N of M with its range, and Fisher's p.
export function compare(w, o) {
  const one = ({ n, m }) => { const r = wilson(n, m); return { n, m, share: m ? n / m : null, low: r ? r[0] : null, high: r ? r[1] : null, empty: !m }; };
  const W = one(w), O = one(o);
  const p = fisherExact(w.n, w.m - w.n, o.n, o.m - o.n);
  const apart = !W.empty && !O.empty && (W.high < O.low || O.high < W.low);
  const direction = W.empty || O.empty ? null : W.share < O.share ? 'fewer with signs still trading' : W.share > O.share ? 'more with signs still trading' : 'the same share';
  return { with_warning_signs: W, without_warning_signs: O, fisher_p: p, ranges_apart: apart, differs: p < 0.05 && apart, direction, both_empty: W.empty && O.empty };
}

// ---------------------------------------------------------------------------------------------
// Copied from scripts/census.mjs (same logic): the candle series helpers
// ---------------------------------------------------------------------------------------------
function samePool(a, b) {
  const sum = s => s.reduce((n, [, x]) => n + x.v, 0), top = s => s.reduce((m, c) => (c[1].v > (m?.[1].v ?? -1) ? c : m), null)?.[0];
  const sa = sum(a), sb = sum(b);
  return Math.abs(sa - sb) <= 0.02 * Math.max(sa, sb) + 1 && top(a) === top(b);
}
function toSeries(rows, created, into = new Map()) {
  for (const [ts, , h, , c, v] of rows) {
    const k = ts * 1000; if (k < created - CANDLE) continue;
    const cur = into.get(k) || { v: 0, h: 0, c };
    cur.v += +v; cur.h = Math.max(cur.h, +h); cur.c = +c; into.set(k, cur);
  }
  return [...into.entries()].sort((a, b) => a[0] - b[0]);
}

// Strips the key, the RPC URL, anything shaped like an api-key query, every URL but the public RPC's and CoinGecko's,
// and the keyed provider's host name (scripts/census.mjs's redact).
export function makeRedact(secrets) {
  const S = secrets.filter(s => s && s.length >= 6 && s !== PUBLIC_RPC);
  return s => {
    let t = String(s ?? '');
    for (const k of S) t = t.split(k).join('[redacted]');
    return t.replace(/(api[-_]?key|x_cg_pro_api_key)=[^&\s"'<>]+/gi, '[redacted]')
      .replace(/https?:\/\/[^\s"'<>]*/gi, u => (u.startsWith(PUBLIC_RPC) || /^https:\/\/(pro-api\.)?coingecko\.com\//.test(u) ? u : '[url]'))
      .replace(/[a-z0-9.-]*h[e]lius[a-z0-9.-]*/gi, '[rpc-host]');
  };
}

// Anything shaped like a Solana address (base58, 32 to 44 characters) becomes [address]: a dry run's lines never name a token.
export const scrubAddresses = s => String(s ?? '').replace(/[1-9A-HJ-NP-Za-km-z]{32,44}/g, '[address]');

// The census's groups and the checks that it is the census this recheck belongs to. Throws Refuse.
export function groupsOf(census) {
  const rows = census?.still_trading;
  if (!Array.isArray(rows)) throw new Refuse('data/census.json has no still_trading list.');
  if (census.span?.launched_before !== EXPECT.cut) throw new Refuse(`data/census.json's cut is ${census.span?.launched_before}, not ${EXPECT.cut}: this recheck belongs to that census only.`);
  if (rows.length !== EXPECT.tokens || census.headline?.m !== rows.length) throw new Refuse(`data/census.json holds ${rows.length} tokens still trading (headline m ${census.headline?.m}), not ${EXPECT.tokens}.`);
  const mints = rows.map(r => r.m);
  if (!mints.every(isKey) || new Set(mints).size !== mints.length) throw new Refuse('data/census.json\'s still_trading mints are not all distinct addresses.');
  const withSigns = rows.filter(r => Array.isArray(r.ws) && r.ws.length);
  if (withSigns.length !== EXPECT.with || census.headline?.m_with_warning_signs !== EXPECT.with) throw new Refuse(`data/census.json has ${withSigns.length} tokens with warning signs (headline ${census.headline?.m_with_warning_signs}), not ${EXPECT.with}.`);
  if (rows.length - withSigns.length !== EXPECT.without) throw new Refuse(`the group without warning signs holds ${rows.length - withSigns.length}, not ${EXPECT.without}.`);
  return rows.map(r => ({ row: r, group: Array.isArray(r.ws) && r.ws.length ? 'with' : 'without' }));
}

// ---------------------------------------------------------------------------------------------
// The recheck. Everything outside (files, clock, network) comes in through opts, so the test can run it offline.
//   census, censusText, registry   the parsed files (censusText for its sha256)
//   fetch                          used for CoinGecko and, counted and capped, for the RPC
//   cgBase, key, rpcUrl, rpcLabel, keyed, stub
//   now()                          the clock (Date.now, or the test's)
//   cap, rpcCap, maxMinutes, say, redact, pauses (false in the test)
// Returns the output object; throws Refuse before any call when the run must not start.
// ---------------------------------------------------------------------------------------------
export async function recheck(opts) {
  const { census, censusText = '', registry = {}, fetch: doFetch, cgBase, key, rpcUrl, rpcLabel = 'stub', keyed = false, stub = false,
    now = Date.now, cap = CAPS.cg, rpcCap = CAPS.rpc, maxMinutes = CAPS.minutes, say: sayOut = () => {}, redact = s => String(s), pauses = true,
    dryRun = false, secrets = [] } = opts;
  const T0 = now(), REAL0 = Date.now(), DEADLINE = REAL0 + maxMinutes * MIN;
  // a dry run prints only its own lines (dryRunReport and the stage lines), each also stripped of anything address-shaped
  const say = dryRun ? () => {} : sayOut, dryOut = s => sayOut(scrubAddresses(redact(s)));
  // the date guard holds for every real run; a dry run returns no outcome, so it may run on any day
  if (!dryRun && !(T0 >= EARLIEST)) throw new Refuse(`Too early: the recheck runs from ${iso(EARLIEST)}, a week after the census cut (${EXPECT.cut}). It is ${iso(T0)}.`);
  const members = groupsOf(census);
  const V = RULE.volume_24h_usd, R = RULE.alive_reserve_usd, U = RULE.liquidity_unknown_below_usd;
  const mins = () => ((Date.now() - REAL0) / MIN).toFixed(1);

  // ---- the census's rule, as its file has it ----
  const cr = census.rules || {};
  const want = { alive_reserve_usd: cr.alive_reserve_usd, volume_24h_usd: cr.volume_24h_usd, liquidity_unknown_below_usd: cr.liquidity_unknown_below_usd, h24_max_over_candles: cr.h24_max_over_candles,
    liquidity_onchain: cr.liquidity_onchain, liquidity_precedence: cr.liquidity_precedence, liquidity_unpriced_curve: cr.liquidity_unpriced_curve };
  const have = { ...RULE, liquidity_onchain: ONCHAIN_RULE.text, liquidity_precedence: ONCHAIN_RULE.precedence, liquidity_unpriced_curve: ONCHAIN_RULE.unpriced_curve };
  const ruleCheck = { against: 'data/census.json rules', differences: Object.keys(have).filter(k => want[k] !== have[k]).map(k => (typeof have[k] === 'number' ? `${k}: recheck ${have[k]}, census ${want[k]}` : `${k}: the text differs`)) };
  ruleCheck.matches = !ruleCheck.differences.length;
  if (dryRun) dryOut(`DRY RUN of the recheck at ${iso(T0)} (the real run waits for ${iso(EARLIEST)}): ${members.length} tokens from data/census.json (${EXPECT.with} with warning signs, ${EXPECT.without} without). CoinGecko cap ${cap}, RPC cap ${rpcCap} (${rpcLabel}), ${maxMinutes} min. This log shows inputs and stages only, never a result.`);
  say(`Recheck of the census cut ${EXPECT.cut}: ${members.length} tokens (${EXPECT.with} with warning signs, ${EXPECT.without} without) at ${iso(T0)}. CoinGecko cap ${cap}, RPC cap ${rpcCap} (${rpcLabel}), ${maxMinutes} min. Rule ${ruleCheck.matches ? 'matches the census' : `DOES NOT MATCH the census (${ruleCheck.differences.join('; ')})`}.`);

  // ---- CoinGecko: one call (the census's cg: pacing, retries, stops) ----
  let calls = 0, lastCall = 0, retries = 0, refusedInARow = 0, downInARow = 0, cgStopped = null;
  const byStep = {}, steps = {}, dryErrors = [];
  let step = null;
  async function cg(path, params = {}) {
    if (cgStopped) throw new Stop(cgStopped);
    const url = `${cgBase}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
    let last = { status: 0, body: null, error: 'not sent' };
    for (let attempt = 0; attempt < 4; attempt++) {
      const over = calls >= cap ? `CoinGecko call cap of ${cap} reached` : Date.now() > DEADLINE ? `time limit of ${maxMinutes} minutes reached` : null;
      if (over && attempt === 0) { cgStopped = over; throw new Stop(over); }
      if (step && step.used >= step.budget && attempt === 0) throw new StepStop(`step budget of ${step.budget} calls reached`);
      if (over || (step && step.used >= step.budget)) break;
      const wait = lastCall + (stub ? 0 : GAP_MS) - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall = Date.now(); calls++; if (attempt) retries++;
      if (step) { step.used++; bump(byStep, step.name); }
      try {
        const res = await doFetch(url, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
        const text = await res.text();
        let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
        last = { status: res.status, body: res.ok ? body : null, error: res.ok ? (body === null ? 'reply was not JSON' : null) : redact(text.slice(0, 160)) };
        refusedInARow = res.status === 401 || res.status === 403 ? refusedInARow + 1 : 0;
        if (res.status !== 429 && res.status < 500) break;
      } catch (e) { last = { status: 0, body: null, error: e?.name === 'TimeoutError' ? 'timeout' : 'network error' }; }
      if (attempt < 3) await sleep(stub ? 1 : 1000 * 2 ** attempt);
    }
    downInARow = last.status === 0 || last.status === 429 || last.status >= 500 ? downInARow + 1 : 0;
    if (refusedInARow >= 5) { cgStopped = `CoinGecko refused the key or the plan ${refusedInARow} times in a row (HTTP ${last.status})`; throw new Stop(cgStopped); }
    if (downInARow >= 5) { cgStopped = `CoinGecko did not answer ${downInARow} calls in a row (HTTP ${last.status})`; throw new Stop(cgStopped); }
    return last;
  }
  async function runStep(name, budget, fn) {
    const into = steps[name] = { budget: Math.max(0, Math.floor(budget)), calls: 0, stopped: null };
    step = { name, budget: into.budget, used: 0 };
    try { await fn(into); }
    catch (e) {
      into.stopped = e instanceof Stop || e instanceof StepStop ? e.message : `error: ${redact(e?.message || e).slice(0, 160)}`;
      into.kind = e instanceof Stop ? 'stop' : e instanceof StepStop ? 'budget' : 'error';
      if (!(e instanceof Stop || e instanceof StepStop)) say(`Step ${name} failed: ${redact(e?.stack || e).slice(0, 400)}`);
      if (into.kind === 'error') dryErrors.push(`${name}: ${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 200)}`);
    }
    into.calls = step.used; step = null;
    say(`Step ${name}: ${into.calls} CoinGecko calls${into.stopped ? `, stopped (${into.stopped})` : ''}; ${calls} of ${cap} so far, ${rpcCalls} RPC calls (${mins()} min)`);
    // dry run: completed or stopped, and why in kind only (a stage's own budget depends on how many tokens are still in)
    if (dryRun) dryOut(`Stage ${name}: ${!into.kind ? 'completed' : into.kind === 'stop' ? `stopped (${into.stopped})` : into.kind === 'budget' ? 'stopped (its own call budget)' : 'FAILED (error, below)'}.`);
  }
  const left = () => Math.max(0, cap - calls);

  // ---- Solana RPC: the counted, capped fetch the liquidity module uses ----
  let rpcCalls = 0, rpcStopped = null;
  const libFetch = (u, o) => {
    if (rpcCalls >= rpcCap) { rpcStopped = rpcStopped || `RPC call cap of ${rpcCap} reached`; return Promise.reject(new Error('cap')); }
    if (Date.now() > DEADLINE) return Promise.reject(new Error('deadline'));
    rpcCalls++; return doFetch(u, o);
  };

  // ---- the tokens, as the census left them ----
  const list = members.map(({ row, group }) => {
    const mint = row.m, curve = curveOf(mint), reg = registry[mint];
    // the census's megafilter rows are not kept in its file; in their place, the pools it named for the token (its main
    // pool and the pool its liquidity was read on), marked as a pool after migration where they are not the curve
    const rows = [row.p, row.lq_pool].filter(isKey).map(a => ({ address: a, list: a === curve ? 'pump-fun' : 'other' }));
    return { mint, group, symbol: typeof row.s === 'string' ? row.s.slice(0, 32) : null, created: Date.parse(row.t), curve, rows,
      regPools: Array.isArray(reg?.pools) ? reg.pools.filter(isKey) : [], regLiq: reg?.liq ?? null, inRegistry: !!reg,
      curveDone: false, movedTo: null, listed: null, multi: null };
  });
  const byMint = new Map(list.map(t => [t.mint, t]));
  const leaveOut = (t, reason) => { if (!t.out) t.out = reason; };
  const counts = {};

  // ---- curves: launchpad_details ----
  counts.curves = { asked: 0, returned: 0, complete: 0, moved_to_known: 0, failed_calls: 0 };
  await runStep('curves', BUDGET.curves, async () => {
    for (const part of chunk(list, 50)) {
      const r = await cg(`/onchain/networks/solana/pools/multi/${part.map(t => t.curve).join(',')}`);
      counts.curves.asked += part.length;
      if (r.status !== 200) { counts.curves.failed_calls++; continue; }
      const byCurve = new Map(part.map(t => [t.curve, t]));
      for (const p of r.body?.data || []) {
        const t = byCurve.get(p?.attributes?.address); if (!t) continue;
        counts.curves.returned++;
        const lp = p.attributes.launchpad_details && typeof p.attributes.launchpad_details === 'object' ? p.attributes.launchpad_details : null;
        t.curveDone = lp?.completed === true; if (t.curveDone) counts.curves.complete++;
        if (isKey(lp?.migrated_destination_pool_address)) { t.movedTo = lp.migrated_destination_pool_address; counts.curves.moved_to_known++; }
      }
    }
  });

  // ---- tokens: tokens/multi with top_pools (as the census), then include_inactive_source for the ones not returned ----
  counts.tokens = { asked: 0, returned: 0, returned_only_with_inactive_source: 0, not_returned: 0, failed: 0, at_volume_bar: 0, under_volume_bar: 0, volume_missing: 0 };
  const multi = async (group, extra) => {
    const r = await cg(`/onchain/networks/solana/tokens/multi/${group.map(t => t.mint).join(',')}`, { include: 'top_pools', ...extra });
    if (r.status !== 200) { for (const t of group) t.multi = `HTTP ${r.status}`; return; }
    const incObj = new Map((r.body?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
    const inc = new Map([...incObj].map(([k, x]) => [k, x.attributes]));
    const got = new Map((r.body?.data || []).map(x => [x.attributes?.address || addr(x.id), x]));
    for (const t of group) {
      const tok = got.get(t.mint);
      if (!tok) { t.multi = 'not returned'; continue; }
      t.multi = 'returned'; t.multiVia = extra.include_inactive_source ? 'inactive' : 'plain';
      let best = null; t.topPools = [];
      t.topRows = (tok.relationships?.top_pools?.data || []).map(ref => incObj.get(ref.id)).filter(Boolean).map(x => poolRow(x, t.mint)); // own-market report only
      for (const ref of tok.relationships?.top_pools?.data || []) {
        const p = inc.get(ref.id); if (!p) continue;
        if (!best || +p.reserve_in_usd > +best.reserve_in_usd) best = p;
        if (p.address) t.topPools.push({ address: p.address, vol24: parseFloat(p.volume_usd?.h24) || 0 });
      }
      t.mainPool = best?.address || t.curve;
      t.liqCg = +(best?.reserve_in_usd || 0);
      t.vol24 = parseFloat(tok.attributes?.volume_usd?.h24);
    }
  };
  await runStep('tokens', BUDGET.tokens, async () => {
    for (const group of chunk(list, 30)) { counts.tokens.asked += group.length; await multi(group, {}); }
    const again = list.filter(t => t.multi === 'not returned');
    for (const group of chunk(again, 30)) await multi(group, { include_inactive_source: 'true' });
  });
  for (const t of list) {
    if (t.multi !== 'returned') {
      if (t.multi === 'not returned') { counts.tokens.not_returned++; leaveOut(t, 'not returned by tokens/multi, even with include_inactive_source'); }
      else { counts.tokens.failed++; leaveOut(t, `tokens/multi not asked or failed (${t.multi || 'CoinGecko cap or time limit'})`); }
      continue;
    }
    counts.tokens.returned++; if (t.multiVia === 'inactive') counts.tokens.returned_only_with_inactive_source++;
    if (!Number.isFinite(t.vol24)) counts.tokens.volume_missing++;
    else if (t.vol24 >= V) counts.tokens.at_volume_bar++;
    else { counts.tokens.under_volume_bar++; t.dropped = 'under the volume bar (volume_usd.h24)'; t.v24 = t.vol24; t.v24From = 'volume_usd.h24'; }
  }

  // ---- liquidity on Solana (the census's readBatch) ----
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
  const poolsKnown = t => [...new Set([t.curve, t.mainPool, ...t.regPools, ...t.rows.map(p => p.address), ...(t.topPools || []).map(p => p.address), t.movedTo, pumpSwapPoolOf(t.mint), ...(Array.isArray(t.listed) ? t.listed.map(p => p.address) : [])].filter(isKey))];
  const liqRun = { rpc: rpcLabel, batches: 0, read: 0, at_bar: 0, under_bar: 0, failed: 0, failed_by_reason: {}, slot: null, not_read: 0, second_try: { tried: 0, read: 0 } };
  async function readBatch(ts, why) {
    for (const part of chunk(ts, ONCHAIN.batch)) {
      if (rpcCap - rpcCalls < 60) { rpcStopped = rpcStopped || `RPC call cap of ${rpcCap} nearly reached`; for (const t of part) t.read = t.read || null; liqRun.not_read += part.length; continue; }
      if (Date.now() > DEADLINE) { liqRun.not_read += part.length; continue; }
      const res = await readLiquidity({ fetch: libFetch, rpcUrl, tokens: part.map(t => ({ mint: t.mint, pools: poolsKnown(t) })), prices, barUsd: R,
        timeoutMs: ONCHAIN.call_ms, deadline: Math.min(DEADLINE, Date.now() + ONCHAIN.batch_seconds * 1000), pauseMs: stub ? 0 : keyed ? ONCHAIN.pause_ms : ONCHAIN.pause_public_ms, maxPools: ONCHAIN.max_pools });
      liqRun.batches++; if (res.slot) liqRun.slot = Math.max(liqRun.slot || 0, res.slot);
      const capHit = rpcCalls >= rpcCap;
      for (const t of part) {
        const read = res.results.get(t.mint) || { ok: false, reason: 'not read' };
        if (capHit && !read.ok) { t.read = null; liqRun.not_read++; continue; }
        t.read = read; t.readWhy = why; t.poolsSent = poolsKnown(t);
        const j = judgeLiquidity({ reported: t.liqCg, read, last: t.regLiq, mainPool: t.mainPool, unknownBelow: U, bar: R });
        t.lq = j.lq; t.liq = j.liq; t.lqw = j.lqw ?? null;
      }
    }
  }
  const inTransit = t => !!(t.read && !t.read.ok && TRANSIT.test(String(t.read.reason)));
  const atBar = list.filter(t => t.multi === 'returned' && Number.isFinite(t.vol24) && t.vol24 >= V);
  await runStep('liquidity', BUDGET.prices + 5, async () => {
    await readBatch(atBar, 'first read');
    // a read that failed on the RPC itself is read once more after a pause (the census read once; the rule is the same)
    const again = atBar.filter(inTransit);
    liqRun.second_try.tried = again.length;
    if (again.length) {
      if (pauses) await sleep(RETRY_PAUSE_MS);
      await readBatch(again, 'second try');
      liqRun.second_try.read = again.filter(t => t.read?.ok).length;
    }
  });
  const tally = () => {
    const ts = atBar.filter(t => t.read);
    Object.assign(liqRun, { read: ts.filter(t => t.read.ok).length, at_bar: ts.filter(t => t.read.ok && t.read.usd >= R).length, under_bar: ts.filter(t => t.read.ok && t.read.usd < R).length, failed: ts.filter(t => !t.read.ok).length, failed_by_reason: {} });
    for (const t of ts.filter(t => !t.read.ok)) bump(liqRun.failed_by_reason, String(t.read.reason).slice(0, 90));
  };
  tally();
  liqRun.most_failed = liqRun.failed >= 10 && liqRun.failed > 0.5 * (liqRun.read + liqRun.failed);
  if (liqRun.most_failed) for (const t of atBar) if (t.read && !t.read.ok) { t.read = null; t.readBroken = true; }

  // ---- lists2: the token's own pool list where the read could have missed a pool (the census's rule) ----
  const listPools = async t => {
    const r = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(t.mint)}/pools`);
    if (r.status === 404) { t.listed = []; t.listedRows = []; return; }
    if (r.status !== 200 || !Array.isArray(r.body?.data)) throw new TokenFail(`pool list: HTTP ${r.status}`);
    t.listedRows = r.body.data.map(p => poolRow(p, t.mint)); // own-market report only
    t.listed = [...new Set(r.body.data.map(p => p?.attributes?.address).filter(a => typeof a === 'string' && /^[A-Za-z0-9]{8,64}$/.test(a)))].map(address => ({ address }));
  };
  const left2 = t => t.read && (!t.read.ok || (t.read.usd < R && (t.curveDone || t.mainPool !== t.curve || t.rows.some(p => p.list !== 'pump-fun') || t.read.pools_closed > 0 || isKey(t.movedTo))));
  const want2 = atBar.filter(left2).sort((a, b) => b.vol24 - a.vol24);
  counts.lists2 = { wanted: want2.length, read: 0, failed: 0, new_pools: 0, read_again: 0, now_at_bar: 0, not_read: 0 };
  const stillIn = atBar.filter(t => t.read && (!t.read.ok || t.read.usd >= R)).length;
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
  for (const t of atBar) {
    if (t.readBroken) { leaveOut(t, 'liquidity: most reads on Solana failed this run'); continue; }
    if (!t.read) { leaveOut(t, 'liquidity not read (RPC cap or time limit)'); continue; }
    if (t.list2) { leaveOut(t, `liquidity: its own pool list was wanted and not read (${t.list2.startsWith('not asked') ? 'CoinGecko budget' : t.list2})`); continue; }
    if (t.lq !== 'unknown' && !(t.liq >= R)) t.dropped = t.lq === 'chain' ? 'liquidity under the bar (read on Solana)' : 'liquidity under the bar (CoinGecko figure stands after a failed read)';
  }

  // ---- candles: the census's check of volume_usd.h24 ----
  const candleRun = { checked: 0, backed_by_the_chart: 0, pools_read: 0, pools_added: 0, backed_with_pools: 0, not_backed: 0, not_backed_under_bar: 0, volume_missing_judged_on_candles: 0, failed: 0, not_checked: 0, lists_read: 0 };
  const inPlay = atBar.filter(t => t.read && !t.out && !t.dropped).sort((a, b) => a.created - b.created);
  const noVol = list.filter(t => t.multi === 'returned' && !Number.isFinite(t.vol24));
  await runStep('candles', left(), async () => {
    const limit = Math.min(1000, Math.ceil((now() - SINCE) / CANDLE) + 12);
    const ohlcv = async path => {
      const r = await cg(path, { aggregate: 4, limit, currency: 'usd' });
      if (r.status === 404) return null;
      if (r.status !== 200) throw new TokenFail(`OHLCV: HTTP ${r.status}`);
      return r.body?.data?.attributes?.ohlcv_list || null;
    };
    for (const t of [...inPlay, ...noVol]) {
      const at = now(), recent = at - WINDOW, recent28 = at - WINDOW - CANDLE;
      const measure = () => { t.candle24 = t.candles.filter(([ts]) => ts >= recent).reduce((s, [, x]) => s + x.v, 0); t.candle28 = t.candles.filter(([ts]) => ts >= recent28).reduce((s, [, x]) => s + x.v, 0); };
      const h24High = () => Number.isFinite(t.vol24) && t.vol24 >= V && t.vol24 > RULE.h24_max_over_candles * t.candle28;
      try {
        const rows = await ohlcv(`/onchain/networks/solana/tokens/${t.mint}/ohlcv/hour`);
        t.chart = toSeries(rows || [], t.created); t.candles = t.chart; t.poolsRead = []; t.chartPool = null;
        measure(); candleRun.checked++;
        if (rows && Number.isFinite(t.vol24) && !h24High()) { t.v24 = t.vol24; t.v24From = 'volume_usd.h24'; candleRun.backed_by_the_chart++; continue; }
        if (t.listed === null) { await listPools(t); candleRun.lists_read++; }
        const kept = [...new Set([t.curve, ...t.regPools].filter(Boolean))];
        const more = [t.mainPool, ...[...(t.topPools || [])].sort((a, b) => b.vol24 - a.vol24).map(p => p.address), ...t.listed.map(p => p.address)].filter(Boolean);
        const known = [...new Set([...kept, ...more])].slice(0, Math.max(kept.length, POOLS_READ_MAX));
        const addPool = async pool => {
          const series = toSeries((await ohlcv(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`)) || [], t.created);
          t.poolsRead.push(pool); candleRun.pools_read++;
          if (!series.some(([, x]) => x.v > 0)) return false;
          if (!t.chartPool && samePool(series, t.chart)) { t.chartPool = pool; return false; }
          const into = new Map(t.candles.map(([k, x]) => [k, { ...x }]));
          for (const [k, x] of series) { const cur = into.get(k) || { v: 0, h: 0, c: x.c }; cur.v += x.v; cur.h = Math.max(cur.h, x.h); into.set(k, cur); }
          t.candles = [...into.entries()].sort((a, b) => a[0] - b[0]); candleRun.pools_added++;
          return true;
        };
        if (!rows || known.length > 1) for (const pool of known) await addPool(pool);
        measure();
        if (h24High()) {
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
  const late = noVol.filter(t => t.v24 >= V && !t.out && !t.read);
  if (late.length) {
    await readBatch(late, 'after its candles');
    for (const t of late) { if (!t.read) leaveOut(t, 'liquidity not read (RPC cap or time limit)'); else if (t.lq !== 'unknown' && !(t.liq >= R)) t.dropped = 'liquidity under the bar'; }
  }
  for (const t of noVol) if (!t.out && !t.dropped && !(t.v24 >= V)) t.dropped = 'under the volume bar on its candles';
  const checkedAt = now(); // the end of the run: the time the verdicts describe

  // ---- each token's result ----
  for (const t of list) {
    if (t.out) { t.result = 'could not judge'; t.why = t.out; continue; }
    if (t.dropped) { t.result = 'dropped off'; t.why = t.dropped; continue; }
    if (Number.isFinite(t.v24) && t.v24 >= V && t.lq !== 'unknown' && t.liq >= R) { t.result = 'still trading'; continue; }
    if (Number.isFinite(t.v24) && t.v24 >= V && t.lq === 'unknown') {
      // rule B can't value it; but a read that failed on the RPC itself, or a quote price whose CoinGecko call failed, is
      // a failed read, not an unknown
      if (inTransit(t)) { t.result = 'could not judge'; t.why = 'liquidity read failed on the RPC (after a second try)'; continue; }
      if (priceFailed && t.read?.unpriced_curve) { t.result = 'could not judge'; t.why = 'a quote price call to CoinGecko failed'; continue; }
      t.result = 'liquidity unknown'; t.why = t.lqw || 'no liquidity figure'; continue;
    }
    t.result = 'dropped off'; t.why = 'not at both bars';
  }

  // ---- design edit 67: would the own-market rule change any verdict? (report only; the verdicts above stand) ----
  const ownCheck = { about: `Report only: the verdicts and every figure above keep the census's rule (comparable with the cut). Under SHED's own-market rule (lib/own-market.js, design edit 67: ${OWN_MARKET_RULE.page}) a token with a pool that is another token's market is judged again from its own pools: v24 less those pools' volume_usd.h24 (where v24 came from candles that read such a pool, this is approximate), and, at the volume bar, its liquidity read again on Solana without them where its reading came from, or failed with, one of them. Pools known: tokens/multi top pools and, where read, the token's pool list.`,
    compared: 0, not_compared: 0, with_foreign_pool: 0, foreign_pools: 0, reread: 0, reread_failed: 0, changed: 0, changed_with: 0, changed_without: 0, changes: {} };
  const ownTs = [];
  for (const t of list) {
    if (!['still trading', 'dropped off', 'liquidity unknown'].includes(t.result)) { ownCheck.not_compared++; continue; }
    ownCheck.compared++;
    const rows = [...(t.topRows || []), ...(t.listedRows || [])];
    const own = ownMarket(rows, { mint: t.mint, launchPool: t.curve, launchpads: ['pump-fun', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab', 'meteora-dbc', 'boop-fun'] });
    if (!own.foreign.size) continue;
    ownCheck.with_foreign_pool++; ownCheck.foreign_pools += own.foreign.size;
    const v24 = ownVolume(t.v24, rows, own.foreign);
    const best = rows.filter(x => x.address && !own.foreign.has(x.address)).reduce((a, b) => (!a || b.reserve > a.reserve ? b : a), null);
    ownTs.push({ t, own, v24, reported: best && Number.isFinite(best.reserve) ? best.reserve : 0, mainPool: best?.address || t.curve,
      reread: Number.isFinite(v24) && v24 >= V && !!t.read && (!t.read.ok || own.foreign.has(t.read.pool)) });
  }
  const again = ownTs.filter(x => x.reread);
  if (again.length) {
    ownCheck.reread = again.length;
    try { // counted against the RPC cap, but never stops the run or marks it incomplete
      const ownFetch = (u, o) => (rpcCalls >= rpcCap || Date.now() > DEADLINE ? Promise.reject(new Error('cap')) : (rpcCalls++, doFetch(u, o)));
      const res = await readLiquidity({ fetch: ownFetch, rpcUrl, tokens: again.map(x => ({ mint: x.t.mint, pools: poolsKnown(x.t).filter(p => !x.own.foreign.has(p)) })),
        prices: async mints => Object.fromEntries(mints.filter(m => priceCache[m] > 0).map(m => [m, priceCache[m]])), barUsd: R,
        timeoutMs: ONCHAIN.call_ms, deadline: Math.min(DEADLINE + 2 * MIN, Date.now() + ONCHAIN.batch_seconds * 1000), pauseMs: stub ? 0 : keyed ? ONCHAIN.pause_ms : ONCHAIN.pause_public_ms, maxPools: ONCHAIN.max_pools });
      for (const x of again) x.read = res.results.get(x.t.mint) || { ok: false, reason: 'not read' };
    } catch { for (const x of again) x.read = { ok: false, reason: 'read stopped' }; }
  }
  for (const x of ownTs) {
    const { t } = x;
    let r;
    if (!(Number.isFinite(x.v24) && x.v24 >= V)) r = 'dropped off';
    else {
      const read = x.reread ? x.read : t.read;
      if (x.reread && !x.read?.ok) ownCheck.reread_failed++;
      const j = read ? judgeLiquidity({ reported: x.reported, read, last: t.regLiq, mainPool: x.mainPool, unknownBelow: U, bar: R }) : { lq: t.lq, liq: t.liq };
      r = j.lq !== 'unknown' && j.liq >= R ? 'still trading' : j.lq === 'unknown' ? 'liquidity unknown' : 'dropped off';
    }
    if (r === t.result) continue;
    ownCheck.changed++; ownCheck[t.group === 'with' ? 'changed_with' : 'changed_without']++;
    bump(ownCheck.changes, `${t.result} -> ${r}`);
  }

  // ---- counts and statistics ----
  const per = g => {
    const ts = list.filter(t => t.group === g), by = r => ts.filter(t => t.result === r);
    const reasons = r => by(r).reduce((o, t) => (bump(o, t.why), o), {});
    return { at_cut: ts.length, still_trading: by('still trading').length, dropped_off: by('dropped off').length,
      m: by('still trading').length + by('dropped off').length, liquidity_unknown: by('liquidity unknown').length, could_not_judge: by('could not judge').length,
      dropped_by_reason: reasons('dropped off'), liquidity_unknown_by_reason: reasons('liquidity unknown'), could_not_judge_by_reason: reasons('could not judge'),
      ...(g === 'without' ? { signs_not_checked_at_cut: members.filter(x => x.group === g && x.row.ws === null).length } : {}) };
  };
  const W = per('with'), O = per('without');
  const main = compare({ n: W.still_trading, m: W.m }, { n: O.still_trading, m: O.m });
  const asTrading = compare({ n: W.still_trading + W.liquidity_unknown, m: W.m + W.liquidity_unknown }, { n: O.still_trading + O.liquidity_unknown, m: O.m + O.liquidity_unknown });
  const asNot = compare({ n: W.still_trading, m: W.m + W.liquidity_unknown }, { n: O.still_trading, m: O.m + O.liquidity_unknown });

  // ---- complete? ----
  const why = [];
  const unclassified = list.filter(t => !t.result).length;
  if (unclassified) why.push(`${unclassified} tokens have no result`);
  if (!ruleCheck.matches) why.push(`the rule differs from the census's (${ruleCheck.differences.join('; ')})`);
  if (W.could_not_judge > TOLERANCE.with) why.push(`${W.could_not_judge} tokens with warning signs could not be judged (at most ${TOLERANCE.with})`);
  if (O.could_not_judge > TOLERANCE.without) why.push(`${O.could_not_judge} tokens without warning signs could not be judged (at most ${TOLERANCE.without})`);
  if (liqRun.most_failed) why.push('most reads on Solana failed');
  if (cgStopped) why.push(`CoinGecko: ${cgStopped}`);
  if (rpcStopped) why.push(`Solana RPC: ${rpcStopped}`);
  const complete = !why.length;
  const signsTell = complete && !main.both_empty && [main, asTrading, asNot].every(c => c.differs) && new Set([main, asTrading, asNot].map(c => c.direction)).size === 1;

  const groupsDef = { with: 'ws non-empty in data/census.json still_trading (the census\'s warning signs at its cut)', without: 'every other token in data/census.json still_trading (ws empty, or null where the signs could not be checked at the cut)' };
  const out = {
    generated_at: iso(T0),
    complete,
    incomplete_because: why,
    purpose: `${stub ? 'A TEST against a local stub, not CoinGecko or Solana: never published. ' : ''}The warning-signs recheck (docs/PLAN.md, 6 Dec, item 1): the ${EXPECT.tokens} Pump.fun launches the survivors census found still trading at its cut, judged again by the same rule B at least a week later, in two groups fixed at the cut, with warning signs and without. Do SHED's warning signs tell who lasts? The file says so either way. "Still trading", "dropped off", "liquidity unknown" and the warning signs are SHED's labels from CoinGecko data and SHED's own reading of pools on Solana, not CoinGecko fields.`,
    attribution: 'Trading data: CoinGecko API (GeckoTerminal onchain endpoints). Liquidity: read on Solana by SHED. Groups: data/census.json at its cut. Labels and counts: SHED\'s.',
    census: { file: 'data/census.json', sha256: createHash('sha256').update(censusText).digest('hex'), generated_at: census.generated_at ?? null, cut: EXPECT.cut, checked_at: census.headline?.checked_at ?? null, still_trading: census.headline?.m ?? null, with_warning_signs: census.headline?.m_with_warning_signs ?? null },
    recheck: { started_at: iso(T0), checked_at: iso(checkedAt), earliest_allowed: iso(EARLIEST), days_after_cut: +((T0 - Date.parse(EXPECT.cut)) / DAY).toFixed(2) },
    headline: {
      about: 'The figures for the page line, all from this run (stats.main). n of m still trading at checked_at, per group; m excludes liquidity unknown and could not judge, given apart. low and high: Wilson range at level. fisher_p: two-sided, unrounded. signs_tell: the page shows "the signs told who lasted" only when it is true, and says they did not otherwise. Read only when complete.',
      checked_at: iso(checkedAt), complete, level: LEVEL,
      with_warning_signs: { at_cut: W.at_cut, n: W.still_trading, m: W.m, low: main.with_warning_signs.low, high: main.with_warning_signs.high, liquidity_unknown: W.liquidity_unknown, could_not_judge: W.could_not_judge },
      without_warning_signs: { at_cut: O.at_cut, n: O.still_trading, m: O.m, low: main.without_warning_signs.low, high: main.without_warning_signs.high, liquidity_unknown: O.liquidity_unknown, could_not_judge: O.could_not_judge },
      fisher_p: main.fisher_p, direction: main.direction, signs_tell: signsTell, both_empty: main.both_empty,
    },
    rule: { ...RULE, liquidity_onchain: ONCHAIN_RULE.text, liquidity_precedence: ONCHAIN_RULE.precedence, liquidity_unpriced_curve: ONCHAIN_RULE.unpriced_curve,
      still_trading: 'rule B: liquidity known (read on Solana by SHED, or CoinGecko\'s figure where the read failed and it is under the bar, which can only fail a token) at alive_reserve_usd or more, and v24 at volume_24h_usd or more; as scripts/census.mjs judged at the cut', rule_check: ruleCheck },
    method: {
      groups: { ...groupsDef, fixed: 'Fixed at the census cut; signs are never recomputed. Later changes to how signs are read (docs/PLAN.md, 6 Dec, item 2) do not move these groups.' },
      m_counts: 'M is the tokens of the group judged by rule B at the recheck: still trading plus dropped off. N is those still trading. Liquidity unknown and could not judge are outside N and M, counted per group (counts), so a share is never raised or lowered by a token rule B could not decide or SHED could not read. The census kept liquidity unknown out of m in the same way.',
      liquidity_unknown: 'Trading at the volume bar while rule B can\'t value the liquidity (a pool on a program SHED does not decode, a curve whose quote token CoinGecko gives no price, or CoinGecko\'s figure at the bar after a failed read). stats gives the comparison three ways: without them (main), with them counted as still trading (unknown_as_trading), and as not (unknown_as_not_trading).',
      could_not_judge: `A read failed (tokens/multi even with include_inactive_source, a pool list, the candles, the RPC after a second try, a quote price call), or a cap or the time limit stopped the run first. Allowed per group before the file is not complete: ${TOLERANCE.with} with warning signs, ${TOLERANCE.without} without (2% of the group, at least 1).`,
      stats: `Wilson score interval at level ${LEVEL} (z ${Z}) for each group's N of M; Fisher's exact test, two-sided, of the 2x2 table [[N with, M with - N with], [N without, M without - N without]] (p 1 when a row or column is empty). differs: p under 0.05 and the two Wilson ranges apart. signs_tell: complete, and differs in the same direction all three ways (main, unknown_as_trading, unknown_as_not_trading). Shares, bounds and p unrounded.`,
      judged: [
        'The tokens and groups: data/census.json still_trading, as it is.',
        'curves: pools/multi on each Pump.fun curve derived from the mint: launchpad_details.completed and migrated_destination_pool_address.',
        'tokens: tokens/multi with top_pools: volume_usd.h24, CoinGecko\'s main pool (the top pool with the most liquidity) and its reserve_in_usd. Not returned: asked again with include_inactive_source=true.',
        'Liquidity: every token at the volume bar read on Solana with lib/onchain-liquidity.js and judged by judgeLiquidity (SHED\'s remembered reading where data/registry.json holds the token). Pools sent: the curve, CoinGecko\'s main and top pools, the census\'s main pool and liquidity pool for the token, the pool the curve moved to, the PumpSwap pool derived from the mint, the registry\'s pools, and the token\'s own pool list where it was read. Quote prices: CoinGecko\'s /onchain/simple/networks/solana/token_price.',
        'The token\'s own pool list (tokens/{address}/pools) for every token whose read failed, or that the read left under the bar after leaving its curve; read again where it names a new pool.',
        'v24: volume_usd.h24, believed only up to h24_max_over_candles times its 4-hour candles of the last 28 hours (the token chart, then its pools by address); otherwise its candles of the last 24 hours. No volume_usd.h24: its candles.',
      ],
      differs_from_census: [
        'No megafilter or identity step: the tokens are known. The census\'s megafilter rows for each token are not in its file; in their place the recheck sends the census\'s main pool (p) and liquidity pool (lq_pool) for the token, and counts the token as having left its curve where either is not the curve (the census\'s test for reading the pool list).',
        'launchpad_details come from one pools/multi call on the curves, as the census\'s identity step did for tokens its lists did not show on their curve.',
        'tokens/multi is asked again with include_inactive_source=true for tokens it does not return (as scripts/sample-30day.mjs): the census left such tokens out, but a week later a token not returned is more likely gone quiet, and leaving it out would raise the survivors\' share.',
        'A liquidity read that failed on the RPC itself is read once more after a pause; a token still failing that way, with liquidity unknown, is counted as could not judge, not liquidity unknown (the census counted it unknown; both are outside N and M).',
        'No warning signs and no launch count: signs are fixed at the cut.',
      ],
    },
    counts: { with_warning_signs: W, without_warning_signs: O, own_market: ownCheck,
      steps: { curves: counts.curves, tokens: counts.tokens, liquidity: { ...liqRun, price_calls: priceCalls, price_calls_failed: priceFailed }, lists2: counts.lists2, candles: candleRun } },
    stats: { level: LEVEL, z: Z, main, unknown_as_trading: asTrading, unknown_as_not_trading: asNot, signs_tell: signsTell, both_empty: main.both_empty,
      about: 'main: N and M as defined in method.m_counts. signs_tell is the flag the page reads; it never decides it itself.' },
    api: { coingecko_calls: calls, coingecko_cap: cap, coingecko_retries: retries, coingecko_stopped: cgStopped, by_step: byStep, steps, rpc_calls: rpcCalls, rpc_cap: rpcCap, rpc_stopped: rpcStopped, rpc: rpcLabel, minutes: +((Date.now() - REAL0) / MIN).toFixed(1) },
    tokens: list.map(t => ({ m: t.mint, g: t.group, r: t.result, ...(t.why ? { why: t.why } : {}), v24: round(t.v24), ...(t.v24From ? { v24_from: t.v24From } : {}), l: round(t.liq), ...(t.lq ? { lq: t.lq } : {}) })),
  };
  // ---- dry run: what went in and whether each stage ran; never a verdict, a count of verdicts, a share, a range or a p ----
  // Built from the inputs (the census's rows, the registry), the run's own bookkeeping (stages, calls, caps) and booleans
  // about the output. Call counts and minutes are rounded up: the candle step's calls grow with the tokens still in after
  // the liquidity read, so an exact count would hint at the result. Both groups' tokens go through the same calls, so no
  // figure here is per group except the inputs.
  function dryRunReport() {
    const days = g => {
      const a = list.filter(t => t.group === g).map(t => (T0 - t.created) / DAY).filter(Number.isFinite).sort((x, y) => x - y);
      const med = a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null;
      return { size: list.filter(t => t.group === g).length, launch_time_known: a.length, in_registry: list.filter(t => t.group === g && t.inRegistry).length,
        days_since_launch: a.length ? { min: +a[0].toFixed(1), median: +med.toFixed(1), max: +a[a.length - 1].toFixed(1) } : null };
    };
    const up = (n, k) => Math.ceil(n / k) * k;
    const KEYS = ['generated_at', 'complete', 'incomplete_because', 'purpose', 'attribution', 'census', 'recheck', 'headline', 'rule', 'method', 'counts', 'stats', 'api', 'tokens'];
    let text = null, parsed = null; try { text = JSON.stringify(out, null, 1); parsed = JSON.parse(text); } catch { /* reported below */ }
    const output = {
      built: !!parsed,
      keys_as_expected: !!parsed && JSON.stringify(Object.keys(parsed)) === JSON.stringify(KEYS),
      token_rows: parsed ? parsed.tokens.length : 0,
      every_token_has_a_verdict: !!parsed && parsed.tokens.length === EXPECT.tokens && parsed.tokens.every(t => typeof t.r === 'string') && !unclassified,
      statistics_computed: !!parsed && ['main', 'unknown_as_trading', 'unknown_as_not_trading'].every(k => typeof parsed.stats?.[k]?.fisher_p === 'number'),
      no_secret_in_it: !!text && !secrets.filter(x => x && x.length >= 6).some(x => text.includes(x)),
      written: false,
    };
    // why a real run with these results would not be complete, in kinds only (no per-group could-not-judge count)
    const kinds = [];
    if (unclassified) kinds.push('some tokens got no verdict (a bug)');
    if (!ruleCheck.matches) kinds.push(`the rule differs from the census's (${ruleCheck.differences.join('; ')})`);
    if (W.could_not_judge > TOLERANCE.with || O.could_not_judge > TOLERANCE.without) {
      const reasons = [...new Set(list.filter(t => t.result === 'could not judge').map(t => t.why))].sort();
      kinds.push(`more tokens could not be judged than a group allows; reasons seen (no counts): ${reasons.join(' | ')}`);
    }
    if (liqRun.most_failed) kinds.push('most reads on Solana failed');
    if (cgStopped) kinds.push(`CoinGecko: ${cgStopped}`);
    if (rpcStopped) kinds.push(`Solana RPC: ${rpcStopped}`);
    const label = { tokens: 'tokens_multi', lists2: 'pool_lists' }; // the report's names; the stage lines keep the step names
    const stages = Object.fromEntries(['curves', 'tokens', 'liquidity', 'lists2', 'candles'].map(k => [label[k] || k, !steps[k] ? 'not reached' : !steps[k].kind ? 'completed' : steps[k].kind === 'stop' ? `stopped: ${steps[k].stopped}` : steps[k].kind === 'budget' ? 'stopped: its own call budget' : 'failed']));
    const report = {
      dry_run: true,
      started_at: iso(T0), days_after_cut: +((T0 - Date.parse(EXPECT.cut)) / DAY).toFixed(2), real_run_from: iso(EARLIEST),
      inputs: { census_cut: EXPECT.cut, rule_matches_census: ruleCheck.matches, with_warning_signs: days('with'), without_warning_signs: days('without') },
      stages: { inputs: 'completed', ...stages, own_market_report: ownCheck.compared + ownCheck.not_compared === list.length ? 'completed' : 'incomplete', judging: unclassified ? 'incomplete' : 'completed',
        statistics: output.statistics_computed ? 'completed' : 'failed', output: output.built && output.keys_as_expected ? 'built in memory, not written' : 'FAILED' },
      errors: dryErrors.map(e => scrubAddresses(redact(e))),
      api: { coingecko_calls_at_most: up(calls, 50), coingecko_cap: cap, coingecko_retries: retries, rpc_calls_at_most: up(rpcCalls, 25), rpc_cap: rpcCap, rpc: rpcLabel,
        minutes_under: Math.floor((Date.now() - REAL0) / MIN) + 1, minutes_limit: maxMinutes },
      output,
      would_be_complete: complete,
      not_complete_because: kinds,
    };
    const g = (label, x) => `${label}: ${x.size} tokens (${x.in_registry} in data/registry.json, ${x.launch_time_known} with a launch time), days since launch min ${x.days_since_launch?.min}, median ${x.days_since_launch?.median}, max ${x.days_since_launch?.max}`;
    dryOut(`DRY RUN summary: inputs, stages, calls and the output's shape only; nothing is written.`);
    dryOut(`Inputs: data/census.json cut ${EXPECT.cut}, rule ${ruleCheck.matches ? 'matches the census' : 'DOES NOT MATCH the census'}. ${g('With warning signs', report.inputs.with_warning_signs)}. ${g('Without', report.inputs.without_warning_signs)}.`);
    dryOut(`Stages: ${Object.entries(report.stages).map(([k, v]) => `${k} ${v}`).join('; ')}.`);
    for (const e of report.errors) dryOut(`Error in stage ${e}`);
    dryOut(`Calls: CoinGecko at most ${report.api.coingecko_calls_at_most} (rounded up to the next 50; cap ${cap}; ${retries} retries); Solana RPC at most ${report.api.rpc_calls_at_most} (rounded up to the next 25; cap ${rpcCap}; ${rpcLabel}); under ${report.api.minutes_under} min (limit ${maxMinutes}).`);
    dryOut(`Output: ${output.built ? 'built' : 'NOT BUILT'}; top-level keys ${output.keys_as_expected ? 'as expected' : 'NOT as expected'}; ${output.token_rows} token rows, ${output.every_token_has_a_verdict ? 'each with a verdict' : 'NOT each with a verdict'}; statistics ${output.statistics_computed ? 'computed' : 'NOT computed'}; ${output.no_secret_in_it ? 'no secret in it' : 'A SECRET IN IT'}; not written.`);
    dryOut(`A real run with these results would be ${complete ? 'COMPLETE' : `NOT COMPLETE (${kinds.join('; ')})`}. The real run still waits for ${iso(EARLIEST)}.`);
    return report;
  }
  if (dryRun) return dryRunReport(); // the output object stays in this function: a dry run never returns it

  say(`Recheck: with warning signs ${W.still_trading} of ${W.m} still trading (${W.liquidity_unknown} liquidity unknown, ${W.could_not_judge} could not judge); without ${O.still_trading} of ${O.m} (${O.liquidity_unknown}, ${O.could_not_judge}); Fisher p ${main.fisher_p}; signs_tell ${signsTell}. ${complete ? 'COMPLETE' : `NOT COMPLETE (${why.join('; ')})`}. ${calls} CoinGecko calls, ${rpcCalls} RPC calls, ${mins()} min.`);
  const chg = Object.entries(ownCheck.changes).map(([k, n]) => `${n} ${k}`).join(', ');
  say(`Own-market rule (design edit 67), not used for these counts: of the ${ownCheck.compared} tokens judged, ${ownCheck.with_foreign_pool} have a pool that is another token's market (${ownCheck.foreign_pools} pools)${ownCheck.reread ? `, ${ownCheck.reread} read again on Solana from their own pools (${ownCheck.reread_failed} of those reads failed)` : ''}; it would change ${ownCheck.changed === 0 ? 'none of the verdicts' : `${ownCheck.changed} ${ownCheck.changed === 1 ? 'verdict' : 'verdicts'} (${chg}; ${ownCheck.changed_with} with warning signs, ${ownCheck.changed_without} without)`}.`);
  return out;
}

// ---------------------------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------------------------
function readEnvFile() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}
let redactOut = s => String(s ?? '').replace(/https?:\/\/\S+/g, '[url]');
async function main() {
  const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
    return acc;
  }, []));
  const fail = m => { console.error(redactOut(m)); process.exit(1); };
  const intArg = (k, def, max) => Math.max(1, Math.min(max, Number.isFinite(+args[k]) && +args[k] > 0 ? Math.floor(+args[k]) : def));
  const CAP = intArg('cap', CAPS.cg, CAPS.cg_max), RPC_CAP = intArg('rpc-cap', CAPS.rpc, CAPS.rpc_max), MAX_MINUTES = intArg('max-minutes', CAPS.minutes, CAPS.minutes_max);
  const loopback = u => { try { const h = new URL(u).hostname; return h === '127.0.0.1' || h === 'localhost'; } catch { return false; } };
  const STUB = args.base && args.base !== 'true' ? args.base : null, RPC_STUB = args['rpc-base'] && args['rpc-base'] !== 'true' ? args['rpc-base'] : null;
  const TEST = !!(STUB || RPC_STUB);
  const OUT = args.out && args.out !== 'true' ? args.out : 'data/census-recheck.json';
  // a dry run: --dry-run, or DRY_RUN=1 (true, yes). It writes nothing, so it needs no --out and ignores one.
  const DRY = args['dry-run'] === 'true' || /^(1|true|yes)$/i.test(String(process.env.DRY_RUN || '').trim());
  if (DRY) redactOut = s => scrubAddresses(String(s ?? '').replace(/https?:\/\/\S+/g, '[url]'));
  if (TEST) {
    if (!STUB || !RPC_STUB || !loopback(STUB) || !loopback(RPC_STUB)) fail('--base and --rpc-base are for the offline test only: both, and both on 127.0.0.1 or localhost.');
    if (!DRY && (!args.out || args.out === 'true' || /(^|\/)data\/census-recheck\.json$/.test(args.out))) fail('A test run needs --out, and never writes data/census-recheck.json.');
  }
  for (const f of ['data/census.json', 'data/registry.json']) if (resolve(OUT) === resolve(f)) fail(`--out must not be ${f}: the recheck leaves it as it is.`);
  // the stub clock: the offline test only, never in GitHub Actions
  const NOW_SET = process.env.RECHECK_NOW;
  if (NOW_SET !== undefined && (!TEST || process.env.GITHUB_ACTIONS === 'true')) fail('RECHECK_NOW is for the offline test against a loopback stub only; it is refused here.');
  const nowAt = NOW_SET !== undefined ? Date.parse(NOW_SET) : NaN;
  if (NOW_SET !== undefined && !Number.isFinite(nowAt)) fail('RECHECK_NOW is not a time.');
  const realStart = Date.now();
  const now = Number.isFinite(nowAt) ? () => nowAt + (Date.now() - realStart) : Date.now;
  // the date first: before any key is read or any call made (a dry run returns no result, so it runs on any day)
  if (!DRY && !(now() >= EARLIEST)) fail(`Too early: the recheck runs from ${iso(EARLIEST)}, a week after the census cut (${EXPECT.cut}). It is ${iso(now())}. Nothing was called or written.`);

  const envFile = TEST ? {} : readEnvFile();
  const KEY = process.env.COINGECKO_API_KEY || envFile.COINGECKO_API_KEY || '';
  if (!KEY) fail('Missing COINGECKO_API_KEY. Copy .env.example to .env and add your key.');
  const RPC_SET = TEST ? RPC_STUB : String(process.env.SOLANA_RPC_URL || envFile.SOLANA_RPC_URL || '').trim();
  const RPC_URL = TEST ? RPC_STUB : /^https:\/\/\S+$/.test(RPC_SET) ? RPC_SET : PUBLIC_RPC;
  const KEYED = RPC_URL !== PUBLIC_RPC;
  const keyInUrl = (() => { try { const u = new URL(RPC_SET); return u.searchParams.get('api-key') || u.searchParams.get('apikey') || ''; } catch { return ''; } })();
  const SECRETS = [KEY, RPC_SET, keyInUrl].filter(s => s && s.length >= 6 && s !== PUBLIC_RPC);
  const redact = makeRedact(SECRETS);
  redactOut = DRY ? s => scrubAddresses(redact(s)) : redact;
  const say = (...a) => console.log(redact(a.join(' ')));

  if (!DRY && existsSync(OUT) && args.overwrite !== 'true') {
    let prev = null; try { prev = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* not a result */ }
    if (prev?.complete === true) fail(`${OUT} already holds a complete recheck (${prev.generated_at}). It is a one-off: it is not run again to pick a result. Use --overwrite only with atomiquest's say-so.`);
  }
  let censusText, census, registry = {};
  try { censusText = readFileSync('data/census.json', 'utf8'); census = JSON.parse(censusText); } catch { fail('data/census.json could not be read.'); }
  try { registry = JSON.parse(readFileSync('data/registry.json', 'utf8')).tokens || {}; } catch { /* runs without it, as the census */ }

  let out;
  try {
    out = await recheck({ census, censusText, registry, fetch: globalThis.fetch, cgBase: STUB || 'https://pro-api.coingecko.com/api/v3', key: KEY, rpcUrl: RPC_URL,
      rpcLabel: TEST ? 'stub' : KEYED ? 'SOLANA_RPC_URL' : 'public', keyed: KEYED, stub: TEST, now, cap: CAP, rpcCap: RPC_CAP, maxMinutes: MAX_MINUTES, say, redact, pauses: !TEST,
      dryRun: DRY, secrets: SECRETS });
  } catch (e) { if (e instanceof Refuse) fail(`${e.message} Nothing was written.`); throw e; }
  if (DRY) {
    // out is the dry run's report (inputs, stages, rounded calls, booleans): it is printed above and never written
    if (readFileSync('data/census.json', 'utf8') !== censusText) say('data/census.json changed during the dry run (not by this script).');
    say(`Dry run finished: nothing written.${out.would_be_complete && out.output.built && out.output.keys_as_expected && out.output.no_secret_in_it ? '' : ' It found a problem (above): exit 1.'}`);
    process.exit(out.would_be_complete && out.output.built && out.output.keys_as_expected && out.output.no_secret_in_it ? 0 : 1);
  }
  if (createHash('sha256').update(readFileSync('data/census.json', 'utf8')).digest('hex') !== out.census.sha256) say('data/census.json changed during the run (not by this script): the groups were taken from the file as it was at the start.');
  let text = JSON.stringify(out, null, 1);
  if (SECRETS.some(s => text.includes(s))) { for (const s of SECRETS) text = text.split(s).join('[redacted]'); say('A secret was found in the output and removed before writing: look at the error texts.'); }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  say(`Wrote ${OUT}: ${out.complete ? 'COMPLETE' : `NOT COMPLETE (${out.incomplete_because.join('; ')})`}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error('FAILED (no file written): ' + redactOut(e?.stack || e?.message || e).slice(0, 600)); process.exit(1); });
}
