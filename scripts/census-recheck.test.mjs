#!/usr/bin/env node
// Offline test of scripts/census-recheck.mjs: no network. A stand-in for CoinGecko and the Solana RPC (real account
// layouts for the pools lib/onchain-liquidity.js decodes, made-up pools and balances) built over the real 280 mints of
// data/census.json, each given a made-up fate whose verdict is known. The recheck runs in process with a stub fetch,
// and end to end as a command against the same stand-in on 127.0.0.1. Reference statistics: scipy 1.18.1
// (stats.fisher_exact, two-sided) and statsmodels 0.15.0 (proportion_confint, method 'wilson').
//
//   node scripts/census-recheck.test.mjs
// Reads data/census.json and data/registry.json, never writes them (checked); writes only to the system temp folder.

import { readFileSync, mkdtempSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recheck, wilson, fisherExact, compare, makeRedact, groupsOf, Refuse, EARLIEST, EXPECT, TOLERANCE, Z, scrubAddresses } from './census-recheck.mjs';
import { curveOf, pumpSwapPoolOf, b58encode } from './census-probe.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex');
const censusHash = sha('data/census.json'), registryHash = sha('data/registry.json');
// data/census-recheck.json holds a placeholder until the real run (complete false); the test must leave it as it was
const recheckHash = existsSync('data/census-recheck.json') ? sha('data/census-recheck.json') : null;
const censusText = readFileSync('data/census.json', 'utf8'), census = JSON.parse(censusText);
const registry = JSON.parse(readFileSync('data/registry.json', 'utf8')).tokens || {};

let pass = 0, failed = 0;
const check = (name, ok, extra = '') => { if (ok) pass++; else { failed++; console.log(`FAIL ${name}${extra ? `: ${extra}` : ''}`); } };
const near = (a, b, rel = 1e-9) => (a === b) || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-300));

// ---------------------------------------------------------------------------------------------
// 1. Statistics against scipy and statsmodels
// ---------------------------------------------------------------------------------------------
check('z is the 97.5% normal quantile', near(Z, 1.959963984540054, 1e-15));
const FISHER = [[[10, 18, 144, 98], 0.02509960390495681], [[3, 28, 200, 49], 6.992390478949849e-15], [[1, 30, 1, 248], 0.2095238095238095],
  [[12, 16, 144, 98], 0.10732749080194268], [[5, 5, 5, 5], 1], [[0, 28, 0, 242], 1], [[31, 0, 0, 249], 6.33980804359746e-42], [[10, 20, 30, 6], 4.486494577376064e-05]];
for (const [t, p] of FISHER) check(`Fisher ${t}`, near(fisherExact(...t), p, 1e-9), `${fisherExact(...t)} vs ${p}`);
check('Fisher of an empty table is 1', fisherExact(0, 0, 0, 0) === 1);
check('Fisher with one group empty is 1', fisherExact(0, 0, 10, 5) === 1);
const WILSON = [[10, 28, 0.2070582950773768, 0.541696934855722], [144, 242, 0.5321762695620298, 0.6549361899094639], [0, 31, 0, 0.110255395460436],
  [31, 31, 0.889744604539564, 1], [1, 249, 0.0007092860826813496, 0.02239396149364542], [12, 30, 0.24590628116801855, 0.5767963974667754]];
for (const [k, n, lo, hi] of WILSON) { const r = wilson(k, n); check(`Wilson ${k}/${n}`, near(r[0], lo, 1e-12) && near(r[1], hi, 1e-12), JSON.stringify(r)); }
check('Wilson of 0 of 0 is null', wilson(0, 0) === null);
{
  const c = compare({ n: 10, m: 28 }, { n: 144, m: 242 });
  check('compare: p under 0.05 with ranges overlapping does not differ', c.fisher_p < 0.05 && !c.ranges_apart && !c.differs);
  const e = compare({ n: 0, m: 0 }, { n: 0, m: 0 });
  check('compare: both groups empty gives p 1 and both_empty', e.fisher_p === 1 && e.both_empty && !e.differs && e.with_warning_signs.low === null);
}

// ---------------------------------------------------------------------------------------------
// 2. The groups
// ---------------------------------------------------------------------------------------------
const members = groupsOf(census);
check('groups 31 and 249', members.filter(x => x.group === 'with').length === 31 && members.filter(x => x.group === 'without').length === 249);
check('the token whose signs were not checked is in the group without', members.filter(x => x.row.ws === null).every(x => x.group === 'without'));
{
  const bad = JSON.parse(censusText); bad.still_trading[0].ws = ['authority'];
  let threw = null; try { groupsOf(bad); } catch (e) { threw = e; }
  check('a census with 32 signed tokens is refused', threw instanceof Refuse);
  const cut = JSON.parse(censusText); cut.span.launched_before = '2026-12-05T00:00:00.000Z';
  threw = null; try { groupsOf(cut); } catch (e) { threw = e; }
  check('a census with another cut is refused', threw instanceof Refuse);
}

// ---------------------------------------------------------------------------------------------
// 3. The stand-in world
// ---------------------------------------------------------------------------------------------
const PUMPSWAP = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA', PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', CLMM = 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', WSOL = 'So11111111111111111111111111111111111111112';
const SOL_USD = 100, NOW = EARLIEST + 13 * 3600e3; // 12 Dec, 10:41 UTC
const fake = s => b58encode(createHash('sha256').update(`shed-recheck-test:${s}`).digest());
const keyBytes = k => { const B = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n = 0n; for (const ch of k) n = n * 58n + BigInt(B.indexOf(ch)); const out = []; while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; } for (const ch of k) { if (ch === '1') out.push(0); else break; } return Buffer.concat([Buffer.alloc(32 - out.length), Buffer.from(out.reverse())]); };
const acct = (owner, data, lamports = 2039280) => ({ owner, data: [data.toString('base64'), 'base64'], lamports, executable: false, rentEpoch: 0, space: data.length });
function tokenAccount(mint, authority, amount) { const d = Buffer.alloc(165); keyBytes(mint).copy(d, 0); keyBytes(authority).copy(d, 32); d.writeBigUInt64LE(BigInt(amount), 64); d[108] = 1; return acct(TOKEN, d); }
function mintAccount(decimals) { const d = Buffer.alloc(82); d[44] = decimals; d[45] = 1; return acct(TOKEN, d); }
function pumpSwapPool(mint, baseVault, quoteVault) { const d = Buffer.alloc(300); Buffer.from('f19a6d0411b16dbc', 'hex').copy(d, 0); keyBytes(mint).copy(d, 43); keyBytes(WSOL).copy(d, 75); keyBytes(baseVault).copy(d, 139); keyBytes(quoteVault).copy(d, 171); return acct(PUMPSWAP, d); }
function pumpCurve(reserveLamports, complete) { const d = Buffer.alloc(100); Buffer.from('17b7f83760d8ac60', 'hex').copy(d, 0); d.writeBigUInt64LE(BigInt(reserveLamports), 32); d[48] = complete ? 1 : 0; return acct(PUMP, d, reserveLamports + 1461600); }

// fate -> { vol, sol (quote in the main pool), curve: true when it trades on its curve, chart (24-hour candle volume) ... }
const FATES = {
  pool_alive:   { vol: 20000, sol: 50, chart: 20000, want: 'still trading' },               // 2 x 50 SOL x $100 = $10,000
  pool_drained: { vol: 20000, sol: 10, chart: 20000, want: 'dropped off', why: 'liquidity under the bar (read on Solana)' },
  quiet:        { vol: 100, sol: 50, chart: 100, want: 'dropped off', why: 'under the volume bar (volume_usd.h24)' },
  curve_alive:  { vol: 8000, curveSol: 60, chart: 8000, want: 'still trading' },             // 60 SOL x $100 = $6,000, counted once
  unknown:      { vol: 20000, clmm: true, cgReserve: 50000, chart: 20000, want: 'liquidity unknown' },
  rpc_broken:   { vol: 20000, broken: true, cgReserve: 50000, chart: 20000, want: 'could not judge', why: 'liquidity read failed on the RPC (after a second try)' },
  candle_fail:  { vol: 20000, sol: 50, chartFails: true, want: 'could not judge', why: 'candles not read (OHLCV: HTTP 500)' },
  gone:         { gone: true, want: 'could not judge', why: 'not returned by tokens/multi, even with include_inactive_source' },
  inactive:     { inactiveOnly: true, vol: 0, sol: 1, chart: 0, want: 'dropped off', why: 'under the volume bar (volume_usd.h24)' },
  novol:        { vol: null, sol: 50, chart: 9000, want: 'still trading' },
  h24high:      { vol: 50000, sol: 50, chart: 1000, want: 'dropped off', why: 'under the volume bar on its candles' },
};
const PLAN = { // per group, fate counts in order
  with: { pool_alive: 8, pool_drained: 10, quiet: 5, curve_alive: 1, unknown: 2, rpc_broken: 1, h24high: 2, inactive: 1, novol: 1 },
  without: { pool_alive: 122, curve_alive: 20, novol: 2, pool_drained: 60, quiet: 30, h24high: 5, inactive: 3, unknown: 4, rpc_broken: 1, candle_fail: 1, gone: 1 },
};
function buildWorld(plan, tweak = {}) {
  const fates = new Map();
  for (const g of ['with', 'without']) {
    const ms = members.filter(x => x.group === g).map(x => x.row.m), seq = Object.entries(plan[g]).flatMap(([f, n]) => Array(n).fill(f));
    if (seq.length !== ms.length) throw new Error(`plan for ${g}: ${seq.length} fates for ${ms.length} tokens`);
    ms.forEach((m, i) => fates.set(m, seq[i]));
  }
  const accounts = new Map([[WSOL, mintAccount(9)]]), broken = new Set(), info = new Map();
  for (const [m, f] of fates) {
    const F = FATES[f], curve = curveOf(m), main = F.curveSol ? curve : fake(`pool:${m}`);
    info.set(m, { fate: f, F, curve, main });
    if (F.curveSol) { accounts.set(curve, pumpCurve(F.curveSol * 1e9, false)); continue; }
    accounts.set(curve, pumpCurve(0, true)); // migrated: closed
    if (F.broken) { broken.add(main); continue; }
    if (F.clmm) { accounts.set(main, acct(CLMM, Buffer.alloc(1544))); continue; }
    if (F.sol !== undefined) {
      const bv = fake(`bv:${m}`), qv = fake(`qv:${m}`);
      accounts.set(main, pumpSwapPool(m, bv, qv)); accounts.set(bv, tokenAccount(m, main, 1e12)); accounts.set(qv, tokenAccount(WSOL, main, F.sol * 1e9));
    }
  }
  return { fates, info, accounts, broken, calls: { cg: 0, rpc: 0, cgPaths: [] }, ...tweak };
}
const candles = (now, total) => (total > 0 ? Array.from({ length: 6 }, (_, k) => [Math.floor((now - 4 * 3600e3 * (k + 1) + 30 * 60e3) / 1000), 1, 1, 1, 1, total / 6]) : []);
const json = (status, body) => ({ status, body: typeof body === 'string' ? body : JSON.stringify(body) });
// One request to the stand-in: { status, body }.
function handle(W, url, init) {
  const u = new URL(url);
  if (u.pathname.endsWith('/rpc')) {
    W.calls.rpc++;
    if (W.rpcDown) return json(500, 'down');
    const req = JSON.parse(init.body);
    if (req.method !== 'getMultipleAccounts') return json(200, { jsonrpc: '2.0', id: req.id, error: { code: -32601, message: 'no' } });
    const value = req.params[0].map(k => (W.broken.has(k) ? { owner: 'x', data: 'not a list' } : W.accounts.get(k) ?? null));
    return json(200, { jsonrpc: '2.0', id: req.id, result: { context: { slot: 400000000 }, value } });
  }
  W.calls.cg++; W.calls.cgPaths.push(u.pathname);
  if (u.searchParams.has('x_cg_pro_api_key')) return json(400, 'key in the query');
  if (W.cgEcho) return json(401, `bad key ${init?.headers?.['x-cg-pro-api-key']}`);
  const p = u.pathname.replace(/^.*\/api\/v3/, '');
  let m;
  if ((m = p.match(/^\/onchain\/networks\/solana\/pools\/multi\/(.+)$/))) {
    const want = new Set(m[1].split(','));
    const data = [...W.info.values()].filter(x => want.has(x.curve)).map(x => ({ id: `solana_${x.curve}`, type: 'pool', attributes: { address: x.curve, launchpad_details: { completed: !x.F.curveSol, migrated_destination_pool_address: x.F.curveSol ? null : x.main } } }));
    return json(200, { data });
  }
  if ((m = p.match(/^\/onchain\/networks\/solana\/tokens\/multi\/(.+)$/))) {
    const inactive = u.searchParams.get('include_inactive_source') === 'true', data = [], included = [];
    for (const mint of m[1].split(',')) {
      const x = W.info.get(mint); if (!x || x.F.gone || (x.F.inactiveOnly && !inactive)) continue;
      data.push({ id: `solana_${mint}`, type: 'token', attributes: { address: mint, volume_usd: { h24: x.F.vol === null ? null : String(x.F.vol) } }, relationships: { top_pools: { data: [{ id: `solana_${x.main}`, type: 'pool' }] } } });
      const reserve = x.F.cgReserve ?? (x.F.curveSol ? 40000 : 2 * (x.F.sol ?? 0) * SOL_USD);
      included.push({ id: `solana_${x.main}`, type: 'pool', attributes: { address: x.main, reserve_in_usd: String(reserve), volume_usd: { h24: String(x.F.vol ?? 0) } },
        ...(W.quoted?.has(mint) ? { relationships: { base_token: { data: { id: `solana_${fake(`other:${mint}`)}`, type: 'token' } }, quote_token: { data: { id: `solana_${mint}`, type: 'token' } } } } : {}) });
    }
    return json(200, { data, included });
  }
  if ((m = p.match(/^\/onchain\/simple\/networks\/solana\/token_price\/(.+)$/))) {
    if (W.priceDown) return json(500, 'down');
    return json(200, { data: { attributes: { token_prices: Object.fromEntries(m[1].split(',').filter(a => a === WSOL).map(a => [a, String(SOL_USD)])) } } });
  }
  if ((m = p.match(/^\/onchain\/networks\/solana\/tokens\/([^/]+)\/pools$/))) {
    const x = W.info.get(m[1]); if (!x) return json(404, {});
    return json(200, { data: [{ id: `solana_${x.main}`, type: 'pool', attributes: { address: x.main } }] });
  }
  if ((m = p.match(/^\/onchain\/networks\/solana\/tokens\/([^/]+)\/ohlcv\/hour$/))) {
    const x = W.info.get(m[1]); if (!x) return json(404, {});
    if (x.F.chartFails) return json(500, 'down');
    return json(200, { data: { attributes: { ohlcv_list: candles(W.now(), x.F.chart) } } });
  }
  if ((m = p.match(/^\/onchain\/networks\/solana\/pools\/([^/]+)\/ohlcv\/hour$/))) {
    const x = [...W.info.values()].find(y => y.main === m[1] || y.curve === m[1]);
    if (!x) return json(404, {});
    return json(200, { data: { attributes: { ohlcv_list: x.main === m[1] ? candles(W.now(), x.F.chart) : [] } } }); // the main pool is the chart's own
  }
  return json(404, { error: 'not stubbed' });
}
const stubFetch = W => async (url, init = {}) => { const r = handle(W, String(url), init); return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json' } }); };
const KEY = 'test-cg-key-0123456789';
async function runIn(W, extra = {}) {
  const realStart = Date.now(), at = extra.at ?? NOW;
  W.now = () => at + (Date.now() - realStart);
  const logs = [];
  const out = await recheck({ census, censusText, registry, fetch: stubFetch(W), cgBase: 'http://127.0.0.1:9/api/v3', key: KEY, rpcUrl: 'http://127.0.0.1:9/rpc', stub: true, pauses: false,
    now: W.now, say: s => logs.push(s), redact: makeRedact([KEY]), ...extra });
  return { out, logs };
}
const expectedCounts = plan => {
  const per = g => { const c = { still_trading: 0, dropped_off: 0, liquidity_unknown: 0, could_not_judge: 0 };
    for (const [f, n] of Object.entries(plan[g])) c[{ 'still trading': 'still_trading', 'dropped off': 'dropped_off', 'liquidity unknown': 'liquidity_unknown', 'could not judge': 'could_not_judge' }[FATES[f].want]] += n;
    return { ...c, m: c.still_trading + c.dropped_off }; };
  return { with: per('with'), without: per('without') };
};

// ---------------------------------------------------------------------------------------------
// 4. The normal run
// ---------------------------------------------------------------------------------------------
{
  const W = buildWorld(PLAN), { out } = await runIn(W), E = expectedCounts(PLAN);
  const C = out.counts;
  check('normal: complete', out.complete === true, JSON.stringify(out.incomplete_because));
  for (const [g, k] of [['with', 'with_warning_signs'], ['without', 'without_warning_signs']]) {
    for (const f of ['still_trading', 'dropped_off', 'liquidity_unknown', 'could_not_judge', 'm']) check(`normal: ${g} ${f} ${E[g][f]}`, C[k][f] === E[g][f], `got ${C[k][f]}`);
    check(`normal: ${g} at_cut`, C[k].at_cut === (g === 'with' ? 31 : 249));
  }
  check('normal: signs_not_checked_at_cut is 1 in the group without', C.without_warning_signs.signs_not_checked_at_cut === 1);
  let wrong = out.tokens.filter(t => t.r !== FATES[W.fates.get(t.m)].want || (FATES[W.fates.get(t.m)].why && t.why !== FATES[W.fates.get(t.m)].why));
  check('normal: every token has its expected verdict and reason', !wrong.length, wrong.slice(0, 3).map(t => `${W.fates.get(t.m)} -> ${t.r} (${t.why})`).join('; '));
  check('normal: 280 rows, one per mint', out.tokens.length === 280 && new Set(out.tokens.map(t => t.m)).size === 280);
  const s = out.stats.main, ref = compare({ n: E.with.still_trading, m: E.with.m }, { n: E.without.still_trading, m: E.without.m });
  check('normal: main stats as compare() of the expected counts', JSON.stringify(s) === JSON.stringify(ref));
  check('normal: main p as scipy (10 of 28 against 144 of 242)', E.with.still_trading === 10 && E.with.m === 28 && E.without.still_trading === 144 && E.without.m === 242 && near(s.fisher_p, 0.02509960390495681, 1e-9));
  check('normal: Wilson bounds as statsmodels', near(s.with_warning_signs.low, 0.2070582950773768, 1e-12) && near(s.without_warning_signs.high, 0.6549361899094639, 1e-12));
  check('normal: unknown as trading = 12 of 30 and 148 of 246', s && out.stats.unknown_as_trading.with_warning_signs.n === 12 && out.stats.unknown_as_trading.with_warning_signs.m === 30 && out.stats.unknown_as_trading.without_warning_signs.n === 148 && out.stats.unknown_as_trading.without_warning_signs.m === 246);
  check('normal: unknown as not trading = 10 of 30 and 144 of 246', out.stats.unknown_as_not_trading.with_warning_signs.n === 10 && out.stats.unknown_as_not_trading.with_warning_signs.m === 30 && out.stats.unknown_as_not_trading.without_warning_signs.m === 246);
  check('normal: p under 0.05 but ranges overlap, so signs_tell is false', s.fisher_p < 0.05 && !s.ranges_apart && out.stats.signs_tell === false);
  check('normal: level 0.95', out.stats.level === 0.95 && out.headline.level === 0.95);
  check('normal: headline as stats and counts', out.headline.with_warning_signs.n === 10 && out.headline.with_warning_signs.m === 28 && out.headline.with_warning_signs.at_cut === 31 && out.headline.without_warning_signs.at_cut === census.headline.m - 31
    && out.headline.fisher_p === s.fisher_p && out.headline.with_warning_signs.low === s.with_warning_signs.low && out.headline.checked_at === out.recheck.checked_at && out.headline.signs_tell === out.stats.signs_tell);
  check('normal: checked_at is the end of the run, after the start', Date.parse(out.recheck.checked_at) >= Date.parse(out.recheck.started_at));
  check('normal: rule matches the census', out.rule.rule_check.matches === true, JSON.stringify(out.rule.rule_check.differences));
  check('normal: the inactive tokens came back with the flag', C.steps.tokens.returned_only_with_inactive_source === 4);
  check('normal: CoinGecko calls under the cap and the estimate', out.api.coingecko_calls <= 1500 && out.api.coingecko_calls < 700, `${out.api.coingecko_calls}`);
  check('normal: RPC calls under the estimate', out.api.rpc_calls <= 130, `${out.api.rpc_calls}`);
  check('normal: no key in the output', !JSON.stringify(out).includes(KEY));
  check('normal: attribution as the census', /CoinGecko API \(GeckoTerminal onchain endpoints\)/.test(out.attribution));
  check('normal: census sha256 recorded', out.census.sha256 === censusHash);
  check('normal: own-market report, no pool sides in the replies, nothing changes', C.own_market && C.own_market.compared === 276 && C.own_market.with_foreign_pool === 0 && C.own_market.changed === 0, JSON.stringify(C.own_market && { ...C.own_market, about: undefined }));
  console.log(`normal run: ${out.api.coingecko_calls} CoinGecko calls (${JSON.stringify(out.api.by_step)}), ${out.api.rpc_calls} RPC calls`);
}

// The own-market report (design edit 67): one token still trading whose only pool is named with it as the quote of
// another token. The verdicts keep the census's rule; the report says that token would drop off under the new one.
{
  const W = buildWorld(PLAN), first = members.find(x => x.group === 'with' && W.fates.get(x.row.m) === 'pool_alive').row.m;
  W.quoted = new Set([first]);
  const { out, logs } = await runIn(W), E = expectedCounts(PLAN), O = out.counts.own_market;
  check('own market: the verdicts keep the census rule', out.counts.with_warning_signs.still_trading === E.with.still_trading && out.tokens.find(t => t.m === first).r === 'still trading');
  check('own market: one token with a foreign pool, one verdict changed, still trading to dropped off, with signs', O.with_foreign_pool === 1 && O.foreign_pools === 1 && O.changed === 1 && O.changed_with === 1 && O.changes['still trading -> dropped off'] === 1, JSON.stringify({ ...O, about: undefined }));
  check('own market: the report line says so', logs.some(l => /^Own-market rule \(design edit 67\), not used for these counts: .*it would change 1 verdict \(1 still trading -> dropped off; 1 with warning signs, 0 without\)/.test(l)), logs.filter(l => /Own-market/.test(l)).join(' | '));
  check('own market: no new top-level key', JSON.stringify(Object.keys(out)) === JSON.stringify(['generated_at', 'complete', 'incomplete_because', 'purpose', 'attribution', 'census', 'recheck', 'headline', 'rule', 'method', 'counts', 'stats', 'api', 'tokens']));
}

// ---------------------------------------------------------------------------------------------
// 5. Failures beyond tolerance, caps, a broken RPC, the date
// ---------------------------------------------------------------------------------------------
{
  const plan = JSON.parse(JSON.stringify(PLAN)); plan.with.pool_alive -= 1; plan.with.rpc_broken += 1; // 2 could not judge with signs
  const { out } = await runIn(buildWorld(plan));
  check('tolerance: 2 could not judge with signs makes it not complete', out.complete === false && out.counts.with_warning_signs.could_not_judge === 2 && out.incomplete_because.some(x => /with warning signs could not be judged/.test(x)));
  check('tolerance: they are outside N and M', out.counts.with_warning_signs.m === 28 - 1 && out.stats.signs_tell === false);
}
{
  const plan = JSON.parse(JSON.stringify(PLAN)); plan.without.pool_alive -= 2; plan.without.gone += 2; // 5 could not judge without
  const { out } = await runIn(buildWorld(plan));
  check(`tolerance: ${TOLERANCE.without + 1} could not judge without signs makes it not complete`, out.complete === false && out.counts.without_warning_signs.could_not_judge === 5);
}
for (const cap of [3, 15, 40, 200]) {
  const W = buildWorld(PLAN), { out } = await runIn(W, { cap });
  check(`CoinGecko cap ${cap}: never passed`, W.calls.cg <= cap && out.api.coingecko_calls <= cap, `${W.calls.cg}`);
  check(`CoinGecko cap ${cap}: not complete, every token has a result`, out.complete === false && out.tokens.every(t => t.r) && out.incomplete_because.some(x => /call cap/.test(x)));
  const st = out.counts.with_warning_signs.still_trading + out.counts.without_warning_signs.still_trading;
  check(`CoinGecko cap ${cap}: never more still trading than the truth`, st <= 10 + 144);
}
{
  const W = buildWorld(PLAN), { out } = await runIn(W, { rpcCap: 50 });
  check('RPC cap 50: no read, never passed, not complete', W.calls.rpc <= 50 && out.complete === false && out.counts.with_warning_signs.still_trading === 0 && out.tokens.some(t => t.why === 'liquidity not read (RPC cap or time limit)'));
}
{
  const W = buildWorld(PLAN, { rpcDown: true }), { out } = await runIn(W);
  check('RPC down: most reads failed, those tokens could not be judged, not complete', out.complete === false && out.counts.steps.liquidity.most_failed === true && out.counts.with_warning_signs.still_trading === 0 && out.tokens.filter(t => t.why === 'liquidity: most reads on Solana failed this run').length > 100);
  check('RPC down: the tokens under the volume bar are still judged dropped', out.counts.with_warning_signs.dropped_off >= 6);
}
{
  const W = buildWorld(PLAN, { priceDown: true }), { out } = await runIn(W);
  check('token_price down: pools with SOL fail, curves unpriced count as could not judge, nothing passes', out.counts.with_warning_signs.still_trading === 0 && out.complete === false);
}
{
  const W = buildWorld(PLAN, { cgEcho: true }), { out, logs } = await runIn(W);
  check('refused key: stops after 5, not complete', out.complete === false && W.calls.cg <= 25 && /refused the key/.test(out.api.coingecko_stopped || ''));
  check('refused key echoing itself: never in logs or output', !logs.join('\n').includes(KEY) && !JSON.stringify(out).includes(KEY));
}
{
  const W = buildWorld(PLAN); let threw = null;
  try { await runIn(W, { at: EARLIEST - 60e3 }); } catch (e) { threw = e; }
  check('a minute before 11 Dec 21:41 UTC: refused, no call made', threw instanceof Refuse && W.calls.cg === 0 && W.calls.rpc === 0 && /Too early/.test(threw.message));
  const W2 = buildWorld(PLAN), { out } = await runIn(W2, { at: EARLIEST });
  check('at 11 Dec 21:41 UTC exactly: runs', out.complete === true);
}
{
  // signs that tell: almost every token with signs dropped off
  const plan = JSON.parse(JSON.stringify(PLAN)); plan.with = { pool_alive: 2, pool_drained: 20, quiet: 6, unknown: 2, rpc_broken: 1 };
  const { out } = await runIn(buildWorld(plan));
  const ok = [out.stats.main, out.stats.unknown_as_trading, out.stats.unknown_as_not_trading].every(c => c.differs && c.direction === 'fewer with signs still trading');
  check('signs that tell: signs_tell true, all three ways, fewer with signs still trading', out.complete && ok && out.stats.signs_tell === true, JSON.stringify(out.stats.main.fisher_p));
}
{
  // every token unknown or dropped before judging: both groups with M 0
  const plan = { with: { unknown: 31 }, without: { unknown: 249 } };
  const { out } = await runIn(buildWorld(plan));
  check('both groups empty: p 1, both_empty, signs_tell false', out.stats.main.fisher_p === 1 && out.stats.both_empty === true && out.stats.signs_tell === false && out.stats.main.with_warning_signs.low === null);
}
// ---------------------------------------------------------------------------------------------
// 5b. The dry run: any day, the whole path, and nothing about the result in what it prints or returns
// ---------------------------------------------------------------------------------------------
// Words and keys that would carry a result. A dry run's lines and report must hold none of them.
const OUTCOME_WORDS = /still trading|dropped off|liquidity unknown|fisher|signs_tell|signs tell|wilson|\bshare\b|\bp \d|\d+ of \d+ (still|with|without)/i;
const OUTCOME_KEYS = new Set(['still_trading', 'dropped_off', 'liquidity_unknown', 'could_not_judge', 'n', 'm', 'share', 'low', 'high', 'fisher_p', 'signs_tell', 'direction', 'differs',
  'headline', 'stats', 'counts', 'tokens', 'main', 'r', 'why', 'v24', 'l', 'lq', 'dropped_by_reason', 'own_market', 'changes']);
const keysOf = (o, into = []) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { into.push(k); keysOf(v, into); } return into; };
const ADDRESS = /[1-9A-HJ-NP-Za-km-z]{32,44}/;
const DRY_AT = Date.parse('2026-12-08T03:00:00Z'); // before the real run's date
const dryIn = (W, at = DRY_AT, extra = {}) => runIn(W, { at, now: () => at, dryRun: true, secrets: [KEY], ...extra });
const clean = (name, { out, logs }) => {
  const text = logs.join('\n'), bad = keysOf(out).filter(k => OUTCOME_KEYS.has(k));
  check(`dry run, ${name}: no outcome word in its lines`, !OUTCOME_WORDS.test(text), (text.match(OUTCOME_WORDS) || [])[0]);
  check(`dry run, ${name}: no outcome key in its report`, !bad.length, bad.join(', '));
  check(`dry run, ${name}: no address and no key in its lines or report`, !ADDRESS.test(text) && !ADDRESS.test(JSON.stringify(out)) && !text.includes(KEY) && !JSON.stringify(out).includes(KEY));
};
{
  const W = buildWorld(PLAN), r = await dryIn(W);
  check('dry run: runs before 11 Dec 21:41 UTC, with real calls', r.out.dry_run === true && W.calls.cg > 100 && W.calls.rpc > 5, `${W.calls.cg} ${W.calls.rpc}`);
  check('dry run: every stage completed, output built and not written', Object.values(r.out.stages).every(v => v === 'completed' || v === 'built in memory, not written') && r.out.output.built && r.out.output.keys_as_expected
    && r.out.output.token_rows === 280 && r.out.output.every_token_has_a_verdict && r.out.output.statistics_computed && r.out.output.no_secret_in_it && r.out.output.written === false, JSON.stringify(r.out.stages));
  check('dry run: would be complete', r.out.would_be_complete === true && !r.out.not_complete_because.length);
  check('dry run: inputs 31 and 249, ages set', r.out.inputs.with_warning_signs.size === 31 && r.out.inputs.without_warning_signs.size === 249 && r.out.inputs.with_warning_signs.days_since_launch.min > 0
    && r.out.inputs.without_warning_signs.days_since_launch.max >= r.out.inputs.without_warning_signs.days_since_launch.median);
  check('dry run: calls rounded up', r.out.api.coingecko_calls_at_most % 50 === 0 && r.out.api.coingecko_calls_at_most >= W.calls.cg && r.out.api.rpc_calls_at_most % 25 === 0 && r.out.api.rpc_calls_at_most >= W.calls.rpc);
  check('dry run: the stage lines and summary are printed', r.logs.some(l => /^DRY RUN of the recheck/.test(l)) && r.logs.filter(l => /^Stage /.test(l)).length === 5 && r.logs.some(l => /^A real run with these results would be COMPLETE/.test(l)), r.logs.join(' | '));
  clean('normal', r);
  // the same tokens with other fates swapped between the groups: the result differs, the dry run's lines and report do not
  const swapped = JSON.parse(JSON.stringify(PLAN)); swapped.with.pool_alive += 10; swapped.with.pool_drained -= 10; swapped.without.pool_alive -= 10; swapped.without.pool_drained += 10;
  const real = (await runIn(buildWorld(swapped))).out, realA = (await runIn(buildWorld(PLAN))).out;
  check('dry run: the swapped world has another result', realA.counts.with_warning_signs.still_trading === 10 && real.counts.with_warning_signs.still_trading === 20 && real.stats.main.fisher_p !== realA.stats.main.fisher_p);
  const r2 = await dryIn(buildWorld(swapped));
  check('dry run: same lines whatever the result', r2.logs.join('\n') === r.logs.join('\n'), r2.logs.filter((l, i) => l !== r.logs[i]).join(' | '));
  check('dry run: same report whatever the result', JSON.stringify(r2.out) === JSON.stringify(r.out));
}
{
  const W = buildWorld(PLAN, { rpcDown: true }), r = await dryIn(W);
  check('dry run, RPC down: says it would not be complete, and why', r.out.would_be_complete === false && r.out.not_complete_because.includes('most reads on Solana failed') && r.logs.some(l => /would be NOT COMPLETE/.test(l)));
  clean('RPC down', r);
  const W2 = buildWorld(PLAN), r2 = await dryIn(W2, DRY_AT, { cap: 40 });
  check('dry run, CoinGecko cap 40: a stage stopped, never passed the cap', W2.calls.cg <= 40 && Object.values(r2.out.stages).some(v => /^stopped: CoinGecko call cap of 40/.test(v)) && r2.out.would_be_complete === false, JSON.stringify(r2.out.stages));
  clean('cap 40', r2);
  const W3 = buildWorld(PLAN, { cgEcho: true }), r3 = await dryIn(W3);
  check('dry run, a refused key echoing itself: never in its lines or report', !r3.logs.join('\n').includes(KEY) && !JSON.stringify(r3.out).includes(KEY) && r3.out.would_be_complete === false);
  clean('refused key', r3);
}
check('scrubAddresses: a mint becomes [address]', scrubAddresses(`x ${members[0].row.m} y`) === 'x [address] y');
const W0 = buildWorld(PLAN); let threw0 = null;
try { await runIn(W0, { at: DRY_AT }); } catch (e) { threw0 = e; }
check('the real run on 8 Dec is still refused, no call made', threw0 instanceof Refuse && W0.calls.cg === 0 && W0.calls.rpc === 0);

check('redact: key, keyed RPC URL and host removed', (() => { const r = makeRedact([KEY, 'https://mainnet.helius-rpc.com/?api-key=abcdef123456', 'abcdef123456']); const t = r(`x ${KEY} https://mainnet.helius-rpc.com/?api-key=abcdef123456 mainnet.helius-rpc.com api-key=zzz`); return !t.includes(KEY) && !t.includes('abcdef123456') && !/helius/i.test(t) && !t.includes('zzz'); })());

// ---------------------------------------------------------------------------------------------
// 6. The command, end to end, against the stand-in on 127.0.0.1
// ---------------------------------------------------------------------------------------------
const W = buildWorld(PLAN);
W.now = () => Date.parse(process.env.__unused || '') || NOW; // replaced per run below
const server = createServer((req, res) => {
  let body = ''; req.on('data', c => (body += c)); req.on('end', () => {
    const r = handle(W, `http://127.0.0.1${req.url}`, { body, headers: { 'x-cg-pro-api-key': req.headers['x-cg-pro-api-key'] } });
    res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(r.body);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port, BASE = `http://127.0.0.1:${PORT}/api/v3`, RPC = `http://127.0.0.1:${PORT}/rpc`;
const TMP = mkdtempSync(join(tmpdir(), 'shed-recheck-'));
const run = (args, env = {}) => new Promise(done => {
  const clean = { ...process.env }; delete clean.RECHECK_NOW; delete clean.GITHUB_ACTIONS; delete clean.COINGECKO_API_KEY; delete clean.SOLANA_RPC_URL;
  const p = spawn(process.execPath, ['scripts/census-recheck.mjs', ...args], { cwd: ROOT, env: { ...clean, ...env } });
  let out = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d)); p.on('close', code => done({ code, out }));
});
const at = iso => { const t0 = Date.now(), base = Date.parse(iso); W.now = () => base + (Date.now() - t0); return iso; };
{
  const outFile = join(TMP, 'r.json');
  let r = await run(['--base', BASE, '--rpc-base', RPC, '--out', outFile], { COINGECKO_API_KEY: KEY, RECHECK_NOW: at('2026-12-10T12:00:00Z') });
  check('command: refused before the date, nothing written', r.code === 1 && /Too early/.test(r.out) && !existsSync(outFile));
  r = await run([], { COINGECKO_API_KEY: KEY, RECHECK_NOW: '2026-12-12T00:00:00Z' });
  check('command: RECHECK_NOW refused outside a stub test', r.code === 1 && /RECHECK_NOW is for the offline test/.test(r.out));
  r = await run(['--base', BASE, '--rpc-base', RPC, '--out', outFile], { COINGECKO_API_KEY: KEY, RECHECK_NOW: '2026-12-12T00:00:00Z', GITHUB_ACTIONS: 'true' });
  check('command: RECHECK_NOW refused in GitHub Actions', r.code === 1 && /RECHECK_NOW/.test(r.out) && !existsSync(outFile));
  r = await run(['--base', 'https://pro-api.coingecko.com/api/v3', '--rpc-base', RPC, '--out', outFile], { COINGECKO_API_KEY: KEY, RECHECK_NOW: '2026-12-12T00:00:00Z' });
  check('command: a stub that is not loopback is refused', r.code === 1 && /loopback|127\.0\.0\.1/.test(r.out));
  r = await run(['--base', BASE, '--rpc-base', RPC, '--out', 'data/census-recheck.json'], { COINGECKO_API_KEY: KEY, RECHECK_NOW: '2026-12-12T00:00:00Z' });
  check('command: a test never writes data/census-recheck.json', r.code === 1 && /never writes data\/census-recheck\.json/.test(r.out));
  r = await run(['--base', BASE, '--rpc-base', RPC, '--out', 'data/census.json'], { COINGECKO_API_KEY: KEY, RECHECK_NOW: '2026-12-12T00:00:00Z' });
  check('command: --out data/census.json is refused', r.code === 1);
  r = await run(['--base', BASE, '--rpc-base', RPC, '--out', outFile], { RECHECK_NOW: at('2026-12-12T00:00:00Z') });
  check('command: a missing key is refused', r.code === 1 && /Missing COINGECKO_API_KEY/.test(r.out));
  r = await run(['--base', BASE, '--rpc-base', RPC, '--out', outFile], { COINGECKO_API_KEY: KEY, RECHECK_NOW: at('2026-12-12T00:00:00Z') });
  const file = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '{}', o = JSON.parse(file);
  check('command: writes a complete result', r.code === 0 && o.complete === true, r.out.slice(-400));
  check('command: counts as in process', o.counts?.with_warning_signs?.still_trading === 10 && o.counts?.without_warning_signs?.m === 242);
  check('command: the file says it is a test', /A TEST against a local stub/.test(o.purpose || ''));
  check('command: the key in neither the log nor the file', !r.out.includes(KEY) && !file.includes(KEY));
  check('command: top-level keys', JSON.stringify(Object.keys(o)) === JSON.stringify(['generated_at', 'complete', 'incomplete_because', 'purpose', 'attribution', 'census', 'recheck', 'headline', 'rule','method', 'counts', 'stats', 'api', 'tokens']));
  r = await run(['--base', BASE, '--rpc-base', RPC, '--out', outFile], { COINGECKO_API_KEY: KEY, RECHECK_NOW: at('2026-12-12T01:00:00Z') });
  check('command: a complete result is not overwritten', r.code === 1 && /already holds a complete recheck/.test(r.out));
}
{
  // the dry run as a command: before the date, no file, nothing about the result in its log
  const tmpBefore = JSON.stringify(readdirSync(TMP).sort());
  const dryOk = (name, r) => {
    check(`command dry run, ${name}: exits 0 and says it wrote nothing`, r.code === 0 && /^DRY RUN of the recheck/m.test(r.out) && /Dry run finished: nothing written\./.test(r.out) && /would be COMPLETE/.test(r.out), r.out.slice(-600));
    check(`command dry run, ${name}: no outcome word, address or key in the log`, !OUTCOME_WORDS.test(r.out) && !ADDRESS.test(r.out) && !r.out.includes(KEY), (r.out.match(OUTCOME_WORDS) || r.out.match(ADDRESS) || [])[0]);
    check(`command dry run, ${name}: no file written`, JSON.stringify(readdirSync(TMP).sort()) === tmpBefore);
  };
  dryOk('--dry-run on 8 Dec', await run(['--dry-run', '--base', BASE, '--rpc-base', RPC], { COINGECKO_API_KEY: KEY, RECHECK_NOW: at('2026-12-08T03:00:00Z') }));
  dryOk('DRY_RUN=1, --out given', await run(['--base', BASE, '--rpc-base', RPC, '--out', join(TMP, 'dry.json')], { COINGECKO_API_KEY: KEY, DRY_RUN: '1', RECHECK_NOW: at('2026-12-08T03:00:00Z') }));
  dryOk('--out data/census-recheck.json', await run(['--dry-run', '--base', BASE, '--rpc-base', RPC, '--out', 'data/census-recheck.json'], { COINGECKO_API_KEY: KEY, RECHECK_NOW: at('2026-12-08T03:00:00Z') }));
  // in GitHub Actions: no stub clock, so today's real clock, before the date
  at(new Date().toISOString());
  dryOk('in Actions on the real clock', await run(['--dry-run', '--base', BASE, '--rpc-base', RPC], { COINGECKO_API_KEY: KEY, GITHUB_ACTIONS: 'true' }));
  const r = await run(['--base', BASE, '--rpc-base', RPC, '--out', join(TMP, 'real.json')], { COINGECKO_API_KEY: KEY, RECHECK_NOW: at('2026-12-08T03:00:00Z') });
  check('command: without --dry-run, 8 Dec is still refused', r.code === 1 && /Too early/.test(r.out) && !existsSync(join(TMP, 'real.json')));
}
server.close();
rmSync(TMP, { recursive: true, force: true });
check('data/census.json unchanged', sha('data/census.json') === censusHash);
check('data/registry.json unchanged', sha('data/registry.json') === registryHash);
check('data/census-recheck.json not written', (existsSync('data/census-recheck.json') ? sha('data/census-recheck.json') : null) === recheckHash);

console.log(`${pass} of ${pass + failed} checks pass`);
process.exit(failed ? 1 : 0);
