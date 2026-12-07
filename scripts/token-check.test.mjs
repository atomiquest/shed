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

// the followed case: a mint SHED follows, from the snapshot this deployment ships
const snap = readSnapshotFile(new URL('../data/snapshot.json', import.meta.url).pathname, p => readFileSync(p, 'utf8'), { cards: 'skip' });
const FOLLOWED_I = Math.floor(snap.tokens.length / 2), FOLLOWED = snap.tokens[FOLLOWED_I].m;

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
// 2. Dropped off (a mint SHED follows): traded $12,000 on its first day, nothing for two days
{
  const m = MINT.dropped, p0 = fake('dropped curve'), born = NOW - 3 * DAY;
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

// ---- the stand-ins ----
let cgCalls = 0, keySeen = true;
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
// 2. dropped off, followed
{
  const r = await ask(MINT.dropped), b = r.body;
  check('dropped: state', r.code === 200 && b.state === 'dropped_off', `${r.code} ${b.state}`);
  check('dropped: the rule\'s drop-off', b.token.D !== null && b.token.c === 'Stalled on the bonding curve' && b.token.v24 === 0, `${b.token.c}`);
  check('dropped: no warning signs (trading tokens only)', b.signs === null && !('ws' in b.token));
  check('dropped: followed, with its row in the snapshot', b.followed?.in_snapshot === true && b.followed.i === FOLLOWED_I && b.followed.f === snap.tokens[FOLLOWED_I].f && b.followed.snapshot_at === snap.generated_at);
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
