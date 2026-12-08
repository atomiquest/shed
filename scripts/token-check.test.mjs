#!/usr/bin/env node
// Tests for the token check in api/wallet.js (design edit 74): one address, told apart as a token or a wallet on Solana,
// a token judged live by SHED's rule. No network: CoinGecko and the Solana RPC are stand-ins answering from the tables
// below, and any other request fails the test. Every mint, pool and wallet here is made up (a hash of a label); the one
// exception is the "followed" case, which borrows a mint from data/snapshot.json at run time and never prints it.
//   node scripts/token-check.test.mjs
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { KEY_HELPERS } from '../lib/onchain-liquidity.js';
import { readSnapshotFile } from '../lib/snapshot-format.js';

const KEY = 'test-key-not-a-real-key', RPC_URL = 'https://rpc.stand-in.invalid/rpc';
process.env.COINGECKO_API_KEY = KEY;
process.env.SOLANA_RPC_URL = RPC_URL;

let pass = 0, fail = 0;
const check = (name, ok, more = '') => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${more ? `: ${more}` : ''}`); } };

// ---- made-up keys and the programs the code checks owners against ----
const { b58, unb58, pda } = KEY_HELPERS;
const fake = label => b58(createHash('sha256').update(`shed test ${label}`).digest());
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', SYSTEM = '11111111111111111111111111111111';
const WSOL = 'So11111111111111111111111111111111111111112';
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', DBC = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN';
const HOUR = 3600e3, DAY = 24 * HOUR, CANDLE = 4 * HOUR, NOW = Date.now();

// the followed cases: mints SHED follows, from the snapshot this deployment ships, picked by the snapshot's own verdict
// (decisions 13 and 14 after edit 74): each gets made-up live data here, and the check must keep the snapshot's history
const snap = readSnapshotFile(new URL('../data/snapshot.json', import.meta.url).pathname, p => readFileSync(p, 'utf8'), { cards: 'skip' });
const SNAP_AT = Date.parse(snap.generated_at), WS = Date.parse(snap.window_start), msOf = d => Math.round(WS + d * DAY);
const NEVER = 'Never really traded';
const stateIn = x => (x.D === null ? (x.lq === 'unknown' ? 'liquidity_unknown' : 'still_trading') : x.c === NEVER && SNAP_AT - msOf(x.L) < DAY ? 'too_young' : 'dropped_off');
const taken = new Set();
const pick = (pred, by = null) => {
  const ok = snap.tokens.map((x, i) => [x, i]).filter(([x, i]) => !taken.has(i) && pred(x));
  if (by) ok.sort((a, b) => by(a[0]) - by(b[0]));
  const i = ok.length ? ok[0][1] : -1;
  if (i >= 0) taken.add(i);
  return i;
};
const dropped = x => stateIn(x) === 'dropped_off' && x.c !== NEVER && typeof x.c === 'string';
const underBar = x => dropped(x) && x.lq === 'chain' && x.r < 5000;
// dropped off at its 24-hour mark, as $XTEN was (else any drop-off with a reason other than never trading)
let FOLLOWED_I = pick(x => dropped(x) && / at 24 hours$/.test(x.c) && x.lq !== 'chain');
if (FOLLOWED_I < 0) FOLLOWED_I = pick(x => dropped(x) && x.lq !== 'chain');
const FOLLOWED = snap.tokens[FOLLOWED_I].m;
const F = {
  alive: pick(x => stateIn(x) === 'still_trading' && msOf(x.L) < SNAP_AT - 2 * DAY, x => x.L),   // the oldest still trading
  fresh: pick(x => stateIn(x) === 'still_trading', x => -x.L),                                   // the youngest still trading
  back: pick(x => dropped(x) && x.lq !== 'chain'),
  rem: pick(underBar),
  rem2: pick(underBar),
};

// ---- CoinGecko's shapes ----
const iso = ms => new Date(ms).toISOString();
const pool = (address, dex, base, quote, reserve, vol24, created, tx = null, name = 'A / B') => ({
  id: `solana_${address}`, type: 'pool',
  attributes: { address, name, reserve_in_usd: String(reserve), pool_created_at: iso(created), volume_usd: { h24: String(vol24) }, ...(tx ? { transactions: { h24: tx } } : {}) },
  relationships: { dex: { data: { id: dex, type: 'dex' } }, base_token: { data: { id: `solana_${base}`, type: 'token' } }, quote_token: { data: { id: `solana_${quote}`, type: 'token' } } },
});
// 4-hour candles [ts s, o, h, l, c, v], newest first as CoinGecko sends them, from `from` to now; vol(start ms) -> volume
const candles = (from, vol) => {
  const out = [];
  for (let s = Math.floor(from / CANDLE) * CANDLE; s <= NOW; s += CANDLE) { const v = vol(s); if (v > 0) out.push([s / 1000, 1, 1.2, 0.8, 1, v]); }
  return out.reverse();
};
const ohlcv = rows => ({ data: { attributes: { ohlcv_list: rows } } });

// ---- the tokens (CG: what CoinGecko says; RAW: accounts on Solana as base64; MINTS: mint accounts, jsonParsed) ----
const CG = new Map(), RAW = new Map(), MINTS = new Map(), WALLETS = new Set(), RPC_DOWN = new Set();
const mintInfo = (ma = null, fa = null) => ({ owner: TOKEN, lamports: 1461600, executable: false, space: 82,
  data: { program: 'spl-token', space: 82, parsed: { type: 'mint', info: { decimals: 6, freezeAuthority: fa, mintAuthority: ma, isInitialized: true, supply: '1000000000000000' } } } });
const raw = (owner, buf, lamports = 2039280) => ({ owner, lamports, executable: false, data: [buf.toString('base64'), 'base64'] });
const u64 = (d, o, v) => d.writeBigUInt64LE(BigInt(v), o);
{ const d = Buffer.alloc(82); d[44] = 9; d[45] = 1; RAW.set(WSOL, raw(TOKEN, d)); } // wrapped SOL's mint: 9 decimals
const token = (mint, { name, symbol, h24, top, list, chart, poolCharts = {}, info = null, price = null }) => {
  MINTS.set(mint, mint === MINT.unknownLiq ? mintInfo(fake('a mint authority')) : mintInfo());
  CG.set(mint, { name, symbol, h24, top, list, chart, poolCharts, info, price });
};
const MINT = {
  trading: fake('trading'), dropped: FOLLOWED, young: fake('too young'), unknownLiq: fake('liquidity unknown'),
  other: fake('not a launchpad launch'), quoteOnly: fake('only a quote'), quoteOwn: fake('a quote with a pool of its own'),
  unlisted: fake('not on CoinGecko'), noPool: fake('no pool'), rpcDown: fake('read on Solana fails'),
};

// 1. Still trading: a Pump.fun launch on its curve, 3 days old, $2,000 every 4 hours; its curve holds 50 SOL at $200
{
  const m = MINT.trading, curve = pda([Buffer.from('bonding-curve'), unb58(m)], PUMP), born = NOW - 3 * DAY;
  const p = pool(curve, 'pump-fun', m, WSOL, 25000, 12000, born, { buys: 400, sells: 300, buyers: 150, sellers: 120, unique_traders: 200 });
  token(m, { name: 'Trading test', symbol: 'TRADE', h24: '12000', top: [p], list: [p], chart: candles(born, () => 2000), price: { [WSOL]: '200' },
    info: { holders: { count: 300, last_updated: iso(NOW - HOUR) }, mint_authority: 'no', freeze_authority: 'no', gt_score: 40 } });
  const d = Buffer.alloc(49); Buffer.from('17b7f83760d8ac60', 'hex').copy(d, 0); u64(d, 32, 50e9); d[48] = 0;
  RAW.set(curve, raw(PUMP, d, 50e9 + 1500000));
  MINT.tradingCurve = curve;
}
// 2. Dropped off (a mint SHED follows, dropped off in the snapshot too): traded $12,000 on its first day, nothing since
{
  const m = MINT.dropped, p0 = fake('dropped curve'), born = msOf(snap.tokens[FOLLOWED_I].L);
  const p = pool(p0, 'pump-fun', m, WSOL, 300, 0, born);
  token(m, { name: 'Dropped test', symbol: 'DROP', h24: '0', top: [p], list: [p], chart: candles(born, s => (s < born + DAY ? 2000 : 0)) });
}
// 3. Too young to tell: 3 hours old, $100 traded
{
  const m = MINT.young, p0 = fake('young curve'), born = NOW - 3 * HOUR;
  const p = pool(p0, 'letsbonk-fun', m, WSOL, 900, 100, born);
  token(m, { name: 'Young test', symbol: 'YOUNG', h24: '100', top: [p], list: [p], chart: candles(born, () => 50) });
}
// 4. Liquidity unknown: a Meteora DBC launch at the volume bar whose curve can't be read on Solana (CoinGecko says
//    $50,000, which is never a pass on its own); its mint authority is still set (a warning sign)
{
  const m = MINT.unknownLiq, p0 = fake('dbc curve'), born = NOW - 2 * DAY;
  const p = pool(p0, 'meteora-dbc', m, WSOL, 50000, 12000, born, { buys: 500, sells: 400, buyers: 200, sellers: 150 });
  token(m, { name: 'Unknown test', symbol: 'UNK', h24: '12000', top: [p], list: [p], chart: candles(born, () => 2000),
    info: { holders: { count: 500, last_updated: iso(NOW - 2 * HOUR) }, mint_authority: 'no', freeze_authority: 'no' } });
  RAW.set(p0, raw(DBC, Buffer.alloc(424))); // not a DBC pool account: the read fails
}
// 5. Not a launchpad launch: one Orca pool, quiet
{
  const m = MINT.other, p0 = fake('orca pool'), born = NOW - 40 * DAY;
  const p = pool(p0, 'orca', m, WSOL, 3000, 800, born);
  token(m, { name: 'Other test', symbol: 'OTHER', h24: '800', top: [p], list: [p], chart: candles(NOW - 10 * DAY, () => 130) });
}
// 5b. A Pump.fun launch CoinGecko never listed on its curve (design edit 121): no "pump" suffix, no pump-fun pool, its curve
//     on Solana (owned by the Pump.fun program, empty since migration) and a PumpSwap pool after. Dated by the curve's first
//     transaction. 5c: the same with a long history (three full pages of signatures: no date) and a first pool older than
//     the snapshot's backfill_from (the card says before SHED's window)
const SIGS = new Map(); // curve -> blockTimes (s), newest first; a negative time is a failed transaction at that time
// a Pump.fun curve account: its type tag, then complete (byte 48): 1 once it has left the curve
const unlistedCurve = complete => { const d = Buffer.alloc(49); Buffer.from('17b7f83760d8ac60', 'hex').copy(d, 0); d[48] = complete ? 1 : 0; return raw(PUMP, d, 1500000); };
{
  const m = fake('an unlisted pump curve'), curve = pda([Buffer.from('bonding-curve'), unb58(m)], PUMP), born = NOW - 6 * DAY;
  const p = pool(fake('pumpswap pool of the unlisted curve'), 'pumpswap', m, WSOL, 9000, 7000, born + 2 * HOUR);
  token(m, { name: 'Curve test', symbol: 'CURVE', h24: '7000', top: [p], list: [p], chart: candles(born + 2 * HOUR, () => 1500) });
  RAW.set(curve, unlistedCurve(true));
  SIGS.set(curve, [Math.floor((born + HOUR) / 1000), Math.floor(born / 1000), -Math.floor((born - DAY) / 1000)]); // the oldest failed
  MINT.curve = m; MINT.curveBorn = Math.floor(born / 1000) * 1000;
  const m2 = fake('an old unlisted pump curve'), c2 = pda([Buffer.from('bonding-curve'), unb58(m2)], PUMP), old = Date.parse(snap.backfill_from) - 50 * DAY;
  const p2 = pool(fake('pumpswap pool of the old curve'), 'pumpswap', m2, WSOL, 200, 0, old);
  token(m2, { name: 'Old curve test', symbol: 'OLDC', h24: '0', top: [p2], list: [p2], chart: candles(old, s => (s < old + DAY ? 2000 : 0)) });
  RAW.set(c2, unlistedCurve(true));
  SIGS.set(c2, Array.from({ length: 5000 }, (_, i) => Math.floor(NOW / 1000) - i * 60));
  MINT.oldCurve = m2;
  // 5d: still on a curve CoinGecko doesn't list, another pool listed: no verdict. 5e: a curve dated after its first pool
  //     (a short history): the date is not used. 5f: an account at the curve address with another type tag: not a launch
  const m3 = fake('an active unlisted curve'), c3 = pda([Buffer.from('bonding-curve'), unb58(m3)], PUMP);
  const p3 = pool(fake('a side pool of the active curve'), 'orca', m3, WSOL, 3000, 100, NOW - 2 * DAY);
  token(m3, { name: 'Active curve test', symbol: 'ACTC', h24: '100', top: [p3], list: [p3], chart: candles(NOW - 2 * DAY, () => 10) });
  RAW.set(c3, unlistedCurve(false)); MINT.activeCurve = m3;
  const m4 = fake('a curve dated late'), c4 = pda([Buffer.from('bonding-curve'), unb58(m4)], PUMP), b4 = NOW - 9 * DAY;
  const p4 = pool(fake('pumpswap pool of the late curve'), 'pumpswap', m4, WSOL, 9000, 7000, b4);
  token(m4, { name: 'Late curve test', symbol: 'LATE', h24: '7000', top: [p4], list: [p4], chart: candles(b4, () => 1500) });
  RAW.set(c4, unlistedCurve(true)); SIGS.set(c4, [Math.floor((NOW - DAY) / 1000)]); MINT.lateCurve = m4;
  const m5 = fake('another account at the curve address'), c5 = pda([Buffer.from('bonding-curve'), unb58(m5)], PUMP);
  const p5 = pool(fake('orca pool of m5'), 'orca', m5, WSOL, 9000, 7000, NOW - 9 * DAY);
  token(m5, { name: 'Tag test', symbol: 'TAG', h24: '7000', top: [p5], list: [p5], chart: candles(NOW - 9 * DAY, () => 1500) });
  RAW.set(c5, raw(PUMP, Buffer.alloc(49))); MINT.tagCurve = m5;
}
// 6a. Only the quote of another token's pool: a StonkFun launch priced in it, and nothing of its own
{
  const m = MINT.quoteOnly, x = fake('a launch priced in it'), born = NOW - 5 * DAY;
  const p = pool(fake('stonkfun curve of another'), 'stonkfun', x, m, 40000, 27000, born);
  token(m, { name: 'Quote test', symbol: 'QUOTE', h24: '27000', top: [p], list: [p], chart: candles(born, () => 4000) });
}
// 6b. The same, with a pool of its own that trades $3,000 a day: judged on that alone, not a launch of StonkFun
{
  const m = MINT.quoteOwn, x = fake('another launch priced in it'), born = NOW - 6 * DAY, ownP = fake('its own raydium pool');
  const foreign = pool(fake('stonkfun curve of another 2'), 'stonkfun', x, m, 40000, 27000, NOW - 5 * DAY);
  const mine = pool(ownP, 'raydium', m, WSOL, 20000, 3000, born);
  token(m, { name: 'Quote own test', symbol: 'QOWN', h24: '30000', top: [foreign, mine], list: [foreign, mine], chart: candles(born, () => 4000),
    poolCharts: { [ownP]: candles(born, s => (s < born + DAY ? 2000 : 500)) } });
  MINT.quoteOwnPool = ownP;
}
// 7. Not on CoinGecko, and on CoinGecko with no pool
MINTS.set(MINT.unlisted, mintInfo());
token(MINT.noPool, { name: 'No pool', symbol: 'NOPOOL', h24: '0', top: [], list: [], chart: [] });
// 8. The read on Solana fails: CoinGecko tells it is a token (reuses case 2's shape)
{
  const m = MINT.rpcDown, p0 = fake('rpc down curve'), born = NOW - 3 * DAY;
  const p = pool(p0, 'pump-fun', m, WSOL, 300, 0, born);
  token(m, { name: 'Rpc down', symbol: 'RPCD', h24: '0', top: [p], list: [p], chart: candles(born, s => (s < born + DAY ? 2000 : 0)) });
  RPC_DOWN.add(m);
}
// 9. A wallet: a system account with no token accounts and no trades
const WALLET = fake('a wallet');
WALLETS.add(WALLET);

// 10. Launches the snapshot holds, with live data that agrees or not (decisions 13 and 14). Their mints are the snapshot's;
//     everything else is made up. A pool owned by a program SHED doesn't decode can't be read on Solana.
const ELSEWHERE = fake('a program SHED does not decode');
const undecoded = (address, size = 600) => RAW.set(address, raw(ELSEWHERE, Buffer.alloc(size)));
const pumpCurve = (m, sol) => {
  const curve = pda([Buffer.from('bonding-curve'), unb58(m)], PUMP);
  const d = Buffer.alloc(49); Buffer.from('17b7f83760d8ac60', 'hex').copy(d, 0); u64(d, 32, sol * 1e9); d[48] = 0;
  RAW.set(curve, raw(PUMP, d, sol * 1e9 + 1500000));
  return curve;
};
const INFO = { holders: { count: 400, last_updated: iso(NOW - HOUR) }, mint_authority: 'no', freeze_authority: 'no' };
const TX = { buys: 400, sells: 300, buyers: 150, sellers: 120, unique_traders: 200 };
// a. still trading in the snapshot, nothing traded since its first day: dropped off by this check
if (F.alive >= 0) {
  const x = snap.tokens[F.alive], m = x.m, born = msOf(x.L), p0 = fake('alive then quiet');
  const p = pool(p0, 'pump-fun', m, WSOL, 300, 0, born);
  token(m, { name: 'Alive then quiet', symbol: 'AQ', h24: '0', top: [p], list: [p], chart: candles(born, s => (s < born + DAY ? 2000 : 0)) });
}
// b. still trading in the snapshot, under the liquidity bar now though $98,900 traded (the fresh Bonk.fun launch QA saw)
if (F.fresh >= 0) {
  const x = snap.tokens[F.fresh], m = x.m, born = msOf(x.L), p0 = fake('fresh launch curve');
  const p = pool(p0, 'letsbonk-fun', m, WSOL, 3200, 98900, born, TX);
  token(m, { name: 'Fresh test', symbol: 'FRESH', h24: '98900', top: [p], list: [p], chart: candles(born - CANDLE, () => 70000), info: INFO });
  undecoded(p0); // not read on Solana: CoinGecko's $3,200, under the bar, stands (it can only fail a token)
}
// c. dropped off in the snapshot, passing rule B now: 50 SOL on its curve, $12,000 traded
if (F.back >= 0) {
  const x = snap.tokens[F.back], m = x.m, born = msOf(x.L), curve = pumpCurve(m, 50);
  const p = pool(curve, 'pump-fun', m, WSOL, 25000, 12000, born, TX);
  token(m, { name: 'Back test', symbol: 'BACK', h24: '12000', top: [p], list: [p], chart: candles(born, () => 2000), price: { [WSOL]: '200' }, info: INFO });
}
// d. read on Solana under the bar in the snapshot, at the volume bar now and its pool can't be read: the reading stands
//    while CoinGecko reports under the bar (d), not when it reports the bar or more for its main pool (e)
for (const [k, cgUsd] of [['rem', 3000], ['rem2', 20000]]) {
  if (F[k] < 0) continue;
  const x = snap.tokens[F[k]], m = x.m, born = msOf(x.L), p0 = fake(`remembered ${k}`);
  const p = pool(p0, 'pump-fun', m, WSOL, cgUsd, 12000, born, TX);
  token(m, { name: `Remembered ${k}`, symbol: k.toUpperCase(), h24: '12000', top: [p], list: [p], chart: candles(born, () => 2000), info: INFO });
  undecoded(p0);
}

// 11. Liquidity unknown because its pools are on exchanges SHED can't read (decision 16): no launchpad, two pools on a
//     program not decoded ('all'); twenty-one such pools, one more than a check reads ('main'); and a Pump.fun launch whose
//     curve reads $2,000 beside a pool SHED can't read ('some')
{
  const m = fake('two unread pools'), born = NOW - 60 * DAY, a = fake('unread pool a'), b = fake('unread pool b');
  const pa = pool(a, 'orca', m, WSOL, 4e6, 1.5e6, born, TX), pb = pool(b, 'meteora', m, WSOL, 1e6, 0.5e6, born + DAY, TX);
  token(m, { name: 'Unread test', symbol: 'UNREAD', h24: '2000000', top: [pa, pb], list: [pa, pb], chart: candles(NOW - 10 * DAY, () => 300000), info: INFO });
  undecoded(a); undecoded(b);
  MINT.unreadAll = m;
}
{
  const m = fake('many unread pools'), born = NOW - 60 * DAY;
  const ps = Array.from({ length: 21 }, (_, i) => { const a = fake(`many unread ${i}`); undecoded(a); return pool(a, 'orca', m, WSOL, 1e6 - i * 1000, 1e5, born + i * HOUR, TX); });
  token(m, { name: 'Many test', symbol: 'MANY', h24: '2000000', top: ps.slice(0, 3), list: ps.slice(0, 20), chart: candles(NOW - 10 * DAY, () => 300000), info: INFO });
  // the list's first page holds 20: the 21st pool is known from tokens/multi's top pools only if listed there, so list it there
  CG.get(m).top = [...ps.slice(0, 3), ps[20]];
  MINT.unreadMain = m;
}
{
  const m = fake('a curve and an unread pool'), born = NOW - 3 * DAY, curve = pumpCurve(m, 10), b = fake('unread pool c');
  const pa = pool(curve, 'pump-fun', m, WSOL, 4000, 8000, born, TX), pb = pool(b, 'pumpswap', m, WSOL, 30000, 4000, born + DAY, TX);
  token(m, { name: 'Some test', symbol: 'SOME', h24: '12000', top: [pa, pb], list: [pa, pb], chart: candles(born, () => 2000), price: { [WSOL]: '200' }, info: INFO });
  undecoded(b);
  MINT.unreadSome = m;
}
// 12. Dropped off with two days of volume (decision 17): a Pump.fun launch at 16:00 UTC five days ago that traded $3,000
//     a candle for its first 8 hours and $1,500 for the next 8, across two UTC days, and nothing since
{
  const m = fake('two days of volume'), born = Math.floor(NOW / DAY) * DAY - 5 * DAY + 16 * HOUR, p0 = fake('two-day curve');
  const p = pool(p0, 'pump-fun', m, WSOL, 200, 0, born);
  token(m, { name: 'Two days test', symbol: 'TWODAY', h24: '0', top: [p], list: [p], chart: candles(born, s => (s < born + 8 * HOUR ? 3000 : s < born + 16 * HOUR ? 1500 : 0)) });
  MINT.twoDays = m;
}

// ---- the stand-ins ----
let cgCalls = 0, keySeen = true, rpcSigCalls = 0;
const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body), body: null });
function coingecko(url, init) {
  cgCalls++;
  if (init?.headers?.['x-cg-pro-api-key'] !== KEY) keySeen = false;
  const u = new URL(url), path = u.pathname.replace(/^\/api\/v3/, '');
  let g;
  if ((g = path.match(/^\/onchain\/networks\/solana\/tokens\/multi\/(.+)$/))) {
    const data = [], included = [];
    for (const m of g[1].split(',')) {
      const t = CG.get(m);
      if (!t) continue;
      data.push({ id: `solana_${m}`, type: 'token', attributes: { address: m, name: t.name, symbol: t.symbol, image_url: 'missing.png', coingecko_coin_id: null, volume_usd: { h24: t.h24 } },
        relationships: { top_pools: { data: t.top.map(p => ({ id: p.id, type: 'pool' })) } } });
      included.push(...t.top);
    }
    return json({ data, included });
  }
  if ((g = path.match(/^\/onchain\/networks\/solana\/tokens\/([^/]+)\/pools$/))) { const t = CG.get(g[1]); return t ? json({ data: t.list }) : json({ errors: [] }, 404); }
  if ((g = path.match(/^\/onchain\/networks\/solana\/tokens\/([^/]+)\/ohlcv\/(hour|day)$/))) { const t = CG.get(g[1]); return t && t.chart.length ? json(ohlcv(t.chart)) : json({ errors: [] }, 404); }
  if ((g = path.match(/^\/onchain\/networks\/solana\/pools\/([^/]+)\/ohlcv\/hour$/))) { for (const t of CG.values()) if (t.poolCharts[g[1]]) return json(ohlcv(t.poolCharts[g[1]])); return json(ohlcv([])); }
  if ((g = path.match(/^\/onchain\/networks\/solana\/tokens\/([^/]+)\/info$/))) { const t = CG.get(g[1]); return t?.info ? json({ data: { id: `solana_${g[1]}`, type: 'token', attributes: t.info } }) : json({ errors: [] }, 404); }
  if ((g = path.match(/^\/onchain\/simple\/networks\/solana\/token_price\/(.+)$/))) {
    const prices = {}; for (const t of CG.values()) Object.assign(prices, t.price || {});
    return json({ data: { attributes: { token_prices: Object.fromEntries(g[1].split(',').filter(m => prices[m]).map(m => [m, prices[m]])) } } });
  }
  if (/^\/onchain\/wallets\/[^/]+\/pnl$/.test(path)) return json({ data: { attributes: { total_tokens: 0, token_stats: [] } } });
  if (/^\/onchain\/networks\/solana\/wallets\/[^/]+\/trades$/.test(path)) return json({ data: [], meta: {} });
  if (path === '/simple/price') return json({ solana: { usd: 200 } });
  return json({ errors: [] }, 404);
}
function rpc(init) {
  const { method, params, id } = JSON.parse(init.body);
  const ok = result => json({ jsonrpc: '2.0', id, result });
  if (method === 'getAccountInfo') {
    const a = params[0];
    if (RPC_DOWN.has(a)) return json({ error: 'down' }, 503);
    if (MINTS.has(a)) return ok({ context: { slot: 1 }, value: MINTS.get(a) });
    if (WALLETS.has(a)) return ok({ context: { slot: 1 }, value: { owner: SYSTEM, lamports: 5e8, executable: false, data: ['', 'base64'] } });
    return ok({ context: { slot: 1 }, value: null });
  }
  if (method === 'getMultipleAccounts') {
    const [keys, opt] = params;
    return ok({ context: { slot: 1 }, value: keys.map(k => (opt?.encoding === 'jsonParsed' ? MINTS.get(k) ?? null : RAW.get(k) ?? null)) });
  }
  if (method === 'getSignaturesForAddress') {
    const [a, opt] = params, all = (SIGS.get(a) || []).map((t, i) => ({ signature: `sig${i}`, blockTime: Math.abs(t), err: t < 0 ? { InstructionError: [0, 'Custom'] } : null }));
    const from = opt?.before ? all.findIndex(x => x.signature === opt.before) + 1 : 0;
    rpcSigCalls++;
    return ok(all.slice(from, from + (opt?.limit || 1000)));
  }
  if (method === 'getTokenAccountsByOwner') return ok({ context: { slot: 1 }, value: [] });
  if (method === 'getEpochInfo') return ok({ epoch: 900 });
  return json({ jsonrpc: '2.0', id, error: { code: -32601 } });
}
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith('https://pro-api.coingecko.com/api/v3/')) return coingecko(u, init);
  if (u === RPC_URL) return rpc(init);
  throw new Error('a request to a host the test does not stand in for');
};

const { default: handler } = await import('../api/wallet.js');
async function ask(address) {
  const c0 = cgCalls, res = { code: 0, body: null, headers: {} };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.status = c => { res.code = c; return res; };
  res.send = b => { res.text = b; res.body = JSON.parse(b); };
  await handler({ query: { address } }, res);
  res.cg = cgCalls - c0;
  check(`no key or RPC URL in the reply (${res.body?.state || res.body?.code || res.body?.kind || res.code})`, !res.text.includes(KEY) && !res.text.includes('stand-in.invalid'));
  return res;
}

// 1. still trading
{
  const r = await ask(MINT.trading), b = r.body;
  check('trading: 200, a token told by its mint account', r.code === 200 && b.kind === 'token' && b.kind_from === 'solana' && b.token_program === 'token', `${r.code} ${b.kind} ${b.kind_from}`);
  check('trading: state', b.state === 'still_trading', b.state);
  check('trading: launchpad from its curve', b.launchpad?.id === 'pump-fun' && b.launchpad.name === 'Pump.fun' && b.launchpad.from === 'pool');
  check('trading: launched at its curve\'s creation', b.launched.from === 'launch_pool' && Math.abs(b.launched.at - (NOW - 3 * DAY)) < 1000 && b.token.L === b.launched.at);
  check('trading: main pool and its GeckoTerminal link', b.main_pool?.address === MINT.tradingCurve && b.main_pool.url.startsWith('https://www.geckoterminal.com/solana/pools/') && b.main_pool.dex === 'pump-fun');
  check('trading: liquidity read on Solana (50 SOL at $200, once)', b.liquidity.source === 'solana' && b.liquidity.usd === 10000 && b.token.lq === 'chain' && b.token.r === 10000 && b.liquidity.coingecko_usd === 25000, JSON.stringify(b.liquidity));
  check('trading: rule B figures', b.token.D === null && b.token.v24 === 12000 && b.token.c === null);
  check('trading: warning signs checked, none met', b.signs?.checked === true && b.signs.met.length === 0 && Array.isArray(b.token.ws) && b.token.ws.length === 0 && b.token.w?.ao === 'chain' && b.token.w.hold === 300 && b.token.w.vl === 1.2, JSON.stringify(b.signs));
  check('trading: card fields', ['s', 'n', 'm', 'lp', 'p', 'L', 'D', 'S', 'c', 'pk', 'r', 'lq', 'v', 'v24'].every(k => k in b.token) && b.token.m === MINT.trading && b.token.s === 'TRADE');
  check('trading: not followed', b.followed?.in_snapshot === false && typeof b.followed.snapshot_at === 'string');
  check('trading: 5 CoinGecko calls (token, pools, quote price, candles, info), counted', b.calls === 5 && r.cg === 5, `${b.calls} ${r.cg}`);
  check('trading: not degraded, cached at the edge for 15 minutes', b.degraded === false && /s-maxage=900/.test(r.headers['Cache-Control'] || ''));
}
// 2. dropped off, followed: dropped off in the snapshot too, so its drop-off is the snapshot's (decision 13)
{
  const r = await ask(MINT.dropped), b = r.body, x = snap.tokens[FOLLOWED_I];
  check('dropped: state', r.code === 200 && b.state === 'dropped_off', `${r.code} ${b.state}`);
  check('dropped: the snapshot\'s drop-off date, loosening and reason, not the check\'s', b.token.D === msOf(x.D) && b.token.S === msOf(x.S ?? x.D) && b.token.c === x.c && b.drop_off_from === 'snapshot', `${b.token.c} ${b.drop_off_from}`);
  check('dropped: its launch and marks as the snapshot has them', b.token.L === msOf(x.L) && b.launched.from === 'snapshot' && ['m1', 'm7', 'm30'].every(k => b.token[k] === (x[k] === undefined ? undefined : x[k])));
  check('dropped: today\'s figures live', b.token.v24 === 0 && b.token.r === 300 && b.token.lq === 'pool');
  // the stand-in's candles: $2,000 each from the one holding its launch to a day after it; the chart keeps those before D
  let want = 0;
  for (let s = Math.floor(msOf(x.L) / CANDLE) * CANDLE; s < msOf(x.L) + DAY; s += CANDLE) if (s < msOf(x.D)) want += 2000;
  check('dropped: its chart ends at the snapshot\'s drop-off', b.token.v.reduce((a, v) => a + v, 0) === want && b.token.pk === Math.max(...b.token.v), `${JSON.stringify(b.token.v)} ${want}`);
  check('dropped: no warning signs (trading tokens only)', b.signs === null && !('ws' in b.token));
  check('dropped: followed, with its row and verdict in the snapshot', b.followed?.in_snapshot === true && b.followed.i === FOLLOWED_I && b.followed.f === x.f && b.followed.snapshot_at === snap.generated_at && b.followed.state === 'dropped_off');
  check('dropped: 3 CoinGecko calls (token, pools, candles)', b.calls === 3 && r.cg === 3, `${b.calls}`);
}
// 3. too young
{
  const r = await ask(MINT.young), b = r.body;
  check('young: state', r.code === 200 && b.state === 'too_young' && b.token.c === 'Never really traded' && b.launchpad?.id === 'letsbonk-fun', `${b.state} ${b.token?.c}`);
}
// 4. liquidity unknown, with a warning sign
{
  const r = await ask(MINT.unknownLiq), b = r.body;
  check('unknown: state', r.code === 200 && b.state === 'liquidity_unknown' && b.token.D === null && b.token.lq === 'unknown', `${b.state}`);
  check('unknown: the read failed, said why; CoinGecko\'s $50,000 not a pass', b.liquidity.source === 'unknown' && /Meteora DBC/.test(b.liquidity.why || '') && b.onchain.failed === 1, JSON.stringify(b.liquidity));
  check('unknown: mint authority still set is a sign; vol_liq not measured', b.signs.checked && b.signs.met.includes('authority') && b.signs.unmeasured.includes('vol_liq') && b.token.w.ma === 'yes', JSON.stringify(b.signs));
  check('unknown: 4 CoinGecko calls (no quote price needed)', b.calls === 4, `${b.calls}`);
}
// 5. not a launchpad launch
{
  const r = await ask(MINT.other), b = r.body;
  check('other: judged, no launchpad', r.code === 200 && b.launchpad === null && b.token.lp === null && b.state === 'dropped_off' && b.launched.from === 'first_pool', `${b.state} ${JSON.stringify(b.launchpad)}`);
}
// 5b, 5c. launches found by their curve on Solana alone (design edit 121)
{
  const r = await ask(MINT.curve), b = r.body;
  check('curve: Pump.fun from its curve', r.code === 200 && b.launchpad?.id === 'pump-fun' && b.launchpad.from === 'curve' && typeof b.launchpad.curve === 'string', JSON.stringify(b.launchpad));
  check('curve: dated by the curve\'s first transaction', b.launched.from === 'curve' && b.launched.at === MINT.curveBorn && b.token.L === MINT.curveBorn && !b.launched.before, JSON.stringify(b.launched));
  check('curve: two calls on Solana (accounts, one page of signatures)', b.curve_rpc_calls === 2, `${b.curve_rpc_calls}`);
  const r2 = await ask(MINT.oldCurve), b2 = r2.body;
  check('old curve: from its curve, no date past three pages', b2.launchpad?.from === 'curve' && b2.launched.from === 'first_pool' && b2.curve_rpc_calls === 4, `${JSON.stringify(b2.launched)} ${b2.curve_rpc_calls}`);
  check('old curve: before the day SHED\'s window starts', b2.launched.before === new Date(Math.floor(Date.parse(snap.backfill_from) / DAY) * DAY).toISOString(), JSON.stringify(b2.launched));
  const r5 = await ask(MINT.activeCurve);
  check('active unlisted curve: no verdict', r5.code === 200 && r5.body.code === 'curve_unlisted' && /Pump\.fun curve/.test(r5.body.error), `${r5.body.code}`);
  const r6 = await ask(MINT.lateCurve), b6 = r6.body;
  check('curve dated after its first pool: not used', b6.launchpad?.from === 'curve' && b6.launched.from === 'first_pool' && !b6.launched.before, JSON.stringify(b6.launched));
  const r7 = await ask(MINT.tagCurve);
  check('another type tag at the curve address: no launchpad', r7.body.launchpad === null, JSON.stringify(r7.body.launchpad));
  const r3 = await ask(MINT.other);
  check('other: its curves read, none found', r3.body.launchpad === null && r3.body.curve_rpc_calls === 1, `${r3.body.curve_rpc_calls}`);
  const r4 = await ask(MINT.trading);
  check('a listed launch: no curve read', !r4.body.curve_rpc_calls, `${r4.body.curve_rpc_calls}`);
}
// 6. only the quote of another token's pool
{
  const r = await ask(MINT.quoteOnly);
  check('quote only: 200 with code, no market of its own', r.code === 200 && r.body.code === 'no_own_pool' && /no market of its own/.test(r.body.error), `${r.code} ${r.body.code}`);
  const r2 = await ask(MINT.quoteOwn), b = r2.body;
  check('quote with its own pool: not a launch of the launchpad priced in it', r2.code === 200 && b.launchpad === null, JSON.stringify(b.launchpad));
  check('quote with its own pool: its volume less the other token\'s market', b.token.v24 === 3000 && b.state === 'dropped_off' && b.main_pool.address === MINT.quoteOwnPool, `${b.token.v24} ${b.state}`);
}
// 7. not on CoinGecko; no pool
{
  const r = await ask(MINT.unlisted);
  check('unlisted: 200 with code unknown token', r.code === 200 && r.body.kind === 'token' && r.body.code === 'unknown_token', `${r.code} ${r.body.code}`);
  const r2 = await ask(MINT.noPool);
  check('no pool: 200 with code', r2.code === 200 && r2.body.code === 'no_pool', `${r2.code} ${r2.body.code}`);
}
// 8. the read on Solana fails: CoinGecko tells, and its reply is reused
{
  const r = await ask(MINT.rpcDown), b = r.body;
  check('rpc down: a token by CoinGecko', r.code === 200 && b.kind === 'token' && b.kind_from === 'coingecko' && b.token_program === null && b.state === 'dropped_off', `${r.code} ${b.kind_from}`);
  check('rpc down: tokens/multi asked once', b.calls === 3, `${b.calls}`);
}
// 10. launches the snapshot holds, live and snapshot agreeing or not (decisions 13 and 14)
if (F.alive >= 0) {
  const r = await ask(snap.tokens[F.alive].m), b = r.body;
  check('alive then quiet: dropped off by this check, the snapshot had it trading', b.state === 'dropped_off' && b.followed?.state === 'still_trading' && b.drop_off_from === 'check', `${b.state} ${b.followed?.state}`);
  check('alive then quiet: never dated before the snapshot that counted it as trading', b.token.D === SNAP_AT && b.token.S <= b.token.D, `${b.token.D - SNAP_AT}`);
  check('alive then quiet: 3 calls', b.calls === 3, `${b.calls}`);
} else console.log('skipped: the snapshot has no launch still trading two days after launch');
if (F.fresh >= 0) {
  const r = await ask(snap.tokens[F.fresh].m), b = r.body;
  check('fresh: under the liquidity bar now, dated at the check; the snapshot had it trading', b.state === 'dropped_off' && b.followed?.state === 'still_trading' && b.token.D === Date.parse(b.generated_at) && b.token.c === 'Main pool under $5,000 of liquidity' && b.token.v24 === 98900, `${b.state} ${b.token.c}`);
  check('fresh: 3 or 4 calls', b.calls >= 3 && b.calls <= 4, `${b.calls}`);
} else console.log('skipped: the snapshot has no launch still trading');
if (F.back >= 0) {
  const r = await ask(snap.tokens[F.back].m), b = r.body;
  check('back: passes rule B now, so still trading; the snapshot had it dropped off', b.state === 'still_trading' && b.token.D === null && b.token.c === null && b.followed?.state === 'dropped_off' && b.drop_off_from === null, `${b.state} ${b.followed?.state}`);
  check('back: its launch from the snapshot, its figures live', b.token.L === msOf(snap.tokens[F.back].L) && b.token.r === 10000 && b.token.lq === 'chain' && b.calls === 5, `${b.calls}`);
}
if (F.rem >= 0) {
  const r = await ask(snap.tokens[F.rem].m), b = r.body, x = snap.tokens[F.rem];
  check('remembered: a failed read keeps the snapshot\'s reading under the bar (CoinGecko under the bar too)', b.state === 'dropped_off' && b.token.lq === 'chain' && b.token.r === x.r && b.liquidity.remembered_at === snap.generated_at && b.token.lqm === snap.generated_at, `${b.state} ${b.token.lq} ${b.token.r}`);
  check('remembered: the snapshot\'s drop-off and reason', b.token.D === msOf(x.D) && b.token.c === x.c && b.drop_off_from === 'snapshot' && !b.liquidity.unreadable, `${b.token.c}`);
  check('remembered: 3 calls', b.calls === 3, `${b.calls}`);
}
if (F.rem2 >= 0) {
  const r = await ask(snap.tokens[F.rem2].m), b = r.body;
  check('remembered, CoinGecko at the bar: not kept, liquidity unknown; the snapshot had it dropped off', b.state === 'liquidity_unknown' && b.token.lq === 'unknown' && b.followed?.state === 'dropped_off' && b.token.D === null, `${b.state}`);
  check('remembered, CoinGecko at the bar: its one pool is on an exchange SHED can\'t read', b.liquidity.unreadable === 'all' && b.calls === 4, `${b.liquidity.unreadable} ${b.calls}`);
}
// 11. why liquidity is unknown (decision 16)
{
  const r = await ask(MINT.unreadAll), b = r.body;
  check('unread, all: liquidity unknown, its pools on exchanges SHED can\'t read', b.state === 'liquidity_unknown' && b.liquidity.unreadable === 'all' && /program not decoded/.test(b.liquidity.why || ''), JSON.stringify(b.liquidity));
  check('unread, all: no launchpad, first pool', b.launchpad === null && b.launched.from === 'first_pool' && b.followed?.in_snapshot === false && !b.followed.state);
  check('unread, all: 6 calls (token, pools, candles, two pools\' candles, info)', b.calls === 6, `${b.calls}`);
  const r2 = await ask(MINT.unreadMain), b2 = r2.body;
  check('unread, main: twenty-one pools, none of the twenty read could be', b2.state === 'liquidity_unknown' && b2.liquidity.unreadable === 'main', JSON.stringify(b2.liquidity));
  check('unread, main: at most 9 calls', b2.calls <= 9, `${b2.calls}`);
  const r3 = await ask(MINT.unreadSome), b3 = r3.body;
  check('unread, some: its curve read under the bar, its other pool unread', b3.state === 'liquidity_unknown' && b3.liquidity.unreadable === 'some', JSON.stringify(b3.liquidity));
  check('unread, some: 7 calls', b3.calls === 7, `${b3.calls}`);
  const r4 = await ask(MINT.unknownLiq);
  check('unknown for another reason (a check on its curve failed): no exchange reason', r4.body.state === 'liquidity_unknown' && !r4.body.liquidity.unreadable, JSON.stringify(r4.body.liquidity));
}
// 12. two days of volume (decision 17): the reply carries both days for the card's chart
{
  const r = await ask(MINT.twoDays), b = r.body;
  check('two days: dropped off, with two days of volume', b.state === 'dropped_off' && b.token.v.length === 2 && b.token.v[0] === 6000 && b.token.v[1] === 3000 && b.followed?.in_snapshot === false && b.drop_off_from === 'check', JSON.stringify(b.token.v));
}
// 9. a wallet
{
  const r = await ask(WALLET), b = r.body;
  check('wallet: looked up as before', r.code === 200 && b.kind === 'wallet' && b.kind_from === 'solana' && Array.isArray(b.tokens) && b.tokens.length === 0 && b.address === WALLET, `${r.code} ${b.kind}`);
}
// 10. nonsense
{
  for (const a of ['', 'hello', '0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl', 'x'.repeat(60)]) {
    const r = await ask(a);
    check(`nonsense: 400 (${a.length} characters)`, r.code === 400 && r.body.error === "That doesn't look like a Solana address. Check it and try again.");
  }
}
check('the key went in the header of every CoinGecko call', keySeen);
// no buy, sell or hold words in what a check can say
{
  const src = readFileSync(new URL('../api/wallet.js', import.meta.url), 'utf8');
  const said = [...src.matchAll(/error: "([^"]+)"|error: '([^']+)'/g)].map(m => m[1] || m[2]).join(' ');
  check('no buy, sell or hold words in the errors', said.length > 100 && !/\b(buy|sell|hold)\b/i.test(said));
}

console.log(`${pass} of ${pass + fail} checks pass`);
if (fail) process.exit(1);
