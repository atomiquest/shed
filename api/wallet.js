// GET /api/wallet?address=<solana address>
// One address, a wallet or a token (design edit 74, 7 Dec). SHED reads the address's account on Solana first
// (getAccountInfo, jsonParsed): a mint account of either token program (SPL Token or Token-2022) is a token, and gets
// the token check (checkToken, below: one token judged live by SHED's rule, kind 'token'); anything else is a wallet,
// as before (kind 'wallet'). Only when that read fails does CoinGecko decide: an address its tokens/multi lists is a
// token (CoinGecko lists tokens, never wallets), any other a wallet.
// For a wallet: finds the launchpad tokens it holds or has traded, and whether each is still trading, under the same rules
// as the scene (scripts/fetch-snapshot.mjs). Runs on the server (Vercel), so the CoinGecko key never reaches the browser.
//
// Where the tokens come from (queue item 9, probe run 46999081087 on 2 Dec):
// - CoinGecko's wallet PnL endpoint (/onchain/wallets/{address}/pnl?networks=solana): one entry per token the wallet
//   ever traded, 300 a page, with total_tokens. Only the token addresses and that count are read, never a profit
//   figure. Its pages are ranked by profit (default sort realized_pnl_usd_desc), so the list is used only when one page
//   holds all of it (total_tokens <= 300); a partial page would pick the wallet's tokens by how they paid off.
// - CoinGecko's wallet trades endpoint (/onchain/networks/solana/wallets/{address}/trades): the last 7 days, newest
//   first, 300 trades a page. Gives the last trade time per token and, from pool_dex, launchpad pools: a trade on one
//   marks only the token that is the pool's base (tradeBase), never the token it was paid with. For a wallet whose PnL
//   list doesn't fit on one page, up to LIMITS.trade_pages pages of it are the history instead (recent first).
// - Solana RPC getTokenAccountsByOwner: every token account the wallet still has (held or empty), with its lamports.
//   The fallback when CoinGecko's wallet endpoints fail, and the source of the account counts and rent deposits.
//   The reply is read up to LIMITS.rpc_bytes: one wallet's reply passed 512 MB (probe) and crashed the function.
// - Solana RPC getMultipleAccounts (lib/onchain-liquidity.js, from 4 Dec): the pool reserves of the listed tokens that
//   may be at the volume bar, whatever CoinGecko reports for them, as the scene's script reads them (chainStep).

import { readLiquidity, judgeLiquidity, parseTokenPrices, ONCHAIN_RULE, TOKEN_PRICE_MAX, PUBLIC_RPC, KEY_HELPERS } from '../lib/onchain-liquidity.js';
import { poolRow, ownMarket, ownVolume, OWN_MARKET_RULE } from '../lib/own-market.js';
import { readMints } from '../lib/onchain-mint.js';
import { asCount, listedPool, warningFacts, warningSignsOf, infoSaid } from '../lib/warning-signs.js';
import { unpackSnapshot } from '../lib/snapshot-format.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const CG = 'https://pro-api.coingecko.com/api/v3';
const RPC = process.env.SOLANA_RPC_URL || PUBLIC_RPC; // can hold a key: never logged, never in a reply
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
// CoinGecko DEX ids. Bonk.fun ('letsbonk-fun') and StonkFun ('stonkfun') have their own ids; 'raydium-launchlab'
// holds the other LaunchLab pools (docs/research/launchpads.md).
const LAUNCHPADS = ['pump-fun', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab', 'meteora-dbc', 'boop-fun'];
const LAUNCHPAD_NAMES = { 'pump-fun': 'Pump.fun', 'letsbonk-fun': 'Bonk.fun', stonkfun: 'StonkFun', 'raydium-launchlab': 'Raydium LaunchLab', 'meteora-dbc': 'Meteora DBC', 'boop-fun': 'Boop.fun' };
// Vanity mint suffixes. tokens/multi's top_pools does not list a graduated token's launch pool (0 of 26 checked,
// data/coverage.json), so a graduated token is recognised by its suffix, by a trade of this wallet on its launch pool,
// or not at all.
const SUFFIX = [['pump', 'pump-fun'], ['bonk', 'letsbonk-fun'], ['boop', 'boop-fun']];
// The other side of most trades, never a launchpad token: wrapped SOL, USDC, USDT.
const QUOTES = new Set(['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
// A launchpad token is one with positive evidence that it is the base of a launchpad pool (data-analyst, 4 Dec): a
// launchpad pool can be quoted in another token (tokenized stocks, wrapped coins, hSOL, USELESS... on StonkFun and
// Pump.fun), and that token is not a launch of the pool. Evidence, in order: a launchpad pool in tokens/multi's top
// pools that names the token as its base_token (sideOf); a trade of this wallet on a launchpad pool whose base it is
// (tradeBase); a launchpad's vanity suffix (SUFFIX). Without any, the token is left out (undercount, never overcount).
// The curve addresses are program-derived from the base mint, so a trade's pool address proves which side is the base
// without another call. Checked on 4 Dec against data/registry.json: the launch pool of all 1,343 Pump.fun launches is
// ['bonding-curve', mint] under the Pump.fun program; for LaunchLab (Bonk.fun, StonkFun, Raydium LaunchLab) it is
// ['pool', base mint, quote mint] under the LaunchLab program (1,267 of 2,308 match with wrapped SOL or USD1 as the
// quote; so did 90 of 90 of the others sampled, with the quote mint read from each curve account).
const PUMP_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const LAUNCHLAB_PROGRAM = 'LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj';
const LAUNCHLAB_DEXES = ['letsbonk-fun', 'stonkfun', 'raydium-launchlab'];
// Design edit 121 (atomiquest, 8 Dec): CoinGecko doesn't list every launchpad curve (a Pump.fun launch whose curve it never
// listed, with no "pump" suffix, was called "not a launchpad launch" on the live page). For a token with no launchpad pool
// and no suffix, its own curve addresses, derived from its mint as above (the Pump.fun bonding curve; the LaunchLab pool
// against wrapped SOL), are read on Solana in one getMultipleAccounts call (readCurves). An account at one of them owned by
// that launchpad's program can only be that program's launch of this mint, since the address comes from the mint itself
// (launchpad.from 'curve'); a LaunchLab one must also be a PoolState naming the mint as its base (LL_POOL, as
// lib/onchain-mint.js), its app told by its platform config, as scripts/sample-30day.mjs does. Its launch date: the oldest
// transaction on that account (getSignaturesForAddress, up to LIMITS.curve_pages pages of 1,000; none when the history
// is longer or the read fails).
const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const LL_POOL = { disc: 'f7ede3f5d7c3de46', status: 17, config: 173, base: 205, min: 237 };
// the Pump.fun curve's type tag and its 'complete' flag (0: still on the curve), as lib/onchain-liquidity.js reads it
const PUMP_CURVE = { disc: '17b7f83760d8ac60', complete: 48, min: 49 };
const LAUNCHLAB_PLATFORMS = { // as scripts/sample-30day.mjs (checked 2 Dec): any other platform is 'raydium-launchlab'
  FfYek5vEz23cMkWsdJwG2oa6EphsvXSHrGpdALN4g6W1: 'letsbonk-fun', BuM6KDpWiTcxvrpXywWFiw45R2RNH8WURdvqoTDV1BW4: 'letsbonk-fun',
  '6BwHHDg3u1854jC8PDLXvR4spTcLNaoBxLJNGC4nTESt': 'stonkfun', '4E876qZTE9FJMrBzgVtBrSrzz2TLivB5Y5QXPjB4gZL7': 'stonkfun',
};
// "Still trading", rule B, exactly as in scripts/fetch-snapshot.mjs: the main pool holds at least alive_reserve_usd
// of liquidity and at least volume_24h_usd of the token traded in the last 24 hours (volume_usd.h24, believed only up
// to h24_max_over_candles times the 4-hour candles of the last 28 hours, else the candles). Liquidity (lq on each
// token), by the script's own precedence (judgeLiquidity in lib/onchain-liquidity.js; RULES.liquidity_precedence):
// 'chain' = SHED's own reading of the token's pools on Solana, made for every listed token that may be at the volume
// bar, whatever CoinGecko reports (atomiquest, 4 Dec), and a reading under the bar fails rule B; 'pool' =
// reserve_in_usd of the token's pool with the most liquidity, from CoinGecko: on a token under the volume bar (not
// read), and on a token whose read failed or wasn't made where that figure is under the bar (it fails the token);
// 'unknown' = the read failed or wasn't made (lqw says
// why) and either a launchpad curve of the token went unread for want of a quote price (liquidity_unpriced_curve:
// CoinGecko's figure is not used, atomiquest 4 Dec) or CoinGecko reports under liquidity_unknown_below_usd, or the bar
// or more, which is not counted without a reading: the token is judged by trading alone. Unlike the script, this
// function has no memory of earlier readings.
// Drop-off on 4-hour candles, as the scene, so a wallet's tokens and the scene's can be compared under one rule.
// Tokens older than 1,000 candles (about 166 days) whose candles never held the bar fall back to daily candles
// (res '1d').
const RULES = {
  alive_reserve_usd: 5000, volume_24h_usd: 5000, liquidity_unknown_below_usd: 10, h24_max_over_candles: 1.5,
  liquidity_from: 'lq on each token. chain: SHED\'s own reading on Solana (liquidity_onchain), made for each listed token that may be at volume_24h_usd, whatever CoinGecko reports (onchain.not_asked counts those left unread when one lookup has too many). pool: the main pool reserve_in_usd from CoinGecko (tokens/multi top_pools), of liquidity_unknown_below_usd or more: on a token under volume_24h_usd, which is not read, and where the read failed or was not made and liquidity_precedence lets the figure stand (lqw says why). unknown: the read failed or was not made (lqw) and no CoinGecko figure may be used; the token is judged by volume_24h_usd alone',
  liquidity_onchain: ONCHAIN_RULE.text,
  liquidity_onchain_scope: 'volume_24h_usd',
  liquidity_precedence: ONCHAIN_RULE.precedence,
  liquidity_unpriced_curve: ONCHAIN_RULE.unpriced_curve,
  liquidity_onchain_pool_factor: ONCHAIN_RULE.pool_factor, liquidity_onchain_curve_factor: ONCHAIN_RULE.curve_factor,
  liquidity_onchain_programs: ONCHAIN_RULE.programs, liquidity_onchain_curves: ONCHAIN_RULE.curves,
  own_market: OWN_MARKET_RULE.text, // design edit 67, as the script (lib/own-market.js)
  drop_off: 'end of the last 4-hour candle at which the 24 hours of candles ending there held volume_24h_usd; one hour after launch if they never did; now if only liquidity fails',
};
const LOOSE = { share_of_peak: 0.1, min_candle_usd: 1000 }; // the pale phase before a scale falls (as the script)
// Work caps, so a big wallet answers within about 55 seconds even when CoinGecko is slow: the function may run 60
// (vercel.json, design edit 38.2; it was 30, with these at 15 and 21, before Vercel Pro), and the page waits 65.
// Every cap that bites is reported in `capped`.
const LIMITS = {
  lookup: 300,       // tokens checked with tokens/multi (30 a call): likely launchpad tokens first, then the most recent
  listed: 40,        // launchpad tokens judged on their candles and returned, newest first
  alive_extra: 20,   // plus older ones that may still be trading
  trade_pages: 3,    // pages of 300 trades, only when the PnL list doesn't fit on one page
  base_checks: 300,  // trades on a launchpad pool with no SOL, USDC or USDT side whose curve address is derived (2 ms at most
                     // each, in the function's own thread); past this such a trade marks no launch (trades_side_unknown)
  rpc_bytes: 24e6,   // about 40,000 token accounts
  rpc_ms: 6000,
  history_ms: 6000,  // the PnL and trades reads give up after this long (the RPC read is the fallback)
  start_by_ms: 45000, // no new candle reads after this long
  total_ms: 51000,   // no CoinGecko call runs past this
  parallel: 12,
  call_ms: 8000,
  // The read of pool reserves on Solana (chainStep), run beside the candle reads, never in their way:
  chain_tokens: 20,      // most tokens read in one lookup (the rest are judged as a failed read, counted in onchain.not_asked)
  chain_pools: 20,       // most pools read for one token: a page of CoinGecko's pool list (more known = one unread)
  chain_list_ms: 3000,   // their pool lists from CoinGecko give up after this long
  chain_call_ms: 2500,   // one RPC call's timeout (one retry, in the module)
  chain_ms: 7000,        // the whole step, lists and price call included
  // The token check (design edit 74):
  kind_ms: 2500,         // the read on Solana that tells a token from a wallet (one call, one retry)
  kind_cg_ms: 4000,      // CoinGecko's answer to the same question, asked only when that read failed
  signs_ms: 6000,        // the warning signs' two reads (the mint account on Solana, CoinGecko's tokens/info), side by side
  // The curve read (design edit 121): one getMultipleAccounts call for up to 50 tokens (two addresses each), and for a
  // token check the curve's oldest transaction
  curve_call_ms: 2500,   // one RPC call's timeout (one retry)
  curve_pages: 3,        // pages of 1,000 signatures, at most, to reach a curve's first transaction
  curve_ms: 6000,        // the whole date read
};
const CANDLE = 4 * 3600e3, WINDOW = 24 * 3600e3, HOUR = 3600e3, DAY = 24 * HOUR;

const cache = new Map(); // address -> { at, body }, lives as long as the server instance
let solPrice = null;     // { at, usd }

export default async function handler(req, res) {
  const address = String(req.query?.address || '').trim();
  if (!isAddr(address)) return send(res, 400, { error: "That doesn't look like a Solana address. Check it and try again." });
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return send(res, 500, { error: 'The server has no CoinGecko key set up yet.' });

  // a reply kept: 15 minutes, or 2 for a degraded one and for a token check's "not found" (a launch can be minutes old)
  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < (hit.body.degraded || hit.body.code || (hit.status || 200) !== 200 ? 2 : 15) * 60e3) return send(res, hit.status || 200, hit.body);

  const t0 = Date.now();
  const ctx = { key, calls: 0, failed: {}, t0, deadline: t0 + LIMITS.total_ms, timing: {} };
  let what = { kind: 'wallet' };
  try {
    what = await addressKind(address, ctx);
    if (what.kind === 'token') {
      const { status, body } = await checkToken(address, ctx, what);
      if (status === 200 || status === 404) cache.set(address, { at: Date.now(), status, body });
      return send(res, status, body);
    }
    const body = await lookup(address, ctx);
    if (!body) return send(res, 502, { error: "Couldn't read that wallet right now. Try again in a minute." });
    body.kind_from = what.from;
    cache.set(address, { at: Date.now(), status: 200, body });
    send(res, 200, body);
  } catch (e) {
    console.error(`${what.kind} lookup failed:`, String(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 200));
    send(res, 502, what.kind === 'token' ? TOKEN_ERRORS.unreadable(address) : { error: "Couldn't read that wallet right now. Try again in a minute." });
  }
}

function send(res, status, body) {
  res.setHeader('Content-Type', 'application/json');
  // A reply cut short by slow or failed reads (degraded) is kept for 2 minutes only, so a retry can do better.
  if (status === 200) res.setHeader('Cache-Control', body.degraded || body.code ? 's-maxage=120' : 's-maxage=900, stale-while-revalidate=3600');
  res.status(status).send(JSON.stringify(body));
}

const isAddr = a => typeof a === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// a CoinGecko coin id as the API gives it (lowercase letters, digits and hyphens), or null
const coinId = v => (typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(v) ? v : null);
// The token's own image, or null for CoinGecko's missing.png placeholder or anything odd (same test as the data script).
const imageUrl = v => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) && v.length <= 300 && !/missing\.png/i.test(v) ? v : null);
const sum = a => a.reduce((n, x) => n + x, 0);
const NONE = Object.freeze({}); // a 404 from CoinGecko: no such data
// Which side of a pool CoinGecko names the token as: 'base', 'quote' or null. A pool's relationships carry base_token
// and quote_token as 'solana_<mint>' (CoinGecko docs: tokens/multi with include=top_pools, and tokens/{address}/pools).
// Defensive: a pool that names only its quote, as another token, is the token's own (it is listed for the token);
// one that names neither is null, and is never taken as the token's launch pool.
function sideOf(p, mint) {
  const id = k => { const v = p?.relationships?.[k]?.data?.id; return typeof v === 'string' ? v.replace(/^solana_/, '') : null; };
  const b = id('base_token'), q = id('quote_token');
  return b === mint ? 'base' : q === mint ? 'quote' : b === null && q !== null ? 'base' : null;
}

// Runs fn over items, at most n at a time, keeping the order.
async function each(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const k = next++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

// One CoinGecko call: the JSON body; NONE ({}) when CoinGecko has no such data (404); or null when the call failed
// (timeout, 429 or 5xx after retries, 401, 403...), counted in ctx.failed by endpoint, never by URL. A failed read is
// never taken as "no data": a token whose candles could not be read is left unjudged. Gives up at `until` (ms
// timestamp, at most ctx.deadline); a timed-out call is not retried, since it would most likely be slow again.
async function cg(ctx, label, path, params = {}, until = ctx.deadline) {
  const q = new URLSearchParams(params).toString();
  const url = `${CG}${path}${q ? '?' + q : ''}`;
  const end = Math.min(until, ctx.deadline);
  for (let i = 0; i < 3; i++) {
    const left = Math.min(LIMITS.call_ms, end - Date.now());
    if (left < 300) break;
    ctx.calls++;
    let r;
    try { r = await fetch(url, { headers: { 'x-cg-pro-api-key': ctx.key, accept: 'application/json' }, signal: AbortSignal.timeout(left) }); }
    catch (e) { if (e?.name === 'TimeoutError' || e?.name === 'AbortError') break; await sleep(300 * 2 ** i); continue; }
    if (r.ok) { try { return await r.json(); } catch { break; } }
    if (r.status === 404) return NONE;
    if (r.status === 429 || r.status >= 500) { await sleep(500 * 2 ** i); continue; }
    break; // 400, 401, 403: failed
  }
  ctx.failed[label] = (ctx.failed[label] || 0) + 1;
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// The three reads
// ---------------------------------------------------------------------------------------------------------------

// A response body as text, or null once it passes max bytes (the request is then aborted).
async function readCapped(r, max, ctrl) {
  if (!r.body?.getReader) { const t = await r.text(); return Buffer.byteLength(t) > max ? null : t; }
  const reader = r.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { reader.cancel().catch(() => {}); ctrl.abort(); return null; }
    parts.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
  }
  return Buffer.concat(parts).toString('utf8');
}

// Every token account the wallet still has (both token programs), with its mint, raw balance and lamports.
async function readAccounts(owner) {
  const out = { read: false, complete: true, capped: null, accounts: [] };
  let budget = LIMITS.rpc_bytes;
  const end = Date.now() + LIMITS.rpc_ms;
  for (const programId of TOKEN_PROGRAMS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.max(1, end - Date.now()));
    try {
      const r = await fetch(RPC, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { programId }, { encoding: 'jsonParsed' }] }),
      });
      if (!r.ok) throw new Error('RPC HTTP ' + r.status);
      const text = await readCapped(r, budget, ctrl);
      if (text === null) { out.complete = false; out.capped = 'size'; break; }
      budget -= Buffer.byteLength(text);
      const j = JSON.parse(text);
      if (j.error) throw new Error('RPC error ' + j.error.code);
      for (const acc of j.result?.value || []) {
        const info = acc.account?.data?.parsed?.info;
        if (!isAddr(info?.mint)) continue;
        out.accounts.push({ mint: info.mint, amount: String(info.tokenAmount?.amount ?? '0'), lamports: +acc.account?.lamports || 0 });
      }
      out.read = true;
    } catch {
      out.complete = false; out.capped = ctrl.signal.aborted ? 'time' : 'error';
      break;
    } finally { clearTimeout(timer); }
  }
  if (!out.complete && out.read) out.read = 'partial';
  return out;
}

// CoinGecko's count of Solana tokens this wallet ever traded, and their addresses when one page holds them all.
async function readPnl(owner, ctx) {
  const j = await cg(ctx, 'wallet pnl', `/onchain/wallets/${owner}/pnl`, { networks: 'solana', per_page: 300 }, ctx.t0 + LIMITS.history_ms);
  const at = j?.data?.attributes;
  if (!at) return null;
  const list = Array.isArray(at.token_stats) ? at.token_stats : [];
  const addresses = [...new Set(list.filter(x => !x?.network || x.network === 'solana').map(x => x?.address).filter(isAddr))];
  const total = Number.isFinite(+at.total_tokens) && at.total_tokens !== null ? +at.total_tokens : list.length;
  return { total, addresses, complete: list.length >= total };
}

// Which token of a trade on a launchpad pool is the pool's base (the launch), or null when that can't be told.
// pool_dex says only which DEX the pool is on, and kind (buy or sell) isn't documented as relative to the pool's base,
// so: on a Pump.fun or LaunchLab curve, the side whose program-derived curve address is the pool's address; otherwise
// (Meteora DBC, Boop.fun, or a pool that isn't such a curve) the other side when exactly one side is wrapped SOL, USDC
// or USDT; otherwise null, and the trade marks no launch (a launch traded only that way is found by its top pools or
// its suffix, or not at all).
function tradeBase(a, memo) {
  const pool = a.pool_address, dex = a.pool_dex, from = a.from_token_address, to = a.to_token_address;
  if (!LAUNCHPADS.includes(dex) || !isAddr(from) || !isAddr(to) || from === to) return null;
  const qf = QUOTES.has(from), qt = QUOTES.has(to);
  if (qf !== qt) return qf ? to : from;
  if (qf || !isAddr(pool)) return null;
  const k = `${pool} ${from} ${to}`;
  if (memo.has(k)) return memo.get(k);
  if (memo.size >= LIMITS.base_checks) return null;
  const { pda, unb58 } = KEY_HELPERS;
  let base = null;
  if (dex === 'pump-fun') base = [from, to].find(m => pda([Buffer.from('bonding-curve'), unb58(m)], PUMP_PROGRAM) === pool) || null;
  else if (LAUNCHLAB_DEXES.includes(dex)) base = [[from, to], [to, from]].find(([b, q]) => pda([Buffer.from('pool'), unb58(b), unb58(q)], LAUNCHLAB_PROGRAM) === pool)?.[0] || null;
  memo.set(k, base);
  return base;
}

// The wallet's recent trades, newest first: per token its last trade time and, from a trade on a launchpad pool whose
// base it is, that launchpad.
async function readTrades(owner, ctx, pnlP) {
  const out = { pages: 0, trades: 0, more: false, oldest: null, tokens: new Map(), side_unknown: 0 };
  const memo = new Map();
  let pnl;
  pnlP.then(p => { pnl = p; }, () => {});
  let cursor = null;
  do {
    const j = await cg(ctx, 'wallet trades', `/onchain/networks/solana/wallets/${owner}/trades`, { per_page: 300, ...(cursor ? { cursor } : {}) }, ctx.t0 + LIMITS.history_ms);
    if (!j) break;
    out.pages++;
    for (const d of Array.isArray(j.data) ? j.data : []) {
      const a = d?.attributes || {}, ts = Date.parse(a.block_timestamp);
      out.trades++;
      if (Number.isFinite(ts)) out.oldest = out.oldest === null ? ts : Math.min(out.oldest, ts);
      const base = tradeBase(a, memo);
      if (!base && LAUNCHPADS.includes(a.pool_dex)) out.side_unknown++;
      for (const m of [a.from_token_address, a.to_token_address]) {
        if (!isAddr(m) || QUOTES.has(m)) continue;
        const x = out.tokens.get(m) || { last: null, dex: null };
        if (Number.isFinite(ts)) x.last = Math.max(x.last ?? 0, ts);
        if (m === base) x.dex = a.pool_dex; // only the pool's base: the token paid with is no launch of this pool
        out.tokens.set(m, x);
      }
    }
    cursor = j.meta?.next_cursor || null;
  } while (cursor && out.pages < LIMITS.trade_pages && !(pnl && pnl.complete) && Date.now() - ctx.t0 < LIMITS.history_ms - 1000);
  out.more = !!cursor;
  return out;
}

async function readSolUsd(ctx) {
  if (solPrice && Date.now() - solPrice.at < 5 * 60e3) return solPrice;
  const j = await cg(ctx, 'simple/price', '/simple/price', { ids: 'solana', vs_currencies: 'usd' }, ctx.t0 + 4000);
  const usd = +j?.solana?.usd;
  if (Number.isFinite(usd) && usd > 0) solPrice = { at: Date.now(), usd };
  return solPrice; // the last good price if this read failed, or null
}

// ---------------------------------------------------------------------------------------------------------------
// The lookup
// ---------------------------------------------------------------------------------------------------------------

async function lookup(address, ctx) {
  const now = Date.now();
  const pnlP = readPnl(address, ctx);
  const [acc, pnl, tr, sol] = await Promise.all([readAccounts(address), pnlP, readTrades(address, ctx, pnlP), readSolUsd(ctx)]);
  if (!acc.read && !pnl && !tr.pages) return null; // nothing could be read
  ctx.timing.reads_ms = Date.now() - ctx.t0;

  // Every token the wallet has or had, from the three reads (the quote tokens left out).
  const cand = new Map();
  const get = m => { let c = cand.get(m); if (!c) cand.set(m, c = { m, rpc: false, held: false, accounts: 0, empty: 0, lamports: 0, pnl: false, trade: null, dex: null }); return c; };
  for (const a of acc.accounts) {
    if (QUOTES.has(a.mint)) continue;
    const c = get(a.mint);
    c.rpc = true; c.accounts++; c.lamports += a.lamports;
    if (/^0*$/.test(a.amount)) c.empty++; else c.held = true;
  }
  const usePnl = !!pnl?.complete;
  if (usePnl) for (const m of pnl.addresses) if (!QUOTES.has(m)) get(m).pnl = true;
  for (const [m, x] of tr.tokens) { const c = get(m); c.trade = x.last; c.dex = c.dex || x.dex; }

  // Which to check: likely launchpad tokens first (a trade on a launchpad pool, or a launchpad's vanity suffix), then
  // recently traded, held, empty accounts, the rest of the PnL list; RPC order within each.
  const likely = c => (c.dex || SUFFIX.some(([s]) => c.m.endsWith(s)) ? 0 : 1);
  const rank = c => (c.trade ? 0 : c.held ? 1 : c.rpc ? 2 : 3);
  const order = [...cand.values()].map((c, i) => [c, i])
    .sort(([a, i], [b, j]) => likely(a) - likely(b) || rank(a) - rank(b) || (b.trade || 0) - (a.trade || 0) || i - j).map(x => x[0]);
  const look = order.slice(0, LIMITS.lookup);

  const chunks = [];
  for (let i = 0; i < look.length; i += 30) chunks.push(look.slice(i, i + 30));
  const found = [];
  let unread = 0; // mints in tokens/multi calls that failed
  await each(chunks, 5, async ch => {
    const j = await cg(ctx, 'tokens/multi', `/onchain/networks/solana/tokens/multi/${ch.map(c => c.m).join(',')}`, { include: 'top_pools' });
    if (j === null) unread += ch.length;
    const pools = new Map((j?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
    for (const tok of j?.data || []) {
      const mint = tok.attributes?.address || String(tok.id || '').replace(/^solana_/, '');
      const c = cand.get(mint);
      if (!c) continue;
      c.multi = true;
      const all = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean);
      // Only a launchpad pool that names the token as its base is its launch pool (a launchpad pool quoted in this
      // token is someone else's launch); then a trade of this wallet on a launchpad pool whose base it is; then a suffix.
      const lpPool = all.find(p => LAUNCHPADS.includes(p.relationships?.dex?.data?.id) && sideOf(p, mint) === 'base') || null;
      const lp = lpPool?.relationships.dex.data.id || c.dex || SUFFIX.find(([s]) => mint.endsWith(s))?.[1];
      // Its own market (design edit 67, RULES.own_market): a pool that is another token's market counts for nothing
      // here. A token with no pool of its own among its top pools has no market of its own: no launch time SHED can
      // read from it, so it is left out of the list, as a token with no pool is.
      const rows = all.map(p => poolRow(p, mint));
      const own = ownMarket(rows, { mint, launchPool: lpPool?.attributes?.address || null, launchpads: LAUNCHPADS });
      const mine = all.filter(p => !own.foreign.has(p.attributes?.address));
      if (!lp || !mine.length) continue;
      const main = mine.reduce((a, b) => (+b.attributes.reserve_in_usd > +a.attributes.reserve_in_usd ? b : a));
      // The launch time from the token's own pools only (never another token's market); none: left out.
      const created = Math.min(...mine.map(p => Date.parse(p.attributes.pool_created_at)).filter(Number.isFinite));
      if (!Number.isFinite(created)) continue;
      // As far as CoinGecko gives it: its figure where it is liquidity_unknown_below_usd or more, else unknown. Final
      // only for a token under the volume bar; chainStep reads the listed tokens that may be at it and judges them again.
      const liq = +main.attributes.reserve_in_usd || 0, { lq } = judgeLiquidity({ reported: liq, unknownBelow: RULES.liquidity_unknown_below_usd, bar: RULES.alive_reserve_usd });
      // the token's volume_usd.h24 (every pool it is in, both sides) less its foreign pools' own; ownOf() takes off the
      // ones its pool list adds
      const vol24Token = parseFloat(tok.attributes?.volume_usd?.h24 ?? main.attributes?.volume_usd?.h24);
      const vol24 = ownVolume(vol24Token, rows, own.foreign);
      const liqFails = lq === 'pool' && liq < RULES.alive_reserve_usd;
      found.push({
        c, mint, lp, name: tok.attributes?.name, symbol: tok.attributes?.symbol, img: imageUrl(tok.attributes?.image_url), cg: coinId(tok.attributes?.coingecko_coin_id),
        // mainDex: the main pool's DEX where the token is its base (a launchpad pool quoted in it is not its curve)
        main: main.attributes.address, mainDex: sideOf(main, mint) === 'quote' ? null : main.relationships?.dex?.data?.id, launchPool: lpPool?.attributes?.address || null,
        // mainName: CoinGecko's name for its main pool where it names the token as the quote (its own pair the other way round)
        mainName: own.inverted.has(main.attributes.address) && typeof main.attributes.name === 'string' ? main.attributes.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80) : null,
        pools: mine.map(p => p.attributes?.address).filter(isAddr), // every pool of its own tokens/multi names for it
        rows, cq: own.curveQuote, foreign: own.foreign, vol24Token,
        created, liq, lq, vol24,
        // Known to have stopped without reading candles: under the bar traded in 24 hours, or liquidity under the bar by
        // CoinGecko's figure. For a token at the volume bar that figure stands only while SHED has no reading of its
        // own: chainStep sets this again for every token it judges (a reading at the bar passes it).
        stoppedNow: liqFails || (Number.isFinite(vol24) && vol24 < RULES.volume_24h_usd),
      });
    }
  });
  if (chunks.length && (ctx.failed['tokens/multi'] || 0) === chunks.length) throw new Error('tokens/multi failed for every chunk');
  ctx.timing.lookup_ms = Date.now() - ctx.t0;

  // Judge on candles: the newest LIMITS.listed, so the list is every token launched since a cut-off (complete_since,
  // which a comparison can rely on: a cap by state would keep survivors and drop the stopped), then any older one
  // that may still be trading (so the still-trading list is complete), up to LIMITS.alive_extra.
  found.sort((a, b) => b.created - a.created);
  const newest = found.slice(0, LIMITS.listed);
  const extra = found.slice(LIMITS.listed).filter(t => !t.stoppedNow).slice(0, LIMITS.alive_extra);
  let late = 0, unreadable = 0;
  const skipped = new Set(); // indexes left for lack of time (the tail of the order), unlike failed reads (at random)
  // Liquidity read on Solana for the listed tokens that may be at the volume bar (chainStep), started now and awaited
  // only by those tokens' own judging, so the others' candle reads go on meanwhile. If the step itself breaks, every
  // token it had not judged is judged as a failed read: never a pass on CoinGecko's figure alone.
  const chainP = chainStep([...newest, ...extra], ctx).catch(() => {
    const run = { ...chainBlank(), error: true };
    for (const t of [...newest, ...extra]) if (atVolumeBar(t) && !t.chainJudged) { run.at_volume_bar++; run.asked++; run.failed++; chainJudge(t, { ok: false, reason: 'not read: the read on Solana stopped' }, run); }
    return run;
  });
  const results = await each([...newest, ...extra], LIMITS.parallel, async (t, i) => {
    if (Date.now() - ctx.t0 > LIMITS.start_by_ms) { late++; skipped.add(i); return null; }
    if (t.chainAsked) await chainP;
    const r = await judge(t, ctx, now);
    if (!r) unreadable++;
    return r;
  });
  const judged = results.filter(Boolean);
  const onchain = await chainP;
  const byMint = new Map(judged.map(t => [t.m, t]));
  // Every launchpad token found that launched at or after complete_since was judged, apart from `unreadable` ones whose
  // reads failed (at random, not by state); null when nothing was left out for the caps or the time.
  const gap = newest.findIndex((t, i) => skipped.has(i));
  const complete_since = found.length - newest.length <= 0 && gap < 0 ? null
    : gap === 0 ? now : (gap > 0 ? newest[gap - 1] : newest[newest.length - 1]).created;
  ctx.timing.judged_ms = Date.now() - ctx.t0;

  // Holdings and accounts. source: 'held' = holds a balance now; 'traded' = holds none now; null = unknown (the
  // token accounts could not all be read).
  const sure = acc.read === true;
  for (const t of judged) {
    const c = cand.get(t.m);
    t.source = c.held ? 'held' : sure || c.rpc ? 'traded' : null;
    if (c.trade) t.lt = c.trade;
    if (c.accounts) { t.ac = c.accounts; t.lam = c.lamports; }
  }
  // Stopped launchpad tokens with accounts: judged ones by their candles, the rest when tokens/multi alone settles it.
  // (design edit 102, data-analyst, 8 Dec: a judged token under a day old that never reached the bar has a D, but the page shows
  // it as too young to tell, not stopped, so its accounts and SOL stay out of the stopped figures)
  const young = x => x.c === NEVER_TRADED && now - x.L < DAY;
  const stopped = found.filter(t => (byMint.has(t.mint) ? byMint.get(t.mint).D !== null && !young(byMint.get(t.mint)) : t.stoppedNow) && t.c.accounts > 0);
  const unsure = found.filter(t => !byMint.has(t.mint) && !t.stoppedNow && t.c.accounts > 0).length;

  const rpcMints = [...cand.values()].filter(c => c.rpc);
  const unreadRpc = unread ? look.filter(c => c.rpc && !c.multi).length : 0;
  const tokens = judged.sort((a, b) => b.L - a.L);
  return {
    kind: 'wallet', // design edit 74: the address is no mint account (kind_from says how that was told)
    address,
    checked: look.filter(c => c.rpc).length - unreadRpc, total: rpcMints.length, // token accounts' mints checked, of all (page: "checked N of M")
    tokens,
    history: {
      // CoinGecko's count of Solana tokens this wallet ever traded (PnL total_tokens), or null if unavailable.
      tokens_traded: pnl ? pnl.total : null,
      // where the list of traded tokens came from: 'pnl' (complete), 'trades' (recent trades only), 'accounts' (RPC only)
      source: usePnl ? 'pnl' : tr.pages ? 'trades' : 'accounts',
      complete: usePnl && order.length <= LIMITS.lookup,
      launchpad_found: found.length,                                     // launchpad tokens found, any source
      launchpad_traded: found.filter(t => t.c.pnl || t.c.trade).length,  // of those, seen in its trading history
      trades_read: tr.trades, trades_from: tr.oldest, trades_more: tr.more,
      trades_side_unknown: tr.side_unknown, // trades on a launchpad pool whose base couldn't be told (mark no launch)
      calls: ctx.calls, // CoinGecko calls for this lookup
    },
    accounts: {
      read: acc.read,                       // true, 'partial' or false
      capped: acc.capped,                   // null, 'size' (over about 40,000 accounts), 'time' or 'error'
      token_accounts: acc.accounts.length,  // every token account read, any token
      stopped_tokens: stopped.length,       // stopped launchpad tokens that still have an account
      stopped_count: sum(stopped.map(t => t.c.accounts)),   // accounts they occupy
      stopped_empty: sum(stopped.map(t => t.c.empty)),      // of which hold none of the token
      stopped_lamports: sum(stopped.map(t => t.c.lamports)), // SOL in those accounts (rent deposits), in lamports
      stopped_unlisted: stopped.filter(t => !byMint.has(t.mint)).length, // counted here but beyond the token list
      status_unknown: unsure,               // launchpad tokens with accounts left unjudged (over the caps)
    },
    // Pool reserves read on Solana by SHED for this lookup (lq 'chain' on a token; not a CoinGecko figure).
    // at_volume_bar = listed tokens that may be at the volume bar; asked = of those, sent to the read; read / failed;
    // not_asked = over LIMITS.chain_tokens, so not read. What the failed and the not-asked fall back on
    // (rules.liquidity_precedence; these two add up to failed + not_asked): coingecko_under_bar = CoinGecko's figure
    // under the bar stands (stopped); unknown = liquidity unknown, judged by trading alone (unknown_unpriced_curve: of
    // those, a launchpad curve with no quote price, rules.liquidity_unpriced_curve). read_on_curve = readings
    // of a launchpad curve's quote reserve (the token has not left its curve). rpc_calls.
    onchain,
    sol_usd: sol ? sol.usd : null,
    sol_usd_at: sol ? new Date(sol.at).toISOString() : null,
    capped: {
      mints_checked: look.length - unread, mints_left: order.length - look.length, mints_unread: unread,
      tokens_listed: tokens.length, tokens_left: found.length - tokens.length, out_of_time: late, unreadable, // unjudged: no time left, or a read failed
      complete_since, // ms: every launchpad token found that launched at or after this is listed; null if all are
      pnl_partial: !!pnl && !pnl.complete, trades_more: tr.more, rpc: acc.capped,
    },
    ...(Object.keys(ctx.failed).length ? { failed: ctx.failed } : {}),
    // some reads failed or ran out of time: CoinGecko's, or the token accounts on Solana (not over the size cap, which a
    // retry can't fix); a degraded reply is cached for 2 minutes, not 15, so a retry once the RPC is back can do better
    degraded: late + unreadable + unread > 0 || Object.keys(ctx.failed).length > 0 || (acc.read !== true && acc.capped !== 'size'),
    rules: RULES,
    generated_at: new Date(now).toISOString(),
    ms: Date.now() - ctx.t0,
    timing: ctx.timing, // ms after the start at which the reads, the token checks and the candle reads were done
  };
}

// ---------------------------------------------------------------------------------------------------------------
// One token under rule B, as scripts/fetch-snapshot.mjs judges the scene's
// ---------------------------------------------------------------------------------------------------------------

// Its own market again with its pool list's rows added (design edit 67): the foreign pools, its volume less theirs,
// and, where its main pool turns out to be another token's market (a pool pairing it with a token that launched priced
// in it), its largest own pool instead, with CoinGecko's figure for it (only before the read on Solana judged it).
// Returns the foreign pools' addresses.
function ownOf(t, list) {
  const rows = [...t.rows, ...((list && list !== NONE ? list.data : null) || []).map(p => poolRow(p, t.mint))];
  const own = ownMarket(rows, { mint: t.mint, launchPool: t.launchPool, launchpads: LAUNCHPADS, curveQuote: t.cq });
  t.foreign = own.foreign; if (own.curveQuote) t.cq = own.curveQuote;
  t.vol24 = ownVolume(t.vol24Token, rows, own.foreign);
  t.pools = t.pools.filter(p => !own.foreign.has(p));
  if (t.main && own.foreign.has(t.main)) {
    const best = rows.filter(r => r.address && !own.foreign.has(r.address)).reduce((a, b) => (!a || b.reserve > a.reserve ? b : a), null);
    t.main = best?.address || t.launchPool || null; t.mainDex = null; t.mainName = null;
    if (!t.chainJudged) {
      t.liq = best && Number.isFinite(best.reserve) ? best.reserve : 0; t.liqCg = t.liq;
      t.lq = judgeLiquidity({ reported: t.liq, unknownBelow: RULES.liquidity_unknown_below_usd, bar: RULES.alive_reserve_usd }).lq;
    }
  }
  t.stoppedNow = t.stoppedNow || (Number.isFinite(t.vol24) && t.vol24 < RULES.volume_24h_usd);
  return own.foreign;
}

// Every pool CoinGecko lists for the token (first page), read once per lookup: the JSON, NONE (none listed) or null
// (the read failed).
const poolList = (t, ctx, until) => (t.poolsP ??= cg(ctx, 'token pools', `/onchain/networks/solana/tokens/${t.mint}/pools`, {}, until));

// Liquidity read on Solana (RULES.liquidity_onchain), as step 3b of the script: for the tokens given whose 24-hour
// volume is not known to be under the bar, whatever CoinGecko reports for them (LIMITS.chain_tokens at most), every
// pool known for the token (tokens/multi's top pools and CoinGecko's list of its pools) is read in one batch and
// judgeLiquidity() decides (RULES.liquidity_precedence). When more than LIMITS.chain_tokens qualify, the ones a
// missing read would leave unknown go first: those CoinGecko reports the bar or more for, then those it reports under
// liquidity_unknown_below_usd for; those CoinGecko already puts under the bar go last, since without a reading they
// stay stopped on its figure. A
// token whose pool list could not be read is not read on Solana either: a pool might be missing. The quote tokens'
// prices come from CoinGecko's token_price endpoint, one call. Bounded by LIMITS.chain_ms. A failed read, a token
// over the limit and a step that ran out of time are all judged the same way, with lqw saying why: never a pass on
// CoinGecko's figure alone (the Pump.fun and LaunchLab curves are read since 4 Dec, so no exception is left).
const chainBlank = () => ({ at_volume_bar: 0, asked: 0, read: 0, read_on_curve: 0, failed: 0, not_asked: 0, coingecko_under_bar: 0, unknown: 0, unknown_unpriced_curve: 0, rpc_calls: 0 });
const atVolumeBar = t => !(Number.isFinite(t.vol24) && t.vol24 < RULES.volume_24h_usd);
// One token judged from its read (or the lack of one); t.liqCg keeps CoinGecko's figure whatever the rule uses.
// t.last: a reading SHED remembers, only in a token check of a launch the snapshot holds read under the bar (checkToken,
// decision 13; the script's rule, judgeLiquidity 3a); a wallet's tokens have none. t.chainRead keeps the read itself, for
// why liquidity is unknown (unreadableOf).
function chainJudge(t, read, run) {
  const R = RULES.alive_reserve_usd;
  if (!Number.isFinite(t.liqCg)) t.liqCg = t.liq;
  const j = judgeLiquidity({ reported: t.liqCg, read, last: t.last, mainPool: t.main, unknownBelow: RULES.liquidity_unknown_below_usd, bar: R });
  t.lq = j.lq; t.liq = j.liq; if (j.lqw) t.lqw = j.lqw; if (j.lqm) t.lqm = j.lqm; t.chainJudged = true; t.chainRead = read;
  if (!read.ok) { if (j.lq === 'pool') run.coingecko_under_bar++; else if (j.lq === 'chain') run.remembered = (run.remembered || 0) + 1; else { run.unknown++; if (read.unpriced_curve === true) run.unknown_unpriced_curve++; } }
  else if (read.state === 'curve') run.read_on_curve++;
  // stopped on liquidity: a reading, or a CoinGecko figure that stands, under the bar; whatever it traded
  t.stoppedNow = (j.lq !== 'unknown' && j.liq < R) || (Number.isFinite(t.vol24) && t.vol24 < RULES.volume_24h_usd);
}
async function chainStep(tokens, ctx) {
  const run = chainBlank();
  const R = RULES.alive_reserve_usd, U = RULES.liquidity_unknown_below_usd;
  // Read first the tokens a reading can change most: CoinGecko puts them at the bar or over (unread they are
  // "liquidity unknown", never a pass); then those with no usable CoinGecko figure; last those CoinGecko already fails.
  const order = t => (t.liq >= R ? 0 : t.liq >= U ? 2 : 1);
  const want = tokens.filter(atVolumeBar).sort((a, b) => order(a) - order(b)); // stable: newest first within each group
  const ask = want.slice(0, LIMITS.chain_tokens);
  // before the first await, so a token's own judging never sees a figure this step has yet to replace
  for (const t of want.slice(LIMITS.chain_tokens)) chainJudge(t, { ok: false, reason: 'not read: over the limit for one lookup' }, run);
  for (const t of ask) t.chainAsked = true; // judging these waits for this step
  run.at_volume_bar = want.length; run.asked = ask.length; run.not_asked = want.length - ask.length;
  if (!ask.length) return run;
  const end = Math.min(ctx.deadline, Date.now() + LIMITS.chain_ms);
  const listed = new Map(); // mint -> the pool addresses CoinGecko lists; absent when the list could not be read
  let results = new Map();
  try {
    const lists = await each(ask, LIMITS.parallel, t => poolList(t, ctx, Math.min(end, Date.now() + LIMITS.chain_list_ms)));
    ask.forEach((t, i) => {
      if (lists[i] === null) { t.poolsP = undefined; return; } // not read: judge() may ask again with its own time
      const foreign = ownOf(t, lists[i]); // never another token's market (design edit 67)
      listed.set(t.mint, (lists[i]?.data || []).map(p => p?.attributes?.address).filter(a => isAddr(a) && !foreign.has(a)));
    });
    const res = await readLiquidity({
      fetch, rpcUrl: RPC, barUsd: R, timeoutMs: LIMITS.chain_call_ms, deadline: end, maxPools: LIMITS.chain_pools,
      // CoinGecko's main pool first, so it is always among the pools read
      tokens: ask.filter(t => listed.has(t.mint)).map(t => ({ mint: t.mint, pools: [...new Set([t.main, t.launchPool, ...t.pools, ...listed.get(t.mint)].filter(p => p && !t.foreign.has(p)))] })),
      prices: async mints => {
        const ms = mints.filter(isAddr).slice(0, TOKEN_PRICE_MAX);
        return parseTokenPrices(await cg(ctx, 'token price', `/onchain/simple/networks/solana/token_price/${ms.join(',')}`, {}, end), ms);
      },
    });
    run.rpc_calls = res.rpc_calls; results = res.results;
  } catch { /* every token asked is a failed read below */ }
  for (const t of ask) {
    const got = results.get(t.mint) || { ok: false, reason: listed.has(t.mint) ? 'not read' : 'pool list not read' };
    if (got.ok) run.read++; else run.failed++;
    chainJudge(t, got, run);
  }
  return run;
}

// [timestamp s, open, high, low, close, volume] rows to [[start ms, { v, h, c }], ...] by start, from the candle before launch.
function toSeries(rows, created, into = new Map()) {
  for (const [ts, , h, , c, v] of rows) {
    const k = ts * 1000;
    if (k < created - CANDLE) continue;
    const cur = into.get(k) || { v: 0, h: 0, c };
    cur.v += +v || 0; cur.h = Math.max(cur.h, +h || 0); cur.c = +c; into.set(k, cur);
  }
  return [...into.entries()].sort((a, b) => a[0] - b[0]);
}
// The start of the last candle at which the 24 hours of candles ending there held the bar, or null (as the script).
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
// Two series of the same pool: totals within 2% and the same busiest candle (as the script).
function samePool(a, b) {
  const tot = s => s.reduce((n, [, x]) => n + x.v, 0), top = s => s.reduce((m, c) => (c[1].v > (m?.[1].v ?? -1) ? c : m), null)?.[0];
  const sa = tot(a), sb = tot(b);
  return Math.abs(sa - sb) <= 0.02 * Math.max(sa, sb) + 1 && top(a) === top(b);
}

async function judge(t, ctx, now) {
  const V = RULES.volume_24h_usd;
  const graduated = !LAUNCHPADS.includes(t.mainDex);
  const limit = Math.max(2, Math.min(1000, Math.ceil((now - t.created) / CANDLE) + 2));
  const ohlcv = (kind, id, lim, agg) => cg(ctx, `${kind} ohlcv`, `/onchain/networks/solana/${kind}s/${id}/ohlcv/${agg ? 'hour' : 'day'}`, { ...(agg ? { aggregate: 4 } : {}), limit: lim, currency: 'usd' });
  // A graduated token's top pools usually leave out its launch pool, so its launch time comes from its pools list.
  // Every token's list is read (data-analyst, 3 Dec): tokens/multi names one pool, and a token whose top pool is its
  // launch pool can trade in another (78 of the 335 launches with more than one pool in the 3 Dec 22:05 UTC snapshot).
  const [chart, list] = await Promise.all([
    ohlcv('token', t.mint, graduated ? 1000 : limit, true),
    poolList(t, ctx),
  ]);
  if (list === null && graduated && !t.launchPool) return null; // a graduated token's launch time is unknown: not judged on a guess
  const pools = list === null ? undefined : list; // the list failed for a token whose launch pool is known: judged on its chart, as before
  const foreign = ownOf(t, pools); // its own market (design edit 67): these pools count for nothing below
  let created = t.created, launchPool = t.launchPool;
  for (const p of pools?.data || []) {
    if (!LAUNCHPADS.includes(p.relationships?.dex?.data?.id) || sideOf(p, t.mint) !== 'base') continue; // its own launch pools only
    const at = Date.parse(p.attributes?.pool_created_at);
    if (Number.isFinite(at) && at <= created) { created = at; launchPool = p.attributes.address; }
  }
  t.judgedLaunchPool = launchPool; // the token check reads its launch date's source and its curve's fee holder by it
  // Every pool that list names (letters and digits only: an address goes into a request path).
  const listed = (pools?.data || []).map(p => p?.attributes?.address).filter(a => typeof a === 'string' && /^[A-Za-z0-9]{8,64}$/.test(a) && !foreign.has(a));
  // A pool's candles: rows, [] if CoinGecko has none, null if the read failed.
  const poolRows = async pool => { const j = await ohlcv('pool', pool, 1000, true); return j === null ? null : j?.data?.attributes?.ohlcv_list || []; };
  const candlePools = [], traded = []; // traded: pools with trading in reach; one beyond the launch pool means it left the curve
  if (chart === null) return null; // candles unread: not judged
  // with a foreign pool known, CoinGecko's token chart (its "most liquid" pool) may be that pool: its own pools are read instead
  let rows = foreign.size ? null : chart?.data?.attributes?.ohlcv_list;
  if (!rows) { // CoinGecko has no token chart: its launch and main pools' own candles
    rows = [];
    for (const pool of new Set([launchPool, t.main].filter(Boolean))) {
      const pr = await poolRows(pool);
      if (pr === null) return null;
      rows.push(...pr); candlePools.push(pool); if (toSeries(pr, created).some(([, x]) => x.v > 0)) traded.push(pool);
    }
  }
  const truncated = rows.length >= 1000 && Math.min(...rows.map(r => r[0])) * 1000 > created + CANDLE;
  let series = toSeries(rows, created);
  const measure = () => ({
    c24: sum(series.filter(([ts]) => ts >= now - WINDOW).map(([, x]) => x.v)),
    c28: sum(series.filter(([ts]) => ts >= now - WINDOW - CANDLE).map(([, x]) => x.v)),
    q: lastQualified(series, now),
  });
  let m = measure();
  // A token with more than one pool, as in scripts/fetch-snapshot.mjs (RULES.history_from, 3 Dec): CoinGecko's token
  // chart reads one pool, so the candles of its launch pool, its main pool and the pools its list names (4 at most
  // here) are added, each read by its address and left out once if it is the chart's own (compared with the chart
  // alone, never with the running sum). A token with only one known pool has it read by address only when volume_usd.h24 isn't
  // backed by its candles, as before.
  const high = () => Number.isFinite(t.vol24) && t.vol24 >= V && t.vol24 > RULES.h24_max_over_candles * m.c28;
  const known = [...new Set([launchPool, t.main, ...listed].filter(p => p && !foreign.has(p)))]; // every pool of its own known here
  const others = known.filter(p => !candlePools.includes(p)).slice(0, 4);      // those not read yet (without a token chart, two were read above)
  if (others.length && (known.length > 1 || high())) {
    const chartSeries = series;
    let chartSeen = candlePools.length > 0; // no token chart: the pools read above are the history already
    const read = await Promise.all(others.map(poolRows));
    if (read.some(r => r === null)) return null; // a pool's candles unread: not judged
    const into = new Map(series.map(([k, x]) => [k, { ...x }]));
    others.forEach((pool, i) => {
      const s2 = toSeries(read[i], created);
      if (!s2.some(([, x]) => x.v > 0)) return; // no trading in reach, as the script: not added, not the chart's, not a sign it left the curve
      traded.push(pool);
      if (!chartSeen && samePool(s2, chartSeries)) { chartSeen = true; return; }
      for (const [k, x] of s2) { const cur = into.get(k) || { v: 0, h: 0, c: x.c }; cur.v += x.v; cur.h = Math.max(cur.h, x.h); into.set(k, cur); }
      candlePools.push(pool);
    });
    series = [...into.entries()].sort((a, b) => a[0] - b[0]);
    m = measure();
  }
  const unbacked = high(); // volume_usd.h24 still not backed by every pool's candles: judged on the candles
  const leftCurve = graduated || traded.some(p => p !== launchPool);
  const v24 = Number.isFinite(t.vol24) && !unbacked ? t.vol24 : m.c24;
  const alive = (t.lq === 'unknown' || t.liq >= RULES.alive_reserve_usd) && v24 >= V;

  let res = '4h', death = alive ? null : Math.min(now, Math.max(created + HOUR, m.q !== null ? m.q + CANDLE : created + HOUR));
  let days = null; // [[day start ms, { v, h, c }]] when the 4-hour candles don't reach back far enough
  if (!alive && !t.keep && truncated && m.q === null) {
    const dj = await ohlcv('token', t.mint, 1000, false);
    if (dj === null) return null;
    const d = dj?.data?.attributes?.ohlcv_list;
    if (d?.length) {
      days = toSeries(d, created);
      const lastDay = days.filter(([, x]) => x.v >= V).pop();
      death = Math.min(now, Math.max(created + HOUR, lastDay ? lastDay[0] + DAY : created + HOUR));
      res = '1d';
    }
  }
  // A token check of a launch the snapshot holds (checkToken, decision 13, 7 Dec): a drop-off the snapshot already has keeps
  // its date, its loosening and its reason, since a drop-off keeps the date it was first seen; a launch the snapshot counted
  // as trading that has stopped since is never dated before that sample, as the script dates it (tradeDeath: never before
  // the last run that counted it as still trading). The chart, the peak and the figures are this check's.
  if (!alive && t.keep) death = t.keep.D;
  else if (!alive && Number.isFinite(t.lastAlive)) death = Math.max(death, Math.min(now, t.lastAlive));
  const life = series.filter(([ts]) => death === null || ts < death);
  const peak4 = Math.max(0, ...life.map(([, x]) => x.v));
  const bar = Math.max(LOOSE.min_candle_usd, LOOSE.share_of_peak * peak4);
  const lastStrong = life.filter(([, x]) => x.v >= bar).pop();
  const loose = alive ? null : t.keep ? Math.min(death, t.keep.S) : !lastStrong ? created : Math.min(death, Math.max(created, lastStrong[0] + CANDLE));
  const maxHigh = Math.max(0, ...life.map(([, x]) => x.h));
  const lastClose = life.length ? life[life.length - 1][1].c : 0;
  // Daily volumes for the card ("peak daily volume") and its sparkline: the 4-hour candles summed by UTC day.
  // dayN: each volume's UTC day (days since 1 Jan 1970), so the card can draw them on calendar days, a zero for a day
  // without trades (design edit 103, atomiquest, 8 Dec: the candles skip such days)
  let daily, dayN;
  if (days) { const k = days.filter(([ts]) => death === null || ts < death); daily = k.map(([, x]) => x.v); dayN = k.map(([ts]) => Math.floor(ts / DAY)); }
  else {
    const by = new Map();
    for (const [ts, x] of life) { const d = Math.floor(ts / DAY) * DAY; by.set(d, (by.get(d) || 0) + x.v); }
    const e = [...by.entries()].sort((a, b) => a[0] - b[0]);
    daily = e.map(([, v]) => v); dayN = e.map(([d]) => Math.round(d / DAY));
  }
  return {
    s: t.symbol || '', n: t.name || t.symbol || '', m: t.mint, lp: t.lp, p: t.main, ...(t.mainName ? { pn: t.mainName } : {}),
    L: created, D: death, S: loose,
    c: alive ? null : t.keep ? t.keep.c : v24 >= V ? `${t.lq === 'pool' ? 'Main pool' : 'Pools'} under $${RULES.alive_reserve_usd.toLocaleString('en-US')} of liquidity` // "Pools": lq chain, SHED's reading on Solana
      : (res === '4h' ? m.q === null : !days.some(([, x]) => x.v >= V)) ? 'Never really traded' : !leftCurve ? 'Stalled on the bonding curve'
      : maxHigh > 0 && lastClose / maxHigh < 0.05 ? 'Price fell over 95%' : 'Trading dried up',
    // r: the liquidity rule B used (lq pool: CoinGecko's; lq chain: read on Solana by SHED); with lq unknown,
    // CoinGecko's figure under the threshold, which the rule does not use. lqw: why the read on Solana failed.
    pk: Math.round(Math.max(0, ...daily)), r: Math.round(Number.isFinite(t.liq) ? t.liq : 0), lq: t.lq, ...(t.lqw ? { lqw: t.lqw } : {}),
    ...(Number.isFinite(t.lqm) ? { lqm: new Date(t.lqm).toISOString() } : {}), // when a remembered reading was made (t.last)
    v: daily.slice(-48).map(Math.round),
    vd: dayN.slice(-48),
    v24: Math.round(v24),
    res,
    ...(t.img ? { img: t.img } : {}),
    ...(t.cg ? { cg: t.cg } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The token check (design edit 74, 7 Dec): one token address, judged live by SHED's rule, as a wallet's tokens are
// ---------------------------------------------------------------------------------------------------------------
//
// What a check reads. On Solana: the address's account (addressKind), and for a token trading now its mint account
// again through lib/onchain-mint.js (the warning sign authority) and its pools' reserves (chainStep, as above). From
// CoinGecko, in this order (cg(), counted in calls):
//   1. /onchain/networks/solana/tokens/multi/{mint}?include=top_pools  the token (name, symbol, logo, coin id, its
//      24-hour volume) and its top pools; a token CoinGecko doesn't list is "unknown"
//   2. /onchain/networks/solana/tokens/{mint}/pools  every pool CoinGecko lists for it (first page), asked beside 1:
//      its launch pool and launch date, its own market (design edit 67) and the warning signs' trade counts
//   3. /onchain/simple/networks/solana/token_price/{quote mints}  only when its own 24-hour volume is at the bar: the
//      price of the quote token in its pools, for the reading on Solana
//   4. /onchain/networks/solana/tokens/{mint}/ohlcv/hour?aggregate=4  its 4-hour candles (judge)
//   5. /onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=4  up to 4 more, only for a token with more than one
//      pool of its own (or with a 24-hour volume its candles don't back), as the scene reads them; and
//      tokens/{mint}/ohlcv/day once, only for a token older than 1,000 candles that dropped off
//   6. /onchain/networks/solana/tokens/{mint}/info  only for a token trading now: holders, for the warning signs
// So 3 calls for a token that dropped off with one pool, 5 for one trading on its curve, 7 for one trading after it
// left its curve (its curve and its new pool both read). At most 11 (no token chart at CoinGecko, so its launch and main
// pools' candles are read, plus 4 more pools), and a call retried after a 429 or a 5xx counts again (cg(), up to 3
// tries). When the read on Solana that tells a token from a wallet fails, call 1 is made first to decide, and reused.
//
// Its launchpad: the launchpad of a launchpad pool that CoinGecko names the token as the base of (its top pools or its
// list; launchpad.from 'pool'), else a launchpad's vanity suffix (from 'suffix'), as the wallet lookup finds one; else
// null: not a launchpad launch SHED covers, and it is still judged. Its launch date: that launch pool's creation
// (launched.from 'launch_pool'), else the earliest creation of its own pools CoinGecko lists (from 'first_pool'; a
// token with many pools may have older ones beyond the first page).
//
// state, from the judged token exactly as the page reads a snapshot token (index.html, notYet and the card's state):
//   still_trading      rule B passes: D null, liquidity known (lq chain or pool)
//   liquidity_unknown  trading at the bar, liquidity unknown (lq unknown): D null; SHED doesn't count it as still trading
//   too_young          never had 24 hours at the bar (c 'Never really traded') and under a day old at the check
//   dropped_off        anything else
// followed: whether the token is one of the launches SHED follows, in data/snapshot.json of this deployment (the same
// file the page loads), with its row there (i), f (1 followed from birth, 2 backfilled) and state, the snapshot's own
// verdict at its generated_at (snapshot_at), named as above. The registry (data/registry.json) isn't deployed; a launch
// in it but not in the snapshot (outside the hourly sample) isn't shown.
//
// A launch the snapshot holds (decisions 13 and 14 after edit 74, 7 Dec): only today's state, its figures (volume,
// liquidity, the chart) and its warning signs are live; its history is the snapshot's, so the check and the scene agree:
//   - its launch time (L) and its tests at the 24-hour, 7-day and 30-day marks (m1, m7, m30);
//   - dropped off in the snapshot and still not trading by this check: the snapshot's drop-off date, loosening and reason
//     (D, S, c), since a drop-off keeps the date it was first seen (drop_off_from 'snapshot');
//   - trading in the snapshot (still trading or liquidity unknown) and stopped now: dated by this check, never before the
//     snapshot (the script's rule: never before the last run that counted it as still trading);
//   - read on Solana under the bar in the snapshot and its read fails now: that reading stands, as the script keeps a
//     reading it remembers (judgeLiquidity 3a; without the pool it was made on, only while CoinGecko reports under the bar);
//   - dropped off in the snapshot but passing rule B now: still trading. The script judges rule B afresh on every run and
//     counts such a launch as still trading again (finalize; "still trading again" in --rejudge), so the gecko catches up
//     at the next refresh; the first-seen date belongs to a drop-off that still stands. The page says when the live state
//     differs from the snapshot's (followed.state).

const NEVER_TRADED = 'Never really traded';
const GT_POOL = 'https://www.geckoterminal.com/solana/pools/';
const UTM = '?utm_source=shed&utm_medium=referral';
// Plain errors, with kind 'token' and a code the page can tell apart.
const TOKEN_ERRORS = {
  unreadable: a => ({ kind: 'token', address: a, code: 'unreadable', error: "Couldn't read that token right now. Try again in a minute." }),
  unknown: a => ({ kind: 'token', address: a, code: 'unknown_token', error: "CoinGecko has no data for this token yet, so SHED can't judge it. A token minutes old may not be listed yet." }),
  noPool: a => ({ kind: 'token', address: a, code: 'no_pool', error: "CoinGecko lists no pool for this token, so SHED can't tell whether it trades." }),
  curveUnlisted: (a, lp) => ({ kind: 'token', address: a, code: 'curve_unlisted', error: `This token is still on its ${lp} curve, which CoinGecko doesn't list, so SHED can't tell whether it trades.` }),
  noOwnPool: a => ({ kind: 'token', address: a, code: 'no_own_pool', error: "CoinGecko lists this token only as the price unit of other tokens' pools: it has no market of its own for SHED to judge." }),
};
const tokenMint = d => (typeof d?.attributes?.address === 'string' ? d.attributes.address : String(d?.id || '').replace(/^solana_/, ''));

// One JSON-RPC call (design edit 121): its result, or null when it failed twice. ctx.rpc counts the calls made. The RPC URL
// can hold a key: never logged or returned.
async function rpcCall(ctx, method, params, until = Infinity) {
  for (let i = 0; i < 2; i++) {
    const left = Math.min(LIMITS.curve_call_ms, until - Date.now());
    if (left < 300) break;
    ctx.rpc = (ctx.rpc || 0) + 1;
    try {
      const r = await fetch(RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(left), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      if (!r.ok) { if (r.status === 429 || r.status >= 500) { await sleep(300); continue; } break; }
      const j = await r.json();
      if (j?.error || !j || !('result' in j)) { await sleep(300); continue; }
      return j.result;
    } catch { /* a timeout or a network error: tried once more */ }
  }
  return null;
}
// mint -> { lp, curve } for the mints whose own curve is on Solana (design edit 121, see LAUNCHLAB_PLATFORMS), or null when
// a read failed (then nothing is claimed for those mints). 50 mints a call (100 addresses).
async function readCurves(ctx, mints, until) {
  const { pda, unb58, b58 } = KEY_HELPERS, out = new Map();
  const ask = mints.filter(isAddr).map(m => ({ m, pump: pda([Buffer.from('bonding-curve'), unb58(m)], PUMP_PROGRAM), ll: pda([Buffer.from('pool'), unb58(m), unb58(WSOL_MINT)], LAUNCHLAB_PROGRAM) }));
  let ok = true;
  for (let i = 0; i < ask.length; i += 50) {
    const ch = ask.slice(i, i + 50), keys = ch.flatMap(x => [x.pump, x.ll]);
    const r = await rpcCall(ctx, 'getMultipleAccounts', [keys, { encoding: 'base64', commitment: 'confirmed', dataSlice: { offset: 0, length: LL_POOL.min } }], until);
    if (!Array.isArray(r?.value) || r.value.length !== keys.length) { ok = false; continue; }
    ch.forEach((x, k) => {
      const a = r.value[2 * k], b = r.value[2 * k + 1];
      const p = a && a.owner === PUMP_PROGRAM && Array.isArray(a.data) ? Buffer.from(a.data[0] || '', 'base64') : null;
      if (p && p.length >= PUMP_CURVE.min && p.subarray(0, 8).toString('hex') === PUMP_CURVE.disc) { out.set(x.m, { lp: 'pump-fun', curve: x.pump, onCurve: p[PUMP_CURVE.complete] === 0 }); return; }
      const d = b && b.owner === LAUNCHLAB_PROGRAM && Array.isArray(b.data) ? Buffer.from(b.data[0] || '', 'base64') : null;
      if (d && d.length >= LL_POOL.min && d.subarray(0, 8).toString('hex') === LL_POOL.disc && b58(d.subarray(LL_POOL.base, LL_POOL.base + 32)) === x.m)
        out.set(x.m, { lp: LAUNCHLAB_PLATFORMS[b58(d.subarray(LL_POOL.config, LL_POOL.config + 32))] || 'raydium-launchlab', curve: x.ll, onCurve: d[LL_POOL.status] === 0 });
    });
  }
  return ok || out.size ? out : null;
}
// The curve's first transaction, in ms: the oldest successful one of its signatures, when the last page read is not full; else null
async function curveDate(ctx, curve, until) {
  let before;
  for (let i = 0; i < LIMITS.curve_pages; i++) {
    const r = await rpcCall(ctx, 'getSignaturesForAddress', [curve, { limit: 1000, commitment: 'confirmed', ...(before ? { before } : {}) }], until);
    if (!Array.isArray(r) || !r.length) return null;
    // the oldest transaction that succeeded (a failed earlier attempt is not the launch; data-analyst, 8 Dec)
    if (r.length < 1000) { const ok = r.filter(x => x && x.err == null), t = ok.length ? ok[ok.length - 1].blockTime : null; return Number.isFinite(t) ? t * 1000 : null; }
    before = r[r.length - 1].signature;
  }
  return null;
}

// The address's account on Solana: { ok: true, mint, program } or { ok: false } when the read failed. A mint account is
// one owned by either token program that the RPC decodes as type 'mint'; where it sends the raw bytes instead (an
// extension it can't decode), an 82-byte SPL Token account, or a Token-2022 account whose account-type byte (165) says
// mint. No account at all (a wallet never funded) is no mint. The RPC URL can hold a key: never logged or returned.
async function readAccountKind(address) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(RPC, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(LIMITS.kind_ms),
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [address, { encoding: 'jsonParsed', commitment: 'confirmed' }] }),
      });
      if (!r.ok) { if (r.status === 429 || r.status >= 500) { await sleep(300); continue; } break; }
      const j = await r.json();
      if (j?.error || !j?.result || !('value' in j.result)) { await sleep(300); continue; }
      const v = j.result.value;
      if (v === null) return { ok: true, mint: false, program: null };
      const program = v?.owner === TOKEN_PROGRAMS[0] ? 'token' : v?.owner === TOKEN_PROGRAMS[1] ? 'token-2022' : null;
      if (!program) return { ok: true, mint: false, program: null };
      let mint = false;
      if (v.data && typeof v.data === 'object' && !Array.isArray(v.data)) mint = v.data.parsed?.type === 'mint';
      else if (Array.isArray(v.data) && v.data[1] === 'base64' && typeof v.data[0] === 'string') {
        const d = Buffer.from(v.data[0], 'base64');
        mint = program === 'token' ? d.length === 82 : d.length === 82 || (d.length > 165 && d[165] === 1);
      }
      return { ok: true, mint, program: mint ? program : null };
    } catch { /* a timeout or a network error: tried once more */ }
  }
  return { ok: false };
}

// 'token' or 'wallet', and how SHED told (from: 'solana', 'coingecko', or 'unknown' when neither could say: a wallet,
// as before). multi: CoinGecko's reply when it decided, reused by checkToken.
async function addressKind(address, ctx) {
  const r = await readAccountKind(address);
  if (r.ok) return r.mint ? { kind: 'token', from: 'solana', program: r.program } : { kind: 'wallet', from: 'solana' };
  const j = await cg(ctx, 'tokens/multi', `/onchain/networks/solana/tokens/multi/${address}`, { include: 'top_pools' }, ctx.t0 + LIMITS.kind_cg_ms);
  if (j && (j.data || []).some(d => tokenMint(d) === address)) return { kind: 'token', from: 'coingecko', program: null, multi: j };
  // a wallet: the failed call is not the wallet's, so it doesn't mark the wallet's reply degraded
  if (j === null) delete ctx.failed['tokens/multi'];
  return { kind: 'wallet', from: j === null ? 'unknown' : 'coingecko' };
}

// The deployment's own snapshot (vercel.json includes data/snapshot.json with this function): mint -> its row, read
// once per server instance. null when it can't be read (followed is then null: unknown).
let follow;
function snapshotRow(mint) {
  if (follow === undefined) {
    follow = null;
    const paths = [];
    try { paths.push(fileURLToPath(new URL('../data/snapshot.json', import.meta.url))); } catch { /* no file URL */ }
    paths.push(join(process.cwd(), 'data', 'snapshot.json'));
    for (const p of paths) {
      try {
        const s = unpackSnapshot(JSON.parse(readFileSync(p, 'utf8')));
        if (!Array.isArray(s.tokens)) continue;
        follow = { at: s.generated_at ?? null, atMs: Date.parse(s.generated_at), ws: Date.parse(s.window_start), bf: Date.parse(s.backfill_from), rows: new Map(s.tokens.map((x, i) => [x.m, { i, x }])) };
        break;
      } catch { /* next path */ }
    }
  }
  if (!follow) return null;
  return { snap: follow, row: follow.rows.get(mint) || null };
}
// The snapshot's verdict on one of its tokens at its generated_at, as the page reads it at the end of the scene
// (index.html: notYet, and D null with lq unknown); null where its times can't be read.
function snapshotState(x, snap) {
  if (!Number.isFinite(snap.atMs) || !Number.isFinite(snap.ws) || !Number.isFinite(x.L)) return null;
  if (x.D === null) return x.lq === 'unknown' ? 'liquidity_unknown' : 'still_trading';
  return x.c === NEVER_TRADED && snap.atMs - (snap.ws + x.L * DAY) < DAY ? 'too_young' : 'dropped_off';
}
function followedOf(mint) {
  const f = snapshotRow(mint);
  if (!f) return null;
  if (!f.row) return { in_snapshot: false, snapshot_at: f.snap.at };
  const { i, x } = f.row, state = snapshotState(x, f.snap);
  return { in_snapshot: true, i, f: x.f, snapshot_at: f.snap.at, ...(state ? { state } : {}) };
}
// What a check takes from the snapshot for a launch it holds (see above), set on the token before it is judged: hist
// (L, the marks), keep (a drop-off that stands: D, S, c), lastAlive (the sample that counted it as trading) and last (a
// reading under the bar). Times in ms, from the snapshot's days after window_start (to 0.0001 day).
function fromSnapshot(t, mint) {
  const f = snapshotRow(mint);
  if (!f?.row) return;
  const { x } = f.row, { snap } = f, state = snapshotState(x, snap);
  if (!state) return;
  const ms = d => Math.round(snap.ws + d * DAY);
  t.hist = { L: ms(x.L), ...Object.fromEntries(['m1', 'm7', 'm30'].filter(k => x[k] === 1 || x[k] === 0 || x[k] === -1).map(k => [k, x[k]])) };
  if (state === 'dropped_off' && Number.isFinite(x.D) && typeof x.c === 'string') t.keep = { D: ms(x.D), S: ms(Number.isFinite(x.S) ? x.S : x.D), c: x.c };
  else if (x.D === null) t.lastAlive = snap.atMs;
  if (x.lq === 'chain' && Number.isFinite(x.r) && x.r >= 0 && x.r < RULES.alive_reserve_usd) {
    const at = typeof x.lqm === 'string' ? Date.parse(x.lqm) : snap.atMs;
    if (Number.isFinite(at)) t.last = { usd: x.r, at };
  }
}
// Why liquidity is unknown, where the reason is the exchanges (decision 16 after edit 74): every pool that failed is on a
// program SHED doesn't decode (lib/onchain-liquidity.js: "program not decoded"), apart from pools past the read's limit.
// 'all': none of its pools could be read; 'main': none of those read first (its main pool and its listed pools, CoinGecko's
// order) could, and more were left unread; 'some': others were read, under the bar. null for any other reason (a failed
// call, a curve whose quote token has no price, a check on an account that failed, a read not made).
function unreadableOf(read) {
  if (!read || read.ok || read.unpriced_curve === true) return null;
  const parts = String(read.reason || '').split('; ');
  const nd = p => /^program not decoded \(/.test(p), more = p => /^more than \d+ pools known, the rest not read$/.test(p);
  if (!parts.some(nd) || !parts.every(p => nd(p) || more(p))) return null;
  return read.pools_read > 0 ? 'some' : parts.some(more) ? 'main' : 'all';
}

// The state's name from a judged token (as the page reads it; see above).
function stateOf(r, now) {
  if (r.D === null) return r.lq === 'unknown' ? 'liquidity_unknown' : 'still_trading';
  return r.c === NEVER_TRADED && now - r.L < DAY ? 'too_young' : 'dropped_off';
}

// The 24-hour trades of its own top pools (tokens/multi), for the warning signs only where its pool list gives none, as
// the script's step 2 reads them: the trades added over the pools, and the pool with the most of them.
function topTrades(objs, foreign) {
  let trades = NaN, busy = null;
  for (const p of objs) {
    if (!p?.attributes?.address || foreign.has(p.attributes.address)) continue;
    const tx = p.attributes.transactions?.h24;
    if (tx && Number.isFinite(+tx.buys) && Number.isFinite(+tx.sells)) {
      const n = +tx.buys + +tx.sells;
      trades = (Number.isFinite(trades) ? trades : 0) + n;
      if (!busy || n > busy.trades) busy = { trades: n, buyers: asCount(tx.buyers), sellers: asCount(tx.sellers), traders: asCount(tx.unique_traders) };
    }
  }
  return { trades, busy };
}

// Returns { status, body }: 200 with the judged token, or 200 with a plain error and its code (no 404: a browser logs those as console errors) (unknown token, no pool, no pool of its
// own), 502 when CoinGecko couldn't be read.
async function checkToken(mint, ctx, what) {
  const now = Date.now();
  const multiP = what.multi ? Promise.resolve(what.multi) : cg(ctx, 'tokens/multi', `/onchain/networks/solana/tokens/multi/${mint}`, { include: 'top_pools' });
  const listP = cg(ctx, 'token pools', `/onchain/networks/solana/tokens/${mint}/pools`);
  const [multi, list] = await Promise.all([multiP, listP]);
  const fail = (status, body) => ({ status, body: { ...body, kind_from: what.from, calls: ctx.calls, generated_at: new Date(now).toISOString() } });
  if (multi === null) return fail(502, TOKEN_ERRORS.unreadable(mint));
  const tok = (multi.data || []).find(d => tokenMint(d) === mint);
  if (!tok) return fail(200, TOKEN_ERRORS.unknown(mint));

  const included = new Map((multi.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
  const top = (tok.relationships?.top_pools?.data || []).map(ref => included.get(ref.id)).filter(p => p?.attributes?.address);
  const listed = list && Array.isArray(list.data) ? list.data.filter(p => p?.attributes?.address) : [];
  if (!top.length && !listed.length) return list === null ? fail(502, TOKEN_ERRORS.unreadable(mint)) : fail(200, TOKEN_ERRORS.noPool(mint));
  const byAddr = new Map([...listed, ...top].map(p => [p.attributes.address, p]));
  const dexOf = p => p?.relationships?.dex?.data?.id;

  // its launch pool: the earliest launchpad pool that names it as the base (a launchpad pool quoted in it is another
  // token's launch); else a vanity suffix; else none
  const at = p => Date.parse(p?.attributes?.pool_created_at);
  const lpPool = [...byAddr.values()].filter(p => LAUNCHPADS.includes(dexOf(p)) && sideOf(p, mint) === 'base')
    .sort((a, b) => (Number.isFinite(at(a)) ? at(a) : Infinity) - (Number.isFinite(at(b)) ? at(b) : Infinity))[0] || null;
  const suffix = SUFFIX.find(([s]) => mint.endsWith(s))?.[1] || null;
  // else its own curve on Solana, where CoinGecko lists none (design edit 121): one call, then its date beside the judging
  const curveAt = Date.now(), curveRead = !lpPool && !suffix ? await readCurves(ctx, [mint], Date.now() + LIMITS.curve_call_ms * 2).catch(() => null) : undefined;
  if (curveRead === null) ctx.failed['curve read'] = 1; // nothing was checked: the page doesn't say flatly "not a launchpad launch"
  const curve = curveRead?.get(mint) || null;
  // still on a curve CoinGecko doesn't list (data-analyst, 8 Dec): its trading there can't be seen, so no verdict
  if (curve?.onCurve) return fail(200, TOKEN_ERRORS.curveUnlisted(mint, LAUNCHPAD_NAMES[curve.lp] || curve.lp));
  const curveDateP = curve ? curveDate(ctx, curve.curve, Date.now() + LIMITS.curve_ms).catch(() => null) : null;
  if (!lpPool && !suffix) ctx.timing.curve_ms = Date.now() - curveAt;
  const lp = lpPool ? dexOf(lpPool) : suffix || curve?.lp || null;

  // its own market (design edit 67), from every pool known for it; its main pool: its own top pool with the most
  // liquidity, else its own listed pool with the most (as the scene's ownPools)
  const rowsTop = top.map(p => poolRow(p, mint)), rowsAll = [...rowsTop, ...listed.map(p => poolRow(p, mint))];
  const own = ownMarket(rowsAll, { mint, launchPool: lpPool?.attributes?.address || null, launchpads: LAUNCHPADS });
  const isOwn = p => !own.foreign.has(p.attributes.address);
  const mineTop = top.filter(isOwn), mineAll = [...byAddr.values()].filter(isOwn);
  if (!mineAll.length) return list === null ? fail(502, TOKEN_ERRORS.unreadable(mint)) : fail(200, TOKEN_ERRORS.noOwnPool(mint));
  const main = (mineTop.length ? mineTop : mineAll).reduce((a, b) => ((+b.attributes.reserve_in_usd || 0) > (+a.attributes.reserve_in_usd || 0) ? b : a));
  const created = Math.min(...mineAll.map(at).filter(Number.isFinite));
  if (!Number.isFinite(created)) return fail(502, TOKEN_ERRORS.unreadable(mint));
  const liq = +main.attributes.reserve_in_usd || 0;
  const { lq } = judgeLiquidity({ reported: liq, unknownBelow: RULES.liquidity_unknown_below_usd, bar: RULES.alive_reserve_usd });
  const vol24Token = parseFloat(tok.attributes?.volume_usd?.h24 ?? main.attributes?.volume_usd?.h24);
  const vol24 = ownVolume(vol24Token, rowsAll, own.foreign);
  const t = {
    mint, lp, name: tok.attributes?.name, symbol: tok.attributes?.symbol, img: imageUrl(tok.attributes?.image_url), cg: coinId(tok.attributes?.coingecko_coin_id),
    main: main.attributes.address, mainDex: sideOf(main, mint) === 'quote' ? null : dexOf(main), launchPool: lpPool?.attributes?.address || null,
    mainName: own.inverted.has(main.attributes.address) && typeof main.attributes.name === 'string' ? main.attributes.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80) : null,
    pools: mineAll.map(p => p.attributes.address).filter(isAddr),
    rows: rowsTop, cq: own.curveQuote, foreign: own.foreign, vol24Token,
    created, liq, lq, vol24,
    stoppedNow: (lq === 'pool' && liq < RULES.alive_reserve_usd) || (Number.isFinite(vol24) && vol24 < RULES.volume_24h_usd),
    // its pool list, already read (poolList() reuses it); a failed read is asked again by judge()
    poolsP: list === null ? undefined : Promise.resolve(list),
  };
  fromSnapshot(t, mint); // a launch the snapshot holds: its history from there (decision 13)
  ctx.timing.lookup_ms = Date.now() - ctx.t0;

  // liquidity read on Solana when its own 24-hour volume may be at the bar, then its candles (as a wallet's tokens)
  const onchain = atVolumeBar(t) ? await chainStep([t], ctx).catch(() => {
    const run = { ...chainBlank(), error: true, at_volume_bar: 1, asked: 1, failed: 1 };
    if (!t.chainJudged) chainJudge(t, { ok: false, reason: 'not read: the read on Solana stopped' }, run);
    return run;
  }) : chainBlank();
  const r = await judge(t, ctx, now);
  if (!r) return fail(502, { ...TOKEN_ERRORS.unreadable(mint), ...(Object.keys(ctx.failed).length ? { failed: ctx.failed } : {}) });
  if (r.lq === 'chain' && Number.isFinite(t.liqCg)) r.rg = Math.round(t.liqCg); // CoinGecko's figure beside SHED's reading, as the snapshot's rg
  if (t.hist) { const { L, ...marks } = t.hist; r.L = L; Object.assign(r, marks); } // its launch and its marks, as the snapshot has them
  const unreadable = r.lq === 'unknown' ? unreadableOf(t.chainRead) : null;
  ctx.timing.judged_ms = Date.now() - ctx.t0;

  // warning signs, for a token trading now (still trading or liquidity unknown), as the scene's: its mint account on
  // Solana and CoinGecko's tokens/info, side by side; facts, signs met (ws) and not measurable (wu); ws null = not checked
  let signsRead = null;
  if (r.D === null) {
    const until = Math.min(ctx.deadline, Date.now() + LIMITS.signs_ms);
    const launchPool = t.judgedLaunchPool || t.launchPool;
    const [mints, info] = await Promise.all([
      readMints({ fetch, rpcUrl: RPC, mints: [mint], pools: launchPool ? new Map([[mint, launchPool]]) : null, maxMints: 1, timeoutMs: LIMITS.chain_call_ms, deadline: until }).catch(() => null),
      cg(ctx, 'token info', `/onchain/networks/solana/tokens/${mint}/info`, {}, until),
    ]);
    const m = mints?.results?.get(mint);
    signsRead = { mint_account: m?.ok ? 'read' : 'failed', info: info === null ? 'failed' : info === NONE ? 'none' : 'read' };
    const a = info && info !== NONE ? info.data?.attributes : null;
    if (a && typeof a === 'object' && infoSaid(a)) {
      const fin = (t.poolsP ? await t.poolsP.catch(() => null) : null);
      const { trades, busy } = topTrades(top, t.foreign);
      const facts = {
        listed: fin && Array.isArray(fin.data) ? fin.data.map(p => listedPool(p, mint)) : null, foreign: t.foreign,
        trades24: trades, busiest: busy, liq: t.liq, v24: r.v24, lq: t.lq,
      };
      const w = warningFacts(facts, a, now, { mint: new Map(), freeze: new Map() }, m);
      const { ws, wu } = warningSignsOf(w);
      Object.assign(r, { w, ws, ...(wu.length ? { wu } : {}) });
    } else r.ws = null;
  }

  const lpOut = lp ? { id: lp, name: LAUNCHPAD_NAMES[lp] || lp, from: lpPool ? 'pool' : suffix ? 'suffix' : 'curve', ...(curve && !lpPool && !suffix ? { curve: curve.curve } : {}) } : null;
  // a launch found by its curve alone (design edit 121): dated by the curve's first transaction, never by a later pool; with no
  // date, before: the start of SHED's window (the snapshot's backfill_from) when even its earliest pool on CoinGecko is older
  // (data-analyst, 8 Dec) a date is kept only when it isn't after its earliest pool on CoinGecko (every pool comes after the curve;
  // a later one means a short history); "before" counts from the start of backfill_from's UTC day, the day the page prints
  const cRaw = curveDateP ? await curveDateP : null, fromCurve = !!lpOut && lpOut.from === 'curve' && !t.hist && !t.judgedLaunchPool;
  const cDate = fromCurve && Number.isFinite(cRaw) && Number.isFinite(r.L) && cRaw <= r.L ? cRaw : null;
  if (Number.isFinite(cDate)) r.L = cDate;
  const bf0 = fromCurve && !Number.isFinite(cDate) ? snapshotRow(mint)?.snap.bf : NaN, bf = Number.isFinite(bf0) ? Math.floor(bf0 / DAY) * DAY : NaN;
  if (curveDateP) ctx.timing.curve_date_ms = Date.now() - curveAt;
  const mainObj = r.p ? byAddr.get(r.p) : null;
  const body = {
    kind: 'token',
    address: mint,
    kind_from: what.from,           // 'solana': its mint account; 'coingecko': that read failed and CoinGecko lists it as a token
    token_program: what.program,    // 'token' (SPL Token), 'token-2022', or null when CoinGecko told
    state: stateOf(r, now),         // still_trading, liquidity_unknown, too_young or dropped_off (SHED's labels)
    token: r,                       // the card: a snapshot token's fields, with L, D and S in ms (as a wallet's tokens)
    launchpad: lpOut,               // null: not a launchpad launch SHED covers (still judged); with curve_read 'failed', its curves couldn't be read
    ...(curveRead === null ? { curve_read: 'failed' } : {}),
    // from 'snapshot' for a launch the snapshot holds; 'first_pool' (not a launchpad launch SHED covers) is only the earliest
    // pool on CoinGecko's first page, so the page shows no date or age for it (decision 15)
    // 'curve' (design edit 121): its curve's first transaction on Solana; a launch found by its curve with no such date is
    // 'first_pool', with before (ISO) where that pool is older than the start of SHED's window, and the page shows no date
    launched: { at: r.L, from: t.hist ? 'snapshot' : t.judgedLaunchPool ? 'launch_pool' : fromCurve && Number.isFinite(cDate) ? 'curve' : 'first_pool',
      ...(Number.isFinite(bf) && Number.isFinite(r.L) && r.L < bf ? { before: new Date(bf).toISOString() } : {}) },
    drop_off_from: r.D === null ? null : t.keep ? 'snapshot' : 'check', // decision 13: a drop-off the snapshot has keeps its date and reason
    main_pool: r.p ? {
      address: r.p, dex: dexOf(mainObj) || null,
      ...(typeof mainObj?.attributes?.name === 'string' ? { name: mainObj.attributes.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80) } : {}),
      url: GT_POOL + r.p + UTM,
    } : null,
    liquidity: { usd: r.r, source: r.lq === 'chain' ? 'solana' : r.lq === 'pool' ? 'coingecko' : 'unknown', ...(r.lqw ? { why: r.lqw } : {}), ...(unreadable ? { unreadable } : {}), ...(r.lqm ? { remembered_at: r.lqm } : {}), ...(Number.isFinite(r.rg) ? { coingecko_usd: r.rg } : {}) },
    signs: r.D === null ? { checked: Array.isArray(r.ws), met: r.ws || [], unmeasured: r.wu || [], ...signsRead } : null,
    followed: followedOf(mint),
    onchain,
    calls: ctx.calls,
    ...(ctx.rpc ? { curve_rpc_calls: ctx.rpc } : {}), // design edit 121: the curve read's calls on Solana
    ...(Object.keys(ctx.failed).length ? { failed: ctx.failed } : {}),
    degraded: Object.keys(ctx.failed).length > 0 || (r.D === null && !Array.isArray(r.ws)),
    rules: RULES,
    generated_at: new Date(now).toISOString(),
    ms: Date.now() - ctx.t0,
    timing: ctx.timing,
  };
  return { status: 200, body };
}
