#!/usr/bin/env node
// One-off test before the survivors census is built (docs/PLAN.md, item 0c: "Census scope" and "atomiquest's answers",
// 4 Dec). Read-only: about 180 CoinGecko calls, never more than CAP (200), no Solana RPC call, nothing on the page.
// Writes data/census-test.json, a one-off result kept in the repo like data/coverage.json and data/deadpool-test.json.
//
// The census would count every Pump.fun launch since 1 Nov that passes rule B today, found from the survivors' side:
// CoinGecko's megafilter paged for the Pump.fun and PumpSwap pools created since 1 Nov with a 24-hour volume floor,
// then each token judged as scripts/fetch-snapshot.mjs judges. This probe measures what that method rests on and
// was not known on 4 Dec, and reports four gates. It decides nothing else: atomiquest and the coder read the file.
//
//   gate 1  the floor filters: megafilter's h24_volume_usd_min removes pools under it (and leaves none under it)
//   gate 2  deep pages answer, or slicing holds: the two lists the census pages can be read to their end, or cut
//           into pool-age slices that neither overlap nor leak
//   gate 3  no unexplained miss among Jupiter's 25 (docs/research/jupiter-check-4-dec.txt; evidence only, never a
//           source on the page): each one that is a Pump.fun launch and still passes rule B on CoinGecko's figures
//           is listed by megafilter through one of its Pump.fun or PumpSwap pools
//   gate 4  no top PumpSwap pool missing: every pool created since 1 Nov among PumpSwap's 200 busiest (the dex's own
//           top-pools list) is in megafilter's list
//
// Steps, in the order they run (budget in calls; the order protects the gates if the cap bites):
//   dexes         the Solana dex ids (2 to 3)
//   main_pools    pools/multi on up to 200 main pools SHED knows that are not launch pools: CoinGecko's dex id for
//                 the pools launches move to (4)
//   jupiter       tokens/multi on the 25, then one narrow megafilter window for each (1 + 25)
//   derived       pools/multi on addresses derived from mints with no call: the Pump.fun curve (the launch pool) and
//                 the canonical PumpSwap pool; says whether CoinGecko still serves old curve pools by address (2)
//   filter        megafilter page 1 with and without the floor, both sorts, two dexes at once (4)
//   top_pumpswap  PumpSwap's top 200 pools by volume against megafilter's first 10 pages by volume (19, plus up to 3)
//   sizes         the last non-empty page of each list, by doubling then halving; the slicing check (up to 104)
//   october       the pool lists of 20 launches from 25 to 31 Oct that lasted a day, plus one tokens/multi (21)
//
//   node scripts/census-probe.mjs                     the real run (COINGECKO_API_KEY in the environment or .env)
//   node scripts/census-probe.mjs --base http://127.0.0.1:8787/api/v3 --out /tmp/x.json
//                                                     offline test against a local stub: loopback only, --out required,
//                                                     the key read from the environment only (never .env)
// Options: --cap 200 (never above 200)  --out data/census-test.json  --max-minutes 10
// The key is never printed, logged or written: every error text passes through redact(), and the output is checked
// for the key before it is written. The pacing and retry are the main script's (GAP_MS, cgRaw), copied because
// scripts/fetch-snapshot.mjs runs main() when imported.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readSnapshotFile } from '../lib/snapshot-format.js';

const HOUR = 3600e3, DAY = 24 * HOUR;
export const SINCE = Date.parse('2026-11-01T00:00:00Z'); // the census counts launches from here
export const BAR = 5000;          // rule B's two bars (RULES.alive_reserve_usd, RULES.volume_24h_usd)
export const CENSUS_FLOOR = 2500; // the census's megafilter floor: rule B's volume is the token's, megafilter's a pool's
export const UNKNOWN_BELOW = 10;  // RULES.liquidity_unknown_below_usd: under it SHED reads Solana (not done here)
export const PAGE = 20;           // megafilter and top pools by dex return up to 20 pools a page (CoinGecko docs)
const HARD_CAP = 200;
const MAX_PAGE = 2048;            // the doubling stops here (40,960 pools)
const SLACK_H = 0.0003;           // a second of slack on pool ages, as megaPage in scripts/fetch-snapshot.mjs
const NARROW_H = 0.01;            // half-width of a narrow megafilter window round one pool's creation: 36 seconds
const JUP_MIN_FOUND = 5;          // gate 3 says "pass" only when at least this many of the 25 could be looked for
const GAP_MS = 150;               // the main script's pacing: about 400 calls a minute, under the plan's 500

// ---------------------------------------------------------------------------------------------
// Addresses derived from a mint with no call (checked offline on 4 Dec against data/registry.json and
// data/snapshot.json: the curve for 722 of 722 Pump.fun launches, the PumpSwap pool for 9 of 9 that moved).
// ---------------------------------------------------------------------------------------------
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const isKey = a => typeof a === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
export function b58decode(s) {
  let n = 0n;
  for (const ch of s) { const i = B58.indexOf(ch); if (i < 0) throw new Error('not base58'); n = n * 58n + BigInt(i); }
  const out = [];
  while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') out.push(0); else break; }
  const b = Buffer.from(out.reverse());
  if (b.length > 32) throw new Error('not a 32-byte key');
  return Buffer.concat([Buffer.alloc(32 - b.length), b]);
}
export function b58encode(buf) {
  let x = BigInt('0x' + (Buffer.from(buf).toString('hex') || '0')), s = '';
  while (x > 0n) { s = B58[Number(x % 58n)] + s; x /= 58n; }
  for (const b of buf) { if (b === 0) s = '1' + s; else break; }
  return s;
}
const P25519 = 2n ** 255n - 19n;
const mod = a => ((a % P25519) + P25519) % P25519;
const powMod = (b, e) => { let r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = mod(r * b); b = mod(b * b); e >>= 1n; } return r; };
const ED_D = mod(-121665n * powMod(121666n, P25519 - 2n));
// True when 32 bytes are a point on ed25519. A program-derived address is the first hash that is not.
function onCurve(bytes) {
  const b = Buffer.from(bytes), sign = b[31] >> 7; b[31] &= 0x7f;
  let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(b[i]);
  if (y >= P25519) return false;
  const y2 = mod(y * y), x2 = mod(mod(y2 - 1n) * powMod(mod(ED_D * y2 + 1n), P25519 - 2n));
  if (x2 === 0n) return sign === 0;
  return powMod(x2, (P25519 - 1n) / 2n) === 1n;
}
export function pda(seeds, program) {
  const pid = b58decode(program);
  for (let bump = 255; bump >= 0; bump--) {
    const h = createHash('sha256').update(Buffer.concat([...seeds, Buffer.from([bump]), pid, Buffer.from('ProgramDerivedAddress')])).digest();
    if (!onCurve(h)) return b58encode(h);
  }
  return null;
}
const PUMP_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', PUMPSWAP_PROGRAM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const WSOL = 'So11111111111111111111111111111111111111112';
// A Pump.fun launch's bonding curve, which CoinGecko lists as its launch pool.
export const curveOf = mint => pda([Buffer.from('bonding-curve'), b58decode(mint)], PUMP_PROGRAM);
// The PumpSwap pool a Pump.fun launch moves to: pool 0 of the launch's own pool authority, against wrapped SOL.
export function pumpSwapPoolOf(mint) {
  const m = b58decode(mint), creator = pda([Buffer.from('pool-authority'), m], PUMP_PROGRAM);
  return pda([Buffer.from('pool'), Buffer.from([0, 0]), b58decode(creator), m, b58decode(WSOL)], PUMPSWAP_PROGRAM);
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const addr = id => String(id || '').replace(/^solana_/, '');
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const num = v => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) ? n : NaN; };
const round = v => (Number.isFinite(v) ? Math.round(v) : null);
const tally = (rows, key) => rows.reduce((m, r) => { const k = String(key(r)); m[k] = (m[k] || 0) + 1; return m; }, {});
const CANT = "can't tell";
// One pool as megafilter, pools/multi, top pools by dex, a token's pool list and tokens/multi's included pools give it.
const poolRow = p => ({
  address: p?.attributes?.address ?? null, dex: p?.relationships?.dex?.data?.id ?? null,
  created: Date.parse(p?.attributes?.pool_created_at), v24: num(p?.attributes?.volume_usd?.h24), reserve: num(p?.attributes?.reserve_in_usd),
  base: addr(p?.relationships?.base_token?.data?.id), quote: addr(p?.relationships?.quote_token?.data?.id),
  launchpad_details: p?.attributes?.launchpad_details ?? null,
});
const ageBand = (created, now) => { const d = (now - created) / DAY; return !Number.isFinite(d) ? 'no creation time' : d < 1 ? 'under 1 day' : d < 7 ? '1 to 7 days' : d < 14 ? '7 to 14 days' : 'over 14 days'; };

function readEnvFile() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}

class Stop extends Error {}       // the call cap or the time limit: nothing more is asked, the file is written
class StepStop extends Error {}   // this step's own budget: the next step still runs

// ---------------------------------------------------------------------------------------------
// The gates. Pure functions of the step results, so the offline test can drive each one both ways.
// ---------------------------------------------------------------------------------------------
export function judgeGates(steps) {
  const g = {};
  // gate 1
  {
    const f = steps.filter || {}, fs = steps.floor_rows || { rows: 0, under: 0, no_figure: 0 };
    const a = f.plain, b = f.floor;
    let result = CANT, why;
    if (!a || !b || a.status !== 200 || b.status !== 200) why = 'the page with the floor or the page without it was not read';
    else if (!b.rows) why = 'the page with the floor came back empty';
    else {
      const share = fs.rows ? fs.under / fs.rows : 0;
      const removed = a.under_floor > 0 && b.under_floor === 0 && !f.same_rows;
      if (share > 0.01) { result = 'fail'; why = `${fs.under} of ${fs.rows} rows returned with a floor were under it`; }
      else if (a.under_floor > 0 && f.same_rows) { result = 'fail'; why = `the floor changed nothing: the same ${b.rows} rows, ${a.under_floor} of them under $${BAR}`; }
      else if (fs.under === 0 && removed) { result = 'pass'; why = `without the floor ${a.under_floor} of ${a.rows} newest PumpSwap pools were under $${BAR}; with it 0 of ${b.rows}, and 0 of the ${fs.rows} rows every floored call returned were under their floor`; }
      else why = fs.under ? `${fs.under} of ${fs.rows} rows returned with a floor were under it (1% or less: movement between the filter and the figure?)` : `no pool under $${BAR} on the page without the floor, so the floor had nothing to remove there`;
    }
    g.floor_filters = { result, evidence: why, rule: `pass: the floored page has rows, none under $${BAR}, the unfloored page had some, and no row of any floored call is under its floor. fail: over 1% of floored rows under their floor, or the floor changes nothing. Else ${CANT}.` };
  }
  // gate 2
  {
    const s = steps.sizes || {}, crit = [s.pump_fun_5000, s.pumpswap_5000];
    const state = x => (!x ? 'not run' : x.refused_pages?.length ? 'refused' : x.stopped ? 'not finished' : !x.last_page ? 'empty' : x.exact && x.last_page_rows < PAGE ? 'ends' : 'unclear');
    const st = crit.map(state);
    const deep = st.every(x => x === 'ends') ? 'pass' : st.some(x => x === 'refused') ? 'fail' : CANT;
    const sl = s.slicing?.result || CANT;
    const result = deep === 'pass' || sl === 'pass' ? 'pass' : deep === 'fail' || sl === 'fail' ? 'fail' : CANT;
    const say = (name, x) => (!x ? `${name}: not run` : `${name}: ${state(x)}, last page with pools ${x.last_page || 'none'}${x.last_page ? ` (${x.last_page_rows} pools on it)` : ''}${x.refused_pages?.length ? `, page ${x.refused_pages[0]} refused (HTTP ${x.refused_status})` : ''}${x.stopped ? `, stopped: ${x.stopped}` : ''}`);
    g.deep_pages_or_slicing = {
      result, deep_pages: deep, slicing: sl,
      evidence: `${say('Pump.fun at $' + BAR, crit[0])}; ${say('PumpSwap at $' + BAR, crit[1])}; deepest page answered with pools ${s.deepest_page_answered ?? 'none'}; slicing: ${sl}${s.slicing?.evidence ? ' (' + s.slicing.evidence + ')' : ''}`,
      rule: `deep pages pass: both lists end on a short page (under ${PAGE} pools) with no page refused; fail: a page was refused. slicing: see steps.sizes.slicing.rule. Gate: pass if either passes; else fail if either fails; else ${CANT}.`,
    };
  }
  // gate 3
  {
    const j = steps.jupiter || {}, t = Array.isArray(j.tokens) ? j.tokens : [];
    const n = v => t.filter(x => x.verdict === v).length;
    const found = n('found'), missed = t.filter(x => x.verdict === 'missed'), cant = n(CANT);
    let result = CANT, why = `${found} found, ${missed.length} missed, ${n('outside the cut')} outside the cut, ${n('under the bar now')} under a bar now, ${cant} ${CANT}, of ${t.length}`;
    if (!t.length) why = 'the 25 were not read';
    else if (missed.length) { result = 'fail'; why += `; missed: ${missed.slice(0, 5).map(x => `${x.mint.slice(0, 6)} (${x.why})`).join('; ')}`; }
    else if (cant) why += '; a token that could not be looked for leaves the gate open';
    else if (found < JUP_MIN_FOUND) why += `; fewer than ${JUP_MIN_FOUND} could be looked for, too few to call it`;
    else result = 'pass';
    g.jupiter_25 = { result, evidence: why, rule: `Looked for: a Pump.fun launch since 1 Nov (CoinGecko lists its curve as a pump-fun pool) that passes rule B on CoinGecko's figures now, or holds under $${UNKNOWN_BELOW} by CoinGecko with the volume (the census would read Solana). found: megafilter lists one of its Pump.fun or PumpSwap pools in a ${Math.round(NARROW_H * 2 * 3600)}-second window round its creation, with the $${CENSUS_FLOOR} floor. Explained: not a Pump.fun launch (outside the cut), or under a bar now (figures recorded). missed: anything else, CoinGecko not knowing the token included. pass: no miss, none ${CANT}, at least ${JUP_MIN_FOUND} found. fail: any miss.` };
  }
  // gate 4
  {
    const p = steps.top_pumpswap || {};
    let result = CANT, why;
    if (!p.compared) why = p.stopped ? `not finished: ${p.stopped}` : 'the two lists were not both read';
    else if (p.confirmed_missing > 0) { result = 'fail'; why = `${p.confirmed_missing} of the ${p.top_since} top PumpSwap pools created since 1 Nov with $${BAR} or more traded are not in megafilter, neither in its first ${p.megafilter_pages} pages by volume nor in a window round their creation: ${(p.missing || []).filter(x => x.outcome === 'missing').slice(0, 4).map(x => x.address.slice(0, 6)).join(', ')}`; }
    else if (!p.top_since) why = `none of PumpSwap's top ${p.top_rows} pools by volume was created since 1 Nov, so there was nothing to look for`;
    else if (p.unresolved > 0) why = `${p.unresolved} of the ${p.top_since} not in megafilter's first pages could not be looked up (${p.in_megafilter} were there)`;
    else { result = 'pass'; why = `all ${p.top_since} pools created since 1 Nov among PumpSwap's top ${p.top_rows} by volume are in megafilter (${p.in_megafilter} in its first ${p.megafilter_pages} pages by volume, ${p.found_in_window} found in a window round their creation); ${p.top_since_over_7_days} of them are over 7 days old`; }
    g.top_pumpswap = { result, evidence: why, rule: `Every pool created since 1 Nov with $${BAR} or more traded among the dex's own top pools by volume must be in megafilter's list (PumpSwap, same floor, same age limit). One not in megafilter's first pages by volume is looked for in a narrow window round its creation with the $${CENSUS_FLOOR} floor (ranks move between two calls). fail: one is in neither. ${CANT}: none to look for, or one not looked up.` };
  }
  const four = [g.floor_filters, g.deep_pages_or_slicing, g.jupiter_25, g.top_pumpswap];
  g.all_pass = four.every(x => x.result === 'pass');
  g.about = `Four gates, each pass, fail or ${CANT}. all_pass is true only when all four pass. The probe decides nothing beyond this.`;
  return g;
}

// Checks the build needs that are not among the four gates. Same three answers; they never change all_pass.
export function judgeAlso(steps) {
  const a = {};
  const d = steps.derived || {};
  if (d.curves_known_asked) {
    const share = d.curves_known_as_pump_fun / d.curves_known_asked, timeOk = d.curves_known_time_match === d.curves_known_as_pump_fun;
    a.curve_identity = { result: share >= 0.95 && timeOk ? 'pass' : share < 0.8 ? 'fail' : CANT, evidence: `CoinGecko returned a pump-fun pool at the derived curve address for ${d.curves_known_as_pump_fun} of ${d.curves_known_asked} Pump.fun launches SHED knows (${d.curves_october_as_pump_fun} of ${d.curves_october_asked} from 25 to 31 Oct), its creation time within 2 seconds of the known one for ${d.curves_known_time_match}` };
  } else a.curve_identity = { result: CANT, evidence: 'the derived curve addresses were not read' };
  a.pumpswap_pool_derivation = d.pumpswap_known_asked
    ? { result: d.pumpswap_known_match_offline === d.pumpswap_known_asked && d.pumpswap_known_as_pumpswap === d.pumpswap_known_asked ? 'pass' : CANT, evidence: `the derived PumpSwap pool is the main pool SHED knows for ${d.pumpswap_known_match_offline} of ${d.pumpswap_known_asked} Pump.fun launches that moved; CoinGecko lists ${d.pumpswap_known_as_pumpswap} of them as pumpswap pools` }
    : { result: CANT, evidence: 'no Pump.fun launch that moved was read' };
  const ar = steps.age_rows || { rows: 0, outside: 0 };
  a.age_filter = { result: !ar.rows ? CANT : ar.outside === 0 ? 'pass' : ar.outside / ar.rows > 0.01 ? 'fail' : CANT, evidence: `${ar.outside} of ${ar.rows} megafilter rows asked for with an age limit were created outside it (5 seconds allowed)` };
  const o = steps.october || {};
  a.october_launch_pool_listed = o.asked ? { result: 'recorded', evidence: `the token's pool list still holds the launch pool for ${o.launch_pool_listed} of ${o.answered} launches from 25 to 31 Oct that lasted a day (${Object.entries(o.by_launchpad || {}).map(([k, v]) => `${k} ${v.listed}/${v.answered}`).join(', ')}); needed only if the other four launchpads are added` } : { result: CANT, evidence: 'not read' };
  return a;
}

// ---------------------------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------------------------
async function main() {
  const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
    return acc;
  }, []));
  const CAP = Math.max(1, Math.min(HARD_CAP, Number.isFinite(+args.cap) && +args.cap > 0 ? Math.floor(+args.cap) : HARD_CAP));
  const MAX_MINUTES = Math.min(14, +(args['max-minutes'] ?? 10) || 10);
  const STUB = args.base && args.base !== 'true' ? args.base : null;
  if (STUB) {
    let host = ''; try { host = new URL(STUB).hostname; } catch { /* refused below */ }
    if (host !== '127.0.0.1' && host !== 'localhost') { console.error('--base is for the offline test only: a stub on 127.0.0.1 or localhost.'); process.exit(1); }
    if (!args.out || args.out === 'true') { console.error('--base needs --out: a test run never writes data/census-test.json.'); process.exit(1); }
  }
  const BASE = STUB || 'https://pro-api.coingecko.com/api/v3';
  const OUT = args.out && args.out !== 'true' ? args.out : 'data/census-test.json';
  // Against a stub the key comes from the environment only, so a real key in .env never leaves for a local port.
  const KEY = STUB ? (process.env.COINGECKO_API_KEY || '') : (process.env.COINGECKO_API_KEY || readEnvFile().COINGECKO_API_KEY || '');
  if (!KEY) { console.error('Missing COINGECKO_API_KEY. Copy .env.example to .env and add your key.'); process.exit(1); }
  const redact = s => { let t = String(s ?? ''); if (KEY.length >= 6) t = t.split(KEY).join('[redacted]'); return t.replace(/https?:\/\/\S+/g, '[url]'); };

  const T0 = Date.now(), DEADLINE = T0 + MAX_MINUTES * 60e3;
  let calls = 0, lastCall = 0, retries = 0, failed = 0, refusedInARow = 0;
  const requests = [], byStep = {};
  const steps = { floor_rows: { rows: 0, under: 0, no_figure: 0 }, age_rows: { rows: 0, outside: 0 } };
  let step = null; // the step running: { name, budget, used }

  // One CoinGecko call, the main script's cgRaw: GAP_MS apart, up to 4 tries on a network error, a 429 or a 5xx, one
  // second, then two, then four between tries. Every try counts toward the cap and the step's budget; a first try
  // with none left stops the step or the run, a later one just ends the tries. Returns { status, body, error };
  // status 0 = no reply. shown: the path as logged (address lists left out). A 30-second timeout is added here.
  async function cg(path, params = {}, shown = path, note = {}) {
    const url = `${BASE}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
    let last = { status: 0, body: null, error: 'not sent' };
    for (let attempt = 0; attempt < 4; attempt++) {
      const over = calls >= CAP ? new Stop(`call cap of ${CAP} reached`) : Date.now() > DEADLINE ? new Stop(`time limit of ${MAX_MINUTES} minutes reached`)
        : step && step.used >= step.budget ? new StepStop(`step budget of ${step.budget} calls reached`) : null;
      if (over && attempt === 0) throw over;
      if (over) break; // no call left for another try: the reply it has stands, as a call that failed
      const wait = lastCall + GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall = Date.now(); calls++; if (attempt) retries++;
      if (step) { step.used++; byStep[step.name] = (byStep[step.name] || 0) + 1; }
      try {
        const res = await fetch(url, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
        const text = await res.text();
        let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
        last = { status: res.status, body: res.ok ? body : null, error: res.ok ? (body === null ? 'reply was not JSON' : null) : redact(text.slice(0, 200)) };
        refusedInARow = res.status === 401 || res.status === 403 ? refusedInARow + 1 : 0;
        if (res.status !== 429 && res.status < 500) break;
      } catch (e) { last = { status: 0, body: null, error: redact(e?.name === 'TimeoutError' ? 'timeout' : e?.message || 'network error').slice(0, 120) }; }
      if (attempt < 3) await sleep(STUB ? 20 : 1000 * 2 ** attempt);
    }
    if (last.status !== 200) failed++;
    const record = () => requests.push({ step: step?.name ?? null, endpoint: shown, params, status: last.status, rows: Array.isArray(last.body?.data) ? last.body.data.length : null, ...note, ...(last.error ? { error: last.error } : {}) });
    record();
    // The key or the plan refused five times running: asking on would only spend calls.
    if (refusedInARow >= 5) throw new Stop(`CoinGecko refused the key or the plan ${refusedInARow} times in a row (HTTP ${last.status})`);
    return last;
  }

  // One megafilter page. q: { dexes (comma-separated ids, or null for every Solana dex), floor (USD or null), sort,
  // from, to (pool creation bounds in ms; from defaults to 1 Nov, to to none), page }. Ages are hours before the call.
  // Counts, for gate 1 and the age check, every row returned under its floor or outside its age limit.
  async function mega(q) {
    const at = Date.now(), from = q.from === null ? null : (q.from ?? SINCE), to = q.to ?? null;
    const params = { networks: 'solana', ...(q.dexes ? { dexes: q.dexes } : {}), sort: q.sort || 'pool_created_at_desc',
      ...(to !== null ? { pool_created_hour_min: Math.max(0, (at - to) / HOUR - SLACK_H).toFixed(5) } : {}),
      ...(from !== null ? { pool_created_hour_max: ((at - from) / HOUR + SLACK_H).toFixed(5) } : {}),
      ...(q.floor ? { h24_volume_usd_min: q.floor } : {}), page: q.page || 1 };
    const r = await cg('/onchain/pools/megafilter', params, '/onchain/pools/megafilter');
    const rows = (Array.isArray(r.body?.data) ? r.body.data : []).map(poolRow);
    if (r.status === 200 && q.floor) { steps.floor_rows.rows += rows.length; steps.floor_rows.under += rows.filter(x => x.v24 < q.floor).length; steps.floor_rows.no_figure += rows.filter(x => !Number.isFinite(x.v24)).length; }
    if (r.status === 200 && (from !== null || to !== null)) { steps.age_rows.rows += rows.length; steps.age_rows.outside += rows.filter(x => !Number.isFinite(x.created) || (from !== null && x.created < from - 5000) || (to !== null && x.created > to + 5000)).length; }
    return { status: r.status, error: r.error, rows, at };
  }
  const pageFacts = (r, floor) => ({ status: r.status, rows: r.rows.length, under_floor: r.rows.filter(x => x.v24 < (floor ?? BAR)).length,
    newest: iso(Math.max(...r.rows.map(x => x.created).filter(Number.isFinite), -Infinity)), oldest: iso(Math.min(...r.rows.map(x => x.created).filter(Number.isFinite), Infinity)),
    dexes: tally(r.rows, x => x.dex), ...(r.error ? { error: r.error } : {}) });
  // Is this pool in megafilter's list? One page of a narrow window round its creation, on its own dex.
  async function findPool(pool, floor) {
    if (!pool?.address || !pool.dex || !Number.isFinite(pool.created)) return { outcome: CANT, why: 'no dex or creation time for the pool' };
    const r = await mega({ dexes: pool.dex, floor, from: pool.created - NARROW_H * HOUR, to: pool.created + NARROW_H * HOUR, page: 1 });
    if (r.status !== 200) return { outcome: CANT, why: `megafilter did not answer (HTTP ${r.status})` };
    const hit = r.rows.find(x => x.address === pool.address);
    if (hit) return { outcome: 'listed', rows: r.rows.length, v24: round(hit.v24), reserve: round(hit.reserve) };
    if (r.rows.length >= PAGE) return { outcome: CANT, why: 'the window held a full page without it', rows: r.rows.length };
    return { outcome: 'not listed', rows: r.rows.length };
  }
  // The last page of a megafilter list that has pools: pages 1, 2, 4, 8 ... until one is empty, short or refused,
  // then halving. exact: until the page is known; otherwise until it is known within a quarter. A page under PAGE
  // pools ends the list. seed: pages already read (page -> rows). Never more than maxCalls calls.
  async function lastPage(q, { exact, maxCalls, seed = new Map() }, res = {}) {
    Object.assign(res, { dexes: q.dexes || 'every Solana dex', floor: q.floor, sort: q.sort || 'pool_created_at_desc', exact_wanted: !!exact, calls: 0, probes: [], refused_pages: [], refused_status: null, stopped: null });
    const seen = new Map();
    const probe = async p => {
      if (seen.has(p)) return seen.get(p);
      let r;
      if (seed.has(p)) r = { status: 200, rows: seed.get(p), error: null };
      else { if (res.calls >= maxCalls) throw new StepStop('search budget'); res.calls++; r = await mega({ ...q, page: p }); }
      const c = r.rows.map(x => x.created).filter(Number.isFinite);
      const o = { page: p, status: r.status, rows: r.rows.length, newest: c.length ? iso(Math.max(...c)) : null, oldest: c.length ? iso(Math.min(...c)) : null, ...(r.error ? { error: r.error } : {}) };
      seen.set(p, o); res.probes.push(o); return o;
    };
    const tol = lo => (exact ? 1 : Math.max(1, Math.floor(lo / 4)));
    let lo = 0, hi = null;
    // One probe's meaning: 'more' (a full page), 'end' (a short page: the list ends on it), 'none' (empty or refused).
    const read = r => {
      if (r.status !== 200) {
        // A page refused: a 4xx on a page after one that held pools. A 4xx on the first page read, or a 401 or 403
        // anywhere, is the query or the key being refused, which says nothing about page depth.
        const pageRefused = r.status >= 400 && r.status < 500 && ![401, 403, 429].includes(r.status) && lo > 0;
        if (pageRefused) { res.refused_pages.push(r.page); res.refused_status = r.status; return 'none'; }
        throw new StepStop(`megafilter did not answer page ${r.page} (HTTP ${r.status})`);
      }
      return r.rows >= PAGE ? 'more' : r.rows > 0 ? 'end' : 'none';
    };
    try {
      for (let p = 1; hi === null; p *= 2) {
        const k = read(await probe(p));
        if (k === 'none') hi = p; else { lo = p; if (k === 'end') hi = p + 1; else if (p >= MAX_PAGE) { res.stopped = `still full at page ${MAX_PAGE}, the probe's own limit`; break; } }
      }
      while (hi !== null && hi - lo > tol(lo)) {
        const mid = Math.floor((lo + hi) / 2), k = read(await probe(mid));
        if (k === 'none') hi = mid; else { lo = mid; if (k === 'end') hi = mid + 1; }
      }
    } catch (e) { if (!(e instanceof StepStop)) { res.stopped = e instanceof Stop ? e.message : 'error'; throw e; } res.stopped = e.message; }
    finally {
      const low = seen.get(lo);
      res.last_page = lo; res.first_page_without = hi; res.exact = hi !== null && hi - lo === 1;
      res.last_page_rows = low ? low.rows : 0;
      res.pools_at_least = lo ? (lo - 1) * PAGE + res.last_page_rows : 0;
      res.pools_at_most = hi !== null ? (res.exact ? res.pools_at_least : (hi - 1) * PAGE) : null;
      res.oldest_on_last_page = low?.oldest ?? null;
      res.probes.sort((a, b) => a.page - b.page);
    }
    return res;
  }
  // Runs one step under its own budget. The step fills `into` as it goes, so a stop keeps what it had.
  async function runStep(name, budget, fn) {
    const into = steps[name] = { budget, calls: 0, stopped: null };
    step = { name, budget, used: 0 };
    const t = Date.now();
    try { await fn(into); }
    catch (e) {
      if (e instanceof Stop) { into.stopped = e.message; into.calls = step.used; into.seconds = +((Date.now() - t) / 1000).toFixed(1); step = null; throw e; }
      into.stopped = e instanceof StepStop ? e.message : `error: ${redact(e?.message || e).slice(0, 160)}`;
    }
    into.calls = step.used; into.seconds = +((Date.now() - t) / 1000).toFixed(1); step = null;
    console.log(`Step ${name}: ${into.calls} calls${into.stopped ? `, stopped (${into.stopped})` : ''}; ${calls} of ${CAP} so far`);
  }

  // ---- inputs, all from the repo ----
  const readJson = f => JSON.parse(readFileSync(f, 'utf8'));
  const snap = readSnapshotFile('data/snapshot.json', f => readFileSync(f, 'utf8'), { cards: 'need' }), // the main pools (p) are in its cards file
     reg = readJson('data/registry.json').tokens || {}, s30 = readJson('data/sample-30day.json');
  const JUP_FILE = 'docs/research/jupiter-check-4-dec.txt';
  const jupiter = readFileSync(JUP_FILE, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'))
    .map(l => l.split(/\s+/)).filter(p => isKey(p[0])).map(p => ({ mint: p[0], jupiter_launchpad: p.slice(2).join(' ') || null }));
  const moved = (snap.tokens || []).filter(t => reg[t.m] && isKey(t.p) && t.p !== reg[t.m].launchPool);
  const pumpMoved = moved.filter(t => t.lp === 'pump-fun');
  // up to 200 main pools: every one that is not a Meteora DBC launch's, then Meteora DBC's by 24-hour volume
  const byVol = a => [...a].sort((x, y) => (y.v24 || 0) - (x.v24 || 0) || String(x.m).localeCompare(String(y.m)));
  const mainPools = [...byVol(moved.filter(t => t.lp !== 'meteora-dbc')), ...byVol(moved.filter(t => t.lp === 'meteora-dbc'))].slice(0, 200);
  const octPump = (s30.tokens || []).filter(t => t.set === 'nov' && t.lp === 'pump-fun' && isKey(t.m) && isKey(t.pool)).sort((a, b) => String(a.m).localeCompare(String(b.m)));
  const lastedDay = t => t.D !== undefined && (t.D === null || t.D - t.L > DAY);
  const octGrads = (() => { // 20 launches from 25 to 31 Oct that lasted a day: 4 per launchpad, then whoever is left, in mint order
    const by = {}; for (const t of (s30.tokens || []).filter(t => t.set === 'nov' && lastedDay(t) && isKey(t.m) && isKey(t.pool)).sort((a, b) => String(a.m).localeCompare(String(b.m)))) (by[t.lp] ??= []).push(t);
    const first = Object.values(by).flatMap(a => a.slice(0, 4)), rest = Object.values(by).flatMap(a => a.slice(4));
    return [...first, ...rest].slice(0, 20);
  })();

  const out = {
    generated_at: new Date(T0).toISOString(),
    purpose: `${STUB ? 'A TEST against a local stub, not CoinGecko: never published. ' : ''}One-off: what the survivors census (docs/PLAN.md, item 0c) rests on, measured before it is built. Read-only. Nothing here is on the page; Jupiter's list is evidence for this test only.`,
    method: [
      'Every request is listed in requests with its endpoint, its parameters (never the key), the HTTP status and any error text (redacted). Lists of addresses are left out of the endpoint and given as a count.',
      `megafilter is asked for pools created since ${iso(SINCE)} (pool_created_hour_max, hours before each call), sorted by creation time unless a step says otherwise. A floor is h24_volume_usd_min: $${BAR} is rule B's bar, $${CENSUS_FLOOR} the floor the census would page with (rule B judges the token's volume across its pools, megafilter filters each pool's).`,
      'sizes finds the last page with pools by reading pages 1, 2, 4, 8 and so on until one is empty, short or refused, then halving. The two lists the census pages are found exactly; the others to within a quarter. megafilter gives no total, so pools_at_least and pools_at_most bound each list.',
      'Rule B here is on CoinGecko\'s figures only: the token\'s volume_usd.h24 and the reserve_in_usd of its top pool, as scripts/fetch-snapshot.mjs reads them from tokens/multi. No candle check, no read on Solana: a token CoinGecko reports under $10 with the volume is looked for like one that passes.',
      'Addresses derived from a mint with no call: the Pump.fun bonding curve (the launch pool) and the PumpSwap pool a Pump.fun launch moves to. Both were checked offline against the registry and the snapshot before this run; derived says what CoinGecko returns for them.',
      'gates holds the four gates agreed on 4 Dec; also holds checks the build needs that are not gates. Each is pass, fail or can\'t tell, with its rule.',
    ],
    settings: { cap: CAP, hard_cap: HARD_CAP, max_minutes: MAX_MINUTES, since: iso(SINCE), bar_usd: BAR, census_floor_usd: CENSUS_FLOOR, liquidity_unknown_below_usd: UNKNOWN_BELOW, page_size: PAGE, narrow_window_seconds: Math.round(NARROW_H * 2 * 3600), jupiter_min_found: JUP_MIN_FOUND, gap_ms: GAP_MS, stub: !!STUB },
    inputs: { snapshot: snap.generated_at ?? null, snapshot_tokens: (snap.tokens || []).length, main_pools_not_launch_pools: moved.length, main_pools_by_launchpad: tally(moved, t => t.lp), pump_fun_launches_that_moved: pumpMoved.length, jupiter_file: JUP_FILE, jupiter_mints: jupiter.length, jupiter_by_its_launchpad: tally(jupiter, t => t.jupiter_launchpad), october_sample: s30.generated_at ?? null, october_launches_that_lasted_a_day: octGrads.length },
  };

  let stopped = null;
  try {
    // ---- dexes ----
    let dexIds = [];
    await runStep('dexes', 3, async into => {
      const names = {}, seenPage = new Set();
      for (let page = 1; page <= 3; page++) {
        const r = await cg('/onchain/networks/solana/dexes', { page });
        if (r.status !== 200) { into.error = `HTTP ${r.status}`; break; }
        const rows = r.body?.data || [];
        rows.forEach(d => { if (typeof d?.id === 'string') names[d.id] = d.attributes?.name || ''; });
        into.pages = page;
        if (!rows.length || rows.every(d => seenPage.has(d?.id))) break; // an empty page, or one that repeats, ends the list
        rows.forEach(d => seenPage.add(d?.id));
      }
      dexIds = Object.keys(names);
      into.ids = dexIds.length; into.names = names;
      const want = ['pump-fun', 'pumpswap', 'meteora-damm-v2', 'meteora-dbc', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab'];
      into.wanted = Object.fromEntries(want.map(id => [id, dexIds.includes(id)]));
      into.raydium_ids = dexIds.filter(id => /^raydium/.test(id));
      into.meteora_ids = dexIds.filter(id => /^meteora/.test(id));
    });
    const has = id => !dexIds.length || dexIds.includes(id); // the list unread: every id is tried

    // ---- main pools: CoinGecko's dex id for the pools launches move to ----
    await runStep('main_pools', 4, async into => {
      into.asked = 0; into.returned = 0; into.by_launchpad_and_dex = {}; into.dex_ids = {}; into.launchpad_details_on = 0; into.first_launchpad_details = null;
      const lpOf = new Map(mainPools.map(t => [t.p, t.lp]));
      for (const group of chunk(mainPools.map(t => t.p), 50)) {
        into.asked += group.length;
        const r = await cg(`/onchain/networks/solana/pools/multi/${group.join(',')}`, {}, '/onchain/networks/solana/pools/multi/{addresses}', { addresses: group.length });
        if (r.status !== 200) { into.failed = (into.failed || 0) + 1; continue; }
        for (const p of (r.body?.data || []).map(poolRow)) {
          into.returned++;
          const k = `${lpOf.get(p.address) || 'unknown'} -> ${p.dex || 'no dex id'}`;
          into.by_launchpad_and_dex[k] = (into.by_launchpad_and_dex[k] || 0) + 1;
          into.dex_ids[p.dex || 'no dex id'] = (into.dex_ids[p.dex || 'no dex id'] || 0) + 1;
          if (p.launchpad_details && typeof p.launchpad_details === 'object') { into.launchpad_details_on++; into.first_launchpad_details ??= { dex: p.dex, keys: Object.keys(p.launchpad_details) }; }
        }
      }
    });

    // ---- Jupiter's 25, first half: rule B on CoinGecko's figures now ----
    const jup = new Map(jupiter.map(t => [t.mint, { ...t }]));
    await runStep('jupiter', 26, async into => {
      into.tokens = [...jup.values()]; into.asked = jupiter.length; into.returned = 0;
      for (const group of chunk(jupiter.map(t => t.mint), 50)) {
        const r = await cg(`/onchain/networks/solana/tokens/multi/${group.join(',')}`, { include: 'top_pools' }, '/onchain/networks/solana/tokens/multi/{addresses}', { addresses: group.length });
        into.tokens_multi_status = r.status;
        if (r.status !== 200) { for (const m of group) jup.get(m).read = 'failed'; continue; }
        const pools = new Map((r.body?.included || []).filter(x => x.type === 'pool').map(x => [x.id, poolRow(x)]));
        for (const tok of r.body?.data || []) {
          const t = jup.get(tok.attributes?.address || addr(tok.id)); if (!t) continue;
          into.returned++;
          const tops = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean);
          const best = tops.reduce((a, b) => (!a || (b.reserve || 0) > (a.reserve || 0) ? b : a), null); // the pool with the most liquidity, as the script
          Object.assign(t, { read: 'returned', symbol: typeof tok.attributes?.symbol === 'string' ? tok.attributes.symbol.slice(0, 20) : null, v24: round(num(tok.attributes?.volume_usd?.h24)), reserve: best ? round(best.reserve) : null,
            top_pool: best ? { address: best.address, dex: best.dex, created: iso(best.created), v24: round(best.v24) } : null, launchpad_details: tok.attributes?.launchpad_details ? Object.keys(tok.attributes.launchpad_details) : null });
          t._top = best;
        }
        for (const m of group) if (!jup.get(m).read) jup.get(m).read = 'not returned';
      }
      for (const t of jup.values()) {
        t.rule_b = t.read === 'failed' ? CANT : t.read !== 'returned' ? 'not returned by CoinGecko'
          : !(t.v24 >= BAR) ? 'under the volume bar' : t.reserve === null ? 'no pool' : t.reserve >= BAR ? 'passes'
          : t.reserve < UNKNOWN_BELOW ? 'liquidity under $10 by CoinGecko (the census would read Solana)' : 'under the liquidity bar';
      }
    });

    // ---- derived addresses ----
    const derived = { curve: new Map(), swap: new Map() }; // address -> the pool CoinGecko returned
    await runStep('derived', 2, async into => {
      // the curve: the 25, the Pump.fun launches SHED knows that moved, and Pump.fun launches from 25 to 31 Oct (those that lasted a day first)
      const known = new Map(); // mint -> { pool, created, from }
      for (const t of pumpMoved.slice(0, 10)) known.set(t.m, { pool: reg[t.m].launchPool, created: reg[t.m].created, from: 'registry' });
      for (const t of [...octPump.filter(lastedDay), ...octPump.filter(t => !lastedDay(t))]) { if (25 + known.size >= 50) break; if (!known.has(t.m)) known.set(t.m, { pool: t.pool, created: Date.parse(t.t), from: 'october' }); }
      const curveMints = [...new Set([...jupiter.map(t => t.mint), ...known.keys()])].slice(0, 50);
      const curves = new Map(curveMints.map(m => [curveOf(m), m]));
      into.curves_asked = curves.size;
      into.curves_known_offline_match = [...known].filter(([m, k]) => curveOf(m) === k.pool).length;
      const r = await cg(`/onchain/networks/solana/pools/multi/${[...curves.keys()].join(',')}`, {}, '/onchain/networks/solana/pools/multi/{addresses}', { addresses: curves.size, derived: 'Pump.fun curve' });
      into.curves_status = r.status;
      if (r.status === 200) for (const p of (r.body?.data || []).map(poolRow)) if (curves.has(p.address)) derived.curve.set(curves.get(p.address), p);
      const kn = [...known].filter(([m]) => curves.has(curveOf(m)));
      const isPump = m => derived.curve.get(m)?.dex === 'pump-fun';
      into.curves_returned = derived.curve.size; into.curves_dex_ids = tally([...derived.curve.values()], p => p.dex);
      into.curves_known_asked = r.status === 200 ? kn.length : 0;
      into.curves_known_as_pump_fun = kn.filter(([m]) => isPump(m)).length;
      into.curves_known_time_match = kn.filter(([m, k]) => isPump(m) && Math.abs(derived.curve.get(m).created - k.created) <= 2000).length;
      into.curves_october_asked = r.status === 200 ? kn.filter(([, k]) => k.from === 'october').length : 0;
      into.curves_october_as_pump_fun = kn.filter(([m, k]) => k.from === 'october' && isPump(m)).length;
      into.curves_jupiter_as_pump_fun = jupiter.filter(t => isPump(t.mint)).length;
      const lpd = [...derived.curve.values()].find(p => p.launchpad_details && typeof p.launchpad_details === 'object');
      into.curve_launchpad_details_on = [...derived.curve.values()].filter(p => p.launchpad_details && typeof p.launchpad_details === 'object').length;
      into.first_curve_launchpad_details = lpd ? lpd.launchpad_details : null; // one raw record, so its fields are read and not guessed
      // the PumpSwap pool: the 25 that have a Pump.fun curve (all 25 if the curves were not read), the launches that moved, October's that lasted a day
      const swapMints = [...new Set([...jupiter.map(t => t.mint).filter(m => r.status !== 200 || isPump(m)), ...pumpMoved.map(t => t.m), ...octPump.filter(lastedDay).map(t => t.m)])].slice(0, 50);
      const swaps = new Map(swapMints.map(m => [pumpSwapPoolOf(m), m]));
      into.pumpswap_asked = swaps.size;
      const km = pumpMoved.filter(t => swaps.has(pumpSwapPoolOf(t.m)));
      into.pumpswap_known_match_offline = km.filter(t => pumpSwapPoolOf(t.m) === t.p).length;
      const r2 = await cg(`/onchain/networks/solana/pools/multi/${[...swaps.keys()].join(',')}`, {}, '/onchain/networks/solana/pools/multi/{addresses}', { addresses: swaps.size, derived: 'PumpSwap pool' });
      into.pumpswap_status = r2.status;
      if (r2.status === 200) for (const p of (r2.body?.data || []).map(poolRow)) if (swaps.has(p.address)) derived.swap.set(swaps.get(p.address), p);
      into.pumpswap_returned = derived.swap.size; into.pumpswap_dex_ids = tally([...derived.swap.values()], p => p.dex);
      into.pumpswap_known_asked = r2.status === 200 ? km.length : 0;
      into.pumpswap_known_as_pumpswap = km.filter(t => derived.swap.get(t.m)?.dex === 'pumpswap').length;
    });

    // ---- filter: page 1 with and without the floor, both sorts, two dexes at once ----
    let volPage1 = null;
    await runStep('filter', 4, async into => {
      const a = await mega({ dexes: 'pumpswap', page: 1 });
      into.plain = pageFacts(a);
      const b = await mega({ dexes: 'pumpswap', floor: BAR, page: 1 });
      into.floor = pageFacts(b);
      const ids = r => r.rows.map(x => x.address).sort().join(',');
      into.same_rows = a.status === 200 && b.status === 200 && ids(a) === ids(b);
      const c = await mega({ dexes: 'pumpswap', floor: BAR, sort: 'h24_volume_usd_desc', page: 1 });
      into.by_volume = { ...pageFacts(c), top_v24: round(c.rows[0]?.v24), last_v24: round(c.rows[c.rows.length - 1]?.v24), in_descending_order: c.rows.every((x, i) => i === 0 || !(x.v24 > c.rows[i - 1].v24)) };
      if (c.status === 200) volPage1 = c;
      const d = await mega({ dexes: 'pump-fun,pumpswap', floor: BAR, page: 1 });
      into.two_dexes = { ...pageFacts(d), both_dexes_on_the_page: ['pump-fun', 'pumpswap'].every(id => d.rows.some(x => x.dex === id)), other_dexes: d.rows.filter(x => x.dex !== 'pump-fun' && x.dex !== 'pumpswap').length };
    });

    // ---- top PumpSwap pools by volume against megafilter ----
    await runStep('top_pumpswap', 22, async into => {
      const now = Date.now(), megaRows = new Map(); let megaPages = 0, repeats = 0, megaShort = false;
      for (let page = 1; page <= 10; page++) {
        const r = page === 1 && volPage1 ? volPage1 : await mega({ dexes: 'pumpswap', floor: BAR, sort: 'h24_volume_usd_desc', page });
        if (r.status !== 200) { into.megafilter_error = `page ${page}: HTTP ${r.status}`; break; }
        megaPages = page;
        for (const x of r.rows) { if (megaRows.has(x.address)) repeats++; else megaRows.set(x.address, x); }
        if (r.rows.length < PAGE) { megaShort = true; break; }
      }
      const top = new Map(); let topPages = 0;
      for (let page = 1; page <= 10; page++) {
        const r = await cg('/onchain/networks/solana/dexes/pumpswap/pools', { sort: 'h24_volume_usd_desc', page });
        if (r.status !== 200) { into.top_pools_error = `page ${page}: HTTP ${r.status}`; break; }
        topPages = page;
        const rows = (r.body?.data || []).map(poolRow);
        rows.forEach(x => { if (x.address && !top.has(x.address)) top.set(x.address, x); });
        if (rows.length < PAGE) break;
      }
      const since = [...top.values()].filter(x => x.created >= SINCE && x.v24 >= BAR);
      const absent = since.filter(x => !megaRows.has(x.address));
      Object.assign(into, { megafilter_pages: megaPages, megafilter_rows: megaRows.size, megafilter_list_ended: megaShort, megafilter_rows_repeated_across_pages: repeats,
        megafilter_by_age: tally([...megaRows.values()], x => ageBand(x.created, now)), megafilter_last_v24: round([...megaRows.values()].pop()?.v24),
        top_pages: topPages, top_rows: top.size, top_no_creation_time: [...top.values()].filter(x => !Number.isFinite(x.created)).length, top_created_before_1_nov: [...top.values()].filter(x => x.created < SINCE).length,
        top_since: since.length, top_since_by_age: tally(since, x => ageBand(x.created, now)), top_since_over_7_days: since.filter(x => now - x.created > 7 * DAY).length,
        in_megafilter: since.length - absent.length, found_in_window: 0, confirmed_missing: 0, unresolved: absent.length, missing: [] });
      into.compared = megaPages > 0 && topPages > 0;
      for (const x of absent) { // ranks move between two calls: look for each one in a narrow window round its creation (3 at most)
        const rec = { address: x.address, created: iso(x.created), v24: round(x.v24), reserve: round(x.reserve) };
        into.missing.push(rec);
        if (into.missing.length > 3) { rec.outcome = 'not looked up (3 lookups at most)'; continue; }
        const f = await findPool({ ...x, dex: x.dex || 'pumpswap' }, CENSUS_FLOOR);
        rec.outcome = f.outcome === 'listed' ? 'listed' : f.outcome === 'not listed' ? 'missing' : `${CANT}: ${f.why}`;
        into.unresolved--;
        if (f.outcome === 'listed') into.found_in_window++; else if (f.outcome === 'not listed') into.confirmed_missing++; else into.unresolved++;
      }
    });

    // ---- Jupiter's 25, second half: is each one in megafilter's list? ----
    step = { name: 'jupiter', budget: steps.jupiter.budget, used: steps.jupiter.calls };
    try {
      const curvesRead = steps.derived?.curves_status === 200;
      for (const t of jup.values()) {
        const curve = derived.curve.get(t.mint), swap = derived.swap.get(t.mint), top = t._top;
        t.pump_fun_curve = curve ? { dex: curve.dex, created: iso(curve.created), v24: round(curve.v24) } : null;
        t.pumpswap_pool = swap ? { address: swap.address, dex: swap.dex, created: iso(swap.created), v24: round(swap.v24), reserve: round(swap.reserve) } : null;
        const inCut = curve?.dex === 'pump-fun';
        const looked = t.rule_b === 'passes' || t.rule_b.startsWith('liquidity under $10');
        // its pools on Pump.fun or PumpSwap that the census's list could hold: created since 1 Nov, at the census floor
        const mine = [top, swap, curve].filter(p => p && (p.dex === 'pump-fun' || p.dex === 'pumpswap') && p.created >= SINCE).filter((p, i, a) => a.findIndex(q => q.address === p.address) === i).sort((a, b) => (b.v24 || 0) - (a.v24 || 0));
        const target = inCut && looked ? mine[0] : top; // outside the cut or under a bar: its top pool, for the record only
        let look = null;
        const worth = inCut && looked ? target?.v24 >= CENSUS_FLOOR : true; // a pool under the floor can't be in the floored list: no call
        if (target && worth && t.read === 'returned' && step.used < step.budget) {
          const floor = inCut && looked ? CENSUS_FLOOR : (target.v24 >= 1.5 * CENSUS_FLOOR ? CENSUS_FLOOR : null);
          look = await findPool(target, floor);
          t.looked_for = { pool: target.address, dex: target.dex, pool_v24: round(target.v24), floor_usd: floor, outcome: look.outcome, ...(look.why ? { why: look.why } : {}), rows_in_window: look.rows ?? null };
        }
        if (t.read === 'failed' || (!curvesRead && t.read === 'returned')) { t.verdict = CANT; t.why = 'CoinGecko did not answer for it'; }
        else if (t.read !== 'returned') { t.verdict = 'missed'; t.why = 'CoinGecko does not return the token'; }
        else if (!inCut) { t.verdict = 'outside the cut'; t.why = `no pump-fun pool at its derived curve address (Jupiter: ${t.jupiter_launchpad || 'no label'})`; }
        else if (curve.created < SINCE) { t.verdict = 'outside the cut'; t.why = 'launched before 1 Nov'; }
        else if (!looked) { t.verdict = 'under the bar now'; t.why = `${t.rule_b}: $${t.v24} traded in 24 hours, $${t.reserve} in its top pool`; }
        else if (!target) { t.verdict = 'missed'; t.why = `no Pump.fun or PumpSwap pool of it is known (top pool on ${top?.dex || 'no dex'})`; }
        else if (!(target.v24 >= CENSUS_FLOOR)) { t.verdict = 'missed'; t.why = `its busiest Pump.fun or PumpSwap pool traded $${round(target.v24)} in 24 hours, under the $${CENSUS_FLOOR} floor (top pool on ${top?.dex || 'no dex'}): its volume is elsewhere`; }
        else if (!look) { t.verdict = CANT; t.why = 'not looked for: the step budget ran out'; }
        else if (look.outcome === 'listed') { t.verdict = 'found'; t.why = `megafilter lists its ${target.dex} pool`; }
        else if (look.outcome === 'not listed' && target.v24 >= 1.5 * CENSUS_FLOOR) { t.verdict = 'missed'; t.why = `megafilter does not list its ${target.dex} pool ($${round(target.v24)} traded in 24 hours) in a window round its creation`; }
        else { t.verdict = CANT; t.why = look.outcome === 'not listed' ? `its pool traded $${round(target.v24)}, within half of the floor: it may have fallen under it between two calls` : look.why; }
        delete t._top;
      }
    } catch (e) {
      for (const t of jup.values()) { delete t._top; if (!t.verdict) { t.verdict = CANT; t.why = 'not looked for: the run stopped'; } }
      steps.jupiter.stopped = e instanceof Stop || e instanceof StepStop ? e.message : `error: ${redact(e?.message || e).slice(0, 160)}`;
      if (e instanceof Stop) { steps.jupiter.calls = step.used; step = null; throw e; }
    }
    steps.jupiter.calls = step.used; steps.jupiter.verdicts = tally([...jup.values()], t => t.verdict); step = null;
    console.log(`Step jupiter (windows): ${steps.jupiter.calls} calls in all; ${calls} of ${CAP} so far`);

    // ---- sizes: how long each list is, and whether age slices hold ----
    // Whatever is left under the cap, less the last step's 21 calls and 6 spare; never more than 104.
    await runStep('sizes', Math.max(0, Math.min(104, CAP - calls - 27)), async into => {
      // Slicing first, four calls in a row: pages 1 and 2 of the Pump.fun list at the bar, then the same list cut at
      // the creation time T of page 1's oldest pool: A = created at T or later, B = created before T.
      const q = { dexes: 'pump-fun', floor: BAR }, seed = new Map();
      const sl = into.slicing = { result: CANT, rule: `pass: no pool of A is older than T, none of B newer, the two share no pool created at another second than T, and B's first page holds at least half of the whole list's page 2 (pools created before T). fail: a pool outside its slice, a shared pool, or under a fifth of page 2. Else ${CANT}.` };
      const p1 = await mega({ ...q, page: 1 });
      if (p1.status === 200) seed.set(1, p1.rows);
      const p2 = p1.status === 200 && p1.rows.length >= PAGE ? await mega({ ...q, page: 2 }) : null;
      if (p2?.status === 200) seed.set(2, p2.rows);
      if (p1.status !== 200 || (p2 && p2.status !== 200)) sl.evidence = 'the list\'s first two pages were not read';
      else if (!p2 || !p2.rows.length) sl.evidence = `the Pump.fun list at $${BAR} has under two pages (${p1.rows.length} pools), so there is nothing to cut`;
      else {
        const T = Math.min(...p1.rows.map(x => x.created).filter(Number.isFinite));
        const A = await mega({ ...q, from: T, page: 1 }), B = await mega({ ...q, to: T - 1, page: 1 });
        const want = p2.rows.filter(x => x.created < T), inB = new Set(B.rows.map(x => x.address));
        Object.assign(sl, { cut_at: iso(T), a_status: A.status, a_rows: A.rows.length, a_older_than_cut: A.rows.filter(x => x.created < T - 5000).length, b_status: B.status, b_rows: B.rows.length, b_newer_than_cut: B.rows.filter(x => x.created > T + 5000).length,
          shared: A.rows.filter(x => inB.has(x.address) && x.created !== T).length, page_2_before_cut: want.length, page_2_in_b: want.filter(x => inB.has(x.address)).length });
        const share = want.length ? sl.page_2_in_b / want.length : NaN;
        sl.evidence = `cut at ${sl.cut_at}: A ${sl.a_rows} pools, ${sl.a_older_than_cut} older than the cut; B ${sl.b_rows} pools, ${sl.b_newer_than_cut} newer; ${sl.shared} shared; ${sl.page_2_in_b} of page 2's ${want.length} in B`;
        if (A.status !== 200 || B.status !== 200) sl.evidence = `a slice was not read (HTTP ${A.status}, ${B.status})`;
        else if (sl.a_older_than_cut || sl.b_newer_than_cut || sl.shared || (want.length >= 5 && share < 0.2)) sl.result = 'fail';
        else if (want.length >= 5 && share >= 0.5) sl.result = 'pass';
      }
      const left = () => step.budget - step.used;
      const run = async (name, query, exact, max) => { if (left() <= 0) { into[name] = { stopped: 'step budget', not_run: true }; return; } await lastPage(query, { exact, maxCalls: Math.min(max, left()), seed: name === 'pump_fun_5000' ? seed : undefined }, into[name] = {}); };
      const ray = (steps.dexes?.raydium_ids || ['raydium', 'raydium-clmm']).filter(id => id !== 'raydium-launchlab');
      const list = [
        ['pump_fun_5000', { dexes: 'pump-fun', floor: BAR }, true, 22],
        ['pumpswap_5000', { dexes: 'pumpswap', floor: BAR }, true, 20],
        ['pump_fun_2500', { dexes: 'pump-fun', floor: CENSUS_FLOOR }, false, 14],
        ['pumpswap_2500', { dexes: 'pumpswap', floor: CENSUS_FLOOR }, false, 14],
        ['every_solana_dex_5000', { dexes: null, floor: BAR }, false, 14],
        ['meteora_damm_v2_5000', { dexes: 'meteora-damm-v2', floor: BAR }, false, 10],
        ['launchlab_family_5000', { dexes: ['letsbonk-fun', 'stonkfun', 'raydium-launchlab'].filter(has).join(','), floor: BAR }, false, 8],
        ['meteora_dbc_5000', { dexes: 'meteora-dbc', floor: BAR }, false, 8],
        ['raydium_5000', { dexes: ray.join(','), floor: BAR }, false, 10],
        ['pump_fun_1000', { dexes: 'pump-fun', floor: 1000 }, false, 14],
      ];
      for (const [name, query, exact, max] of list) {
        if (query.dexes !== null && (!query.dexes || !query.dexes.split(',').every(has))) { into[name] = { stopped: `dex id not in CoinGecko's list: ${query.dexes || 'none'}`, not_run: true }; continue; }
        await run(name, query, exact, max);
        const deepest = Math.max(into.deepest_page_answered || 0, ...(into[name].probes || []).filter(p => p.status === 200 && p.rows > 0).map(p => p.page));
        into.deepest_page_answered = deepest || null;
      }
    });

    // ---- October: does a token's pool list still hold a launch pool that is weeks old? ----
    await runStep('october', 21, async into => {
      Object.assign(into, { asked: octGrads.length, answered: 0, launch_pool_listed: 0, by_launchpad: {}, tokens: [] });
      const mr = await cg(`/onchain/networks/solana/tokens/multi/${octGrads.map(t => t.m).join(',')}`, { include: 'top_pools' }, '/onchain/networks/solana/tokens/multi/{addresses}', { addresses: octGrads.length });
      const multi = new Map(), mpools = new Map((mr.body?.included || []).filter(x => x.type === 'pool').map(x => [x.id, poolRow(x)]));
      for (const tok of mr.body?.data || []) multi.set(tok.attributes?.address || addr(tok.id), tok);
      into.tokens_multi_status = mr.status; into.tokens_multi_returned = multi.size;
      into.launchpad_details_by_launchpad = {};
      for (const t of octGrads) {
        const tok = multi.get(t.m), rec = { mint: t.m, lp: t.lp, launch_pool: t.pool, launched: t.t };
        const b = into.by_launchpad[t.lp] ??= { asked: 0, answered: 0, listed: 0 }; b.asked++;
        if (tok) {
          const l = into.launchpad_details_by_launchpad[t.lp] ??= { returned: 0, with_details: 0, keys: null }; l.returned++;
          if (tok.attributes?.launchpad_details && typeof tok.attributes.launchpad_details === 'object') { l.with_details++; l.keys ??= Object.keys(tok.attributes.launchpad_details); }
          rec.top_pool_dex = (tok.relationships?.top_pools?.data || []).map(ref => mpools.get(ref.id)?.dex).filter(Boolean)[0] ?? null;
        }
        const r = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(t.m)}/pools`, {}, '/onchain/networks/solana/tokens/{address}/pools');
        rec.status = r.status;
        if (r.status === 200 || r.status === 404) {
          const rows = (r.body?.data || []).map(poolRow), hit = rows.find(x => x.address === t.pool);
          into.answered++; b.answered++;
          Object.assign(rec, { pools: rows.length, dex_ids: tally(rows, x => x.dex), launch_pool_listed: !!hit, launch_pool_dex: hit?.dex ?? null, launch_pool_created_matches: hit ? Math.abs(hit.created - Date.parse(t.t)) <= 2000 : null });
          if (hit) { into.launch_pool_listed++; b.listed++; }
        }
        into.tokens.push(rec);
      }
    });
  } catch (e) {
    if (e instanceof Stop) stopped = e.message;
    else { stopped = `error: ${redact(e?.message || e).slice(0, 200)}`; console.log(`Probe stopped early: ${stopped}`); }
  } finally { step = null; }

  // ---- gates, file, log ----
  for (const t of steps.jupiter?.tokens || []) { delete t._top; if (!t.verdict) { t.verdict = CANT; t.why = 'not looked for: the run stopped before its turn'; } }
  if (steps.jupiter) steps.jupiter.verdicts = tally(steps.jupiter.tokens || [], t => t.verdict);
  const { floor_rows: floorRows, age_rows: ageRows, ...named } = steps;
  out.api = { calls, cap: CAP, cap_reached: calls >= CAP, stopped, retries, calls_not_answered_200: failed, seconds: +((Date.now() - T0) / 1000).toFixed(1), by_step: byStep };
  out.gates = judgeGates(steps);
  out.also = judgeAlso(steps);
  out.steps = { ...named, floor_rows: { about: 'every megafilter row returned by a call with a floor, and how many were under that floor', ...floorRows }, age_rows: { about: 'every megafilter row returned by a call with an age limit, and how many were created outside it', ...ageRows } };
  out.requests = requests;
  let text = JSON.stringify(out, null, 1);
  if (KEY.length >= 6 && text.includes(KEY)) { text = text.split(KEY).join('[redacted]'); console.log('The key was found in the output and removed before writing: look at the error texts.'); }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`Wrote ${OUT}: ${calls} calls of ${CAP} (${retries} retries, ${failed} not answered with 200), ${out.api.seconds} s${stopped ? `; STOPPED EARLY: ${stopped}` : ''}.`);
  const names = { floor_filters: 'Gate 1, the floor filters', deep_pages_or_slicing: 'Gate 2, deep pages answer or slicing holds', jupiter_25: "Gate 3, no unexplained miss among Jupiter's 25", top_pumpswap: 'Gate 4, no top PumpSwap pool missing' };
  for (const [k, label] of Object.entries(names)) console.log(`${label}: ${String(out.gates[k].result).toUpperCase()}. ${out.gates[k].evidence}`);
  console.log(`All four gates pass: ${out.gates.all_pass ? 'yes' : 'no'}.`);
  for (const [k, v] of Object.entries(out.also)) console.log(`Also, ${k}: ${v.result}. ${v.evidence}`);
  const sz = steps.sizes || {};
  for (const [k, v] of Object.entries(sz)) if (v && typeof v === 'object' && 'last_page' in v) console.log(`Size, ${k}: ${v.pools_at_least} to ${v.pools_at_most ?? '?'} pools, last page ${v.last_page}${v.exact ? '' : ` to ${v.first_page_without !== null ? v.first_page_without - 1 : '?'}`}, ${v.calls} calls${v.stopped ? `, stopped (${v.stopped})` : ''}`);
  if (steps.main_pools?.by_launchpad_and_dex) console.log(`Main pools by launchpad and CoinGecko dex id: ${Object.entries(steps.main_pools.by_launchpad_and_dex).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error('FAILED: ' + String(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 300)); process.exit(1); });
}
