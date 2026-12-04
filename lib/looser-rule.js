// The same data under a looser rule (docs/PLAN.md, design edit 12; atomiquest, 4 Dec). Plain ESM with no imports:
// scripts/fetch-snapshot.mjs calls it on the tokens it writes, and anyone can call it on a snapshot's tokens.
//
// Of the launches the page's "Last week" headline counts (the fair set, launched in the last window_days days before
// the snapshot; the whole window while it is shorter), how many would count as still trading under a looser rule,
// liquidity_usd of liquidity and volume_24h_usd traded in 24 hours, with liquidity as CoinGecko reports it and no
// reading on Solana, beside SHED's count under rule B (its own verdict: D null and liquidity known, as rule_check's
// still_trading and the page count it).
//
// Display only. It never decides who is still trading, a drop-off or any survival figure.
//
// Each token as the snapshot writes it (whole dollars, so a recount from the tokens gives the same counts):
//   CoinGecko's liquidity: the main pool's reserve_in_usd from tokens/multi top_pools, the figure rule B took from
//     CoinGecko until 4 Dec: r on a token with lq pool or unknown, rg on a token with lq chain (r there is SHED's
//     reading on Solana). None where tokens/multi gave no figure (cgMissing: the run knows; the snapshot's r is 0 for
//     both "reported $0" and "not reported", so the run lists those mints in coingecko_liquidity_missing), or where a
//     token with lq chain has no rg.
//   24-hour volume: v24, rule B's own figure (rules.volume_24h_from), the same for both rules.
// Not measured, so counted under neither rule (a token can have more than one reason):
//   no_volume: no v24.
//   no_coingecko_liquidity: v24 at the looser volume bar and no CoinGecko liquidity figure.
//   rule_b_liquidity_unknown: still trading by rule B's volume bar with liquidity unknown (lq unknown: judged by
//     trading alone, so rule B has no liquidity verdict for it).
// looser_not_rule_b: the launches the looser rule counts and rule B doesn't, by the first of rule B's bars they miss:
//   volume (v24 under rule B's volume bar), coingecko_liquidity (CoinGecko's own figure under rule B's liquidity bar),
//   solana_reading (CoinGecko's figure at rule B's liquidity bar or over, SHED's reading on Solana under it).
// rule_b_not_looser: the other way round (CoinGecko reports under the looser liquidity bar for a token SHED's reading
//   passes); expected 0 or close to it.
export function looserCount(tokens, { windowDays, windowStart, at, looser, ruleB, cgMissing = [] }) {
  const W = +windowDays, wk = W >= looser.window_days - 1e-6 ? looser.window_days : W, from = W - wk;
  const missing = new Set(cgMissing);
  // the page's period filter (perList in index.html): L >= window_days - days, with its 1e-9 of slack
  const inWin = tokens.filter(t => Number.isFinite(t.L) && t.L >= from - 1e-9 && t.L <= W + 1e-9);
  const cgLiq = t => (missing.has(t.m) ? NaN : t.lq === 'chain' ? (Number.isFinite(t.rg) ? t.rg : NaN) : Number.isFinite(t.r) ? t.r : NaN);
  const vol = t => (Number.isFinite(t.v24) ? t.v24 : NaN);
  const aliveB = t => t.D === null;
  const why = { no_volume: 0, no_coingecko_liquidity: 0, rule_b_liquidity_unknown: 0 };
  const gap = { volume: 0, coingecko_liquidity: 0, solana_reading: 0 };
  let n = 0, nLoose = 0, nB = 0, nNot = 0, bNotLoose = 0;
  const missingIn = [];
  for (const t of inWin) {
    const v = vol(t), l = cgLiq(t);
    if (missing.has(t.m)) missingIn.push(t.m);
    const r = [];
    if (!Number.isFinite(v)) r.push('no_volume');
    if (Number.isFinite(v) && v >= looser.volume_24h_usd && !Number.isFinite(l)) r.push('no_coingecko_liquidity');
    if (aliveB(t) && t.lq === 'unknown') r.push('rule_b_liquidity_unknown');
    if (r.length) { nNot++; for (const k of r) why[k]++; continue; }
    n++;
    const passLoose = v >= looser.volume_24h_usd && l >= looser.liquidity_usd;
    const passB = aliveB(t) && t.lq !== 'unknown';
    if (passLoose) nLoose++;
    if (passB) nB++;
    if (passB && !passLoose) bNotLoose++;
    if (passLoose && !passB) {
      if (v < ruleB.volume_24h_usd) gap.volume++;
      else if (l < ruleB.liquidity_usd) gap.coingecko_liquidity++;
      else gap.solana_reading++;
    }
  }
  // the window in clock time, ending at the reading (window_days is rounded to 0.0001 day, so these are to about 9 s)
  const iso = d => new Date(Date.parse(at) - (W - d) * 864e5).toISOString();
  return {
    window: { period: wk === looser.window_days ? `${looser.window_days}d` : 'all', days: +wk.toFixed(4), from: iso(from), to: iso(W) },
    launches: inWin.length, n, still_trading_looser: nLoose, still_trading_rule_b: nB,
    looser_not_rule_b: gap, rule_b_not_looser: bNotLoose, not_measured: nNot, not_measured_by_reason: why,
    coingecko_liquidity_missing: missingIn, at,
  };
}
