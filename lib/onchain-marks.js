// SHED's reading of a launch's liquidity at a past moment: its 24-hour mark (launch + 24 hours), and its 7-day and
// 30-day marks (atomiquest's answer 1, 4 Dec; docs/PLAN.md item 0b, "Answer 1 scoped"). Used by
// scripts/fetch-snapshot.mjs only, for the day-one, week-one and 30-day figures. Kept apart from lib/onchain-liquidity.js,
// which reads liquidity as it is now.
// Plain ESM, no dependencies: the caller passes its fetch, its RPC URL and a way to price a quote token at a time.
//
// Why: day one asked only whether a launch still traded $5,000 a day at its 24-hour mark (4-hour candles). Rule B also
// asks for $5,000 of liquidity, and liquidity was known only "now", so a launch whose pools were empty at the mark still
// counted as lasting a day while its first hour's volume kept the 24-hour sum up (4 Dec trial on all 82 launches that
// lasted a day: 62 held under $5,000 at their mark on SHED's reading). This module rebuilds the reading at the mark.
//
// How (Solana RPC can't return an account as it was at an earlier slot):
//   1. The pools: every pool known for the launch (the caller's list: its launch pool, CoinGecko's main pool, the pools
//      the registry remembers), read now with getMultipleAccounts to find the account that holds each pool's quote side.
//      A Pump.fun launch also gets its canonical PumpSwap pool, derived from the mint (the pool Pump.fun migrates to:
//      ["pool", 0u16, ["pool-authority", mint] of the Pump.fun program, mint, wSOL] of the PumpSwap program; checked on
//      4 Dec on the 4 migrated Pump.fun launches of the trial). A LaunchLab-family or Meteora DBC curve that has migrated
//      gets the pools named in its last transactions (the migration's own accounts), when the known pools leave the
//      launch under the bar.
//   2. For each such account, the last transaction at or before the mark: getSignaturesForAddress, newest first (one
//      page of FIRST_PAGE is enough when little happened after the mark: 148 of 158 accounts in the trial). When the
//      account was busy after the mark, the search starts at the mark instead: a block whose time is just after the mark
//      is found from getBlockTime (a few calls, cached per 5 minutes), and any signature in it serves as "before"
//      (getSignaturesForAddress uses only that signature's slot).
//   3. getTransaction of that transaction (maxSupportedTransactionVersion 1: the RPC now returns version-1 transactions)
//      gives the account's balance after it: postTokenBalances for a token vault, postBalances for a Pump.fun curve
//      quoted in SOL. That is the balance at the mark: nothing touched the account in between.
//   4. A curve's own reserve, where its account or vault also holds fees (Pump.fun: unclaimed creator fees in the
//      curve's SOL; Raydium LaunchLab, Bonk.fun, StonkFun; Meteora DBC): read from the program's trade event when the
//      last transaction before the mark is a trade that succeeded (Pump.fun TradeEvent real_sol_reserves, mint at byte
//      16, real_sol_reserves at 121, from the program's IDL; LaunchLab TradeEvent real_quote_after; DBC EvtSwap2
//      quote_reserve_amount). The LaunchLab and DBC events were checked on 4 Dec against the account's own reserve field
//      on one live trade each (689,405,796 and 2,456,427,099 base units, exact). The figure is the smaller of that
//      reserve and the balance after the transaction, "exact". When the last transaction carries no such event (or
//      failed), the balance alone, "upper": an older event says nothing about what happened since.
//   5. The figure is the live rule's (ONCHAIN_RULE in lib/onchain-liquidity.js): on a curve its quote reserve, counted
//      once; in a pool twice its quote-side vault; the launch's figure is the largest of its pools; quote tokens priced
//      in US dollars at the mark by the caller (CoinGecko's hourly OHLCV for the quote token).
// Exact or an upper bound, by program: PumpSwap (its vaults are its reserves) is exact; Pump.fun, LaunchLab-family and
// DBC curves are exact through their trade events, otherwise an upper bound (a Pump.fun curve's SOL less the smallest
// rent deposit seen, 1,493,520 lamports, still holds unclaimed creator fees); Raydium CPMM, Raydium AMM v4 and Meteora DAMM v2 vaults also hold fees
// not yet collected, so their figure can only be high. An upper bound can prove a launch under the bar, never over it:
// a figure at the bar or over passes, whatever its kind, as the old day-one rule did.
// Verdicts (ok): 1 at the bar or over (one pool is enough); 0 under it, given only when every pool known was read (a
// pool with no transaction at or before the mark did not exist or held nothing then: 0, whatever its program); null
// when a pool that existed then could not be read (a program not decoded here: Raydium CLMM, Meteora DLMM, Meteora DAMM
// v1; a missing price; an RPC failure; a curve that had migrated with no pool found for it). A launch the run had no
// time or calls left for gets no result at all.
// seen: for ok 0, the time of the latest of the transactions that set each pool's balance before the mark: the
// launch's pools held under the bar from then until the mark at least. The caller dates the drop-off there.
//
// The RPC URL can hold a key. Nothing here logs it, returns it or puts it (or its host) in a reason, and nothing here
// throws into the caller: a bug or an odd reply makes the launches left "no result".

import { KEY_HELPERS, PUBLIC_RPC } from './onchain-liquidity.js';

const { b58, unb58, pda, ata, isKey } = KEY_HELPERS;
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const WSOL = 'So11111111111111111111111111111111111111112', NO_KEY = '11111111111111111111111111111111';
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', PUMPSWAP = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const PUMP_RENT_MIN = 1493520; // the smaller of the two rent deposits seen on Pump.fun curves (166 bytes; 1,696,720 at 206)
const EVENT_TAG = 'e445a52e51cb9a1d'; // Anchor's tag on an event emitted through a self-CPI (emit_cpi)
export const FIRST_PAGE = 100, MIGRATION_TX_MAX = 4, PAGES_AFTER_ANCHOR = 3;

// Programs whose pools are read. sides: [mint offset, vault offset] for each side of a pool (the launch token is found
// by mint, never by position). authority: who holds the vaults (null: the pool account itself). event: the trade event
// (emitted through emit_cpi by the program itself)
// that carries a curve's reserve: [discriminator, offset of the pool key, offset of the u64 reserve, minimum length].
const PROGRAMS = {
  dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN: { id: 'dbc', name: 'Meteora DBC', disc: 'd5e005d16245775c', size: [424, 424], authority: 'FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM', curve: true,
    event: ['bd4233a826507599', 16, 171, 179] }, // EvtSwap2: pool, config, direction, referral, params, result, quote_reserve_amount
  [PUMP]: { id: 'pumpcurve', name: 'Pump.fun curve', disc: '17b7f83760d8ac60', size: [49, 1024], authority: null, curve: true,
    event: ['bddb7fd34ee661ee', 16, 121, 129], eventKey: 'mint' }, // TradeEvent (pump IDL): mint, sol_amount, token_amount, is_buy, user, timestamp, virtual_sol, virtual_token, real_sol_reserves
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: { id: 'launchlab', name: 'Raydium LaunchLab curve', disc: 'f7ede3f5d7c3de46', size: [429, 429], authority: 'WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh', curve: true,
    event: ['bddb7fd34ee661ee', 16, 96, 104] }, // TradeEvent: pool_state, total_base_sell, virtual_base, virtual_quote, real_base_before, real_quote_before, real_base_after, real_quote_after
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: { id: 'damm2', name: 'Meteora DAMM v2', disc: 'f19a6d0411b16dbc', size: [1112, 1112], authority: 'HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC', sides: [[168, 232], [200, 264]] },
  [PUMPSWAP]: { id: 'pumpswap', name: 'PumpSwap', disc: 'f19a6d0411b16dbc', size: [243, 400], authority: null, sides: [[43, 139], [75, 171]], exact: true },
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: { id: 'cpmm', name: 'Raydium CPMM', disc: 'f7ede3f5d7c3de46', size: [637, 637], authority: 'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL', sides: [[168, 72], [200, 104]] },
  // Raydium AMM v4 (LaunchLab migrates there when its migrate type is 0): no discriminator; base mint @400, quote mint
  // @432, base vault @336, quote vault @368, 752 bytes; vaults held by the AMM authority
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': { id: 'ammv4', name: 'Raydium AMM v4', disc: null, size: [752, 752], authority: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', sides: [[400, 336], [432, 368]] },
};
// Programs seen holding launch pools that are not decoded here. Meteora DAMM v1 is left out on purpose: its reserves are
// shares of Meteora vault accounts, so a reading at the mark needs each vault's total and its LP supply at that slot.
const NOT_DECODED = {
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: 'Raydium CLMM',
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: 'Meteora DAMM v1',
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: 'Meteora DLMM',
};

export const MARK_RULE = {
  programs: Object.values(PROGRAMS).map(p => p.name),
  exact: ['PumpSwap', 'Pump.fun curve quoted in SOL (its trade event)', 'Raydium LaunchLab curve (its trade event)', 'Meteora DBC curve (its trade event)'],
  upper: ['Raydium CPMM', 'Raydium AMM v4', 'Meteora DAMM v2', 'a curve whose last transaction before the mark carries no trade event (its SOL or vault, which also holds fees)'],
  not_decoded: Object.values(NOT_DECODED),
  text: 'read on Solana by SHED (lib/onchain-marks.js), not a CoinGecko figure: the balance of each pool\'s quote side after the last transaction at or before the mark (getSignaturesForAddress, then getTransaction), the same figure as liquidity_onchain (a pool twice its quote side, a curve its quote reserve once, the largest pool), quote tokens priced at the mark from CoinGecko (SOL, USDC and USDT from /coins/{id}/market_chart/range, the last hourly price at or before the mark; any other quote token from the close of the last hourly candle before the mark in /onchain/networks/solana/tokens/{address}/ohlcv/hour, or, where that has none, in /onchain/networks/solana/pools/{address}/ohlcv/hour of one of the token\'s top pools). Passed: a pool held alive_reserve_usd or more. Failed: every pool known was read and none did (a pool with no transaction before the mark held nothing then). Unknown: a pool that existed then could not be read, or its quote token had no price at the mark (a price source that could not be asked, a failed call or the run\'s cap, is not a try: the launch waits)',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const key = (d, o) => b58(d.subarray(o, o + 32));
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
// base58 text of any length -> bytes, or null (instruction data in getTransaction's json encoding)
function b58bytes(s) {
  if (typeof s !== 'string' || s.length > 4000) return null;
  let n = 0n;
  for (const ch of s) { const v = B58.indexOf(ch); if (v < 0) return null; n = n * 58n + BigInt(v); }
  let hex = n === 0n ? '' : n.toString(16); if (hex.length % 2) hex = '0' + hex;
  let lead = 0; for (const ch of s) { if (ch === '1') lead++; else break; }
  return Buffer.concat([Buffer.alloc(lead), Buffer.from(hex, 'hex')]);
}
const pumpCurveOf = mint => pda([Buffer.from('bonding-curve'), unb58(mint)], PUMP);
// The PumpSwap pool Pump.fun migrates a curve to (index 0, creator = the Pump.fun pool authority for the mint).
export function pumpSwapPoolOf(mint) {
  if (!isKey(mint)) return null;
  const auth = pda([Buffer.from('pool-authority'), unb58(mint)], PUMP);
  return auth ? pda([Buffer.from('pool'), Buffer.alloc(2), unb58(auth), unb58(mint), unb58(WSOL)], PUMPSWAP) : null;
}

// A pool account as it is now -> what to follow back to the mark.
//   { kind, name, curve, follow: [accounts, in order of preference], lamports?: true, quoteMint?, authority, event?, exact?, closedNow? }
//   { undecoded: name }: a program not read here (its history decides whether it mattered at the mark)
//   { fail }: a check failed
export function decodeForMark(acc, mint, pool) {
  const P = PROGRAMS[acc.owner], d = acc.data;
  if (!P) return { undecoded: NOT_DECODED[acc.owner] || 'another program' };
  if (d.length < P.size[0] || d.length > P.size[1]) return { fail: `${P.name}: account size not as expected` };
  if (P.disc && d.subarray(0, 8).toString('hex') !== P.disc) return { fail: `${P.name}: not a pool account` };
  const base = { kind: P.id, name: P.name, program: acc.owner, curve: !!P.curve, authority: P.authority, event: P.event || null, eventKey: P.eventKey || 'pool', exact: !!P.exact };
  if (P.id === 'dbc') {
    if (key(d, 136) !== mint) return { fail: 'Meteora DBC: base mint is not the launch token' };
    return { ...base, follow: [key(d, 200)], closedNow: d[305] === 1 || d[308] === 3 };
  }
  if (P.id === 'pumpcurve') {
    if (pumpCurveOf(mint) !== pool) return { fail: 'Pump.fun curve: not the launch token\'s curve' };
    const qm = d.length >= 115 ? key(d, 83) : NO_KEY, closedNow = d[48] === 1 && d.readBigUInt64LE(32) === 0n;
    if (qm === NO_KEY) return { ...base, follow: [pool], lamports: true, quoteMint: WSOL, closedNow };
    // quoted in a token: its token account, an upper bound (the event's reserve field is named for SOL; not used here)
    return { ...base, event: null, follow: [ata(pool, TOKEN, qm), ata(pool, TOKEN22, qm)].filter(Boolean), quoteMint: qm, authority: pool, closedNow };
  }
  if (P.id === 'launchlab') {
    if (key(d, 205) !== mint) return { fail: 'Raydium LaunchLab curve: base mint is not the launch token' };
    return { ...base, follow: [key(d, 301)], quoteMint: key(d, 237), closedNow: d[17] === 2 };
  }
  const sides = P.sides.map(([m, v]) => [key(d, m), key(d, v)]);
  if (sides.filter(s => s[0] === mint).length !== 1) return { fail: `${P.name}: the launch token is not exactly one side of the pool` };
  const other = sides.find(s => s[0] !== mint);
  return { ...base, follow: [other[1]], quoteMint: other[0], authority: P.authority || pool };
}

// The trade event of `program` for `match` (the pool, or for Pump.fun the mint) in a transaction, as the reserve
// (BigInt), or null. A transaction that failed has no state to read: null.
function eventReserve(tx, keys, program, match, ev) {
  if (!ev || tx?.meta?.err) return null;
  const [disc, poolAt, resAt, minLen] = ev;
  let found = null;
  for (const g of tx?.meta?.innerInstructions || []) for (const ix of g?.instructions || []) {
    if (keys[ix?.programIdIndex] !== program) continue;
    const b = b58bytes(ix.data);
    if (!b || b.length < minLen || b.subarray(0, 8).toString('hex') !== EVENT_TAG || b.subarray(8, 16).toString('hex') !== disc) continue;
    if (key(b, poolAt) !== match) continue;
    found = b.readBigUInt64LE(resAt); // the last one in the transaction is the state it left
  }
  return found;
}
const keysOf = tx => {
  const m = tx?.transaction?.message, l = tx?.meta?.loadedAddresses || {};
  const ks = Array.isArray(m?.accountKeys) ? m.accountKeys.map(k => (typeof k === 'string' ? k : k?.pubkey)) : [];
  return [...ks, ...(Array.isArray(l.writable) ? l.writable : []), ...(Array.isArray(l.readonly) ? l.readonly : [])];
};

// Reads every launch's pools at its mark.
//   fetch       the caller's fetch
//   rpcUrl      the RPC endpoint (may hold a key; never logged or returned); PUBLIC_RPC when empty
//   launches    [{ mint, at: the mark (ms), pools: [pool addresses: the launch pool first] }]
//   price       async (quoteMint, atMs) => US dollars, null (the source answered: no price at the mark) or
//               PRICE_UNAVAILABLE (the source could not be asked: a failed call or the run's cap; a throw counts the same)
//   barUsd      rule B's liquidity bar
//   deadline    ms timestamp: no launch is started after it, no call runs past it
//   maxCalls    RPC calls the whole step may make; a launch is started only with room for maxPerLaunch more
//   pauseMs     wait after each RPC call
// Returns { results: Map(mint -> { ok: 1 | 0 | null, usd, seen, bound, reason, pools, found }), stats }. Launches left
// when time or calls run out have no entry (stats.not_reached). Never throws.
//   stopAfterRpcFailures  launches in a row with no verdict and a failed RPC call before the step stops (RPC down)
// A result with no verdict after an RPC call failed, or with a price source that could not be asked, has transient: true
// (the caller may try it again without counting it); price_down: true for the second.
export async function readMarks({ fetch: doFetch, rpcUrl, launches, price, barUsd, timeoutMs = 15000, deadline = Infinity, maxCalls = Infinity, maxPerLaunch = 60, pauseMs = 0, stopAfterRpcFailures = 5 }) {
  const t0 = Date.now(), url = (typeof rpcUrl === 'string' && rpcUrl.trim()) || PUBLIC_RPC;
  const stats = { launches: 0, read: 0, passed: 0, failed: 0, unknown: 0, not_reached: 0, exact: 0, upper: 0, found_from_migration: 0, pumpswap_derived: 0,
    rpc_calls: 0, rpc_failed: 0, by_method: {}, anchors: 0, sig_pages: 0, txs: 0, events: 0, prices_asked: 0, prices_missing: 0, prices_unavailable: 0, reasons: {}, stopped: null, ms: 0 };
  const results = new Map();
  const list = (Array.isArray(launches) ? launches : []).filter(l => l && isKey(l.mint) && Number.isFinite(l.at));
  stats.launches = list.length;
  const bar = Number.isFinite(barUsd) ? barUsd : Infinity;
  class Stop extends Error {}
  try {
    // one JSON-RPC call: the result, or throws Stop (out of time or calls) / returns { error } with a fixed short reason
    const rpc = async (method, params) => {
      let reason = 'no reply';
      for (let attempt = 0; attempt < 3; attempt++) {
        if (stats.rpc_calls >= maxCalls) throw new Stop('call cap');
        const left = Math.min(timeoutMs, deadline - Date.now());
        if (!(left >= 500)) throw new Stop('out of time');
        if (attempt) await sleep(Math.min(reason === 'HTTP 429' ? 2000 * attempt : 500 * attempt, Math.max(0, deadline - Date.now())));
        stats.rpc_calls++; stats.by_method[method] = (stats.by_method[method] || 0) + 1;
        try {
          const res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: stats.rpc_calls, method, params }), signal: AbortSignal.timeout(Math.max(500, left)) });
          if (!res.ok) { reason = `HTTP ${+res.status || 0}`; if (res.status === 429 || res.status >= 500) continue; break; }
          const j = await res.json();
          if (pauseMs > 0) await sleep(pauseMs);
          if (j && j.error) { reason = `RPC error ${Number.isFinite(+j.error.code) ? +j.error.code : 'without a code'}`; if (j.error.code === -32429 || j.error.code === 429) continue; break; }
          if (!j || !('result' in j)) { reason = 'reply had no result'; continue; }
          return { result: j.result };
        } catch (e) { // never e.message: a network error's text can name the host
          reason = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : e instanceof SyntaxError ? 'reply was not JSON' : 'network error';
        }
      }
      stats.rpc_failed++;
      return { error: `${method}: ${reason}` };
    };

    // accounts now, cached: { owner, data, lamports } | null (no such account) | string (not read: why)
    const acct = new Map();
    const readAccounts = async keys => {
      const want = [...new Set(keys.filter(k => isKey(k) && !acct.has(k)))];
      for (let i = 0; i < want.length; i += 100) {
        const part = want.slice(i, i + 100);
        const r = await rpc('getMultipleAccounts', [part, { encoding: 'base64', commitment: 'finalized' }]);
        const rows = r.result && Array.isArray(r.result.value) && r.result.value.length === part.length ? r.result.value : null;
        part.forEach((k, j) => {
          if (!rows) return acct.set(k, r.error || 'getMultipleAccounts: reply not as expected');
          const a = rows[j];
          if (a === null) return acct.set(k, null);
          const ok = a && typeof a.owner === 'string' && Array.isArray(a.data) && typeof a.data[0] === 'string';
          acct.set(k, ok ? { owner: a.owner, data: Buffer.from(a.data[0], 'base64') } : 'getMultipleAccounts: reply not as expected');
        });
      }
    };

    // Anchors: a signature from a block whose time is at the 5-minute step at or after T (s), to within 2 minutes.
    const points = [], anchors = new Map();
    const blockTime = async slot => {
      for (let k = 0; k < 4; k++) { // a skipped slot has no time: try the next one
        const r = await rpc('getBlockTime', [slot + k]);
        if (Number.isFinite(r.result)) { points.push([slot + k, r.result]); return [slot + k, r.result]; }
      }
      return null;
    };
    const anchorAt = async T => {
      const step = Math.ceil(T / 300) * 300;
      if (anchors.has(step)) return anchors.get(step);
      let out = null;
      if (points.length < 2) {
        const s = await rpc('getSlot', [{ commitment: 'finalized' }]);
        if (Number.isFinite(s.result)) { await blockTime(s.result - 100); await blockTime(s.result - 300000); }
      }
      if (points.length >= 2) {
        const target = step + 45;
        for (let i = 0; i < 10 && !out; i++) {
          const near = [...points].sort((a, b) => Math.abs(a[1] - target) - Math.abs(b[1] - target));
          const a = near[0], b = near.find(p => p[0] !== a[0] && p[1] !== a[1]);
          if (!b) break;
          const rate = (a[1] - b[1]) / (a[0] - b[0]);
          if (!(rate > 0.1 && rate < 2)) break;
          const p = await blockTime(Math.round(a[0] + (target - a[1]) / rate));
          if (!p) break;
          if (p[1] >= step && p[1] <= step + 120) {
            const blk = await rpc('getBlock', [p[0], { transactionDetails: 'signatures', rewards: false, maxSupportedTransactionVersion: 1, commitment: 'finalized' }]);
            const sig = Array.isArray(blk.result?.signatures) ? blk.result.signatures[blk.result.signatures.length - 1] : null;
            if (typeof sig === 'string') out = { sig, time: p[1] };
            break;
          }
        }
      }
      if (out) stats.anchors++;
      anchors.set(step, out);
      return out;
    };

    // The last signatures on `account` at or before T (s): { hit, rest } (rest: that one and the older ones in the same
    // page, newest first, for the event walk) | { none: true } (no transaction at or before T) | { fail }
    const sigsBefore = async (account, T) => {
      const okRow = x => x && typeof x.signature === 'string' && Number.isFinite(x.blockTime);
      const take = page => { const i = page.findIndex(x => okRow(x) && x.blockTime <= T); return i < 0 ? null : { hit: page[i], rest: page.slice(i).filter(okRow) }; };
      let r = await rpc('getSignaturesForAddress', [account, { limit: FIRST_PAGE, commitment: 'finalized' }]); stats.sig_pages++;
      if (r.error || !Array.isArray(r.result)) return { fail: r.error || 'getSignaturesForAddress: reply not as expected' };
      let got = take(r.result);
      if (got) return got;
      if (r.result.length < FIRST_PAGE) return { none: true };
      const a = await anchorAt(T);
      if (!a) return { fail: 'no block found at the mark' };
      let before = a.sig;
      for (let p = 0; p < PAGES_AFTER_ANCHOR; p++) {
        r = await rpc('getSignaturesForAddress', [account, { limit: 1000, before, commitment: 'finalized' }]); stats.sig_pages++;
        if (r.error || !Array.isArray(r.result)) return { fail: r.error || 'getSignaturesForAddress: reply not as expected' };
        got = take(r.result);
        if (got) return got;
        if (r.result.length < 1000) return { none: true };
        before = r.result[r.result.length - 1].signature;
      }
      return { fail: 'too many transactions just before the mark' };
    };
    const txCache = new Map();
    const getTx = async sig => {
      if (txCache.has(sig)) return txCache.get(sig);
      let out = null;
      for (let k = 0; k < 2 && !out; k++) {
        const r = await rpc('getTransaction', [sig, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'finalized' }]);
        if (r.error) break;
        if (r.result && r.result.meta && r.result.transaction) out = r.result;
      }
      stats.txs++;
      if (txCache.size > 500) txCache.clear();
      txCache.set(sig, out);
      return out;
    };

    // One pool at T (s): { usd, units, mint, price, bound, seen } | { none: true, usd: 0 } | { fail }
    const poolAt = async (l, pool, T) => {
      const a = acct.get(pool);
      const dec = a && typeof a === 'object' ? decodeForMark(a, l.mint, pool) : null;
      // a pool that can't be decoded now (another program, no account now, not read): only its history can tell
      if (!dec || dec.undecoded || dec.fail) {
        const why = dec?.undecoded ? `${dec.undecoded} not decoded` : dec?.fail || (a === null ? 'pool account not found now' : typeof a === 'string' ? a : 'pool not read');
        const h = await sigsBefore(pool, T);
        if (h.none) return { none: true, usd: 0, kind: dec?.undecoded ? 'undecoded' : 'unread' };
        return { fail: h.fail || why };
      }
      let h = null, account = null;
      for (const f of dec.follow) { const x = await sigsBefore(f, T); if (x.fail) return { fail: x.fail }; if (x.hit) { h = x; account = f; break; } }
      if (!h) return { none: true, usd: 0, kind: dec.kind };
      const tx = await getTx(h.hit.signature);
      if (!tx) return { fail: `${dec.name}: transaction not read` };
      const keys = keysOf(tx), i = keys.indexOf(account);
      if (i < 0) return { fail: `${dec.name}: account not in its transaction` };
      let raw, decimals, mint;
      if (dec.lamports) {
        const lam = tx.meta.postBalances?.[i];
        if (!Number.isSafeInteger(lam)) return { fail: 'Pump.fun curve: balance not in its transaction' };
        raw = BigInt(Math.max(0, lam - PUMP_RENT_MIN)); decimals = 9; mint = WSOL;
      } else {
        const b = (tx.meta.postTokenBalances || []).find(x => x.accountIndex === i);
        if (!b || typeof b.uiTokenAmount?.amount !== 'string' || !/^\d+$/.test(b.uiTokenAmount.amount)) return { fail: `${dec.name}: vault balance not in its transaction` };
        if (b.mint === l.mint) return { fail: `${dec.name}: quote vault holds the launch token` };
        if (dec.quoteMint && b.mint !== dec.quoteMint) return { fail: `${dec.name}: quote vault holds another mint` };
        if (dec.authority && typeof b.owner === 'string' && b.owner !== dec.authority) return { fail: `${dec.name}: vault not held by the pool` };
        raw = BigInt(b.uiTokenAmount.amount); decimals = +b.uiTokenAmount.decimals; mint = b.mint;
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return { fail: `${dec.name}: decimals not as expected` };
      }
      let bound = dec.exact ? 'exact' : 'upper';
      if (dec.event) { // the curve's reserve from the trade event of the last transaction before the mark, if it is a trade
        const reserve = eventReserve(tx, keys, dec.program, dec.eventKey === 'mint' ? l.mint : pool, dec.event);
        if (reserve !== null) { stats.events++; bound = 'exact'; if (reserve < raw) raw = reserve; }
      }
      const units = Number(raw) / 10 ** decimals, factor = dec.curve ? 1 : 2, seen = h.hit.blockTime * 1000;
      if (units === 0) return { usd: 0, units: 0, mint, price: null, bound, seen, kind: dec.kind };
      stats.prices_asked++;
      let px = null;
      try { px = await price(mint, T * 1000); } catch { px = PRICE_UNAVAILABLE; }
      if (px === PRICE_UNAVAILABLE) { stats.prices_missing++; stats.prices_unavailable++; return { fail: PRICE_UNAVAILABLE, units, mint, seen, kind: dec.kind }; }
      if (!(typeof px === 'number' && Number.isFinite(px) && px > 0)) { stats.prices_missing++; return { fail: 'no price for the quote token at the mark', units, mint, seen, kind: dec.kind }; }
      return { usd: factor * units * px, units, mint, price: px, bound, seen, kind: dec.kind };
    };

    let rpcFailsInARow = 0;
    for (const l of list) {
      if (Date.now() > deadline - 2000) { stats.stopped = 'out of time'; break; }
      if (stats.rpc_calls + maxPerLaunch > maxCalls) { stats.stopped = 'call cap'; break; }
      if (rpcFailsInARow >= stopAfterRpcFailures) { stats.stopped = `RPC failing (${rpcFailsInARow} launches in a row)`; break; }
      const T = Math.floor(l.at / 1000), failedBefore = stats.rpc_failed;
      const pools = [...new Set((Array.isArray(l.pools) ? l.pools : []).filter(isKey))].slice(0, 20);
      try {
        await readAccounts(pools);
        // a Pump.fun launch: its canonical PumpSwap pool too
        const lp = acct.get(pools[0]);
        if (lp && typeof lp === 'object' && lp.owner === PUMP) {
          const ps = pumpSwapPoolOf(l.mint);
          if (ps && !pools.includes(ps)) { await readAccounts([ps]); if (acct.get(ps) && typeof acct.get(ps) === 'object') { pools.push(ps); stats.pumpswap_derived++; } }
        }
        const read = new Map();
        for (const p of pools) read.set(p, await poolAt(l, p, T));
        const judge = () => {
          const rs = [...read.entries()].map(([pool, r]) => ({ pool, ...r }));
          const ok = rs.filter(r => !r.fail), failed = rs.filter(r => r.fail);
          const best = ok.reduce((m, r) => (!m || r.usd > m.usd ? r : m), null);
          return { rs, ok, failed, best };
        };
        let j = judge(), found = 0;
        // under the bar so far, and the launch's curve has migrated: the pools its last transactions name
        const curve = pools.map(p => acct.get(p)).map((a, k) => (a && typeof a === 'object' ? decodeForMark(a, l.mint, pools[k]) : null)).find(d => d && d.curve && d.closedNow && d.kind !== 'pumpcurve');
        const hasPool = () => [...read.keys()].some(p => { const a = acct.get(p); return a && typeof a === 'object' && PROGRAMS[a.owner] && !PROGRAMS[a.owner].curve; });
        if (curve && !(j.best && j.best.usd >= bar)) {
          const s = await rpc('getSignaturesForAddress', [pools[0], { limit: 25, commitment: 'finalized' }]); stats.sig_pages++;
          const named = new Set();
          for (const x of (Array.isArray(s.result) ? s.result : []).filter(x => x && !x.err && typeof x.signature === 'string').slice(0, MIGRATION_TX_MAX)) {
            const tx = await getTx(x.signature); if (tx) for (const k of keysOf(tx)) if (isKey(k) && !read.has(k)) named.add(k);
          }
          await readAccounts([...named]);
          for (const k of named) {
            const a = acct.get(k);
            if (!(a && typeof a === 'object') || !PROGRAMS[a.owner] || PROGRAMS[a.owner].curve) continue;
            const d = decodeForMark(a, l.mint, k);
            if (d.fail || d.undecoded) continue;
            read.set(k, await poolAt(l, k, T)); found++;
          }
          stats.found_from_migration += found;
          j = judge();
        }
        let res;
        const seenAll = Math.max(0, ...j.rs.filter(r => Number.isFinite(r.seen)).map(r => r.seen));
        if (j.best && j.best.usd >= bar) res = { ok: 1, usd: j.best.usd, bound: j.best.bound || 'exact', pool: j.best.pool, quote: j.best.mint || null, units: j.best.units ?? 0, price: j.best.price ?? null, seen: j.best.seen ?? null };
        else if (j.failed.length) res = { ok: null, usd: j.best ? j.best.usd : null, reason: [...new Set(j.failed.map(r => r.fail))].join('; ').slice(0, 120) };
        else if (curve && !hasPool()) res = { ok: null, usd: j.best ? j.best.usd : 0, reason: 'the curve migrated and no pool it moved to was found' };
        else res = { ok: 0, usd: j.best ? j.best.usd : 0, bound: j.ok.every(r => r.none || r.bound === 'exact') ? 'exact' : 'upper', pool: j.best?.pool ?? null, quote: j.best?.mint || null, units: j.best?.units ?? 0, price: j.best?.price ?? null, seen: seenAll || null };
        res.pools = j.rs.length; res.found = found;
        const priceDown = res.ok === null && j.failed.some(r => r.fail === PRICE_UNAVAILABLE);
        if (res.ok === null && stats.rpc_failed > failedBefore) { res.transient = true; rpcFailsInARow++; stats.transient = (stats.transient || 0) + 1; }
        else if (priceDown) { res.transient = true; res.price_down = true; rpcFailsInARow = 0; stats.transient = (stats.transient || 0) + 1; }
        else rpcFailsInARow = 0;
        results.set(l.mint, res);
        stats.read++;
        if (res.ok === 1) stats.passed++; else if (res.ok === 0) stats.failed++; else { stats.unknown++; const k = String(res.reason).split(';')[0].slice(0, 60); stats.reasons[k] = (stats.reasons[k] || 0) + 1; }
        if (res.ok !== null) stats[res.bound === 'exact' ? 'exact' : 'upper']++;
      } catch (e) {
        if (e instanceof Stop) { stats.stopped = e.message; break; }
        // a bug or an odd reply on this launch: no verdict (counted as a try, so one launch can't hold up every run)
        const why = `reader error (${e instanceof TypeError ? 'type' : e instanceof RangeError ? 'range' : 'other'})`;
        results.set(l.mint, { ok: null, usd: null, reason: why, pools: 0, found: 0 });
        stats.read++; stats.unknown++; stats.reasons[why] = (stats.reasons[why] || 0) + 1; rpcFailsInARow = 0;
      }
    }
  } catch (e) { // a bug or an odd reply: the launches left get no result
    stats.stopped = `stopped (${e instanceof TypeError ? 'type' : e instanceof RangeError ? 'range' : 'other'} error)`;
  }
  stats.not_reached = list.length - results.size;
  stats.ms = Date.now() - t0;
  return { results, stats };
}

// What a price function returns when it could not ask its source (a failed call, the run's cap): the launch waits.
export const PRICE_UNAVAILABLE = 'quote price source unavailable';

// The US-dollar price at a time from CoinGecko's /coins/{id}/market_chart/range reply ({ prices: [[ms, usd], ...],
// market_caps, total_volumes }, oldest first; hourly for a range of 1 to 90 days): the last price at or before atMs,
// within maxGapHours; null when there is none. Never throws.
export function priceFromChart(json, atMs, maxGapHours = 6) {
  const rows = json?.prices;
  if (!Array.isArray(rows) || !Number.isFinite(atMs)) return null;
  let best = null;
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 2) continue;
    const ts = +r[0], v = +r[1];
    if (!Number.isFinite(ts) || !(v > 0) || !Number.isFinite(v) || ts > atMs + 1000 || atMs - ts > maxGapHours * 3600e3) continue;
    if (!best || ts > best[0]) best = [ts, v];
  }
  return best ? best[1] : null;
}

// The US-dollar price at a time from CoinGecko's OHLCV reply (GET /onchain/networks/solana/tokens/{address}/ohlcv/hour:
// data.attributes.ohlcv_list, rows [timestamp s, open, high, low, close, volume], newest first; the script already reads
// the same shape for every launch's history). The close of the last hourly candle that ended at or before atMs, within
// maxGapHours; null when there is none or the row is not a positive number. Never throws.
export function priceFromOhlcv(json, atMs, maxGapHours = 6) {
  const rows = json?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows) || !Number.isFinite(atMs)) return null;
  let best = null;
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 5) continue;
    const ts = +r[0], c = +r[4];
    if (!Number.isFinite(ts) || !(c > 0) || !Number.isFinite(c)) continue;
    const end = (ts + 3600) * 1000;
    if (end > atMs + 1000 || atMs - end > maxGapHours * 3600e3) continue;
    if (!best || ts > best[0]) best = [ts, c];
  }
  return best ? best[1] : null;
}
