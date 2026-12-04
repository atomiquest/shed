// One-off probe for queue item 9 (docs/PLAN.md, "Wallet, what it's for"): how well CoinGecko's wallet endpoints
// give a wallet's whole trading history, against the Solana RPC read that api/wallet.js uses today.
//
// Prints only shapes, counts, timings and call counts. Never prints COINGECKO_API_KEY or SOLANA_RPC_URL (the URL holds
// a key), never prints a request URL, and shortens every wallet address to its first and last 4 characters.
//
// Test wallets are picked here, not hard-coded: active traders of busy tokens in data/snapshot.json (CoinGecko's
// top_traders), plus 11111111111111111111111111111112, plus any addresses in PROBE_WALLETS (comma-separated).
//
// Optional end-to-end check: PROBE_HANDLER_B64 holds a gzip+base64 copy of a candidate api/wallet.js; it is written to
// a temp file and its handler is called for each test wallet with a stubbed response, counting calls and time.
//
//   node scripts/probe-wallet.mjs            (needs COINGECKO_API_KEY in the environment or .env)

import { readFileSync, existsSync, writeFileSync, mkdtempSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readSnapshotFile } from '../lib/snapshot-format.js';

function readEnv() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}
const KEY = process.env.COINGECKO_API_KEY || readEnv().COINGECKO_API_KEY || '';
const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';
const RPC = process.env.SOLANA_RPC_URL || PUBLIC_RPC;
const keyInUrl = (() => { try { return new URL(RPC).searchParams.get('api-key') || ''; } catch { return ''; } })();
const SECRETS = [KEY, process.env.SOLANA_RPC_URL || '', keyInUrl].filter(s => s && s.length >= 6);
function redact(s) {
  let t = String(s ?? '');
  for (const k of SECRETS) t = t.split(k).join('[redacted]');
  return t.replace(/api[-_]?key=[^&\s"'<>]+/gi, '[redacted]')
    .replace(/https?:\/\/[^\s"'<>]*/gi, '[url]')
    .replace(/[a-z0-9.-]*h[e]lius[a-z0-9.-]*/gi, '[rpc-host]');
}
const say = (...a) => console.log(redact(a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')));
if (!KEY) { console.error('Missing COINGECKO_API_KEY.'); process.exit(1); }

const CG = 'https://pro-api.coingecko.com/api/v3';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const short = a => (a ? `${a.slice(0, 4)}..${a.slice(-4)}` : a);
const DAY = 864e5;
const LAUNCHPADS = ['pump-fun', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab', 'meteora-dbc', 'boop-fun'];
const SUFFIX = [['pump', 'pump-fun'], ['bonk', 'letsbonk-fun'], ['boop', 'boop-fun']];
const QUOTES = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);

let calls = 0, lastCall = 0;
const stats = {}; // endpoint label -> { n, ms: [], status: {} }
function note(label, ms, status) {
  const s = stats[label] ||= { n: 0, ms: [], status: {} };
  s.n++; s.ms.push(ms); s.status[status] = (s.status[status] || 0) + 1;
}
// One CoinGecko call. Returns { status, ms, body }. label names the endpoint (never the URL).
async function cg(label, path, params = {}, { gap = 130 } = {}) {
  const url = `${CG}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastCall + gap - Date.now(); if (wait > 0) await sleep(wait);
    lastCall = Date.now(); calls++;
    const t = Date.now();
    let res;
    try { res = await fetch(url, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } }); }
    catch (e) { note(label, Date.now() - t, 'network'); await sleep(800 * 2 ** attempt); continue; }
    const ms = Date.now() - t;
    note(label, ms, res.status);
    if (res.status === 429 || res.status >= 500) { await sleep(800 * 2 ** attempt); continue; }
    let body = null; try { body = await res.json(); } catch { }
    return { status: res.status, ms, body };
  }
  return { status: 0, ms: 0, body: null };
}
async function rpc(method, params) {
  const t = Date.now();
  const r = await fetch(RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const text = await r.text();
  const ms = Date.now() - t;
  note('rpc ' + method, ms, r.status);
  let j = null; try { j = JSON.parse(text); } catch { }
  return { status: r.status, ms, bytes: text.length, j };
}
const keysOf = o => (o && typeof o === 'object' ? Object.keys(o) : null);
const pct = (k, n) => (n ? `${k}/${n} (${(100 * k / n).toFixed(1)}%)` : `${k}/0`);
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

// ------------------------------------------------------------------------------------------------
// 1. Pick test wallets
// ------------------------------------------------------------------------------------------------
async function pickWallets() {
  const snap = readSnapshotFile('data/snapshot.json', f => readFileSync(f, 'utf8'), { cards: 'skip' });
  const pump = snap.tokens.filter(t => t.lp === 'pump-fun').sort((a, b) => b.pk - a.pk).slice(0, 1);
  const alive = snap.tokens.filter(t => t.D === null).sort((a, b) => b.v24 - a.v24).slice(0, 1);
  const out = [];
  let shapeLogged = false;
  for (const t of [...pump, ...alive]) {
    const r = await cg('top_traders', `/onchain/networks/solana/tokens/${t.m}/top_traders`, { traders: 50 });
    const traders = r.body?.data?.attributes?.traders || [];
    if (!shapeLogged) { say('top_traders: status', r.status, 'ms', r.ms, 'data keys', keysOf(r.body?.data), 'attributes keys', keysOf(r.body?.data?.attributes), 'trader keys', keysOf(traders[0])); shapeLogged = true; }
    const types = {}; for (const x of traders) types[x.type ?? x.address_type ?? 'none'] = (types[x.type ?? x.address_type ?? 'none'] || 0) + 1;
    say(`top_traders for a ${t.lp} token (${t.s}): ${traders.length} traders; type field counts`, types);
    const wallets = traders.filter(x => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x.address || ''))
      .map(x => ({ a: x.address, n: (+x.total_buy_count || 0) + (+x.total_sell_count || 0) }))
      .filter(x => x.n >= 2).sort((a, b) => a.n - b.n);
    if (!wallets.length) continue;
    // the quietest and the median-active trader of this token
    out.push({ a: wallets[0].a, why: `quietest top trader of a ${t.lp} token (${wallets[0].n} trades in it)` });
    const mid = wallets[Math.floor(wallets.length / 2)];
    if (mid.a !== wallets[0].a) out.push({ a: mid.a, why: `median top trader of a ${t.lp} token (${mid.n} trades in it)` });
  }
  out.push({ a: '11111111111111111111111111111112', why: 'fixed test address from the queue' });
  for (const a of (process.env.PROBE_WALLETS || '').split(/[\s,]+/).filter(x => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x))) out.push({ a, why: 'given in PROBE_WALLETS' });
  const seen = new Set();
  return out.filter(w => !seen.has(w.a) && seen.add(w.a));
}

// ------------------------------------------------------------------------------------------------
// 2. Per wallet: RPC, PnL, trades, coverage, graduated launch pools, 4-hour candles
// ------------------------------------------------------------------------------------------------
async function probeWallet(w, i) {
  const label = `W${i + 1}`;
  say(`\n=== ${label} ${short(w.a)}: ${w.why}`);
  const res = { label, why: w.why };

  // RPC: every token account, with lamports
  const accounts = [];
  let rpcMs = 0, rpcBytes = 0;
  for (const programId of ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']) {
    const r = await rpc('getTokenAccountsByOwner', [w.a, { programId }, { encoding: 'jsonParsed' }]);
    rpcMs += r.ms; rpcBytes += r.bytes;
    if (r.j?.error) { say(`${label} RPC error code`, r.j.error.code); continue; }
    for (const acc of r.j?.result?.value || []) {
      const info = acc.account?.data?.parsed?.info;
      accounts.push({ program: programId.slice(0, 5), mint: info?.mint, lamports: acc.account?.lamports, amount: info?.tokenAmount?.amount, space: acc.account?.space ?? acc.account?.data?.space });
    }
  }
  if (accounts[0] && !res.loggedShape) say(`${label} RPC account keys: lamports type`, typeof accounts[0].lamports, 'space', accounts[0].space);
  const mints = [...new Set(accounts.map(a => a.mint).filter(Boolean))];
  const lamportValues = {}; for (const a of accounts) lamportValues[a.lamports] = (lamportValues[a.lamports] || 0) + 1;
  res.rpc = { ms: rpcMs, kb: Math.round(rpcBytes / 1024), accounts: accounts.length, mints: mints.length, nonzero: accounts.filter(a => a.amount && a.amount !== '0').length,
    lamports_sum: accounts.reduce((n, a) => n + (+a.lamports || 0), 0), lamport_values_top: Object.entries(lamportValues).sort((a, b) => b[1] - a[1]).slice(0, 4) };
  say(`${label} RPC:`, res.rpc);

  // PnL: every token traded (pages of 300)
  const pnl = [];
  res.pnl = { pages: [] };
  for (let page = 1; page <= 4; page++) {
    const r = await cg('wallet pnl', `/onchain/wallets/${w.a}/pnl`, { networks: 'solana', per_page: 300, page });
    const at = r.body?.data?.attributes;
    const ts = at?.token_stats || [];
    if (page === 1) {
      say(`${label} pnl: status ${r.status}, ${r.ms} ms; attributes keys`, keysOf(at), 'token_stats[0] keys', keysOf(ts[0]), 'total_tokens', at?.total_tokens, 'networks', (at?.networks || []).map(n => `${n.network}:${n.tokens}`));
      if (r.status !== 200) say(`${label} pnl body (errors only)`, JSON.stringify(r.body?.error || r.body?.errors || r.body?.status || null).slice(0, 200));
      res.pnl.total_tokens = at?.total_tokens ?? null;
      res.pnl.network_values = [...new Set(ts.map(x => x.network))];
    }
    res.pnl.pages.push({ page, status: r.status, ms: r.ms, n: ts.length });
    pnl.push(...ts);
    if (ts.length < 300) break;
  }
  const pnlAddrs = [...new Set(pnl.map(x => x.address).filter(Boolean))];
  res.pnl.tokens = pnlAddrs.length;
  res.pnl.buy_only = pnl.filter(x => +x.total_buy_count > 0 && !(+x.total_sell_count > 0)).length;
  res.pnl.sell_only = pnl.filter(x => !(+x.total_buy_count > 0) && +x.total_sell_count > 0).length;
  res.pnl.address_ends = Object.fromEntries(SUFFIX.map(([s]) => [s, pnlAddrs.filter(a => a.endsWith(s)).length]));
  say(`${label} pnl:`, res.pnl);

  // Trades: default (last 7 days), up to 3 pages of 300
  const trades = [];
  res.trades = { default: [] };
  let cursor = null;
  for (let p = 0; p < 3; p++) {
    const r = await cg('wallet trades', `/onchain/networks/solana/wallets/${w.a}/trades`, { per_page: 300, ...(cursor ? { cursor } : {}) });
    const d = r.body?.data || [];
    if (p === 0) say(`${label} trades: status ${r.status}, ${r.ms} ms; trade attribute keys`, keysOf(d[0]?.attributes), 'meta keys', keysOf(r.body?.meta));
    res.trades.default.push({ status: r.status, ms: r.ms, n: d.length });
    trades.push(...d.map(x => x.attributes));
    cursor = r.body?.meta?.next_cursor || null;
    if (!cursor) break;
  }
  res.trades.default_more_pages = !!cursor;
  const dexes = {}; for (const t of trades) dexes[t.pool_dex] = (dexes[t.pool_dex] || 0) + 1;
  res.trades.pool_dex = dexes;
  const tradeTokens = [...new Set(trades.flatMap(t => [t.from_token_address, t.to_token_address]).filter(a => a && !QUOTES.has(a)))];
  res.trades.tokens_7d = tradeTokens.length;
  res.trades.oldest_7d = trades.length ? trades.map(t => t.block_timestamp).sort()[0] : null;
  res.trades.kinds = trades.reduce((o, t) => ((o[t.kind] = (o[t.kind] || 0) + 1), o), {});
  // Older 29-day windows, page 1 only: how far back does the history reach?
  res.trades.windows = [];
  const now = Date.now();
  for (const back of [30, 90, 180, 365]) {
    const from = new Date(now - back * DAY).toISOString().slice(0, 10), to = new Date(now - (back - 29) * DAY).toISOString().slice(0, 10);
    const r = await cg('wallet trades window', `/onchain/networks/solana/wallets/${w.a}/trades`, { from, to, per_page: 300 });
    const d = r.body?.data || [];
    res.trades.windows.push({ days_back: back, status: r.status, ms: r.ms, n: d.length, more: !!r.body?.meta?.next_cursor, tokens: new Set(d.flatMap(x => [x.attributes.from_token_address, x.attributes.to_token_address]).filter(a => a && !QUOTES.has(a))).size });
    if (r.status !== 200) say(`${label} trades window ${back}: status ${r.status}`, JSON.stringify(r.body?.error || r.body?.errors || r.body?.status || null).slice(0, 200));
  }
  say(`${label} trades:`, res.trades);

  // Coverage: which of these are launchpad tokens (tokens/multi with top_pools), RPC first, then PnL, then trades
  const union = [...new Set([...mints, ...pnlAddrs, ...tradeTokens])].filter(a => !QUOTES.has(a));
  const cap = 330;
  const look = union.slice(0, cap);
  const info = new Map(); // mint -> { lp, mainDex, created, graduated, found }
  for (let k = 0; k < look.length; k += 30) {
    const r = await cg('tokens/multi', `/onchain/networks/solana/tokens/multi/${look.slice(k, k + 30).join(',')}`, { include: 'top_pools' });
    const pools = new Map((r.body?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
    for (const tok of r.body?.data || []) {
      const mint = tok.attributes?.address;
      const mine = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean);
      const lpPool = mine.find(p => LAUNCHPADS.includes(p.relationships?.dex?.data?.id));
      const lp = lpPool?.relationships.dex.data.id || SUFFIX.find(([s]) => mint.endsWith(s))?.[1] || null;
      const main = mine.length ? mine.reduce((a, b) => (+b.attributes.reserve_in_usd > +a.attributes.reserve_in_usd ? b : a)) : null;
      const created = Math.min(...mine.map(p => Date.parse(p.attributes.pool_created_at)).filter(Number.isFinite));
      info.set(mint, { lp: mine.length ? lp : null, mainDex: main?.relationships?.dex?.data?.id, mainPool: main?.attributes?.address, created, vol24: +tok.attributes?.volume_usd?.h24 || 0, liq: +main?.attributes?.reserve_in_usd || 0 });
    }
  }
  const isLp = a => !!info.get(a)?.lp;
  const rpcSet = new Set(mints), pnlSet = new Set(pnlAddrs), trSet = new Set(tradeTokens);
  const lpAll = look.filter(isLp);
  res.coverage = {
    looked_up: look.length, of_union: union.length, found_by_multi: info.size,
    rpc_mints_found: mints.filter(a => info.has(a)).length, pnl_found: pnlAddrs.filter(a => info.has(a)).length,
    launchpad_total: lpAll.length,
    launchpad_rpc: lpAll.filter(a => rpcSet.has(a)).length,
    launchpad_pnl: lpAll.filter(a => pnlSet.has(a)).length,
    launchpad_pnl_not_rpc: lpAll.filter(a => pnlSet.has(a) && !rpcSet.has(a)).length,
    launchpad_rpc_not_pnl: lpAll.filter(a => rpcSet.has(a) && !pnlSet.has(a)).length,
    launchpad_rpc_not_pnl_with_balance: lpAll.filter(a => rpcSet.has(a) && !pnlSet.has(a) && accounts.some(x => x.mint === a && x.amount && x.amount !== '0')).length,
    launchpad_trades7d: lpAll.filter(a => trSet.has(a)).length,
    launchpad_trades7d_not_pnl: lpAll.filter(a => trSet.has(a) && !pnlSet.has(a)).length,
    by_launchpad: lpAll.reduce((o, a) => ((o[info.get(a).lp] = (o[info.get(a).lp] || 0) + 1), o), {}),
    graduated: lpAll.filter(a => !LAUNCHPADS.includes(info.get(a).mainDex)).length,
    trading_now_by_multi: lpAll.filter(a => info.get(a).vol24 >= 5000 && info.get(a).liq >= 5000).length,
    oldest_created_days: lpAll.length ? Math.round((now - Math.min(...lpAll.map(a => info.get(a).created).filter(Number.isFinite))) / DAY) : null,
    created_age_days_median: median(lpAll.map(a => (now - info.get(a).created) / DAY).filter(Number.isFinite))?.toFixed(1) ?? null,
  };
  // stopped (by tokens/multi alone: under $5,000 traded in 24 hours, or under $5,000 known liquidity) launchpad tokens held in accounts
  const stoppedHeld = lpAll.filter(a => rpcSet.has(a) && !(info.get(a).vol24 >= 5000 && (info.get(a).liq < 10 || info.get(a).liq >= 5000)));
  const stoppedAccounts = accounts.filter(x => stoppedHeld.includes(x.mint));
  res.coverage.stopped_held = { tokens: stoppedHeld.length, accounts: stoppedAccounts.length, lamports: stoppedAccounts.reduce((n, x) => n + (+x.lamports || 0), 0), empty_accounts: stoppedAccounts.filter(x => x.amount === '0').length };
  say(`${label} coverage:`, res.coverage);

  // Graduated launchpad tokens: does /tokens/{address}/pools list the launch pool, and how much earlier is it?
  res.graduated = [];
  for (const a of lpAll.filter(a => !LAUNCHPADS.includes(info.get(a).mainDex)).slice(0, 3)) {
    const r = await cg('token pools', `/onchain/networks/solana/tokens/${a}/pools`, { include: 'dex' });
    const ps = r.body?.data || [];
    const lpPools = ps.filter(p => LAUNCHPADS.includes(p.relationships?.dex?.data?.id));
    const first = Math.min(...ps.map(p => Date.parse(p.attributes?.pool_created_at)).filter(Number.isFinite));
    const lpFirst = Math.min(...lpPools.map(p => Date.parse(p.attributes?.pool_created_at)).filter(Number.isFinite));
    res.graduated.push({ status: r.status, ms: r.ms, pools: ps.length, dexes: [...new Set(ps.map(p => p.relationships?.dex?.data?.id))], launch_pool_listed: lpPools.length > 0,
      hours_earlier_than_top_pools: Number.isFinite(first) ? +((info.get(a).created - first) / 36e5).toFixed(1) : null, launch_pool_hours_earlier: Number.isFinite(lpFirst) ? +((info.get(a).created - lpFirst) / 36e5).toFixed(1) : null });
  }
  if (res.graduated.length) say(`${label} graduated launch pools:`, res.graduated);

  // 4-hour token candles for the oldest and newest launchpad token: how far back do 1,000 reach?
  res.candles = [];
  const byAge = lpAll.filter(a => Number.isFinite(info.get(a).created)).sort((x, y) => info.get(x).created - info.get(y).created);
  for (const a of [byAge[0], byAge[byAge.length - 1]].filter(Boolean).filter((x, k, arr) => arr.indexOf(x) === k)) {
    const r = await cg('token ohlcv 4h', `/onchain/networks/solana/tokens/${a}/ohlcv/hour`, { aggregate: 4, limit: 1000, currency: 'usd' });
    const rows = r.body?.data?.attributes?.ohlcv_list || [];
    const oldest = rows.length ? Math.min(...rows.map(x => x[0])) * 1000 : null;
    res.candles.push({ status: r.status, ms: r.ms, rows: rows.length, token_age_days: +((now - info.get(a).created) / DAY).toFixed(1), oldest_candle_days: oldest ? +((now - oldest) / DAY).toFixed(1) : null, reaches_launch: oldest ? oldest <= info.get(a).created + 4 * 36e5 : null });
  }
  say(`${label} 4-hour candles:`, res.candles);
  res.lpSample = byAge.slice(-12);
  return res;
}

// ------------------------------------------------------------------------------------------------
// 3. Concurrency: 10 candle calls at once, and the SOL price
// ------------------------------------------------------------------------------------------------
async function concurrency(mints) {
  if (!mints.length) return null;
  const t = Date.now();
  const rs = await Promise.all(mints.slice(0, 10).map(m => {
    const t1 = Date.now(); calls++;
    return fetch(`${CG}/onchain/networks/solana/tokens/${m}/ohlcv/day?limit=1000&currency=usd`, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } })
      .then(async r => { await r.arrayBuffer(); note('token ohlcv day (parallel)', Date.now() - t1, r.status); return r.status; }, () => 'network');
  }));
  const out = { parallel: rs.length, wall_ms: Date.now() - t, statuses: rs.reduce((o, s) => ((o[s] = (o[s] || 0) + 1), o), {}) };
  say('Concurrency, 10 day-candle calls at once:', out);
  return out;
}

async function handlerCheck(wallets) {
  const b64 = process.env.PROBE_HANDLER_B64;
  if (!b64) return;
  const dir = mkdtempSync(join(tmpdir(), 'probe-'));
  const file = join(dir, 'wallet.mjs');
  writeFileSync(file, gunzipSync(Buffer.from(b64, 'base64')));
  const mod = await import(pathToFileURL(file).href);
  const realFetch = globalThis.fetch;
  const quiet = { log: console.log, error: console.error, warn: console.warn };
  for (const w of wallets) {
    const count = { cg: 0, rpc: 0, other: 0 };
    globalThis.fetch = (url, opts) => { const u = String(url); if (u.startsWith(CG)) count.cg++; else if (u === RPC) count.rpc++; else count.other++; return realFetch(url, opts); };
    console.error = (...a) => quiet.log(redact('[handler error] ' + a.map(x => (x && x.message) || String(x)).join(' ').slice(0, 300)));
    console.log = (...a) => quiet.log(redact('[handler log] ' + a.map(String).join(' ').slice(0, 300)));
    console.warn = console.log;
    let status = 0, body = null;
    const res = { setHeader() {}, status(s) { status = s; return this; }, send(b) { body = b; return this; } };
    const t = Date.now();
    try { await mod.default({ query: { address: w.a } }, res); } catch (e) { quiet.log(redact('handler threw: ' + (e?.message || e))); }
    const ms = Date.now() - t;
    Object.assign(console, quiet);
    globalThis.fetch = realFetch;
    let j = null; try { j = JSON.parse(body); } catch { }
    const toks = j?.tokens || [];
    say(`handler ${short(w.a)}: status ${status}, ${ms} ms, calls`, count, 'top-level keys', keysOf(j));
    if (j && !j.error) say('  summary', {
      checked: j.checked, total: j.total, tokens: toks.length,
      source: toks.reduce((o, t) => ((o[t.source] = (o[t.source] || 0) + 1), o), {}),
      by_launchpad: toks.reduce((o, t) => ((o[t.lp] = (o[t.lp] || 0) + 1), o), {}),
      trading: toks.filter(t => t.D === null).length, res: toks.reduce((o, t) => ((o[t.res] = (o[t.res] || 0) + 1), o), {}),
      never_held_bar: toks.filter(t => t.D !== null && t.D - t.L === 36e5).length,
      lasted_day: `${toks.filter(t => t.L <= Date.now() - DAY && (t.D === null || t.D - t.L > DAY)).length}/${toks.filter(t => t.L <= Date.now() - DAY).length}`,
      launched_since_window: toks.filter(t => t.L >= Date.parse(SNAP.window_start)).length,
      // "you against everyone" on the launches since the fair set's window_start, the scene's definitions
      since_window: (() => {
        const w = toks.filter(t => t.L >= Date.parse(SNAP.window_start)), jd = w.filter(t => t.L <= Date.now() - DAY);
        return { n: w.length, held_bar: w.filter(t => !(t.D !== null && t.D - t.L === 36e5)).length, judged_day: jd.length, lasted_day: jd.filter(t => t.D === null || t.D - t.L > DAY).length,
          median_hours: w.length ? +median(w.map(t => ((t.D ?? Date.now()) - t.L) / 36e5)).toFixed(1) : null };
      })(),
      history: j.history, accounts: j.accounts, sol_usd: typeof j.sol_usd, capped: j.capped, failed: j.failed, reported_ms: j.ms, timing: j.timing,
      token_keys: keysOf(toks[0]),
    });
    else if (j) say('  error', j.error);
    // Same rule as the scene? Tokens in both the reply and the snapshot: L and D against the snapshot's (days after
    // window_start, 4 decimals). D can move on between the snapshot and now only if the token traded since.
    const ws = Date.parse(SNAP.window_start), snapBy = new Map(SNAP.tokens.map(t => [t.m, t]));
    const both = toks.filter(t => snapBy.has(t.m));
    if (both.length) {
      const dL = both.map(t => Math.abs(t.L - (ws + snapBy.get(t.m).L * DAY)) / 36e5);
      const sameState = both.filter(t => (t.D === null) === (snapBy.get(t.m).D === null)).length;
      const dD = both.filter(t => t.D !== null && snapBy.get(t.m).D !== null).map(t => Math.abs(t.D - (ws + snapBy.get(t.m).D * DAY)) / 36e5);
      say('  against the snapshot', { in_both: both.length, L_hours_off_median: median(dL)?.toFixed(2), L_hours_off_max: Math.max(...dL).toFixed(2), same_state: `${sameState}/${both.length}`,
        D_hours_off_median: dD.length ? median(dD).toFixed(2) : null, D_hours_off_max: dD.length ? Math.max(...dD).toFixed(2) : null, D_within_4h: `${dD.filter(x => x <= 4.01).length}/${dD.length}` });
    }
  }
}

const t0 = Date.now();
const SNAP = readSnapshotFile('data/snapshot.json', f => readFileSync(f, 'utf8'), { cards: 'skip' });
const wallets = await pickWallets();
say(`Test wallets: ${wallets.length}`, wallets.map(w => `${short(w.a)} (${w.why})`));
// With a candidate handler, only the handler runs: the endpoint survey below was done in run 46999081087.
if (!process.env.PROBE_HANDLER_B64) {
  const results = [];
  for (const [i, w] of wallets.entries()) {
    try { results.push(await probeWallet(w, i)); } catch (e) { say(`W${i + 1} failed:`, e?.message || String(e)); }
  }
  const price = await cg('simple/price', '/simple/price', { ids: 'solana', vs_currencies: 'usd' });
  say('simple/price solana: status', price.status, 'ms', price.ms, 'shape', keysOf(price.body), keysOf(price.body?.solana), 'usd is a', typeof price.body?.solana?.usd);
  await concurrency([...new Set(results.flatMap(r => r.lpSample || []))]);
}
await handlerCheck(wallets);

say('\n=== Calls and latency by endpoint (ms: median, max)');
for (const [k, s] of Object.entries(stats)) say(`${k}: ${s.n} calls, median ${median(s.ms)} ms, max ${Math.max(...s.ms)} ms, statuses`, s.status);
say(`Total CoinGecko calls ${calls}, wall time ${Math.round((Date.now() - t0) / 1000)} s`);
