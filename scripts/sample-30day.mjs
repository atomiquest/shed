#!/usr/bin/env node
// The 30-day sample (docs/PLAN.md, "30-day sample, decided 2 Dec"; method in docs/research/mid-november-sample.md).
//
// Following launches from birth gives 30-day survival only from 31 Dec. Solana's own creation transactions list every
// launch, dead or alive, so this job draws a seeded, time-uniform random sample of the launches created in one past
// week (25 Oct 00:00 to 1 Nov 00:00 UTC by default), never selected by outcome, and judges each one with CoinGecko by
// address under rule B, exactly as scripts/fetch-snapshot.mjs judges the launches it follows. Writes
// data/sample-30day.json. Nothing on the page reads it yet.
//
//   Step 0  keyed RPC history test (SOLANA_RPC_URL): can it read late-October history? Logged per method.
//   Step 1  listing (the November week): Pump.fun from its mint authority's signatures (every creation, then a
//           seeded shuffle); Meteora DBC and Raydium LaunchLab (Bonk.fun, StonkFun, other LaunchLab) from the program's
//           transactions in random 10-minute windows (every creation in each window), only if the keyed RPC passed.
//   Step 2  calibration on December: the same listing over the hours followed from birth (snapshot f: 1), a check
//           that every f: 1 launch is in the onchain list, and a December sample judged with the same code.
//   Step 3  judging with CoinGecko by address (tokens/multi, token OHLCV with the pool fallback), D under rule B.
//
//   node scripts/sample-30day.mjs                          the full job (GitHub Action sample-30day.yml)
//   node scripts/sample-30day.mjs --dry --n 5 --window 2026-10-25T12:00:00Z/2026-10-25T12:03:00Z --no-calibration
//                                                          a small listing test on the public RPC, no CoinGecko calls
// Options: --n 1000 (per launchpad) --n-cal (same as --n) --seed --window from/to --cal-window from/to
//          --no-calibration --dry --launchpads pump-fun,meteora-dbc,... --window-minutes 10 --keyed-budget 400000
//          --max-minutes 280 --out data/sample-30day.json --snapshot data/snapshot.json --registry data/registry.json
//          --reuse-listing <file> (judge the sample in an earlier output again, no RPC listing)
//
// Secrets: COINGECKO_API_KEY (environment or .env) and SOLANA_RPC_URL (environment only; its URL holds a key). Neither is
// ever printed, logged, written or put in an error message: every line logged and the output file pass through
// redact(), and the output is checked for them before it is written. The output holds only public chain data and
// our results.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { readSnapshotFile } from '../lib/snapshot-format.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
const HOUR = 3600e3, DAY = 24 * HOUR, MIN = 60e3;
const T0 = Date.now();
const DRY = args.dry === 'true';
const N = +(args.n ?? 1000);
const N_CAL = +(args['n-cal'] ?? N);
const SEED = args.seed ?? 'shed-30day-2026-10-25';
const [WIN_FROM, WIN_TO] = (args.window ?? '2026-10-25T00:00:00Z/2026-11-01T00:00:00Z').split('/').map(Date.parse);
const CALIBRATE = args['no-calibration'] !== 'true';
const WINDOW_MIN = +(args['window-minutes'] ?? 10);
const KEYED_BUDGET = +(args['keyed-budget'] ?? 400000);
const MAX_MINUTES = +(args['max-minutes'] ?? 280);
const OUT = args.out ?? 'data/sample-30day.json';
const SNAPSHOT = args.snapshot ?? 'data/snapshot.json';
const REGISTRY = args.registry ?? 'data/registry.json';
const REUSE = args['reuse-listing'] ?? null;
const PUBLIC_URL = 'https://api.mainnet-beta.solana.com';
const PUBLIC_GAP_MS = 1100;   // the public RPC allows 10 calls per 10 s per method; 1 per 1.1 s per method never hit a 429
const KEYED_GAP_MS = 120;     // the keyed free plan allows 10 requests a second
const DEADLINE = T0 + MAX_MINUTES * MIN;
const LISTING_DEADLINE = T0 + 0.6 * MAX_MINUTES * MIN; // the rest is for CoinGecko and writing
if (!(WIN_TO > WIN_FROM)) { console.error('Bad --window: use from/to in ISO time'); process.exit(1); }

// ---------------------------------------------------------------------------------------------
// Secrets and redaction
// ---------------------------------------------------------------------------------------------
function readEnv() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}
const KEYED_URL = process.env.SOLANA_RPC_URL || '';
const CG_KEY = DRY ? '' : (process.env.COINGECKO_API_KEY || readEnv().COINGECKO_API_KEY || '');
const keyInUrl = (() => { try { return new URL(KEYED_URL).searchParams.get('api-key') || ''; } catch { return ''; } })();
const SECRETS = [CG_KEY, KEYED_URL, keyInUrl].filter(s => s && s.length >= 6);
// Strips both keys, the RPC URL, anything shaped like an api-key query, and the keyed provider's host name.
function redact(s) {
  let t = String(s ?? '');
  for (const k of SECRETS) t = t.split(k).join('[redacted]');
  return t.replace(/api[-_]?key=[^&\s"'<>]+/gi, '[redacted]')
    .replace(/https?:\/\/[^\s"'<>]*/gi, u => (u.startsWith(PUBLIC_URL) || /coingecko\.com/.test(u) ? u : '[url]'))
    .replace(/[a-z0-9.-]*h[e]lius[a-z0-9.-]*/gi, '[rpc-host]');
}
const say = (...a) => console.log(redact(a.join(' ')));
if (!DRY && !CG_KEY) { console.error('Missing COINGECKO_API_KEY (or use --dry). Copy .env.example to .env and add your key.'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const mins = () => ((Date.now() - T0) / MIN).toFixed(1);

// ---------------------------------------------------------------------------------------------
// Programs, creation instructions and our launchpad labels
// Account positions checked on 2 Dec against real creations of registry launches (public RPC): LaunchLab initialize,
// initialize_v2 and initialize_with_token_2022 put the platform config at 3, the pool at 5 and the mint at 6; Meteora
// DBC initialize_virtual_pool_with_spl_token / _with_token2022 the config at 0, the mint at 3 and the pool at 5; Pump.fun
// create / create_v2 the mint at 0, its mint authority at 1 and the bonding curve (CoinGecko's pool) at 2.
// ---------------------------------------------------------------------------------------------
const disc = name => createHash('sha256').update(`global:${name}`).digest().subarray(0, 8).toString('hex');
const PUMP_MINT_AUTHORITY = 'TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM';
const PROGRAMS = {
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P': { id: 'pump', name: 'Pump.fun', creates: ['create', 'create_v2'], mintAt: 0, poolAt: 2, configAt: null },
  'LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj': { id: 'launchlab', name: 'Raydium LaunchLab', creates: ['initialize', 'initialize_v2', 'initialize_with_token_2022'], mintAt: 6, poolAt: 5, configAt: 3 },
  'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN': { id: 'dbc', name: 'Meteora DBC', creates: ['initialize_virtual_pool_with_spl_token', 'initialize_virtual_pool_with_token2022'], mintAt: 3, poolAt: 5, configAt: 0 },
};
for (const p of Object.values(PROGRAMS)) p.disc = Object.fromEntries(p.creates.map(n => [disc(n), n]));
const PROGRAM_OF = Object.fromEntries(Object.entries(PROGRAMS).map(([addr, p]) => [p.id, addr]));
// LaunchLab platform configs CoinGecko lists under an app's own dex id (checked 2 Dec on registry launches: account 3 of
// the creation). Every other LaunchLab platform is 'raydium-launchlab', as CoinGecko keeps the LaunchLab pools it does not
// credit to an app there. The calibration checks these labels against the dex ids of the launches followed from birth.
// Each was confirmed by the platform name stored in the config account ("letsbonk.fun", "StonkFun"). In a probe of
// registry launches on 2 Dec (12 letsbonk-fun, 12 stonkfun, 13 raydium-launchlab), every letsbonk-fun launch used one of
// the first two, every stonkfun launch one of the last two, and no raydium-launchlab launch used any of the four.
const LAUNCHLAB_PLATFORMS = {
  FfYek5vEz23cMkWsdJwG2oa6EphsvXSHrGpdALN4g6W1: 'letsbonk-fun',
  BuM6KDpWiTcxvrpXywWFiw45R2RNH8WURdvqoTDV1BW4: 'letsbonk-fun',
  '6BwHHDg3u1854jC8PDLXvR4spTcLNaoBxLJNGC4nTESt': 'stonkfun',
  '4E876qZTE9FJMrBzgVtBrSrzz2TLivB5Y5QXPjB4gZL7': 'stonkfun',
};
const LAUNCHPADS = [
  { id: 'pump-fun', name: 'Pump.fun', program: 'pump' },
  { id: 'letsbonk-fun', name: 'Bonk.fun', program: 'launchlab' },
  { id: 'stonkfun', name: 'StonkFun', program: 'launchlab' },
  { id: 'raydium-launchlab', name: 'Raydium LaunchLab', program: 'launchlab' },
  { id: 'meteora-dbc', name: 'Meteora DBC', program: 'dbc' },
].filter(lp => !args.launchpads || args.launchpads.split(',').includes(lp.id));
const labelOf = c => (c.program === 'pump' ? 'pump-fun' : c.program === 'dbc' ? 'meteora-dbc' : LAUNCHLAB_PLATFORMS[c.config] || 'raydium-launchlab');
const attribution = name => `Launch list: ${name} creation transactions on Solana mainnet (Solana RPC). Trading and liquidity: CoinGecko API.`;

// Base58 decoding, for instruction data.
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(s) {
  let n = 0n;
  for (const ch of s) { const i = B58.indexOf(ch); if (i < 0) throw new Error('not base58'); n = n * 58n + BigInt(i); }
  const out = [];
  while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') out.push(0); else break; }
  return Buffer.from(out.reverse());
}

// Every creation instruction in a transaction (getTransaction's json encoding, or a full getTransactionsForAddress row),
// top level or inside another program's call (routers). Failed transactions have none.
function creationsIn(tx) {
  const m = tx?.transaction?.message, meta = tx?.meta;
  if (!m || !Array.isArray(m.accountKeys) || !meta || meta.err) return null;
  const keys = [...m.accountKeys, ...(meta.loadedAddresses?.writable || []), ...(meta.loadedAddresses?.readonly || [])].map(k => (typeof k === 'string' ? k : k?.pubkey));
  const ixs = [...(m.instructions || []), ...(meta.innerInstructions || []).flatMap(g => g.instructions || [])];
  const out = [], seen = new Set();
  for (const ix of ixs) {
    const P = PROGRAMS[keys[ix.programIdIndex]];
    if (!P || typeof ix.data !== 'string' || !Array.isArray(ix.accounts)) continue;
    let d; try { d = b58(ix.data).subarray(0, 8).toString('hex'); } catch { continue; }
    if (!P.disc[d]) continue;
    const acc = ix.accounts.map(i => keys[i]);
    if (P.id === 'pump' && acc[1] !== PUMP_MINT_AUTHORITY) continue;
    const c = { program: P.id, ix: P.disc[d], mint: acc[P.mintAt], pool: acc[P.poolAt], config: P.configAt === null ? null : acc[P.configAt] };
    if (!c.mint || seen.has(c.mint)) continue;
    seen.add(c.mint); c.lp = labelOf(c); out.push(c);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Seeded randomness (published): sfc32 seeded from sha256(seed + ':' + purpose). Inputs are sorted before shuffling.
// ---------------------------------------------------------------------------------------------
function rng(purpose) {
  const h = createHash('sha256').update(`${SEED}:${purpose}`).digest();
  let a = h.readUInt32LE(0), b = h.readUInt32LE(4), c = h.readUInt32LE(8), d = h.readUInt32LE(12);
  const next = () => { a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0; let t = (a + b) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 15; i++) next();
  return next;
}
function shuffle(arr, purpose) {
  const a = [...arr], r = rng(purpose);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------------------------------------------------------------------------------------------
// Statistics: Wilson 95% interval, two-sided Fisher exact test
// ---------------------------------------------------------------------------------------------
function wilson(k, n) {
  if (!n) return null;
  const z = 1.959964, p = k / n, z2 = z * z, den = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / den, half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / den;
  return [+Math.max(0, centre - half).toFixed(4), +Math.min(1, centre + half).toFixed(4)];
}
const share = (k, n) => ({ k, n, pct: n ? +(100 * k / n).toFixed(2) : null, ci95: wilson(k, n) });
const lf = (() => { const t = [0]; return n => { while (t.length <= n) t.push(t[t.length - 1] + Math.log(t.length)); return t[n]; }; })();
// Two-sided Fisher exact p for [[a, b], [c, d]]: the sum of the probabilities of all tables with the same margins that
// are no more likely than the one observed.
function fisher(a, b, c, d) {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  if (!r1 || !r2) return null;
  const lp = x => lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x);
  const obs = lp(a); let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const q = lp(x); if (q <= obs + 1e-7) p += Math.exp(q); }
  return +Math.min(1, p).toPrecision(4);
}

// ---------------------------------------------------------------------------------------------
// JSON-RPC client. Errors carry only the method, the HTTP status, the JSON-RPC code and a redacted message.
// ---------------------------------------------------------------------------------------------
class RpcError extends Error {
  constructor(method, info) {
    super(redact(`${method}: HTTP ${info.status ?? 0}${info.code !== null && info.code !== undefined ? `, code ${info.code}` : ''}${info.message ? `: ${info.message}` : ''}`));
    this.info = { method, status: info.status ?? 0, code: info.code ?? null, message: redact(String(info.message ?? '').slice(0, 160)) };
  }
}
class BudgetError extends Error {}
function makeRpc(label, url, { gapMs, perMethod, budget = Infinity }) {
  const st = { label, calls: 0, credits: 0, failures: 0, rate_limited: 0, byMethod: {} };
  const last = {};
  // Credits as the keyed provider meters them (its docs, read 2 Dec): getTransactionsForAddress 10 per 100 full
  // transactions returned (10 at least), 10 for signatures only; other calls used here 1; failed responses free.
  const creditsOf = (method, params, result) => method !== 'getTransactionsForAddress' ? 1
    : params?.[1]?.transactionDetails === 'full' ? Math.max(10, 10 * Math.ceil((result?.data?.length || 0) / 100)) : 10;
  async function call(method, params, { tries = 6, retryCodes = [-32005, -32603, -32002, -32004] } = {}) {
    if (st.credits + (method === 'getTransactionsForAddress' ? 100 : 1) > budget) throw new BudgetError(`${label} credit budget reached`);
    let info = { status: 0, code: null, message: 'not sent' };
    for (let attempt = 0; attempt < tries; attempt++) {
      const k = perMethod ? method : '*';
      const wait = (last[k] || 0) + gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      last[k] = Date.now(); st.calls++; st.byMethod[method] = (st.byMethod[method] || 0) + 1;
      let res, text;
      try {
        res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(120e3) });
        text = await res.text();
      } catch (e) {
        info = { status: 0, code: e?.cause?.code || e?.name || 'network', message: 'network error' };
        st.failures++; await sleep(2000 * 2 ** Math.min(attempt, 4)); continue;
      }
      if (res.status === 429 || res.status >= 500) {
        const ra = +res.headers.get('retry-after');
        info = { status: res.status, code: null, message: res.status === 429 ? 'rate limited' : 'server error' };
        if (res.status === 429) st.rate_limited++; else st.failures++;
        await sleep((ra > 0 ? ra * 1000 : 2000 * 2 ** Math.min(attempt, 4)) + 300); continue;
      }
      let j = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
      if (!res.ok || !j || j.error) {
        info = { status: res.status, code: j?.error?.code ?? null, message: String(j?.error?.message ?? (j ? '' : `response was not JSON: ${redact(text).slice(0, 120)}`)).slice(0, 160) };
        st.failures++;
        if (res.ok && j?.error && retryCodes.includes(j.error.code) && attempt < tries - 1) { await sleep(2000 * 2 ** Math.min(attempt, 4)); continue; }
        throw new RpcError(method, info);
      }
      st.credits += creditsOf(method, params, j.result);
      return j.result;
    }
    throw new RpcError(method, info);
  }
  return { call, st };
}
const publicRpc = makeRpc('public RPC', PUBLIC_URL, { gapMs: PUBLIC_GAP_MS, perMethod: true });
const keyedRpc = KEYED_URL ? makeRpc('keyed RPC', KEYED_URL, { gapMs: KEYED_GAP_MS, perMethod: false, budget: KEYED_BUDGET }) : null;

// ---------------------------------------------------------------------------------------------
// Time to slot, and a signature to page back from
// ---------------------------------------------------------------------------------------------
const REF_SLOT = { slot: 461081419, time: 1792893934 }; // a Pump.fun creation at 2026-10-25T02:05:34Z (public chain data)
async function blockTime(rpc, slot) {
  try { return await rpc.call('getBlockTime', [slot], { tries: 3, retryCodes: [-32005, -32603, -32002] }); }
  catch (e) { if (e instanceof RpcError && e.info.status === 200) return null; throw e; } // skipped or missing slot
}
// A slot whose block time is at or after `target` (unix seconds), close to it. Secant search on (slot, block time);
// slot length is measured, not assumed (about 0.21 s in late 2026, not the old 0.4 s).
async function slotAtOrAfter(rpc, target) {
  const probe = async s => { for (let d = 0; d < 30; d++) { const t = await blockTime(rpc, s + d); if (t !== null) return { s: s + d, t }; } throw new Error(`no block time near slot ${s}`); };
  let a = { s: REF_SLOT.slot, t: REF_SLOT.time }, b = await probe(REF_SLOT.slot + Math.round((target - REF_SLOT.time) / 0.25));
  for (let k = 0; k < 20; k++) {
    if (b.t >= target && b.t - target <= 2) return { slot: b.s, time: b.t };
    const rate = b.s !== a.s && b.t !== a.t ? (b.t - a.t) / (b.s - a.s) : 0.25;
    const step = Math.round((target - b.t) / Math.min(1, Math.max(0.05, rate))) + (b.t < target ? 3 : -1);
    a = b; b = await probe(b.s + (step === 0 ? 1 : step));
  }
  if (b.t < target) throw new Error(`could not reach block time ${target}`);
  return { slot: b.s, time: b.t };
}
async function anchorAt(rpc, targetMs) {
  const { slot } = await slotAtOrAfter(rpc, Math.ceil(targetMs / 1000));
  for (let d = 0; d < 30; d++) {
    let b = null;
    try { b = await rpc.call('getBlock', [slot + d, { transactionDetails: 'signatures', rewards: false, maxSupportedTransactionVersion: 1, commitment: 'finalized' }], { tries: 3, retryCodes: [-32005, -32603, -32002] }); }
    catch (e) { if (!(e instanceof RpcError && e.info.status === 200)) throw e; }
    if (b?.signatures?.length && b.blockTime >= Math.floor(targetMs / 1000)) return { slot: slot + d, signature: b.signatures[0], time: b.blockTime };
  }
  throw new Error('no block with signatures after the target slot');
}

// ---------------------------------------------------------------------------------------------
// Step 0: does the keyed RPC read late-October history?
// ---------------------------------------------------------------------------------------------
async function historyTest() {
  const out = { ran: false, methods: [], credits: 0 };
  if (!keyedRpc) { out.reason = 'SOLANA_RPC_URL is not set'; return out; }
  out.ran = true;
  const before = '4UGzK7883K6QBdwrEtrd2r48NT4heP9kjGMNc56eygfSGHwhhF4jADUqzgpFcCPYQ1bW2P9xURAQNFfJ47ZaSNTx'; // REF_SLOT's creation
  const record = (method, target, fn) => fn().then(r => ({ method, target, ...r }), e => ({ method, target, pass: false, status: e?.info?.status ?? 0, code: e?.info?.code ?? null, message: e?.info?.message ?? redact(e?.message) }));
  let sigs = null;
  out.methods.push(await record('getSignaturesForAddress', `Pump.fun mint authority, before a creation at ${iso(REF_SLOT.time * 1000)}`, async () => {
    sigs = await keyedRpc.call('getSignaturesForAddress', [PUMP_MINT_AUTHORITY, { limit: 20, before }], { tries: 2 });
    const ok = Array.isArray(sigs) && sigs.length > 0 && sigs.every(s => s.blockTime && s.blockTime <= REF_SLOT.time && s.blockTime > REF_SLOT.time - 3600);
    return { pass: ok, status: 200, returned: sigs?.length ?? 0, oldest: iso((sigs?.at(-1)?.blockTime ?? NaN) * 1000) };
  }));
  // One of the results, or the known creation itself if the listing failed (getTransaction is tested either way).
  const one = (sigs || []).find(s => !s.err) || { signature: before, blockTime: REF_SLOT.time };
  out.methods.push(await record('getTransaction', `a Pump.fun creation at ${iso(one.blockTime * 1000)}`, async () => {
    const tx = await keyedRpc.call('getTransaction', [one.signature, { encoding: 'json', maxSupportedTransactionVersion: 1 }], { tries: 2 });
    const c = creationsIn(tx);
    return { pass: !!tx && tx.blockTime === one.blockTime, status: 200, creation_parsed: !!c?.length };
  }));
  for (const program of ['dbc', 'launchlab']) {
    const gte = Date.parse('2026-10-25T12:00:00Z') / 1000, lt = gte + 60;
    out.methods.push(await record('getTransactionsForAddress', `${PROGRAMS[PROGRAM_OF[program]].name} program, ${iso(gte * 1000)} to ${iso(lt * 1000)}`, async () => {
      const r = await keyedRpc.call('getTransactionsForAddress', [PROGRAM_OF[program], { transactionDetails: 'full', encoding: 'json', maxSupportedTransactionVersion: 1, sortOrder: 'asc', limit: 100, filters: { blockTime: { gte, lt }, status: 'succeeded' } }], { tries: 2 });
      const rows = r?.data || [];
      const inRange = rows.filter(x => x.blockTime >= gte && x.blockTime < lt).length;
      return { pass: rows.length > 0 && inRange === rows.length && !!rows[0]?.transaction?.message, status: 200, returned: rows.length, in_range: inRange, program };
    }));
  }
  out.credits = keyedRpc.st.credits;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Listing
// ---------------------------------------------------------------------------------------------
// Pump.fun: every signature of its mint authority in [from, to). Nearly only creations touch that account; failed
// transactions are dropped here, and the few others (PumpSwap CreatePool also touches it: 1 of 41 read in a 2 Dec test)
// are skipped when their transaction is read, so the draw is a simple random sample of creations.
async function listPumpSignatures(rpc, from, to, tag) {
  const anchor = await anchorAt(rpc, to);
  let before = anchor.signature, pages = 0, failed = 0, noTime = 0;
  const ok = [];
  for (;;) {
    if (Date.now() > LISTING_DEADLINE) throw new Error('listing deadline reached while paging Pump.fun signatures');
    const page = await rpc.call('getSignaturesForAddress', [PUMP_MINT_AUTHORITY, { limit: 1000, before }]);
    pages++;
    if (!page?.length) break;
    for (const s of page) {
      if (!s.blockTime) { noTime++; continue; }
      if (s.blockTime * 1000 < from || s.blockTime * 1000 >= to) continue;
      if (s.err) failed++; else ok.push([s.signature, s.slot, s.blockTime]);
    }
    before = page[page.length - 1].signature;
    if (page[page.length - 1].blockTime * 1000 < from) break;
    if (pages % 50 === 0) say(`  [${tag}] Pump.fun: ${pages} pages, ${ok.length} successful creations so far, back to ${iso(page[page.length - 1].blockTime * 1000)} (${mins()} min)`);
  }
  ok.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  return { ok, failed, no_block_time: noTime, pages, anchor_slot: anchor.slot };
}
// Draws n creations from a Pump.fun listing: seeded shuffle, then reads each transaction in that order.
async function samplePump(rpc, listing, n, purpose, tag) {
  const order = shuffle(listing.ok, purpose), picked = [];
  let read = 0, notCreation = 0, unreadable = 0; const examples = [];
  for (const [sig, slot, time] of order) {
    if (picked.length >= n) break;
    if (Date.now() > LISTING_DEADLINE) { say(`  [${tag}] Pump.fun: listing deadline reached after ${picked.length} of ${n}`); break; }
    let tx = null;
    try { tx = await rpc.call('getTransaction', [sig, { encoding: 'json', maxSupportedTransactionVersion: 1 }]); }
    catch (e) { if (e instanceof BudgetError) throw e; unreadable++; continue; }
    read++;
    const cs = creationsIn(tx);
    if (!cs) { unreadable++; continue; }
    const c = cs.find(x => x.program === 'pump');
    if (!c) { notCreation++; if (examples.length < 5) examples.push({ sig, logs: (tx?.meta?.logMessages || []).filter(l => /Instruction: /.test(l)).map(l => l.split('Instruction: ')[1]).slice(0, 6) }); continue; }
    picked.push({ m: c.mint, lp: 'pump-fun', sig, slot, t: time * 1000, pool: c.pool, ix: c.ix });
    if (read % 100 === 0) say(`  [${tag}] Pump.fun: read ${read} transactions, ${picked.length} creations (${mins()} min)`);
  }
  return { picked, read, not_creation: notCreation, not_creation_examples: examples, unreadable };
}

// One program's transactions in [a, b) (ms), every page, through the keyed RPC: the creations in them. Pages of 1,000
// full transactions are large; if they keep failing, the page size drops (credits are per transaction, not per call).
let PAGE_LIMIT = 1000;
async function programWindow(program, a, b) {
  const creations = []; let txs = 0, unparsed = 0, token = null, calls = 0, pages = 0;
  for (;;) {
    if (++pages > 200) throw new Error('over 200 pages in one window');
    const opts = { transactionDetails: 'full', encoding: 'json', maxSupportedTransactionVersion: 1, sortOrder: 'asc', limit: PAGE_LIMIT, filters: { blockTime: { gte: Math.floor(a / 1000), lt: Math.floor(b / 1000) }, status: 'succeeded' } };
    if (token) opts.paginationToken = token;
    let r;
    try { r = await keyedRpc.call('getTransactionsForAddress', [PROGRAM_OF[program], opts], { tries: 3 }); }
    catch (e) {
      if (e instanceof BudgetError || PAGE_LIMIT <= 100 || !(e.info?.status === 0 || e.info?.status >= 500 || e.info?.code === -32603)) throw e;
      const was = PAGE_LIMIT; PAGE_LIMIT = Math.max(100, PAGE_LIMIT / 4); say(`  getTransactionsForAddress pages of ${was} failed (${e.message}); using ${PAGE_LIMIT}`); pages--; continue;
    }
    calls++;
    for (const row of r?.data || []) {
      txs++;
      const cs = creationsIn(row);
      if (!cs) { unparsed++; continue; }
      for (const c of cs) if (c.program === program) creations.push({ m: c.mint, lp: c.lp, sig: row.transaction?.signatures?.[0], slot: row.slot, t: row.blockTime * 1000, pool: c.pool, ix: c.ix, config: c.config });
    }
    token = r?.paginationToken || null;
    if (!token || !(r?.data?.length)) break;
  }
  return { creations, txs, unparsed, calls };
}
// Random windows across [from, to), in a seeded order, until every launchpad on the program has `target` creations,
// the credit allowance or the deadline runs out, or every window is done. The stop depends on counts only, never on
// how a launch did, so the windows done are a uniform random subset and every creation in them is kept.
async function listProgramWindows(program, from, to, target, allowance, purpose, tag) {
  const lps = LAUNCHPADS.filter(lp => lp.program === program).map(lp => lp.id);
  const W = WINDOW_MIN * MIN, starts = [];
  for (let s = from; s < to; s += W) starts.push(s);
  const order = shuffle(starts, purpose);
  const startCredits = keyedRpc.st.credits, all = [];
  const st = { windows_total: starts.length, windows_done: 0, window_minutes: WINDOW_MIN, transactions: 0, unparsed: 0, calls: 0, stopped: 'all windows done', done: [] };
  const counts = () => Object.fromEntries(lps.map(id => [id, all.filter(c => c.lp === id).length]));
  const enough = () => lps.every(id => all.filter(c => c.lp === id).length >= target);
  let i = 0;
  const worker = async () => {
    while (i < order.length) {
      if (enough()) { st.stopped = 'every launchpad reached its target'; return; }
      if (keyedRpc.st.credits - startCredits + 300 > allowance) { st.stopped = 'credit allowance reached'; return; }
      if (Date.now() > LISTING_DEADLINE) { st.stopped = 'time limit reached'; return; }
      const s = order[i++];
      try {
        const r = await programWindow(program, s, Math.min(to, s + W));
        all.push(...r.creations); st.transactions += r.txs; st.unparsed += r.unparsed; st.calls += r.calls; st.windows_done++; st.done.push(iso(s));
      } catch (e) {
        if (e instanceof BudgetError) { st.stopped = 'keyed RPC budget reached'; return; }
        st.errors = (st.errors || 0) + 1; st.last_error = e?.info ?? redact(e?.message);
        if (st.errors > 20) { st.stopped = 'too many errors'; return; }
      }
      if (st.windows_done % 25 === 0 && st.windows_done) say(`  [${tag}] ${PROGRAMS[PROGRAM_OF[program]].name}: ${st.windows_done}/${starts.length} windows, ${st.transactions} transactions, creations ${JSON.stringify(counts())}, ${keyedRpc.st.credits - startCredits} credits (${mins()} min)`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  st.done.sort();
  st.credits = keyedRpc.st.credits - startCredits;
  st.creations = counts();
  st.creations_other_programs_labels = all.filter(c => !lps.includes(c.lp)).length;
  return { creations: all, st };
}

// The listing of one period: Pump.fun (whole period), and the windowed programs if the keyed RPC passed.
async function listPeriod({ from, to, n, tag, plan, allowance }) {
  const res = { from: iso(from), to: iso(to), launchpads: {}, sample: [] };
  if (LAUNCHPADS.some(lp => lp.id === 'pump-fun')) {
    const rpc = plan.pump === 'keyed' ? keyedRpc : publicRpc;
    say(`  [${tag}] Pump.fun: listing every creation signature ${iso(from)} to ${iso(to)} on the ${rpc.st.label}`);
    const L = await listPumpSignatures(rpc, from, to, tag);
    say(`  [${tag}] Pump.fun: ${L.ok.length} successful creation signatures (${L.failed} failed dropped) in ${L.pages} pages (${mins()} min)`);
    const S = await samplePump(rpc, L, n, `pump-fun:${tag}`, tag);
    // Signatures that turn out not to be creations are skipped; the period total is scaled by the share that were.
    const creationShare = S.picked.length + S.not_creation ? S.picked.length / (S.picked.length + S.not_creation) : 1;
    const lpRes = { source: rpc.st.label, listed: L.ok.length, failed_dropped: L.failed, pages: L.pages, transactions_read: S.read, not_creation: S.not_creation, not_creation_examples: S.not_creation_examples, unreadable: S.unreadable, sampled: S.picked.length, estimated_period_total: Math.round(L.ok.length * creationShare) };
    lpRes.why_fewer = S.picked.length < n ? (L.ok.length < n ? 'fewer creations in the period than asked' : 'time limit') : null;
    res.launchpads['pump-fun'] = lpRes; res.sample.push(...S.picked); res.pumpListing = L;
    say(`  [${tag}] Pump.fun: sampled ${S.picked.length} of ${L.ok.length} (read ${S.read}, ${S.not_creation} not creations, ${S.unreadable} unreadable)`);
  }
  for (const program of ['dbc', 'launchlab']) {
    const lps = LAUNCHPADS.filter(lp => lp.program === program);
    if (!lps.length) continue;
    if (!plan[program]) { for (const lp of lps) res.launchpads[lp.id] = { skipped: plan.why[program] }; continue; }
    const share = program === 'dbc' ? 0.25 : 1; // DBC first with a quarter of the allowance (it needs far fewer windows); LaunchLab gets the rest
    const before = keyedRpc.st.credits;
    say(`  [${tag}] ${PROGRAMS[PROGRAM_OF[program]].name}: random ${WINDOW_MIN}-minute windows ${iso(from)} to ${iso(to)}, until each of ${lps.map(l => l.id).join(', ')} has ${n} creations`);
    const { creations, st } = await listProgramWindows(program, from, to, n, Math.max(0, allowance.left() * share), `${program}:${tag}`, tag);
    allowance.spend(keyedRpc.st.credits - before);
    say(`  [${tag}] ${PROGRAMS[PROGRAM_OF[program]].name}: ${st.windows_done} of ${st.windows_total} windows (${st.stopped}), ${st.transactions} transactions (${st.unparsed} unparsed${st.errors ? `, ${st.errors} windows failed` : ''}), ${st.credits} credits, creations ${JSON.stringify(st.creations)}`);
    const frac = st.windows_total ? st.windows_done / st.windows_total : 0;
    for (const lp of lps) {
      const mine = creations.filter(c => c.lp === lp.id).sort((a, b) => a.slot - b.slot || (a.sig < b.sig ? -1 : 1) || (a.m < b.m ? -1 : 1));
      const picked = shuffle(mine, `${lp.id}:${tag}`).slice(0, n);
      res.launchpads[lp.id] = { source: 'keyed RPC getTransactionsForAddress', listed: mine.length, windows: { done: st.windows_done, total: st.windows_total, minutes: WINDOW_MIN, stopped: st.stopped }, transactions_scanned: st.transactions, unparsed: st.unparsed, credits: st.credits, sampled: picked.length, estimated_period_total: frac ? Math.round(mine.length / frac) : null, why_fewer: picked.length < n ? st.stopped : null };
      res.sample.push(...picked);
    }
    (res.windows_listed ||= {})[program] = st.done; // start times of the windows listed, for audit
  }
  return res;
}

// ---------------------------------------------------------------------------------------------
// Coverage: is every launch followed from birth in the calibration hours in the onchain list?
// ---------------------------------------------------------------------------------------------
// The mint's creation transaction: the creation instruction for this mint among its first transactions.
async function creationOfMint(mint, rpc, viaKeyedHistory) {
  if (viaKeyedHistory) {
    const r = await keyedRpc.call('getTransactionsForAddress', [mint, { transactionDetails: 'full', encoding: 'json', maxSupportedTransactionVersion: 1, sortOrder: 'asc', limit: 5, filters: { status: 'succeeded' } }]);
    for (const row of r?.data || []) { const c = (creationsIn(row) || []).find(x => x.mint === mint); if (c) return { ...c, sig: row.transaction?.signatures?.[0], t: row.blockTime * 1000 }; }
    return { none: 'no creation instruction in its first 5 transactions' };
  }
  let before, sigs = [];
  for (let p = 0; p < 4; p++) {
    const page = await rpc.call('getSignaturesForAddress', [mint, { limit: 1000, ...(before ? { before } : {}) }]);
    sigs = sigs.concat(page || []);
    if (!page || page.length < 1000) break;
    before = page[page.length - 1].signature;
    if (p === 3) return { inconclusive: 'over 4,000 transactions' };
  }
  const ok = sigs.filter(s => !s.err);
  if (!ok.length) return { none: 'no successful transaction' };
  const first = Math.min(...ok.map(s => s.slot));
  // The creation and the first trades share a slot, listed newest first: try them in block order (transactionIndex).
  const firstSlot = ok.filter(x => x.slot === first).reverse().sort((a, b) => (a.transactionIndex ?? 0) - (b.transactionIndex ?? 0));
  for (const s of firstSlot.slice(0, 8)) {
    const tx = await rpc.call('getTransaction', [s.signature, { encoding: 'json', maxSupportedTransactionVersion: 1 }]);
    const c = (creationsIn(tx) || []).find(x => x.mint === mint);
    if (c) return { ...c, sig: s.signature, t: s.blockTime * 1000 };
  }
  return { none: 'no creation instruction in its first slot' };
}
async function coverageCheck(f1, cal, plan) {
  const out = { about: 'Every launch followed from birth (snapshot f: 1) created in the calibration hours should be in the onchain list, with our launchpad label equal to its CoinGecko dex id. Pump.fun: its creation signature must be among the listed signatures. Programs listed in windows: a window of 3 minutes either side of its creation time is listed with the same code, and the mint must be among the creations found.', launchpads: {} };
  const pumpSet = new Set((cal.pumpListing?.ok || []).map(x => x[0]));
  const CAP = 120; // launches checked per launchpad at most (a seeded subset beyond that), to bound the run time
  f1 = LAUNCHPADS.flatMap(lp => shuffle(f1.filter(t => t.lp === lp.id).sort((a, b) => (a.m < b.m ? -1 : 1)), `coverage:${lp.id}`).slice(0, CAP));
  out.cap_per_launchpad = CAP;
  const add = (lp, k, extra) => { const o = out.launchpads[lp] ||= { checked: 0, in_list: 0, missing: 0, inconclusive: 0, label_mismatch: 0, examples: [] }; o.checked++; o[k]++; if (extra && o.examples.length < 5) o.examples.push(extra); };
  for (const t of f1.filter(x => x.lp === 'pump-fun' && cal.launchpads['pump-fun']?.listed !== undefined)) {
    if (Date.now() > LISTING_DEADLINE) break;
    try {
      const c = await creationOfMint(t.m, plan.pump === 'keyed' ? keyedRpc : publicRpc, plan.mintHistory);
      if (c.inconclusive) add('pump-fun', 'inconclusive', { m: t.m, why: c.inconclusive });
      else if (c.none) add('pump-fun', 'missing', { m: t.m, why: c.none });
      else if (c.t < Date.parse(cal.from) || c.t >= Date.parse(cal.to)) add('pump-fun', 'inconclusive', { m: t.m, why: `created ${iso(c.t)}, outside the listed hours` });
      else if (pumpSet.has(c.sig)) add('pump-fun', 'in_list');
      else add('pump-fun', 'missing', { m: t.m, why: 'creation signature not in the listing', sig: c.sig });
    } catch (e) { if (e instanceof BudgetError) break; add('pump-fun', 'inconclusive', { m: t.m, why: e?.info ? `${e.info.method} HTTP ${e.info.status}` : 'error' }); }
  }
  for (const program of ['dbc', 'launchlab']) {
    if (!plan[program]) continue;
    const lps = LAUNCHPADS.filter(lp => lp.program === program).map(lp => lp.id);
    const mine = f1.filter(t => lps.includes(t.lp));
    // Windows around each creation time, merged; listed with the same code as the sample.
    const spans = mine.map(t => [t.created - 3 * MIN, t.created + 3 * MIN]).sort((a, b) => a[0] - b[0]), merged = [];
    for (const s of spans) { const l = merged[merged.length - 1]; if (l && s[0] <= l[1]) l[1] = Math.max(l[1], s[1]); else merged.push([...s]); }
    const found = new Map(), listed = []; let credits = keyedRpc.st.credits;
    for (const [a, b] of merged) {
      if (Date.now() > LISTING_DEADLINE || keyedRpc.st.credits - credits > 40000) break;
      try { const r = await programWindow(program, a, b); for (const c of r.creations) found.set(c.m, c); listed.push([a, b]); }
      catch (e) { if (e instanceof BudgetError) break; }
    }
    const wasListed = t => listed.some(([a, b]) => t.created - 3 * MIN >= a && t.created + 3 * MIN <= b);
    out[`${program}_credits`] = keyedRpc.st.credits - credits;
    for (const t of mine) {
      const c = found.get(t.m);
      if (c) { add(t.lp, 'in_list'); if (c.lp !== t.lp) { out.launchpads[t.lp].label_mismatch++; (out.launchpads[t.lp].mismatches ||= []).length < 10 && out.launchpads[t.lp].mismatches.push({ m: t.m, ours: c.lp, config: c.config }); } continue; }
      if (!wasListed(t)) { add(t.lp, 'inconclusive', { m: t.m, why: 'its window was not listed (credit cap or time limit)' }); continue; }
      try {
        const k = await creationOfMint(t.m, null, true);
        if (k.none) add(t.lp, 'missing', { m: t.m, why: k.none });
        else if (Math.abs(k.t - t.created) > 3 * MIN) add(t.lp, 'inconclusive', { m: t.m, why: `created ${iso(k.t)}, CoinGecko says ${iso(t.created)}` });
        else add(t.lp, 'missing', { m: t.m, why: 'creation not returned by the window listing', sig: k.sig });
      } catch (e) { if (e instanceof BudgetError) break; add(t.lp, 'inconclusive', { m: t.m, why: e?.info ? `${e.info.method} HTTP ${e.info.status}` : 'error' }); }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// CoinGecko, and rule B copied from scripts/fetch-snapshot.mjs (RULES, cg(), the candle history, lastQualified(),
// deathOf(), liqOk(), the alive test, and the run's check on volume_usd.h24). A self-check below runs the main
// script's own lastQualified/deathOf/liqOk, read from its source, on every judged token and counts disagreements.
// ---------------------------------------------------------------------------------------------
const RULES = {
  alive_reserve_usd: 5000,
  volume_24h_usd: 5000,
  liquidity_unknown_below_usd: 10,
};
const CANDLE = 4 * 3600e3, WINDOW = 24 * 3600e3;
const REUSE_MAX_CONTRADICTIONS = 0.005;
const BASE = 'https://pro-api.coingecko.com/api/v3';
const GAP_MS = 150; // about 400 calls a minute, under the Analyst plan's 500
let cgCalls = 0, lastCall = 0;
async function cg(path, params = {}) {
  const url = `${BASE}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now(); cgCalls++;
    let res;
    try { res = await fetch(url, { headers: { 'x-cg-pro-api-key': CG_KEY, accept: 'application/json' } }); }
    catch { await sleep(1000 * 2 ** attempt); continue; }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (res.status === 429 || res.status >= 500) { await sleep(1000 * 2 ** attempt); continue; }
    const e = new Error(redact(`${res.status} on ${path.split('/').slice(0, 6).join('/')}: ${(await res.text()).slice(0, 200)}`)); e.status = res.status; throw e;
  }
  throw new Error(`Gave up on ${path.split('/').slice(0, 6).join('/')} after retries`);
}
const addr = id => String(id || '').replace(/^solana_/, '');
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
function lastQualified(series, now) {
  const V = RULES.volume_24h_usd, points = new Set();
  for (const [ts, x] of series) if (x.v > 0) for (let m = 0; m < 6; m++) if (ts + m * CANDLE <= now) points.add(ts + m * CANDLE);
  for (const g of [...points].sort((a, b) => b - a)) {
    let w = 0;
    for (const [ts, x] of series) if (ts > g - WINDOW && ts <= g) w += x.v;
    if (w >= V) return g;
  }
  return null;
}

// The main script's own functions, read from its source, for the self-check. Null if they can't be read.
function mainScriptFunctions() {
  try {
    const src = readFileSync(new URL('./fetch-snapshot.mjs', import.meta.url), 'utf8');
    const rules = Function(`return (${/const RULES = (\{[\s\S]*?\n\});/.exec(src)[1]})`)();
    const fn = /\nfunction lastQualified\(series, now\) \{[\s\S]*?\n\}\n/.exec(src)[0];
    const death = /const deathOf = (t => [^\n]+);/.exec(src)[1];
    const liq = /const liqOk = (t => [^\n]+);/.exec(src)[1];
    const alive = /const alive = (liqOk\(t\) && [^\n]+);/.exec(src)[1];
    const make = now => Function('RULES', 'CANDLE', 'WINDOW', 'HOUR', 'now', `${fn}; const deathOf = ${death}; const liqOk = ${liq}; const V = RULES.volume_24h_usd; return { lastQualified, deathOf, liqOk, aliveOf: t => (${alive}) };`)(rules, CANDLE, WINDOW, HOUR, now);
    const same = ['alive_reserve_usd', 'volume_24h_usd', 'liquidity_unknown_below_usd'].every(k => rules[k] === RULES[k]);
    return { make, rules_match: same };
  } catch (e) { return { error: `could not read the functions from scripts/fetch-snapshot.mjs: ${redact(e.message).slice(0, 120)}` }; }
}

// Judges tokens [{ m, lp, t (creation ms), pool (launch pool) }] the way fetch-snapshot.mjs judges its fair set.
// Sets on each token: found ('plain' | 'inactive' | false), cg_dex, lq, D (ms or null), and the inputs of D.
async function judge(tokens, now) {
  const byMint = new Map();
  for (const t of tokens) { if (!byMint.has(t.m)) byMint.set(t.m, []); byMint.get(t.m).push(t); }
  const uniq = [...byMint.keys()];
  const info = new Map(); // mint -> { mainPool, reserve, vol24, via }
  let batch = 50, shapeLogged = false;
  const multi = async (mints, extra) => {
    for (let i = 0; i < mints.length;) {
      const group = mints.slice(i, i + batch);
      let res;
      try { res = await cg(`/onchain/networks/solana/tokens/multi/${group.join(',')}`, { include: 'top_pools', ...extra }); }
      catch (e) { if (batch === 50 && e.status >= 400 && e.status < 500) { say(`tokens/multi with 50 addresses failed (${e.message.slice(0, 80)}); using 30`); batch = 30; continue; } throw e; }
      if (!shapeLogged && res?.data?.[0]) { say(`tokens/multi token attributes: ${Object.keys(res.data[0].attributes || {}).join(', ')}`); shapeLogged = true; }
      const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x.attributes]));
      for (const tok of res?.data || []) {
        const m = tok.attributes?.address || addr(tok.id);
        if (!byMint.has(m) || info.has(m)) continue;
        let best = null;
        for (const ref of tok.relationships?.top_pools?.data || []) { const p = pools.get(ref.id); if (p && (!best || +p.reserve_in_usd > +best.reserve_in_usd)) best = p; }
        info.set(m, { mainPool: best?.address || null, reserve: +(best?.reserve_in_usd || 0), vol24: parseFloat(tok.attributes?.volume_usd?.h24), via: extra.include_inactive_source ? 'inactive' : 'plain' });
      }
      i += group.length;
    }
  };
  await multi(uniq, {});
  const unfound = uniq.filter(m => !info.has(m));
  if (unfound.length) await multi(unfound, { include_inactive_source: 'true' });
  say(`  tokens/multi: ${uniq.length} mints, ${uniq.length - unfound.length} returned, ${unfound.length - uniq.filter(m => !info.has(m)).length} more with include_inactive_source, ${uniq.filter(m => !info.has(m)).length} unfound; ${cgCalls} CoinGecko calls`);
  // The launch pool's dex id, as CoinGecko labels it (pools/multi), for the label check.
  const launchPools = [...new Set(tokens.filter(t => info.has(t.m) && t.pool).map(t => t.pool))];
  const poolDex = new Map();
  for (const group of chunk(launchPools, 50)) {
    let res = null;
    try { res = await cg(`/onchain/networks/solana/pools/multi/${group.join(',')}`); } catch (e) { say(`  pools/multi failed for ${group.length} pools (label check only): ${e.message.slice(0, 100)}`); }
    for (const p of res?.data || []) poolDex.set(p.attributes?.address || addr(p.id), { dex: p.relationships?.dex?.data?.id || null, created: Date.parse(p.attributes?.pool_created_at) });
  }
  // 4-hour candles from launch, token chart first, the pools as fallback (fetch-snapshot.mjs step 3).
  const oldest = Math.min(...tokens.map(t => t.t));
  const limit = Math.min(1000, Math.ceil((now - oldest) / CANDLE) + 12);
  const recent = now - WINDOW;
  const order = ['f1', 'dec', 'nov'];
  const list = uniq.filter(m => info.has(m)).sort((a, b) => order.indexOf(byMint.get(a)[0].set) - order.indexOf(byMint.get(b)[0].set));
  let done = 0, skipped = 0, failed = 0;
  for (const m of list) {
    if (Date.now() > DEADLINE - 10 * MIN) { skipped++; continue; }
    const t = byMint.get(m)[0], I = info.get(m);
    const launchPool = t.pool || null, mainPool = I.mainPool || launchPool;
    let rows, fallback = false;
    try { // a request that fails outright leaves the token found but not judged (counted), never stops the run
      const res = await cg(`/onchain/networks/solana/tokens/${m}/ohlcv/hour`, { aggregate: 4, limit, currency: 'usd' });
      rows = res?.data?.attributes?.ohlcv_list;
      if (!rows) {
        rows = []; fallback = true;
        for (const pool of new Set([launchPool, mainPool].filter(Boolean))) {
          const r = await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`, { aggregate: 4, limit, currency: 'usd' });
          rows.push(...(r?.data?.attributes?.ohlcv_list || []));
        }
      }
    } catch (e) { failed++; if (failed <= 3) say(`  OHLCV failed for ${m}: ${e.message.slice(0, 100)}`); continue; }
    const byTs = new Map();
    for (const [ts, , h, , c, v] of rows) {
      const k = ts * 1000; if (k < t.t - CANDLE) continue;
      const cur = byTs.get(k) || { v: 0, h: 0, c };
      cur.v += +v; cur.h = Math.max(cur.h, +h); cur.c = +c; byTs.set(k, cur);
    }
    I.candles = [...byTs.entries()].sort((a, b) => a[0] - b[0]);
    I.candle24 = I.candles.filter(([ts]) => ts >= recent).reduce((s, [, x]) => s + x.v, 0);
    I.qualified = lastQualified(I.candles, now);
    I.fallback = fallback; I.fetched = true;
    if (++done % 250 === 0) say(`  histories: ${done}/${list.length}, ${cgCalls} CoinGecko calls (${mins()} min)`);
  }
  // The run's check on volume_usd.h24, as fetch-snapshot.mjs makes it (without the reuse parts).
  const V = RULES.volume_24h_usd, fetched = list.map(m => info.get(m)).filter(I => I.fetched);
  const withH24 = fetched.filter(I => Number.isFinite(I.vol24)).length;
  const tested = fetched.filter(I => Number.isFinite(I.vol24) && I.vol24 < V);
  const contradicts = tested.filter(I => I.candle24 >= V).length;
  const both = fetched.filter(I => Number.isFinite(I.vol24) && I.candle24 >= V), below = both.filter(I => I.vol24 < 0.9 * I.candle24).length;
  const h24Ok = withH24 >= 0.5 * fetched.length && tested.length >= 30 && contradicts <= REUSE_MAX_CONTRADICTIONS * tested.length;
  const v24Ok = h24Ok && (both.length < 20 || below <= 0.05 * both.length);
  const check = { tokens: fetched.length, with_h24: withH24, tested: tested.length, contradictions: contradicts, candles_at_bar: both.length, h24_under_90pct: below, v24_source: v24Ok ? 'token' : 'candles' };
  // Rule B: the drop-off and still trading now, exactly as fetch-snapshot.mjs (deathOf, liqOk, finalize).
  const deathOf = t => Math.min(now, Math.max(t.created + HOUR, t.qualified !== null ? t.qualified + CANDLE : t.created + HOUR));
  const liqOk = t => t.lq === 'unknown' || t.liq >= RULES.alive_reserve_usd;
  const main = mainScriptFunctions(), M = main.make ? main.make(now) : null;
  const self = { checked: 0, disagree: 0, rules_match: main.rules_match ?? null, error: main.error ?? null };
  for (const [m, ts] of byMint) {
    const I = info.get(m);
    for (const t of ts) {
      t.found = I ? I.via : false;
      t.cg_dex = t.pool && poolDex.has(t.pool) ? poolDex.get(t.pool).dex : null;
      t.cg_created = t.pool && poolDex.has(t.pool) ? poolDex.get(t.pool).created : null;
      if (!I || !I.fetched) { t.judged = false; continue; }
      const x = { created: t.t, qualified: I.qualified, liq: I.reserve, lq: !(I.reserve >= RULES.liquidity_unknown_below_usd) ? 'unknown' : 'pool', v24: v24Ok && Number.isFinite(I.vol24) ? I.vol24 : I.candle24 };
      const alive = liqOk(x) && Number.isFinite(x.v24) && x.v24 >= V;
      t.D = alive ? null : deathOf(x); t.lq = x.lq; t.judged = true; t.fallback = I.fallback; t.v24 = x.v24; t.liq = x.liq;
      if (M) {
        self.checked++;
        const q = M.lastQualified(I.candles, now), y = { ...x, qualified: q };
        const D2 = M.aliveOf(y) ? null : M.deathOf(y);
        if (D2 !== t.D || q !== I.qualified) { self.disagree++; if (!self.example) self.example = { m, ours: iso(t.D), main: iso(D2) }; }
      }
    }
  }
  say(`  judged ${fetched.length} tokens (${skipped} skipped at the time limit, ${failed} with failed OHLCV requests); v24 from ${check.v24_source} (check: ${contradicts} of ${tested.length} with volume_usd.h24 under $${V} had candles at the bar); D self-check against fetch-snapshot.mjs: ${self.error ? self.error : `${self.disagree} of ${self.checked} disagree, RULES ${self.rules_match ? 'match' : 'DIFFER'}`}; ${cgCalls} CoinGecko calls`);
  return { h24_check: check, self_check: self, skipped_at_time_limit: skipped, ohlcv_failed: failed, batch_size: batch, ohlcv_from_pools: fetched.filter(I => I.fallback).length };
}

// ---------------------------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------------------------
// Lasted n days, as the page counts it (fetch-snapshot.mjs ruleCheck): D null, or D - L over n days.
const lasted = (t, days) => t.D === null || t.D - t.t > days * DAY;
function summarise(tokens, lpIds, now, daysList) {
  const one = ts => {
    const ours = ts.filter(t => !(t.found && t.cg_dex && !LAUNCHPADS.some(lp => lp.id === t.cg_dex)));
    const other = ts.length - ours.length;
    const found = ours.filter(t => t.found), judged = found.filter(t => t.judged), unfound = ours.filter(t => !t.found);
    const r = { sampled: ts.length, other_dex: other, found: found.length, found_inactive_only: found.filter(t => t.found === 'inactive').length, unfound: unfound.length, judged: judged.length, not_judged: found.length - judged.length, found_share: share(found.length, ours.length), lasted: {} };
    const labelled = found.filter(t => t.cg_dex);
    r.label_check = { with_cg_dex: labelled.length, same_as_ours: labelled.filter(t => t.cg_dex === t.lp).length, other_dex: other };
    for (const d of daysList) {
      const old = judged.filter(t => t.t <= now - d * DAY), un = unfound.filter(t => t.t <= now - d * DAY);
      const k = old.filter(t => lasted(t, d)).length;
      r.lasted[d] = { unfound_left_out: share(k, old.length), unfound_as_dead: share(k, old.length + un.length) };
    }
    return r;
  };
  const out = {};
  for (const id of lpIds) out[id] = one(tokens.filter(t => t.lp === id));
  out.all = one(tokens.filter(t => lpIds.includes(t.lp)));
  out.all.note = 'All launchpads pooled, each sampled up to the same n: not weighted by how many launches each made.';
  return out;
}

function writeOut(doc) {
  const text = redact(JSON.stringify(doc)); // compact, like data/snapshot.json: a full run holds about 10,000 tokens
  if (SECRETS.some(s => text.includes(s)) || /api-key/i.test(text) || /h[e]lius/.test(text)) throw new Error('refusing to write: the output contains something key-like');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
}

// ---------------------------------------------------------------------------------------------
let CALIBRATE_LPS = [];
// The calibration passes a launchpad only with at least this many followed launches found in the onchain list and
// judged for day one (and as many in the December sample); below that a Fisher test can't see any difference.
const CAL_MIN = { coverage: 5, day_one: 10 };
async function main() {
  const now = T0;
  const doc = {
    generated_at: iso(now), status: 'started',
    about: 'A seeded, time-uniform random sample of Solana launchpad creations from one past week, judged by CoinGecko by address under rule B (scripts/fetch-snapshot.mjs), for 30-day survival. Never selected by outcome. Not on the page.',
    window: { from: iso(WIN_FROM), to: iso(WIN_TO) },
    seed: SEED,
    prng: 'sfc32 seeded from sha256(seed + ":" + purpose); purpose = "<launchpad or program>:<period>"; inputs sorted by slot, then signature, before a Fisher-Yates shuffle',
    n_per_launchpad: N, n_calibration: N_CAL, dry: DRY,
    source_attribution: Object.fromEntries(LAUNCHPADS.map(lp => [lp.id, attribution(lp.name)])),
    method: {
      pump_fun: 'Every signature of the Pump.fun mint authority TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM in the window (getSignaturesForAddress, paged back from a block at the window end), failed transactions dropped, seeded shuffle, then getTransaction in that order until n creations (create or create_v2 with that mint authority) are read; transactions that are not creations (such as PumpSwap CreatePool) are skipped and counted (not_creation), and estimated_period_total scales the listing by the share that were creations.',
      windowed_programs: `Meteora DBC (dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN) and Raydium LaunchLab (LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj): the window is cut into ${WINDOW_MIN}-minute windows, taken in a seeded random order; every successful program transaction in each window is read (getTransactionsForAddress, full) and every creation in it kept (DBC initialize_virtual_pool_with_spl_token / _with_token2022; LaunchLab initialize / initialize_v2 / initialize_with_token_2022), until each launchpad on the program has n or the credit allowance or time runs out. Then a seeded shuffle per launchpad takes n. Uniform: the stop depends on counts only.`,
      labels: `Pump.fun: pump-fun. Meteora DBC: meteora-dbc. LaunchLab by platform config (account 3 of the creation): ${Object.entries(LAUNCHLAB_PLATFORMS).map(([k, v]) => `${k} ${v}`).join(', ')}; any other platform raydium-launchlab. A found token whose launch pool CoinGecko lists under a dex id outside our five (pools/multi) is counted as other_dex and left out.`,
      judging: 'CoinGecko by address: tokens/multi (include=top_pools; addresses it does not return are tried once more with include_inactive_source=true; still missing = unfound), then 4-hour token OHLCV from launch with the pool OHLCV fallback, and D exactly as fetch-snapshot.mjs computes it under rule B. L = the creation transaction block time. Liquidity is known only now: lq pool or unknown, as the main script.',
      lasted: 'Lasted n days: D null (still trading now), or D - L over n days, as the page counts survival (fetch-snapshot.mjs ruleCheck). Two bounds: unfound left out, and unfound counted as dead.',
    },
    rules: { ...RULES, drop_off: 'end of the last 4-hour candle at which the 24 hours of candles ending there held volume_24h_usd; one hour after launch if they never did; now if only liquidity fails (fetch-snapshot.mjs)' },
  };
  say(`30-day sample: window ${iso(WIN_FROM)} to ${iso(WIN_TO)}, up to ${N} per launchpad (${LAUNCHPADS.map(l => l.id).join(', ')}), seed "${SEED}"${DRY ? ', dry run (no CoinGecko calls)' : ''}.`);

  // Step 0
  const prev = REUSE ? JSON.parse(readFileSync(REUSE, 'utf8')) : null;
  say(prev ? `Step 0: taken from ${REUSE} (no RPC calls when reusing a listing)` : 'Step 0: keyed RPC history test (SOLANA_RPC_URL)');
  const test = prev ? { ...prev.rpc_test, methods: prev.rpc_test?.methods || [] } : await historyTest();
  for (const m of test.methods) say(`  ${m.pass ? 'PASS' : 'FAIL'} ${m.method} on ${m.target}: HTTP ${m.status ?? '-'}${m.code !== null && m.code !== undefined ? `, code ${m.code}` : ''}${m.message ? `, ${m.message}` : ''}${m.returned !== undefined ? `, ${m.returned} returned` : ''}`);
  if (!test.ran) say(`  not run: ${test.reason}`);
  const pass = name => test.methods.filter(m => m.method === name);
  const plan = { why: {} };
  plan.pump = test.ran && pass('getSignaturesForAddress')[0]?.pass && pass('getTransaction')[0]?.pass && keyedRpc ? 'keyed' : 'public';
  plan.dbc = !!pass('getTransactionsForAddress').find(m => m.program === 'dbc' && m.pass);
  plan.launchlab = !!pass('getTransactionsForAddress').find(m => m.program === 'launchlab' && m.pass);
  plan.mintHistory = plan.dbc || plan.launchlab;
  for (const p of ['dbc', 'launchlab']) if (!plan[p]) plan.why[p] = test.ran ? 'the keyed RPC did not return late-October program history (Step 0)' : 'no keyed RPC (SOLANA_RPC_URL not set)';
  const covered = LAUNCHPADS.filter(lp => lp.program === 'pump' || plan[lp.program]);
  if (!prev) test.decision = { pump_fun_listing: plan.pump === 'keyed' ? 'keyed RPC' : 'public RPC (api.mainnet-beta.solana.com)', meteora_dbc: plan.dbc ? 'keyed RPC' : 'skipped', raydium_launchlab: plan.launchlab ? 'keyed RPC' : 'skipped', covers: covered.map(lp => lp.id) };
  CALIBRATE_LPS = covered.map(lp => lp.id);
  if (!prev) test.figures_cover = covered.length === 1 && covered[0].id === 'pump-fun' ? 'Pump.fun only' : covered.map(lp => lp.name).join(', ');
  doc.rpc_test = test;
  say(`  Decision: Pump.fun listed on the ${test.decision.pump_fun_listing}; Meteora DBC ${test.decision.meteora_dbc}; Raydium LaunchLab (Bonk.fun, StonkFun, other) ${test.decision.raydium_launchlab}. The figures cover: ${test.figures_cover}.`);
  if (keyedRpc) say(`  keyed RPC credits so far: ${keyedRpc.st.credits}`);

  // Keyed RPC credit allowance: what is left of the budget, shared out by phase.
  const pool = { left: () => (keyedRpc ? KEYED_BUDGET - keyedRpc.st.credits - 5000 : 0) }; // 5,000 kept for Pump.fun reads and slack
  const allowanceOf = frac => { let spent = 0; const cap = Math.max(0, pool.left() * frac); return { left: () => Math.max(0, cap - spent), spend: c => { spent += c; } }; };

  let nov, dec = null, f1 = [], coverage = null, calWindow = null;
  if (REUSE) {
    nov = { ...prev.listing.november, sample: prev.tokens.filter(t => t.set === 'nov').map(t => ({ m: t.m, lp: t.lp, sig: t.sig, t: Date.parse(t.t), pool: t.pool })) };
    if (prev.listing.december) dec = { ...prev.listing.december, sample: prev.tokens.filter(t => t.set === 'dec').map(t => ({ m: t.m, lp: t.lp, sig: t.sig, t: Date.parse(t.t), pool: t.pool })) };
    coverage = prev.calibration?.coverage ?? null; calWindow = prev.calibration?.window ?? null; doc.window = prev.window;
    say(`Reusing the listing in ${REUSE} (window ${prev.window.from} to ${prev.window.to}, seed "${prev.seed}"): ${nov.sample.length} November and ${dec?.sample.length ?? 0} December launches.`);
    doc.seed = prev.seed; doc.reused_listing_from = prev.generated_at;
  }

  // The launches followed from birth (snapshot f: 1), with their launch pool and exact creation time from the registry.
  if (CALIBRATE) {
    try {
      const snap = readSnapshotFile(SNAPSHOT, f => readFileSync(f, 'utf8'), { cards: 'skip' }), reg = JSON.parse(readFileSync(REGISTRY, 'utf8')).tokens;
      const ws = Date.parse(snap.window_start);
      f1 = snap.tokens.filter(t => t.f === 1 && LAUNCHPADS.some(lp => lp.id === t.lp)).map(t => ({ m: t.m, lp: t.lp, created: reg[t.m]?.created ?? ws + t.L * DAY, pool: reg[t.m]?.launchPool ?? null, snapD: t.D === null ? null : ws + t.D * DAY }));
      if (!calWindow) {
        const first = Math.floor(Math.min(...f1.map(t => t.created)) / HOUR) * HOUR;
        const last = Math.min(Math.floor((now - DAY - HOUR) / HOUR) * HOUR, Date.parse('2026-12-03T00:00:00Z'), Math.ceil(Math.max(...f1.map(t => t.created)) / HOUR) * HOUR);
        calWindow = args['cal-window'] ? args['cal-window'].split('/').map(Date.parse) : [Math.max(first, Date.parse('2026-12-01T00:00:00Z')), last];
        calWindow = { from: iso(calWindow[0]), to: iso(calWindow[1]) };
      }
      f1 = f1.filter(t => t.created >= Date.parse(calWindow.from) && t.created < Date.parse(calWindow.to) && CALIBRATE_LPS.includes(t.lp));
      say(`Calibration hours: ${calWindow.from} to ${calWindow.to} (followed from birth and at least a day old): ${f1.length} launches followed from birth (${LAUNCHPADS.map(lp => `${lp.id} ${f1.filter(t => t.lp === lp.id).length}`).join(', ')}).`);
      if (!(Date.parse(calWindow.to) > Date.parse(calWindow.from)) || !f1.length) { say('  no calibration possible: no hours followed from birth are a day old yet'); calWindow = null; }
    } catch (e) { say(`Calibration skipped: could not read ${SNAPSHOT} or ${REGISTRY}: ${e.message.slice(0, 120)}`); calWindow = null; }
  }

  if (!REUSE) {
    // Step 2a first (smaller), so the calibration listing always has its share: December listing and coverage.
    if (calWindow) {
      say(`Step 2a: calibration listing, ${calWindow.from} to ${calWindow.to}`);
      try {
        dec = await listPeriod({ from: Date.parse(calWindow.from), to: Date.parse(calWindow.to), n: N_CAL, tag: 'dec', plan, allowance: allowanceOf(0.3) });
        say('  coverage check: every launch followed from birth in these hours should be in the onchain list');
        coverage = await coverageCheck(f1, dec, plan);
        for (const [lp, c] of Object.entries(coverage.launchpads)) say(`  coverage ${lp}: ${c.in_list} of ${c.checked} in the list, ${c.missing} missing, ${c.inconclusive} inconclusive, ${c.label_mismatch} with another label${c.examples.length ? `; e.g. ${JSON.stringify(c.examples[0])}` : ''}`);
      } catch (e) { say(`  calibration listing failed: ${redact(e.message)}`); dec = dec || null; }
    }
    say(`Step 1: listing ${iso(WIN_FROM)} to ${iso(WIN_TO)}`);
    nov = await listPeriod({ from: WIN_FROM, to: WIN_TO, n: N, tag: 'nov', plan, allowance: allowanceOf(1) });
  }
  const strip = L => L && Object.fromEntries(Object.entries(L).filter(([k]) => k !== 'sample' && k !== 'pumpListing'));
  doc.listing = { november: strip(nov), december: strip(dec) };
  const tokens = [
    ...nov.sample.map(t => ({ ...t, set: 'nov' })),
    ...(dec?.sample || []).map(t => ({ ...t, set: 'dec' })),
    ...f1.map(t => ({ m: t.m, lp: t.lp, t: t.created, pool: t.pool, set: 'f1', snapD: t.snapD })),
  ];
  doc.budget = { keyed_rpc: keyedRpc ? { credits_estimated: keyedRpc.st.credits, cap: KEYED_BUDGET, calls: keyedRpc.st.calls, by_method: keyedRpc.st.byMethod, failures: keyedRpc.st.failures, rate_limited: keyedRpc.st.rate_limited } : null, public_rpc: { calls: publicRpc.st.calls, by_method: publicRpc.st.byMethod, failures: publicRpc.st.failures, rate_limited: publicRpc.st.rate_limited } };
  doc.status = 'listed';
  doc.calibration = { window: calWindow, coverage };
  doc.tokens_about = 'set: nov (the sample), dec (calibration sample), f1 (followed from birth, calibration). t: creation time; L and D: Unix milliseconds (D null = still trading now; absent = not judged); found: plain, inactive (only with include_inactive_source) or false (unfound); lq: pool or unknown; cg_dex: the dex id CoinGecko gives the launch pool.';
  const tokenOut = () => tokens.map(t => ({ set: t.set, m: t.m, lp: t.lp, ...(t.sig ? { sig: t.sig } : {}), t: iso(t.t), ...(t.pool ? { pool: t.pool } : {}), found: t.found ?? null, L: t.t, D: t.D === undefined ? undefined : t.D, lq: t.lq ?? null, ...(t.cg_dex ? { cg_dex: t.cg_dex } : {}) }));
  doc.tokens = tokenOut();
  writeOut(doc);
  say(`Listing written to ${OUT} (${mins()} min). Public RPC ${publicRpc.st.calls} calls${keyedRpc ? `; keyed RPC ${keyedRpc.st.calls} calls, about ${keyedRpc.st.credits} credits` : ''}.`);

  if (DRY) {
    doc.status = 'dry run: listed, not judged';
    writeOut(doc);
    say('Dry run: CoinGecko judging skipped.');
    return;
  }

  // Step 2b and 3: judging. One pass over every token (f: 1 and December first), so the run's volume_usd.h24 check and
  // v24 source are shared; calibration is reported before November.
  say(`Step 2b/3: judging ${tokens.length} tokens with CoinGecko by address (${tokens.filter(t => t.set === 'f1').length} followed from birth, ${tokens.filter(t => t.set === 'dec').length} December, ${tokens.filter(t => t.set === 'nov').length} November)`);
  const run = await judge(tokens, now);
  doc.judging = { ...run, coingecko_calls: cgCalls, now: iso(now) };
  const lpIds = covered.map(lp => lp.id);

  // Calibration verdict
  const cal = { window: calWindow, rule: `Pass per launchpad: the D self-check finds no disagreement; no launch followed from birth is missing from the onchain list, at least ${CAL_MIN.coverage} are conclusively in it and none has another label; day-one survival of the December sample (found, unfound left out) against the launches followed from birth, both judged now with the same code, Fisher exact p >= 0.05 with at least ${CAL_MIN.day_one} in each; CoinGecko gives our label to at least 90% of the December launch pools it lists. Overall: every launchpad passes and the pooled day-one test has p >= 0.05.`, coverage, pass: false, fit_for_page: {}, reasons: [] };
  if (calWindow && dec) {
    const decT = tokens.filter(t => t.set === 'dec'), f1T = tokens.filter(t => t.set === 'f1');
    cal.december_sample = summarise(decT, lpIds, now, [1]);
    cal.followed_from_birth = summarise(f1T, lpIds, now, [1]);
    // The page's own figure for the same launches (snapshot D), for reference: agreement with today's judgement.
    const agree = f1T.filter(t => t.judged && t.t <= now - DAY && (t.snapD === null || t.snapD - t.t > DAY) === lasted(t, 1)).length;
    cal.followed_from_birth.day_one_agrees_with_snapshot = { agree, of: f1T.filter(t => t.judged && t.t <= now - DAY).length };
    cal.day_one = {}; cal.found_share = {};
    for (const id of [...lpIds, 'all']) {
      const a = cal.december_sample[id]?.lasted[1]?.unfound_left_out, b = cal.followed_from_birth[id]?.lasted[1]?.unfound_left_out;
      if (!a || !b) continue;
      cal.day_one[id] = { december_sample: { k: a.k, n: a.n, pct: a.pct }, followed_from_birth: { k: b.k, n: b.n, pct: b.pct }, fisher_p: fisher(a.k, a.n - a.k, b.k, b.n - b.k) };
    }
    const novS = summarise(tokens.filter(t => t.set === 'nov'), lpIds, now, [1]);
    for (const id of [...lpIds, 'all']) {
      const d = cal.december_sample[id], n = novS[id], f = cal.followed_from_birth[id];
      if (!d) continue;
      cal.found_share[id] = { december_sample: d.found_share, followed_from_birth: f?.found_share ?? null, november_sample: n?.found_share ?? null, fisher_p_november_vs_december: n && d.found_share.n && n.found_share.n ? fisher(n.found, n.found_share.n - n.found, d.found, d.found_share.n - d.found) : null };
    }
    cal.found_share_note = 'Launches followed from birth were found by CoinGecko by construction (megafilter listed them), so their found share is about 100% and is not a test. December against November tells whether CoinGecko still finds old launches by address; if November is lower, read the 30-day figures between the two bounds.';
    const selfOk = run.self_check.checked > 0 && run.self_check.disagree === 0 && run.self_check.rules_match === true;
    if (!selfOk) cal.reasons.push(`D self-check: ${run.self_check.error || `${run.self_check.disagree} of ${run.self_check.checked} disagree, RULES ${run.self_check.rules_match ? 'match' : 'differ'}`}`);
    for (const id of lpIds) {
      const why = [];
      const c = coverage?.launchpads?.[id];
      if (!c || !c.checked) why.push('no launch followed from birth checked for coverage');
      else { if (c.missing) why.push(`${c.missing} of ${c.checked} followed launches missing from the onchain list`); if (c.label_mismatch) why.push(`${c.label_mismatch} with another launchpad label`); if (c.in_list === 0) why.push('none conclusively in the list'); }
      const d1 = cal.day_one[id];
      if (c && c.in_list < CAL_MIN.coverage) why.push(`only ${c.in_list} followed launches conclusively in the list (at least ${CAL_MIN.coverage} needed)`);
      if (!d1 || d1.december_sample.n < CAL_MIN.day_one || d1.followed_from_birth.n < CAL_MIN.day_one) why.push(`too few for a day-one comparison (December sample ${d1?.december_sample.n ?? 0}, followed ${d1?.followed_from_birth.n ?? 0}; at least ${CAL_MIN.day_one} each)`);
      else if (d1.fisher_p < 0.05) why.push(`day-one survival differs (December sample ${d1.december_sample.k}/${d1.december_sample.n}, followed ${d1.followed_from_birth.k}/${d1.followed_from_birth.n}, Fisher p ${d1.fisher_p})`);
      const lc = cal.december_sample[id]?.label_check;
      if (lc && lc.with_cg_dex >= 10 && lc.same_as_ours < 0.9 * lc.with_cg_dex) why.push(`labels: CoinGecko gives our label to ${lc.same_as_ours} of ${lc.with_cg_dex} December launch pools`);
      cal.fit_for_page[id] = selfOk && why.length === 0;
      if (why.length) cal.reasons.push(`${id}: ${why.join('; ')}`);
    }
    if (cal.day_one.all && cal.day_one.all.fisher_p !== null && cal.day_one.all.fisher_p < 0.05) cal.reasons.push(`all launchpads pooled: day-one survival differs (Fisher p ${cal.day_one.all.fisher_p})`);
    cal.pass = selfOk && lpIds.every(id => cal.fit_for_page[id]) && !(cal.day_one.all?.fisher_p < 0.05);
  } else cal.reasons.push(CALIBRATE ? 'no calibration: no December hours followed from birth could be listed or judged' : 'calibration switched off (--no-calibration)');
  doc.calibration = cal;
  say('Calibration (December, before November):');
  for (const [id, d] of Object.entries(cal.day_one || {})) say(`  day one ${id}: December sample ${d.december_sample.k}/${d.december_sample.n} (${d.december_sample.pct ?? '-'}%), followed from birth ${d.followed_from_birth.k}/${d.followed_from_birth.n} (${d.followed_from_birth.pct ?? '-'}%), Fisher p ${d.fisher_p ?? '-'}`);
  for (const [id, f] of Object.entries(cal.found_share || {})) say(`  found by address ${id}: December ${f.december_sample.k}/${f.december_sample.n}, November ${f.november_sample?.k ?? '-'}/${f.november_sample?.n ?? '-'} (Fisher p ${f.fisher_p_november_vs_december ?? '-'}), followed from birth ${f.followed_from_birth?.k ?? '-'}/${f.followed_from_birth?.n ?? '-'}`);
  say(`  ${cal.pass ? 'PASS: fit for the page' : 'FAIL: the November figures are written but NOT fit for the page'}${cal.reasons.length ? ` (${cal.reasons.join(' | ')})` : ''}`);

  // November results
  const novT = tokens.filter(t => t.set === 'nov');
  doc.results = { november: summarise(novT, lpIds, now, [1, 7, 30]), fit_for_page: cal.fit_for_page, figures_cover: test.figures_cover };
  for (const id of lpIds) Object.assign(doc.results.november[id], { listed: nov.launchpads[id]?.listed ?? null, estimated_period_total: nov.launchpads[id]?.estimated_period_total ?? null });
  const w = Object.fromEntries(lpIds.map(id => [id, nov.launchpads[id]?.estimated_period_total || 0])), wsum = Object.values(w).reduce((a, b) => a + b, 0);
  if (lpIds.length > 1 && wsum) {
    const est = lpIds.reduce((s, id) => s + (w[id] / wsum) * ((doc.results.november[id].lasted[30].unfound_left_out.pct ?? 0) / 100), 0);
    doc.results.november.all.lasted_30_weighted_by_launches = { pct_unfound_left_out: +(100 * est).toFixed(2), weights: w, note: 'Point estimate only, no interval: each launchpad\'s 30-day share (unfound left out) weighted by its estimated launches in the week.' };
  }
  say('November results (lasted 1, 7 and 30 days; unfound left out / unfound counted as dead):');
  for (const id of [...lpIds, 'all']) {
    const r = doc.results.november[id];
    const f = d => { const a = r.lasted[d].unfound_left_out, b = r.lasted[d].unfound_as_dead; return `${a.k}/${a.n} ${a.pct ?? '-'}% [${a.ci95?.map(x => (100 * x).toFixed(1)).join('-') ?? '-'}] / ${b.k}/${b.n} ${b.pct ?? '-'}%`; };
    say(`  ${id}: sampled ${r.sampled}, found ${r.found} (${r.found_inactive_only} only with include_inactive_source), unfound ${r.unfound}, other dex ${r.other_dex}; 1 day ${f(1)}; 7 days ${f(7)}; 30 days ${f(30)}${id !== 'all' ? (cal.fit_for_page[id] ? '' : '  (not fit for the page)') : ''}`);
  }
  doc.tokens = tokenOut();
  doc.budget = { ...doc.budget, keyed_rpc: keyedRpc ? { ...doc.budget.keyed_rpc, credits_estimated: keyedRpc.st.credits, calls: keyedRpc.st.calls } : null, public_rpc: { ...doc.budget.public_rpc, calls: publicRpc.st.calls }, coingecko_calls: cgCalls };
  doc.status = 'complete';
  doc.minutes = +((Date.now() - T0) / MIN).toFixed(1);
  writeOut(doc);
  say(`Wrote ${OUT}: ${tokens.length} tokens, ${cgCalls} CoinGecko calls, public RPC ${publicRpc.st.calls} calls${keyedRpc ? `, keyed RPC about ${keyedRpc.st.credits} credits` : ''}, ${doc.minutes} min.`);
}

main().catch(e => { console.error('\nFAILED: ' + redact(e?.stack || e?.message)); process.exit(1); });
