// SHED's own reading of a launch token's liquidity, from Solana accounts (atomiquest, 4 Dec; docs/PLAN.md, item 0b).
// Used by scripts/fetch-snapshot.mjs (the scene) and api/wallet.js (one wallet), so both judge by one rule.
// Plain ESM, no dependencies: the caller passes its fetch, its RPC URL and a way to price the quote tokens.
//
// Why: CoinGecko's reserve_in_usd is about $0 for most pools a Meteora DBC launch moves to. Until 4 Dec SHED took a
// figure under $10 as "not a measurement" and judged such a token by its trading alone. Read on Solana on 4 Dec, the
// 24 tokens shown that way held $0.00 to $9.25 in their largest pool: CoinGecko's figure was right. So for a token
// CoinGecko reports under $10, SHED reads the pools itself and uses that as rule B's liquidity.
//
// The figure (ONCHAIN_RULE):
//   in a pool the launch moved to (Meteora DAMM v2, PumpSwap, Raydium CPMM): 2 x the quote-side vault balance x the
//     quote token's US-dollar price. CoinGecko's reserve_in_usd counts both sides of a pool, and in a constant-product
//     pool the two sides are worth the same at the pool's own price, so twice the quote side is the same figure without
//     pricing the launch token (4 Dec, five pools where CoinGecko's figure is current: 0.994 to 1.052 of it). The
//     launch token's own side is never priced: it is all an emptied pool has left. In DAMM v2 the vault also holds
//     fees not yet collected, so the figure can only come out high, never low.
//   on a Meteora DBC curve (not yet migrated): the curve's quote reserve x the quote price, counted once. A curve
//     that is complete but not yet migrated still holds its reserve and is read the same way; once it has migrated
//     (or its pool is created) it is closed, holds nothing and is not a reading: the pool it moved to is.
//   the token's figure: the largest of its pools that could be read (rule B's main pool is "its pool with the most
//     liquidity now").
// A figure under the bar is given only when every pool known for the token was read: one pool that could not be read
// (a program not decoded here, a failed check, no price for its quote token) makes the token "read failed", because
// that pool might hold the liquidity. A figure at the bar or over stands whatever the other pools are.
//
// Layouts: no IDL is used. The offsets were found on 4 Dec by scanning live pool accounts for 32-byte keys, and every
// read checks them: the account's owner program, its size and discriminator, the launch token's mint where the layout
// puts it, each vault a token account of the expected mint held by the expected authority. A check that fails, or a
// program not listed (Pump.fun's and Raydium LaunchLab's curves, Raydium CLMM, Meteora DAMM v1 ...), is a failed read
// with a short reason, never a number.
//
// The RPC URL can hold a key. Nothing here logs it, returns it or puts it (or its host) in a reason: a failure is the
// RPC method and one of a fixed set of short reasons. Nothing here throws into the caller either.

export const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';

const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
// authority: who must hold the pool's vaults (null: the pool account itself).
const PROGRAMS = {
  dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN: { id: 'dbc', name: 'Meteora DBC', disc: 'd5e005d16245775c', size: [424, 424], authority: 'FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM' },
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: { id: 'damm2', name: 'Meteora DAMM v2', disc: 'f19a6d0411b16dbc', size: [1112, 1112], authority: 'HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC' },
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: { id: 'pumpswap', name: 'PumpSwap', disc: 'f19a6d0411b16dbc', size: [243, 400], authority: null },
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: { id: 'cpmm', name: 'Raydium CPMM', disc: 'f7ede3f5d7c3de46', size: [637, 637], authority: 'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL' },
};
// Programs seen holding launch pools that are not decoded here: named in the reason, never read.
const NOT_DECODED = {
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P': 'Pump.fun curve',
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: 'Raydium LaunchLab curve',
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: 'Raydium CLMM',
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: 'Meteora DAMM v1',
};

// The rule in words and numbers, for the snapshot's rules, the wallet reply and "How we count".
export const ONCHAIN_RULE = {
  pool_factor: 2,   // a pool after migration: 2 x the quote-side vault balance in US dollars
  curve_factor: 1,  // a Meteora DBC curve: its quote reserve in US dollars, counted once
  programs: Object.values(PROGRAMS).map(p => p.name),
  not_decoded: Object.values(NOT_DECODED),
  text: 'read on Solana by SHED (lib/onchain-liquidity.js), not a CoinGecko figure: the largest of the token\'s pools that could be read; in a pool the launch moved to (Meteora DAMM v2, PumpSwap, Raydium CPMM), pool_factor times the quote-side vault balance in US dollars; on a Meteora DBC curve, curve_factor times the curve\'s quote reserve; a closed curve is not a reading; a figure under alive_reserve_usd is given only when every pool known for the token was read, otherwise the read failed; other programs (not_decoded) are not read; quote tokens priced by CoinGecko (/onchain/simple/networks/solana/token_price)',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const isKey = a => typeof a === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
function b58(buf) {
  let x = BigInt('0x' + (Buffer.from(buf).toString('hex') || '0')), s = '';
  while (x > 0n) { s = B58[Number(x % 58n)] + s; x /= 58n; }
  for (const b of buf) { if (b === 0) s = '1' + s; else break; }
  return s;
}
const key = (d, o) => b58(d.subarray(o, o + 32));
const u64 = (d, o) => d.readBigUInt64LE(o);

// A pool account as { kind, name, closed?, curve?, quoteReserve?, baseVault, quoteVault, quoteMint? } or { fail }.
function decodePool(acc, mint) {
  const P = PROGRAMS[acc.owner], d = acc.data;
  if (!P) return { fail: `program not decoded (${NOT_DECODED[acc.owner] || 'another program'})` };
  const base = { kind: P.id, name: P.name, authority: P.authority };
  if (d.length < P.size[0] || d.length > P.size[1]) return { ...base, fail: `${P.name}: account size not as expected` };
  if (d.subarray(0, 8).toString('hex') !== P.disc) return { ...base, fail: `${P.name}: not a pool account` };
  if (P.id === 'dbc') {
    if (key(d, 136) !== mint) return { ...base, fail: 'Meteora DBC: base mint is not the launch token' };
    const migrated = d[305], progress = d[308];
    if (migrated > 1 || progress > 3) return { ...base, fail: 'Meteora DBC: flags out of range' };
    // migrated, or its pool already created: the curve is closed and its reserves have moved on. Not a reading.
    if (migrated === 1 || progress === 3) return { ...base, closed: true };
    return { ...base, curve: true, quoteReserve: u64(d, 240), baseVault: key(d, 168), quoteVault: key(d, 200) };
  }
  const sides = P.id === 'damm2' ? [[key(d, 168), key(d, 232)], [key(d, 200), key(d, 264)]]
    : P.id === 'pumpswap' ? [[key(d, 43), key(d, 139)], [key(d, 75), key(d, 171)]]
    : [[key(d, 168), key(d, 72)], [key(d, 200), key(d, 104)]];
  // the launch token can be either side of a pool (PumpSwap lists it as "quote" in some): found by mint, never by position
  if (sides.filter(s => s[0] === mint).length !== 1) return { ...base, fail: `${P.name}: the launch token is not exactly one side of the pool` };
  const mine = sides.find(s => s[0] === mint), other = sides.find(s => s[0] !== mint);
  return { ...base, baseVault: mine[1], quoteVault: other[1], quoteMint: other[0] };
}
// An initialized SPL token account (either token program), or null.
function tokenAccount(acc) {
  if (!acc || (acc.owner !== TOKEN && acc.owner !== TOKEN22) || acc.data.length < 165 || acc.data[108] !== 1) return null;
  return { mint: key(acc.data, 0), authority: key(acc.data, 32), amount: u64(acc.data, 64) };
}
const mintDecimals = acc => (acc && (acc.owner === TOKEN || acc.owner === TOKEN22) && acc.data.length >= 82 && acc.data[45] === 1 && acc.data[44] <= 18 ? acc.data[44] : null);

// CoinGecko's token price reply (GET /onchain/simple/networks/solana/token_price/{addresses}; the docs give
// data.attributes.token_prices as { address: "price as a string" }) as { address: number }. Only finite prices over 0
// are kept: a missing, null, empty or non-numeric price is no price. With asked (the mints sent), the result is keyed
// by those mints, matched exactly or, failing that, without regard to case. Never throws.
export function parseTokenPrices(json, asked) {
  const all = {}, src = json?.data?.attributes?.token_prices;
  if (!src || typeof src !== 'object' || Array.isArray(src)) return all;
  for (const [k, v] of Object.entries(src)) {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?([eE][-+]?\d+)?\s*$/.test(v) ? parseFloat(v) : NaN;
    if (Number.isFinite(n) && n > 0) all[k] = n;
  }
  if (!Array.isArray(asked)) return all;
  const lower = new Map(Object.entries(all).map(([k, n]) => [k.toLowerCase(), n])), out = {};
  for (const m of asked) { const n = all[m] ?? lower.get(String(m).toLowerCase()); if (n !== undefined) out[m] = n; }
  return out;
}
export const TOKEN_PRICE_MAX = 100; // addresses per token_price call on a paid plan (CoinGecko docs)

// Which liquidity rule B uses for one token, and where it came from (lq):
//   pool     CoinGecko's figure for the main pool, at unknownBelow or over;
//   chain    read on Solana by SHED (read.ok). Also: this run's read failed, and the last successful read (last, from
//            the registry) was under the bar: the token stays under it (lqm = that read's time, lqw = why this one
//            failed). A remembered reading at the bar or over is never carried: liquidity can be withdrawn in one
//            transaction, so an old pass proves nothing;
//   unknown  CoinGecko reports under unknownBelow (or nothing) and SHED has no reading: the token was not read (read
//            undefined: the caller didn't ask), or the read failed (lqw) with no earlier reading under the bar. Such a
//            token is judged by its trading alone.
export function judgeLiquidity({ reported, read, last, unknownBelow, bar }) {
  if (Number.isFinite(reported) && reported >= unknownBelow) return { lq: 'pool', liq: reported };
  if (read && read.ok === true && Number.isFinite(read.usd) && read.usd >= 0) return { lq: 'chain', liq: read.usd };
  const liq = Number.isFinite(reported) ? reported : NaN;
  if (!read) return { lq: 'unknown', liq };
  const lqw = String(read.reason || 'read failed').slice(0, 90);
  if (last && Number.isFinite(last.usd) && last.usd >= 0 && last.usd < bar && Number.isFinite(last.at)) return { lq: 'chain', liq: last.usd, lqw, lqm: last.at };
  return { lq: 'unknown', liq, lqw };
}

// Reads the liquidity of each token's pools on Solana.
//   fetch      the caller's fetch
//   rpcUrl     the RPC endpoint (may hold a key; never logged or returned); PUBLIC_RPC when empty
//   tokens     [{ mint, pools: [pool address, ...] }]: every pool known for the token
//   prices     async mints => { mint: usd } (or a plain object): the quote tokens' US-dollar prices, from CoinGecko.
//              Asked once, for the quote mints that hold a balance. A missing price fails the pools that need it.
//   barUsd     rule B's liquidity bar (a figure at or over it stands even if another pool could not be read)
//   timeoutMs  per RPC call; one retry; deadline: no call starts or runs past it (ms timestamp)
//   pauseMs    wait after each RPC call (the public endpoint is rate limited)
// Returns { results: Map(mint -> { ok: true, usd, pool, program, state: 'pool' | 'curve', quote_mint, quote_units,
// quote_usd, pools_known, pools_read, pools_closed, pools_failed } | { ok: false, reason }), slot, rpc_calls,
// rpc_failed, quote_mints, prices_asked, prices_received, ms }. Never throws: if nothing can be read, every token is
// { ok: false, reason }.
export async function readLiquidity({ fetch: doFetch, rpcUrl, tokens, prices, barUsd, timeoutMs = 8000, deadline = Infinity, pauseMs = 0, maxPools = 9 }) {
  const t0 = Date.now(), url = (typeof rpcUrl === 'string' && rpcUrl.trim()) || PUBLIC_RPC;
  const out = { results: new Map(), slot: null, rpc_calls: 0, rpc_failed: 0, quote_mints: [], prices_asked: 0, prices_received: 0, ms: 0 };
  const list = (Array.isArray(tokens) ? tokens : []).filter(t => t && isKey(t.mint));
  const failAll = reason => { for (const t of list) if (!out.results.has(t.mint)) out.results.set(t.mint, { ok: false, reason }); out.ms = Date.now() - t0; return out; };
  try {
    // One JSON-RPC call: { ok, result } or { ok: false, reason }. The reason is the method and a fixed short phrase.
    const rpc = async (method, params) => {
      let reason = 'no reply';
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt) await sleep(Math.min(reason === 'HTTP 429' ? 1500 : 400, Math.max(0, deadline - Date.now())));
        const left = Math.min(timeoutMs, deadline - Date.now());
        if (!(left >= 200)) { if (!attempt) reason = 'out of time'; break; }
        out.rpc_calls++;
        try {
          const res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: out.rpc_calls, method, params }), signal: AbortSignal.timeout(left) });
          if (!res.ok) { reason = `HTTP ${+res.status || 0}`; if (res.status === 429 || res.status >= 500) continue; break; }
          const j = await res.json();
          if (j && j.error) { reason = `RPC error ${Number.isFinite(+j.error.code) ? +j.error.code : 'without a code'}`; continue; }
          if (!j || j.result === undefined || j.result === null) { reason = 'reply had no result'; continue; }
          if (pauseMs > 0) await sleep(pauseMs);
          return { ok: true, result: j.result };
        } catch (e) { // never e.message: a network error's text can name the host
          reason = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : e instanceof SyntaxError ? 'reply was not JSON' : 'network error';
        }
      }
      out.rpc_failed++;
      return { ok: false, reason: `${method}: ${reason}` };
    };
    // Accounts by key, 100 a call. In the map: { owner, data } = read; null = no such account; a string = not read (why).
    const got = new Map();
    const accounts = async keys => {
      const want = [...new Set(keys.filter(k => isKey(k) && !got.has(k)))];
      for (let i = 0; i < want.length; i += 100) {
        const part = want.slice(i, i + 100);
        const r = await rpc('getMultipleAccounts', [part, { encoding: 'base64', commitment: 'confirmed' }]);
        const rows = r.ok && Array.isArray(r.result.value) && r.result.value.length === part.length ? r.result.value : null;
        if (!rows) { const why = r.ok ? 'getMultipleAccounts: reply not as expected' : r.reason; part.forEach(k => got.set(k, why)); continue; }
        const slot = +r.result.context?.slot;
        if (Number.isFinite(slot)) out.slot = Math.max(out.slot || 0, slot);
        rows.forEach((a, j) => {
          if (a === null) return got.set(part[j], null);
          const ok = a && typeof a.owner === 'string' && Array.isArray(a.data) && typeof a.data[0] === 'string' && a.data[1] === 'base64';
          got.set(part[j], ok ? { owner: a.owner, data: Buffer.from(a.data[0], 'base64') } : 'getMultipleAccounts: reply not as expected');
        });
      }
    };
    const acc = k => got.get(k), unread = k => (typeof got.get(k) === 'string' ? got.get(k) : got.has(k) ? null : 'not read');

    // 1. the pool accounts
    const poolsOf = new Map(list.map(t => [t.mint, [...new Set((Array.isArray(t.pools) ? t.pools : []).filter(isKey))].slice(0, maxPools)]));
    await accounts([...poolsOf.values()].flat());
    // 2. decode; then the vaults of every pool that can hold liquidity, and the quote mints already known
    const readings = new Map(); // `${mint} ${pool}` -> reading
    const want = [];
    for (const t of list) for (const pool of poolsOf.get(t.mint)) {
      const a = acc(pool), id = `${t.mint} ${pool}`;
      if (typeof a === 'string') { readings.set(id, { pool, fail: a }); continue; }
      if (a === null || a === undefined) { readings.set(id, { pool, missing: true }); continue; }
      const dec = decodePool(a, t.mint);
      readings.set(id, { pool, ...dec });
      if (!dec.fail && !dec.closed) want.push(dec.baseVault, dec.quoteVault, dec.quoteMint);
    }
    await accounts(want);
    // 3. check the vaults; a curve's quote mint is its vault's, so those mints may need one more call
    const more = [];
    for (const [id, r] of readings) {
      if (r.fail || r.closed || r.missing) continue;
      const mint = id.split(' ')[0], why = unread(r.baseVault) || unread(r.quoteVault);
      if (why) { r.fail = why; continue; }
      const bv = tokenAccount(acc(r.baseVault)), qv = tokenAccount(acc(r.quoteVault)), holder = r.authority || r.pool;
      if (!bv || !qv) r.fail = `${r.name}: a vault is not a token account`;
      else if (bv.mint !== mint) r.fail = `${r.name}: base vault holds another mint`;
      else if (qv.mint === mint) r.fail = `${r.name}: quote vault holds the launch token`;
      else if (r.quoteMint && qv.mint !== r.quoteMint) r.fail = `${r.name}: quote vault holds another mint`;
      else if (bv.authority !== holder || qv.authority !== holder) r.fail = `${r.name}: a vault is not held by the pool`;
      else if (r.curve && r.quoteReserve > qv.amount) r.fail = 'Meteora DBC: curve quote reserve over its vault balance';
      if (r.fail) continue;
      r.quoteMint = qv.mint; r.raw = r.curve ? r.quoteReserve : qv.amount;
      more.push(r.quoteMint);
    }
    await accounts(more);
    for (const r of readings.values()) {
      if (r.fail || r.closed || r.missing) continue;
      const why = unread(r.quoteMint), dec = why ? null : mintDecimals(acc(r.quoteMint));
      if (why) r.fail = why; else if (dec === null) r.fail = `${r.name}: quote mint not read`;
      else { r.units = Number(r.raw) / 10 ** dec; r.factor = r.curve ? ONCHAIN_RULE.curve_factor : ONCHAIN_RULE.pool_factor; }
    }
    // 4. US-dollar prices of the quote tokens that hold a balance (an empty pool needs no price)
    const live = [...readings.values()].filter(r => !r.fail && !r.closed && !r.missing);
    out.quote_mints = [...new Set(live.filter(r => r.units > 0).map(r => r.quoteMint))];
    let px = {};
    if (out.quote_mints.length) {
      out.prices_asked = out.quote_mints.length;
      try { px = (typeof prices === 'function' ? await prices([...out.quote_mints]) : prices) || {}; } catch { px = {}; }
    }
    const priceOf = m => { const v = px instanceof Map ? px.get(m) : px[m]; return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null; };
    out.prices_received = out.quote_mints.filter(m => priceOf(m) !== null).length;
    for (const r of live) {
      if (r.units === 0) { r.usd = 0; continue; }
      const p = priceOf(r.quoteMint);
      if (p === null) r.fail = 'no quote price'; else { r.usd = r.factor * r.units * p; r.price = p; }
    }
    // 5. one figure per token
    const bar = Number.isFinite(barUsd) ? barUsd : Infinity;
    for (const t of list) {
      const rs = poolsOf.get(t.mint).map(p => readings.get(`${t.mint} ${p}`));
      if (!rs.length) { out.results.set(t.mint, { ok: false, reason: 'no pool known' }); continue; }
      const ok = rs.filter(r => !r.fail && !r.closed && !r.missing), failed = rs.filter(r => r.fail), closed = rs.filter(r => r.closed);
      const best = ok.reduce((a, b) => (!a || b.usd > a.usd ? b : a), null);
      const counts = { pools_known: rs.length, pools_read: ok.length, pools_closed: closed.length, pools_failed: failed.length };
      if (failed.length && !(best && best.usd >= bar)) { out.results.set(t.mint, { ok: false, reason: failed[0].fail, ...counts }); continue; }
      if (!best) { out.results.set(t.mint, { ok: false, reason: closed.length ? 'curve closed and the pool it moved to is not known' : 'no pool account found', ...counts }); continue; }
      out.results.set(t.mint, { ok: true, usd: best.usd, pool: best.pool, program: best.name, state: best.curve ? 'curve' : 'pool',
        quote_mint: best.quoteMint, quote_units: best.units, quote_usd: best.price ?? null, ...counts });
    }
    out.ms = Date.now() - t0;
    return out;
  } catch (e) { // a bug or an odd reply must never stop the caller: every token still unanswered is a failed read
    return failAll(`read stopped (${e instanceof TypeError ? 'type' : e instanceof RangeError ? 'range' : 'other'} error)`);
  }
}
