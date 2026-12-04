// SHED's own reading of a launch token's liquidity, from Solana accounts (atomiquest, 4 Dec; docs/PLAN.md, item 0b).
// Used by scripts/fetch-snapshot.mjs (the scene) and api/wallet.js (one wallet), so both judge by one rule.
// Plain ESM, no dependencies: the caller passes its fetch, its RPC URL and a way to price the quote tokens.
//
// Why: CoinGecko's reserve_in_usd is about $0 for most pools a Meteora DBC launch moves to. Until 4 Dec SHED took a
// figure under $10 as "not a measurement" and judged such a token by its trading alone. Read on Solana on 4 Dec, the
// 24 tokens shown that way held $0.00 to $9.25 in their largest pool: CoinGecko's figure was right. So for a token
// CoinGecko reports under $10, SHED reads the pools itself and uses that as rule B's liquidity.
// From 4 Dec, 13:45 (atomiquest's answer 2): every token at the volume bar is read, whatever CoinGecko reports, because
// its figure can also be too high: on a curve it counts the unsold tokens, and six emptied PumpSwap pools still showed
// $15,813 to $137,327 on 4 Dec. A reading that succeeds is the liquidity; judgeLiquidity() says what stands when it fails.
//
// The figure (ONCHAIN_RULE):
//   in a pool the launch moved to (Meteora DAMM v2, PumpSwap, Raydium CPMM): 2 x the quote-side vault balance x the
//     quote token's US-dollar price. CoinGecko's reserve_in_usd counts both sides of a pool, and in a constant-product
//     pool the two sides are worth the same at the pool's own price, so twice the quote side is the same figure without
//     pricing the launch token (4 Dec, five pools where CoinGecko's figure is current: 0.994 to 1.052 of it). The
//     launch token's own side is never priced: it is all an emptied pool has left. In DAMM v2 the vault also holds
//     fees not yet collected, so the figure can only come out high, never low.
//   on a launchpad's curve (Meteora DBC, Pump.fun, Raydium LaunchLab; not yet migrated): the curve's quote reserve x
//     the quote price, counted once (atomiquest's answer 3, 4 Dec: a curve has one real side, the quote tokens paid in;
//     it is not doubled like a pool, and the unsold tokens on it are never counted). A curve that is complete but not
//     yet migrated still holds its reserve and is read the same way; once it has migrated (or its pool is created) it
//     is closed, holds nothing and is not a reading: the pool it moved to is.
//   the token's figure: the largest of its pools that could be read (rule B's main pool is "its pool with the most
//     liquidity now").
// A figure under the bar is given only when every pool known for the token was read: one pool that could not be read
// (a program not decoded here, a failed check, no price for its quote token, or more pools than maxPools) makes the
// token "read failed", because that pool might hold the liquidity. A figure at the bar or over stands whatever the
// other pools are. The callers always send CoinGecko's main pool among the first pools, so a token is never put under
// the bar by a small pool while its main pool went unread.
//
// Layouts. Meteora DBC, DAMM v2, PumpSwap and Raydium CPMM: no IDL; the offsets were found on 4 Dec by scanning live
// pool accounts for 32-byte keys. The Pump.fun and Raydium LaunchLab curves (atomiquest's answer 4, 4 Dec): from the
// programs' published IDLs (Pump.fun: github.com/pump-fun/pump-public-docs, idl/pump.json, account BondingCurve;
// LaunchLab: github.com/raydium-io/raydium-idl, raydium_launchpad/raydium_launchpad.json, account PoolState), checked
// on 4 Dec against the launch pool of every launch SHED follows on Pump.fun, Raydium LaunchLab, Bonk.fun and StonkFun:
// 3,455 curves, all decoded with every check passed (3,403 still trading, 52 migrated); the notes above decodePool say
// what the checks found. Every read checks the account's owner program, its size and discriminator, that it belongs to the launch
// token (the mint where the layout puts it, or for a Pump.fun curve, which stores no mint, that its address is the
// program's "bonding-curve" address for the mint), and each vault a token account of the expected mint held by the
// expected authority (a Pump.fun curve quoted in SOL holds the SOL in its own account: its balance must cover the
// reserve). A check that fails, or a program not listed (Raydium CLMM, Meteora DAMM v1 ...), is a failed read with a
// short reason, never a number.
//
// The RPC URL can hold a key. Nothing here logs it, returns it or puts it (or its host) in a reason: a failure is the
// RPC method and one of a fixed set of short reasons. Nothing here throws into the caller either.

import { createHash } from 'node:crypto';

export const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com';

const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', WSOL = 'So11111111111111111111111111111111111111112';
const NO_KEY = '11111111111111111111111111111111'; // the all-zero key: a Pump.fun curve with this quote mint is quoted in SOL
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
// authority: who must hold the pool's vaults (null: the pool account itself). curve: a launchpad's curve (read once).
// size: the account sizes accepted. A Pump.fun curve grows as the program adds fields (extend_account; 166 and 206 bytes
// seen on 4 Dec): any size from the first five fields and the complete flag (49 bytes) up is read, and the quote mint is
// read only where the account is long enough to hold it (115 bytes; shorter curves are older and quoted in SOL).
const PROGRAMS = {
  dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN: { id: 'dbc', name: 'Meteora DBC', disc: 'd5e005d16245775c', size: [424, 424], authority: 'FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM', curve: true },
  [PUMP]: { id: 'pumpcurve', name: 'Pump.fun curve', disc: '17b7f83760d8ac60', size: [49, 1024], authority: null, curve: true },
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: { id: 'launchlab', name: 'Raydium LaunchLab curve', disc: 'f7ede3f5d7c3de46', size: [429, 429], authority: 'WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh', curve: true },
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: { id: 'damm2', name: 'Meteora DAMM v2', disc: 'f19a6d0411b16dbc', size: [1112, 1112], authority: 'HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC' },
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: { id: 'pumpswap', name: 'PumpSwap', disc: 'f19a6d0411b16dbc', size: [243, 400], authority: null },
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: { id: 'cpmm', name: 'Raydium CPMM', disc: 'f7ede3f5d7c3de46', size: [637, 637], authority: 'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL' },
};
// Programs seen holding launch pools that are not decoded here: named in the reason, never read.
const NOT_DECODED = {
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: 'Raydium CLMM',
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: 'Meteora DAMM v1',
};

// The rule in words and numbers, for the snapshot's rules, the wallet reply and "How we count".
export const ONCHAIN_RULE = {
  pool_factor: 2,   // a pool after migration: 2 x the quote-side vault balance in US dollars
  curve_factor: 1,  // a launchpad's curve: its quote reserve in US dollars, counted once
  programs: Object.values(PROGRAMS).map(p => p.name),
  curves: ['Pump.fun', 'Raydium LaunchLab', 'Meteora DBC'], // the launchpad curves read (as the page names them)
  not_decoded: Object.values(NOT_DECODED),
  text: 'read on Solana by SHED (lib/onchain-liquidity.js), not a CoinGecko figure: the largest of the token\'s pools that could be read; in a pool the launch moved to (Meteora DAMM v2, PumpSwap, Raydium CPMM), pool_factor times the quote-side vault balance in US dollars; on a launchpad\'s curve (curves: the Pump.fun curve, the Raydium LaunchLab curve, Meteora DBC), curve_factor times the curve\'s quote reserve in US dollars (the quote tokens paid in, counted once, not doubled; the unsold tokens on the curve are never counted); a curve that has migrated is closed and not a reading; a figure under alive_reserve_usd is given only when every pool known for the token was read, otherwise the read failed; other programs (not_decoded) are not read; quote tokens priced by CoinGecko (/onchain/simple/networks/solana/token_price)',
  // A launchpad curve whose quote token has no CoinGecko price (atomiquest's answer, 4 Dec, 21:28; judgeLiquidity b).
  unpriced_curve: 'a token whose read on Solana failed on a launchpad curve (liquidity_onchain_curves) holding a quote token that CoinGecko gives no price for, with no pool read at alive_reserve_usd or more, is liquidity unknown (lq unknown, lqw "<curve>: no quote price"): never a pass, and never dropped off on CoinGecko\'s figure, which on a curve counts the unsold tokens, since the curve could hold alive_reserve_usd or more. A reading SHED remembers under alive_reserve_usd (liquidity_remembered) still stands before this: it is SHED\'s own reading of the same pools, made while the quote token had a price. A pool after migration whose quote token has no price fails the read like any other (lqw "no quote price") and is not covered by this. A pool read at alive_reserve_usd or more is a pass whatever else failed',
  // What rule B uses for a token at the volume bar (judgeLiquidity), for the snapshot's rules and the wallet reply.
  precedence: 'for a token at volume_24h_usd SHED reads the pools on Solana and a reading that succeeds is the liquidity (lq chain), whatever CoinGecko reports. When the read fails (lqw says why): a token last read under alive_reserve_usd keeps that reading (lq chain, lqm; the script only, the wallet lookup keeps no readings), unless CoinGecko reports alive_reserve_usd or more for a pool that reading did not cover; otherwise, when one of the pools that failed is a launchpad curve whose quote token CoinGecko gives no price for (liquidity_unpriced_curve), the token is liquidity unknown (lq unknown), whatever CoinGecko reports; otherwise a CoinGecko figure for the main pool from liquidity_unknown_below_usd up to alive_reserve_usd stands, since it can only fail the token (lq pool with lqw); a CoinGecko figure at alive_reserve_usd or over is never a pass on its own, so the token is liquidity unknown (lq unknown), and so is a token with no CoinGecko figure of liquidity_unknown_below_usd or more. A token under volume_24h_usd is not read (it has dropped off whatever its pools hold) and carries CoinGecko\'s figure',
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
// base58 key -> its 32 bytes, or null
function unb58(s) {
  if (!isKey(s)) return null;
  let n = 0n;
  for (const ch of s) n = n * 58n + BigInt(B58.indexOf(ch));
  const out = [];
  while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') out.push(0); else break; }
  return out.length > 32 ? null : Buffer.concat([Buffer.alloc(32 - out.length), Buffer.from(out.reverse())]);
}
// Program-derived addresses (Solana's find_program_address: the first bump from 255 down whose hash is off the
// ed25519 curve). Checked on 4 Dec: the launch pool of every Pump.fun launch in data/registry.json (1,289) is the
// "bonding-curve" address this gives for its mint, and the quote token accounts of two curves quoted in a token are
// the associated token accounts it gives.
const ED_P = 2n ** 255n - 19n;
const edMod = a => ((a % ED_P) + ED_P) % ED_P;
const edPow = (b, e) => { let r = 1n; b = edMod(b); while (e > 0n) { if (e & 1n) r = edMod(r * b); b = edMod(b * b); e >>= 1n; } return r; };
const ED_D = edMod(-121665n * edPow(121666n, ED_P - 2n));
function onCurve(bytes) {
  const b = Buffer.from(bytes), sign = b[31] >> 7; b[31] &= 0x7f;
  let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(b[i]);
  if (y >= ED_P) return false;
  const y2 = edMod(y * y), x2 = edMod(edMod(y2 - 1n) * edPow(edMod(ED_D * y2 + 1n), ED_P - 2n));
  if (x2 === 0n) return sign === 0;
  return edPow(x2, (ED_P - 1n) / 2n) === 1n;
}
function pda(seeds, program) {
  const pid = unb58(program);
  if (!pid || seeds.some(s => !s)) return null;
  for (let bump = 255; bump >= 0; bump--) {
    const h = createHash('sha256').update(Buffer.concat([...seeds, Buffer.from([bump]), pid, Buffer.from('ProgramDerivedAddress')])).digest();
    if (!onCurve(h)) return b58(h);
  }
  return null;
}
const ata = (owner, tokenProgram, mint) => pda([unb58(owner), unb58(tokenProgram), unb58(mint)], ATA_PROGRAM);
const pumpCurveOf = mint => pda([Buffer.from('bonding-curve'), unb58(mint)], PUMP);

// The two launchpad curves read from their IDLs (answer 4). Checked on 4 Dec over the public RPC against the launch
// pools of the launches SHED follows: 1,289 Pump.fun curves (1,262 trading, 27 migrated; 128 of the trading ones quoted
// in a token, not SOL) and 2,166 LaunchLab curves (Raydium LaunchLab 1,024, Bonk.fun 350, StonkFun 792; 2,141 trading,
// 25 migrated; 999 of the trading ones quoted in a token), every check passed; field by field on 79 of them (20 Pump.fun).
//   Pump.fun BondingCurve (after the 8-byte discriminator): virtual_token_reserves u64 @8, virtual_quote_reserves @16,
//     real_token_reserves @24, real_quote_reserves @32, token_total_supply @40, complete bool @48, creator @49,
//     is_mayhem_mode @81, is_cashback_coin @82, quote_mint @83 (later fields not used). The reserve is
//     real_quote_reserves. Quote mint all zeros (or an account too short to hold it): SOL, held as the curve account's
//     own lamports, which were the reserve plus the account's rent deposit on the curves read field by field. Any other
//     quote mint: held in the curve's associated token account for that mint, whose balance equalled the reserve on
//     both such curves read field by field. Complete with a reserve of 0: migrated (the completed curves read field by
//     field held 0 and only their rent), so closed. Complete with a reserve left (the moments before migration): read.
//     The curve stores no mint: it is the launch token's curve only if its address is the program's
//     ["bonding-curve", mint] address.
//   LaunchLab PoolState: status u8 @17 (0 trading on the curve, 1 complete and waiting to migrate, 2 migrated),
//     quote_decimals u8 @19, real_quote u64 @61, base_mint @205, quote_mint @237, base_vault @269, quote_vault @301
//     (429 bytes). The reserve is real_quote; the quote vault also holds fees not yet collected, so it holds at least
//     the reserve. Migrated pools keep real_quote at the amount raised while their base vault is empty and their quote
//     vault holds only fees: status 2 is closed, never read. Both vaults are held by the program's ["vault_auth_seed"]
//     address (WLHv2..., on every pool read).
// A pool account as { kind, name, closed?, curve?, quoteReserve?, baseVault, quoteVault, quoteMint?, quoteDecimals?,
// lamports?, quoteVaults? } or { fail }.
function decodePool(acc, mint, pool) {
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
  if (P.id === 'pumpcurve') {
    if (pumpCurveOf(mint) !== pool) return { ...base, fail: 'Pump.fun curve: not the launch token\'s curve' };
    const complete = d[48], reserve = u64(d, 32);
    if (complete > 1) return { ...base, fail: 'Pump.fun curve: flags out of range' };
    if (complete === 1 && reserve === 0n) return { ...base, closed: true };
    const qm = d.length >= 115 ? key(d, 83) : NO_KEY;
    if (qm === NO_KEY) {
      if (!Number.isSafeInteger(acc.lamports)) return { ...base, fail: 'Pump.fun curve: account balance not read' };
      return { ...base, curve: true, quoteReserve: reserve, quoteMint: WSOL, lamports: BigInt(acc.lamports) };
    }
    return { ...base, curve: true, quoteReserve: reserve, quoteMint: qm, quoteVaults: [ata(pool, TOKEN, qm), ata(pool, TOKEN22, qm)].filter(Boolean) };
  }
  if (P.id === 'launchlab') {
    if (key(d, 205) !== mint) return { ...base, fail: 'Raydium LaunchLab curve: base mint is not the launch token' };
    const status = d[17];
    if (status > 2) return { ...base, fail: 'Raydium LaunchLab curve: status out of range' };
    if (status === 2) return { ...base, closed: true };
    return { ...base, curve: true, quoteReserve: u64(d, 61), quoteMint: key(d, 237), quoteDecimals: d[19], baseVault: key(d, 269), quoteVault: key(d, 301) };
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

// Which liquidity rule B uses for one token, and where it came from (lq). reported = CoinGecko's reserve_in_usd for the
// token's main pool; a "real" CoinGecko figure is one of unknownBelow or more. read = this run's reading (undefined:
// the token was not read, because it is under the volume bar or over the caller's limit). mainPool = that main pool's
// address. last = the last successful reading the caller remembers (the script's registry; the wallet has none).
//   1. The read succeeded: chain, the reading, whatever CoinGecko reports (atomiquest's answer 2, 4 Dec).
//   2. Not read: pool with a real CoinGecko figure, else unknown. (For a token under the volume bar the figure decides
//      nothing: it has dropped off whatever its pools hold.)
//   3. The read failed (lqw = why):
//      a. the last successful read was under the bar: chain, that reading (lqm = when), as long as CoinGecko does not
//         report the bar or more for a pool SHED did not read. So it stands while CoinGecko reports under the bar, and
//         also when CoinGecko reports the bar or more for a pool that reading covered: the pool it was made on
//         (last.pool is mainPool), or CoinGecko's main pool at the time where the reading found it smaller or a closed
//         curve (last.main is mainPool; the 14:39 UTC snapshot of 4 Dec held one such token, with $18,544 reported
//         for a PumpSwap pool that held 4 lamports of SOL). SHED measured that pool, and CoinGecko's figure for an emptied pool can stay
//         high. Where CoinGecko reports the bar or more for a pool the reading did not cover (the token may have
//         moved to a pool SHED can't read), the old reading says nothing about it: b or d applies. A remembered reading
//         at the bar or over is never carried:
//         liquidity can be withdrawn in one transaction, so an old pass proves nothing. This holds also when the read
//         failed on a curve with no quote price (b): the remembered reading is SHED's own, of the same pools, made
//         while the quote token had a price, and it can only keep the token dropped off. A missing price is most often
//         one failed token_price call, which leaves every curve with a balance unpriced; were every such token made
//         unknown, it would count as trading for that run (registry alive), which undoes the date of its first reading
//         under the bar (RULES.drop_off_chain) for good. Its limit: while the price stays missing, it is not refreshed;
//      b. one of the pools that failed is a launchpad curve whose quote token has no price (read.unpriced_curve, set by
//         readLiquidity; no pool read reached the bar, or the read would have succeeded): unknown, whatever CoinGecko
//         reports (atomiquest, 4 Dec, 21:28: "A curve quoted in a token CoinGecko can't price is 'liquidity unknown',
//         never a pass"). CoinGecko's figure for a curve counts the unsold tokens, and the curve could hold the bar or
//         more, so neither its figure nor the other pools decide. A pool after migration (PumpSwap, DAMM v2, CPMM) with
//         an unpriced quote token is not a curve and goes on to c (the answer names curves; CoinGecko's figure for such
//         a pool counts both sides at market, and under the bar it can only fail the token);
//      c. a real CoinGecko figure under the bar: pool, that figure. It can only fail the token, never pass it. Every
//         CoinGecko error SHED has measured runs high (a curve's unsold tokens, emptied pools), none low;
//      d. a CoinGecko figure at the bar or over is not a pass on its own (CLAUDE.md: "a failed read is liquidity
//         unknown, never a pass"): unknown. (Until the Pump.fun and LaunchLab curve readers, 4 Dec, a token whose main
//         pool sat on one of those curves passed on CoinGecko's figure here; with the readers there is no exception.);
//      e. no real CoinGecko figure: unknown (judged by its trading alone and labelled so).
export function judgeLiquidity({ reported, read, last, mainPool, unknownBelow, bar }) {
  const real = Number.isFinite(reported) && reported >= unknownBelow, liq = Number.isFinite(reported) ? reported : NaN;
  if (read && read.ok === true && Number.isFinite(read.usd) && read.usd >= 0) return { lq: 'chain', liq: read.usd };
  if (!read) return real ? { lq: 'pool', liq: reported } : { lq: 'unknown', liq };
  const lqw = String(read.reason || 'read failed').slice(0, 90);
  const cgPass = real && reported >= bar;
  if (last && Number.isFinite(last.usd) && last.usd >= 0 && last.usd < bar && Number.isFinite(last.at) && (!cgPass || (typeof mainPool === 'string' && (last.pool === mainPool || last.main === mainPool)))) return { lq: 'chain', liq: last.usd, lqw, lqm: last.at };
  if (read.unpriced_curve === true) return { lq: 'unknown', liq, lqw };
  if (real && reported < bar) return { lq: 'pool', liq: reported, lqw };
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
// quote_usd, pools_known, pools_read, pools_closed, pools_failed } | { ok: false, reason, best_usd? / best_pool?: the
// largest pool that could be read, which is not the token's figure because another pool went unread, unpriced_curve?:
// true when one of the pools that failed is a launchpad curve holding a quote token with no price (its reason then
// reads "<curve name>: no quote price"; a pool after migration with no price reads "no quote price") }), slot,
// rpc_calls, rpc_failed, quote_mints, prices_asked, prices_received, ms }. Never throws: if nothing can be read, every
// token is { ok: false, reason }.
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
          // lamports: the account's SOL (a Pump.fun curve quoted in SOL holds its reserve there); null if not a whole number
          got.set(part[j], ok ? { owner: a.owner, data: Buffer.from(a.data[0], 'base64'), lamports: Number.isSafeInteger(a.lamports) && a.lamports >= 0 ? a.lamports : null } : 'getMultipleAccounts: reply not as expected');
        });
      }
    };
    const acc = k => got.get(k), unread = k => (typeof got.get(k) === 'string' ? got.get(k) : got.has(k) ? null : 'not read');

    // 1. the pool accounts
    const known = new Map(list.map(t => [t.mint, [...new Set((Array.isArray(t.pools) ? t.pools : []).filter(isKey))]]));
    const poolsOf = new Map(list.map(t => [t.mint, known.get(t.mint).slice(0, maxPools)]));
    await accounts([...poolsOf.values()].flat());
    // 2. decode; then the vaults of every pool that can hold liquidity, and the quote mints already known
    const readings = new Map(); // `${mint} ${pool}` -> reading
    const want = [];
    for (const t of list) for (const pool of poolsOf.get(t.mint)) {
      const a = acc(pool), id = `${t.mint} ${pool}`;
      if (typeof a === 'string') { readings.set(id, { pool, fail: a }); continue; }
      if (a === null || a === undefined) { readings.set(id, { pool, missing: true }); continue; }
      const dec = decodePool(a, t.mint, pool);
      readings.set(id, { pool, ...dec });
      if (!dec.fail && !dec.closed) want.push(dec.baseVault, dec.quoteVault, dec.quoteMint, ...(dec.quoteVaults || []));
    }
    await accounts(want);
    // 3. check the vaults; a curve's quote mint is its vault's, so those mints may need one more call
    const more = [];
    for (const [id, r] of readings) {
      if (r.fail || r.closed || r.missing) continue;
      if (r.kind === 'pumpcurve') { // no base vault is read: the curve's address already ties it to the launch token
        if (r.lamports !== undefined) { // quoted in SOL, held in the curve account itself
          if (r.quoteReserve > r.lamports) r.fail = 'Pump.fun curve: quote reserve over the account\'s SOL';
        } else {
          const why = r.quoteVaults.map(unread).find(Boolean);
          const held = r.quoteVaults.map(k => tokenAccount(acc(k))).filter(v => v && v.mint === r.quoteMint && v.authority === r.pool);
          if (why) r.fail = why;
          else if (held.length !== 1) r.fail = 'Pump.fun curve: quote token account not found';
          else if (r.quoteReserve > held[0].amount) r.fail = 'Pump.fun curve: quote reserve over its token account';
        }
        if (r.fail) continue;
        r.raw = r.quoteReserve;
        more.push(r.quoteMint);
        continue;
      }
      const mint = id.split(' ')[0], why = unread(r.baseVault) || unread(r.quoteVault);
      if (why) { r.fail = why; continue; }
      const bv = tokenAccount(acc(r.baseVault)), qv = tokenAccount(acc(r.quoteVault)), holder = r.authority || r.pool;
      if (!bv || !qv) r.fail = `${r.name}: a vault is not a token account`;
      else if (bv.mint !== mint) r.fail = `${r.name}: base vault holds another mint`;
      else if (qv.mint === mint) r.fail = `${r.name}: quote vault holds the launch token`;
      else if (r.quoteMint && qv.mint !== r.quoteMint) r.fail = `${r.name}: quote vault holds another mint`;
      else if (bv.authority !== holder || qv.authority !== holder) r.fail = `${r.name}: a vault is not held by the pool`;
      else if (r.curve && r.quoteReserve > qv.amount) r.fail = `${r.name}: curve quote reserve over its vault balance`;
      if (r.fail) continue;
      r.quoteMint = qv.mint; r.raw = r.curve ? r.quoteReserve : qv.amount;
      more.push(r.quoteMint);
    }
    await accounts(more);
    for (const r of readings.values()) {
      if (r.fail || r.closed || r.missing) continue;
      const why = unread(r.quoteMint), dec = why ? null : mintDecimals(acc(r.quoteMint));
      if (why) r.fail = why; else if (dec === null) r.fail = `${r.name}: quote mint not read`;
      else if (r.quoteDecimals !== undefined && r.quoteDecimals !== dec) r.fail = `${r.name}: quote decimals do not match its mint`;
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
      // a curve whose quote token has no price is flagged: judgeLiquidity() makes the token liquidity unknown
      // (atomiquest, 4 Dec, 21:28), never CoinGecko's figure, since the curve could hold more than the bar
      if (p === null) { if (r.curve) { r.fail = `${r.name}: no quote price`; r.unpricedCurve = true; } else r.fail = 'no quote price'; }
      else { r.usd = r.factor * r.units * p; r.price = p; }
    }
    // 5. one figure per token
    const bar = Number.isFinite(barUsd) ? barUsd : Infinity;
    for (const t of list) {
      const rs = poolsOf.get(t.mint).map(p => readings.get(`${t.mint} ${p}`));
      if (!rs.length) { out.results.set(t.mint, { ok: false, reason: 'no pool known' }); continue; }
      // more pools known than are read: the rest might hold the liquidity, so they count as a pool that failed
      if (known.get(t.mint).length > rs.length) rs.push({ pool: null, fail: `more than ${maxPools} pools known, the rest not read` });
      const ok = rs.filter(r => !r.fail && !r.closed && !r.missing), failed = rs.filter(r => r.fail), closed = rs.filter(r => r.closed);
      const best = ok.reduce((a, b) => (!a || b.usd > a.usd ? b : a), null);
      const counts = { pools_known: known.get(t.mint).length, pools_read: ok.length, pools_closed: closed.length, pools_failed: failed.length };
      if (failed.length && !(best && best.usd >= bar)) {
        out.results.set(t.mint, { ok: false, reason: [...new Set(failed.map(r => r.fail))].join('; '), ...counts,
          ...(best ? { best_usd: best.usd, best_pool: best.pool } : {}), ...(failed.some(r => r.unpricedCurve) ? { unpriced_curve: true } : {}) });
        continue;
      }
      if (!best) { out.results.set(t.mint, { ok: false, reason: closed.length ? 'curve closed and the pool it moved to is not known' : 'no pool account found', ...counts }); continue; }
      out.results.set(t.mint, { ok: true, usd: best.usd, pool: best.pool, program: best.name, state: best.curve ? 'curve' : 'pool',
        quote_mint: best.quoteMint, quote_units: best.units, quote_usd: best.price ?? null, ...counts, pools_covered: [...ok, ...closed].map(r => r.pool) });
    }
    out.ms = Date.now() - t0;
    return out;
  } catch (e) { // a bug or an odd reply must never stop the caller: every token still unanswered is a failed read
    return failAll(`read stopped (${e instanceof TypeError ? 'type' : e instanceof RangeError ? 'range' : 'other'} error)`);
  }
}

// The key helpers above, for lib/onchain-marks.js (the reading at the 24-hour and 7-day marks, kept apart from this reader).
export const KEY_HELPERS = { b58, unb58, pda, ata, isKey };
