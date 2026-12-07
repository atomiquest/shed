// A token's own market (design edit 67, atomiquest, 7 Dec): which of a token's pools are its own, and which are another
// token's market priced in it. Used by scripts/fetch-snapshot.mjs (the scene), api/wallet.js (one wallet) and
// scripts/census-recheck.mjs (its report line), so all three tell the pools apart by one rule. Plain ESM, no imports.
//
// CoinGecko names one token of each pool the base (the token priced) and the other the quote (the price unit), in the
// pool's relationships (base_token, quote_token: 'solana_<mint>'; tokens/multi with include=top_pools and
// tokens/{address}/pools both carry them). A pool where a launch is the quote token is, as a rule, another token's
// market: its trading is that token's, and its liquidity too. So SHED leaves such a pool out of the launch's main pool,
// its 24-hour volume, its liquidity (CoinGecko's figure and the read on Solana) and its candles.
//
// One exception, found on 7 Dec in the data that raised the question: a launch quoted in another token on its
// launchpad's curve (StonkFun, Bonk.fun and Raydium LaunchLab launches can be priced in STONK, HIGGSFIELD and so on, not
// SOL) moves, when the curve completes, to a pool of the same two tokens, and for such a pool CoinGecko can name the
// pair the other way round ("HIGGSFIELD / SLOP" for SLOP, launched as "SLOP / HIGGSFIELD"). Read on Solana on 7 Dec, both
// tokens still trading whose main pool named them as the quote had exactly that: a Raydium CPMM pool holding the launch
// and its curve's quote token, created by the same account as 13 of the 45 Raydium CPMM pools of LaunchLab-family
// launches read that day, all 13 pairing a launch with its curve's quote token (the pools their curves moved to). Of the
// 1,888 pools besides a launch pool that SHED had read for the 5,558 launches of that day's snapshot, the 1,864 whose two
// tokens could be read on Solana all paired the launch with SOL, a dollar token or its own curve quote: none with a
// token that launched priced in it. That pool is the launch's own market, so a pool
// pairing the launch with the token its curve was priced in (its curve quote) is its own, whichever way CoinGecko names it.
//
// And the mirror case: a pool pairing the launch with a token that launched priced in it (a launchpad pool, in the
// launch's own list, where the launch is that other token's curve quote) is the other token's market, whichever way
// CoinGecko names it: CoinGecko can name the launch the base of that token's pool after migration.
//
// What it can't see: a pool not in the rows given (the first page of CoinGecko's list, up to 20 pools, and the top
// pools), and the mirror case where the other token's launchpad pool is not among them.

export const OWN_MARKET_RULE = {
  text: 'a token is judged by its own pools: its main pool is its pool with the most liquidity among those where CoinGecko names it as the base token, and a pool where CoinGecko names it as the quote token is another token\'s market, left out of its main pool, its 24-hour volume (volume_usd.h24 less that pool\'s own volume_usd.h24), its liquidity (CoinGecko\'s figure and the read on Solana) and its candles; except a pool pairing it with the token its launchpad curve was priced in (its curve quote), which is its own market whichever way CoinGecko names it, and a pool pairing it with a token whose own launchpad pool is priced in it, which is that token\'s market whichever way CoinGecko names it. A token with no pool of its own has no market of its own: no volume, no liquidity, and not still trading',
  page: 'A token is judged by its own pools: a pool where CoinGecko prices another token in it is that token\'s market, and counts for neither its trading nor its liquidity; a pool pairing it with the token it launched priced in stays its own, even where GeckoTerminal lists that pair the other way round.',
};

const id = v => (typeof v === 'string' && v ? v.replace(/^solana_/, '') : null);

// One CoinGecko pool object (JSON:API: { attributes, relationships }) as the rule reads it, for the token `mint`:
// { address, side: 'base' | 'quote' | null (names it as neither, or names no tokens), other: the other token's mint or
// null, dex, name, reserve, vol24 } (NaN where a figure is missing). Never throws.
export function poolRow(p, mint) {
  const a = p?.attributes || {}, rel = p?.relationships || {};
  const b = id(rel.base_token?.data?.id), q = id(rel.quote_token?.data?.id);
  const side = b && b === mint ? 'base' : q && q === mint ? 'quote' : null;
  return {
    address: typeof a.address === 'string' ? a.address : null,
    side, other: side === 'base' ? q : side === 'quote' ? b : null,
    dex: typeof rel.dex?.data?.id === 'string' ? rel.dex.data.id : '',
    name: typeof a.name === 'string' ? a.name : '',
    reserve: parseFloat(a.reserve_in_usd), vol24: parseFloat(a.volume_usd?.h24),
  };
}

// The token's own market from the rows known for it (poolRow's shape; any order, an address may repeat):
//   mint        the token
//   launchPool  its launch pool where known (its curve; null in the wallet when unknown)
//   launchpads  the launchpads' dex ids (a pool on one of them is a launchpad pool, a curve)
//   curveQuote  its curve quote remembered from an earlier run, used when the rows don't give one
// Returns { curveQuote, foreign: Set of pool addresses that are another token's market, inverted: Set of its own pools
// where CoinGecko names it as the quote (its curve quote's pair), launchedIn: Set of tokens that launched priced in it }.
export function ownMarket(rows, { mint, launchPool = null, launchpads = [], curveQuote = null } = {}) {
  const rs = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r.address === 'string' && r.address);
  const lp = new Set(launchpads);
  // its curve quote: the quote of its launch pool where CoinGecko names it as that pool's base; else of any launchpad
  // pool naming it as the base (its own curve); else the one remembered
  const mine = rs.find(r => r.address === launchPool && r.side === 'base' && r.other) || rs.find(r => lp.has(r.dex) && r.side === 'base' && r.other);
  const cq = mine?.other || (typeof curveQuote === 'string' && curveQuote ? curveQuote : null);
  // tokens that launched priced in it: a launchpad pool naming it as the quote (never its own launch pool)
  const launchedIn = new Set(rs.filter(r => lp.has(r.dex) && r.side === 'quote' && r.other && r.other !== cq && r.address !== launchPool).map(r => r.other));
  const foreign = new Set(), inverted = new Set();
  for (const r of rs) {
    if (r.address === launchPool) continue; // its launch pool is its own by how SHED found it (the launch is its base)
    if (r.other && r.other === cq) { if (r.side === 'quote') inverted.add(r.address); continue; }
    if ((r.other && launchedIn.has(r.other)) || r.side === 'quote') foreign.add(r.address);
  }
  for (const a of foreign) inverted.delete(a);
  return { curveQuote: cq, foreign, inverted, launchedIn };
}

// The 24-hour volume of its own pools: the token's volume_usd.h24 (CoinGecko adds every pool the token is in, both
// sides; seen on 7 Dec: SLOP's $14,604 against its HIGGSFIELD pool's $15,009 and $0 in the rest) less each foreign
// pool's own volume_usd.h24, at least 0. NaN when the token's figure is missing; a foreign pool without a figure counts 0.
export function ownVolume(tokenVol24, rows, foreign) {
  if (!Number.isFinite(tokenVol24)) return NaN;
  const seen = new Set(); let off = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !foreign.has(r.address) || seen.has(r.address)) continue;
    seen.add(r.address); if (Number.isFinite(r.vol24) && r.vol24 > 0) off += r.vol24;
  }
  return Math.max(0, tokenVol24 - off);
}
