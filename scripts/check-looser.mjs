#!/usr/bin/env node
// Recount of the snapshot's looser-rule block (docs/PLAN.md, design edit 12), for the qa-tester and the data-analyst.
// Written apart from lib/looser-rule.js on purpose: it counts again from the tokens alone and compares.
//
//   node scripts/check-looser.mjs [data/snapshot.json]
//
// No API call, no key. Exit code 1 if a count differs. On a snapshot without the block (from before the change) it
// prints the counts it would hold, with one gap said: such a snapshot can't tell a CoinGecko liquidity figure of $0 from
// none at all (r is 0 for both), so those tokens count as measured at $0 there.
import { readFileSync } from 'node:fs';
import { readSnapshotFile } from '../lib/snapshot-format.js';

const file = process.argv[2] || 'data/snapshot.json';
const s = readSnapshotFile(file, f => readFileSync(f, 'utf8'), { cards: 'skip' });
const x = s.looser;
if (x && x.error) { console.log(`${file}: the looser block holds an error (${x.error}); the page leaves its line out.`); process.exit(0); }

const LIQ = x ? x.rule.liquidity_usd : 1000, VOL = x ? x.rule.volume_24h_usd : 100, DAYS = x ? x.window.days : Math.min(7, s.window_days);
const BL = s.rules.alive_reserve_usd, BV = s.rules.volume_24h_usd;
const none = new Set(x ? x.coingecko_liquidity_missing : []);
const W = s.window_days, cut = W - DAYS;

const c = { launches: 0, n: 0, looser: 0, ruleB: 0, notMeasured: 0, noVol: 0, noCg: 0, unk: 0, onlyLooser: { volume: 0, coingecko_liquidity: 0, solana_reading: 0 }, onlyB: 0, factsB: 0 };
for (const t of s.tokens) {
  if (!(t.L >= cut - 1e-9 && t.L <= W + 1e-9)) continue;
  c.launches++;
  const hasV = typeof t.v24 === 'number' && Number.isFinite(t.v24);
  let cg = null; // CoinGecko's figure for the main pool, as written on the token
  if (!none.has(t.m)) { if (t.lq === 'chain') { if (typeof t.rg === 'number') cg = t.rg; } else if (typeof t.r === 'number') cg = t.r; }
  const trading = t.D === null;
  const flags = [!hasV, hasV && t.v24 >= VOL && cg === null, trading && t.lq === 'unknown'];
  if (flags.some(Boolean)) { c.notMeasured++; c.noVol += flags[0]; c.noCg += flags[1]; c.unk += flags[2]; continue; }
  c.n++;
  const L = t.v24 >= VOL && cg >= LIQ, B = trading && t.lq !== 'unknown';
  c.looser += L; c.ruleB += B; c.onlyB += B && !L;
  if (L && !B) c.onlyLooser[t.v24 < BV ? 'volume' : cg < BL ? 'coingecko_liquidity' : 'solana_reading']++;
  // rule B again from the facts written (r is rule B's liquidity), to see the verdict agrees with them
  c.factsB += t.lq !== 'unknown' && t.v24 >= BV && t.r >= BL;
}

console.log(`${file} (${s.generated_at}): launches made in the last ${DAYS} days of the window: ${c.launches}; judged both ways ${c.n}; not measured ${c.notMeasured} (no v24 ${c.noVol}, no CoinGecko liquidity ${c.noCg}, trading with liquidity unknown ${c.unk})`);
console.log(`  looser rule ($${LIQ} liquidity as CoinGecko reports it, $${VOL} in 24 hours): ${c.looser} still trading`);
console.log(`  rule B ($${BL} liquidity read on Solana, $${BV} in 24 hours): ${c.ruleB} still trading (from the facts written on the tokens: ${c.factsB})`);
console.log(`  only the looser rule: ${JSON.stringify(c.onlyLooser)}; only rule B: ${c.onlyB}`);
let bad = c.factsB !== c.ruleB ? [`rule B verdict ${c.ruleB} vs facts ${c.factsB}`] : [];
if (!x) {
  console.log(`  ${file} has no looser block (made before the change), so there is nothing to compare; a $0 CoinGecko figure and none at all can't be told apart here.`);
} else {
  const want = { launches: c.launches, n: c.n, still_trading_looser: c.looser, still_trading_rule_b: c.ruleB, not_measured: c.notMeasured,
    'not_measured_by_reason.no_volume': c.noVol, 'not_measured_by_reason.no_coingecko_liquidity': c.noCg, 'not_measured_by_reason.rule_b_liquidity_unknown': c.unk,
    'looser_not_rule_b.volume': c.onlyLooser.volume, 'looser_not_rule_b.coingecko_liquidity': c.onlyLooser.coingecko_liquidity, 'looser_not_rule_b.solana_reading': c.onlyLooser.solana_reading, rule_b_not_looser: c.onlyB };
  const got = k => k.split('.').reduce((o, p) => (o == null ? o : o[p]), x);
  bad = bad.concat(Object.entries(want).filter(([k, v]) => got(k) !== v).map(([k, v]) => `${k}: snapshot ${got(k)}, recount ${v}`));
  console.log(`  snapshot block (read at ${x.at}): ${x.still_trading_looser} looser, ${x.still_trading_rule_b} rule B, n ${x.n}, not measured ${x.not_measured}`);
}
console.log(bad.length ? `MISMATCH: ${bad.join('; ')}` : 'Recount matches.');
process.exit(bad.length ? 1 : 0);
