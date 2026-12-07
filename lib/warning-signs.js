// SHED's warning signs on a token still trading (design edits 4 and 6; data-analyst, 3 Dec; the sign authority from 6 Dec):
// the facts (w), the signs met (ws) and the signs that couldn't be measured (wu). Used by scripts/fetch-snapshot.mjs (the
// scene) and api/wallet.js (the token check, design edit 74), so both read the signs by one rule. Moved here verbatim from
// the script on 7 Dec; the reasons for each threshold are written beside WARN and SIGNS in scripts/fetch-snapshot.mjs.
// Plain ESM; imports only the libraries beside it.
//
// They are SHED's labels from CoinGecko data and the token's mint account on Solana, not CoinGecko fields. They never
// change who is still trading (rule B), a drop-off or any survival figure, and prove nothing on their own.

import { poolRow } from './own-market.js';
import { authoritySign } from './onchain-mint.js';

// The thresholds (the script adds its run limits to them in WARN; the snapshot writes them in warning_signs.thresholds).
export const WARN_THRESHOLDS = Object.freeze({
  vol_liq_over: 50,
  trades_min: 1000, trades_per_trader_over: 100,
  holders_under: 50, holders_min: 2, holders_max_age_hours: 24, holders_net_buyers_over: 2,
});
const WARN = WARN_THRESHOLDS;
const HOUR = 3600e3;

// A whole count CoinGecko sent as a number or a string of digits; anything else (null, '', a fraction) is NaN, never 0.
export const asCount = v => ((typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) && Number.isSafeInteger(+v) && +v >= 0 ? +v : NaN);

// CoinGecko's authority status as 'no', 'yes' or null (it doesn't say), as api/info.js reads it. The docs' examples
// show only "no" and null; every kind of value seen is counted in kinds and logged, never the value of an address.
export function authority(v, kinds) {
  const tally = k => kinds.set(k, (kinds.get(k) || 0) + 1);
  if (v === null || v === undefined) { tally('null'); return null; }
  const raw = String(v).trim(), low = raw.toLowerCase();
  if (low === 'no' || low === 'false' || low === 'none') { tally(low); return 'no'; }
  if (low === 'yes' || low === 'true') { tally(low); return 'yes'; }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(raw)) { tally('an address'); return 'yes'; }
  tally(`other: ${JSON.stringify(low.slice(0, 24).replace(/[^\x20-\x7e]/g, '?'))}`);
  return null;
}

// One row of a token's pool list (tokens/{address}/pools) as the warning signs and the log use it. Missing or
// malformed figures are NaN, never 0. side: 'base' or 'quote' when the reply names the launch token as that side of
// the pool, null when it names it as neither or names no tokens.
// other: the pool's other token (own market, lib/own-market.js); reserve: CoinGecko's reserve_in_usd for the pool.
export function listedPool(row, mint) {
  const a = row?.attributes || {}, tx = a.transactions?.h24;
  const buys = asCount(tx?.buys), sells = asCount(tx?.sells);
  const r = poolRow(row, mint);
  return {
    address: a.address, name: r.name, dex: r.dex,
    vol24: r.vol24, trades: Number.isFinite(buys) && Number.isFinite(sells) ? buys + sells : NaN,
    buyers: asCount(tx?.buyers), sellers: asCount(tx?.sellers), traders: asCount(tx?.unique_traders),
    side: r.side, other: r.other, reserve: r.reserve,
  };
}

// The 24-hour trade figures the warning signs read for a token. from 'list': the pools CoinGecko lists for the token
// (t.listed, from step 3), when that list was read this run and at least one pool gives a trade count. trades: added
// over those pools. busiest: the pool with the most 24-hour volume (then the most trades), its trades, buyers,
// sellers and traders; buyers and sellers are distinct wallets per pool and can't be added across pools. net: the
// largest buyers minus sellers of any one listed pool (recorded as nb24; the holder test reads the busiest pool), null if no pool gives both.
// from 'multi': the list failed, wasn't asked or named no pool with a trade count, so the figures are the top pool's
// from tokens/multi, as in the 3 Dec 22:05 UTC run (t.trades24, t.busiest), and there is no net figure (one pool).
export function tradeFacts(t) {
  const said = (Array.isArray(t.listed) ? t.listed : []).filter(p => Number.isFinite(p.trades) && !(t.foreign && t.foreign.has(p.address))); // never another token's market (own market)
  if (!said.length) return { from: 'multi', pools: 0, trades: t.trades24, busiest: t.busiest, net: null };
  const vol = p => (Number.isFinite(p.vol24) ? p.vol24 : -1);
  const busiest = said.reduce((a, b) => (vol(b) > vol(a) || (vol(b) === vol(a) && b.trades > a.trades) ? b : a));
  const nets = said.filter(p => Number.isFinite(p.buyers) && Number.isFinite(p.sellers)).map(p => p.buyers - p.sellers);
  return { from: 'list', pools: said.length, trades: said.reduce((n, p) => n + p.trades, 0), busiest, net: nets.length ? Math.max(...nets) : null };
}

// The facts the signs and the card use, from one info reply's attributes, the token's mint as read on Solana (m:
// lib/onchain-mint.js's result for it, or undefined) and the token's own figures. Missing or malformed fields are left
// out, never zero. Figures are rounded here, and the signs are judged on the rounded figures, so the page reproduces
// every sign from the snapshot alone.
// ma, fa, ao, tx, fee, feefix, feelp, feecv: from the mint account when the read succeeded (ao 'chain'); otherwise CoinGecko's
// mint_authority and freeze_authority (ao 'coingecko' when it said either), with no extensions. CoinGecko's two values
// are tallied in kinds either way, for the log.
export function warningFacts(t, a, now, kinds, m) {
  const w = {};
  const g = typeof a.gt_score === 'string' ? parseFloat(a.gt_score) : a.gt_score;
  if (typeof g === 'number' && Number.isFinite(g) && g >= 0 && g <= 100) w.gt = Math.round(g * 10) / 10; // for the record; no sign reads it
  const h = a.holders && typeof a.holders === 'object' ? a.holders : null;
  const hold = asCount(h?.count);
  if (Number.isFinite(hold)) {
    w.hold = hold;
    const at = typeof h.last_updated === 'string' ? Date.parse(h.last_updated) : NaN;
    if (Number.isFinite(at)) w.ha = Math.max(0, Math.round((now - at) / HOUR * 10) / 10); // hours before the snapshot time
  }
  const ma = authority(a.mint_authority, kinds.mint), fa = authority(a.freeze_authority, kinds.freeze);
  if (m && m.ok) {
    w.ma = m.ma; w.fa = m.fa; w.ao = 'chain';
    if (m.tx.length) w.tx = [...m.tx];
    if (Number.isFinite(m.fee)) w.fee = m.fee; // basis points: with the sign (fee in tx), or a fact when fixed
    if (m.fee_fixed) w.feefix = 1;             // no one can change that fee: a fact (How we count), not a sign
    if (m.fee_lp) { w.feelp = m.fee_lp; if (m.fee_curve) w.feecv = 1; } // the launchpad's own setting: a fact, not a sign
  } else {
    if (ma) w.ma = ma;
    if (fa) w.fa = fa;
    if (ma || fa) w.ao = 'coingecko';
  }
  const f = tradeFacts(t); // every pool CoinGecko lists for the token, or tokens/multi's top pool where that list wasn't read
  if (Number.isFinite(f.trades)) w.t24 = f.trades;
  if (f.busiest) {
    if (Number.isFinite(f.busiest.buyers)) w.b24 = f.busiest.buyers;
    if (Number.isFinite(f.busiest.sellers)) w.s24 = f.busiest.sellers;
    if (Number.isFinite(f.busiest.traders)) w.u24 = f.busiest.traders; // a fact for the record; no sign reads it
    if (Number.isFinite(f.trades) && f.busiest.trades !== f.trades) w.tm24 = f.busiest.trades; // only when several pools traded
  }
  if (f.from === 'list') w.np = f.pools; // pools the trades were added over; absent: tokens/multi's top pool alone
  // Another pool's buyers outnumber its sellers by more than the busiest pool's do (or the busiest gives no such figures): recorded and logged, read by no sign
  if (Number.isFinite(f.net) && !(Number.isFinite(w.b24) && Number.isFinite(w.s24) && f.net <= w.b24 - w.s24)) w.nb24 = f.net;
  const r = Math.round(t.liq), v24 = Math.round(t.v24); // as the snapshot writes r and v24
  if (t.lq !== 'unknown' && r > 0 && Number.isFinite(v24)) w.vl = Math.round(v24 / r * 10) / 10; // lq pool or chain
  return w;
}

// CoinGecko's pool figures against its holder count: true when, in the token's busiest pool, the buyers outnumber the
// sellers by more than holders_net_buyers_over times the count (b24 - s24). False when that pool doesn't give both
// (nothing to set against the count). nb24, another pool's larger figure, is recorded and logged but not read here.
export function netBuyers(w) {
  return Number.isFinite(w.b24) && Number.isFinite(w.s24) ? w.b24 - w.s24 : NaN;
}
export function holdersContradicted(w) {
  return Number.isFinite(w.hold) && netBuyers(w) > WARN.holders_net_buyers_over * w.hold;
}

// Which signs the facts meet (ws) and which can't be measured for this token (wu).
export function warningSignsOf(w) {
  const ws = [], wu = [];
  if (!Number.isFinite(w.vl)) wu.push('vol_liq'); else if (w.vl > WARN.vol_liq_over) ws.push('vol_liq');
  // few_traders: one pool's trades against that same pool's buyers and sellers (the busiest: tm24, or t24 when the
  // token's trades are all in one pool). Not measured without all three, or when CoinGecko counts trades but nobody.
  const pt = Number.isFinite(w.tm24) ? w.tm24 : w.t24, bs = w.b24 + w.s24;
  if (!Number.isFinite(pt) || !Number.isFinite(bs) || (bs === 0 && pt > 0)) wu.push('few_traders');
  else if (pt >= WARN.trades_min && pt > WARN.trades_per_trader_over * bs) ws.push('few_traders');
  // few_holders. Not measured without a count of holders_min or more made in the last holders_max_age_hours; nor
  // where a count under holders_under is contradicted by the busiest pool's own figures: at least b24 - s24 wallets
  // bought there in 24 hours without selling there, and that is over holders_net_buyers_over times the count.
  const few = w.hold < WARN.holders_under;
  if (!(w.hold >= WARN.holders_min) || !(w.ha <= WARN.holders_max_age_hours) || (few && holdersContradicted(w))) wu.push('few_holders'); else if (few) ws.push('few_holders');
  // authority (lib/onchain-mint.js, authoritySign): met, clear, or not measured (neither source said, or a fee unread)
  const au = authoritySign(w);
  if (au === 'met') ws.push('authority'); else if (au === 'unmeasured') wu.push('authority');
  return { ws, wu };
}

// Whether a tokens/info reply gave any fact of its own that a sign reads (holders, or either authority in a usable form).
// A reply with none is no check at all, whatever the read on Solana gave (as before 6 Dec): the other signs need it.
export const infoSaid = a => Number.isFinite(asCount(a?.holders?.count)) || [a?.mint_authority, a?.freeze_authority].some(v => authority(v, new Map()) !== null);
