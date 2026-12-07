#!/usr/bin/env node
// Tests for lib/own-market.js (design edit 67): which of a token's pools are its own market. No network.
//   node scripts/own-market.test.mjs
import { poolRow, ownMarket, ownVolume, OWN_MARKET_RULE } from '../lib/own-market.js';

let pass = 0, fail = 0;
const check = (name, ok, more = '') => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${more ? `: ${more}` : ''}`); } };

// stand-in mints and pools (letters only: never real addresses)
const L = 'LaunchMint', H = 'OtherQuoteMint', X = 'AnotherLaunchMint', SOL = 'SolMint';
const LAUNCHPADS = ['pump-fun', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab', 'meteora-dbc', 'boop-fun'];
const pool = (address, dex, base, quote, reserve, vol, name = '') => ({ id: `solana_${address}`, type: 'pool',
  attributes: { address, name, reserve_in_usd: String(reserve), volume_usd: { h24: String(vol) } },
  relationships: { dex: { data: { id: dex } }, base_token: { data: { id: `solana_${base}` } }, quote_token: { data: { id: `solana_${quote}` } } } });

// poolRow
{
  const r = poolRow(pool('P1', 'raydium', H, L, 16000, 15009, 'HIGGSFIELD / SLOP'), L);
  check('poolRow: side quote, other the base', r.side === 'quote' && r.other === H && r.dex === 'raydium' && r.reserve === 16000 && r.vol24 === 15009 && r.name === 'HIGGSFIELD / SLOP');
  check('poolRow: side base', poolRow(pool('P2', 'meteora', L, SOL, 1, 2), L).side === 'base');
  check('poolRow: neither side', poolRow(pool('P3', 'meteora', X, SOL, 1, 2), L).side === null);
  check('poolRow: no relationships', poolRow({ attributes: { address: 'P4' } }, L).side === null && Number.isNaN(poolRow({}, L).vol24));
}

// 1. The case that raised it ($SLOP, 7 Dec): launched on StonkFun priced in another token, now in the pool its curve moved
//    to, which CoinGecko names the other way round. Its own market: nothing left out.
{
  const rows = [pool('CURVE', 'stonkfun', L, H, 0, 0, 'SLOP / HIGGSFIELD'), pool('CPMM', 'raydium', H, L, 16291, 15009, 'HIGGSFIELD / SLOP'), pool('DLMM', 'meteora', L, SOL, 0, 0)].map(p => poolRow(p, L));
  const m = ownMarket(rows, { mint: L, launchPool: 'CURVE', launchpads: LAUNCHPADS });
  check('own pair: curve quote found from the launch pool', m.curveQuote === H);
  check('own pair: no foreign pool', m.foreign.size === 0);
  check('own pair: the pair named the other way round is marked inverted', m.inverted.has('CPMM') && m.inverted.size === 1);
  check('own pair: volume unchanged', ownVolume(14604, rows, m.foreign) === 14604);
}

// 2. Another token's market priced in the launch: left out, its volume taken off.
{
  const rows = [pool('CURVE', 'pump-fun', L, SOL, 100, 10), pool('XL', 'raydium', X, L, 90000, 40000), pool('LS', 'pump-swap', L, SOL, 6000, 2000)].map(p => poolRow(p, L));
  const m = ownMarket(rows, { mint: L, launchPool: 'CURVE', launchpads: LAUNCHPADS });
  check('foreign: the pool where it is the quote of another token', m.foreign.has('XL') && m.foreign.size === 1 && !m.inverted.size);
  check('foreign: its volume taken off', ownVolume(42010, rows, m.foreign) === 2010);
  check('foreign: never below 0', ownVolume(30000, rows, m.foreign) === 0);
  check('foreign: no figure stays no figure', Number.isNaN(ownVolume(NaN, rows, m.foreign)));
}

// 3. The mirror case: another launch priced in this one (its curve in the list), and its pool after migration, which
//    CoinGecko names with this launch as the base. Both are that token's market.
{
  const rows = [pool('CURVE', 'pump-fun', L, SOL, 100, 10), pool('XCURVE', 'stonkfun', X, L, 0, 500), pool('XMIG', 'raydium', L, X, 20000, 9000)].map(p => poolRow(p, L));
  const m = ownMarket(rows, { mint: L, launchPool: 'CURVE', launchpads: LAUNCHPADS });
  check('mirror: the other launch\'s curve and its pool after migration are foreign', m.foreign.has('XCURVE') && m.foreign.has('XMIG') && m.foreign.size === 2, [...m.foreign].join());
  check('mirror: launchedIn names the other launch', m.launchedIn.has(X));
  check('mirror: volume', ownVolume(9510, rows, m.foreign) === 10);
}

// 4. The curve quote remembered from an earlier run (its launch pool not in this run's rows).
{
  const rows = [pool('CPMM', 'raydium', H, L, 16291, 15009)].map(p => poolRow(p, L));
  check('remembered curve quote: the inverted pair stays its own', ownMarket(rows, { mint: L, launchPool: 'CURVE', launchpads: LAUNCHPADS, curveQuote: H }).foreign.size === 0);
  check('no curve quote known: a pool naming it as the quote is foreign', ownMarket(rows, { mint: L, launchPool: 'CURVE', launchpads: LAUNCHPADS }).foreign.has('CPMM'));
}

// 5. Its launch pool is always its own, and a pool naming it as neither side is not left out.
{
  const rows = [poolRow(pool('CURVE', 'stonkfun', X, L, 0, 0), L), poolRow({ attributes: { address: 'ODD' } }, L)];
  const m = ownMarket(rows, { mint: L, launchPool: 'CURVE', launchpads: LAUNCHPADS });
  check('launch pool never foreign; side unknown not foreign', m.foreign.size === 0);
  check('empty input', ownMarket(null, { mint: L }).foreign.size === 0 && ownVolume(5, null, new Set()) === 5);
}
check('rule text present', typeof OWN_MARKET_RULE.text === 'string' && OWN_MARKET_RULE.text.length > 100 && /own pools/.test(OWN_MARKET_RULE.page));

console.log(`${pass} of ${pass + fail} checks pass`);
if (fail) process.exit(1);
