#!/usr/bin/env node
// Follow-up to the census test (docs/PLAN.md, item 0c, "Census test result", 4 Dec). Read-only: about 65 CoinGecko
// calls, never more than CAP (160), no Solana RPC call, nothing on the page. Writes data/census-test-2.json; the
// first result, data/census-test.json, stays as it is.
//
// Why. Gate 3 of the first test ("no unexplained miss among Jupiter's 25") came out "fail": 8 of the 18 Pump.fun
// launches it looked for were not in megafilter's answer. But it looked through a window of 37 seconds either side
// of each pool's creation, megafilter's age filter is less exact than that (21 of the 60 rows those windows returned
// were created outside the window asked), and it kept no creation times, so its file can't say "not listed" from
// "the filter was more than 37 seconds off". This run decides gate 3 again in a way that can't repeat that:
//
//   tokens     tokens/multi on the 25, then pools/multi on their derived Pump.fun curves and PumpSwap pools (2)
//   windows    each Pump.fun launch whose busiest Pump.fun or PumpSwap pool is still over the $2,500 floor: megafilter
//              on that pool's dex, the floor, a window of 5 minutes either side of its creation, paged to a short
//              page. Every row's address and creation time and the call's time are kept. (about 30, 70 at most)
//   pages      every pool the window did not hold, then 3 it did hold as controls: looked for the way the census
//              would read, in the whole list (the dex, the floor, since 1 Nov, by creation time), by halving
//              through its pages to the page that holds its creation second. "Not there" needs two readings of the
//              pages round that second. (up to 20 calls a pool; about 6 once the list's length is known)
//   reread     pools/multi on the pools found nowhere: still over the floor after the search? (1)
//   by_volume  megafilter sorted by 24-hour volume at pages 50, 100 and 150: could a second pass read in another
//              order? Recorded, no verdict. (3)
//
// The gate, decided again (gate.jupiter_25):
//   pass        every Pump.fun launch among the 25 still over the floor is found, in the window or in the pages,
//               and at least 5 could be looked for
//   fail        only on a pool clearly over the floor (1.5 times it, before the search and after) that is in neither,
//               while the page search found the other pools it looked for
//   can't tell  anything else
// And the age filter, measured (age_filter): how far outside the window asked the rows lie, in which direction,
// request by request (steps.windows.requests).
//
//   node scripts/census-probe-2.mjs                   the real run (COINGECKO_API_KEY in the environment or .env)
//   node scripts/census-probe-2.mjs --base http://127.0.0.1:8787/api/v3 --out /tmp/x.json
//                                                     offline test against a local stub: loopback only, --out required,
//                                                     the key read from the environment only (never .env)
// Options: --cap 160 (never above 160)  --out data/census-test-2.json  --max-minutes 10
// The key is never printed, logged or written: every error text passes through redact(), and the output is checked
// for the key before it is written. Pacing, retry, stops and redaction are the first probe's (scripts/census-probe.mjs),
// copied so that the script which produced the first result stays byte for byte what ran.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SINCE, BAR, CENSUS_FLOOR, UNKNOWN_BELOW, PAGE, isKey, curveOf, pumpSwapPoolOf } from './census-probe.mjs';

const HOUR = 3600e3;
const HARD_CAP = 160;
const GAP_MS = 150;              // the main script's pacing: about 400 calls a minute, under the plan's 500
const SLACK_H = 0.0003;          // a second of slack on pool ages, as megaPage in scripts/fetch-snapshot.mjs
export const WINDOW_S = 300;     // the window: this many seconds either side of the pool's creation
export const CLEAR = 1.5;        // "clearly over the floor": this many times the floor, before the search and after
export const MIN_TO_LOOK = 5;    // the gate says "pass" only when at least this many could be looked for
export const OUTSIDE_S = 5;      // a row counts as outside its window beyond this many seconds
const WINDOW_PAGES = 3;          // pages read of one window (60 pools in 10 minutes; the first test saw about 2 a minute)
const RECORD_PAGES = 2;          // the same, for the tokens that are not Pump.fun launches (measured, not judged)
const SEARCH_MAX_CALLS = 20;     // one pool's search through the pages (the first pays for the bounds the others reuse)
const START_PAGE = 64;           // where a search starts when nothing is known of the list's length
const CONTROLS = 3;
const VOLUME_PAGES = [50, 100, 150];
const MAX_PAGE = 1024;
const CANT = "can't tell";

const sleep = ms => new Promise(r => setTimeout(r, ms));
const addr = id => String(id || '').replace(/^solana_/, '');
const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const num = v => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) ? n : NaN; };
const round = v => (Number.isFinite(v) ? Math.round(v) : null);
const tally = (rows, key) => rows.reduce((m, r) => { const k = String(key(r)); m[k] = (m[k] || 0) + 1; return m; }, {});
const short = a => (typeof a === 'string' ? a.slice(0, 6) : String(a));
const poolRow = p => ({
  address: p?.attributes?.address ?? null, dex: p?.relationships?.dex?.data?.id ?? null,
  created: Date.parse(p?.attributes?.pool_created_at), v24: num(p?.attributes?.volume_usd?.h24), reserve: num(p?.attributes?.reserve_in_usd),
  launchpad_details: p?.attributes?.launchpad_details ?? null,
});
function readEnvFile() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}
let redactOut = s => String(s ?? '').replace(/https?:\/\/\S+/g, '[url]'); // main() swaps in its redact(), which also removes the key
class Stop extends Error {}       // the call cap, the time limit or a refused key: nothing more is asked, the file is written
class StepStop extends Error {}   // this step's own budget: the next step still runs
class SearchEnd extends Error {}  // one pool's search can't go on (its own budget, or megafilter did not answer)

// ---------------------------------------------------------------------------------------------
// The gate and the age filter's measure. Pure functions of what the run recorded, so the offline test can drive them.
// ---------------------------------------------------------------------------------------------
const FOUND = ['found in the window', 'found in the pages'];
// tokens: [{ mint, verdict, why }]. searches: every page search made, controls included: [{ control, outcome }].
export function judgeFollowup(tokens = [], searches = []) {
  const n = v => tokens.filter(t => t.verdict === v).length;
  const found = tokens.filter(t => FOUND.includes(t.verdict)), absent = tokens.filter(t => t.verdict === 'absent from both'), cant = tokens.filter(t => t.verdict === CANT);
  const pageFound = searches.filter(s => s.outcome === 'found').length;
  const contradicted = searches.filter(s => s.control && s.outcome === 'not in the list'); // in the window, yet "not in the pages": the search is wrong
  const controlsRun = searches.filter(s => s.control && (s.outcome === 'found' || s.outcome === 'not in the list')).length;
  const counts = `${n('found in the window')} found in the window, ${n('found in the pages')} found in the pages, ${absent.length} absent from both, ${n('outside the cut')} not Pump.fun launches since 1 Nov, ${n('under the floor now')} under the floor now, ${cant.length} ${CANT}, of ${tokens.length}`;
  const names = a => a.map(t => `${short(t.mint)} (${t.why})`).join('; ');
  let result = CANT, evidence = counts;
  if (!tokens.length) evidence = 'the 25 were not read';
  else if (absent.length && contradicted.length) evidence += `; the page search also missed ${contradicted.length} pool(s) the window held, so its "absent" can't be trusted`;
  else if (absent.length && !pageFound) evidence += '; the page search found none of the pools it looked for, so its "absent" can\'t be trusted';
  else if (absent.length) { result = 'fail'; evidence += `; absent: ${names(absent)}; the page search found ${pageFound} other pool(s), ${controlsRun} control(s) run`; }
  else if (cant.length) evidence += `; ${CANT}: ${names(cant.slice(0, 6))}`;
  else if (found.length < MIN_TO_LOOK) evidence += `; only ${found.length} could be looked for, under the ${MIN_TO_LOOK} the gate needs`;
  else if (contradicted.length) evidence += `; all found, but the page search missed ${contradicted.length} control pool(s) the window held: reading by page may skip pools`;
  else { result = 'pass'; evidence += `; ${controlsRun} of the window's finds also found by page as controls`; }
  return { result, evidence,
    rule: `Looked for: every Pump.fun launch since 1 Nov among the 25 (CoinGecko lists its derived curve as a pump-fun pool) whose busiest Pump.fun or PumpSwap pool traded $${CENSUS_FLOOR} or more in 24 hours. First in a window of ${WINDOW_S} seconds either side of that pool's creation (its dex, the floor, paged to a short page); if not there, in the whole list read by page as the census would. pass: every one found, at least ${MIN_TO_LOOK} looked for, no control contradicted. fail: only a pool at ${CLEAR} times the floor or more, before the search and after, that two readings of the pages round its creation second do not hold, while the page search found other pools and missed no control. Explained, not counted: not a Pump.fun launch since 1 Nov; no Pump.fun or PumpSwap pool over the floor and rule B not passed. Anything else is ${CANT}: a token CoinGecko does not return, a survivor whose volume is on another dex, a pool near the floor, a search that ran out of calls.` };
}
// requests: the window requests as recorded (steps.windows.requests).
export function measureAgeFilter(requests = []) {
  const ok = requests.filter(r => r.status === 200), withRows = ok.filter(r => r.rows > 0);
  const older = withRows.filter(r => r.older_rows > 0), newer = withRows.filter(r => r.newer_rows > 0);
  const sum = k => withRows.reduce((s, r) => s + (r[k] || 0), 0), max = k => withRows.reduce((m, r) => Math.max(m, r[k] || 0), 0);
  const rows = sum('rows'), o = sum('older_rows'), nw = sum('newer_rows');
  const direction = !withRows.length ? CANT : o && nw ? 'both ways' : o ? 'older than the window asked (the filter\'s clock runs behind)' : nw ? 'newer than the window asked (the filter\'s clock runs ahead)' : 'none: every row inside its window';
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  return {
    about: `Each window request asked megafilter for pools created within ${WINDOW_S} seconds of one pool's creation. A row counts as outside beyond ${OUTSIDE_S} seconds. older_by_s_max: how far the oldest row lies before the window's old edge; newer_by_s_max: how far the newest lies after its new edge. These are lower bounds on the filter's lag: the next pool beyond the edge may be seconds further. Per request: steps.windows.requests.`,
    requests: ok.length, requests_with_rows: withRows.length, rows, rows_outside: o + nw, rows_older: o, rows_newer: nw,
    requests_with_older_rows: older.length, requests_with_newer_rows: newer.length,
    older_by_s_max: max('older_by_s_max'), older_by_s_median_where_any: med(older.map(r => r.older_by_s_max)), newer_by_s_max: max('newer_by_s_max'),
    direction,
    evidence: !withRows.length ? 'no window request returned rows' : `${o + nw} of ${rows} rows in ${withRows.length} window requests were created outside the window asked (${OUTSIDE_S} s allowed): ${o} older (up to ${max('older_by_s_max')} s, in ${older.length} requests), ${nw} newer (up to ${max('newer_by_s_max')} s, in ${newer.length} requests)`,
  };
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
    if (!args.out || args.out === 'true') { console.error('--base needs --out: a test run never writes data/census-test-2.json.'); process.exit(1); }
  }
  const BASE = STUB || 'https://pro-api.coingecko.com/api/v3';
  const OUT = args.out && args.out !== 'true' ? args.out : 'data/census-test-2.json';
  // Against a stub the key comes from the environment only, so a real key in .env never leaves for a local port.
  const KEY = STUB ? (process.env.COINGECKO_API_KEY || '') : (process.env.COINGECKO_API_KEY || readEnvFile().COINGECKO_API_KEY || '');
  if (!KEY) { console.error('Missing COINGECKO_API_KEY. Copy .env.example to .env and add your key.'); process.exit(1); }
  const redact = s => { let t = String(s ?? ''); if (KEY.length >= 6) t = t.split(KEY).join('[redacted]'); return t.replace(/https?:\/\/\S+/g, '[url]'); };
  redactOut = redact;
  const FLOOR = CENSUS_FLOOR;

  const T0 = Date.now(), DEADLINE = T0 + MAX_MINUTES * 60e3;
  let calls = 0, lastCall = 0, retries = 0, failed = 0, refusedInARow = 0, megaDown = 0;
  const requests = [], byStep = {}, steps = {};
  let step = null; // the step running: { name, budget, used }

  // One CoinGecko call, the first probe's cg: GAP_MS apart, up to 4 tries on a network error, a 429 or a 5xx, one
  // second, then two, then four between tries. Every try counts toward the cap and the step's budget; a first try
  // with none left stops the step or the run, a later one just ends the tries. Returns { status, body, error };
  // status 0 = no reply. shown: the path as logged (address lists left out). 30-second timeout.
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
    requests.push({ step: step?.name ?? null, endpoint: shown, params, status: last.status, rows: Array.isArray(last.body?.data) ? last.body.data.length : null, ...note, ...(last.error ? { error: last.error } : {}) });
    // The key or the plan refused five times running: asking on would only spend calls.
    if (refusedInARow >= 5) throw new Stop(`CoinGecko refused the key or the plan ${refusedInARow} times in a row (HTTP ${last.status})`);
    return last;
  }

  // One megafilter page. q: { dexes, sort, from, to (pool creation bounds in ms; from defaults to 1 Nov, to to none),
  // page }, always with the floor. Ages are hours before the call, whose time is returned (at).
  async function mega(q, note = {}) {
    const at = Date.now(), from = q.from ?? SINCE, to = q.to ?? null;
    const params = { networks: 'solana', dexes: q.dexes, sort: q.sort || 'pool_created_at_desc',
      ...(to !== null ? { pool_created_hour_min: Math.max(0, (at - to) / HOUR - SLACK_H).toFixed(5) } : {}),
      pool_created_hour_max: ((at - from) / HOUR + SLACK_H).toFixed(5),
      h24_volume_usd_min: FLOOR, page: q.page || 1 };
    const r = await cg('/onchain/pools/megafilter', params, '/onchain/pools/megafilter', { at: iso(at), ...note });
    // megafilter down (no reply, 429 or 5xx after every try) three calls running: asking on would only spend calls
    megaDown = r.status === 0 || r.status === 429 || r.status >= 500 ? megaDown + 1 : 0;
    if (megaDown >= 3) throw new Stop(`megafilter did not answer ${megaDown} calls in a row (HTTP ${r.status})`);
    return { status: r.status, error: r.error, rows: (Array.isArray(r.body?.data) ? r.body.data : []).map(poolRow), at, params };
  }

  async function runStep(name, budget, fn) {
    const into = steps[name] = { budget, calls: 0, stopped: null };
    step = { name, budget, used: 0 };
    const t = Date.now();
    let stop = null;
    try { await fn(into); }
    catch (e) {
      if (e instanceof Stop) stop = e;
      into.stopped = e instanceof Stop || e instanceof StepStop ? e.message : `error: ${redact(e?.message || e).slice(0, 160)}`;
    }
    into.calls = step.used; into.seconds = +((Date.now() - t) / 1000).toFixed(1); step = null;
    console.log(`Step ${name}: ${into.calls} calls${into.stopped ? `, stopped (${into.stopped})` : ''}; ${calls} of ${CAP} so far`);
    if (stop) throw stop;
  }

  // ---- inputs, all from the repo ----
  const JUP_FILE = 'docs/research/jupiter-check-4-dec.txt', FIRST_FILE = 'data/census-test.json';
  const jupiter = readFileSync(JUP_FILE, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'))
    .map(l => l.split(/\s+/)).filter(p => isKey(p[0])).map(p => ({ mint: p[0], jupiter_launchpad: p.slice(2).join(' ') || null }));
  let first = null; try { first = JSON.parse(readFileSync(FIRST_FILE, 'utf8')); } catch { /* the first result is context only */ }
  // where the first test found each list's last page: only a place to start a search, never a finding
  const hintPage = dex => { const z = first?.steps?.sizes?.[dex === 'pumpswap' ? 'pumpswap_2500' : dex === 'pump-fun' ? 'pump_fun_2500' : '']; return Number.isInteger(z?.last_page) && z.last_page > 0 ? z.last_page : null; };
  const firstVerdict = new Map((first?.steps?.jupiter?.tokens || []).map(t => [t.mint, t.verdict]));

  const out = {
    generated_at: new Date(T0).toISOString(),
    purpose: `${STUB ? 'A TEST against a local stub, not CoinGecko: never published. ' : ''}One-off follow-up to the census test (docs/PLAN.md, item 0c): gate 3 decided again with a window wide enough for megafilter's age filter and a search through the pages the census would read, and the age filter measured. Read-only. Nothing here is on the page; Jupiter's list is evidence for this test only.`,
    method: [
      'Every request is listed in requests with its endpoint, its parameters (never the key), the time it was made, the HTTP status and any error text (redacted). Lists of addresses are left out of the endpoint and given as a count.',
      `windows: megafilter on the pool's dex with h24_volume_usd_min ${FLOOR}, sorted by creation time, asked for pools created within ${WINDOW_S} seconds of the pool looked for (pool_created_hour_min and _max, hours before each call), page after page to a short one (${WINDOW_PAGES} at most). steps.windows.requests keeps, for every page, the call's time, the window asked and every row's address and creation time.`,
      `pages: the whole list the census would page (the dex, the floor, created since ${iso(SINCE)}, by creation time), searched for one pool by reading pages and halving toward the page whose rows span its creation second; pages already read for another pool only narrow where to start, never decide. "not in the list" needs the pages round that second read twice, each time in page order, without the pool on them. A pool the window held is searched the same way as a control.`,
      `Rule B is recorded on CoinGecko's figures only, as in the first test. What is looked for does not depend on it: megafilter's floor is on a pool's 24-hour volume, so any Pump.fun or PumpSwap pool of a launch over $${FLOOR} should be listed.`,
      'by_volume: the PumpSwap list with the same floor sorted by 24-hour volume, at three deep pages. Recorded only.',
      `gate.jupiter_25 is gate 3 decided again; age_filter is the measure. Each verdict is pass, fail or ${CANT}, with its rule.`,
    ],
    settings: { cap: CAP, hard_cap: HARD_CAP, max_minutes: MAX_MINUTES, since: iso(SINCE), bar_usd: BAR, census_floor_usd: FLOOR, clearly_over_the_floor_usd: CLEAR * FLOOR, window_seconds_each_side: WINDOW_S, window_pages_max: WINDOW_PAGES, search_calls_max: SEARCH_MAX_CALLS, controls: CONTROLS, min_to_look_for: MIN_TO_LOOK, outside_beyond_seconds: OUTSIDE_S, volume_pages: VOLUME_PAGES, page_size: PAGE, gap_ms: GAP_MS, stub: !!STUB },
    inputs: { jupiter_file: JUP_FILE, jupiter_mints: jupiter.length, first_test: first ? { file: FIRST_FILE, generated_at: first.generated_at ?? null, gate_3: first.gates?.jupiter_25?.result ?? null, verdicts: tally([...firstVerdict.values()], v => v) } : null },
  };

  const toks = jupiter.map(j => ({ mint: j.mint, jupiter_launchpad: j.jupiter_launchpad, first_test: firstVerdict.get(j.mint) ?? null }));
  const searches = [];           // every page search, controls included
  const anchors = new Map();     // dex -> Map(page -> what that page held when last read)
  const windowRequests = [];
  let stopped = null;
  const setCant = (t, why) => { t.verdict = CANT; t.why = why; };

  // One pool in a window round its creation. Reads to a short page even once found: the rows measure the filter.
  async function lookWindow(t, target, maxPages) {
    const from = target.created - WINDOW_S * 1000, to = target.created + WINDOW_S * 1000;
    const res = { pool: target.address, dex: target.dex, created: iso(target.created), window_from: iso(from), window_to: iso(to), pages: 0, rows: 0, outcome: CANT, why: null, found_on_page: null };
    let ended = false;
    try {
      for (let page = 1; page <= maxPages && !ended; page++) {
        const r = await mega({ dexes: target.dex, from, to, page }, { looking_for: short(target.address) });
        const rec = { token: short(t.mint), pool: target.address, dex: target.dex, page, at: iso(r.at), hour_min: r.params.pool_created_hour_min, hour_max: r.params.pool_created_hour_max, window_from: res.window_from, window_to: res.window_to, status: r.status, rows: r.rows.length };
        windowRequests.push(rec);
        if (r.status !== 200) { res.why = `megafilter did not answer page ${page} (HTTP ${r.status})`; break; }
        const times = r.rows.map(x => x.created).filter(Number.isFinite);
        const olderBy = r.rows.map(x => (from - x.created) / 1000).filter(s => s > OUTSIDE_S), newerBy = r.rows.map(x => (x.created - to) / 1000).filter(s => s > OUTSIDE_S);
        Object.assign(rec, { has_pool: r.rows.some(x => x.address === target.address), older_rows: olderBy.length, older_by_s_max: olderBy.length ? Math.round(Math.max(...olderBy)) : 0, newer_rows: newerBy.length, newer_by_s_max: newerBy.length ? Math.round(Math.max(...newerBy)) : 0,
          newest: iso(times.length ? Math.max(...times) : NaN), oldest: iso(times.length ? Math.min(...times) : NaN), no_creation_time: r.rows.length - times.length,
          row_list: r.rows.map(x => [x.address, iso(x.created)]) });
        res.pages = page; res.rows += r.rows.length;
        if (rec.has_pool && res.found_on_page === null) res.found_on_page = page;
        if (r.rows.length < PAGE) ended = true;
      }
    } catch (e) { if (!(e instanceof StepStop)) { finish(); throw e; } res.why = `not read to its end: ${e.message}`; }
    finish();
    return res;
    function finish() {
      res.read_to_its_end = ended;
      if (res.found_on_page !== null) { res.outcome = 'listed'; res.why = null; }
      else if (ended) { res.outcome = 'not in the window'; res.why = null; }
      else if (!res.why) res.why = `the window held ${maxPages} full pages without it`;
    }
  }

  // One pool in the whole list, read by page as the census would. outcome: 'found' (page), 'not in the list', can't tell.
  async function searchPages(target, control) {
    const t = target.created, dex = target.dex;
    if (!anchors.has(dex)) anchors.set(dex, new Map());
    const known = anchors.get(dex);
    const res = { pool: target.address, dex, created: iso(t), control, calls: 0, outcome: CANT, why: null, page: null, pages_read: [] };
    searches.push(res);
    const where = f => (!f.rows ? 'after' : f.oldest > t ? 'before' : f.newest < t ? 'after' : 'here'); // before: the pool, if listed, is on a later page
    const read = async page => {
      if (res.calls >= SEARCH_MAX_CALLS) throw new SearchEnd(`not settled in ${SEARCH_MAX_CALLS} calls`);
      const r = await mega({ dexes: dex, page }, { looking_for: short(target.address), search: control ? 'control' : 'not in its window' });
      res.calls++;
      if (r.status !== 200) throw new SearchEnd(`megafilter did not answer page ${page} (HTTP ${r.status})`);
      const times = r.rows.map(x => x.created);
      if (times.some(x => !Number.isFinite(x))) throw new SearchEnd(`page ${page} has a pool with no creation time`);
      const f = { page, rows: r.rows.length, newest: times.length ? Math.max(...times) : null, oldest: times.length ? Math.min(...times) : null,
        ordered: times.every((x, i) => i === 0 || x <= times[i - 1]), has: r.rows.some(x => x.address === target.address) };
      known.set(page, f);
      res.pages_read.push({ page, at: iso(r.at), rows: f.rows, newest: iso(f.newest), oldest: iso(f.oldest), in_order: f.ordered, has_pool: f.has });
      if (!f.ordered) throw new SearchEnd(`page ${page} is not sorted by creation time`);
      return f;
    };
    const done = (outcome, why, page = null) => { res.outcome = outcome; res.why = why; res.page = page; return res; };
    // The pages from a to b, in page order (new pools push rows toward later pages; reading upward follows them),
    // widened by up to two pages each side until they span the pool's creation second. spans: they do.
    const readRound = async (a, b) => {
      const fs = [];
      for (let p = Math.max(1, a); p <= b; p++) { const f = await read(p); if (f.has) return { hit: f }; fs.push(f); if (f.rows < PAGE) break; }
      for (let k = 0; k < 2 && fs[0].page > 1 && !(fs[0].rows && fs[0].newest > t); k++) { const f = await read(fs[0].page - 1); if (f.has) return { hit: f }; fs.unshift(f); }
      for (let k = 0; k < 2 && fs[fs.length - 1].rows >= PAGE && !(fs[fs.length - 1].oldest < t); k++) { const f = await read(fs[fs.length - 1].page + 1); if (f.has) return { hit: f }; fs.push(f); }
      const top = fs[0], end = fs[fs.length - 1];
      return { spans: (top.page === 1 || (top.rows > 0 && top.newest > t)) && (end.rows < PAGE || end.oldest < t), from: top.page, to: end.page };
    };
    // "Not in the list" is only said after two such readings, both spanning its second, neither holding it.
    const settle = async (a, b) => {
      const one = await readRound(a, b);
      if (one.hit) return done('found', null, one.hit.page);
      const two = await readRound(one.from, one.to);
      if (two.hit) return done('found', null, two.hit.page);
      return one.spans && two.spans ? done('not in the list', `pages ${two.from} to ${two.to} span its creation second and do not hold it, read twice`)
        : done(CANT, 'the list moved during the search: the pages read do not span its creation second');
    };
    try {
      // where to start: pages read earlier for this list, with a page of margin (the list moves a row now and then)
      let lo = 0, hi = null, guess = null; // lo: the last page known to lie before the pool; hi: the first known to lie after
      const start = Math.max(1, Math.min(MAX_PAGE, hintPage(dex) || START_PAGE));
      for (const f of known.values()) { const w = where(f); if (w === 'before') lo = Math.max(lo, f.page - 1); else if (w === 'after') hi = hi === null ? f.page + 1 : Math.min(hi, f.page + 1); else guess = f.page; }
      if (hi !== null && hi <= lo) lo = Math.max(0, hi - 2); // old readings that disagree: start round them
      for (let i = 0; ; i++) {
        let p;
        if (guess !== null && guess > lo && (hi === null || guess < hi)) p = guess;
        else if (hi === null) p = lo === 0 ? start : lo < start ? lo * 2 : lo + Math.ceil(lo / 4); // nothing known beyond: from the list's last known length, a quarter further each time
        else if (hi - lo <= 1) return await settle(lo, hi); // no page left between: its second falls between two neighbours, or the list ended
        else {
          // by turns: where its creation time would sit between the nearest pages known either side, and the middle
          let a = null, b = null;
          for (const f of known.values()) { if (!f.rows) continue; const w = where(f); if (w === 'before' && f.page <= lo + 1 && (!a || f.page > a.page)) a = f; if (w === 'after' && f.page >= hi - 1 && (!b || f.page < b.page)) b = f; }
          const est = i % 2 === 0 && a && b && a.oldest > b.newest ? a.page + Math.round((a.oldest - t) / (a.oldest - b.newest) * (b.page - a.page)) : Math.floor((lo + hi) / 2);
          p = Math.min(hi - 1, Math.max(lo + 1, est));
        }
        guess = null;
        if (p > MAX_PAGE) return done(CANT, `not reached by page ${MAX_PAGE}`);
        const f = await read(p);
        if (f.has) return done('found', null, p);
        const w = where(f);
        if (w === 'before') lo = p;
        else if (w === 'after') hi = p;
        else return await settle(p - 1, p + 1); // its second lies on this page and it is not here: the neighbours too
      }
    } catch (e) {
      if (e instanceof SearchEnd) return done(CANT, e.message);
      done(CANT, `the search stopped: ${e instanceof Stop || e instanceof StepStop ? e.message : redact(e?.message || e).slice(0, 120)}`);
      throw e;
    }
  }

  try {
    // ---- the 25 now ----
    const curve = new Map(), swap = new Map(); // mint -> the pool CoinGecko returns at the derived address
    await runStep('tokens', 8, async into => { // 2 calls; the rest is room for retries
      const mints = jupiter.map(t => t.mint);
      const r = await cg(`/onchain/networks/solana/tokens/multi/${mints.join(',')}`, { include: 'top_pools' }, '/onchain/networks/solana/tokens/multi/{addresses}', { addresses: mints.length });
      into.tokens_multi_status = r.status;
      const inc = new Map((r.body?.included || []).filter(x => x.type === 'pool').map(x => [x.id, poolRow(x)]));
      const got = new Map((r.status === 200 ? r.body?.data || [] : []).map(x => [x.attributes?.address, x]));
      for (const t of toks) {
        const tok = got.get(t.mint);
        if (r.status !== 200) { t.read = 'failed'; continue; }
        if (!tok) { t.read = 'not returned'; continue; }
        t._tops = (tok.relationships?.top_pools?.data || []).map(x => inc.get(x.id)).filter(Boolean);
        const best = t._tops.reduce((a, b) => (!a || (b.reserve || 0) > (a.reserve || 0) ? b : a), null); // the pool with the most liquidity, as the script
        Object.assign(t, { read: 'returned', symbol: typeof tok.attributes?.symbol === 'string' ? tok.attributes.symbol.slice(0, 20) : null, v24: round(num(tok.attributes?.volume_usd?.h24)), reserve: best ? round(best.reserve) : null,
          top_pool: best ? { address: best.address, dex: best.dex, created: iso(best.created), v24: round(best.v24) } : null });
        t.rule_b = !(t.v24 >= BAR) ? 'under the volume bar' : t.reserve === null ? 'no pool' : t.reserve >= BAR ? 'passes'
          : t.reserve < UNKNOWN_BELOW ? 'liquidity under $10 by CoinGecko (the census would read Solana)' : 'under the liquidity bar';
      }
      into.returned = toks.filter(t => t.read === 'returned').length;
      const byAddr = new Map();
      for (const m of mints) { byAddr.set(curveOf(m), ['curve', m]); byAddr.set(pumpSwapPoolOf(m), ['swap', m]); }
      const p = await cg(`/onchain/networks/solana/pools/multi/${[...byAddr.keys()].join(',')}`, {}, '/onchain/networks/solana/pools/multi/{addresses}', { addresses: byAddr.size, derived: 'Pump.fun curves and PumpSwap pools' });
      into.pools_multi_status = p.status;
      if (p.status === 200) for (const x of (p.body?.data || []).map(poolRow)) { const k = byAddr.get(x.address); if (k) (k[0] === 'curve' ? curve : swap).set(k[1], x); }
      into.curves_returned = curve.size; into.derived_pumpswap_pools_returned = swap.size;
    });
    const identityRead = steps.tokens.pools_multi_status === 200;

    // what to look for
    for (const t of toks) {
      const c = curve.get(t.mint), s = swap.get(t.mint);
      t.pump_fun_curve = c ? { dex: c.dex, created: iso(c.created), v24: round(c.v24), moved_to: c.launchpad_details?.migrated_destination_pool_address ?? null } : null;
      if (t.read === 'failed' || t.read === undefined) { setCant(t, 'CoinGecko did not answer for the 25'); continue; }
      if (t.read !== 'returned') { setCant(t, 'CoinGecko does not return the token now'); continue; }
      if (!identityRead) { setCant(t, 'the derived curves were not read, so whether it is a Pump.fun launch is not known'); continue; }
      const inCut = c?.dex === 'pump-fun' && c.created >= SINCE;
      const mine = [...(t._tops || []), s, c].filter(p => p && (p.dex === 'pump-fun' || p.dex === 'pumpswap') && p.created >= SINCE && isKey(p.address))
        .filter((p, i, a) => a.findIndex(q => q.address === p.address) === i).sort((a, b) => (b.v24 || 0) - (a.v24 || 0));
      if (!inCut) {
        t.verdict = 'outside the cut'; t.why = c?.dex === 'pump-fun' ? 'launched before 1 Nov' : `no pump-fun pool at its derived curve address (Jupiter: ${t.jupiter_launchpad || 'no label'})`;
        const top = (t._tops || []).reduce((a, b) => (!a || (b.reserve || 0) > (a.reserve || 0) ? b : a), null);
        if (top && isKey(top.address) && top.dex && Number.isFinite(top.created) && top.v24 >= CLEAR * FLOOR) t._record = top; // measured, not judged
        continue;
      }
      const target = mine[0];
      if (!target || !(target.v24 >= FLOOR)) {
        const survivor = t.rule_b === 'passes' || t.rule_b.startsWith('liquidity under $10');
        if (survivor) setCant(t, `passes rule B on CoinGecko's figures, but its busiest Pump.fun or PumpSwap pool traded $${round(target?.v24) ?? 0} in 24 hours, under the floor (top pool on ${t.top_pool?.dex || 'no dex'}): its volume is on another dex, which the two lists can't show`);
        else { t.verdict = 'under the floor now'; t.why = `its busiest Pump.fun or PumpSwap pool traded $${round(target?.v24) ?? 0} in 24 hours; rule B: ${t.rule_b}`; }
        continue;
      }
      t._target = target;
      t.looked_for = { pool: target.address, dex: target.dex, created: iso(target.created), v24_before: round(target.v24), clearly_over_the_floor: target.v24 >= CLEAR * FLOOR, is_derived_pumpswap_pool: target.address === pumpSwapPoolOf(t.mint), is_curve: target.address === curveOf(t.mint) };
    }
    const wanted = toks.filter(t => t._target);
    steps.tokens.to_look_for = wanted.length;
    steps.tokens.by_first_test_verdict = tally(wanted, t => t.first_test ?? 'not in the first test');

    // ---- windows ----
    await runStep('windows', 70, async into => {
      into.window_seconds_each_side = WINDOW_S; into.requests = windowRequests;
      for (const t of wanted) { t.window = await lookWindow(t, t._target, WINDOW_PAGES); }
      // the others, for the measure only: a Raydium and a Meteora pool were "not listed" in the first test too
      for (const t of toks.filter(t => t._record)) { const w = await lookWindow(t, t._record, RECORD_PAGES); t.window_for_the_record = w; }
    });
    for (const t of wanted) if (!t.window) t.window = { outcome: CANT, why: 'not looked for: the step stopped before its turn', pages: 0 };

    // ---- pages: the pools the window did not hold, then controls ----
    const unfound = wanted.filter(t => t.window.outcome !== 'listed');
    const held = wanted.filter(t => t.window.outcome === 'listed').sort((a, b) => a._target.created - b._target.created);
    const controls = held.length <= CONTROLS ? held : [held[0], held[Math.floor((held.length - 1) / 2)], held[held.length - 1]]; // oldest, middle, newest
    await runStep('pages', Math.max(0, CAP - calls - 4), async into => {
      into.to_search = unfound.length; into.controls_planned = controls.length;
      for (const t of unfound) t.pages = await searchPages(t._target, false);
      for (const t of controls) t.control = await searchPages(t._target, true);
    });

    // ---- still over the floor after the search? ----
    const nowhere = unfound.filter(t => t.pages?.outcome === 'not in the list');
    if (nowhere.length) await runStep('reread', 4, async into => { // 1 call and its retries
      const r = await cg(`/onchain/networks/solana/pools/multi/${nowhere.map(t => t._target.address).join(',')}`, {}, '/onchain/networks/solana/pools/multi/{addresses}', { addresses: nowhere.length, why: 'pools found nowhere: their 24-hour volume after the search' });
      into.status = r.status;
      const got = new Map((r.status === 200 ? r.body?.data || [] : []).map(poolRow).map(x => [x.address, x]));
      for (const t of nowhere) t.looked_for.v24_after = r.status === 200 ? round(got.get(t._target.address)?.v24) : null;
      for (const t of nowhere) t.looked_for.reread = r.status === 200 ? (got.has(t._target.address) ? 'returned' : 'not returned') : 'failed';
    });

    // ---- by volume, deep ----
    await runStep('by_volume', VOLUME_PAGES.length + 3, async into => {
      into.list = `pumpswap, $${FLOOR} floor, created since 1 Nov, sorted by 24-hour volume`;
      into.pages = [];
      for (const page of VOLUME_PAGES) {
        const r = await mega({ dexes: 'pumpswap', sort: 'h24_volume_usd_desc', page });
        const v = r.rows.map(x => x.v24);
        into.pages.push({ page, status: r.status, rows: r.rows.length, top_v24: round(v[0]), last_v24: round(v[v.length - 1]), in_descending_order: v.every((x, i) => i === 0 || x <= v[i - 1]), under_floor: v.filter(x => x < FLOOR).length, ...(r.error ? { error: r.error } : {}) });
      }
    });
  } catch (e) {
    if (e instanceof Stop) stopped = e.message;
    else { stopped = `error: ${redact(e?.message || e).slice(0, 200)}`; console.log(`Probe stopped early: ${stopped}`); }
  } finally { step = null; }

  // ---- verdicts, gate, file, log ----
  for (const t of toks) {
    const target = t._target;
    delete t._tops; delete t._target; delete t._record;
    if (t.verdict) continue;
    if (!target) { setCant(t, 'not read: the run stopped before its turn'); continue; }
    if (t.window?.outcome === 'listed') { t.verdict = 'found in the window'; t.why = `megafilter lists its ${target.dex} pool within ${WINDOW_S} seconds of its creation (page ${t.window.found_on_page})`; continue; }
    const s = t.pages;
    if (!s) { setCant(t, `not in its window (${t.window?.why || t.window?.outcome || 'not looked for'}) and not searched for in the pages: the run stopped or ran out of calls`); continue; }
    if (s.outcome === 'found') { t.verdict = 'found in the pages'; t.why = `not in the window asked, but on page ${s.page} of the list the census would read`; continue; }
    if (s.outcome !== 'not in the list') { setCant(t, `not in its window; the page search: ${s.why}`); continue; }
    const before = t.looked_for.v24_before, after = t.looked_for.v24_after;
    if (t.looked_for.reread !== 'returned' || !Number.isFinite(after)) setCant(t, `in neither, but its volume after the search was not read ($${before} before)`);
    else if (before >= CLEAR * FLOOR && after >= CLEAR * FLOOR) { t.verdict = 'absent from both'; t.why = `its ${target.dex} pool traded $${before} in 24 hours before the search and $${after} after; ${s.why}`; }
    else setCant(t, `in neither, but its pool traded $${before} before the search and $${after} after: too near the $${FLOOR} floor to call`);
  }
  if (steps.windows) {
    const looked = toks.filter(t => t.window?.pages > 0), rec = toks.filter(t => t.window_for_the_record?.pages > 0);
    Object.assign(steps.windows, { looked_for: looked.length, listed: looked.filter(t => t.window.outcome === 'listed').length, not_in_the_window: looked.filter(t => t.window.outcome === 'not in the window').length,
      for_the_record: { about: 'tokens that are not Pump.fun launches, looked for the same way on their top pool\'s dex: measured, not judged', looked_for: rec.length, listed: rec.filter(t => t.window_for_the_record.outcome === 'listed').length, by_dex: tally(rec, t => `${t.window_for_the_record.dex}: ${t.window_for_the_record.outcome}`) } });
  }
  if (steps.pages) Object.assign(steps.pages, { searched: searches.filter(s => !s.control).length, found: searches.filter(s => !s.control && s.outcome === 'found').length, not_in_the_list: searches.filter(s => !s.control && s.outcome === 'not in the list').length,
    controls_run: searches.filter(s => s.control).length, controls_found: searches.filter(s => s.control && s.outcome === 'found').length,
    searches: searches.map(s => ({ pool: s.pool, dex: s.dex, control: s.control, outcome: s.outcome, page: s.page, calls: s.calls, ...(s.why ? { why: s.why } : {}) })) });
  out.api = { calls, cap: CAP, cap_reached: calls >= CAP, stopped, retries, calls_not_answered_200: failed, seconds: +((Date.now() - T0) / 1000).toFixed(1), by_step: byStep };
  out.gate = { about: `Gate 3 of the census test, decided again. ${CANT} is not a pass.`, jupiter_25: judgeFollowup(toks, searches) };
  out.age_filter = measureAgeFilter(windowRequests);
  { // the plainest measure: was the pool at the centre of its own window in the first page asked?
    const firsts = windowRequests.filter(r => r.page === 1 && r.status === 200);
    out.age_filter.centre_pool_on_first_page = `${firsts.filter(r => r.has_pool).length} of ${firsts.length} windows held the pool they were centred on, on the first page`;
  }
  const bv = steps.by_volume?.pages || [];
  out.by_volume = { about: 'Recorded only: whether megafilter sorted by 24-hour volume answers deep pages, for a second pass in another order.',
    evidence: bv.length ? bv.map(p => `page ${p.page}: ${p.status === 200 ? `${p.rows} pools${p.rows ? `, $${p.top_v24} to $${p.last_v24}` : ''}` : `HTTP ${p.status}`}`).join('; ') : 'not read',
    in_order_across_pages: bv.filter(p => p.rows).every((p, i, a) => p.in_descending_order && (i === 0 || p.top_v24 <= a[i - 1].last_v24)) && bv.some(p => p.rows) };
  const firstMissed = toks.filter(t => t.first_test === 'missed');
  out.first_test_misses = { about: 'The tokens the first test called missed, and what this run says of each.', count: firstMissed.length, now: tally(firstMissed, t => t.verdict), tokens: firstMissed.map(t => ({ mint: t.mint, symbol: t.symbol ?? null, verdict: t.verdict, why: t.why })) };
  out.tokens = toks;
  out.steps = steps;
  out.requests = requests;
  let text = JSON.stringify(out, null, 1);
  if (KEY.length >= 6 && text.includes(KEY)) { text = text.split(KEY).join('[redacted]'); console.log('The key was found in the output and removed before writing: look at the error texts.'); }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`Wrote ${OUT}: ${calls} calls of ${CAP} (${retries} retries, ${failed} not answered with 200), ${out.api.seconds} s${stopped ? `; STOPPED EARLY: ${stopped}` : ''}.`);
  console.log(`Gate 3 again, no unexplained miss among Jupiter's 25: ${String(out.gate.jupiter_25.result).toUpperCase()}. ${out.gate.jupiter_25.evidence}`);
  console.log(`Age filter: ${out.age_filter.evidence}. Direction: ${out.age_filter.direction}.`);
  console.log(`The first test's ${firstMissed.length} misses now: ${Object.entries(out.first_test_misses.now).map(([k, n]) => `${n} ${k}`).join(', ') || 'none to report'}.`);
  console.log(`Pages: ${steps.pages?.searched ?? 0} pools searched for by page (${steps.pages?.found ?? 0} found, ${steps.pages?.not_in_the_list ?? 0} not in the list), ${steps.pages?.controls_found ?? 0} of ${steps.pages?.controls_run ?? 0} controls found.`);
  console.log(`By volume: ${out.by_volume.evidence}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error('FAILED: ' + redactOut(e?.message || e).slice(0, 300)); process.exit(1); });
}
