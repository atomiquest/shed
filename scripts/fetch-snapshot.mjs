#!/usr/bin/env node
// Builds data/snapshot.json for SHED from the CoinGecko API (Analyst plan or above).
//
// SHED shows only launches it can judge fairly (docs/PLAN.md, atomiquest's decisions after the dead-pool test).
// CoinGecko's launch listings start dropping dead pools when launches are about 7 days old, and a dead launch can't
// be found afterwards, so every launch in the snapshot was sampled while its pool was still listed and is followed
// on every run from then on (data/registry.json, written only by this script):
//   f: 1  followed from birth: first sampled within FROM_BIRTH_HOURS of launch (the regular runs, four times a day)
//   f: 2  backfilled: first sampled later, but under BACKFILL_DAYS old (the launches from the days before SHED
//         started following, and any hours a missed run left for the next one)
// Each run samples every full UTC hour of launches in the last BACKFILL_DAYS that the registry has not sampled yet:
// per launchpad, PER_HOUR launches at seeded random times in that hour (RT, sampleHour; from 3 Dec). PER_HOUR is 6
// from 4 Dec and was 2 before (RATE: the hours sampled at 2 that are still in reach get up to 6, once).
//
//   node scripts/fetch-snapshot.mjs                 full run: about 20 calls per hour sampled (1 to 7 per launchpad; about
//                                                   10 at 2 an hour), 1 per 30 launches followed, and 1 per launch
//                                                   whose history is fetched (quiet dropped-off tokens are reused
//                                                   from a previous snapshot under 20 hours old with the same rules;
//                                                   REUSE_AUDIT fetches a slice of them anyway): re-estimated from the
//                                                   first run at 6 an hour (4 Dec 14:39: 24 launches an hour, 2.63
//                                                   calls per history) at about 1,500 to 1,700 calls a run 6 hours
//                                                   apart with 4,000 to 5,000 launches, 1,700 to 1,900 with 10,000,
//                                                   about 500 more 12 hours apart (517 to 706 a run at 2 an hour with
//                                                   1,600); every launch's history when the last snapshot is over 20
//                                                   hours old, and every
//                                                   launch's history on the first run after a rule change; plus 1
//                                                   call per fetched launch for its list of pools, and 1 per pool
//                                                   of each fetched launch that has more than one pool (POOLS:
//                                                   about 2 for a launch that left its launch pool); plus 1
//                                                   call per token still trading for its warning signs (WARN; about
//                                                   20 to 50 a run, never more than WARN.max_calls), and one
//                                                   getMultipleAccounts call per 100 of them for their mint
//                                                   accounts on Solana (MINT_READ)
//                                                   plus, for every token at the volume bar (158 in the 4 Dec 14:39
//                                                   snapshot), its pools read on Solana: about 10 RPC calls for
//                                                   those 158 with the curve readers of 4 Dec (getMultipleAccounts,
//                                                   100 accounts a call) and 1 CoinGecko call for the quote tokens'
//                                                   prices; plus, for every launch reaching a mark (step 3c, MARK:
//                                                   about 12 a day reach the 24-hour mark having lasted a day by
//                                                   trading), about 5 RPC calls (trial of 4 Dec: 196 signature pages,
//                                                   165 transactions and up to 43 block lookups for 81 launches) and 1
//                                                   CoinGecko OHLCV call per quote token a run (about 1 to 20); the
//                                                   first run reads every launch already past its mark, at most
//                                                   MARK.max_launches, MARK.max_calls and MARK.max_seconds a run
//   node scripts/fetch-snapshot.mjs --limit 40      quick test run: at most 40 launches, registry not written
//   node scripts/fetch-snapshot.mjs --rejudge data/snapshot.json --out /tmp/x.json --quote-prices prices.json [--marks --mark-prices ohlcv.json]
//                                                   offline check of a rule change, no CoinGecko call and no key: judges
//                                                   an existing snapshot again under the liquidity rule in this file,
//                                                   through the same functions a run uses (rejudge(), at the end).
//                                                   Never writes into data/.
//   node scripts/fetch-snapshot.mjs --reformat data/snapshot.json --out /tmp/x.json
//                                                   offline, no call: writes an existing snapshot (either form) again in
//                                                   the form a run writes (writeSnapshot), nothing judged or changed
//
// The snapshot is written in the slim form of lib/snapshot-format.js (4 Dec: by field, and each token's main pool and
// logo in data/snapshot-cards/, 16 parts by mint, one loaded by the page when a card opens); every reader goes through
// that file, which reads the plain form of earlier snapshots as it is. Nothing is rounded: the form gives back the plain
// snapshot exactly (checked on every write; the plain form is written if it ever doesn't).
// Options: --per-hour 6  --backfill-days 6  --limit 0  --out data/snapshot.json  --registry data/registry.json
//          --rate-calls 6000 (tests: the most megafilter calls the one-off re-sample at the new rate may make in a run)
//          --coverage (force the one-off coverage check)  --coverage-out data/coverage.json
//          --deadpool (force the one-off dead-pool test)  --deadpool-out data/deadpool-test.json
// The API key comes from COINGECKO_API_KEY in the environment or in .env. It is never written to the snapshot.
// The Solana RPC endpoint comes from SOLANA_RPC_URL (environment or .env); empty means the public mainnet endpoint.
// It can hold a key: it is never logged or written, and no error message carries it (lib/onchain-liquidity.js).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { readLiquidity, judgeLiquidity, parseTokenPrices, ONCHAIN_RULE, TOKEN_PRICE_MAX } from '../lib/onchain-liquidity.js';
import { readMarks, priceFromOhlcv, priceFromChart, PRICE_UNAVAILABLE, MARK_RULE } from '../lib/onchain-marks.js';
import { packSnapshot, readSnapshotFile, cardsPathFor } from '../lib/snapshot-format.js';
import { looserCount } from '../lib/looser-rule.js';
import { readMints, authoritySign, MINT_RULE, MINTS_PER_CALL } from '../lib/onchain-mint.js';
import { LAUNCHPAD_FEE_ACCOUNTS } from '../lib/launchpad-accounts.js';
import { poolRow, ownMarket, ownVolume, OWN_MARKET_RULE } from '../lib/own-market.js';
// the launchpads whose own accounts hold a fee setting after the curve (a curve address alone names no launchpad)
const LAUNCHPADS_WITH_FEE_ACCOUNTS = [...new Set(LAUNCHPAD_FEE_ACCOUNTS.filter(e => !e.curve).map(e => e.lp))].sort();

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
const LIMIT = +(args.limit ?? 0);             // stop after this many launches (0 = no limit); a test run, registry not written
const OUT = args.out ?? 'data/snapshot.json';
const REGISTRY = args.registry ?? 'data/registry.json'; // every launch SHED follows; grows every run, never edited by hand
const PER_HOUR = +(args['per-hour'] ?? args['fresh-per-hour'] ?? 6); // launches per launchpad per UTC hour of launches (2 until 4 Dec: RATE)
const BACKFILL_DAYS = +(args['backfill-days'] ?? 6);  // oldest launches sampled: listings start thinning at about 7 days
const FROM_BIRTH_HOURS = 24;                           // first sampled within this many hours of launch: f: 1, else f: 2
const REJUDGE = args.rejudge && args.rejudge !== 'true' ? args.rejudge : null; // offline: judge this snapshot again (rejudge())
const REFORMAT = args.reformat && args.reformat !== 'true' ? args.reformat : null; // offline: write this snapshot again (reformat())
// a snapshot file in either form (lib/snapshot-format.js); cards 'skip' leaves out p and img, which only the cards file holds
const readSnapshot = (file, cards = 'need') => readSnapshotFile(file, f => readFileSync(f, 'utf8'), { cards });

// "Still trading", rule B (atomiquest, 2 Dec): the main pool holds at least alive_reserve_usd of liquidity, and at least
// volume_24h_usd of the token traded, across all its pools, in the last 24 hours.
// Its own pools only (design edit 67, atomiquest, 7 Dec; RULES.own_market, lib/own-market.js): a pool where CoinGecko
// names the launch as the quote token is another token's market and counts for nothing here (main pool, volume,
// liquidity, candles), unless it pairs the launch with the token its curve was priced in; and a pool pairing it with a
// token that launched priced in it is that token's market. Every followed launch has a pool of its own, its launch pool.
// Liquidity (decision 3, 2 Dec): the main pool's reserve_in_usd (its pool with the most liquidity now). The token's
// total_reserve_in_usd was tried and is not liquidity: CoinGecko defines it as the token's own side of its pools only,
// and it was under the main pool for 597 of 1,178 tokens in the 2 Dec 15:28 run (logged only now).
// Under liquidity_unknown_below_usd (atomiquest, 4 Dec; docs/PLAN.md item 0b): CoinGecko reports about $0 for most of
// the pools a Meteora DBC launch moves to. From 2 to 4 Dec SHED took such a figure as "not a measurement" and judged
// the token by the trading bar alone ("trading, liquidity unknown"). Read on Solana on 4 Dec (05:38 to 06:33 UTC, eight
// reads), the 24 tokens shown that way at 04:59 UTC held $0.00 to $9.25 in their largest pool (median $2.71), none
// changed between reads, and each had been under the bar since at most 42 minutes after launch: CoinGecko's near-zero
// figure was right. So for a token CoinGecko reports under liquidity_unknown_below_usd (or not at all), SHED now reads
// the pools on Solana itself (lib/onchain-liquidity.js, ONCHAIN_RULE: twice the quote side of the largest pool that
// could be read; a DBC curve's quote reserve once) and that reading is rule B's liquidity (lq chain). Only tokens at the
// volume bar are read (step 3b): liquidity decides nothing for a token under it, which has dropped off whatever its
// pools hold. "Unknown" is left for a read that failed (lqw says why) on a token SHED has never read under the bar:
// judged by the trading bar alone and labelled so. A failed read after a reading under the bar keeps that reading
// (RULES.liquidity_remembered). Never a pass on liquidity from a figure SHED doesn't have.
// Every token at the volume bar (atomiquest's answers 2 and 3, 4 Dec 13:45): CoinGecko's figure of
// liquidity_unknown_below_usd or more can be wrong too, and always on the high side where SHED has measured it: on
// 4 Dec it stood at $15,813 to $137,327 for six emptied PumpSwap pools, and on a curve it counts the unsold tokens (two
// Meteora DBC curves CoinGecko put at $1,970 and $1,977 at 14:34 UTC had a quote reserve of 0 SOL within the hour, the
// whole supply back on the curve; their quote vaults held 0.03 and 0.06 SOL, which the curve does not count as its
// reserve). So step 3b now
// reads every fetched token at the volume bar, whatever CoinGecko reports, and a reading that succeeds is rule B's
// liquidity. What stands when the read fails is RULES.liquidity_precedence (judgeLiquidity in the module): a reading
// SHED remembers under the bar; else, if a launchpad curve went unread for want of a quote price, "liquidity unknown"
// (RULES.liquidity_unpriced_curve; atomiquest, 4 Dec, 21:28); else CoinGecko's figure where it is under the bar (it
// can fail a token, never pass it); else "liquidity unknown". A curve's reserve is counted once (answer 3: as built,
// ONCHAIN_RULE.curve_factor).
// The Pump.fun and Raydium LaunchLab curves are read too (answer 4, 4 Dec): until then a token whose main pool was
// still on one of them passed on CoinGecko's figure, which on a curve counts the unsold tokens; now its curve's quote
// reserve is read like any other pool, and no token passes on CoinGecko's figure.
// Liquidity at the marks (atomiquest's answer 1, 4 Dec; step 3c, MARK, lib/onchain-marks.js): every launch that lasted
// a day by trading has its pools read on Solana as they were at its 24-hour mark (launch + 24 hours), and at its 7-day
// and 30-day marks when it lasts that long. A launch under alive_reserve_usd at a mark did not last to it, and its
// drop-off is dated from the chain (RULES.drop_off_chain): the earliest of the trading date, the first run that read it
// under the bar (liq.under) and the time from which its pools held under the bar before the mark (m1.seen).
// Before that (2 to 4 Dec) no drop-off was dated from the chain and day one judged by trading alone.
// That 24-hour figure is the token's volume_usd.h24 from tokens/multi: it covers exactly 24 hours, it is
// the figure the token card prints as "traded in the last 24 hours", and the wallet lookup uses the same one. Where
// it is missing, or the run's check below finds it undercounting the candles, the 4-hour candles that started in
// the last 24 hours are summed instead (20 to 24 hours of trading); snapshot.v24_source says which.
// It must also be backed by candles (2 Dec 23:01 run: 14 of 43 tokens trading on volume_usd.h24, all Meteora DBC
// with liquidity unknown, had under $5,000 in all their 4-hour candles, one $1,787,216 against $1). A token whose
// volume_usd.h24 is at the bar but more than h24_max_over_candles times its candles of the last 28 hours (which
// hold all of the last 24) has its other pools' candles read and added, since the token chart reads only its most
// liquid pool; if volume_usd.h24 is still over that, the candles are believed instead (step 3, run.h24_high).
// The candles (history_from; POOLS, step 3): the token chart, which CoinGecko reads from the token's "most liquid"
// pool, plus every other pool the launch is known to have, read by pool address on every fetch. Until 3 Dec the other
// pools were read only while volume_usd.h24 was high against the chart, so a launch whose trading sat in a pool the
// chart didn't read lost that trading once it was a day old (docs/PLAN.md, design edit 6: 8 of the 20 Meteora DBC
// launches with two pools that a run had counted as still trading were "Never really traded" afterwards).
// Which pools a launch has: tokens/multi lists one pool per token, its top pool (CoinGecko docs: "the top most liquid
// pool per token"; data/coverage.json: exactly one for 26 of 26), so the launch pool and that pool were all the first
// run of 3 Dec, 21:26 UTC, could read. 21 of its 255 two-pool launches had a chart that was neither, one launch lost a
// peak of $180,836 its chart had shown at 18:49, and 5 of the 8 launches above stayed "Never really traded": the pool
// CoinGecko named as their main pool while they traded (2 Dec 23:36 snapshot) is neither their launch pool nor the
// pool it names now. So each fetched launch's pools are now listed (tokens/{address}/pools, up to 20 a page, the
// endpoint api/wallet.js reads) and every pool listed is read by address and remembered. Not known until a real run:
// whether that list still names a pool that stopped trading days ago (it has an include_inactive_source flag, not
// sent here); the log line "Pool lists" counts the pools it named that SHED didn't know.
// Dropped off (D): the end of the last 4-hour candle at which the 24 hours of candles ending there (that candle
// and the five before it) held volume_24h_usd. After it the trailing 24 hours never reached the bar again, as far
// as the candles show. One hour after launch if they never did. Liquidity is known only now, so it decides who is
// still trading, not when past drop-offs happened: a token that fails only on liquidity drops off at the snapshot.
// Never before the last run that counted the launch as still trading (alive in the registry): the candles date a
// drop-off up to 4 hours early, and a history can still lose a pool CoinGecko stops serving.
// The strings are part of RULES so a change of wording or method also forces a fresh run (loadPrevious).
const RULES = {
  alive_reserve_usd: 5000,
  volume_24h_usd: 5000,
  // design edit 67 (atomiquest, 7 Dec; lib/own-market.js): a history key, so the first run with it reads every history again
  own_market: OWN_MARKET_RULE.text,
  liquidity_from: 'lq on each token. chain: SHED\'s own reading on Solana (liquidity_onchain), made for every token at volume_24h_usd whatever CoinGecko reports; rg on such a token is CoinGecko\'s figure for the main pool, kept beside it and not used by the rule. pool: the main pool reserve_in_usd from CoinGecko (tokens/multi top_pools: the token\'s pool of its own with the most liquidity now, own_market), of liquidity_unknown_below_usd or more: on a token under volume_24h_usd, which is not read; on a token at volume_24h_usd only when the read failed and liquidity_precedence lets the figure stand (lqw says why the read failed). unknown: neither (liquidity_unknown)',
  liquidity_unknown_below_usd: 10,
  liquidity_onchain: `${ONCHAIN_RULE.text}; read on every run for each token whose 24-hour volume is at volume_24h_usd, whatever CoinGecko reports for it (a token under volume_24h_usd has dropped off whatever its pools hold, so it is not read); the reading is rule B's liquidity: under alive_reserve_usd it is a measurement and the token fails`,
  liquidity_onchain_scope: 'volume_24h_usd',
  liquidity_precedence: ONCHAIN_RULE.precedence,
  liquidity_unpriced_curve: ONCHAIN_RULE.unpriced_curve,
  liquidity_onchain_pool_factor: ONCHAIN_RULE.pool_factor,
  liquidity_onchain_curve_factor: ONCHAIN_RULE.curve_factor,
  liquidity_onchain_programs: ONCHAIN_RULE.programs,
  liquidity_onchain_curves: ONCHAIN_RULE.curves,
  liquidity_unknown: 'lq unknown: SHED has no reading and no CoinGecko figure the rule may use. On a token under volume_24h_usd (not read: it has dropped off whatever its pools hold) CoinGecko reports under liquidity_unknown_below_usd or nothing. On a token at volume_24h_usd the read on Solana failed (lqw says why), no earlier read stands (liquidity_remembered), and either a launchpad curve of it went unread for want of a quote price (liquidity_unpriced_curve: CoinGecko\'s figure is not used, whatever it is) or CoinGecko reports under liquidity_unknown_below_usd or alive_reserve_usd or more, which is not a pass without a reading (r is then CoinGecko\'s figure, not used): it is judged by volume_24h_usd alone and shown as trading, liquidity unknown',
  liquidity_remembered: 'a token whose read fails this run, and whose last successful read (liq in data/registry.json) was under alive_reserve_usd, keeps that reading (lq chain, lqm = when it was read, lqw = why this run\'s read failed) and stays dropped off: while CoinGecko reports under alive_reserve_usd for its main pool, and also when CoinGecko reports alive_reserve_usd or more for a pool that reading covered: the pool it was made on (liq.pool) or CoinGecko\'s main pool at the time where the reading found it smaller or a closed curve (liq.main). SHED measured that pool; CoinGecko\'s figure for an emptied pool can stay high. Where CoinGecko reports alive_reserve_usd or more for a pool the reading did not cover, the old reading says nothing about that pool and the token is liquidity unknown. A remembered reading at alive_reserve_usd or over is never carried',
  volume_24h_from: 'tokens/multi volume_usd.h24 (token, all pools) less the volume_usd.h24 of each pool that is another token\'s market (own_market); the 4-hour candles that started in the last 24 hours where it is missing, fails the run check (v24_source), or is not backed by the candles (h24_max_over_candles)',
  h24_max_over_candles: 1.5,
  h24_backed: 'volume_usd.h24 at volume_24h_usd or more is believed only up to h24_max_over_candles times the 4-hour candles of the last 28 hours (history_from), after up to 3 more of its top pools are read where they were not yet; otherwise the candles are used',
  history_from: 'never a pool that is another token\'s market (own_market): a launch with one known is read from its own pools by address alone, without the token chart; otherwise the token chart (CoinGecko reads the token\'s most liquid pool) plus, for a launch with more than one pool, the candles of each pool read by its address unless they are the chart\'s own: its launch pool, the pools read on earlier runs (pools in data/registry.json), its main pool and every pool CoinGecko lists for the token (tokens/{address}/pools, first page); a pool once read is read on every later fetch',
  drop_off: 'end of the last 4-hour candle at which the 24 hours of candles ending there held volume_24h_usd; one hour after launch if they never did; the snapshot time if only liquidity fails; never before the last run that counted the launch as still trading (alive in data/registry.json)',
  drop_off_liquidity: 'liquidity is read now for every token at volume_24h_usd (liquidity_onchain) and at each launch\'s marks (liquidity_at_mark): a launch that lasted liquidity_at_mark_days[i] days by trading is read on Solana as it was at launch + that many days, and fails that mark under alive_reserve_usd. The drop-off is then dated from the chain (drop_off_chain), so day-one, week-one and 30-day figures test liquidity at the 24-hour, 7-day and 30-day marks as well as trading. A launch that fails a mark did not last to it, even if it trades again later (m1, m7, m30 on each token: 1 passed, 0 failed, -1 could not be checked (no verdict after liquidity_at_mark_tries reads); none: not read yet, still being tried, or not needed)',
  // Atomiquest's answer 1, 4 Dec (MARK, step 3c). Not history keys: the history cache holds drop-offs from candles,
  // and drop_off_chain is applied again to every reused drop-off on every run (reuse in step 3).
  liquidity_at_mark: `${MARK_RULE.text}. Read once the launch has lasted to the mark by trading (drop_off), liquidity_at_mark_settle_minutes after it, and only after the mark before it passed or could not be checked; a read with no verdict is tried on liquidity_at_mark_tries runs, then the launch could not be checked at that mark (-1; it is counted as lasting, as it was before this rule, and rule_check gives each figure with these counted as failed too). A run whose RPC fails is not a try: the launch stays pending and is read on a later run. Exact: ${MARK_RULE.exact.join('; ')}. Upper bound (the vault also holds fees, so a figure there can only be high; it can fail a launch, and a figure at the bar passes as before): ${MARK_RULE.upper.join('; ')}. Not decoded (could not be checked when such a pool had a transaction before the mark): ${MARK_RULE.not_decoded.join(', ')}`,
  liquidity_at_mark_days: [1, 7, 30],
  liquidity_at_mark_settle_minutes: 10,
  liquidity_at_mark_tries: 3,
  drop_off_chain: 'the drop-off of a launch that is not still trading is the earliest of: its date from trading (drop_off); the first run that read it on Solana under alive_reserve_usd (liq.under in data/registry.json; not when a later run counted it as still trading); and, for a mark it failed, the time of the latest transaction before the mark that set any of its pools\' balances (seen: from then to the mark its pools held under the bar), unless a run counted it as still trading on a reading from Solana after that mark (ac in data/registry.json). Never before launch. A drop-off dated from the chain can be before the last run that counted the launch as still trading on CoinGecko\'s figure (alive in data/registry.json). Dt on a token: its drop-off from trading alone (drop_off), where the chain dated it earlier; the page\'s wallet comparison uses it, as a wallet\'s tokens are judged by trading alone',
};
// RULES keys that only say where liquidity comes from. A dropped-off token is reused from the previous snapshot only
// when both runs' v24 together are under volume_24h_usd (canReuse), and what is reused is its drop-off from candles,
// loosening, cause, peak and series: a liquidity cause needs v24 at the bar, so it is never reused, and nothing reused
// depends on these keys. A change to them alone therefore keeps the history cache (4 Dec: the on-chain reading, then
// its reach to every token at the volume bar: those are never reused, so reading them changes no reused result).
// drop_off itself is unchanged since 3 Dec and still compared. liquidity_onchain_reader_pending is gone from RULES
// (the curve readers, 4 Dec) but stays listed, so a previous snapshot that still carries it is reused all the same.
// The keys of the marks (answer 1) are listed too: the previous run applied drop_off_chain to every drop-off it wrote,
// and each reused drop-off goes through it again (adjustDeath, step 3); a reused launch whose drop-off a newer reading
// moves is fetched again (refetch), so its peak, series and pale phase come from its candles up to the new date.
// liquidity_unpriced_curve (atomiquest, 4 Dec, 21:28) only decides tokens at the volume bar, which are never reused.
const RULES_NOT_HISTORY = ['liquidity_from', 'liquidity_onchain', 'liquidity_onchain_scope', 'liquidity_precedence', 'liquidity_onchain_reader_pending', 'liquidity_onchain_pool_factor', 'liquidity_onchain_curve_factor', 'liquidity_onchain_programs', 'liquidity_onchain_curves', 'liquidity_unknown', 'liquidity_remembered', 'drop_off_liquidity', 'liquidity_unpriced_curve',
  'liquidity_at_mark', 'liquidity_at_mark_days', 'liquidity_at_mark_settle_minutes', 'liquidity_at_mark_tries', 'drop_off_chain'];
const historyRules = r => JSON.stringify(Object.fromEntries(Object.entries(r || {}).filter(([k]) => !RULES_NOT_HISTORY.includes(k))));
// The read on Solana (step 3b). max_tokens: most tokens read in one run, the ones with most volume first (the rest are
// judged as a failed read, lqw "not read: over the run limit"); max_seconds: the step's time limit; call_ms: one RPC
// call's timeout (one retry, in the module). max_pools: most pools read for one token, a page of CoinGecko's pool
// list (a token with more known pools has a pool unread, so no figure under the bar is given for it).
const ONCHAIN = { max_tokens: 300, max_pools: 20, max_seconds: 120, call_ms: 10000, pause_public_ms: 450, pause_ms: 50 };
// The mint accounts read on Solana for the warning sign `authority` (lib/onchain-mint.js; data-analyst, 6 Dec): one
// batched read of every token still trading, MINTS_PER_CALL (100) a call, before the info calls. max_mints: most mints
// read in a run (the rest keep CoinGecko's fields, as a failed read does); max_seconds: the read's time limit; call_ms:
// one call's timeout (one retry in the module); pauses as ONCHAIN. About 1 call a run (the scene has had 5 to 50 tokens
// still trading), at most 10, plus one getEpochInfo when a fee's epoch decides it, and two more (the launch pools, then
// their platform configs) when a fee is held by Raydium LaunchLab's program on the curve (lib/launchpad-accounts.js).
const MINT_READ = { max_mints: 1000, max_seconds: 60, call_ms: 10000, pause_public_ms: 450, pause_ms: 50 };
// The read at the marks (step 3c; RULES.liquidity_at_mark). Per run: at most max_launches launches, oldest marks first
// (one mark per launch per run; the rest wait for the next run), max_calls RPC calls and max_seconds, so a slow RPC
// can't stall the run; a launch is started only with max_per_launch calls left. call_ms: one call's timeout (two
// retries in the module). pause_ms after each call on SOLANA_RPC_URL (about 8 a second, under Helius's free 10),
// pause_public_ms on the public endpoint. price_calls: CoinGecko calls for quote prices in a run (markPrice: about one
// per quote token, cached for the run; past the cap a launch waits, not counted as a try); price_gap_hours: the newest
// hourly price before the mark must be within this many hours of it, otherwise no price and no verdict. price_pools:
// top pools of a quote token tried when the token's own OHLCV has no candle at the mark, each holding at least
// price_pool_min_usd now. price_version: raised when the price source is fixed, so a launch whose tries ran out only for
// want of a price is read again with fresh tries (reopened; 2: 4 Dec, SOL from /coins/solana/market_chart/range after
// the token OHLCV of wSOL's most liquid pool reached back only a day). stop_after_rpc_failures: launches in a row whose
// read failed on the RPC itself before the step stops (those are not counted as a try).
// Measured on the trial of 4 Dec (82 launches, public RPC): 5 calls a launch (196 signature pages, 165 transactions, up
// to 43 calls to find a block at a mark), 303 seconds at a pause of 350 ms.
const MARK = { days: RULES.liquidity_at_mark_days, settle_minutes: RULES.liquidity_at_mark_settle_minutes, tries: RULES.liquidity_at_mark_tries,
  max_launches: 150, max_calls: 2500, max_seconds: 900, max_per_launch: 60, call_ms: 15000, pause_ms: 110, pause_public_ms: 350,
  price_calls: 60, price_gap_hours: 6, price_pools: 3, price_pool_min_usd: 10000, price_version: 2, stop_after_rpc_failures: 5 };
// snapshot.source: where every figure comes from.
const SOURCE = 'CoinGecko API (onchain megafilter for launches; tokens multi for main pool, liquidity, image and 24-hour volume; token OHLCV, the token\'s pool list, and pool OHLCV for launches with more than one pool; tokens info for warning signs (holders; mint and freeze authority only where the read on Solana failed); onchain simple token price for the quote tokens of pools read on Solana; token OHLCV by the hour for those quote tokens\' prices at a launch\'s marks). Solana RPC (getMultipleAccounts): pool reserves read by SHED for every token at rules.volume_24h_usd (lq chain; rules.liquidity_onchain, rules.liquidity_precedence). Solana RPC (getMultipleAccounts, jsonParsed): the mint account of every token still trading, for the warning sign authority (warning_signs.authority_read); for a transfer fee Raydium LaunchLab\'s program holds on the curve, the launch pool and its platform config (getMultipleAccounts), to see whose the fee becomes after the curve. Solana RPC (getSignaturesForAddress, getTransaction, getBlockTime, getBlock): each launch\'s pools as they were at its 24-hour, 7-day and 30-day marks (m1, m7, m30; rules.liquidity_at_mark). Those figures are SHED\'s, not CoinGecko\'s';
// The pools of one launch read by address in step 3 (RULES.history_from). read_max: the launch pool and the pools
// remembered are always read; its main pool and the pools CoinGecko lists for the token join, in CoinGecko's order,
// while the launch has fewer than this many (the launch pool plus remember_max, so every pool read can be remembered).
// remember_max: the most pools the registry keeps for one launch besides its launch pool.
// list_stop_after_failures: pool-list calls failing in a row before the run stops listing (the launches left are read
// from the pools already known, as in the 3 Dec 21:26 UTC run; run.pools.list_failed and list_stopped say so).
const POOLS = { read_max: 9, remember_max: 8, list_stop_after_failures: 5 };
const CANDLE = 4 * 3600e3, WINDOW = 24 * 3600e3; // candle width; the trailing window the volume bar is judged over

// Loosening (the pale phase before a scale falls): from the end of the last 4-hour candle in which the token
// traded at least min_candle_usd and at least share_of_peak of its own peak candle, until it dropped off. Under
// rule B a token stays "still trading" for up to 20 hours after its last strong candle (the 24-hour window takes
// that long to empty), so that lag shows as loosening. Loose from launch if no candle reached the bar. Never after
// D. Only for tokens that dropped off; still-trading tokens are never loose. Display only.
const LOOSE = { share_of_peak: 0.1, min_candle_usd: 1000 };

// The same data under a looser rule (docs/PLAN.md, design edit 12; atomiquest, 4 Dec): of the launches the page's "Last
// week" headline counts (the fair set launched in the last window_days days; the whole window while it is shorter), how
// many would count as still trading at liquidity_usd of liquidity and volume_24h_usd traded in 24 hours, with liquidity
// as CoinGecko reports it (the main pool's reserve_in_usd from tokens/multi; no reading on Solana), beside rule B's own
// count. Display only: it never changes rule B, a drop-off or any figure. Counted by lib/looser-rule.js on the tokens as
// the snapshot writes them, so anyone can recount it (scripts/check-looser.mjs). No API call of its own.
const LOOSER = { liquidity_usd: 1000, volume_24h_usd: 100, liquidity_source: 'coingecko', window_days: 7 };
const looserBlock = (records, scene, { W, windowStart, at }) => {
  try {
    return {
      about: `SHED's own launches under two rules, for the note in How we count. rule: a looser rule, rule.liquidity_usd of liquidity as CoinGecko reports it (the main pool's reserve_in_usd from tokens/multi top_pools: r on a token with lq pool or unknown, rg with lq chain; never total_reserve_in_usd, which is the token's own side of its pools only) and rule.volume_24h_usd traded in 24 hours (v24, rule B's own figure, rules.volume_24h_from). rule_b: SHED's rule (rules), with liquidity read on Solana for every token at its volume bar; its count is the script's verdict (D null, liquidity known), as rule_check.still_trading counts it. window: the launches the page's "Last week" counts (L >= window_days - window.days). n: those judged under both rules; not_measured: left out of both counts, by reason in not_measured_by_reason (a token can have more than one): no v24, no CoinGecko liquidity figure where the looser volume bar is met (coingecko_liquidity_missing lists the mints tokens/multi gave none for; r is 0 for them), or trading with liquidity unknown under rule B. looser_not_rule_b: the launches only the looser rule counts, by the first of rule B's bars they miss (volume; CoinGecko's own liquidity figure; SHED's reading on Solana while CoinGecko's figure was at the bar). Judged on the whole-dollar figures written on each token. at: when the figures were read (this snapshot's time). SHED's labels from CoinGecko data, not CoinGecko fields; display only, it changes no other figure`,
      rule: { liquidity_usd: LOOSER.liquidity_usd, volume_24h_usd: LOOSER.volume_24h_usd, liquidity_source: LOOSER.liquidity_source },
      rule_b: { liquidity_usd: RULES.alive_reserve_usd, volume_24h_usd: RULES.volume_24h_usd, liquidity_source: 'solana' },
      ...looserCount(records, { windowDays: W, windowStart: new Date(windowStart).toISOString(), at, looser: LOOSER, ruleB: { liquidity_usd: RULES.alive_reserve_usd, volume_24h_usd: RULES.volume_24h_usd }, cgMissing: scene.filter(t => !Number.isFinite(t.liqCg)).map(t => t.mint) }),
    };
  } catch (e) { return { error: redact(e?.message || e).slice(0, 200) }; } // never in the way of the snapshot; the page then leaves the line out
};

// Warning signs on the tokens still trading (docs/PLAN.md, design edit 4; data-analyst, 3 Dec). Plain facts from
// CoinGecko's data, read by SHED: SHED's labels, not CoinGecko fields. They never change who is "still trading" (rule
// B), a drop-off time or any survival figure: a token with signs stays in every count. A sign proves nothing on its
// own (SIGNS.not_proof). A token "shows warning signs" when it meets at least one; the signs are never added up
// into a score. Tokens that dropped off get none.
// Source: one /onchain/networks/solana/tokens/{address}/info call per token still trading (holders; mint and
// freeze authority only where SHED's read on Solana failed; the endpoint api/info.js reads), the token's mint account
// on Solana (one batched getMultipleAccounts read a run, lib/onchain-mint.js; the sign authority), plus figures this run already has: v24 and the main pool's
// liquidity (rule B's own), and the 24-hour trade counts of the token's pools: every pool CoinGecko lists for it
// (tokens/{address}/pools, the reply step 3 already has, no extra call), or its top pool from tokens/multi where
// that list wasn't read (tradeFacts).
// Four signs (atomiquest, 3 Dec, design edit 6). Thresholds, each set from the evidence of 3 Dec (the 22 tokens still
// trading in the 12:42 UTC snapshot, their info read at 18:15 UTC, and the runs of 18:33 and 18:49 UTC; docs/PLAN.md
// has the tables):
//   vol_liq      v24 over vol_liq_over times the main pool's liquidity. Only where liquidity is known (lq pool, or
//                from 4 Dec lq chain: SHED's reading on Solana).
//                Of the 39 launches that ever met rule B with known liquidity in the snapshots of 2 and 3 Dec, 36
//                peaked between 0.4 and 29 times and 3 between 81 and 91, with nothing in between: 50 sits in the gap.
//                All 3 were Meteora launches.
//   few_traders  Set from the first run with trade counts (3 Dec 18:33 UTC, 27 tokens still trading): at least
//                trades_min trades in 24 hours in the token's busiest pool, and more than trades_per_trader_over
//                trades for every buyer or seller CoinGecko counts in that pool (buyers plus sellers: a wallet that
//                does both is counted twice, so the real figure per wallet is higher, never lower). 26 of the 27
//                had 1.1 to 15.8 trades per buyer or seller and one had 666 (6,663 trades, 4 buyers, 6 sellers):
//                any line from 16 to 666 marks the same token, and 100 sits in the middle of that gap. 7 of the 27
//                had 1,609 trades or more and 20 had 899 or fewer; under trades_min a pool is too quiet for the
//                ratio to mean much. Buyers and sellers are per pool and can't be added across pools, so the sign
//                reads one pool: the busiest (tm24; t24 when all the token's listed trades are in one pool).
//                Busiest (data-analyst, 3 Dec, after the 22:05 UTC run) is the listed pool with the most 24-hour volume, not the pool
//                tokens/multi names: on 3 Dec 22:05 UTC five Meteora tokens traded $38,113 to $2,494,689 in a pool
//                tokens/multi didn't name, while the pool it did name showed $1 to $30 and 19 to 937 trades.
//   few_holders  CoinGecko counts holders_min to holders_under - 1 holders. The 22 split into 6 with 41 or fewer and
//                16 with 116 or more. CoinGecko's count is Beta and counts the launchpad curve or pool account as a
//                holder, so a count of 1 means either that only the curve holds the token or that CoinGecko has
//                counted no buyer yet; one of the 22 showed 1 and the two can't be told apart from this data, so
//                under holders_min the sign is not measured. Nor when the count is over holders_max_age_hours old
//                (holders.last_updated; the trades it stands beside cover 24 hours).
//                Nor (atomiquest, 3 Dec) where CoinGecko's own pool figures contradict a count under holders_under:
//                the busiest pool's buyers outnumber its sellers (b24 - s24) by more than holders_net_buyers_over
//                times the holder count. At least b24 - s24 wallets bought in that pool in 24 hours without selling
//                there (plain counting, whatever the overlap of the two), so they should still hold the token unless
//                they moved it to another wallet or sold it elsewhere: either the count missed them or they did, and
//                this data can't say which. In the 18:49 UTC run (27 trading, 7 with 2 to 49 holders) that figure
//                was 91.2 and 34.3 times the count for two tokens (2,222 buyers, 215 sellers, 22 holders; 1,039, 79,
//                28) and 0.84 times or less for the other five and for every token with 50 holders or more (0.86
//                or less in the 18:33 run): any line from 0.9 to 34 leaves the same two unmeasured in both runs,
//                and 2 is "more than twice". With a count of holders_under or more the sign is clear either way:
//                more wallets than counted only raises it. After the 22:05 UTC run the facts come from the token's
//                list of pools and the test reads the busiest pool there. The largest b - s of any other pool is
//                recorded (nb24) but not used: a token that just left its curve has a launch pool of buyers who
//                can only sell in the new pool, so that figure would unmeasure most low counts (coder, 3 Dec).
//   authority    CoinGecko says a mint or freeze authority is still set. Met by none of the 22 (20 "no", 2 not said).
//                From 6 Dec (atomiquest's pick; data-analyst): read on Solana from the token's mint account
//                (lib/onchain-mint.js, MINT_RULE), not from CoinGecko: a mint or freeze authority still set, or a
//                Token-2022 extension that lets someone tax, block or take transfers (a transfer fee whose fee
//                authority is still set, at any rate, zero included; a transfer hook with a program, a permanent delegate,
//                accounts frozen by default, a pause). A fee no one can change is a fact (How we count), not a sign
//                (atomiquest, 6 Dec); so is a fee whose authority is the launchpad's own account (atomiquest, 6 Dec
//                morning; lib/launchpad-accounts.js, w.feelp): on the 5,743 launches in the registry, read on 6 Dec,
//                that clears every one of StonkFun's 755 fees with an authority set (747 on the curve) and 11 of
//                Raydium LaunchLab's 100 (launched through StonkFun's platform configs); the other 89 stay signs (the
//                platform that gets the setting after the curve isn't a launchpad's own account). Where the read
//                fails for a token, CoinGecko's mint_authority and freeze_authority stand (w.ao 'coingecko', no
//                extensions), counted apart (warning_signs.authority_read). Measured on 6 Dec against the 02:37 UTC
//                snapshot: 4 of its 5 tokens still trading carry a 1% transfer fee CoinGecko's fields don't show, 3 of
//                them with a fee authority set (met 0 of 2 measured before, 3 of 5 after; the 4th shows its fixed fee as
//                a fact); the census's 280 (read on 6 Dec, not at its cut): none met, 279 of 279 checked measured (236
//                before). Still four signs: the id stays authority.
// No longer a sign (atomiquest, 3 Dec): the GT Score, CoinGecko's own trust score, under 30. Its make-up is
// undocumented and every new launch scores 0 on "creation". The score is still recorded in w.gt (same call, no
// cost) so the choice can be reviewed against later runs; no sign reads it and the page doesn't show it.
// A sign that can't be measured for a token (liquidity unknown, no holder count, CoinGecko doesn't say) is listed in
// the token's wu, never counted as met or as clear. A token whose info call failed has ws null: not checked.
// Not in RULES on purpose: changing a threshold here must not force every history to be fetched again.
const WARN = {
  vol_liq_over: 50,
  trades_min: 1000, trades_per_trader_over: 100,
  holders_under: 50, holders_min: 2, holders_max_age_hours: 24, holders_net_buyers_over: 2,
  max_calls: 150,          // most info calls a run may make; tokens beyond it are left not checked
  stop_after_failures: 5,  // info calls failing in a row before the run stops asking (the rest: not checked)
  max_minutes: 4,          // and the longest the step may take: a failing call retries for about a minute
};
// text: the card's line for a token that meets the sign; {keys} are the token's w facts, {v24} and {r} its own
// snapshot fields. text_no_trades: when w.t24 is missing. text_pools: when w.tm24 is there (several pools traded).
// The page rounds and formats ("1 buyer", "1 seller"); the figures are the token's.
const SIGNS = [
  { id: 'vol_liq', threshold: { vl_over: WARN.vol_liq_over },
    rule: `24-hour volume (v24) over ${WARN.vol_liq_over} times the liquidity rule B used (r): the main pool's by CoinGecko (lq pool) or SHED's reading on Solana (lq chain); not measured where lq is unknown`,
    text: "Traded {vl} times its main pool's liquidity in 24 hours ({v24} against {r})",
    not_proof: 'Heavy turnover on a small pool also happens in a launch\'s first hours. v24 covers all the token\'s pools and r only its main one, so several pools overstate it. Where CoinGecko reports under $10, r is SHED\'s own reading on Solana (lq chain): twice the quote side of the token\'s largest pool.' },
  { id: 'few_traders', threshold: { trades_min: WARN.trades_min, trades_per_trader_over: WARN.trades_per_trader_over },
    rule: `At least ${WARN.trades_min} trades in 24 hours in the token's busiest pool, the one with the most 24-hour volume of the pools CoinGecko lists for it (tm24, or t24 when all its trades are in one pool), and more than ${WARN.trades_per_trader_over} trades for every buyer or seller CoinGecko counts in that pool (b24 + s24)`,
    text: '{t24} trades in 24 hours from {b24} buyers and {s24} sellers',
    text_pools: '{tm24} trades in 24 hours in its busiest pool, from {b24} buyers and {s24} sellers',
    not_proof: 'Programs that make markets or trade the price gap between pools place thousands of trades from a few wallets, on tokens with many holders too. CoinGecko counts the buyers and sellers of one pool: a wallet that both buys and sells is in both counts, and wallets trading the token elsewhere are in neither.' },
  { id: 'few_holders', threshold: { hold_min: WARN.holders_min, hold_under: WARN.holders_under, ha_max_hours: WARN.holders_max_age_hours, net_buyers_over: WARN.holders_net_buyers_over },
    rule: `CoinGecko's holder count (hold) from ${WARN.holders_min} to ${WARN.holders_under - 1}, counted in the last ${WARN.holders_max_age_hours} hours (ha); not measured where the buyers CoinGecko counts in the token's busiest pool outnumber that pool's sellers (b24 - s24) by more than ${WARN.holders_net_buyers_over} times that count`,
    text: '{hold} holders by CoinGecko\'s count; {t24} trades in 24 hours', text_no_trades: '{hold} holders by CoinGecko\'s count',
    not_proof: `CoinGecko's holder count is Beta, counts curve and pool accounts as holders and can lag by hours. The trades are everyone's who traded that day, not the holders': most who buy a new token sell it again. A very new or very small token has few holders too. The trade count is added over every pool CoinGecko lists for the token. Where the buyers CoinGecko counts in its busiest pool outnumber that pool's sellers by more than ${WARN.holders_net_buyers_over} times the holder count, the sign is left unmeasured: either those buyers moved their tokens on, sold them in another pool, or the count missed them, and this data can't say which.` },
  { id: 'authority', threshold: { ma_or_fa: 'yes', tx_any: MINT_RULE.counts },
    rule: 'Read on Solana from the token\'s mint account (ao chain): a mint authority (ma) or a freeze authority (fa) is still set, or the token has a Token-2022 extension that lets someone tax, block or take transfers (tx: fee, a transfer fee whose fee authority is still set and is not the launchpad\'s own account, so someone else can raise it or switch one on, whatever it is now (its basis points in fee, 0 included); hook, a transfer hook with a program set; delegate, a permanent delegate; frozen, new token accounts frozen by default; pause, transfers can be paused). Where that read failed, CoinGecko\'s mint_authority and freeze_authority (ao coingecko), which say nothing of the extensions. Not measured where neither says. A transfer fee with no fee authority (no one can change it) is not a sign: it is a fact on the token (fee with feefix) that the page counts in How we count apart from the signs, not on the token\'s card (atomiquest, 6 Dec: a fixed fee a launchpad puts on most of its launches is no danger)',
    text: '{which}', which_order: 'ma, fa or both, then each extension in tx in its order, joined with commas and a final and', which: { ma: 'mint authority still set', fa: 'freeze authority still set', both: 'mint and freeze authority still set', fee: 'transfer fee authority still set ({fee} basis points now, 100 = 1%: the page shows a percentage, "no fee now" at 0, and nothing when fee is left out)', hook: 'a transfer hook (a program that runs on every transfer and can refuse it)', delegate: 'a permanent delegate (an account that can move or burn anyone\'s tokens)', frozen: 'new token accounts start frozen', pause: 'transfers can be paused' },
    not_counted: MINT_RULE.not_counted,
    fact_fixed_fee: 'a fee on every transfer of {fee} basis points that no one can change (feefix): a fact, counted in How we count apart from the warning signs, not shown on the token\'s card, never counted in ws, with_signs or met',
    fact_launchpad_fee: 'a fee on every transfer of {fee} basis points whose setting is the launchpad\'s own (feelp, the launchpad whose account it is; feecv 1 while the token is on its curve, when no one can change it until it leaves the curve): a fact about the launchpad, given in How we count under that launchpad apart from the warning signs, not on the token\'s card, never counted in ws, with_signs or met (atomiquest, 6 Dec). ' + MINT_RULE.launchpad_fee,
    not_proof: 'A set authority or one of these extensions lets someone mint more tokens, freeze accounts, or tax, block or take transfers; it does not say anyone has or will. A fee authority can raise a transfer fee or switch one on, trades in a pool included; one the launchpad itself holds is not counted (fact_launchpad_fee).' },
];

// The reuse of quiet dead tokens trusts tokens/multi's volume_usd.h24. It is switched off for the run when
// more than this share of the tokens it would have trusted turn out, from their candles, to have traded.
const REUSE_MAX_CONTRADICTIONS = 0.005;
// Reuse candidates fetched anyway to run that check on. If more than max_changed of them come out different
// from last run (still trading, or another drop-off time), nothing is reused either.
// max (data-analyst, 4 Dec, with the rate of 6 an hour): the slice is a check, not a measure, and at 5% it grows with every
// launch ever followed (75 tokens of 1,591 on 4 Dec; about 520 of 10,800 by 15 Dec, 2.7 calls each, on every run). 150
// evenly spread candidates still show at least one of a fault touching 2% of the reused tokens 19 times in 20 on one
// run (0.98^150 = 0.05), and the run log prints the count ("should be 0").
const REUSE_AUDIT = { share: 0.05, min: 50, max: 150, max_changed: 0.02 };

// CoinGecko DEX ids are not all launch programs: it lists Bonk.fun ('letsbonk-fun') and StonkFun ('stonkfun')
// pools under their own ids, so 'raydium-launchlab' holds only the LaunchLab pools it does not attribute to an
// app. Bags, on Meteora DBC, has its own id too, 'bags-fm' (data/coverage.json, docs/research/launchpads.md).
const LAUNCHPADS = [
  { id: 'pump-fun', name: 'Pump.fun' },
  { id: 'letsbonk-fun', name: 'Bonk.fun' },               // an app on Raydium LaunchLab with its own CoinGecko id
  { id: 'stonkfun', name: 'StonkFun' },                   // an app on Raydium LaunchLab with its own CoinGecko id
  { id: 'raydium-launchlab', name: 'Raydium LaunchLab' }, // LaunchLab pools not attributed to Bonk.fun or StonkFun
  { id: 'meteora-dbc', name: 'Meteora DBC' },             // DBC pools not attributed to an app such as Bags
  { id: 'boop-fun', name: 'Boop.fun' },
];

const KEY = process.env.COINGECKO_API_KEY || readEnv().COINGECKO_API_KEY;
if (!KEY && !REJUDGE && !REFORMAT) {
  console.error('Missing COINGECKO_API_KEY. Copy .env.example to .env and add your key.');
  process.exit(1);
}
// The Solana RPC endpoint for the read of pool reserves (step 3b). It can hold a key: never logged, never written.
// Empty, or anything that is not an https URL, means the public mainnet endpoint (the module's default).
const RPC_SET = String(process.env.SOLANA_RPC_URL || readEnv().SOLANA_RPC_URL || '').trim();
const RPC_URL = /^https:\/\/\S+$/.test(RPC_SET) ? RPC_SET : '';
const RPC_FROM = RPC_URL ? 'SOLANA_RPC_URL' : 'public';

const BASE = 'https://pro-api.coingecko.com/api/v3';
const GAP_MS = 150; // about 400 calls a minute, under the Analyst plan's 500
const HOUR = 3600e3, DAY = 24 * HOUR;
let calls = 0, lastCall = 0;

function readEnv() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(readFileSync('.env', 'utf8').split('\n')
    .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function cg(path, params = {}) {
  const url = `${BASE}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now(); calls++;
    let res;
    try {
      res = await fetch(url, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } });
    } catch (e) {
      await sleep(1000 * 2 ** attempt); continue;
    }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (res.status === 429 || res.status >= 500) { await sleep(1000 * 2 ** attempt); continue; }
    throw new Error(`${res.status} on ${path}: ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error(`Gave up on ${path} after retries`);
}

const addr = id => String(id || '').replace(/^solana_/, '');
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const evenly = (a, n) => a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.floor(i * a.length / n)]);
// A whole count CoinGecko sent as a number or a string of digits; anything else (null, '', a fraction) is NaN, never 0.
const asCount = v => ((typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) && Number.isSafeInteger(+v) && +v >= 0 ? +v : NaN);

// Keep only launchpads whose dex id exists on Solana, and log the launchpad-like ids we see.
// Returns the dex list (id -> name) so the one-off coverage check can reuse it without extra calls.
async function checkDexes() {
  const ids = new Set();
  const names = new Map(); // id -> display name
  let complete = false;
  for (let page = 1; page <= 30; page++) {
    let res;
    try { res = await cg('/onchain/networks/solana/dexes', { page }); }
    catch (e) { console.log(`Dex list stopped at page ${page}: ${redact(e.message)}`); complete = page > 1; break; }
    const rows = res?.data || [];
    rows.forEach(d => { ids.add(d.id); names.set(d.id, d.attributes?.name || ''); });
    if (rows.length === 0) { complete = true; break; }
  }
  const result = { names, complete };
  console.log(`Listed ${ids.size} Solana dex ids${complete ? '' : ' (list may be incomplete)'}`);
  if (!ids.size) return result; // couldn't list them; keep the defaults
  const lookalikes = [...ids].filter(id => /pump|bonk|stonk|launch|dbc|boop|moon|believe|bags|heaven|letsbonk|jup/i.test(id));
  console.log(`Solana dex ids that look like launchpads: ${lookalikes.join(', ') || 'none'}`);
  if (!complete) return result; // only drop launchpads when we know the full list
  for (let i = LAUNCHPADS.length - 1; i >= 0; i--) {
    if (!ids.has(LAUNCHPADS[i].id)) { console.log(`Skipping ${LAUNCHPADS[i].name}: dex id "${LAUNCHPADS[i].id}" not found`); LAUNCHPADS.splice(i, 1); }
  }
  return result;
}

// The previous snapshot's dropped-off tokens, with absolute times, so a token that is still quiet can reuse
// its result instead of fetching its whole history again (see step 3). Still-trading tokens are always refetched.
function loadPrevious(now) {
  const prev = new Map();
  if (!existsSync(OUT)) return prev;
  try {
    const s = readSnapshot(OUT, 'skip');
    const at = Date.parse(s.generated_at), ws = Date.parse(s.window_start);
    // Only reuse a snapshot from the last 20 hours made under the same rules (a rule change forces a fresh run;
    // RULES_NOT_HISTORY lists the liquidity wording that does not).
    // Within 20 hours, every 24-hour window the previous run could not see in full lies inside the previous run's
    // 24 hours plus this run's 24 hours, so its volume is at most the two runs' v24 added up (canReuse, step 3).
    if (!(now - at <= 20 * HOUR) || historyRules(s.rules) !== historyRules(RULES)) return prev;
    const abs = d => (d === null || d === undefined ? null : ws + d * DAY);
    for (const t of s.tokens || []) {
      if (t.D === null) continue;
      // A drop-off at the previous run's own time was capped there (a launch under an hour old, or a token that
      // failed only on liquidity): not final, so not reused.
      if (abs(t.D) >= at - 60e3) continue;
      prev.set(t.m, { death: abs(t.D), tdeath: abs(t.Dt ?? t.D), loose: abs(t.S), cause: t.c, peak: t.pk, series: t.v || [], v24: Number.isFinite(t.v24) ? t.v24 : NaN });
    }
  } catch (e) { console.log(`Previous snapshot not reused: ${redact(e.message)}`); }
  return prev;
}

// data/registry.json: { started_at, tokens: { mint: { lp, launchPool, created, name, symbol, seen?, rt?, pools?, alive? } },
// sampled: [{ from, to }], rt_from, resampled, alive_bars, rate?, resampling? }. rt: 1 = sampled at a random time in its
// hour (RT); rt_from = the first run that did; resampled = the one-off RESAMPLE jobs done, by id.
// rate (from 4 Dec, RATE): { per_hour, before, at: the first run at the new rate, hours_before: the hours ([{ from, to }])
// sampled at the old rate }. rt: 2 on a launch = it was in the registry before that run and the re-sample at the new
// rate drew it at a random time; it counts as rt everywhere and never changes which launches of its hour were kept.
// resampling = the re-sample at the new rate while it is unfinished (the hours done so far); resampled once it is done.
// pools (from 3 Dec; design edit 6): the pools besides launchPool whose candles a run read by address for this launch;
// every later fetch of its history reads them again (step 3), so a history can't lose a pool from one run to the next.
// alive: the time (ms) of the last run that counted the launch as still trading; its drop-off is never dated before it.
// liq (from 4 Dec): SHED's last successful read of the launch's liquidity on Solana (step 3b): { at: the run's time
// (ms), usd, pool: the pool the figure is from, slot, main?: CoinGecko's main pool at the time, where it is another
// pool the reading covered (smaller, or a closed curve), under?: the time (ms) of the first run that read it under
// alive_reserve_usd, removed by a read at the bar or over }. Read back only by RULES.liquidity_remembered (a failed
// read after a reading under the bar); under is data for a later decision on dating and is used by no figure.
// alive_bars: the two bars of rule B those marks were made under; marks made under other bars are dropped.
// Entries from before these fields exist work without them: the fields are added by the runs that read or count them.
// sampled lists the launch times (whole UTC hours) already sampled. A registry from before it existed was sampled by
// the regular runs from its first launch to its last, without gaps (1 to 2 Dec): those whole hours count as sampled.
function loadRegistry() {
  const reg = existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : { started_at: new Date().toISOString(), tokens: {} };
  if (!Array.isArray(reg.sampled)) {
    const c = Object.values(reg.tokens).map(r => r.created).filter(Number.isFinite);
    reg.sampled = [];
    if (c.length) { const a = Math.ceil(Math.min(...c) / HOUR) * HOUR, b = Math.floor(Math.max(...c) / HOUR) * HOUR; if (b > a) reg.sampled.push({ from: new Date(a).toISOString(), to: new Date(b).toISOString() }); }
  }
  return reg;
}
// The parts of [a, b) not yet sampled, as [from, to) pairs in milliseconds.
function gapsIn(sampled, a, b) {
  const out = []; let cur = a;
  for (const iv of sampled.map(x => [Date.parse(x.from), Date.parse(x.to)]).sort((x, y) => x[0] - y[0])) {
    if (iv[1] <= cur) continue;
    if (iv[0] >= b) break;
    if (iv[0] > cur) out.push([cur, iv[0]]);
    cur = Math.max(cur, iv[1]);
  }
  if (cur < b) out.push([cur, b]);
  return out;
}
// ranges ([{ from, to }]) with [a, b) added, merged and in order.
function addRange(ranges, a, b) {
  const all = [...ranges.map(x => [Date.parse(x.from), Date.parse(x.to)]), [a, b]].sort((x, y) => x[0] - y[0]), merged = [];
  for (const iv of all) { const last = merged[merged.length - 1]; if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]); else merged.push([...iv]); }
  return merged.map(([f, t]) => ({ from: new Date(f).toISOString(), to: new Date(t).toISOString() }));
}
function markSampled(reg, a, b) { reg.sampled = addRange(reg.sampled, a, b); }
const fnv = s => { let x = 2166136261; for (const ch of String(s)) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return x >>> 0; };
// A seeded uniform number in [0, 1) from a string: FNV-1a, then murmur3's finaliser to spread the bits.
const rand01 = s => { let x = fnv(s); x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

// Random-time sampling (atomiquest, 3 Dec). Until 3 Dec each launchpad-hour took PER_HOUR launches from the newest
// page of pools created in that hour, so most came from its last minute (Pump.fun: 256 of 256 picks since 2 Dec
// 15:28). Rule B judges on 4-hour candles: a launch just before a candle boundary (03, 07, 11, 15, 19, 23 UTC hours)
// has its first-hour trading counted toward its first day, and day-one survival ran high (2 Dec 23:01 to 3 Dec 05:03
// snapshot, picks from the end of the hour: 16 of 230 in hours ending on a boundary lasted a day, 4 of 715 in the
// others). Now each launchpad-hour gets PER_HOUR seeded random times, one in each equal slice of the hour:
//   - when one page holds every pool of the hour (under MEGA_PAGE pools), PER_HOUR of them in a seeded random order;
//   - otherwise, for each time T, the launch created last before T (from the hour's newest page when T falls inside
//     it, else from one more call for the pools created between the hour's start and T); when no launch of the hour
//     came before T, the hour wraps round to its newest launch.
// Either way a launch's minute doesn't change its chance of being picked; within a burst of launches, though, the
// chance follows the gap before the next launch, so launches in quick succession (often bots) are picked a little less. The times come from
// RT.seed, the launchpad and the hour, so a run can be replayed (CoinGecko's listing at the time aside).
// Registry entries sampled this way carry rt: 1; the snapshot marks those tokens rt: 1, and only they count toward
// day-one figures (rule_check.judged_day_rt / lasted_day_rt). Earlier entries stay in the registry, the fair set and
// the scene: they were never picked by outcome, and their minute moves only the first day.
const RT = { seed: 'shed-random-time-2026-12-03' };
const MEGA_PAGE = 20; // megafilter returns up to 20 pools per page (CoinGecko docs, "Megafilter for Pools")

// The rate (atomiquest, 4 Dec; docs/PLAN.md item 0c): PER_HOUR launches per launchpad per hour, RATE.before until then.
// Why: a check against Jupiter's lists found 25 launches of the past week still trading; SHED followed 1 of them. The
// rule and the data held, the sample of 2 an hour was too small to show survivors.
// What happens to the hours already sampled at RATE.before:
//   - Every launch in the fair set at the old rate stays (kept): the first run at the new rate writes registry.rate, and
//     from then on the old cap is applied, exactly as before, to the launches the registry held before that run. Nothing
//     about those launches changes afterwards (rt: 2 is ignored there), so the kept set is the same on every later run.
//   - Hours still under BACKFILL_DAYS old are drawn again, once, with the PER_HOUR seeded random times of any other hour
//     (drawHour), oldest hours first because they pass out of reach first. A launchpad-hour gets the places it has left
//     (PER_HOUR minus the launches it holds): from the draw's picks that are not in its fair set, in a seeded order
//     (never by time in the hour, never by how they did). New launches are rt: 1 with f by their age at this first
//     sighting (f: 2 when over FROM_BIRTH_HOURS old); a pick the registry already held is marked rt: 2. Where one page
//     holds the whole hour, the first PER_HOUR of the seeded order contain the first RATE.before, so the old random-time
//     picks are drawn again and the hour is simply filled up.
//   - Hours over BACKFILL_DAYS old keep what they have, at most RATE.before: CoinGecko's listings thin from about 7
//     days, so a later draw there would favour survivors (out of reach).
//   - Launches the registry holds outside the fair set (left out on 2 and 3 Dec: picks from the end of their hour) stay
//     out unless the draw picks them.
// The job is resumable: registry.resampling[RATE.job].ranges lists the hours done, an hour is recorded whole or not at
// all, and an hour done is never asked again. It stops for the run after max_calls megafilter calls or max_minutes, or
// when a call fails; the next run goes on. Done, it moves to registry.resampled[RATE.job] and never runs again.
// listing check (logged and kept with the job): in every launchpad-hour the job asks where one page holds the whole
// hour, the launches the registry already holds for it should all still be listed. One that is not was dropped from
// CoinGecko's listing since SHED sampled it: the sign that a re-sample at that age would miss the dead.
const RATE = { before: 2, job: 'six-per-hour', max_calls: +(args['rate-calls'] ?? 6000), max_minutes: 40 };

// One-off re-sampling with the random-time method, done once per id (registry.resampled records it), only for hours
// still under BACKFILL_DAYS old; older hours are recorded as out of reach. A launchpad-hour that holds a launch
// followed from birth is never re-sampled (a re-sample a day or more later would only be backfilled, f: 2).
const RESAMPLE = [
  // The backfill (26 Nov 16:00 to 1 Dec 10:00, all f: 2) was sampled from the end of each hour on 2 Dec. Its hours
  // in reach are sampled again; the new picks come first in the fair set (rt first, see picks), the old ones stay in
  // the registry, left out like the launches over the hourly cap. Hours out of reach keep their old picks.
  { id: 'backfill-random-time', from: '2026-11-26T16:00:00Z', to: '2026-12-01T10:00:00Z', lps: null },
  // Bonk.fun and StonkFun were added on 2 Dec 11:49, after the ledger had marked 1 Dec 10:00 to 24:00 sampled for
  // every launchpad (docs/PLAN.md, decision 3 Dec): backfilled as f: 2, before 7 Dec 10:00 when the hours pass 6 days.
  { id: 'bonk-stonk-1-dec', from: '2026-12-01T10:00:00Z', to: '2026-12-02T00:00:00Z', lps: ['letsbonk-fun', 'stonkfun'] },
];

// Before any CoinGecko call: is the Solana RPC up, and is it mainnet? One getGenesisHash, tried 3 times over about 15
// seconds. A run whose RPC is down would spend its CoinGecko calls and then stop at step 3b, and /api/refresh asks for a
// new run every hour after a failed one; an RPC on another cluster would find no pools and write false readings. Either
// way the run stops here, nothing is written and the last snapshot stays. Never logs the URL.
const MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
async function rpcPreflight() {
  let why = 'no reply';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(5000 * attempt);
    try {
      const res = await fetch(RPC_URL || 'https://api.mainnet-beta.solana.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getGenesisHash' }), signal: AbortSignal.timeout(10000) });
      if (!res.ok) { why = `HTTP ${+res.status || 0}`; continue; }
      const j = await res.json();
      if (j?.result === MAINNET_GENESIS) return;
      if (typeof j?.result === 'string') { why = 'not Solana mainnet (another genesis hash)'; break; }
      why = j?.error ? `RPC error ${Number.isFinite(+j.error.code) ? +j.error.code : 'without a code'}` : 'reply had no result';
    } catch (e) { why = e?.name === 'TimeoutError' ? 'timeout' : e instanceof SyntaxError ? 'reply was not JSON' : 'network error'; }
  }
  throw new Error(`Solana RPC (${RPC_FROM === 'public' ? 'public endpoint' : 'SOLANA_RPC_URL'}) not usable: ${why}. Stopped before any CoinGecko call; nothing written, the last snapshot stays`);
}

async function main() {
  await rpcPreflight();
  const now = Date.now();
  const prev = loadPrevious(now);
  let dexList = null;
  try { dexList = await checkDexes(); } catch (e) { console.log(`Launchpad check skipped: ${redact(e.message)}`); }
  // 1. Sample launches into the registry: every full UTC hour of launches from BACKFILL_DAYS ago to the last full
  //    hour that the registry has not sampled yet (on a normal run, the hours since the previous run). Per launchpad
  //    and hour, PER_HOUR launches at seeded random times in the hour (sampleHour, RT). Hours are absolute, so
  //    overlapping runs never sample an hour twice and every hour gets the same rate. An hour counts as sampled
  //    once every launchpad was asked. Only pools created by the run's start (now): every time in the snapshot is
  //    judged at now, so a launch made while the run is going would get L after D.
  const registry = loadRegistry();
  registry.rt_from ??= new Date(now).toISOString(); // the first run that sampled at random times
  registry.resampled ??= {};
  // "Counted as still trading" marks (alive) hold only under the bars they were made with.
  const aliveBars = `${RULES.alive_reserve_usd}/${RULES.volume_24h_usd}`;
  if (registry.alive_bars !== aliveBars) { for (const r of Object.values(registry.tokens)) delete r.alive; registry.alive_bars = aliveBars; }
  const end = Math.floor(now / HOUR) * HOUR, oldest = Math.ceil((now - BACKFILL_DAYS * DAY) / HOUR) * HOUR;
  const slots = gapsIn(registry.sampled, oldest, end).flatMap(([a, b]) => Array.from({ length: (b - a) / HOUR }, (_, i) => a + i * HOUR)).sort((x, y) => y - x);
  const fresh = slots.filter(s => s + HOUR > now - FROM_BIRTH_HOURS * HOUR).length;
  console.log(`Sampling ${slots.length} hours of launches (${fresh} from the last ${FROM_BIRTH_HOURS} hours, ${slots.length - fresh} older backfill), ${LAUNCHPADS.length} launchpads, at random times`);
  // f: 1 followed from birth (first sampled within FROM_BIRTH_HOURS of launch; entries from before the registry
  // recorded seen were all sampled within 12 hours), f: 2 backfilled (first sampled later, under BACKFILL_DAYS old).
  const fOf = r => (Number.isFinite(r.seen) && r.seen - r.created >= FROM_BIRTH_HOURS * HOUR ? 2 : 1);
  // The first run at the new rate (RATE) notes the hours sampled at the old one, before it samples any itself.
  if (PER_HOUR > RATE.before && !registry.rate && registry.sampled.length)
    registry.rate = { per_hour: PER_HOUR, before: RATE.before, at: new Date(now).toISOString(), hours_before: registry.sampled.map(x => ({ from: x.from, to: x.to })) };
  const rate = registry.rate && Number.isFinite(Date.parse(registry.rate.at)) && Array.isArray(registry.rate.hours_before) ? registry.rate : null;
  const rateAt = rate ? Date.parse(rate.at) : null;
  if (rate && rate.per_hour !== PER_HOUR) console.log(`Note: the registry was raised to ${rate.per_hour} per launchpad per hour and this run asks for ${PER_HOUR}: the re-sample is not run, and launches kept at ${rate.before} stay.`);
  // The fair set of one launchpad-hour, from the registry launches g of that hour ({ mint, ...entry }), never by how
  // they did. Without registry.rate: the cap as it always was, at most PER_HOUR in capOrder (launches followed from
  // birth, launches sampled at random times, the launches sampled first, then a hash of the mint). With it (RATE): the
  // launches the registry held before the first run at the new rate, under the old cap in the same order (kept, so no
  // launch once shown is dropped); then the random-time picks made since (new launches, and older ones the re-sample
  // drew, rt: 2), followed from birth first, then first sampled, then by the hash; PER_HOUR in all.
  const heldBefore = r => rateAt === null || !(r.seen >= rateAt);
  const capOrder = (a, b) => fOf(a) - fOf(b) || (b.rt === 1 ? 1 : 0) - (a.rt === 1 ? 1 : 0) || (a.seen ?? 0) - (b.seen ?? 0) || fnv(a.mint) - fnv(b.mint);
  const fairOf = g => {
    if (!rate) return [...g].sort(capOrder).slice(0, PER_HOUR);
    const kept = g.filter(heldBefore).sort(capOrder).slice(0, rate.before), isKept = new Set(kept);
    const since = g.filter(r => !isKept.has(r) && r.rt && (!heldBefore(r) || r.rt === 2)).sort((a, b) => fOf(a) - fOf(b) || (a.seen ?? 0) - (b.seen ?? 0) || fnv(a.mint) - fnv(b.mint));
    return [...kept, ...since.slice(0, Math.max(0, PER_HOUR - kept.length))];
  };
  // One megafilter page: the newest pools of lp created in [a, b) and by now, newest first. full: the page held
  // MEGA_PAGE pools, so older pools in the window may be missing from it.
  const megaPage = async (lp, a, b) => {
    const at = Date.now(); // megafilter ages are hours before the call; a second of slack, then clipped to [a, b)
    const res = await cg('/onchain/pools/megafilter', {
      networks: 'solana', dexes: lp.id, sort: 'pool_created_at_desc',
      pool_created_hour_min: Math.max(0, (at - b) / HOUR - 0.0003).toFixed(5),
      pool_created_hour_max: ((at - a) / HOUR + 0.0003).toFixed(5),
      include: 'base_token', page: 1,
    });
    const tokens = new Map((res?.included || []).filter(x => x.type === 'token').map(x => [x.id, x.attributes]));
    const pools = (res?.data || []).map(p => ({ p, c: Date.parse(p.attributes?.pool_created_at) }))
      .filter(x => x.c >= a && x.c < b && x.c <= now).sort((x, y) => y.c - x.c || String(x.p.attributes?.address).localeCompare(String(y.p.attributes?.address)))
      .map(x => ({ pool: x.p, created: x.c, token: tokens.get(x.p.relationships?.base_token?.data?.id) || {} }));
    return { pools, full: (res?.data || []).length >= MEGA_PAGE };
  };
  // PER_HOUR launches of lp from the hour starting at s, at seeded random times (see RT). 1 call when one page holds
  // the whole hour; otherwise 1 more for each random time older than the hour's newest page.
  // drawHour also returns listed: every pool of the hour when one page held them all, else null (the listing check).
  const hourKey = (lp, s) => `${RT.seed} ${lp.id} ${new Date(s).toISOString()}`;
  const seededOrder = (key, pools) => [...pools].sort((x, y) => rand01(`${key} ${x.pool.attributes?.address}`) - rand01(`${key} ${y.pool.attributes?.address}`));
  const sampleHour = async (lp, s) => (await drawHour(lp, s)).picks;
  const drawHour = async (lp, s) => {
    const key = hourKey(lp, s);
    const whole = await megaPage(lp, s, s + HOUR);
    if (!whole.full) return { picks: seededOrder(key, whole.pools).slice(0, PER_HOUR), listed: whole.pools };
    const out = [], taken = new Set(), pageOldest = whole.pools.length ? whole.pools[whole.pools.length - 1].created : Infinity;
    for (let j = 0; j < PER_HOUR; j++) {
      const T = s + Math.floor(HOUR * (j + rand01(`${key} ${j}`)) / PER_HOUR);
      const before = T > pageOldest ? whole.pools.filter(x => x.created < T) : (await megaPage(lp, s, T)).pools;
      const pick = before.find(x => !taken.has(x.pool.id)) || whole.pools.find(x => !taken.has(x.pool.id)); // wrap to the hour's newest
      if (pick) { taken.add(pick.pool.id); out.push(pick); }
    }
    return { picks: out, listed: null };
  };
  // Adds the picks to the registry (rt: 1). A pick already in the registry under the same launchpad is marked rt: 1:
  // the random draw chose it, and its first sighting (seen, hence f) stays as it was.
  let added = 0, repicked = 0; const addedBy = {};
  const record = (lp, picks) => {
    for (const x of picks) {
      const mint = addr(x.pool.relationships?.base_token?.data?.id);
      if (!mint) continue;
      const have = registry.tokens[mint];
      if (have) { if (have.lp === lp.id && !have.rt) { have.rt = rate && heldBefore(have) ? 2 : 1; repicked++; } continue; } // 2: held before the rate changed (RATE), so the kept launches stay the same
      registry.tokens[mint] = { lp: lp.id, launchPool: x.pool.attributes.address, created: x.created, name: x.token.name || x.pool.attributes.name, symbol: x.token.symbol || '', seen: now, rt: 1 };
      added++; addedBy[lp.id] = (addedBy[lp.id] || 0) + 1;
      if (LIMIT && added >= LIMIT) return true;
    }
    return false;
  };
  const callsBefore = calls;
  outer: for (const [i, s] of slots.entries()) {
    for (const lp of LAUNCHPADS) if (record(lp, await sampleHour(lp, s))) break outer;
    markSampled(registry, s, s + HOUR);
    if ((i + 1) % 12 === 0) process.stdout.write(`\rSampled ${i + 1}/${slots.length} hours, ${added} launches added, ${calls} calls`);
  }
  process.stdout.write('\n');
  const samplingCalls = calls - callsBefore;
  // The one-off re-sampling jobs (RESAMPLE), each once.
  const resampleRun = {};
  for (const job of RESAMPLE) {
    if (registry.resampled[job.id] || (LIMIT && added >= LIMIT)) continue;
    const from = Date.parse(job.from), to = Math.min(Date.parse(job.to), end), lps = LAUNCHPADS.filter(lp => !job.lps || job.lps.includes(lp.id));
    const hasF1 = new Set(Object.values(registry.tokens).filter(r => fOf(r) === 1).map(r => `${r.lp} ${Math.floor(r.created / HOUR)}`));
    const c0 = calls, a0 = added, r0 = repicked; let hours = 0, skippedF1 = 0, outOfReach = 0, stopped = false;
    for (let s = from; s < to && !stopped; s += HOUR) {
      if (s < oldest) { outOfReach++; continue; }
      hours++;
      for (const lp of lps) {
        if (hasF1.has(`${lp.id} ${s / HOUR}`)) { skippedF1++; continue; }
        if (record(lp, await sampleHour(lp, s))) { stopped = true; break; }
      }
    }
    resampleRun[job.id] = { hours, out_of_reach_hours: outOfReach, launchpad_hours_skipped_followed: skippedF1, added: added - a0, repicked: repicked - r0, calls: calls - c0 };
    if (!stopped) registry.resampled[job.id] = { at: new Date(now).toISOString(), from: job.from, to: job.to, launchpads: lps.map(lp => lp.id), ...resampleRun[job.id] };
    console.log(`Re-sampled ${job.id}: ${hours} hours in reach (${outOfReach} out of reach), ${skippedF1} launchpad-hours left alone (followed from birth), ${added - a0} launches added, ${repicked - r0} already in the registry, ${calls - c0} calls`);
  }
  // The one-off re-sample of the hours sampled at the old rate (RATE): each hour still in reach is drawn once with the
  // new rate's random times and filled up to PER_HOUR. Oldest hours first; an hour is recorded whole or not at all.
  let rateRun = null;
  if (rate && PER_HOUR === rate.per_hour && !registry.resampled[RATE.job] && !(LIMIT && added >= LIMIT)) {
    const led = ((registry.resampling ??= {})[RATE.job] ??= { ranges: [], hours: 0, out_of_reach_hours: 0, launchpad_hours_asked: 0, launchpad_hours_full_already: 0, added: 0, repicked: 0, calls: 0, runs: 0, listing_check: {} });
    const mintsBy = new Map(), keyOf = (lp, created) => `${lp} ${Math.floor(created / HOUR)}`;
    for (const [mint, r] of Object.entries(registry.tokens)) { const k = keyOf(r.lp, r.created); if (!mintsBy.has(k)) mintsBy.set(k, []); mintsBy.get(k).push(mint); }
    const group = (lp, s) => (mintsBy.get(keyOf(lp.id, s)) || []).map(mint => ({ mint, ...registry.tokens[mint] }));
    const mintOf = x => addr(x.pool.relationships?.base_token?.data?.id);
    // The hours of the old rate not done yet: in reach (oldest first), or out of reach for good.
    const todo = []; let outOfReach = 0;
    for (const x of rate.hours_before) for (const [a, b] of gapsIn(led.ranges, Date.parse(x.from), Date.parse(x.to))) for (let s = a; s < b; s += HOUR) { if (s < oldest) outOfReach++; else todo.push(s); }
    todo.sort((x, y) => x - y);
    const c0 = calls, t0 = Date.now(), a0 = added, r0 = repicked, check = {}; let hours = 0, asked = 0, fullAlready = 0, why = null;
    for (const s of todo) {
      if (calls - c0 >= RATE.max_calls) { why = `${RATE.max_calls} calls`; break; }
      if (Date.now() - t0 >= RATE.max_minutes * 60e3) { why = `${RATE.max_minutes} minutes`; break; }
      if (LIMIT && added >= LIMIT) { why = 'the --limit'; break; }
      const draws = [];
      try { // every launchpad's draw for the hour first: a call that fails leaves the hour untouched
        for (const lp of LAUNCHPADS) {
          const g = group(lp, s), sel = fairOf(g), need = PER_HOUR - sel.length;
          if (need <= 0) { fullAlready++; continue; }
          draws.push({ lp, g, sel, need, ...(await drawHour(lp, s)) });
        }
      } catch (e) { why = `a call that failed (${redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 120)})`; break; }
      for (const d of draws) {
        asked++;
        if (d.listed) { // one page held the whole hour: are the launches SHED already holds for it still listed?
          const names = new Set(d.listed.map(mintOf)), c = (check[Math.floor((now - s) / DAY)] ??= { launchpad_hours: 0, held: 0, listed: 0 });
          c.launchpad_hours++; c.held += d.g.length; c.listed += d.g.filter(r => names.has(r.mint)).length;
        }
        const inSel = new Set(d.sel.map(r => r.mint)), key = hourKey(d.lp, s), seen = new Set(), cands = [];
        for (const x of d.picks) {
          const mint = mintOf(x), have = mint ? registry.tokens[mint] : null;
          if (!mint || seen.has(mint) || (have && have.lp !== d.lp.id)) continue;
          seen.add(mint);
          if (inSel.has(mint)) { if (!have.rt) { have.rt = 2; repicked++; } continue; } // in the hour's fair set already: the draw marks it and no place is used
          if (have && have.rt) continue;
          cands.push({ x, mint, have, o: rand01(`${key} ${x.pool.attributes?.address}`) });
        }
        for (const c of cands.sort((a, b) => a.o - b.o).slice(0, d.need)) {
          if (c.have) { c.have.rt = 2; repicked++; continue; } // held but left out until now: the draw brings it in
          registry.tokens[c.mint] = { lp: d.lp.id, launchPool: c.x.pool.attributes.address, created: c.x.created, name: c.x.token.name || c.x.pool.attributes.name, symbol: c.x.token.symbol || '', seen: now, rt: 1 };
          added++; addedBy[d.lp.id] = (addedBy[d.lp.id] || 0) + 1;
          const k = keyOf(d.lp.id, c.x.created); if (!mintsBy.has(k)) mintsBy.set(k, []); mintsBy.get(k).push(c.mint);
        }
      }
      led.ranges = addRange(led.ranges, s, s + HOUR); hours++;
    }
    for (const [age, c] of Object.entries(check)) { const t = (led.listing_check[age] ??= { launchpad_hours: 0, held: 0, listed: 0 }); for (const k of Object.keys(c)) t[k] += c[k]; }
    led.hours += hours; led.out_of_reach_hours = outOfReach; led.launchpad_hours_asked += asked; led.launchpad_hours_full_already += fullAlready;
    led.added += added - a0; led.repicked += repicked - r0; led.calls += calls - c0; led.runs++;
    const left = todo.length - hours;
    rateRun = { hours, hours_left: left, out_of_reach_hours: outOfReach, launchpad_hours_asked: asked, launchpad_hours_full_already: fullAlready, added: added - a0, repicked: repicked - r0, calls: calls - c0, stopped_by: why, done: left === 0, listing_check: check };
    if (left === 0) {
      const spans = rate.hours_before.map(x => [Date.parse(x.from), Date.parse(x.to)]);
      registry.resampled[RATE.job] = { at: new Date(now).toISOString(), from: new Date(Math.min(...spans.map(x => x[0]))).toISOString(), to: new Date(Math.max(...spans.map(x => x[1]))).toISOString(), launchpads: LAUNCHPADS.map(lp => lp.id), ...led };
      delete registry.resampling[RATE.job];
      if (!Object.keys(registry.resampling).length) delete registry.resampling;
    }
    const chk = Object.entries(check).map(([age, c]) => `${age} to ${+age + 1} days old: ${c.listed} of ${c.held} in ${c.launchpad_hours} launchpad-hours`).join('; ');
    console.log(`Rate ${rate.before} to ${PER_HOUR} per launchpad per hour (${RATE.job}): this run ${hours} hours (${asked} launchpad-hours asked, ${fullAlready} already held ${PER_HOUR}), ${added - a0} launches added, ${repicked - r0} already in the registry drawn again, ${calls - c0} calls${why ? `; stopped by ${why}` : ''}. ${left ? `${left} hours left for the next run` : `Done: ${led.hours} hours in ${led.runs} ${led.runs === 1 ? 'run' : 'runs'}, ${led.added} launches added, ${led.calls} calls`}; ${outOfReach} hours out of reach (over ${BACKFILL_DAYS} days old) keep at most ${rate.before}.`);
    console.log(`  Listing check, launchpad-hours where one page held the whole hour, launches SHED already held that CoinGecko still lists: ${chk || 'none asked'} (should be all; a launch not listed was dropped from the listing since SHED sampled it).`);
  }

  // The fair set: every registry launch, at most PER_HOUR per launchpad and UTC hour of launch. Hours sampled
  // before the registry recorded its hours (1 to 2 Dec) were sampled by overlapping runs, up to three times; and the
  // backfill hours re-sampled at random times (RESAMPLE) hold their old picks too. The cap keeps, in this order,
  // launches followed from birth, launches sampled at random times (rt), the launches sampled first, then by a hash of
  // the mint; never by how they did. Thinned launches stay in the registry but are not fetched or shown.
  const sampledFrom = registry.sampled.length ? Date.parse(registry.sampled[0].from) : NaN;
  const regAll = Object.entries(registry.tokens).map(([mint, r]) => ({ mint, ...r })).filter(r => r.created <= now);
  const windowStart = Number.isFinite(sampledFrom) ? Math.min(sampledFrom, ...regAll.map(r => r.created)) : regAll.length ? Math.floor(Math.min(...regAll.map(r => r.created)) / HOUR) * HOUR : now;
  const byHour = new Map();
  for (const r of regAll) { const k = `${r.lp} ${Math.floor(r.created / HOUR)}`; if (!byHour.has(k)) byHour.set(k, []); byHour.get(k).push(r); }
  let picks = [], thinned = 0, replaced = 0, mostInAnHour = 0;
  for (const g of byHour.values()) {
    const sel = fairOf(g), isIn = new Set(sel);
    picks.push(...sel); thinned += g.length - sel.length; mostInAnHour = Math.max(mostInAnHour, sel.length);
    if (g.some(r => r.rt)) replaced += g.filter(r => !isIn.has(r) && !r.rt).length; // old picks a random-time re-sample took the place of
  }
  // Checks on the fair set, in the run log and run.fair_check: no launchpad-hour over the cap, and no launch of the
  // previous snapshot gone (a launch once shown stays).
  const fairMints = new Set(picks.map(r => r.mint));
  let prevShown = null, prevMissing = null;
  try { if (existsSync(OUT)) { const pm = (readSnapshot(OUT, 'skip').tokens || []).map(t => t.m); prevShown = pm.length; prevMissing = pm.filter(m => !fairMints.has(m)).length; } } catch { /* no previous snapshot to compare */ }
  // Launchpad-hours by what they hold (fair_set.launchpad_hours): hours at the new rate holding PER_HOUR or fewer (fewer
  // launched, or fewer were still listed when the hour was re-sampled), and hours still at the old rate (out of reach
  // of the re-sample, or waiting for it).
  const rateDone = registry.resampled[RATE.job]?.ranges || registry.resampling?.[RATE.job]?.ranges || [];
  const hoursOld = new Set();
  if (rate) for (const x of rate.hours_before) for (const [a, b] of gapsIn(rateDone, Date.parse(x.from), Date.parse(x.to))) for (let s = a; s < b; s += HOUR) hoursOld.add(s);
  const heldIn = new Map(); for (const r of picks) { const k = `${r.lp} ${Math.floor(r.created / HOUR)}`; heldIn.set(k, (heldIn.get(k) || 0) + 1); }
  const lpHours = { all: null, by_launchpad: {} }, lpHoursOf = () => ({ hours: 0, at_rate: 0, holding_rate: 0, fewer_than_rate: 0, before_rate: 0 });
  for (const lp of LAUNCHPADS) {
    const o = (lpHours.by_launchpad[lp.id] = lpHoursOf());
    for (const x of registry.sampled) for (let s = Date.parse(x.from); s < Date.parse(x.to); s += HOUR) {
      const n = heldIn.get(`${lp.id} ${s / HOUR}`) || 0; o.hours++;
      if (hoursOld.has(s)) o.before_rate++; else { o.at_rate++; if (n >= PER_HOUR) o.holding_rate++; else o.fewer_than_rate++; }
    }
  }
  const lpWith = LAUNCHPADS.filter(lp => picks.some(r => r.lp === lp.id));
  lpHours.all = lpWith.reduce((t, lp) => { for (const [k, v] of Object.entries(lpHours.by_launchpad[lp.id])) t[k] += v; return t; }, lpHoursOf());
  lpHours.launchpads_counted = lpWith.map(lp => lp.id);
  const rateFrom = !rate ? null : hoursOld.size ? Math.max(...hoursOld) + HOUR : registry.sampled.length ? Date.parse(registry.sampled[0].from) : null;
  const rateInfo = { before: rate ? rate.before : null, from: Number.isFinite(rateFrom) ? new Date(rateFrom).toISOString() : null, changed_at: rate ? rate.at : null,
    hours_before: hoursOld.size, hours_waiting: [...hoursOld].filter(s => s >= oldest).length, done: !rate || !!registry.resampled[RATE.job] };
  picks.sort((a, b) => a.created - b.created);
  if (LIMIT) picks = picks.slice(-LIMIT);
  const launches = new Map(picks.map(r => [r.mint, { mint: r.mint, lp: r.lp, launchPool: r.launchPool, created: r.created, name: r.name, symbol: r.symbol, followed: true, f: fOf(r), rt: r.rt ? 1 : 0,
    pools: Array.isArray(r.pools) ? r.pools.filter(p => typeof p === 'string' && p && p !== r.launchPool) : [], // read on earlier runs (registry)
    lastAlive: Number.isFinite(r.alive) && r.alive <= now ? r.alive : null,                                     // last run that counted it as still trading
    ac: Number.isFinite(r.ac) && r.ac <= now ? r.ac : null,                                                     // last run that counted it as still trading on a reading from Solana
    liqUnder: Number.isFinite(r.liq?.under) && r.liq.under <= now ? r.liq.under : null,                          // first run that read it under the bar (RULES.drop_off_chain)
    cq: typeof r.cq === 'string' && r.cq ? r.cq : null,                                                       // its curve quote, remembered (own market, design edit 67)
    marks: markRecordsOf(r) }]));                                                                               // its readings at the marks (step 3c)
  console.log(`Registry: ${regAll.length} launches (${added} new this run: ${Object.entries(addedBy).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}; ${repicked} already there, picked again at random times); fair set ${launches.size} (${[...launches.values()].filter(t => t.f === 1).length} followed from birth, ${[...launches.values()].filter(t => t.f === 2).length} backfilled; ${[...launches.values()].filter(t => t.rt).length} sampled at random times; ${thinned} left out of the fair set, ${replaced} of them old picks replaced by a random-time re-sample). Sampling took ${samplingCalls} calls for ${slots.length} hours; ${calls} calls so far`);
  console.log(`Fair set: at most ${PER_HOUR} per launchpad per hour${rate ? ` (${rate.before} until the run of ${rate.at}; every hour from ${rateInfo.from} holds up to ${PER_HOUR}; ${rateInfo.hours_before} earlier hours keep up to ${rate.before}, ${rateInfo.hours_waiting} of them still waiting for the re-sample)` : ''}. Launchpad-hours (${lpHours.launchpads_counted.length} launchpads with launches): ${lpHours.all.holding_rate} hold ${PER_HOUR}, ${lpHours.all.fewer_than_rate} hold fewer (fewer launched or listed), ${lpHours.all.before_rate} are from before the rate. Checks: most launches in one launchpad-hour ${mostInAnHour} (should be at most ${rate ? Math.max(PER_HOUR, rate.before) : PER_HOUR}); launches of the previous snapshot not in this fair set: ${prevMissing === null ? 'no previous snapshot' : `${prevMissing} of ${prevShown}`} (should be 0${LIMIT ? '; a --limit run shows only the newest' : ''}).`);

  // 2. Find each token's main pool today. A graduated token moves to a new DEX pool. The same call gives
  //    the token's image, its 24-hour volume and its pools' trade counts, at no extra cost.
  const list = [...launches.values()];
  for (const t of list) { t.mainPool = t.launchPool; t.reserve = 0; t.totalReserve = NaN; t.launchpadDetails = null; t.vol24 = NaN; t.img = null; t.cg = null; t.trades24 = NaN; t.busiest = null; t.inMulti = false; t.topPools = []; t.listed = null; t.topRows = []; t.foreign = new Set(); t.inverted = new Set(); t.vol24Token = NaN; t.mainPn = null; }
  let shapeLogged = false, relShapeLogged = false;
  const imgCount = { url: 0, placeholder: 0, none: 0 }, imgHosts = new Map();
  for (const group of chunk(list, 30)) {
    const res = await cg(`/onchain/networks/solana/tokens/multi/${group.map(t => t.mint).join(',')}`, { include: 'top_pools' });
    if (!shapeLogged && res?.data?.[0]) { // field names checked, not guessed (step 3 relies on volume_usd.h24)
      const a = res.data[0].attributes || {};
      const pa = (res.included || []).find(x => x.type === 'pool')?.attributes || {};
      console.log(`tokens/multi token attributes: ${Object.keys(a).join(', ')}; volume_usd: ${JSON.stringify(Object.keys(a.volume_usd || {}))}`);
      console.log(`tokens/multi top_pools attributes: ${Object.keys(pa).join(', ')}; transactions.h24: ${JSON.stringify(Object.keys(pa.transactions?.h24 || {}))}`);
      shapeLogged = true;
    }
    // the whole pool objects: their relationships say which side of each pool the token is on (own market, below)
    const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
    if (!relShapeLogged && pools.size) { // field names checked, not guessed: the own-market rule reads base_token and quote_token here
      const x = pools.values().next().value;
      console.log(`tokens/multi top_pools relationships: ${Object.keys(x.relationships || {}).join(', ') || 'none'}`);
      relShapeLogged = true;
    }
    for (const tok of res?.data || []) {
      const t = launches.get(tok.attributes?.address || addr(tok.id));
      if (!t) continue;
      t.inMulti = true; // tokens/multi returned it (the dead-pool test asks which dead tokens it leaves out)
      const objs = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean);
      t.topRows = objs.map(x => poolRow(x, t.mint));
      // Token-level 24-hour volume, as CoinGecko gives it (every pool the token is in, both sides). NaN if missing, and
      // then the token is always refetched. t.vol24, its own pools' share, is set by ownPools().
      t.vol24Token = parseFloat(tok.attributes?.volume_usd?.h24);
      ownPools(t);
      let trades = NaN, busy = null;
      for (const x of objs) {
        const p = x.attributes || {};
        if (!p.address || t.foreign.has(p.address)) continue; // another token's market: not its trades (own market)
        t.topPools.push({ address: p.address, vol24: parseFloat(p.volume_usd?.h24) || 0 }); // h24High reads their candles
        const tx = p.transactions?.h24;
        if (tx && Number.isFinite(+tx.buys) && Number.isFinite(+tx.sells)) {
          const n = +tx.buys + +tx.sells;
          trades = (Number.isFinite(trades) ? trades : 0) + n;
          // distinct buyers and sellers can't be added across pools (one wallet may trade in two): the busiest pool's
          if (!busy || n > busy.trades) busy = { trades: n, buyers: asCount(tx.buyers), sellers: asCount(tx.sellers), traders: asCount(tx.unique_traders) };
        }
      }
      t.trades24 = trades; // trades in the last 24 hours in the pools tokens/multi lists, its top pool (NaN if it doesn't say)
      t.busiest = busy;    // that pool's trades, buyers and sellers: the warning signs' facts only where the token's own list of pools wasn't read (tradeFacts)
      // Token-level liquidity across all its pools (RULES.liquidity_from), and the launchpad record (logged only).
      t.totalReserve = parseFloat(tok.attributes?.total_reserve_in_usd);
      t.launchpadDetails = tok.attributes?.launchpad_details ?? null;
      t.img = imageUrl(tok.attributes?.image_url);
      // the token's CoinGecko coin page id, if it has one (most launchpad tokens don't); the card links to it
      t.cg = coinId(tok.attributes?.coingecko_coin_id);
      const raw = tok.attributes?.image_url;
      if (t.img) { imgCount.url++; const h = t.img.split('/').slice(0, 4).join('/'); imgHosts.set(h, (imgHosts.get(h) || 0) + 1); }
      else if (typeof raw === 'string' && /missing\.png/.test(raw)) imgCount.placeholder++;
      else imgCount.none++;
    }
  }
  // The liquidity rule B judges (RULES.liquidity_from), as far as CoinGecko gives it: its figure for the main pool
  // where it is at liquidity_unknown_below_usd or over (lq 'pool'); under that, or for a token tokens/multi leaves
  // out, lq 'unknown'. That is final only for a token under the volume bar. Step 3b reads the pools on Solana for
  // every fetched token at the volume bar and judges it again (lq 'chain', or RULES.liquidity_precedence if the read
  // fails). liqCg keeps CoinGecko's figure beside whatever the rule ends up using.
  for (const t of list) {
    t.liq = t.inMulti ? t.reserve : NaN; t.liqCg = t.liq;
    ({ lq: t.lq, liq: t.liq } = judgeLiquidity({ reported: t.liq, unknownBelow: RULES.liquidity_unknown_below_usd, bar: RULES.alive_reserve_usd }));
    t.lqw = null; t.lqm = null;
  }
  console.log(`Main pools found, ${calls} calls`);
  console.log(`Token images: ${imgCount.url} with an image, ${imgCount.placeholder} missing.png placeholders, ${imgCount.none} with none; URL starts: ${[...imgHosts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, n]) => `${h} (${n})`).join(', ') || 'none'}`);
  console.log(`Mint endings (the wallet lookup maps them to launchpads): ${LAUNCHPADS.filter(lp => !lp.empty).map(lp => {
    const ms = list.filter(t => t.lp === lp.id), ends = new Map();
    ms.forEach(t => ends.set(t.mint.slice(-4), (ends.get(t.mint.slice(-4)) || 0) + 1));
    const top = [...ends].sort((a, b) => b[1] - a[1])[0];
    return `${lp.id}: ${top ? `"${top[0]}" ${top[1]}/${ms.length}` : 'none'}`;
  }).join('; ')}`);

  // 3. Trading history: 4-hour candles from launch to now (RULES.history_from). The token chart reads only the
  //    token's "most liquid" pool (CoinGecko docs) and doesn't say which; where a launch's pools all report about $0
  //    of liquidity that pick is arbitrary and changes from run to run (3 Dec: one quiet launch read "Never really
  //    traded", peak $0, at 18:33 UTC and "Trading dried up", peak $65,842, at 18:49). So a launch known to have more
  //    than one pool also has each of them read by address, the same pools on every fetch (knownPools), and the
  //    history is the chart plus every pool that isn't the chart's own (addPool): the same sum whichever pool the
  //    chart read. A launch with one pool is read from its chart alone, as before. The launch's pools come from
  //    CoinGecko's own list for the token (listPools), since tokens/multi names only its top pool.
  const limit = Math.min(1000, Math.ceil((now - windowStart) / CANDLE) + 12); // back to the oldest launch in the fair set
  // invert: the launch is CoinGecko's quote token of this pool, one of its own (its curve quote's pair, own market): the
  // candles are asked for the quote token (CoinGecko's OHLCV parameter token=quote), so their prices are the launch's; the
  // volume is the pool's either way. If CoinGecko refuses the parameter, the pool is read as before (prices then the
  // other token's) and counted in inverted_param_failed.
  const poolRows = async (pool, invert = false) => {
    const q = { aggregate: 4, limit, currency: 'usd' };
    if (invert) {
      poolRun.inverted_pools++;
      try { return (await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`, { ...q, token: 'quote' }))?.data?.attributes?.ohlcv_list || []; }
      catch (e) { poolRun.inverted_param_failed++; if (poolRun.inverted_param_failed <= 2) console.log(`\nOHLCV with token=quote refused, read as before: ${redactUrl(e)}`); }
    }
    return (await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`, q))?.data?.attributes?.ohlcv_list || [];
  };
  // The pools read by address for a launch, in order: its launch pool and the pools the registry remembers (always,
  // so a history can't lose a pool it once held), then its main pool and the pools CoinGecko lists for the token now
  // (listed, in CoinGecko's order), while the launch has fewer than POOLS.read_max.
  // Never a pool that is another token's market (own market, RULES.own_market): its candles are that token's trading.
  const knownPools = (t, listed = []) => {
    const mine = p => p && !t.foreign.has(p);
    const kept = [...new Set([t.launchPool, ...t.pools].filter(mine))];
    const more = [t.mainPool, ...[...t.topPools].sort((a, b) => b.vol24 - a.vol24).map(p => p.address), ...listed].filter(mine);
    const all = [...new Set([...kept, ...more])], take = all.slice(0, Math.max(kept.length, POOLS.read_max));
    poolRun.over_read_max += all.length - take.length;
    return take;
  };
  // run.pools: launches = fetched launches with pools read by address in history(); read = pool calls (h24High's too);
  // added = pools whose candles were added; chart_own = pools left out as the token chart's own; empty = pools with no
  // trading in reach (a pool CoinGecko no longer serves counts here), remembered_empty = those the registry had kept;
  // chart_unmatched = launches whose chart traded over $1 yet matched none of their pools (it stays in the sum).
  // lists = pool-list calls answered; list_none = of those, tokens CoinGecko listed no pool for (404 or an empty list);
  // list_failed = list calls that failed (the launch is read from the pools already known); list_stopped = the run gave
  // up listing after POOLS.list_stop_after_failures failures in a row; list_not_asked = launches fetched after that;
  // listed_new = pools the lists named that SHED didn't know (not the launch pool, a remembered pool or the main pool);
  // over_read_max = known pools not read because the launch already had POOLS.read_max.
  // listed_pools = pools named by the lists; listed_as_quote = of those, pools where the launch token is the quote
  // token (CoinGecko's candles for such a pool carry the other token's prices; the volume is the pool's either way);
  // listed_side_unknown = pools whose reply names the token as neither side, or names no tokens.
  // Own market (RULES.own_market): foreign_launches = fetched launches with a pool that is another token's market (left
  // out of everything), foreign_pools = those pools, foreign_volume_usd = their 24-hour volume taken off the token's
  // volume_usd.h24; chart_skipped = launches read from their own pools by address only (CoinGecko's token chart might
  // read the foreign pool); main_moved = launches whose main pool is not CoinGecko's top pool because that one is foreign;
  // inverted_pools = own pools CoinGecko names with the launch as the quote (its curve quote's pair), whose candles are
  // asked with token=quote so their prices are the launch's; inverted_param_failed = such calls refused, read without it.
  const poolRun = { launches: 0, read: 0, added: 0, chart_own: 0, empty: 0, remembered_empty: 0, chart_unmatched: 0, lists: 0, list_none: 0, list_failed: 0, list_stopped: false, list_not_asked: 0, listed_new: 0, over_read_max: 0, listed_pools: 0, listed_as_quote: 0, listed_side_unknown: 0,
    foreign_launches: 0, foreign_pools: 0, foreign_volume_usd: 0, chart_skipped: 0, main_moved: 0, inverted_pools: 0, inverted_param_failed: 0 };
  // Every pool CoinGecko lists for the token now: /onchain/networks/solana/tokens/{address}/pools, first page (up to
  // 20 pools, CoinGecko's default order), pool addresses only. [] when CoinGecko lists none (404) or the call fails: a
  // failed list never stops the run, because the pools the registry remembers are read either way; it is counted, and
  // after POOLS.list_stop_after_failures in a row the run stops asking.
  const isPoolAddr = a => typeof a === 'string' && /^[A-Za-z0-9]{8,64}$/.test(a); // letters and digits only: it goes into a request path
  let listFailsInARow = 0, listShapeLogged = false;
  const listPools = async t => {
    if (poolRun.list_stopped) { poolRun.list_not_asked++; return []; }
    let res;
    try {
      res = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(t.mint)}/pools`);
      if (res !== null && !Array.isArray(res?.data)) throw new Error('pool list had no data array');
    } catch (e) {
      poolRun.list_failed++;
      if (poolRun.list_failed <= 3) console.log(`\nPool list failed, launch read from the pools already known: ${redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 160)}`);
      if (++listFailsInARow >= POOLS.list_stop_after_failures) { poolRun.list_stopped = true; console.log(`\nPool lists stopped after ${listFailsInARow} failures in a row: the launches left are read from the pools already known.`); }
      return [];
    }
    listFailsInARow = 0; poolRun.lists++;
    const rows = res?.data || [];
    if (!listShapeLogged && rows[0]) { // field names checked, not guessed
      console.log(`\ntokens/pools: ${rows.length} pools in the first list; attributes: ${Object.keys(rows[0].attributes || {}).join(', ')}; relationships: ${Object.keys(rows[0].relationships || {}).join(', ')}`);
      listShapeLogged = true;
    }
    const out = [...new Set(rows.map(p => p?.attributes?.address).filter(isPoolAddr))];
    if (!out.length) poolRun.list_none++;
    // Each listed pool's own 24-hour figures, for the warning signs (tradeFacts) and the log: same reply, no call.
    t.listed = out.map(a => listedPool(rows.find(p => p?.attributes?.address === a), t.mint));
    poolRun.listed_pools += t.listed.length;
    poolRun.listed_as_quote += t.listed.filter(p => p.side === 'quote').length;
    poolRun.listed_side_unknown += t.listed.filter(p => p.side === null).length;
    const known = new Set([t.launchPool, t.mainPool, ...t.pools]);
    poolRun.listed_new += out.filter(p => !known.has(p)).length;
    return out;
  };
  const recent = now - WINDOW; // candles starting at or after this lie inside the last 24 hours
  const recent28 = now - WINDOW - CANDLE; // candles starting at or after this hold all of the last 24 hours (24 to 28 hours)
  const V = RULES.volume_24h_usd;
  // [timestamp s, open, high, low, close, volume] rows to [[start ms, { v, h, c }], ...] by start, from the candle before launch.
  const toSeries = (rows, t, into = new Map()) => {
    for (const [ts, , h, , c, v] of rows) {
      const k = ts * 1000; if (k < t.created - CANDLE) continue;
      const cur = into.get(k) || { v: 0, h: 0, c };
      cur.v += +v; cur.h = Math.max(cur.h, +h); cur.c = +c; into.set(k, cur);
    }
    return [...into.entries()].sort((a, b) => a[0] - b[0]);
  };
  // The figures read from the candles: the 24-hour and 28-hour sums and the last candle at which the trailing 24 hours held the bar.
  const measure = t => {
    t.candle24 = t.candles.filter(([ts]) => ts >= recent).reduce((s, [, x]) => s + x.v, 0); // 20 to 24 hours of candles
    t.candle28 = t.candles.filter(([ts]) => ts >= recent28).reduce((s, [, x]) => s + x.v, 0); // 24 to 28 hours: an upper bound
    t.qualified = lastQualified(t.candles, now); // start of that candle, or null if the 24 hours never held the bar
    const traded = t.candles.filter(([, x]) => x.v > 0).pop();
    t.lastTradeCandle = traded ? traded[0] : null; // start of the last candle with any trade (dead-pool test)
  };
  // Candles only: the series and the figures above. Status, drop-off and loosening wait for finalize(), once the
  // run has decided which 24-hour figure to use.
  const history = async t => {
    // Its pools first: their sides decide its own market (RULES.own_market) before any candle is read.
    const listed = await listPools(t);
    const mainBefore = t.mainPool;
    ownPools(t);
    t.topPools = t.topRows.filter(r => r.address && !t.foreign.has(r.address)).map(r => ({ address: r.address, vol24: Number.isFinite(r.vol24) ? r.vol24 : 0 })); // its own, as the list now tells
    if (t.mainPool !== mainBefore && t.inMulti) { // CoinGecko's figure for its own main pool, judged as in step 2
      t.liq = t.reserve; t.liqCg = t.liq;
      ({ lq: t.lq, liq: t.liq } = judgeLiquidity({ reported: t.liq, unknownBelow: RULES.liquidity_unknown_below_usd, bar: RULES.alive_reserve_usd }));
    }
    if (t.foreign.size) { poolRun.foreign_launches++; poolRun.foreign_pools += t.foreign.size; poolRun.foreign_volume_usd += Number.isFinite(t.vol24Token) && Number.isFinite(t.vol24) ? t.vol24Token - t.vol24 : 0; }
    if (t.topRows.length && t.foreign.has(t.topRows.reduce((a, b) => (!a || b.reserve > a.reserve ? b : a), null)?.address)) poolRun.main_moved++;
    // CoinGecko's token chart reads the token's "most liquid" pool, which may be the foreign one: with a foreign pool
    // known, the launch is read from its own pools by address only.
    const res = t.foreign.size ? (poolRun.chart_skipped++, null) : await cg(`/onchain/networks/solana/tokens/${t.mint}/ohlcv/hour`, { aggregate: 4, limit, currency: 'usd' });
    const rows = res?.data?.attributes?.ohlcv_list; // [timestamp, open, high, low, close, volume]; none if the chart is unavailable
    t.chart = toSeries(rows || [], t); // the token chart's own series: one pool, CoinGecko's pick
    t.candles = t.chart;               // in memory only, never written
    t.poolsRead = []; t.chartPool = null; // pools read by address this run; the one whose candles are the chart's
    t.poolsTraded = [];                   // of those, the pools with any trading in reach
    const pools = knownPools(t, listed);
    if (!rows || pools.length > 1) {
      poolRun.launches++;
      for (const pool of pools) await addPool(t, pool);
      if (!t.chartPool && t.chart.reduce((n, [, x]) => n + x.v, 0) > 1) poolRun.chart_unmatched++;
    }
    t.fetched = true;
    measure(t);
  };
  // A reused launch whose drop-off a reading from Solana moves (RULES.drop_off_chain): fetched again, so finalize() counts
  // its peak, series and pale phase up to the new date. If a call fails, it keeps the reused figures and only its dates
  // move (redate).
  let refetched = 0, refetchFailed = 0;
  const refetch = async t => {
    try { await history(t); t.reused = false; reused--; refetched++; }
    catch (e) { refetchFailed++; if (refetchFailed <= 3) console.log(`\nA reused launch could not be fetched again, only its dates move: ${redactUrl(e)}`); }
  };
  const redate = t => {
    const d = adjustDeath(t, t.death);
    if (!(d < t.death - 60e3)) return;
    t.death = d; t.loose = Math.min(t.loose ?? d, d); t.held = false; t.chainDated = true; t.cause = chainCause(t, d);
  };
  // volume_usd.h24 is not backed by the candles: at the bar, and more than h24_max_over_candles times what the
  // candles show for the last 28 hours. Under that factor, the token's other pools and the moment between the two
  // reads can explain the gap; over it, the figure is not believed on its own.
  const h24High = t => Number.isFinite(t.vol24) && t.vol24 >= V && t.vol24 > RULES.h24_max_over_candles * t.candle28;
  // Two series from the same pool (the token chart read it already): totals within 2% and the same busiest candle.
  const samePool = (a, b) => {
    const sum = s => s.reduce((n, [, x]) => n + x.v, 0), top = s => s.reduce((m, c) => (c[1].v > (m?.[1].v ?? -1) ? c : m), null)?.[0];
    const sa = sum(a), sb = sum(b);
    return Math.abs(sa - sb) <= 0.02 * Math.max(sa, sb) + 1 && top(a) === top(b);
  };
  // Reads one pool's candles by its address and adds them to the launch's history; true when added. Left out: a pool
  // with no trading in reach, and the token chart's own pool, which is already in the sum. Each pool is compared with
  // the chart alone (not with the running sum, which let the chart's pool in a second time once another pool had been
  // added), and only the first pool that matches is taken as the chart's.
  const addPool = async (t, pool) => {
    const series = toSeries(await poolRows(pool, t.inverted.has(pool)), t);
    t.poolsRead.push(pool); poolRun.read++;
    if (!series.some(([, x]) => x.v > 0)) { poolRun.empty++; if (t.pools.includes(pool)) poolRun.remembered_empty++; return false; }
    t.poolsTraded.push(pool);
    if (!t.chartPool && samePool(series, t.chart)) { t.chartPool = pool; poolRun.chart_own++; return false; }
    const into = new Map(t.candles.map(([k, x]) => [k, { ...x }]));
    for (const [k, x] of series) { const cur = into.get(k) || { v: 0, h: 0, c: x.c }; cur.v += x.v; cur.h = Math.max(cur.h, x.h); into.set(k, cur); }
    t.candles = [...into.entries()].sort((a, b) => a[0] - b[0]); poolRun.added++;
    return true;
  };
  // The drop-off rule B gives a token that is not still trading (see RULES): from its candles, and never before the
  // last run that counted it as still trading (t.lastAlive, from the registry).
  // Then dated from the chain where SHED measured it under the bar earlier (adjustDeath, RULES.drop_off_chain).
  const candleDeath = t => Math.min(now, Math.max(t.created + HOUR, t.qualified !== null ? t.qualified + CANDLE : t.created + HOUR));
  const tradeDeath = t => Math.max(candleDeath(t), Math.min(now, t.lastAlive ?? 0));
  const deathOf = t => adjustDeath(t, tradeDeath(t));
  const finalize = t => {
    const alive = stillTrading(t);
    const death = alive ? null : deathOf(t);
    const life = t.candles.filter(([ts]) => death === null || ts < death);
    const maxHigh = Math.max(0, ...life.map(([, x]) => x.h));
    const lastClose = life.length ? life[life.length - 1][1].c : 0;
    // Left its launch pool: its main pool is another one, or another of its pools has traded. CoinGecko's pick of the
    // main pool moves where every pool reports about $0 (3 Dec 21:26 UTC: 4 Meteora launches went back to "Stalled on
    // the bonding curve" because the pick returned to their launch pool), so the pick alone doesn't decide the label.
    const graduated = (t.mainPool && t.mainPool !== t.launchPool) || (t.poolsTraded || []).some(p => p !== t.launchPool);
    t.alive = alive; t.death = death;
    // dated at the last run that saw it trading, later than its candles say (not when the chain dated it earlier)
    t.held = !alive && !!t.lastAlive && death - candleDeath(t) > 60e3 && Math.abs(death - Math.min(now, t.lastAlive)) < 60e3;
    t.chainDated = !alive && death < tradeDeath(t) - 60e3; // dated from the chain (RULES.drop_off_chain)
    t.tdeath = alive ? null : tradeDeath(t);                 // from trading alone (Dt in the snapshot)
    t.peak = Math.max(0, ...life.map(([, x]) => x.v));
    // Loose from the end of the last candle at or above the bar, never after the drop-off; the launch if no candle reached it.
    const bar = Math.max(LOOSE.min_candle_usd, LOOSE.share_of_peak * t.peak);
    const lastStrong = life.filter(([, x]) => x.v >= bar).pop();
    t.loose = alive ? null : !lastStrong ? t.created : Math.min(death, Math.max(t.created, lastStrong[0] + CANDLE));
    t.series = downsample(life.map(([, x]) => x.v), 48);
    t.cause = alive ? null
      : t.chainDated ? chainCause(t, death) // under the bar on SHED's reading before its trading stopped
      : Number.isFinite(t.v24) && t.v24 >= V ? liquidityCause(t) // only liquidity fails
      : t.qualified === null ? (t.lastAlive ? 'Trading dried up' : 'Never really traded') // never "never" of a launch a run counted as still trading
      : !graduated ? 'Stalled on the bonding curve'
      : maxHigh > 0 && lastClose / maxHigh < 0.05 ? 'Price fell over 95%'
      : 'Trading dried up';
  };
  // A token can reuse last run's result when it had dropped off (finally, see loadPrevious) and the previous run's
  // v24 plus this run's volume_usd.h24 is under the bar: every 24-hour window that has changed since lies inside
  // those two 24-hour spans, so none can have reached the bar, and this run's figure keeps it from trading now.
  // So reuse never turns a token that is still trading under rule B into a dropped-off one, nor moves its D.
  const canReuse = t => {
    const p = prev.get(t.mint);
    return !!p && Number.isFinite(t.vol24) && Number.isFinite(p.v24) && p.v24 + 1 + t.vol24 < V; // +1: v24 is stored rounded
  };
  // An audit slice of the candidates (5%, at least 50, at most REUSE_AUDIT.max) is fetched anyway, so the check below always tests
  // the very tokens being reused, even on a run where few others are fetched.
  const candidates = list.filter(canReuse);
  const audit = new Set(evenly(candidates, Math.min(REUSE_AUDIT.max, Math.max(REUSE_AUDIT.min, Math.ceil(REUSE_AUDIT.share * candidates.length)))));
  const later = candidates.filter(t => !audit.has(t)), first = list.filter(t => !canReuse(t) || audit.has(t));
  let done = 0;
  const tick = () => { if (++done % 50 === 0) process.stdout.write(`\rHistories: ${done}/${list.length}, ${calls} calls`); };
  for (const t of first) { await history(t); tick(); }
  // volume_usd.h24 too high (data-analyst, 2 Dec): for each fetched token whose volume_usd.h24 the candles don't
  // back, read its launch pool, main pool and other top pools not read yet (busiest first, 3 at most) and add each
  // one that isn't the token chart's own. Still not backed: the token is judged on its candles (t.h24Unbacked).
  const high = first.filter(h24High), h24HighRun = { flagged: high.length, pools_read: 0, pools_added: 0, backed: 0, not_backed: 0, not_backed_by_launchpad: {}, no_longer_trading: 0, no_longer_trading_by_launchpad: {} };
  for (const t of high) {
    const tops = [...t.topPools].sort((a, b) => b.vol24 - a.vol24).map(p => p.address);
    for (const pool of [...new Set([t.launchPool, t.mainPool, ...tops].filter(Boolean))].filter(p => !t.poolsRead.includes(p)).slice(0, 3)) {
      h24HighRun.pools_read++;
      if (await addPool(t, pool)) h24HighRun.pools_added++;
    }
    measure(t);
    if (!h24High(t)) { h24HighRun.backed++; continue; }
    t.h24Unbacked = true; h24HighRun.not_backed++;
    h24HighRun.not_backed_by_launchpad[t.lp] = (h24HighRun.not_backed_by_launchpad[t.lp] || 0) + 1;
    if (liqOk(t) && t.candle24 < V) { // still trading on volume_usd.h24, not on its candles (before step 3b, so on CoinGecko's liquidity figure: a token it reports under $10 counts here whatever its pools hold)
      h24HighRun.no_longer_trading++;
      h24HighRun.no_longer_trading_by_launchpad[t.lp] = (h24HighRun.no_longer_trading_by_launchpad[t.lp] || 0) + 1;
    }
  }
  console.log(`\nvolume_usd.h24 not backed by candles: ${high.length} fetched tokens had volume_usd.h24 of $${V} or more and over ${RULES.h24_max_over_candles} times their 4-hour candles of the last 28 hours. Read ${h24HighRun.pools_read} of their pools' candles and added ${h24HighRun.pools_added}; then ${h24HighRun.backed} backed, ${h24HighRun.not_backed} judged on their candles (${Object.entries(h24HighRun.not_backed_by_launchpad).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}), of which ${h24HighRun.no_longer_trading} would have been still trading on volume_usd.h24 (${Object.entries(h24HighRun.no_longer_trading_by_launchpad).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}). ${calls} calls`);
  // The check behind the reuse, on tokens fetched anyway: of those whose volume_usd.h24 was under the bar, how
  // many had candles summing to the bar in the last 24 hours? Those candles lie inside the 24 hours volume_usd.h24
  // covers, so the answer should be 0. If the field is missing or the check fails, nothing is reused.
  // Audit: a candidate fetched anyway comes out different if its candles would make it still trading (liquidity
  // and candle sum at the bars) or give another drop-off time than last run's.
  const withH24 = list.filter(t => Number.isFinite(t.vol24)).length;
  const tested = first.filter(t => Number.isFinite(t.vol24) && t.vol24 < V);
  const contradicts = tested.filter(t => t.candle24 >= V).length;
  const auditWrong = [...audit].filter(t => (liqOk(t) && t.candle24 >= V) || Math.abs(deathOf(t) - adjustDeath(t, prev.get(t.mint).death)) > 60e3).length;
  const h24Ok = withH24 >= 0.5 * list.length && tested.length >= 30 && contradicts <= REUSE_MAX_CONTRADICTIONS * tested.length
    && auditWrong <= REUSE_AUDIT.max_changed * audit.size;
  // How the two 24-hour figures compare where both exist and the candles traded at least the bar.
  const both = first.filter(t => Number.isFinite(t.vol24) && t.candle24 >= V);
  const ratios = both.map(t => t.vol24 / t.candle24).sort((a, b) => a - b);
  const below = both.filter(t => t.vol24 < 0.9 * t.candle24).length;
  console.log(`\nvolume_usd.h24 present for ${withH24}/${list.length} tokens. Check: ${contradicts} of ${tested.length} fetched tokens with volume_usd.h24 under $${V} had 4-hour candles summing to $${V} or more in the last 24 hours (should be 0; allowed ${Math.floor(REUSE_MAX_CONTRADICTIONS * tested.length)}). Where candles traded $${V}+ in the last 24 hours (${both.length} tokens): volume_usd.h24 / candle sum median ${ratios.length ? ratios[Math.floor(ratios.length / 2)].toFixed(2) : '-'}, ${below} under 0.9. ${h24Ok ? 'Trusted: reusing' : 'Not trusted: refetching'} ${later.length} quiet dropped-off tokens. Audit: ${audit.size} candidates fetched anyway, ${auditWrong} came out different from last run (should be 0).`);
  let reused = 0;
  for (const t of later) {
    if (h24Ok) {
      const p = prev.get(t.mint);
      // Times come back from the previous snapshot rounded to 4 decimals of a day (about 9 seconds): keep L <= S <= D.
      t.alive = false; t.death = Math.max(t.created, p.death); t.loose = Math.min(t.death, Math.max(t.created, p.loose ?? t.created));
      t.cause = p.cause; t.peak = p.peak; t.series = p.series;
      t.held = !!t.lastAlive && Math.abs(t.death - t.lastAlive) < 60e3; // reused: the drop-off it had, held or not
      t.tdeath = Math.max(t.created, Number.isFinite(p.tdeath) ? p.tdeath : p.death); // its drop-off from trading alone
      t.reused = true;
      reused++; tick();
    } else { await history(t); tick(); }
  }
  // Reused drop-offs through the chain dating (RULES.drop_off_chain; the previous run applied it already, so this moves
  // only a drop-off a reading made since then moves). A reused launch whose drop-off moves is fetched again, so its
  // peak, series and pale phase are counted up to the new date from its candles.
  const moved = list.filter(t => t.reused && adjustDeath(t, t.death) < t.death - 60e3);
  for (const t of moved) { await refetch(t); if (!t.fetched) redate(t); }
  // v24: USD traded in the 24 hours before now, the figure rule B judges. volume_usd.h24 when the check above
  // trusts it (it covers exactly 24 hours and exists for every token, reused or not); otherwise the sum of the
  // 4-hour candles that started in the last 24 hours, which covers 20 to 24 hours and so can come out a little low.
  // It must also not undercount: the candles it is compared with lie inside its 24 hours, so it should rarely
  // come out under them (allowing 10% for the two being read a moment apart). Nor overcount: a token whose
  // volume_usd.h24 the candles don't back (h24Unbacked, above) always uses its candles.
  const v24Ok = h24Ok && (both.length < 20 || below <= 0.05 * both.length);
  let fromH24 = 0, fromCandles = 0;
  for (const t of list) {
    if (v24Ok && Number.isFinite(t.vol24) && !t.h24Unbacked) { t.v24 = t.vol24; fromH24++; }
    else if (t.fetched) { t.v24 = t.candle24; fromCandles++; }
    else if (Number.isFinite(t.vol24)) { t.v24 = t.vol24; fromH24++; } // reused, so under the bar either way
    else t.v24 = null;
  }
  // 3b. Liquidity read on Solana (RULES.liquidity_onchain), now that v24 is settled: for every fetched token at the
  //     volume bar (a token at the bar is never reused, so that is every token at the bar). A read that fails is
  //     judged by RULES.liquidity_precedence, and if the whole step stops, every token at the bar is judged as a failed
  //     read (never a pass on CoinGecko's figure alone). Only an RPC that answers none of the read stops the run (below).
  let onchainRun;
  try { onchainRun = await onchainStep(list.filter(t => t.fetched), registry, now, { prices: quotePrices, pricesFrom: 'CoinGecko /onchain/simple/networks/solana/token_price' }); }
  catch (e) {
    onchainRun = { ...onchainBlank(), error: redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 160) };
    // every fetched token at the volume bar, also one the step had judged before it stopped: one way of counting
    const why = 'not read: the read on Solana stopped';
    for (const t of list) {
      if (!t.fetched || !(Number.isFinite(t.v24) && t.v24 >= V)) continue;
      const j = judgeLiquidity({ reported: t.liqCg, read: { ok: false, reason: why }, last: registry.tokens[t.mint]?.liq, mainPool: t.mainPool, unknownBelow: RULES.liquidity_unknown_below_usd, bar: RULES.alive_reserve_usd });
      t.lq = j.lq; t.liq = j.liq; t.lqw = j.lqw ?? null; t.lqm = j.lqm ?? null;
      onchainRun.at_volume_bar++; onchainRun.asked++; onchainRun.failed++; onchainRun.failed_by_reason[why] = (onchainRun.failed_by_reason[why] || 0) + 1;
      if (j.lq === 'chain') onchainRun.remembered++; else if (j.lq === 'pool') onchainRun.coingecko_under_bar++; else onchainRun.unknown++;
    }
    console.log(`\nLiquidity on Solana: the step stopped (${onchainRun.error}); ${onchainRun.failed} tokens at the volume bar judged as a failed read: ${onchainRun.remembered} keep an earlier reading under the bar, ${onchainRun.coingecko_under_bar} stay under the bar on CoinGecko's figure, ${onchainRun.unknown} are liquidity unknown.`);
  }
  // The Solana RPC answered none of the read (no reading, no reply with a slot, its calls failed): every token at the
  // bar would be "liquidity unknown" or an old reading, and the page would say none is still trading because the RPC
  // was down. Stop before anything is written, so data/snapshot.json and data/registry.json stay as the last good run
  // left them (the workflow then commits nothing). A token whose own read fails is still judged as above.
  if (onchainRun.asked > 0 && onchainRun.read === 0 && onchainRun.slot === null && onchainRun.rpc_failed > 0)
    throw new Error(`the Solana RPC answered none of the liquidity read (${Object.keys(onchainRun.failed_by_reason).join('; ')}); nothing written, the last snapshot stays`);
  // Status, drop-off and loosening for every fetched token, judged on the same v24 the snapshot writes.
  for (const t of list) if (t.fetched) finalize(t);
  process.stdout.write('\n');
  // 3c. Liquidity at the marks (RULES.liquidity_at_mark; markStep): the launches that lasted to a mark by trading,
  //     read on Solana as they were at it. Nothing here can stop the snapshot: a crash leaves every launch as it was
  //     (no new reading), and the error is logged without the RPC URL. Then every drop-off a new reading moves is
  //     dated again: a fetched launch through finalize(), a reused one fetched first.
  let marksRun;
  try {
    marksRun = await markStep(list, registry, now, { dayOf: ts => +((ts - windowStart) / DAY).toFixed(4), price: (mint, at) => markPrice(mint, at), priceFrom: 'CoinGecko: /coins/{id}/market_chart/range for SOL, USDC and USDT; /onchain/networks/solana/tokens/{address}/ohlcv/hour, then the OHLCV of its top pools, for any other quote token' });
  } catch (e) {
    marksRun = { ...markBlank(), error: redactUrl(e) };
    console.log(`\nLiquidity at the marks: the step stopped (${marksRun.error}); no launch was given a new reading this run.`);
  }
  try {
    let redated = 0;
    for (const t of list) {
      if (t.alive || t.death === null || !(adjustDeath(t, t.death) < t.death - 60e3)) continue;
      if (t.reused) await refetch(t);
      if (t.fetched) finalize(t); else redate(t);
      redated++;
    }
    marksRun.redated = redated;
  } catch (e) { marksRun.redate_error = redactUrl(e); console.log(`\nLiquidity at the marks: dating again stopped (${marksRun.redate_error}).`); }
  marksRun.refetched = refetched; marksRun.refetch_failed = refetchFailed;
  console.log(`Reused ${reused} dropped-off tokens from the previous snapshot (no history call), fetched ${list.length - reused}. v24 from volume_usd.h24: ${fromH24}, from candles: ${fromCandles}. ${calls} calls`);

  // 4. Write the snapshot and the registry. Times in the snapshot are days after window_start (4 decimals);
  //    rule_check counts on those rounded days, as the page does, so the page reproduces it exactly.
  //    The registry first gets what this run learned about each launch it fetched: the pools read by address (read
  //    again on every later fetch) and, for a launch counted as still trading, this run's time (its drop-off is never
  //    dated before it). Launches reused from the previous snapshot keep what they had.
  let poolsKept = 0, poolsOver = 0;
  for (const t of list) {
    const r = registry.tokens[t.mint];
    if (!r || !t.fetched) continue;
    const all = [...new Set([...t.pools, ...t.poolsRead.filter(p => p !== t.launchPool)])].filter(p => !t.foreign.has(p)), keep = all.slice(0, POOLS.remember_max);
    if (t.cq && r.cq !== t.cq) r.cq = t.cq; // its curve quote, for a run whose pool list fails (own market)
    poolsOver += all.length - keep.length;
    if (keep.length) { r.pools = keep; poolsKept++; } else if (Array.isArray(r.pools) && r.pools.length) delete r.pools; // only foreign pools were remembered
    if (t.alive) r.alive = now;
    if (t.alive && t.lq === 'chain') r.ac = now; // counted as still trading on a reading from Solana (RULES.drop_off_chain)
  }
  poolRun.remembered_launches = poolsKept; poolRun.over_remember_max = poolsOver;
  console.log(`Pools read by address (RULES.history_from): ${poolRun.launches} of ${list.filter(t => t.fetched).length} fetched launches have more than one known pool (or no chart); ${poolRun.read} pool calls, ${poolRun.added} pools added to a history, ${poolRun.chart_own} left out as the token chart's own, ${poolRun.empty} with no trading in reach (${poolRun.remembered_empty} of them remembered from an earlier run); ${poolRun.chart_unmatched} charts matched none of their launch's pools (such a chart stays in the sum; with every listed pool read it means a pool beyond the first page of CoinGecko's list, or a launch trading while it was read). Pool lists: ${poolRun.lists} read, ${poolRun.list_none} with no pool listed, ${poolRun.list_failed} failed${poolRun.list_stopped ? ` (LISTING STOPPED, ${poolRun.list_not_asked} launches not asked)` : ''}; they named ${poolRun.listed_new} pools SHED didn't know; ${poolRun.over_read_max} pools not read (over ${POOLS.read_max} a launch). The registry now remembers pools for ${poolsKept} of these launches (${poolsOver} pools over ${POOLS.remember_max} a launch not kept). Drop-offs held at the last run that counted the launch as still trading: ${list.filter(t => t.held).length}.`);
  console.log(`Pool lists, which side the launch token is on: of ${poolRun.listed_pools} pools listed, it is the base token in ${poolRun.listed_pools - poolRun.listed_as_quote - poolRun.listed_side_unknown}, the quote token in ${poolRun.listed_as_quote} and neither or not said in ${poolRun.listed_side_unknown} (a pool where it is the quote token is another token's market and left out, or, where it pairs the launch with its curve quote, the launch's own, read with token=quote so its candles carry the launch's prices: see the next line).`);
  console.log(`Own market (RULES.own_market): ${poolRun.foreign_launches} fetched launches have ${poolRun.foreign_pools} pools that are another token's market, left out (their main pool, volume, liquidity and candles), $${Math.round(poolRun.foreign_volume_usd)} of 24-hour volume taken off volume_usd.h24; ${poolRun.chart_skipped} read from their own pools only (no token chart); ${poolRun.main_moved} main pools moved off CoinGecko's top pool; ${poolRun.inverted_pools} pool reads of a launch's own pair that CoinGecko names the other way round (asked with token=quote; refused ${poolRun.inverted_param_failed}); main pools named the other way round (pn): ${list.filter(t => t.mainPn).length}.`);
  if (!LIMIT) { mkdirSync(dirname(REGISTRY), { recursive: true }); writeFileSync(REGISTRY, JSON.stringify(registry)); }
  const day = ts => +((ts - windowStart) / DAY).toFixed(4);
  const iso = ts => (Number.isFinite(ts) ? new Date(ts).toISOString() : null);
  const scene = list.filter(t => t.created >= windowStart).sort((a, b) => a.created - b.created);
  //    Warning signs for the tokens still trading (WARN, SIGNS): their mint accounts on Solana in one batched read
  //    (MINT_READ), then one info call each. Nothing here can stop the
  //    snapshot being written: a call that fails leaves its token not checked, and so does anything unexpected.
  //    run: asked = tokens an info call was made for; no_info = CoinGecko had no record (404) or none of the facts.
  let warnRun = { asked: 0, calls: 0, checked: 0, no_info: 0, failed: 0, not_asked: 0, error: null };
  try { warnRun = await warningSigns(scene.filter(t => t.alive), now); }
  catch (e) {
    for (const t of scene) if (t.alive && !(t.w && Array.isArray(t.ws))) { t.w = null; t.ws = null; t.wu = null; }
    warnRun.error = redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 200);
    console.log(`Warning signs stopped early, the tokens left are not checked: ${warnRun.error}`);
  }
  try { logTradingPools(scene.filter(t => t.alive)); } catch (e) { console.log(`Pools of the tokens still trading not logged: ${redact(e?.message || e).slice(0, 200)}`); }
  let warnBlock;
  try { warnBlock = warningBlock(scene, warnRun); }
  catch (e) { // never in the way of the snapshot: without the block, no token carries signs either
    for (const t of scene) { t.w = null; t.ws = null; t.wu = null; }
    warnBlock = { error: redact(e?.message || e).slice(0, 200), run: warnRun };
    console.log(`Warning signs left out of this snapshot: ${warnBlock.error}`);
  }
  const W = day(now), firstFollowed = Math.min(...scene.filter(t => t.f === 1).map(t => t.created));
  const records = scene.map(t => tokenRecord(t, day));
  const snapshot = {
    generated_at: new Date(now).toISOString(),
    // The fair set's time span: window_start is the earliest launch time sampled (the backfill's first hour).
    window_start: new Date(windowStart).toISOString(),
    window_days: W,
    source: SOURCE,
    fair_set: {
      about: 'Every launch in tokens is in the fair set: sampled while CoinGecko still listed its pool, then followed on every run (data/registry.json). f 1 = followed from birth: first sampled within followed_from_birth_hours of launch. f 2 = backfilled: first sampled later, but under backfill_days old (listings start dropping dead pools at about 7 days). Each UTC hour of launches in sampled holds up to per_launchpad_per_hour launches per launchpad; the rate was per_launchpad_per_hour_before until the run at rate_changed_at, and every hour from per_launchpad_per_hour_from on holds up to the new rate: the hours sampled at the old rate that were still under backfill_days old were drawn again at random times and filled up (resampled, or resampling while unfinished), keeping every launch they already held; the hours_before_rate earlier hours keep at most the old rate (hours_before_rate_waiting of them are still to be re-sampled). launchpad_hours counts the sampled launchpad-hours (all = the launchpads with launches): holding_rate hold per_launchpad_per_hour, fewer_than_rate hold fewer because fewer launched there in that hour or fewer were still listed when it was re-sampled, before_rate are from before the rate. So the launches are a sample, the same number an hour on each launchpad and not the same share of the launches made on each. rt 1 on a token = sampled at a seeded random time in its hour (from random_time_from; backfill hours still in reach then were re-sampled, see resampled); only these count toward day-one figures (rule_check.judged_day_rt, lasted_day_rt). Tokens without rt were sampled earlier, mostly from the last minute of their hour, which lifts day-one survival under 4-hour candles; they count toward every other figure. left_out = launches the registry holds outside the fair set (hours sampled by overlapping runs on 1 and 2 Dec, and old picks replaced by a re-sample), not shown and not counted.',
      per_launchpad_per_hour: PER_HOUR, per_launchpad_per_hour_before: rateInfo.before, per_launchpad_per_hour_from: rateInfo.from, rate_changed_at: rateInfo.changed_at,
      hours_before_rate: rateInfo.hours_before, hours_before_rate_waiting: rateInfo.hours_waiting, launchpad_hours: lpHours,
      followed_from_birth_hours: FROM_BIRTH_HOURS, backfill_days: BACKFILL_DAYS,
      followed: scene.filter(t => t.f === 1).length, backfilled: scene.filter(t => t.f === 2).length, left_out: thinned, replaced,
      random_time: scene.filter(t => t.rt).length, random_time_from: registry.rt_from, random_time_seed: RT.seed,
      sampled: registry.sampled, resampled: registry.resampled, ...(registry.resampling ? { resampling: registry.resampling } : {}),
    },
    followed_since: registry.started_at,                // when SHED started following launches from birth
    backfill_from: new Date(windowStart).toISOString(), // earliest launch time in the backfill (= window_start)
    // The launch time of the last backfilled launch. Until 4 Dec this was the first launch followed from birth, since every
    // backfilled launch was older; the re-sample at the new rate (RATE) backfills later hours too, and the page's sentence
    // "launched between backfill_from and backfill_to" must stay true.
    backfill_to: iso(Math.max(-Infinity, ...scene.filter(t => t.f === 2).map(t => t.created))) || iso(firstFollowed),
    backfill_days: Number.isFinite(firstFollowed) ? +((firstFollowed - windowStart) / DAY).toFixed(1) : 0,
    week_from: iso(windowStart + 7 * DAY),              // the first fair launches are a week old: week-one figures start
    // 30-day figures need launches followed from birth for 30 days (CLAUDE.md, "Fair survival"; README): 30 days after
    // followed_since, as the page's MONTH_FROM. Not window_start + 30: window_start is the backfill's first hour.
    month_from: iso(Date.parse(registry.started_at) + 30 * DAY),
    rules: RULES,
    loosening: LOOSE,
    launchpads: LAUNCHPADS.map(lp => ({ id: lp.id, name: lp.name, sampled: scene.filter(t => t.lp === lp.id).length })),
    // v24 on each token: 'token' = tokens/multi volume_usd.h24 (exactly 24 hours), 'candles' = 4-hour candles
    // that started in the last 24 hours (20 to 24 hours); with 'token', the run.h24_high.not_backed tokens still
    // use their candles (rules.h24_backed). reused = dropped-off tokens carried over without a history call.
    v24_source: v24Ok ? 'token' : 'candles',
    run: { reused, h24_check: { tested: tested.length, contradictions: contradicts, trusted: h24Ok, audited: audit.size, audit_changed: auditWrong }, h24_high: h24HighRun, pools: poolRun, onchain: onchainRun, marks: marksRun, v24_from_token: fromH24, v24_from_candles: fromCandles, hours_sampled: slots.length, launches_added: added, sampling_calls: samplingCalls, repicked, resample: resampleRun, rate: rateRun, fair_check: { most_in_a_launchpad_hour: mostInAnHour, previous_snapshot_launches: prevShown, previous_snapshot_launches_missing: prevMissing } },
    rule_check: ruleCheck(scene, { day, W }),
    looser: looserBlock(records, scene, { W, windowStart, at: new Date(now).toISOString() }),
    warning_signs: warnBlock,
    tokens: records,
    api_calls: calls,
  };
  const size = writeSnapshot(OUT, snapshot);
  const rc0 = snapshot.rule_check;
  console.log(`Wrote ${OUT}: ${snapshot.tokens.length} tokens (window ${W} days from ${snapshot.window_start}), ${rc0.still_trading.all} still trading and ${rc0.trading_liquidity_unknown.all} trading with liquidity unknown, ${calls} API calls, ${onchainRun.rpc_calls + (marksRun.rpc_calls || 0)} Solana RPC calls (${marksRun.rpc_calls || 0} of them at the marks). ${size}`);
  logRuleCheck(snapshot);
  { const x = snapshot.looser; console.log(x?.error ? `Looser rule: not counted (${x.error}); the page leaves its line out.` : `Looser rule (design edit 12, display only): of ${x.launches} launches in the ${x.window.period} window, ${x.n} judged both ways: ${x.still_trading_looser} still trading at $${x.rule.liquidity_usd} liquidity (CoinGecko's figure) and $${x.rule.volume_24h_usd} in 24 hours, ${x.still_trading_rule_b} under rule B; only the looser rule: ${JSON.stringify(x.looser_not_rule_b)}, only rule B: ${x.rule_b_not_looser}; not measured ${x.not_measured} ${JSON.stringify(x.not_measured_by_reason)}. Recount: node scripts/check-looser.mjs`); }
  try { logWarningSigns(snapshot); } catch (e) { console.log(`Warning signs log check failed: ${redact(e?.message || e).slice(0, 200)}`); }
  // Liquidity check (log only): how often each source was used, how the token total compares with the main pool, and
  // what launchpad_details says about the tokens whose liquidity is unknown (still on the curve or not).
  {
    const by = a => Object.entries(a.reduce((m, t) => ((m[t.lp] = (m[t.lp] || 0) + 1), m), {})).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
    const unk = scene.filter(t => t.lq === 'unknown'), lpd = unk.map(t => t.launchpadDetails).filter(x => x && typeof x === 'object');
    console.log(`Liquidity: CoinGecko's main pool for ${scene.filter(t => t.lq === 'pool').length}, read on Solana for ${scene.filter(t => t.lq === 'chain').length} (${by(scene.filter(t => t.lq === 'chain'))}; ${scene.filter(t => t.lq === 'chain' && t.lqm).length} of them a reading remembered from an earlier run), unknown for ${unk.length} (${by(unk)}); token total under 99% of the main pool: ${scene.filter(t => Number.isFinite(t.totalReserve) && t.totalReserve < 0.99 * t.reserve).length}; total at least $${RULES.alive_reserve_usd} where the main pool is under it: ${scene.filter(t => t.totalReserve >= RULES.alive_reserve_usd && t.reserve < RULES.alive_reserve_usd).length}.`);
    console.log(`  liquidity unknown and trading at the bar (a failed read, no earlier reading under the bar, and a curve with no quote price or no CoinGecko figure under it): ${unk.filter(t => t.alive).length} (${by(unk.filter(t => t.alive))})${unk.filter(t => t.alive).length ? ': ' + unk.filter(t => t.alive).slice(0, 30).map(t => `${t.mint.slice(0, 6)} ${t.lqw || 'no reason recorded'}`).join('; ') : ''}; launchpad_details on ${lpd.length} of the unknown: completed ${lpd.filter(x => x.completed === true).length}, not completed ${lpd.filter(x => x.completed === false).length}.`);
  }

  // 5. One-off coverage check, after the snapshot is safely written. Skipped once data/coverage.json exists.
  const wantCoverage = args.coverage === 'true' || (!LIMIT && !existsSync(COVERAGE_OUT));
  if (wantCoverage) {
    if (!dexList?.names?.size) console.log('Coverage check skipped this run: the Solana dex list was unavailable.');
    else {
      try { await coverageCheck(dexList, list); }
      catch (e) { console.log(`Coverage check failed, nothing written, will retry next run: ${redact(e.message)}`); }
    }
  }

  // 6. One-off dead-pool test, after the snapshot is safely written. Skipped once data/deadpool-test.json exists.
  //    Nothing it finds changes the snapshot or the scene.
  if (args.deadpool === 'true' || (!LIMIT && !existsSync(DEADPOOL_OUT))) {
    try { await deadPoolTest(list, registry, now); }
    catch (e) { console.log(`Dead-pool test failed, nothing written, will retry next run: ${redact(e.message)}`); }
  }
}

// ---------------------------------------------------------------------------------------------
// One-off coverage check (docs/research/launchpads.md, "Still to check with our own data").
// Counts the new pools created in one full day on each launchpad-like Solana dex id, so the README
// can say with numbers why SHED covers these launch programs. Writes data/coverage.json once;
// later runs skip it because the file exists (force with --coverage). Display of results is up to
// the analyst; nothing on the page reads this file.
// ---------------------------------------------------------------------------------------------
const COVERAGE_OUT = args['coverage-out'] ?? 'data/coverage.json';
const COVERAGE = {
  hours_ago: [1, 25],  // pools created 1 to 25 hours ago: one full day, skipping the newest hour while indexing catches up
  day_pages: 10,       // pages tried on the whole-day window before splitting the day into 24 hour windows
  hour_pages: 80,      // pages per hour window before stopping and estimating from the time the pages covered
  budget_calls: 3000,  // most API calls the check may spend, on top of the normal run
  budget_minutes: 25,  // wall-clock limit, so the job stays inside its 60-minute timeout
  max_dexes: 80,       // most dex ids measured
};
const CORE = ['pump-fun', 'raydium-launchlab', 'meteora-dbc'];
// Broad on purpose: when in doubt, a dex id is measured (a quiet one costs one or two calls).
const LAUNCHPAD_HINT = /pump|bonk|launch|lab\b|pad\b|dbc|bond|curve|boop|moon|believe|bags|heaven|jup|studio|virtual|daos|vertigo|sugar|mill|printr|wave|meme|fair|anon|stonk|time|candle|trend|fun\b|\.fun|degen|ape\b|zora|creator|ignition|dynamic|social|coin|mint/i;

// Error text can include a response body. Strip the key from anything logged or written, just in case.
function redact(s) {
  let out = String(s ?? '');
  if (KEY) out = out.split(KEY).join('[redacted]');
  if (RPC_SET) out = out.split(RPC_SET).join('[rpc]');
  return out;
}

async function coverageCheck(dexList, followedList) {
  const t0 = Date.now(), startCalls = calls;
  const [H0, H1] = COVERAGE.hours_ago;
  const ctx = {
    now: t0, pageSize: 0, shape: null, capPages: [],
    used: () => calls - startCalls,
    over: () => calls - startCalls >= COVERAGE.budget_calls || Date.now() - t0 > COVERAGE.budget_minutes * 60e3,
  };
  const iso = ts => Number.isFinite(ts) ? new Date(ts).toISOString() : null;
  console.log(`Coverage check: counting new pools created ${H0} to ${H1} hours ago.`);

  async function mega(params, page) {
    try {
      const res = await cg('/onchain/pools/megafilter', { networks: 'solana', sort: 'pool_created_at_desc', ...params, page });
      if (!ctx.shape && res?.data?.length) ctx.shape = shapeOf(res); // the raw response's shape, recorded once
      return { rows: res?.data || [] };
    } catch (e) { return { error: redact(e.message) }; }
  }

  // Page one window newest-first until the API runs out of pools, a limit is hit, or a page repeats.
  async function countWindow(dex, hMin, hMax, maxPages, extra = {}) {
    const ids = new Set();
    const w = { hours_ago: [hMin, hMax], pages: 0, pools: 0, ended: null };
    let oldest = Infinity, newest = -Infinity, otherDex = 0;
    for (let page = 1; ; page++) {
      if (page > maxPages) { w.ended = 'our page limit'; break; }
      if (ctx.over()) { w.ended = 'budget or time limit'; break; }
      const r = await mega({ ...(dex ? { dexes: dex } : {}), pool_created_hour_min: hMin, pool_created_hour_max: hMax, ...extra }, page);
      w.pages++;
      if (r.error) { w.ended = page === 1 ? 'error' : 'error after a full page'; w.error = r.error; break; }
      const rows = r.rows;
      if (rows.length > ctx.pageSize) ctx.pageSize = rows.length;
      let fresh = 0;
      for (const p of rows) {
        if (ids.has(p.id)) continue;
        ids.add(p.id); fresh++;
        const d = p.relationships?.dex?.data?.id;
        if (dex && d && d !== dex) otherDex++;
        const ts = Date.parse(p.attributes?.pool_created_at);
        if (Number.isFinite(ts)) { oldest = Math.min(oldest, ts); newest = Math.max(newest, ts); }
      }
      if (rows.length === 0) { w.ended = page === 1 ? 'no pools' : 'empty page after a full page'; break; }
      if (fresh === 0) { w.ended = 'page repeated earlier rows'; break; }
      if (rows.length < ctx.pageSize) { w.ended = 'short page'; break; }
    }
    w.pools = ids.size;
    w.newest = iso(newest); w.oldest = iso(oldest);
    if (otherDex) w.rows_from_other_dexes = otherDex;
    // Exact when the API ran out of pools. An empty page right after a full one is exact only if the
    // pages reached back to within 10 minutes of the window's start; otherwise it may be an API page cap.
    const lower = ctx.now - hMax * HOUR, upper = ctx.now - hMin * HOUR;
    w.exact = w.ended === 'short page' || w.ended === 'no pools'
      || (w.ended === 'empty page after a full page' && oldest - lower <= 10 * 60e3);
    if (!w.exact && ['empty page after a full page', 'page repeated earlier rows', 'error after a full page'].includes(w.ended)) ctx.capPages.push(w.pages - 1);
    const span = (hMax - hMin) * 60, covered = Number.isFinite(oldest) ? Math.min(span, Math.max(1, (upper - oldest) / 60e3)) : 0;
    w.minutes_covered = Math.round(covered);
    // Estimate for a window the pages did not finish: pools seen, scaled by the share of the window they covered.
    w.estimate = w.exact || !covered ? w.pools : Math.round(w.pools * span / covered);
    return { w, ids };
  }

  // Pass 1 for every dex id: the whole day as one window.
  async function dayTry(dex) {
    const { w } = await countWindow(dex, H0, H1, COVERAGE.day_pages);
    return { method: 'whole day in one window', pools_seen: w.pools, estimate: w.estimate, exact: w.exact, windows: [w] };
  }
  // Pass 2, only where pass 1 did not finish: 24 one-hour windows. Falls back to pass 1 if the budget ran out first.
  async function hourByHour(dex, first) {
    const all = new Set(), windows = [];
    for (let h = H0; h < H1; h++) {
      const { w, ids } = await countWindow(dex, h, h + 1, COVERAGE.hour_pages);
      ids.forEach(i => all.add(i)); windows.push(w);
    }
    if (windows.every(w => w.pages === 0)) return { ...first, method: 'whole day in one window (no budget left to split it into hours)' };
    return {
      method: 'hour by hour (the whole-day window did not finish)', whole_day_try: first.windows[0],
      pools_seen: all.size, estimate: windows.reduce((s, w) => s + w.estimate, 0),
      exact: windows.every(w => w.exact), windows,
    };
  }

  // a. Which dex ids to measure: ours first, then every launchpad-like id, by id and name.
  const ours = new Set([...CORE, ...LAUNCHPADS.map(l => l.id)]);
  const lookalike = [...dexList.names].filter(([id, name]) => !ours.has(id) && LAUNCHPAD_HINT.test(`${id} ${name}`)).map(([id]) => id).sort();
  const queue = [...ours, ...lookalike];
  const measured = queue.slice(0, COVERAGE.max_dexes), notMeasured = queue.slice(COVERAGE.max_dexes);

  // b. Unfiltered sample: the newest page of all Solana pools in each hour of the day, tallied by dex id.
  //    This catches a busy launchpad whose id or name the pattern above missed. Also sets the page size.
  const tally = new Map(); let sampled = 0;
  for (let h = H0; h < H1 && !ctx.over(); h++) {
    const r = await mega({ pool_created_hour_min: h, pool_created_hour_max: h + 1 }, 1);
    for (const p of r.rows || []) {
      const d = p.relationships?.dex?.data?.id || 'unknown';
      tally.set(d, (tally.get(d) || 0) + 1); sampled++;
    }
    if (r.rows?.length > ctx.pageSize) ctx.pageSize = r.rows.length;
  }
  console.log(`Coverage: sampled ${sampled} Solana pools across the day, ${ctx.used()} calls`);

  // c. Count each dex id: the whole-day try for all of them first (ours first), then hour by hour where
  //    needed, again ours first, so a busy lookalike cannot spend the budget before a quiet one is measured.
  const results = new Map();
  for (const dex of measured) {
    results.set(dex, ctx.over() ? { method: 'not measured: budget or time limit', pools_seen: 0, estimate: null, exact: false, windows: [] } : await dayTry(dex));
  }
  console.log(`Coverage: whole-day pass done, ${ctx.used()} calls`);
  for (const dex of measured) {
    const first = results.get(dex);
    if (!first.exact && first.windows.length) results.set(dex, await hourByHour(dex, first));
  }
  const counts = measured.map(dex => {
    const res = results.get(dex);
    const caps = [...new Set(res.windows.filter(w => !w.exact).map(w => w.ended))];
    console.log(`Coverage: ${dex}: ${res.pools_seen} pools seen${res.exact ? ' (exact)' : res.estimate != null ? `, about ${res.estimate} estimated` : ''}`);
    return {
      dex, name: dexList.names.get(dex) || LAUNCHPADS.find(l => l.id === dex)?.name || '',
      sampled_by_shed: LAUNCHPADS.some(l => l.id === dex), core: CORE.includes(dex),
      in_dex_list: dexList.names.has(dex),
      ...res, limits_hit: caps,
    };
  });

  // d. Does the default filter hide pools? Page 1 of one hour per core dex, with and without
  //    include_unknown_honeypot_tokens (a documented megafilter flag; the sampler does not set it).
  const honeypot = [];
  for (const dex of CORE) {
    if (ctx.over()) break;
    const a = await countWindow(dex, H0, H0 + 1, 1);
    const b = await countWindow(dex, H0, H0 + 1, 1, { include_unknown_honeypot_tokens: true });
    // Pools only the flagged query returns. Its page can only reach back as far as the default page or
    // less (the flag can add pools, not remove them), so these fall inside the time both pages covered.
    const onlyWithFlag = [...b.ids].filter(id => !a.ids.has(id)).length;
    honeypot.push({ dex, default: pick(a.w), with_flag: pick(b.w), only_with_flag: onlyWithFlag });
  }

  // e. Does the API accept fractional hours? If so, a busy hour that hits a page cap could be split into
  //    15-minute windows and counted exactly in a follow-up. One call; the answer is recorded, not used.
  let fractional = null;
  if (!ctx.over()) {
    const { w } = await countWindow('pump-fun', H0, H0 + 0.25, 1);
    const lower = ctx.now - (H0 + 0.25) * HOUR;
    fractional = { ...pick(w), asked: [H0, H0 + 0.25], oldest_inside_quarter_hour: w.oldest ? Date.parse(w.oldest) >= lower - 60e3 : null };
  }

  // f. Do graduated tokens still list their launchpad pool among top_pools? (The wallet lookup relies on it.)
  //    One tokens/multi call: up to 10 graduated tokens per core launchpad from this run, highest liquidity first.
  const probeTokens = CORE.flatMap(lp => followedList
    .filter(t => t.lp === lp && t.mainPool && t.launchPool && t.mainPool !== t.launchPool)
    .sort((a, b) => (b.reserve || 0) - (a.reserve || 0)).slice(0, 10));
  const topPools = [];
  if (probeTokens.length && !ctx.over()) {
    try {
      const res = await cg(`/onchain/networks/solana/tokens/multi/${probeTokens.map(t => t.mint).join(',')}`, { include: 'top_pools' });
      const pools = new Map((res?.included || []).filter(x => x.type === 'pool').map(x => [x.id, x]));
      for (const tok of res?.data || []) {
        const mint = tok.attributes?.address || addr(tok.id);
        const t = probeTokens.find(x => x.mint === mint); if (!t) continue;
        const list = (tok.relationships?.top_pools?.data || []).map(ref => pools.get(ref.id)).filter(Boolean)
          .map(p => ({ address: p.attributes?.address, dex: p.relationships?.dex?.data?.id, reserve_usd: Math.round(+p.attributes?.reserve_in_usd || 0), created: p.attributes?.pool_created_at }));
        topPools.push({
          lp: t.lp, mint, launch_pool: t.launchPool, main_pool: t.mainPool,
          launch_pool_listed: list.some(p => p.address === t.launchPool),
          launchpad_dex_listed: list.some(p => CORE.includes(p.dex)),
          top_pools: list,
        });
      }
    } catch (e) { topPools.push({ error: redact(e.message) }); }
  }

  const capGuess = ctx.capPages.length >= 2 && ctx.capPages.every(p => p === ctx.capPages[0]) ? ctx.capPages[0] : null;
  const out = {
    generated_at: new Date(t0).toISOString(),
    purpose: 'One-off: new pools in one full day on each launchpad-like Solana dex id (docs/research/launchpads.md).',
    day_measured: { from: new Date(t0 - H1 * HOUR).toISOString(), to: new Date(t0 - H0 * HOUR).toISOString(), hours_ago: COVERAGE.hours_ago },
    method: [
      'Endpoint: /onchain/pools/megafilter with networks=solana, dexes=<id>, sort=pool_created_at_desc and pool_created_hour_min/max, paged newest first.',
      'Every dex id is first tried as one 24-hour window (ours first). Where the pages do not run out within day_pages, the day is then split into 24 one-hour windows, each paged up to hour_pages, ours first, until budget_calls or budget_minutes runs out.',
      'A window is exact when the API returned a short or empty page. Otherwise its estimate scales the pools seen by the share of the hour the pages reached back over (minutes_covered), assuming launches were spread evenly within that hour.',
      'Pools, not tokens: on a bonding-curve dex each launch makes one pool, so pools are close to launches. On an AMM such as PumpSwap, new pools are mostly graduations or direct listings, not launches.',
      'Counts are what CoinGecko lists. The megafilter applies its default filters (include_unknown_honeypot_tokens not set, same as the sampler); section honeypot_flag_probe shows whether that hides pools.',
      'Ids were picked from /onchain/networks/solana/dexes by id and name (pattern in launchpad_pattern). all_solana_sample is a check for launchpads the pattern missed: the newest page of all Solana pools in each hour, tallied by dex id; it is the last minutes of each hour, so treat it as a rough mix, not a count.',
    ],
    settings: COVERAGE,
    launchpad_pattern: LAUNCHPAD_HINT.source,
    api: {
      calls: ctx.used(), minutes: +((Date.now() - t0) / 60e3).toFixed(1),
      page_size_seen: ctx.pageSize,
      pages_before_a_suspected_api_cap: capGuess,
      windows_that_stopped_early_at_page: ctx.capPages,
      response_shape: ctx.shape,
    },
    dex_list: { ids: dexList.names.size, complete: !!dexList.complete, measured, not_measured: notMeasured },
    counts,
    all_solana_sample: {
      pools: sampled,
      by_dex: [...tally].sort((a, b) => b[1] - a[1]).map(([dex, n]) => ({ dex, name: dexList.names.get(dex) || '', pools: n, measured: measured.includes(dex) })),
    },
    honeypot_flag_probe: honeypot,
    fractional_hours_probe: fractional,
    top_pools_probe: topPools,
  };
  mkdirSync(dirname(COVERAGE_OUT), { recursive: true });
  writeFileSync(COVERAGE_OUT, JSON.stringify(out, null, 1));
  console.log(`Wrote ${COVERAGE_OUT}: ${counts.length} dex ids measured, ${ctx.used()} API calls for the check.`);
}

function pick(w) { return { pools: w.pools, newest: w.newest, oldest: w.oldest, minutes_covered: w.minutes_covered, ended: w.ended, ...(w.error ? { error: w.error } : {}) }; }

// Keys and small fields of one raw megafilter response, so field names are checked rather than guessed.
function shapeOf(res) {
  const row = res?.data?.[0] || {};
  return {
    top_level_keys: Object.keys(res || {}),
    meta: res?.meta ?? null,
    links: res?.links ?? null,
    row_keys: Object.keys(row),
    row_attribute_keys: Object.keys(row.attributes || {}),
    row_relationship_keys: Object.keys(row.relationships || {}),
  };
}

// The token's own image from tokens/multi, or null for CoinGecko's missing.png placeholder or anything odd.
// a CoinGecko coin id as the API gives it (lowercase letters, digits and hyphens), or null
function coinId(v) { return typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(v) ? v : null; }
function imageUrl(v) {
  return typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) && v.length <= 300 && !/missing\.png/i.test(v) ? v : null;
}

// Rule B's drop-off point: the start of the last 4-hour candle g (g <= now) at which the 24 hours ending with that
// candle, i.e. the candles that started in (g - 24 h, g], traded at least RULES.volume_24h_usd. That sum is the
// token's trailing 24-hour volume at the end of candle g. It only falls between trading candles, so the points to
// test are each trading candle and the five 4-hour steps after it (the window empties 20 hours after the candle).
// Returns null if no 24 hours ever held the bar. series: [[start ms, { v }], ...] sorted by start.
// ---------------------------------------------------------------------------------------------
// Warning signs (WARN, SIGNS). For each token still trading: one tokens/{address}/info call, then the facts (t.w),
// the signs it meets (t.ws) and the signs that couldn't be measured for it (t.wu). A token whose call fails, or
// that CoinGecko has no info for, keeps t.ws null: not checked, never guessed, nothing carried over from a run before.
// Before those calls, one batched read on Solana of every such token's mint account (MINT_READ, lib/onchain-mint.js)
// gives the authority sign its facts; where it fails for a token, CoinGecko's two fields stand.
// ---------------------------------------------------------------------------------------------
// CoinGecko's authority status as 'no', 'yes' or null (it doesn't say), as api/info.js reads it. The docs' examples
// show only "no" and null; every kind of value seen is counted in kinds and logged, never the value of an address.
function authority(v, kinds) {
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
function listedPool(row, mint) {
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

// A launch's own market (design edit 67; RULES.own_market, lib/own-market.js), from the pools known for it this run: its
// top pools from tokens/multi (t.topRows) and, once read, its pool list (t.listed). Sets t.foreign (pools that are
// another token's market), t.inverted (its own pools CoinGecko names with it as the quote: its curve quote's pair),
// t.cq (its curve quote), t.vol24 (volume_usd.h24 less the foreign pools' own), and its main pool: the top pool with
// the most liquidity that is its own, as before; where every top pool is foreign, the listed pool of its own with the
// most liquidity; otherwise its launch pool. t.reserve is CoinGecko's figure for that pool (0 if none), and t.mainPn its
// name as CoinGecko gives it where CoinGecko names the launch as its quote (the card says the pair reads the other way).
function ownPools(t) {
  const listed = Array.isArray(t.listed) ? t.listed : [], rows = [...t.topRows, ...listed];
  const m = ownMarket(rows, { mint: t.mint, launchPool: t.launchPool, launchpads: LAUNCHPADS.map(l => l.id), curveQuote: t.cq });
  t.foreign = m.foreign; t.inverted = m.inverted; if (m.curveQuote) t.cq = m.curveQuote;
  t.vol24 = ownVolume(t.vol24Token, rows, m.foreign);
  const largest = rs => rs.filter(r => r.address && !m.foreign.has(r.address)).reduce((a, b) => (!a || b.reserve > a.reserve ? b : a), null);
  const best = largest(t.topRows) || (t.topRows.length ? largest(listed) : null);
  t.mainPool = best?.address || t.launchPool;
  t.reserve = best && Number.isFinite(best.reserve) ? best.reserve : 0;
  t.mainPn = best && m.inverted.has(best.address) && best.name ? best.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80) : null;
}

// The 24-hour trade figures the warning signs read for a token. from 'list': the pools CoinGecko lists for the token
// (t.listed, from step 3), when that list was read this run and at least one pool gives a trade count. trades: added
// over those pools. busiest: the pool with the most 24-hour volume (then the most trades), its trades, buyers,
// sellers and traders; buyers and sellers are distinct wallets per pool and can't be added across pools. net: the
// largest buyers minus sellers of any one listed pool (recorded as nb24; the holder test reads the busiest pool), null if no pool gives both.
// from 'multi': the list failed, wasn't asked or named no pool with a trade count, so the figures are the top pool's
// from tokens/multi, as in the 3 Dec 22:05 UTC run (t.trades24, t.busiest), and there is no net figure (one pool).
function tradeFacts(t) {
  const said = (Array.isArray(t.listed) ? t.listed : []).filter(p => Number.isFinite(p.trades) && !(t.foreign && t.foreign.has(p.address))); // never another token's market (own market)
  if (!said.length) return { from: 'multi', pools: 0, trades: t.trades24, busiest: t.busiest, net: null };
  const vol = p => (Number.isFinite(p.vol24) ? p.vol24 : -1);
  const busiest = said.reduce((a, b) => (vol(b) > vol(a) || (vol(b) === vol(a) && b.trades > a.trades) ? b : a));
  const nets = said.filter(p => Number.isFinite(p.buyers) && Number.isFinite(p.sellers)).map(p => p.buyers - p.sellers);
  return { from: 'list', pools: said.length, trades: said.reduce((n, p) => n + p.trades, 0), busiest, net: nets.length ? Math.max(...nets) : null };
}

// The log's view of the pools behind the tokens still trading (data-analyst, 3 Dec): for each one with three or more
// listed pools, every pool's dex, name, 24-hour volume and trades, so what the pools beyond the launch and main pool
// are can be read from the log. Names are CoinGecko's, cut to printable ASCII. Nothing here reaches the snapshot.
function logTradingPools(alive) {
  const clean = v => String(v ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, 40);
  const many = alive.filter(t => Array.isArray(t.listed) && t.listed.length >= 3);
  const quoted = alive.filter(t => Array.isArray(t.listed) && t.listed.some(p => p.side === 'quote'));
  const noList = alive.filter(t => tradeFacts(t).from !== 'list');
  console.log(`Pools of the ${alive.length} tokens still trading: ${alive.filter(t => tradeFacts(t).from === 'list').length} have their sign facts from their pool list, ${noList.length} from tokens/multi's top pool (list not read or without trade counts${noList.length ? ': ' + noList.slice(0, 20).map(t => t.mint.slice(0, 6)).join(', ') : ''}); ${many.length} have three or more listed pools; the launch token is the quote token of a listed pool for ${quoted.length}${quoted.length ? ' (' + quoted.slice(0, 20).map(t => t.mint.slice(0, 6)).join(', ') + ')' : ''}.`);
  for (const t of many.slice(0, 40)) {
    const busy = tradeFacts(t).busiest;
    console.log(`  ${t.mint.slice(0, 6)} (${t.lp}), v24 $${Math.round(t.v24)}: ${t.listed.slice(0, POOLS.read_max).map(p => `${clean(p.dex) || 'dex not said'} "${clean(p.name)}" $${Number.isFinite(p.vol24) ? Math.round(p.vol24) : '?'} ${Number.isFinite(p.trades) ? p.trades : '?'} trades, ${Number.isFinite(p.buyers) ? p.buyers : '?'} buyers, ${Number.isFinite(p.sellers) ? p.sellers : '?'} sellers${t.foreign && t.foreign.has(p.address) ? ' (QUOTE side: another token\'s market, left out)' : p.side === 'quote' ? ' (QUOTE side: its own pair, named the other way round)' : ''}${p === busy ? ' [busiest]' : ''}${p.address === t.mainPool ? ' [top pool]' : ''}${p.address === t.launchPool ? ' [launch pool]' : ''}`).join(' | ')}`);
  }
}

// The facts the signs and the card use, from one info reply's attributes, the token's mint as read on Solana (m:
// lib/onchain-mint.js's result for it, or undefined) and the token's own figures. Missing or malformed fields are left
// out, never zero. Figures are rounded here, and the signs are judged on the rounded figures, so the page reproduces
// every sign from the snapshot alone.
// ma, fa, ao, tx, fee, feefix, feelp, feecv: from the mint account when the read succeeded (ao 'chain'); otherwise CoinGecko's
// mint_authority and freeze_authority (ao 'coingecko' when it said either), with no extensions. CoinGecko's two values
// are tallied in kinds either way, for the log.
function warningFacts(t, a, now, kinds, m) {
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
function netBuyers(w) {
  return Number.isFinite(w.b24) && Number.isFinite(w.s24) ? w.b24 - w.s24 : NaN;
}
function holdersContradicted(w) {
  return Number.isFinite(w.hold) && netBuyers(w) > WARN.holders_net_buyers_over * w.hold;
}

// Which signs the facts meet (ws) and which can't be measured for this token (wu).
function warningSignsOf(w) {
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
const infoSaid = a => Number.isFinite(asCount(a?.holders?.count)) || [a?.mint_authority, a?.freeze_authority].some(v => authority(v, new Map()) !== null);

// The read on Solana of the mint accounts (MINT_READ), for warningSigns and the run's record. Never throws.
async function mintRead(alive) {
  const r = await readMints({ fetch, rpcUrl: RPC_URL, mints: alive.map(t => t.mint), pools: new Map(alive.map(t => [t.mint, t.launchPool])), maxMints: MINT_READ.max_mints,
    timeoutMs: MINT_READ.call_ms, deadline: Date.now() + MINT_READ.max_seconds * 1000, pauseMs: RPC_URL ? MINT_READ.pause_ms : MINT_READ.pause_public_ms });
  const { results, ...stats } = r;
  return { results, stats: { rpc: RPC_FROM, per_call: MINTS_PER_CALL, ...stats } };
}

async function warningSigns(alive, now) {
  const run = { asked: 0, calls: 0, checked: 0, no_info: 0, failed: 0, not_asked: 0, error: null };
  // The mint accounts on Solana first, all in one batched read (lib/onchain-mint.js); a failure there is per token.
  let mints = { results: new Map(), stats: null };
  try { mints = await mintRead(alive); }
  catch (e) { mints.stats = { rpc: RPC_FROM, error: redactUrl(e) }; }
  run.mints = mints.stats;
  let cgDiffers = 0; // tokens whose read on Solana and CoinGecko's field disagree on an authority CoinGecko gave (logged)
  // kinds: every kind of value CoinGecko sent for the two authorities and for is_honeypot, counted for the log.
  // is_honeypot is CoinGecko's field; its check is documented as not supported for Solana, so no sign reads it.
  const kinds = { mint: new Map(), freeze: new Map(), hp: new Map() };
  for (const t of alive) { t.w = null; t.ws = null; t.wu = null; }
  const c0 = calls, t0 = Date.now(); let inARow = 0, shapeLogged = false;
  for (const [i, t] of alive.entries()) {
    if (i >= WARN.max_calls || inARow >= WARN.stop_after_failures || Date.now() - t0 > WARN.max_minutes * 60e3) { run.not_asked++; continue; }
    run.asked++;
    let a = null;
    try {
      const res = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(t.mint)}/info`);
      if (res === null) { run.no_info++; inARow = 0; continue; } // 404: CoinGecko has no info for this token
      a = res?.data?.attributes;
      if (!a || typeof a !== 'object') throw new Error('reply had no attributes');
      const m = mints.results.get(t.mint);
      t.w = warningFacts(t, a, now, kinds, m);
      if (m?.ok && [[a.mint_authority, m.ma], [a.freeze_authority, m.fa]].some(([v, x]) => { const c = authority(v, new Map()); return c && c !== x; })) cgDiffers++;
      if (!infoSaid(a)) t.w = null; // checked below: no fact of CoinGecko's own
      const hp = a.is_honeypot === undefined ? 'absent' : a.is_honeypot === null ? 'null' : JSON.stringify(String(a.is_honeypot).slice(0, 16).replace(/[^\x20-\x7e]/g, '?'));
      kinds.hp.set(hp, (kinds.hp.get(hp) || 0) + 1);
    } catch (e) {
      run.failed++; inARow++;
      console.log(`Warning signs: info call ${run.asked} failed, token left not checked: ${redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 160)}`);
      continue;
    }
    inARow = 0;
    // A reply with none of the facts the signs read in a usable form (a token CoinGecko hasn't counted yet) is no check at all.
    if (!t.w) { run.no_info++; continue; }
    if (!shapeLogged) { // field names checked, not guessed
      console.log(`tokens/info attributes: ${Object.keys(a).join(', ')}; gt_score_details: ${JSON.stringify(Object.keys(a.gt_score_details || {}))}; holders: ${JSON.stringify(Object.keys(a.holders || {}))}`);
      shapeLogged = true;
    }
    ({ ws: t.ws, wu: t.wu } = warningSignsOf(t.w));
    run.checked++;
  }
  run.calls = calls - c0;
  if (run.mints) run.mints.coingecko_differs = cgDiffers;
  const said = m => [...m].map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
  const ms = run.mints || {};
  console.log(`Mint accounts on Solana (SHED's read for the authority sign; RPC: ${ms.rpc === 'public' ? 'public endpoint' : 'SOLANA_RPC_URL'}): ${ms.error ? `the step failed (${ms.error})` : `${ms.read} of ${alive.length} read, ${ms.failed} failed${ms.failed ? ` (${Object.entries(ms.failed_by_reason).map(([k, n]) => `${k}: ${n}`).join('; ')})` : ''}, ${ms.not_asked} not asked; extensions seen: ${Object.entries(ms.extensions_seen || {}).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}; epoch ${ms.epoch ?? 'not asked'}${ms.epoch_from && ms.epoch === null ? ` (${ms.epoch_from})` : ''}; fees LaunchLab's program holds on the curve: ${ms.curve_fee?.asked ? `${ms.curve_fee.asked}, the launchpad's own after ${ms.curve_fee.launchpad}, another account's ${ms.curve_fee.other}, failed ${ms.curve_fee.failed}${ms.curve_fee.failed ? ` (${Object.entries(ms.curve_fee.failed_by_reason).map(([k, n]) => `${k}: ${n}`).join('; ')})` : ''}` : 'none'}; CoinGecko's field differs for ${cgDiffers}; ${ms.rpc_calls} RPC calls (${ms.rpc_failed} failed), slot ${ms.slot}, ${ms.ms} ms`}.`);
  console.log(`Warning signs: ${alive.length} still trading, ${run.checked} checked, ${run.no_info} with no info at CoinGecko, ${run.failed} failed, ${run.not_asked} not asked; ${run.calls} calls. mint_authority as sent: ${said(kinds.mint)}; freeze_authority: ${said(kinds.freeze)}; is_honeypot (not used): ${said(kinds.hp)}. ${calls} calls`);
  return run;
}

// snapshot.warning_signs: the signs, their thresholds and wording, and the counts over the tokens still trading.
function warningBlock(scene, run) {
  const alive = scene.filter(t => t.alive), checked = alive.filter(t => Array.isArray(t.ws));
  const lps = [...new Set(scene.map(t => t.lp))], per = f => Object.fromEntries(['all', ...lps].map(g => [g, f(g === 'all' ? alive : alive.filter(t => t.lp === g))]));
  return {
    about: 'Warning signs on the tokens still trading: plain facts from CoinGecko\'s data and from the token\'s mint account on Solana, read by SHED. They are SHED\'s labels, not CoinGecko fields, and prove nothing on their own (not_proof on each sign). A token shows warning signs when it meets at least one sign (ws on the token is not empty); signs are never added up into a score. They never change who is still trading (rule B), a drop-off or any survival figure. A sign that can\'t be measured for a token is in its wu, counted neither as met nor as clear. ws null on a token still trading: not checked (CoinGecko\'s info call failed or had nothing). Tokens that dropped off carry none.',
    source: 'Solana RPC: getMultipleAccounts (jsonParsed, up to 100 mints a call) on the mint account of every token still trading, once a run, for the sign authority (mint and freeze authority, Token-2022 extensions; authority_read; getEpochInfo once when a transfer fee\'s epoch decides it; for a transfer fee Raydium LaunchLab\'s program holds on the curve, getMultipleAccounts on the launch pool and its platform config, to see whose the setting becomes after the curve). CoinGecko API: /onchain/networks/solana/tokens/{address}/info, once per token still trading (holders; mint and freeze authority, used only where the read on Solana failed; the GT Score in the same reply is recorded, and no sign reads it); /onchain/networks/solana/tokens/{address}/pools, the list of the token\'s pools already read for its history (24-hour volume, trades, buyers and sellers per pool), or tokens/multi with top_pools (the same figures for its top pool) where that list wasn\'t read; v24 and r as rule B uses them',
    shows_signs: 'at least one sign met',
    thresholds: { vol_liq_over: WARN.vol_liq_over, trades_min: WARN.trades_min, trades_per_trader_over: WARN.trades_per_trader_over, holders_under: WARN.holders_under, holders_min: WARN.holders_min, holders_max_age_hours: WARN.holders_max_age_hours, holders_net_buyers_over: WARN.holders_net_buyers_over },
    run_limits: { max_calls: WARN.max_calls, stop_after_failures: WARN.stop_after_failures, max_minutes: WARN.max_minutes },
    signs: SIGNS.map(s => ({ ...s, met: checked.filter(t => t.ws.includes(s.id)).length, measured: checked.filter(t => !(t.wu || []).includes(s.id)).length })),
    fields: {
      w: 'facts for a token still trading; a key is left out when CoinGecko gave no usable value. gt: GT Score, 0 to 100 (CoinGecko\'s own; recorded only: no sign reads it since 3 Dec and the page doesn\'t show it). hold: holders (CoinGecko, Beta; counts curve and pool accounts). ha: hours between CoinGecko\'s holder count and this snapshot. ma, fa: mint and freeze authority, yes (set) or no. ao: where ma and fa come from: chain (the mint account, read on Solana by SHED) or coingecko (CoinGecko\'s mint_authority and freeze_authority, where the read on Solana failed; then no extensions are read); absent when neither said. tx: the Token-2022 extensions that meet the sign authority (fee, hook, delegate, frozen, pause; rules in signs[authority]), with ao chain only, absent when none. fee: the transfer fee in basis points (100 = 1%) in force now or set to take over; with fee in tx (a fee authority is set) given even at 0; with feefix 1 (no fee authority: no one can change it) a fact, not a sign (counted in How we count, not shown on the token\'s card). feelp: the fee authority is the launchpad\'s own account (signs[authority].fact_launchpad_fee): the CoinGecko launchpad id (launchpads[].id) whose account it is, a fact about the launchpad, not a sign (given in How we count under that launchpad, not on the token\'s card); fee is then given even at 0. feecv: 1 when, with feelp, Raydium LaunchLab\'s program holds the setting while the token is on its curve (no one can change the fee until it leaves the curve, then that launchpad can). t24: trades in 24 hours, added over the pools CoinGecko lists for the token (np of them, each with a trade count); without np, the trades of its top pool alone, from tokens/multi, because its list of pools wasn\'t read. b24, s24: distinct buyers and sellers in 24 hours in the busiest of those pools, the one with the most 24-hour volume (a wallet that does both is in both); u24: CoinGecko\'s count of distinct traders in that pool (unique_traders; no sign reads it); tm24: that pool\'s trades, when they are not all of t24 (several pools traded). nb24: the largest buyers minus sellers of any one listed pool, only where that is more than b24 - s24 or the busiest pool gives no such figures (recorded only: no sign reads it). few_traders compares tm24 (t24 when there is no tm24) with b24 + s24. few_holders is in wu (not measured) when hold is under holders_under and b24 - s24 is over holders_net_buyers_over times hold (holders_contradicted counts those tokens). vl: v24 divided by r (rounded as written), with lq pool or chain.',
      ws: 'ids of the signs met; [] = checked, none met; null = not checked',
      wu: 'ids of the signs that could not be measured for this token (left out when none)',
    },
    still_trading: per(s => s.length),
    checked: per(s => s.filter(t => Array.isArray(t.ws)).length),
    not_checked: per(s => s.filter(t => !Array.isArray(t.ws)).length),
    with_signs: per(s => s.filter(t => Array.isArray(t.ws) && t.ws.length > 0).length),
    // checked tokens whose holder count, under holders_under, is left unmeasured because the pool figures contradict it
    holders_contradicted: per(s => s.filter(t => Array.isArray(t.ws) && t.w && t.w.hold >= WARN.holders_min && t.w.hold < WARN.holders_under && t.w.ha <= WARN.holders_max_age_hours && holdersContradicted(t.w)).length),
    authority_read: authorityRead(checked),
    run,
  };
}

// Where the sign authority's facts came from, over the checked tokens still trading (from each token's w.ao, so a
// snapshot recounts it): on_solana, the mint account read by SHED; coingecko, the read failed and CoinGecko's
// fields stood; neither, the read failed and CoinGecko said nothing usable (the sign is not measured). extensions: how
// many of the on_solana tokens have each extension that meets the sign. rule, not_counted: lib/onchain-mint.js.
function authorityRead(checked) {
  const from = t => t.w?.ao === 'chain' ? 'on_solana' : t.w?.ao === 'coingecko' ? 'coingecko' : 'neither';
  return {
    about: 'Where the facts of the sign authority came from, over the checked tokens still trading (checked.all): on_solana, the token\'s mint account read on Solana by SHED (w.ao chain); coingecko, that read failed and CoinGecko\'s mint_authority and freeze_authority stood, without the Token-2022 extensions (w.ao coingecko); neither, the read failed and CoinGecko gave neither field in a usable form (the sign is not measured unless met). extensions: of the on_solana tokens, how many have each extension that meets the sign (w.tx). fixed_fee: of the on_solana tokens, how many have a transfer fee no one can change (w.feefix), a fact counted in How we count, not shown on the token\'s card, and never a sign. launchpad_fee: of the on_solana tokens, how many have a transfer fee whose setting is the launchpad\'s own (w.feelp; signs[authority].fact_launchpad_fee), a fact given in How we count under that launchpad, not on the token\'s card, and never a sign: all, on_curve (with w.feecv), and per launchpad whose account it is (w.feelp, a launchpads[].id; a token CoinGecko files under another launchpad can be launched through this one\'s platform). launchpads_known: the launchpads whose own accounts SHED knows (lib/launchpad-accounts.js, each proved on Solana; docs/METHOD.md). Why a read failed, per run: run.mints.failed_by_reason (run.mints.curve_fee for the curve fees\' pools and configs). SHED\'s reading, not CoinGecko fields',
    on_solana: checked.filter(t => from(t) === 'on_solana').length,
    coingecko: checked.filter(t => from(t) === 'coingecko').length,
    neither: checked.filter(t => from(t) === 'neither').length,
    extensions: Object.fromEntries(MINT_RULE.counts.map(k => [k, checked.filter(t => from(t) === 'on_solana' && (t.w.tx || []).includes(k)).length])),
    fixed_fee: checked.filter(t => from(t) === 'on_solana' && t.w.feefix === 1 && t.w.fee > 0).length,
    launchpad_fee: (lf => ({ all: lf.length, on_curve: lf.filter(t => t.w.feecv === 1).length, ...Object.fromEntries([...new Set(lf.map(t => t.w.feelp))].sort().map(lp => [lp, lf.filter(t => t.w.feelp === lp).length])) }))(checked.filter(t => from(t) === 'on_solana' && typeof t.w.feelp === 'string')),
    launchpads_known: LAUNCHPADS_WITH_FEE_ACCOUNTS,
    rule: MINT_RULE.text, launchpad_fee_rule: MINT_RULE.launchpad_fee, not_counted: MINT_RULE.not_counted,
  };
}

// The log line to check warning_signs by: the signs recomputed from each token's written w must match its ws and wu,
// and the block's counts must match the tokens.
function logWarningSigns(snapshot) {
  const b = snapshot.warning_signs, alive = snapshot.tokens.filter(t => t.D === null), checked = alive.filter(t => Array.isArray(t.ws));
  const same = (x, y) => JSON.stringify(x || []) === JSON.stringify(y || []);
  const wrong = checked.filter(t => { const r = warningSignsOf(t.w || {}); return !same(r.ws, t.ws) || !same(r.wu, t.wu); }).length;
  const stray = snapshot.tokens.filter(t => t.D !== null && ('w' in t || 'ws' in t || 'wu' in t)).length;
  const withSigns = checked.filter(t => t.ws.length).length;
  const ar = authorityRead(checked);
  const ok = b.still_trading.all === alive.length && b.checked.all === checked.length && b.with_signs.all === withSigns && b.signs.every(s => s.met === checked.filter(t => t.ws.includes(s.id)).length)
    && (!b.authority_read || (['on_solana', 'coingecko', 'neither'].every(k => b.authority_read[k] === ar[k]) && ar.on_solana + ar.coingecko + ar.neither === checked.length));
  console.log(`Warning signs (SHED's reading of CoinGecko and Solana data): ${withSigns} of ${checked.length} checked tokens still trading meet at least one (${alive.length - checked.length} not checked): ${b.signs.map(s => `${s.id} ${s.met} of ${s.measured} measured`).join(', ')}; authority read on Solana for ${ar.on_solana}, from CoinGecko for ${ar.coingecko}, neither for ${ar.neither} (extensions met: ${Object.entries(ar.extensions).map(([k, n]) => `${k} ${n}`).join(', ')}; fixed fees, a fact and not a sign: ${ar.fixed_fee}; the launchpad's own fee setting, a fact and not a sign: ${ar.launchpad_fee.all}${ar.launchpad_fee.all ? ` (${Object.entries(ar.launchpad_fee).filter(([k]) => k !== 'all').map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}). Snapshot reproduces these: ${ok && !wrong ? 'yes' : 'NO'}; signs not matching their facts: ${wrong}; dropped-off tokens carrying signs: ${stray} (both should be 0).`);
  for (const t of checked.filter(x => x.ws.length).slice(0, 60)) console.log(`  ${t.m.slice(0, 6)} (${t.lp}): ${t.ws.join(', ')}; ${JSON.stringify(t.w)}`);
  // The holder test, token by token, for every count it could leave unmeasured (holders_min to holders_under - 1, fresh):
  // the busiest pool's figures, which decide, and another pool's larger net figure (nb24) where there is one, which doesn't.
  const low = checked.filter(t => t.w && t.w.hold >= WARN.holders_min && t.w.hold < WARN.holders_under && t.w.ha <= WARN.holders_max_age_hours);
  console.log(`Holder test: ${low.length} tokens with ${WARN.holders_min} to ${WARN.holders_under - 1} holders; ${low.filter(t => holdersContradicted(t.w)).length} left unmeasured (net buyers in the busiest pool over ${WARN.holders_net_buyers_over} times the count); ${low.filter(t => !holdersContradicted(t.w) && Number.isFinite(t.w.nb24) && t.w.nb24 > WARN.holders_net_buyers_over * t.w.hold).length} more would be if another pool's larger figure (nb24) counted, which it doesn't; facts from the pool list for ${checked.filter(t => Number.isFinite(t.w?.np)).length} of ${checked.length} checked tokens.`);
  for (const t of low.slice(0, 60)) console.log(`  ${t.m.slice(0, 6)} (${t.lp}): ${t.w.hold} holders; busiest pool ${t.w.b24 ?? '?'} buyers, ${t.w.s24 ?? '?'} sellers${Number.isFinite(t.w.nb24) ? `; another pool net ${t.w.nb24}` : ''}; ${t.w.np ?? 'top pool only: 1'} pools; ${holdersContradicted(t.w) ? 'unmeasured' : 'measured'}`);
}

// Rule B's liquidity bar: passed when the liquidity is known (lq pool or chain) and at least alive_reserve_usd; not
// applied when it is unknown (the token is then judged by the trading bar alone).
const liqOk = t => t.lq === 'unknown' || t.liq >= RULES.alive_reserve_usd;
// Rule B: still trading now. v24 is the 24-hour figure the snapshot writes.
const stillTrading = t => liqOk(t) && Number.isFinite(t.v24) && t.v24 >= RULES.volume_24h_usd;
// The cause of a token that fails only on liquidity. "Main pool": CoinGecko's figure for it (lq pool). "Pools": SHED's
// reading on Solana, the largest of the token's pools (lq chain); the page says whose figure it is beside it.
const liquidityCause = t => `${t.lq === 'pool' ? 'Main pool' : 'Pools'} under $${RULES.alive_reserve_usd.toLocaleString('en-US')} of liquidity`;

// One token as the snapshot writes it. r: liquidity in USD as rule B used it (lq 'pool': CoinGecko's figure for the
// main pool; lq 'chain': SHED's reading on Solana, the last successful one when lqm is there); with lq 'unknown', the
// figure CoinGecko reported (0 if none), which the rule does not use. rg, with lq 'chain' only: CoinGecko's figure
// for the main pool beside SHED's reading, for anyone comparing the two; the rule does not use it.
// lqw: why this run's read on Solana failed. lqm: when the reading in r was made, if not on this run.
// Writes a snapshot in the slim form (lib/snapshot-format.js): the parts of the cards folder first, then the snapshot that
// names them, so a snapshot never names cards older than itself. The plain form if packing can't give back the snapshot
// exactly. Returns the sizes in words, for the log.
function writeSnapshot(file, snapshot) {
  mkdirSync(dirname(file), { recursive: true });
  const kb = t => `${Math.round(Buffer.byteLength(t) / 1024)} KB (${Math.round(gzipSync(t).length / 1024)} KB gzipped)`;
  const plain = JSON.stringify(snapshot), cardsDir = cardsPathFor(file);
  const packed = packSnapshot(snapshot, { cards: basename(cardsDir) });
  if (packed.error) {
    writeFileSync(file, plain);
    console.log(`SNAPSHOT WRITTEN IN THE PLAIN FORM: the slim form failed its check (${redact(packed.error)}). The page reads it all the same.`);
    return `${kb(plain)}, plain form.`;
  }
  const main = JSON.stringify(packed.main), parts = packed.cards.map(d => JSON.stringify(d));
  mkdirSync(cardsDir, { recursive: true });
  parts.forEach((t, i) => writeFileSync(`${cardsDir}/${i}.json`, t));
  writeFileSync(file, main);
  const gz = parts.map(t => gzipSync(t).length);
  return `${kb(main)}, and ${cardsDir}/ in ${parts.length} parts of ${Math.round(Math.min(...gz) / 1024)} to ${Math.round(Math.max(...gz) / 1024)} KB gzipped (${Math.round(gz.reduce((a, b) => a + b, 0) / 1024)} KB in all; the plain form would be ${kb(plain)}).`;
}

function tokenRecord(t, day) {
  return {
    s: t.symbol, n: t.name, m: t.mint, lp: t.lp, p: t.mainPool,
    // pn: CoinGecko's name for the main pool where it names the launch as that pool's quote token (its own pair, the
    // other way round: RULES.own_market); the card says so beside its GeckoTerminal link
    ...(t.mainPn ? { pn: t.mainPn } : {}),
    L: day(t.created), D: t.death === null ? null : day(t.death), S: t.loose === null ? null : day(t.loose),
    // Dt: the drop-off from trading alone (rules.drop_off), where the chain dated it earlier (rules.drop_off_chain); the
    // page's wallet comparison judges SHED's launches by it, as the wallet's own tokens are judged
    ...(t.death !== null && Number.isFinite(t.tdeath) && t.tdeath - t.death > 60e3 ? { Dt: day(t.tdeath) } : {}),
    c: t.cause, pk: Math.round(t.peak), r: Math.round(Number.isFinite(t.liq) ? t.liq : 0), lq: t.lq,
    ...(t.lq === 'chain' && Number.isFinite(t.liqCg) ? { rg: Math.round(t.liqCg) } : {}),
    ...(t.lqw ? { lqw: t.lqw } : {}),
    ...(Number.isFinite(t.lqm) ? { lqm: new Date(t.lqm).toISOString() } : {}),
    v: t.series.map(Math.round),
    ...(Number.isFinite(t.v24) ? { v24: Math.round(t.v24) } : {}),
    ...(t.img ? { img: t.img } : {}),
    ...(t.cg ? { cg: t.cg } : {}),
    f: t.f,
    ...(t.rt ? { rt: 1 } : {}),
    // Liquidity at the marks (RULES.liquidity_at_mark): m1, m7, m30 = 1 passed, 0 failed, -1 read with no verdict;
    // absent = not read (not reached yet, not needed, or waiting for a run with room).
    ...markFields(t),
    // Still trading only (warning_signs.fields): w the facts, ws the signs met, wu the signs that couldn't be
    // measured; ws null = not checked (the info call failed). Dropped-off tokens carry none of the three.
    ...(!t.alive ? {} : t.w && Array.isArray(t.ws) ? { w: t.w, ws: t.ws, ...(t.wu?.length ? { wu: t.wu } : {}) } : { ws: null }),
  };
}

// ---------------------------------------------------------------------------------------------
// Step 3b: liquidity read on Solana (RULES.liquidity_onchain; lib/onchain-liquidity.js).
// For each token given whose v24 is at the volume bar, whatever CoinGecko reports for it (atomiquest's answer 2,
// 4 Dec): every pool known for it is read in batches, and judgeLiquidity() decides what rule B uses
// (RULES.liquidity_precedence). Sets t.lq, t.liq, t.lqw and t.lqm, and records each successful read in the registry
// (liq: data only). A token keeps CoinGecko's figure in t.liqCg whatever the rule uses.
// Why reading one pool can't put a healthy token under the bar: the pools sent are the launch pool, CoinGecko's main
// pool, every pool the registry remembers, every pool read by address this run and every pool CoinGecko lists; the
// module gives a figure under the bar only when all of them were read (more than ONCHAIN.max_pools known counts as one
// unread), and takes the largest. So a figure under the bar always includes a reading of CoinGecko's own main pool.
// run.onchain: at_volume_bar = tokens at the volume bar; asked = of those, sent to the read (all, unless over
// ONCHAIN.max_tokens: not_asked_over_limit); read = read; under_bar / at_bar = how the readings stand against
// alive_reserve_usd. both_figures = tokens read for which CoinGecko also reports liquidity_unknown_below_usd or more;
// of those, coingecko_at_bar_read_under = CoinGecko at alive_reserve_usd or over and SHED's reading under it (they
// drop off by this rule), coingecko_under_bar_read_at = the other way round (they pass by it). failed = reads that
// failed, by reason in failed_by_reason. read_on_curve = readings whose figure is a launchpad curve's quote reserve
// (the token has not left its curve), by program in read_on_curve_by_program. What the failed reads and the tokens
// over the limit fall back on (these three add up to failed + not_asked_over_limit): remembered = an earlier reading
// under the bar (RULES.liquidity_remembered); coingecko_under_bar = CoinGecko's figure under the bar stands (dropped
// off); unknown = liquidity unknown (judged by trading alone), of which unknown_unpriced_curve = those whose read
// failed on a launchpad curve with no quote price (RULES.liquidity_unpriced_curve). No token passes on CoinGecko's
// figure (until the curve readers of 4 Dec, no_reader counted those that did). rpc = 'SOLANA_RPC_URL' or 'public' (never the URL); rpc_calls,
// rpc_failed; slot = the newest slot read; quote_mints = quote tokens that held a balance; prices_asked /
// prices_received = their prices asked for and usable; prices_from = where from.
// ---------------------------------------------------------------------------------------------
const onchainBlank = () => ({ at_volume_bar: 0, asked: 0, read: 0, under_bar: 0, at_bar: 0, read_on_curve: 0, read_on_curve_by_program: {}, both_figures: 0, coingecko_at_bar_read_under: 0, coingecko_under_bar_read_at: 0, failed: 0, failed_by_reason: {}, remembered: 0, coingecko_under_bar: 0, unknown: 0, unknown_unpriced_curve: 0, not_asked_over_limit: 0, rpc: RPC_FROM, rpc_calls: 0, rpc_failed: 0, slot: null, quote_mints: 0, prices_asked: 0, prices_received: 0, prices_from: null, ms: 0, error: null });
async function onchainStep(tokens, registry, now, { prices, pricesFrom }) {
  const run = { ...onchainBlank(), prices_from: pricesFrom };
  const R = RULES.alive_reserve_usd, U = RULES.liquidity_unknown_below_usd, V = RULES.volume_24h_usd;
  const usd = x => (Number.isFinite(x) ? `$${x < 100 ? x.toFixed(2) : Math.round(x)}` : 'none');
  const want = tokens.filter(t => Number.isFinite(t.v24) && t.v24 >= V).sort((a, b) => b.v24 - a.v24);
  const ask = want.slice(0, ONCHAIN.max_tokens), over = want.slice(ONCHAIN.max_tokens);
  run.at_volume_bar = want.length; run.asked = ask.length; run.not_asked_over_limit = over.length;
  if (!want.length) { console.log('\nLiquidity on Solana: no token is at the volume bar; nothing read.'); return run; }
  // every pool known for the launch: its launch pool, CoinGecko's main pool, the pools the registry remembers, the
  // pools read by address this run and the pools CoinGecko lists for it
  // never a pool that is another token's market (RULES.own_market)
  const poolsOf = t => [...new Set([t.launchPool, t.mainPool, ...(t.pools || []), ...(t.poolsRead || []), ...(Array.isArray(t.listed) ? t.listed.map(p => p.address) : [])].filter(p => p && !(t.foreign && t.foreign.has(p))))];
  const res = await readLiquidity({
    fetch, rpcUrl: RPC_URL, tokens: ask.map(t => ({ mint: t.mint, pools: poolsOf(t) })), prices, barUsd: R,
    timeoutMs: ONCHAIN.call_ms, deadline: Date.now() + ONCHAIN.max_seconds * 1000, pauseMs: RPC_URL ? ONCHAIN.pause_ms : ONCHAIN.pause_public_ms, maxPools: ONCHAIN.max_pools,
  });
  Object.assign(run, { rpc_calls: res.rpc_calls, rpc_failed: res.rpc_failed, slot: res.slot, quote_mints: res.quote_mints.length, prices_asked: res.prices_asked, prices_received: res.prices_received, ms: res.ms });
  const lines = [], differ = [];
  for (const t of want) {
    const asked = ask.includes(t);
    const read = !asked ? { ok: false, reason: 'not read: over the run limit' } : res.results.get(t.mint) || { ok: false, reason: 'not read' };
    const reg = registry.tokens[t.mint], reported = Number.isFinite(t.liqCg) ? t.liqCg : t.liq, real = Number.isFinite(reported) && reported >= U;
    t.liqCg = reported;
    const j = judgeLiquidity({ reported, read, last: reg?.liq, mainPool: t.mainPool, unknownBelow: U, bar: R });
    t.lq = j.lq; t.liq = j.liq; t.lqw = j.lqw ?? null; t.lqm = j.lqm ?? null;
    const head = `  ${t.mint.slice(0, 6)} (${t.lp}) v24 $${Math.round(t.v24)}: `;
    if (read.ok) {
      run.read++; if (read.usd >= R) run.at_bar++; else run.under_bar++;
      if (read.state === 'curve') { run.read_on_curve++; run.read_on_curve_by_program[read.program] = (run.read_on_curve_by_program[read.program] || 0) + 1; }
      if (real) {
        run.both_figures++;
        if (reported >= R && read.usd < R) { run.coingecko_at_bar_read_under++; differ.push(`${head}CoinGecko ${usd(reported)}, on Solana ${usd(read.usd)} in ${read.program} ${String(read.pool).slice(0, 6)}${read.pool === t.mainPool ? ' (CoinGecko\'s main pool)' : ''}, ${read.pools_read} of ${read.pools_known} pools read: DROPS OFF by SHED's reading`); }
        if (reported < R && read.usd >= R) { run.coingecko_under_bar_read_at++; differ.push(`${head}CoinGecko ${usd(reported)}, on Solana ${usd(read.usd)} in ${read.program} ${String(read.pool).slice(0, 6)}${read.pool === t.mainPool ? ' (CoinGecko\'s main pool)' : ''}: PASSES by SHED's reading`); }
      }
      if (reg) { // data only: the last successful read, and the first run that read the launch under the bar
        const rec = { at: now, usd: +read.usd.toFixed(2), pool: read.pool, slot: res.slot };
        if (read.usd < R) rec.under = Number.isFinite(reg.liq?.under) ? reg.liq.under : now;
        // CoinGecko's main pool, where the reading covered it without it being the largest (smaller, or a closed curve)
        if (typeof t.mainPool === 'string' && t.mainPool !== read.pool && Array.isArray(read.pools_covered) && read.pools_covered.includes(t.mainPool)) rec.main = t.mainPool;
        reg.liq = rec;
      }
      lines.push(`${head}${usd(read.usd)} in ${read.program} ${String(read.pool).slice(0, 6)} (${read.state}${read.pool === t.mainPool ? ', CoinGecko\'s main pool' : ''}; ${read.pools_read} of ${read.pools_known} pools read, ${read.pools_closed} closed curves, ${read.pools_failed} failed); CoinGecko ${usd(reported)}`);
    } else {
      const why = String(read.reason || 'read failed').slice(0, 90);
      if (asked) { run.failed++; run.failed_by_reason[why] = (run.failed_by_reason[why] || 0) + 1; }
      const what = j.lq === 'chain' ? (run.remembered++, `keeps its reading of ${new Date(j.lqm).toISOString()}, ${usd(j.liq)}`)
        : j.lq === 'pool' ? (run.coingecko_under_bar++, `CoinGecko's ${usd(j.liq)} stands, under the bar`)
        : read.unpriced_curve === true ? (run.unknown++, run.unknown_unpriced_curve++, `liquidity unknown: a curve's quote token has no price (CoinGecko ${usd(reported)}, not used for a curve SHED could not price)`)
        : (run.unknown++, `liquidity unknown, judged by trading alone (CoinGecko ${usd(reported)}, not counted without a reading)`);
      lines.push(`${head}READ FAILED (${why})${Number.isFinite(read.best_usd) ? `, largest pool read ${usd(read.best_usd)}` : ''}; ${what}`);
    }
  }
  const byProgram = Object.entries(run.read_on_curve_by_program).map(([k, n]) => `${k} ${n}`).join(', ');
  console.log(`\nLiquidity on Solana (SHED's own read; RPC: ${run.rpc === 'public' ? 'public endpoint' : 'SOLANA_RPC_URL'}): ${run.at_volume_bar} tokens are at the volume bar${run.not_asked_over_limit ? ` (${run.not_asked_over_limit} over the run limit, not read)` : ''}; ${run.read} read (${run.under_bar} under $${R}, ${run.at_bar} at it or over; ${run.read_on_curve} of them still on a launchpad curve${byProgram ? `: ${byProgram}` : ''}), ${run.failed} failed${run.failed ? ` (${Object.entries(run.failed_by_reason).map(([k, n]) => `${k}: ${n}`).join('; ')})` : ''}. Failed or not read: ${run.remembered} keep an earlier reading under the bar, ${run.coingecko_under_bar} stay under the bar on CoinGecko's figure, ${run.unknown} are liquidity unknown (${run.unknown_unpriced_curve} of them on a curve whose quote token has no price). ${run.rpc_calls} RPC calls (${run.rpc_failed} failed), slot ${run.slot}; quote prices ${run.prices_received} of ${run.prices_asked} from ${pricesFrom}; ${run.ms} ms.`);
  console.log(`  both figures for ${run.both_figures} tokens read (CoinGecko reports $${U} or more): CoinGecko at the bar and SHED's reading under it ${run.coingecko_at_bar_read_under}; CoinGecko under the bar and SHED's reading at it ${run.coingecko_under_bar_read_at}.`);
  differ.slice(0, 60).forEach(l => console.log(l));
  lines.slice(0, 200).forEach(l => console.log(l));
  return run;
}
// The quote tokens' US-dollar prices from CoinGecko: GET /onchain/simple/networks/solana/token_price/{addresses}, up to
// TOKEN_PRICE_MAX addresses a call on a paid plan; one call a run. The docs give the reply as
// data.attributes.token_prices: { address: "price as a string" }. Nobody could call it while this was written (4 Dec),
// so the shape received is logged on the first call, and a missing or non-numeric price is no price: the pools that
// need it fail the read ("no quote price"; a launchpad curve leaves its token liquidity unknown,
// RULES.liquidity_unpriced_curve). The mints come from Solana accounts, so they are base58 by construction; checked
// anyway before they go into a request path. A failed call never stops the run.
let priceShapeLogged = false;
async function quotePrices(mints) {
  const ask = mints.filter(m => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m)).slice(0, TOKEN_PRICE_MAX);
  if (!ask.length) return {};
  let res;
  try { res = await cg(`/onchain/simple/networks/solana/token_price/${ask.join(',')}`); }
  catch (e) { console.log(`\nQuote prices: the CoinGecko call failed, so pools that need a price are not read: ${redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 160)}`); return {}; }
  const got = parseTokenPrices(res, ask);
  if (!priceShapeLogged) { // field names checked, not guessed
    const tp = res?.data?.attributes?.token_prices, vals = tp && typeof tp === 'object' ? Object.values(tp) : [];
    console.log(`\ntoken_price reply: ${res === null ? 'none (404)' : `top-level keys ${JSON.stringify(Object.keys(res || {}))}; data keys ${JSON.stringify(Object.keys(res?.data || {}))}; attributes keys ${JSON.stringify(Object.keys(res?.data?.attributes || {}))}; token_prices ${tp && typeof tp === 'object' ? `${vals.length} entries, sent as ${JSON.stringify([...new Set(vals.map(v => (v === null ? 'null' : typeof v)))])}` : 'missing'}`}; ${ask.length} quote mints asked, ${Object.keys(got).length} usable prices.`);
    priceShapeLogged = true;
  }
  return got;
}

// ---------------------------------------------------------------------------------------------
// Step 3c: liquidity at the marks (RULES.liquidity_at_mark, RULES.drop_off_chain; lib/onchain-marks.js, MARK).
// Registry (data/registry.json), per launch and mark: m1, m7, m30 = { at: the mark (ms), ok: 1 at the bar or over, 0
// under it, null no verdict; read_at: the run (ms); tries: runs that read it; usd: the largest pool at the mark (US$);
// b: 'exact' or 'upper' (rules.liquidity_at_mark); pool, q (quote token), px (its price at the mark), seen (ms: for ok 0,
// the pools held under the bar from then to the mark); pools: pools read; found: pools found from the migration; why: the
// reason when ok is null; rpc_fails: runs whose read failed on the RPC itself (not counted as a try: the launch stays
// pending and is read again) }. Written once: a mark with ok 0 or 1, or tries at MARK.tries, is never read again.
// ac: the last run that counted the launch as still trading on a reading from Solana (lq chain).
// ---------------------------------------------------------------------------------------------
const markKey = n => `m${n}`;
const markRecordsOf = r => {
  const o = {};
  for (const n of MARK.days) { const m = r?.[markKey(n)]; if (m && typeof m === 'object' && Number.isFinite(m.at)) o[markKey(n)] = m; }
  return o;
};
// 1 passed, 0 failed, -1 read with no verdict, undefined not read (a record of RPC failures only is not a read)
// -1 only once the tries are used up: a launch still being tried (or whose RPC failed) is pending, like one not read yet
// A mark with no verdict whose tries ran out only for want of a price, under an older price source (pv under
// MARK.price_version), is read again with fresh tries: never settled while the price source was the broken one.
const markReopened = m => !!m && m.ok == null && (m.pv || 1) < MARK.price_version && /no price/.test(m.why || '');
const markSettled = m => !!m && (m.ok === 0 || m.ok === 1 || (m.tries >= MARK.tries && !markReopened(m)));
const markVal = (t, n) => { const m = t.marks?.[markKey(n)]; return !m ? undefined : m.ok === 1 ? 1 : m.ok === 0 ? 0 : markSettled(m) ? -1 : undefined; };
const markFields = t => Object.fromEntries(MARK.days.map(n => [markKey(n), markVal(t, n)]).filter(([, v]) => v !== undefined));
// Lasted n days needs every mark up to n not failed (a launch that failed its 24-hour mark lasted no week either).
const marksOk = (t, n) => MARK.days.filter(d => d <= n).every(d => markVal(t, d) !== 0);
// The dates SHED measured on Solana that a drop-off can't be later than (RULES.drop_off_chain): [{ at, n? }].
const chainDates = t => {
  const out = [];
  if (Number.isFinite(t.liqUnder) && !(t.lastAlive > t.liqUnder)) out.push({ at: t.liqUnder });
  for (const n of MARK.days) {
    const m = t.marks?.[markKey(n)];
    if (m && m.ok === 0 && Number.isFinite(m.at) && !(t.ac > m.at)) out.push({ at: Number.isFinite(m.seen) ? Math.min(m.seen, m.at) : m.at, n });
  }
  return out;
};
const adjustDeath = (t, d) => (d === null || d === undefined ? null : Math.max(t.created, Math.min(d, ...chainDates(t).map(x => x.at))));
// The cause of a drop-off the chain dated: which of its dates it is.
const chainCause = (t, d) => {
  const bar = `$${RULES.alive_reserve_usd.toLocaleString('en-US')}`;
  const hit = chainDates(t).filter(x => Math.max(t.created, x.at) <= d + 1000).sort((a, b) => (a.n ? 0 : 1) - (b.n ? 0 : 1))[0];
  // short enough for the card's line, as long as the live cause (the card's footer says the labels are SHED's reads on Solana)
  return hit?.n ? `Pools under ${bar} at ${hit.n === 1 ? '24 hours' : `${hit.n} days`}` : `Pools under ${bar} of liquidity`;
};
const redactUrl = e => redact(e?.message || e).replace(/https?:\/\/\S+/g, '[url]').slice(0, 160);
// run.marks: candidates = launches with a mark due (lasted to it by trading, earlier marks passed or unknown); asked =
// sent to the read (the oldest MARK.max_launches; over_limit wait); read = given a result; passed / failed / unknown (no
// verdict this run; unknown_final of them for good); rpc_failed_launches = no verdict because the RPC failed (not a try,
// never settles a launch: read again on later runs); pending = due and still without a reading after this run
// (over_limit + not_reached + rpc_failed_launches + price_down_launches); retrying = no verdict, to be tried again;
// price_down_launches = no verdict because a quote price could not be asked (a failed CoinGecko call or the run's cap;
// not a try); reopened = launches read again with fresh tries (markReopened); price_sources = prices found, by source;
// prices_missing_by_quote = quote mints asked at a mark and not priced (the source answered), with a count;
// not_reached = asked but the step ran out of time or calls first (stopped says why); exact / upper = how the figures
// that passed or failed were read; found_from_migration = pools found in a migrated curve's last transactions;
// pumpswap_derived = canonical PumpSwap pools added; rpc = 'SOLANA_RPC_URL' or 'public' (never the URL); rpc_calls,
// rpc_failed, by_method; anchors = blocks found at a mark; prices_asked / prices_missing; price_calls = CoinGecko price
// calls; redated = drop-offs dated again after the step; refetched = reused launches fetched again for it.
const markBlank = () => ({ candidates: 0, asked: 0, over_limit: 0, pending: 0, retrying: 0, reopened: 0, by_mark: {}, read: 0, passed: 0, failed: 0, unknown: 0, unknown_final: 0, rpc_failed_launches: 0, price_down_launches: 0, price_sources: {}, prices_missing_by_quote: {}, not_reached: 0, exact: 0, upper: 0, by_launchpad: {}, reasons: {},
  found_from_migration: 0, pumpswap_derived: 0, rpc: RPC_FROM, rpc_calls: 0, rpc_failed: 0, by_method: {}, anchors: 0, signature_pages: 0, transactions: 0, events: 0,
  prices_asked: 0, prices_missing: 0, price_calls: 0, prices_from: null, ms: 0, stopped: null, error: null, redated: 0, refetched: 0, refetch_failed: 0 });
// tokens: the run's launches ({ mint, lp, created, death, launchPool, mainPool, pools, poolsRead?, listed?, marks });
// dayOf: ms -> the snapshot's rounded days (a launch lasted n days by trading as the page counts it); price: (quote
// mint, ms) -> US$ or null. Writes each result into the registry and into t.marks; returns run.marks.
async function markStep(tokens, registry, now, { dayOf, price, priceFrom }) {
  const run = { ...markBlank(), prices_from: priceFrom };
  const t0 = Date.now(), settle = MARK.settle_minutes * 60e3, R = RULES.alive_reserve_usd;
  const final = markSettled;
  const lastedTrade = (t, n) => t.death === null || dayOf(t.death) - dayOf(t.created) > n;
  const cands = [];
  for (const t of tokens) {
    const reg = registry.tokens[t.mint];
    if (!reg || !Number.isFinite(t.created)) continue;
    t.marks ??= {};
    for (const n of MARK.days) { // one mark a launch a run, in order: a later mark waits for the one before it
      const at = t.created + n * DAY, m = reg[markKey(n)];
      if (at + settle > now) break;
      if (final(m)) { if (m.ok === 0) break; continue; }
      if (lastedTrade(t, n)) cands.push({ t, n, at, reg, prev: m && typeof m === 'object' ? m : null });
      break;
    }
  }
  cands.sort((a, b) => a.at - b.at || (a.t.mint < b.t.mint ? -1 : 1));
  const ask = cands.slice(0, MARK.max_launches);
  run.candidates = cands.length; run.asked = ask.length; run.over_limit = cands.length - ask.length;
  for (const c of cands) run.by_mark[markKey(c.n)] = (run.by_mark[markKey(c.n)] || 0) + 1;
  if (!ask.length) { console.log('\nLiquidity at the marks: no launch has a mark due; nothing read.'); return run; }
  markPrices.window = [Math.min(...ask.map(c => c.at)), Math.max(...ask.map(c => c.at))]; markPrices.started = Date.now();
  markPrices.missing = {}; markPrices.sources = {};
  run.reopened = ask.filter(c => markReopened(c.prev)).length;
  // every pool known for the launch, its launch pool first (the reader derives a Pump.fun launch's PumpSwap pool from it)
  const poolsOf = (t, reg) => [...new Set([t.launchPool, t.mainPool, ...(t.pools || []), ...(t.poolsRead || []), ...(Array.isArray(t.listed) ? t.listed.map(p => p.address) : []), reg.liq?.pool, reg.liq?.main].filter(p => typeof p === 'string' && p && !(t.foreign && t.foreign.has(p))))]; // never another token's market (RULES.own_market)
  const res = await readMarks({
    fetch, rpcUrl: RPC_URL, launches: ask.map(c => ({ mint: c.t.mint, at: c.at, pools: poolsOf(c.t, c.reg) })), price, barUsd: R,
    timeoutMs: MARK.call_ms, deadline: Date.now() + MARK.max_seconds * 1000, maxCalls: MARK.max_calls, maxPerLaunch: MARK.max_per_launch,
    pauseMs: RPC_URL ? MARK.pause_ms : MARK.pause_public_ms, stopAfterRpcFailures: MARK.stop_after_rpc_failures,
  });
  const s = res.stats;
  Object.assign(run, { rpc_calls: s.rpc_calls, rpc_failed: s.rpc_failed, by_method: s.by_method, anchors: s.anchors, signature_pages: s.sig_pages, transactions: s.txs, events: s.events,
    pumpswap_derived: s.pumpswap_derived, found_from_migration: s.found_from_migration, prices_asked: s.prices_asked, prices_missing: s.prices_missing, stopped: s.stopped });
  const usd = x => (Number.isFinite(x) ? `$${x < 100 ? x.toFixed(2) : Math.round(x).toLocaleString('en-US')}` : 'none');
  const iso = ms => (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 16) + 'Z' : '?');
  const lines = [];
  for (const c of ask) {
    const r = res.results.get(c.t.mint), k = markKey(c.n), old = c.prev || {};
    const head = `  ${c.t.mint.slice(0, 6)} (${c.t.lp}) ${c.n === 1 ? '24-hour' : `${c.n}-day`} mark ${iso(c.at)}: `;
    if (!r) { run.not_reached++; continue; }
    const lp = (run.by_launchpad[c.t.lp] ??= { passed: 0, failed: 0, unknown: 0 });
    let rec;
    const tries0 = markReopened(old) ? 0 : old.tries || 0; // fresh tries under a fixed price source
    if (r.transient) { // the RPC failed, or a quote price could not be asked: not a try, never settles the launch; read again later
      if (r.price_down) run.price_down_launches++; else run.rpc_failed_launches++;
      rec = { ...old, at: c.at, ok: null, read_at: now, tries: tries0, pv: MARK.price_version, ...(r.price_down ? {} : { rpc_fails: (old.rpc_fails || 0) + 1 }), why: String(r.reason || 'RPC failed').slice(0, 120) };
      lines.push(`${head}${r.price_down ? 'QUOTE PRICE NOT ASKED' : 'RPC FAILED'} (${rec.why}), read again next run`);
    } else {
      rec = { at: c.at, ok: r.ok, read_at: now, tries: tries0 + 1, pv: MARK.price_version, pools: r.pools, ...(r.found ? { found: r.found } : {}), ...(old.rpc_fails ? { rpc_fails: old.rpc_fails } : {}) };
      if (r.ok === null) { rec.why = String(r.reason || 'no verdict').slice(0, 120); if (Number.isFinite(r.usd)) rec.usd = +r.usd.toFixed(2); }
      else {
        rec.usd = +r.usd.toFixed(2); rec.b = r.bound === 'exact' ? 'exact' : 'upper';
        if (r.pool) rec.pool = r.pool;
        if (r.quote) rec.q = r.quote;
        if (Number.isFinite(r.price)) rec.px = r.price;
        if (Number.isFinite(r.seen)) rec.seen = r.seen;
        run[rec.b]++;
      }
      run.read++;
      if (r.ok === 1) { run.passed++; lp.passed++; lines.push(`${head}passed, ${usd(r.usd)} (${rec.b})`); }
      else if (r.ok === 0) { run.failed++; lp.failed++; lines.push(`${head}FAILED, ${usd(r.usd)} (${rec.b}); under the bar from ${iso(rec.seen)}`); }
      else {
        run.unknown++; lp.unknown++; if (rec.tries >= MARK.tries) run.unknown_final++;
        const why = rec.why.split(';')[0].slice(0, 70); run.reasons[why] = (run.reasons[why] || 0) + 1;
        lines.push(`${head}no verdict (${rec.why})${Number.isFinite(rec.usd) ? `, largest pool read ${usd(rec.usd)}` : ''}; try ${rec.tries} of ${MARK.tries}`);
      }
    }
    c.reg[k] = rec; c.t.marks[k] = rec;
  }
  run.price_calls = markPrices.calls; run.ms = Date.now() - t0;
  // pending: launches with a mark due and no reading after this run (over the limit, not reached, or the RPC failed);
  // retrying: read with no verdict, to be tried again (under MARK.tries)
  run.pending = run.over_limit + run.not_reached + run.rpc_failed_launches + run.price_down_launches; run.retrying = run.unknown - run.unknown_final;
  run.price_sources = { ...markPrices.sources }; run.prices_missing_by_quote = { ...markPrices.missing };
  console.log(`\nLiquidity at the marks (SHED's own read on Solana; RPC: ${run.rpc === 'public' ? 'public endpoint' : 'SOLANA_RPC_URL'}): ${run.candidates} launches have a mark due (${Object.entries(run.by_mark).map(([k, n]) => `${k} ${n}`).join(', ')}), ${run.asked} asked${run.over_limit ? ` (${run.over_limit} over the run limit, next run)` : ''}; ${run.read} read: ${run.passed} passed, ${run.failed} failed (${run.exact} exact, ${run.upper} upper bounds), ${run.unknown} no verdict (${Object.entries(run.reasons).map(([k, n]) => `${k}: ${n}`).join('; ') || 'none'}; ${run.unknown_final} for good); ${run.rpc_failed_launches} RPC failures (not counted as a try); ${run.not_reached} not reached${run.stopped ? ` (stopped: ${run.stopped})` : ''}; ${run.price_down_launches} waiting for a quote price that could not be asked; ${run.pending} still pending, ${run.retrying} to be tried again${run.reopened ? `; ${run.reopened} read again with fresh tries (price_version ${MARK.price_version})` : ''}. Quote prices found by source: ${Object.entries(run.price_sources).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}; not found, by quote mint: ${Object.entries(run.prices_missing_by_quote).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}. ${run.pumpswap_derived} PumpSwap pools derived, ${run.found_from_migration} pools found from a migration. ${run.rpc_calls} RPC calls (${run.rpc_failed} failed; ${Object.entries(run.by_method).map(([k, n]) => `${k} ${n}`).join(', ')}), ${run.anchors} blocks found at a mark; quote prices asked ${run.prices_asked}, missing ${run.prices_missing}, ${run.price_calls} CoinGecko price calls from ${priceFrom}; ${run.ms} ms.`);
  lines.slice(0, 200).forEach(l => console.log(l));
  return run;
}
// A quote token's US-dollar price at a mark (markStep -> readMarks), from CoinGecko, at most MARK.price_calls calls a run,
// every reply cached for the run. get(path, params) -> JSON or null (404): the run's cg(); --rejudge passes a test file.
//   SOL, USDC, USDT (MARK_COINS): /coins/{id}/market_chart/range over the marks this run reads (markPrices.window, plus
//     price_gap_hours before), split into spans of MARK_CHART_DAYS so CoinGecko returns hourly prices (it does for 1 to
//     90 days); the last price at or before the mark (priceFromChart). One call per coin per run. Not the token OHLCV:
//     that reads the token's most liquid pool, and wSOL's reached back only a day on 4 Dec (18 hourly rows), so 48
//     launches with older marks had no price.
//   Any other quote token: its token OHLCV (/onchain/networks/solana/tokens/{address}/ohlcv/hour, 1,000 hourly candles,
//     with before_timestamp for a mark older than 40 days); where no candle covers the mark, the OHLCV of its top pools
//     (/onchain/networks/solana/tokens/{address}/pools, then /onchain/networks/solana/pools/{pool}/ohlcv/hour with
//     token = the quote mint), up to MARK.price_pools pools holding at least price_pool_min_usd now.
// Returns US$, null (the sources answered and none has a price at the mark: no verdict, a try) or PRICE_UNAVAILABLE (a
// call failed or the cap is reached: the launch waits, not a try). No price never passes a launch.
const MARK_COINS = { So11111111111111111111111111111111111111112: 'solana', EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'usd-coin', Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'tether' };
const MARK_CHART_DAYS = 85;
const markPrices = { replies: new Map(), calls: 0, failed: 0, logged: {}, window: null, started: null, missing: {}, sources: {} };
async function markGet(get, kind, path, params) { // cached; undefined = could not ask (cap or failed call)
  const ck = `${path}?${new URLSearchParams(params)}`;
  if (markPrices.replies.has(ck)) return markPrices.replies.get(ck);
  if (markPrices.calls >= MARK.price_calls) return undefined;
  markPrices.calls++;
  let res;
  try { res = (await get(path, params)) ?? null; }
  catch (e) { markPrices.failed++; if (markPrices.failed <= 3) console.log(`\nQuote price at a mark: a CoinGecko call failed (${kind}); the launches it was for wait for a later run: ${redactUrl(e)}`); return undefined; }
  if (!markPrices.logged[kind]) { markPrices.logged[kind] = true; console.log(`\n${kind} reply for the quote prices: ${markShape(res)}.`); } // field names checked, not guessed
  markPrices.replies.set(ck, res);
  return res;
}
function markShape(res) {
  if (res === null) return 'none (404)';
  const t = v => (Array.isArray(v) ? `array of ${v.length}` : typeof v), when = s => (Number.isFinite(+s) ? new Date(+s > 1e12 ? +s : +s * 1000).toISOString() : '?');
  if (Array.isArray(res?.prices)) { const r = res.prices; return `top-level keys ${JSON.stringify(Object.keys(res))}; prices ${r.length} rows, first ${JSON.stringify((r[0] || []).map(v => typeof v))}, oldest ${when(r[0]?.[0])}, newest ${when(r[r.length - 1]?.[0])}`; }
  const a = res?.data?.attributes, rows = a?.ohlcv_list;
  if (Array.isArray(rows)) return `top-level keys ${JSON.stringify(Object.keys(res))}; attributes keys ${JSON.stringify(Object.keys(a))}; ohlcv_list ${rows.length} rows, first ${JSON.stringify((rows[0] || []).map(v => typeof v))}, newest ${when(rows[0]?.[0])}, oldest ${when(rows[rows.length - 1]?.[0])}`;
  if (Array.isArray(res?.data)) return `top-level keys ${JSON.stringify(Object.keys(res))}; data ${res.data.length} items, first item keys ${JSON.stringify(Object.keys(res.data[0] || {}))}, attributes keys ${JSON.stringify(Object.keys(res.data[0]?.attributes || {}))}`;
  return `top-level keys ${JSON.stringify(Object.keys(res || {}))}; data ${t(res?.data)}`;
}
async function markPrice(mint, atMs, get = cg) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(mint)) || !Number.isFinite(atMs)) return null;
  const gap = MARK.price_gap_hours, found = (src, v) => { markPrices.sources[src] = (markPrices.sources[src] || 0) + 1; return v; };
  const miss = () => { markPrices.missing[mint] = (markPrices.missing[mint] || 0) + 1; return null; };
  const coin = MARK_COINS[mint];
  if (coin) {
    const [w0, w1] = markPrices.window || [atMs, atMs], span = MARK_CHART_DAYS * DAY, k = Math.floor((atMs - w0) / span);
    // span k of the window: [w0 + k span, w0 + (k + 1) span), from price_gap_hours + 1 before it to an hour after its last
    // mark (never past the time the step started): under 90 days, so hourly prices, and the same range for every mark in it
    const from = w0 + k * span - (gap + 1) * HOUR, to = Math.min(markPrices.started || Date.now(), Math.min(w1, w0 + (k + 1) * span) + HOUR);
    const res = await markGet(get, 'Coin market chart (range)', `/coins/${coin}/market_chart/range`, { vs_currency: 'usd', from: Math.floor(from / 1000), to: Math.ceil(to / 1000) });
    if (res === undefined) return PRICE_UNAVAILABLE;
    const v = priceFromChart(res, atMs, gap);
    return v ? found(`coin:${coin}`, v) : miss();
  }
  const before = atMs < Date.now() - 40 * DAY ? Math.ceil((atMs + 1) / (30 * DAY)) * 30 * DAY : null, bt = before ? { before_timestamp: Math.floor(before / 1000) } : {};
  const res = await markGet(get, 'Token OHLCV (hour)', `/onchain/networks/solana/tokens/${mint}/ohlcv/hour`, { aggregate: 1, limit: 1000, currency: 'usd', ...bt });
  if (res === undefined) return PRICE_UNAVAILABLE;
  const v = priceFromOhlcv(res, atMs, gap);
  if (v) return found('token_ohlcv', v);
  const list = await markGet(get, 'Token pools', `/onchain/networks/solana/tokens/${mint}/pools`, { page: 1 });
  if (list === undefined) return PRICE_UNAVAILABLE;
  const pools = (Array.isArray(list?.data) ? list.data : []).map(x => ({ a: String(x?.attributes?.address || addr(x?.id)), r: +x?.attributes?.reserve_in_usd }))
    .filter(x => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x.a) && x.r >= MARK.price_pool_min_usd).slice(0, MARK.price_pools);
  for (const pl of pools) {
    const r2 = await markGet(get, 'Pool OHLCV (hour)', `/onchain/networks/solana/pools/${pl.a}/ohlcv/hour`, { aggregate: 1, limit: 1000, currency: 'usd', token: mint, ...bt });
    if (r2 === undefined) return PRICE_UNAVAILABLE;
    const v2 = priceFromOhlcv(r2, atMs, gap);
    if (v2) return found('pool_ohlcv', v2);
  }
  return miss();
}

function lastQualified(series, now) {
  const V = RULES.volume_24h_usd, points = new Set();
  for (const [ts, x] of series) if (x.v > 0) for (let m = 0; m < 6; m++) if (ts + m * CANDLE <= now) points.add(ts + m * CANDLE);
  for (const g of [...points].sort((a, b) => b - a)) {
    let w = 0;
    for (const [ts, x] of series) if (ts > g - WINDOW && ts <= g) w += x.v;
    if (w >= V) return g;
  }
  return null;
}

// snapshot.rule_check: the rule in use, counted by the script on its own, so the log can check the snapshot's tokens
// reproduce it. Launch ages and survival use the snapshot's rounded days (day, W), exactly as the page reads them.
// Rule B was picked from the candidate rules measured in rule_test (2 Dec 11:49 snapshot, docs/PLAN.md).
function ruleCheck(scene, { day, W }) {
  const lps = [...new Set(scene.map(t => t.lp))], groups = ['all', ...lps], inG = g => t => g === 'all' || t.lp === g;
  const per = f => Object.fromEntries(groups.map(g => [g, f(scene.filter(inG(g)))]));
  // Lasted n days: still trading n days after launch (D) and not under the liquidity bar at any mark up to n (marksOk).
  const L = t => day(t.created), lastedTrade = (t, n) => t.death === null || day(t.death) - L(t) > n, lasted = (t, n) => lastedTrade(t, n) && marksOk(t, n);
  // The read at the marks (RULES.liquidity_at_mark), over the launches judged at n days: tested = read at the n-day mark
  // (passed + failed + unknown); pending = lasted n days by trading, earlier marks not failed, no verdict yet; trading =
  // tested + pending (they lasted to the mark by trading when read, or now); lasted = as above. exact / upper: how the
  // passed and failed figures were read.
  const markBlock = (n, sel) => {
    const one = s => {
      const j = s.filter(t => sel(t) && L(t) <= W - n), v = t => markVal(t, n), b = t => t.marks?.[markKey(n)]?.b;
      const tested = j.filter(t => v(t) !== undefined), pending = j.filter(t => v(t) === undefined && lastedTrade(t, n) && marksOk(t, n));
      return { judged: j.length, trading: tested.length + pending.length, tested: tested.length, passed: tested.filter(t => v(t) === 1).length, failed: tested.filter(t => v(t) === 0).length,
        unknown: tested.filter(t => v(t) === -1).length, pending: pending.length, lasted: j.filter(t => lasted(t, n)).length,
        lasted_if_unknown_failed: j.filter(t => lasted(t, n) && MARK.days.filter(d => d <= n).every(d => markVal(t, d) === 1)).length,
        exact: tested.filter(t => v(t) !== -1 && b(t) === 'exact').length, upper: tested.filter(t => v(t) !== -1 && b(t) !== 'exact').length };
    };
    return { all: one(scene), by_launchpad: Object.fromEntries(lps.map(lp => [lp, one(scene.filter(t => t.lp === lp))])) };
  };
  const R = RULES.alive_reserve_usd, V = RULES.volume_24h_usd, v = t => (Number.isFinite(t.v24) ? t.v24 : 0);
  const known = t => t.lq !== 'unknown';
  const alive = scene.filter(t => t.alive), dead = scene.filter(t => !t.alive);
  const q = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? [0.1, 0.25, 0.5, 0.75, 0.9].map(p => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))])) : null; };
  const fromLaunch = t => t.loose - t.created < 60e3, noPhase = t => !fromLaunch(t) && t.death - t.loose < 60e3; // a minute of slack: reused times are rounded
  const phase = dead.filter(t => !fromLaunch(t) && !noPhase(t)).map(t => (t.death - t.loose) / HOUR).sort((a, b) => a - b);
  return {
    about: 'The still-trading rule in use (rules), counted by the script over the fair set (every token in the snapshot). still_trading: trading now with liquidity known to pass. trading_liquidity_unknown: trading at the bar now, liquidity unknown (lq unknown: SHED\'s read on Solana failed, no earlier read found the token under the bar, and either a launchpad curve of it went unread for want of a quote price (rules.liquidity_unpriced_curve) or CoinGecko reports under rules.liquidity_unknown_below_usd or a figure at the bar that is not counted without a reading; rules.liquidity_precedence), so judged by trading alone; shown apart, never added to still_trading silently. Both have D null. judged_week / lasted_week: launches at least 7 days old (L <= window_days - 7), and how many were still trading 7 days after launch (D null or D - L > 7) and not under the liquidity bar at their 24-hour or 7-day mark (m1 and m7 not 0: day_mark, week_mark); judged_day / lasted_day the same for 1 day (m1 not 0); judged_day_rt / lasted_day_rt the same over tokens with rt 1 only (sampled at a random time in their hour), the day-one figures to quote. judged_month_followed / lasted_month_followed: launches followed from birth (f 1) at least 30 days old, and how many were still trading 30 days after launch (m1, m7 and m30 not 0). failing_now: tokens not trading now, by which bar they miss (liquidity only counts known liquidity). drop_off: one_hour_after_launch = never held the volume bar (the one-hour rule, not a measured time); at_snapshot = dropped off at the snapshot time (tokens that fail only on liquidity); at_last_run_trading = dated at the last run that counted the launch as still trading, because its candles put the drop-off earlier (rules.drop_off); chain_dated = dated from SHED\'s reading on Solana (rules.drop_off_chain). loosening: dropped-off tokens loose from launch, with no pale phase, or with a measured one. liquidity: which figure rule B used (lq): pool = CoinGecko\'s main pool (pool_read_failed of them at the volume bar, where the read on Solana failed and CoinGecko\'s figure under the bar stands; pool_trading_read_failed of those still trading on it: always 0, since CoinGecko\'s figure can fail a token but never pass it); chain = read on Solana by SHED (chain_remembered of them from an earlier run, because this run\'s read failed; chain_coingecko_at_bar of them with CoinGecko\'s own figure, rg, at the bar while SHED\'s reading is under it); unknown = neither, of which unknown_read_failed were read this run and failed, the rest were not read because they are under the volume bar. run.onchain counts this run\'s reads.',
    scene: scene.length,
    fair: { followed: scene.filter(t => t.f === 1).length, backfilled: scene.filter(t => t.f === 2).length },
    still_trading: per(s => s.filter(t => t.alive && known(t)).length),
    trading_liquidity_unknown: per(s => s.filter(t => t.alive && !known(t)).length),
    judged_week: per(s => s.filter(t => L(t) <= W - 7).length),
    lasted_week: per(s => s.filter(t => L(t) <= W - 7 && lasted(t, 7)).length),
    judged_day: per(s => s.filter(t => L(t) <= W - 1).length),
    lasted_day: per(s => s.filter(t => L(t) <= W - 1 && lasted(t, 1)).length),
    judged_day_rt: per(s => s.filter(t => t.rt && L(t) <= W - 1).length),
    lasted_day_rt: per(s => s.filter(t => t.rt && L(t) <= W - 1 && lasted(t, 1)).length),
    judged_month_followed: per(s => s.filter(t => t.f === 1 && L(t) <= W - 30).length),
    lasted_month_followed: per(s => s.filter(t => t.f === 1 && L(t) <= W - 30 && lasted(t, 30)).length),
    // Liquidity at the marks (rules.liquidity_at_mark): day_mark for the day-one figures (rt: over rt 1 only, the figure
    // to quote), week_mark for week one, month_mark over launches followed from birth (f 1).
    day_mark: { about: 'Liquidity at the 24-hour mark, read on Solana by SHED (rules.liquidity_at_mark; m1 on each token), over the launches at least a day old (L <= window_days - 1). tested = read at the mark: passed (1), failed (0: under rules.alive_reserve_usd, so it did not last a day; its drop-off is dated from the chain, rules.drop_off_chain) and unknown (-1: could not be checked, a read with no verdict after rules.liquidity_at_mark_tries tries or a pool SHED does not decode; counted as lasting, as before this rule). pending = lasted a day by trading and not read yet, or read with no verdict and still being tried, or the RPC failed (the next runs read them; counted as lasting meanwhile). trading = tested + pending. lasted = lasted_day (trading for a day, not failed at the mark); lasted_if_unknown_failed = the same with unknown and pending counted as failed (the low end of the range). exact / upper: how the passed and failed figures were read (an upper bound can fail a launch; a figure at the bar passes either way). rt: the same over tokens with rt 1 (lasted = lasted_day_rt).', ...markBlock(1, () => true), rt: markBlock(1, t => !!t.rt) },
    week_mark: { about: 'The same at the 7-day mark (m7), over launches at least 7 days old; lasted = lasted_week. Read only for launches whose 24-hour mark passed or could not be checked.', ...markBlock(7, () => true) },
    month_mark: { about: 'The same at the 30-day mark (m30), over launches followed from birth (f 1) at least 30 days old; lasted = lasted_month_followed.', ...markBlock(30, t => t.f === 1) },
    failing_now: {
      liquidity_only: dead.filter(t => known(t) && t.liq < R && v(t) >= V).length,
      volume_only: dead.filter(t => !(known(t) && t.liq < R) && v(t) < V).length,
      both: dead.filter(t => known(t) && t.liq < R && v(t) < V).length,
      by_launchpad_liquidity_only: Object.fromEntries(lps.map(lp => [lp, dead.filter(t => t.lp === lp && known(t) && t.liq < R && v(t) >= V).length])),
    },
    drop_off: {
      one_hour_after_launch: dead.filter(t => Math.abs(t.death - (t.created + HOUR)) < 60e3).length,
      at_snapshot: dead.filter(t => day(t.death) >= W - 1e-3).length,
      at_last_run_trading: dead.filter(t => t.held).length, // set in finalize(); a reused launch keeps the drop-off it had
      // dated from SHED's reading on Solana (rules.drop_off_chain): its drop-off is one of its chain dates
      chain_dated: dead.filter(t => chainDates(t).some(x => Math.abs(Math.max(t.created, x.at) - t.death) < 60e3)).length,
    },
    loosening: {
      from_launch: dead.filter(fromLaunch).length,
      no_phase: dead.filter(noPhase).length,
      measured: phase.length,
      measured_median_hours: phase.length ? +phase[Math.floor(phase.length / 2)].toFixed(1) : null,
      measured_a_day_or_more: phase.filter(h => h >= 24).length,
    },
    liquidity: {
      total: scene.filter(t => t.lq === 'total').length, pool: scene.filter(t => t.lq === 'pool').length,
      pool_read_failed: scene.filter(t => t.lq === 'pool' && t.lqw).length, pool_trading_read_failed: scene.filter(t => t.lq === 'pool' && t.lqw && t.alive).length,
      chain: scene.filter(t => t.lq === 'chain').length, chain_remembered: scene.filter(t => t.lq === 'chain' && Number.isFinite(t.lqm)).length,
      chain_coingecko_at_bar: scene.filter(t => t.lq === 'chain' && t.liq < R && Number.isFinite(t.liqCg) && t.liqCg >= R).length,
      unknown: scene.filter(t => t.lq === 'unknown').length, unknown_read_failed: scene.filter(t => t.lq === 'unknown' && t.lqw).length,
      unknown_by_launchpad: Object.fromEntries(lps.map(lp => [lp, scene.filter(t => t.lp === lp && t.lq === 'unknown').length])),
      total_under_main_pool: scene.filter(t => Number.isFinite(t.totalReserve) && t.totalReserve < 0.99 * t.reserve).length,
    },
    // The tokens still trading today (liquidity known): 10th, 25th, 50th, 75th, 90th percentiles.
    alive_now: {
      n: alive.filter(known).length, percentiles: [10, 25, 50, 75, 90],
      liquidity_usd: q(alive.filter(known).map(t => t.liq)), v24_usd: q(alive.filter(known).map(t => t.v24)),
      trades24: q(alive.filter(known).map(t => tradeFacts(t).trades)), trades_unknown: alive.filter(known).filter(t => !Number.isFinite(tradeFacts(t).trades)).length,
    },
  };
}

// The log lines to check rule_check by: the snapshot's tokens, counted the way the page counts (days, rounded),
// must reproduce the script's counts; every token must have L <= S <= D <= window_days (S and D null together),
// an f of 1 or 2 and an lq (pool, chain or unknown; total is from before 2 Dec). A token trading with liquidity unknown
// must carry lqw: under the rule of 4 Dec it is unknown only because its read on Solana failed. A token still trading
// on CoinGecko's figure (lq pool) should not exist: every token at the volume bar is read, a failed read never passes on
// CoinGecko's figure, and a token under the volume bar is not still trading (until the curve readers of 4 Dec, a token
// on a curve SHED could not read passed that way).
function logRuleCheck(snapshot) {
  const rc = snapshot.rule_check, W = snapshot.window_days, r = snapshot.rules, T = snapshot.tokens;
  const count = f => Object.fromEntries(Object.keys(rc.still_trading).map(g => [g, T.filter(t => (g === 'all' || t.lp === g) && f(t)).length]));
  // as the page counts: D, and no mark up to n failed (m1, m7, m30 of 0)
  const ok = (t, n) => (t.D === null || t.D - t.L > n) && [1, 7, 30].filter(d => d <= n).every(d => t[`m${d}`] !== 0);
  const mine = {
    still_trading: count(t => t.D === null && t.lq !== 'unknown'),
    trading_liquidity_unknown: count(t => t.D === null && t.lq === 'unknown'),
    judged_week: count(t => t.L <= W - 7), lasted_week: count(t => t.L <= W - 7 && ok(t, 7)),
    judged_day: count(t => t.L <= W - 1), lasted_day: count(t => t.L <= W - 1 && ok(t, 1)),
    judged_day_rt: count(t => t.rt === 1 && t.L <= W - 1), lasted_day_rt: count(t => t.rt === 1 && t.L <= W - 1 && ok(t, 1)),
    judged_month_followed: count(t => t.f === 1 && t.L <= W - 30), lasted_month_followed: count(t => t.f === 1 && t.L <= W - 30 && ok(t, 30)),
  };
  const diff = Object.keys(mine).filter(k => JSON.stringify(mine[k]) !== JSON.stringify(rc[k]));
  // the mark counts the page prints (rule_check.day_mark), from the tokens' m1 alone
  const markMine = (n, sel) => { const j = T.filter(t => sel(t) && t.L <= W - n), k = `m${n}`; return { tested: j.filter(t => t[k] !== undefined).length, passed: j.filter(t => t[k] === 1).length, failed: j.filter(t => t[k] === 0).length, unknown: j.filter(t => t[k] === -1).length }; };
  const markDiff = [['day_mark', 1, () => true, x => x], ['day_mark.rt', 1, t => t.rt === 1, x => x?.rt], ['week_mark', 7, () => true, x => x]].filter(([, n, sel, pick]) => {
    const blk = pick(rc[n === 1 ? 'day_mark' : 'week_mark'])?.all; if (!blk) return false;
    const m = markMine(n, sel); return Object.keys(m).some(k => m[k] !== blk[k]);
  }).map(x => x[0]);
  const dm = rc.day_mark?.rt?.all, wm = rc.week_mark?.all;
  if (dm) console.log(`Liquidity at the marks: 24-hour mark (rt 1) ${dm.tested} tested of ${dm.trading} that lasted a day by trading: ${dm.passed} passed, ${dm.failed} failed, ${dm.unknown} could not be checked, ${dm.pending} not read yet (${dm.exact} exact, ${dm.upper} upper bounds); lasted a day ${dm.lasted} of ${dm.judged}. All launches: ${rc.day_mark.all.tested} tested, ${rc.day_mark.all.passed} passed, ${rc.day_mark.all.failed} failed, ${rc.day_mark.all.unknown} could not be checked, ${rc.day_mark.all.pending} not read yet. 7-day mark: ${wm ? `${wm.tested} tested, ${wm.passed} passed, ${wm.failed} failed, ${wm.unknown} could not be checked, ${wm.pending} not read yet` : 'none'}. Tokens reproduce these: ${markDiff.length ? `NO (${markDiff.join(', ')})` : 'yes'}. Failed at the 24-hour mark yet D - L over 1 (should be only launches a run counted as still trading on a reading from Solana after the mark): ${T.filter(t => t.m1 === 0 && t.L <= W - 1 && (t.D === null || t.D - t.L > 1)).length}.`);
  const bad = T.filter(t => (t.D === null) !== (t.S === null) || (t.D !== null && !(t.L <= t.S && t.S <= t.D && t.D <= W + 1e-4))).length;
  const badF = T.filter(t => t.f !== 1 && t.f !== 2).length, badLq = T.filter(t => !['total', 'pool', 'chain', 'unknown'].includes(t.lq)).length;
  const unkNoWhy = T.filter(t => t.D === null && t.lq === 'unknown' && !t.lqw).length, chainAlive = T.filter(t => t.D === null && t.lq === 'chain').length;
  const chainOdd = T.filter(t => t.lq === 'chain' && ((t.D === null && t.r < r.alive_reserve_usd - 1) || (typeof t.lqm === 'string' && !t.lqw))).length;
  const poolAlive = T.filter(t => t.D === null && t.lq === 'pool').length;
  const all = k => rc[k].all, byLp = (a, b) => Object.keys(rc[a]).filter(g => g !== 'all').map(g => `${g} ${rc[a][g]}${b ? `/${rc[b][g]}` : ''}`).join(', ');
  console.log(`Rule B ($${r.alive_reserve_usd}+ liquidity, $${r.volume_24h_usd}+ traded in 24 hours) over the fair set (${rc.fair.followed} followed from birth, ${rc.fair.backfilled} backfilled): ${all('still_trading')} of ${rc.scene} still trading, ${all('trading_liquidity_unknown')} more trading with liquidity unknown; ${all('lasted_day')} of ${all('judged_day')} launches at least a day old lasted a day; ${all('lasted_week')} of ${all('judged_week')} at least 7 days old lasted a week. Snapshot reproduces these: ${diff.length ? `NO (${diff.join(', ')})` : 'yes'}. Tokens breaking L <= S <= D: ${bad} (should be 0). Without f 1 or 2: ${badF}; without lq: ${badLq} (should be 0). Trading with liquidity unknown and no failed read recorded (lqw): ${unkNoWhy}; read on Solana and still trading under the bar, or a remembered reading without its reason: ${chainOdd} (both should be 0); still trading on a reading from Solana: ${chainAlive}; still trading on CoinGecko's figure: ${poolAlive} (should be 0).`);
  console.log(`  by launchpad, still trading: ${byLp('still_trading')}; liquidity unknown and trading: ${byLp('trading_liquidity_unknown')}; lasted a day: ${byLp('lasted_day', 'judged_day')}; lasted a day, sampled at random times: ${byLp('lasted_day_rt', 'judged_day_rt')}; followed from birth, lasted a month: ${byLp('lasted_month_followed', 'judged_month_followed')}; lasted a week: ${byLp('lasted_week', 'judged_week')}`);
  const f = rc.failing_now, d = rc.drop_off, l = rc.loosening, a = rc.alive_now, q = rc.liquidity;
  console.log(`  not trading now: ${f.liquidity_only} fail only on liquidity (${Object.entries(f.by_launchpad_liquidity_only).map(([g, n]) => `${g} ${n}`).join(', ')}), ${f.volume_only} only on volume, ${f.both} on both. Drop-offs one hour after launch (never held the bar): ${d.one_hour_after_launch}; at the snapshot time: ${d.at_snapshot}; held at the last run that counted the launch as still trading: ${d.at_last_run_trading}.`);
  console.log(`  liquidity from CoinGecko's main pool ${q.pool} (${q.pool_read_failed ?? 0} at the volume bar after a failed read, ${q.pool_trading_read_failed ?? 0} of them still trading on it, should be 0), read on Solana by SHED ${q.chain ?? 0} (${q.chain_remembered ?? 0} remembered from an earlier run; ${q.chain_coingecko_at_bar ?? 0} under the bar where CoinGecko reports the bar or more), unknown ${q.unknown} (${q.unknown_read_failed ?? 0} after a failed read; ${Object.entries(q.unknown_by_launchpad).map(([g, n]) => `${g} ${n}`).join(', ')}); token total under the main pool: ${q.total_under_main_pool}.`);
  console.log(`  loosening: ${l.from_launch} loose from launch, ${l.no_phase} with no pale phase, ${l.measured} measured (median ${l.measured_median_hours} hours, ${l.measured_a_day_or_more} a day or more).`);
  console.log(`  still trading now (${a.n}), 10/25/50/75/90th percentiles: liquidity ${a.liquidity_usd?.join(' / ')}; v24 ${a.v24_usd?.join(' / ')}; trades24 ${a.trades24?.join(' / ') ?? 'unknown'} (${a.trades_unknown} unknown)`);
}


// ---------------------------------------------------------------------------------------------
// One-off dead-pool test (docs/PLAN.md, "From the hackathon check"; docs/research/hackathon-check-2-dec.md, item 3).
// Can launches that already died be found straight from the API for an old window? If so, the 60-day scene could be
// fair at the source and 30-day survival measurable. Tries, within budget_calls:
//   a. include_inactive_source=true on tokens/multi, a single token, a single pool and pools/multi, for tokens we
//      know dropped off (look-back sample and followed from birth), and whether last_trade_timestamp appears and
//      matches our last trading candle;
//   b. whether megafilter still lists the pools of launches we followed from birth that dropped off;
//   c. megafilter on one hour 30 days ago: plain, reserve_in_usd_max, h24_volume_usd_max, tx_count_max, and
//      include_inactive_source (which its docs do not list);
//   d. exact counts of the pools megafilter lists in the same short window fresh, 15, 30 and 59 days ago (and a
//      90-day probe), to see whether old windows hold the true launch volume or only a sliver;
//   e. OHLCV for dead pools found in c, and a dead token's OHLCV with and without the flag;
//   f. the raw pool record of a few Meteora DBC pools that trade $5,000+ a day but show almost no liquidity.
// Every request is recorded with its HTTP status and (redacted) error, so a wrong parameter shows as a 4xx. Writes
// data/deadpool-test.json once; later runs skip it while the file exists (force with --deadpool). Nothing here
// changes the snapshot or the scene.
// ---------------------------------------------------------------------------------------------
const DEADPOOL_OUT = args['deadpool-out'] ?? 'data/deadpool-test.json';
const DEADPOOL = {
  budget_calls: 60,
  filter_hours_ago: [720, 721],   // c: one full hour, 30 days ago
  filters: {
    plain: {},
    reserve_max_1000: { reserve_in_usd_max: 1000 },
    volume_24h_max_100: { h24_volume_usd_max: 100 },
    no_trades_24h: { tx_count_max: 0, tx_count_duration: '24h' },
    inactive: { include_inactive_source: true },
    inactive_reserve_max_1000: { include_inactive_source: true, reserve_in_usd_max: 1000 },
  },
  // d: window length per launchpad, short enough that the fresh window fits in a few pages (Pump.fun lists about
  // 1,000 new pools an hour when fresh, Meteora DBC about 80; data/coverage.json), the same at every age.
  count: [{ dex: 'pump-fun', hours: 0.03 }, { dex: 'meteora-dbc', hours: 0.3 }],
  count_ages_hours: [2, 360, 720, 1416],
  count_max_pages: 3,
  far_probe_hours: 2160,          // 90 days ago, page 1 only: does megafilter go back that far at all?
};

// One request that never throws: { status, body, error }. Retries 429 and 5xx like cg(). The key stays in the header.
async function cgRaw(path, params = {}) {
  const url = `${BASE}${path}${Object.keys(params).length ? '?' + new URLSearchParams(params) : ''}`;
  let last = { status: 0, body: null, error: 'not sent' };
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now(); calls++;
    try {
      const res = await fetch(url, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } });
      const text = await res.text();
      let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
      last = { status: res.status, body: res.ok ? body : null, error: res.ok ? null : redact(text.slice(0, 300)) };
      if (res.status !== 429 && res.status < 500) return last;
    } catch (e) { last = { status: 0, body: null, error: redact(e.message) }; }
    await sleep(1000 * 2 ** attempt);
  }
  return last;
}

async function deadPoolTest(list, registry, now) {
  const t0 = Date.now(), startCalls = calls;
  const used = () => calls - startCalls, over = () => used() >= DEADPOOL.budget_calls;
  const iso = ts => (Number.isFinite(ts) ? new Date(ts).toISOString() : null);
  const num = x => (x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : Math.round(+x));
  const requests = [], skipped = [];
  console.log('Dead-pool test: can launches that already died be found from the API?');

  // One recorded request. Returns the body (or null). The record holds no key: only the path, params and status.
  async function ask(section, template, path, params = {}, addresses = []) {
    if (over()) { skipped.push({ section, endpoint: template, params }); return null; }
    const r = await cgRaw(path, params);
    const rec = { section, endpoint: template, params, status: r.status, ...(r.error ? { error: r.error } : {}), ...(addresses.length ? { addresses } : {}) };
    requests.push(rec);
    return { body: r.body, rec };
  }
  const rowsOf = body => (Array.isArray(body?.data) ? body.data : body?.data ? [body.data] : []);
  // Keys that could mark an inactive source or the last trade, on any record's attributes.
  const markerKeys = attrs => Object.keys(attrs || {}).filter(k => /last_trade|inactive|active/i.test(k));
  const lastTradeOf = attrs => {
    const k = Object.keys(attrs || {}).find(x => /last_trade/i.test(x));
    if (!k) return null;
    const raw = attrs[k];
    const ts = typeof raw === 'number' ? (raw < 1e12 ? raw * 1000 : raw) : /^\d+$/.test(String(raw)) ? (+raw < 1e12 ? +raw * 1000 : +raw) : Date.parse(raw);
    return { key: k, raw, at: iso(ts), ts };
  };
  const poolSummary = rows => {
    const created = rows.map(p => Date.parse(p.attributes?.pool_created_at)).filter(Number.isFinite);
    const res = rows.map(p => +p.attributes?.reserve_in_usd).filter(Number.isFinite);
    const tx = p => { const h = p.attributes?.transactions?.h24; return h ? (+h.buys || 0) + (+h.sells || 0) : null; };
    return {
      count: rows.length,
      created_earliest: iso(Math.min(...created)), created_latest: iso(Math.max(...created)),
      reserve_usd_min: res.length ? Math.round(Math.min(...res)) : null, reserve_usd_max: res.length ? Math.round(Math.max(...res)) : null,
      rows_reserve_under_1000: res.filter(x => x < 1000).length,
      rows_no_trades_24h: rows.filter(p => tx(p) === 0).length,
      marker_keys: markerKeys(rows[0]?.attributes),
      samples: rows.slice(0, 5).map(p => ({
        pool: p.attributes?.address, dex: p.relationships?.dex?.data?.id, created: p.attributes?.pool_created_at,
        reserve_usd: num(p.attributes?.reserve_in_usd), volume_h24_usd: num(p.attributes?.volume_usd?.h24), tx_h24: tx(p),
        ...(lastTradeOf(p.attributes) ? { last_trade: lastTradeOf(p.attributes).raw } : {}),
      })),
    };
  };
  // Our own view of a token, to compare with what the API says.
  const ours = t => ({
    mint: t.mint, lp: t.lp, launch_pool: t.launchPool, followed: !!t.followed, in_tokens_multi_this_run: !!t.inMulti,
    created: iso(t.created), dropped_off: iso(t.death), cause: t.cause,
    last_trading_candle: t.lastTradeCandle == null ? null : [iso(t.lastTradeCandle), iso(t.lastTradeCandle + CANDLE)],
  });
  // last_trade_timestamp matches when it falls inside our last trading candle (a minute's slack either side).
  const matches = (lt, t) => (lt && Number.isFinite(lt.ts) && t.lastTradeCandle != null ? lt.ts >= t.lastTradeCandle - 60e3 && lt.ts <= t.lastTradeCandle + CANDLE + 60e3 : null);

  // Tokens we know dropped off. Only tokens fetched this run have candles to compare with.
  const dead = list.filter(t => t.fetched && t.alive === false);
  const notInMulti = evenly(dead.filter(t => !t.inMulti).sort((a, b) => a.created - b.created), 10);
  const oldDead = evenly(dead.filter(t => t.inMulti && t.death < now - 14 * DAY).sort((a, b) => a.lp.localeCompare(b.lp) || a.created - b.created), 10);
  const followedDead = dead.filter(t => t.followed && t.created <= now - 6 * HOUR).sort((a, b) => a.created - b.created);
  const probe = [...new Set([...notInMulti, ...oldDead, ...evenly(followedDead, 6)])].slice(0, 30);
  const byMint = new Map(probe.map(t => [t.mint, t]));

  // a. include_inactive_source on token and pool endpoints.
  const flagOn = { include_inactive_source: true };
  const multi = {};
  for (const [label, extra] of [['plain', {}], ['inactive', flagOn]]) {
    if (!probe.length) break;
    const r = await ask('a_tokens_multi', '/onchain/networks/solana/tokens/multi/{addresses}', `/onchain/networks/solana/tokens/multi/${probe.map(t => t.mint).join(',')}`, extra, probe.map(t => t.mint));
    const rows = rowsOf(r?.body);
    const got = new Map(rows.map(x => [x.attributes?.address || addr(x.id), x.attributes || {}]));
    multi[label] = got;
    if (r) Object.assign(r.rec, { count: rows.length, asked: probe.length, marker_keys: markerKeys(rows[0]?.attributes), attribute_keys: Object.keys(rows[0]?.attributes || {}) });
  }
  const multiRows = probe.map(t => {
    const p = multi.plain?.get(t.mint), f = multi.inactive?.get(t.mint), lt = lastTradeOf(f) || lastTradeOf(p);
    return { ...ours(t), returned_plain: !!p, returned_with_flag: !!f, last_trade: lt ? { key: lt.key, raw: lt.raw, at: lt.at } : null, last_trade_in_our_last_candle: matches(lt, t) };
  });

  const singles = [];
  for (const t of [notInMulti[0] || oldDead[0], oldDead[1] || followedDead[0]].filter(Boolean)) {
    const row = ours(t);
    for (const [label, extra] of [['plain', {}], ['inactive', flagOn]]) {
      const r = await ask('a_token', '/onchain/networks/solana/tokens/{address}', `/onchain/networks/solana/tokens/${t.mint}`, extra, [t.mint]);
      const a = rowsOf(r?.body)[0]?.attributes;
      const lt = lastTradeOf(a);
      if (r) Object.assign(r.rec, { returned: !!a, marker_keys: markerKeys(a), attribute_keys: Object.keys(a || {}) });
      row[label] = { status: r?.rec.status ?? null, returned: !!a, last_trade: lt ? { key: lt.key, raw: lt.raw, at: lt.at } : null, last_trade_in_our_last_candle: matches(lt, t), volume_h24_usd: num(a?.volume_usd?.h24) };
    }
    singles.push(row);
  }

  const deadPools = [...new Set([...notInMulti, ...oldDead].map(t => t.launchPool).filter(Boolean))].slice(0, 10);
  const poolTests = {};
  if (deadPools.length) {
    for (const [label, extra] of [['plain', {}], ['inactive', flagOn]]) {
      const r = await ask('a_pool', '/onchain/networks/solana/pools/{address}', `/onchain/networks/solana/pools/${deadPools[0]}`, extra, [deadPools[0]]);
      const rows = rowsOf(r?.body);
      if (r) Object.assign(r.rec, poolSummary(rows), { attribute_keys: Object.keys(rows[0]?.attributes || {}) });
      poolTests[`single_${label}`] = { status: r?.rec.status ?? null, returned: rows.length };
    }
    for (const [label, extra] of [['plain', {}], ['inactive', flagOn]]) {
      const r = await ask('a_pools_multi', '/onchain/networks/solana/pools/multi/{addresses}', `/onchain/networks/solana/pools/multi/${deadPools.join(',')}`, extra, deadPools);
      const rows = rowsOf(r?.body);
      if (r) Object.assign(r.rec, poolSummary(rows), { asked: deadPools.length });
      poolTests[`multi_${label}`] = { status: r?.rec.status ?? null, returned: rows.length, asked: deadPools.length };
    }
  }

  // b. Does megafilter still list the pools of followed launches that dropped off? A window of 0.01 hours either side
  //    of each pool's creation, page 1. Not found on a full page means the page could not hold them all: inconclusive.
  const relist = [];
  for (const t of followedDead.slice(0, 4)) {
    const ago = (Date.now() - t.created) / HOUR;
    const params = { networks: 'solana', dexes: t.lp, sort: 'pool_created_at_desc', pool_created_hour_min: +(ago - 0.01).toFixed(4), pool_created_hour_max: +(ago + 0.01).toFixed(4), page: 1 };
    const r = await ask('b_followed_dead_in_megafilter', '/onchain/pools/megafilter', '/onchain/pools/megafilter', params);
    const rows = rowsOf(r?.body), found = rows.some(p => p.attributes?.address === t.launchPool);
    if (r) Object.assign(r.rec, poolSummary(rows));
    relist.push({ ...ours(t), status: r?.rec.status ?? null, rows: rows.length, listed: r ? (found ? true : rows.length >= 20 ? 'inconclusive (page full)' : false) : null });
  }

  // c. Filters on one hour 30 days ago, page 1, for each launchpad in d.
  const [F0, F1] = DEADPOOL.filter_hours_ago, filterRes = {}, deadFound = [];
  for (const { dex } of DEADPOOL.count) {
    filterRes[dex] = {};
    let plainIds = null;
    for (const [name, extra] of Object.entries(DEADPOOL.filters)) {
      const params = { networks: 'solana', dexes: dex, sort: 'pool_created_at_desc', pool_created_hour_min: F0, pool_created_hour_max: F1, include: 'base_token', page: 1, ...extra };
      const r = await ask('c_megafilter_filters', '/onchain/pools/megafilter', '/onchain/pools/megafilter', params);
      if (!r) { filterRes[dex][name] = { skipped: 'budget' }; continue; }
      const rows = rowsOf(r.body), ids = new Set(rows.map(p => p.id));
      if (name === 'plain') plainIds = ids;
      const sum = poolSummary(rows);
      Object.assign(r.rec, sum);
      const same = plainIds && name !== 'plain' && r.rec.status === 200 ? ids.size === plainIds.size && [...ids].every(i => plainIds.has(i)) : null;
      filterRes[dex][name] = { status: r.rec.status, ...(r.rec.error ? { error: r.rec.error } : {}), count: rows.length, rows_reserve_under_1000: sum.rows_reserve_under_1000, rows_no_trades_24h: sum.rows_no_trades_24h, same_rows_as_plain: same, not_in_plain: plainIds ? [...ids].filter(i => !plainIds.has(i)).length : null };
      for (const p of rows) {
        const h = p.attributes?.transactions?.h24, tx = h ? (+h.buys || 0) + (+h.sells || 0) : null;
        if (+p.attributes?.reserve_in_usd < 1000 || tx === 0) deadFound.push({ dex, pool: p.attributes?.address, mint: addr(p.relationships?.base_token?.data?.id), created: Date.parse(p.attributes?.pool_created_at), reserve: +p.attributes?.reserve_in_usd || 0, tx });
      }
    }
  }

  // d. Exact counts in a short window at each age, paged until a short page.
  const counts = {};
  for (const { dex, hours } of DEADPOOL.count) {
    counts[dex] = { window_hours: hours, ages: [] };
    for (const age of [...DEADPOOL.count_ages_hours, DEADPOOL.far_probe_hours]) {
      const far = age === DEADPOOL.far_probe_hours, ids = new Set(), w = { hours_ago: [age, +(age + hours).toFixed(4)], pages: 0, pools: 0, ended: null };
      let created = [], reserves = [];
      for (let page = 1; ; page++) {
        if (page > (far ? 1 : DEADPOOL.count_max_pages)) { w.ended = 'our page limit'; break; }
        const r = await ask('d_megafilter_counts', '/onchain/pools/megafilter', '/onchain/pools/megafilter', { networks: 'solana', dexes: dex, sort: 'pool_created_at_desc', pool_created_hour_min: age, pool_created_hour_max: +(age + hours).toFixed(4), page });
        if (!r) { w.ended = 'budget'; break; }
        w.pages++;
        if (r.rec.status !== 200) { w.ended = `HTTP ${r.rec.status}`; w.error = r.rec.error; break; }
        const rows = rowsOf(r.body);
        Object.assign(r.rec, { count: rows.length });
        let fresh = 0;
        for (const p of rows) if (!ids.has(p.id)) { ids.add(p.id); fresh++; created.push(Date.parse(p.attributes?.pool_created_at)); reserves.push(+p.attributes?.reserve_in_usd); }
        if (rows.length < 20 || fresh === 0) { w.ended = rows.length === 0 ? (page === 1 ? 'no pools' : 'empty page') : fresh === 0 ? 'page repeated' : 'short page'; break; }
      }
      created = created.filter(Number.isFinite); reserves = reserves.filter(Number.isFinite).sort((a, b) => a - b);
      Object.assign(w, {
        pools: ids.size, exact: ['short page', 'no pools', 'empty page'].includes(w.ended),
        created_earliest: iso(Math.min(...created)), created_latest: iso(Math.max(...created)),
        reserve_usd_median: reserves.length ? Math.round(reserves[Math.floor(reserves.length / 2)]) : null,
        rows_reserve_under_1000: reserves.filter(x => x < 1000).length,
      });
      counts[dex].ages.push(w);
    }
  }

  // e. OHLCV for dead pools found in c (lowest liquidity first, one per launchpad), and for a dead token we know.
  const ohlcvSummary = (rows, created) => {
    const series = rows.map(([ts, , , , , v]) => [ts * 1000, { v: +v }]).sort((a, b) => a[0] - b[0]);
    const traded = series.filter(([, x]) => x.v > 0);
    const q = lastQualified(series, Date.now());
    return {
      candles: series.length, first: iso(series[0]?.[0]), last: iso(series.at(-1)?.[0]),
      volume_usd: Math.round(series.reduce((s, [, x]) => s + x.v, 0)), last_trading_candle: iso(traded.at(-1)?.[0]),
      rule_b_dropped_off: Number.isFinite(created) ? iso(Math.min(Date.now(), Math.max(created + HOUR, q !== null ? q + CANDLE : created + HOUR))) : null,
    };
  };
  const ohlcv = [];
  const picks = DEADPOOL.count.map(({ dex }) => deadFound.filter(p => p.dex === dex && p.pool).sort((a, b) => a.reserve - b.reserve)[0]).filter(Boolean);
  for (const [i, p] of picks.entries()) {
    for (const [label, extra] of i === 0 ? [['plain', {}], ['inactive', flagOn]] : [['plain', {}]]) {
      const r = await ask('e_ohlcv_dead_pool', '/onchain/networks/solana/pools/{address}/ohlcv/hour', `/onchain/networks/solana/pools/${p.pool}/ohlcv/hour`, { aggregate: 4, limit: 1000, currency: 'usd', ...extra }, [p.pool]);
      const rows = r?.body?.data?.attributes?.ohlcv_list || [];
      const s = ohlcvSummary(rows, p.created);
      if (r) Object.assign(r.rec, s);
      ohlcv.push({ kind: 'pool found by megafilter', flag: label, dex: p.dex, pool: p.pool, mint: p.mint, created: iso(p.created), reserve_usd: Math.round(p.reserve), tx_h24: p.tx, status: r?.rec.status ?? null, ...s });
    }
  }
  const known = notInMulti[0] || oldDead[0];
  if (known) {
    for (const [label, extra] of [['plain', {}], ['inactive', flagOn]]) {
      const r = await ask('e_ohlcv_known_dead_token', '/onchain/networks/solana/tokens/{address}/ohlcv/hour', `/onchain/networks/solana/tokens/${known.mint}/ohlcv/hour`, { aggregate: 4, limit: 1000, currency: 'usd', ...extra }, [known.mint]);
      const rows = r?.body?.data?.attributes?.ohlcv_list || [];
      const s = ohlcvSummary(rows, known.created);
      if (r) Object.assign(r.rec, s);
      ohlcv.push({ kind: 'token we know dropped off', flag: label, ...ours(known), status: r?.rec.status ?? null, ...s });
    }
  }

  // f. Meteora DBC pools that trade $5,000+ a day but show almost no liquidity: the raw record, logged once.
  const dbc = list.filter(t => t.lp === 'meteora-dbc' && t.reserve < 10 && Number.isFinite(t.v24) && t.v24 >= RULES.volume_24h_usd && t.mainPool).slice(0, 6);
  let dbcProbe = null;
  if (dbc.length) {
    const pools = dbc.map(t => t.mainPool);
    const r = await ask('f_dbc_reserve', '/onchain/networks/solana/pools/multi/{addresses}', `/onchain/networks/solana/pools/multi/${pools.join(',')}`, {}, pools);
    const rows = rowsOf(r?.body);
    dbcProbe = {
      status: r?.rec.status ?? null, asked: pools.length,
      main_pool_is_launch_pool: dbc.filter(t => t.mainPool === t.launchPool).length,
      first_raw_attributes: rows[0]?.attributes ?? null,
      rows: rows.map(p => ({ pool: p.attributes?.address, dex: p.relationships?.dex?.data?.id, reserve_usd: p.attributes?.reserve_in_usd, volume_h24_usd: num(p.attributes?.volume_usd?.h24), tx_h24: p.attributes?.transactions?.h24 ?? null, locked_liquidity_percentage: p.attributes?.locked_liquidity_percentage ?? null })),
    };
  }

  // Summary, computed from the results above.
  const st = label => requests.filter(r => r.section === label).map(r => r.status);
  const fr = (dex, k) => { const x = filterRes[dex]?.[k]; return !x ? 'not run' : x.skipped ? 'skipped' : x.status !== 200 ? `HTTP ${x.status}` : `${x.count} rows (${x.rows_reserve_under_1000} under $1,000 liquidity, ${x.rows_no_trades_24h} without trades in 24 h${x.same_rows_as_plain === true ? ', same rows as plain' : x.same_rows_as_plain === false ? `, ${x.not_in_plain} not in plain` : ''})`; };
  const lts = [...multiRows.filter(r => r.last_trade), ...singles.flatMap(s => ['plain', 'inactive'].map(k => ({ ...s[k], mint: s.mint })).filter(x => x.last_trade))];
  const summary = [
    `a. tokens/multi, ${probe.length} tokens that dropped off (${notInMulti.length} the main run's tokens/multi left out, ${oldDead.length} older than 14 days, ${followedDead.length ? Math.min(6, followedDead.length) : 0} followed from birth): plain returned ${multiRows.filter(r => r.returned_plain).length} (HTTP ${st('a_tokens_multi')[0] ?? '-'}), with include_inactive_source ${multiRows.filter(r => r.returned_with_flag).length} (HTTP ${st('a_tokens_multi')[1] ?? '-'}); only with the flag: ${multiRows.filter(r => r.returned_with_flag && !r.returned_plain).length}.`,
    `a. single token: ${singles.map(s => `${s.mint.slice(0, 6)}… plain ${s.plain?.status ?? '-'}${s.plain?.returned ? '' : ' (not returned)'}, flag ${s.inactive?.status ?? '-'}${s.inactive?.returned ? '' : ' (not returned)'}`).join('; ') || 'none'}. Pools: single plain ${poolTests.single_plain?.status ?? '-'} / flag ${poolTests.single_inactive?.status ?? '-'}; multi ${poolTests.multi_plain?.returned ?? '-'} of ${deadPools.length} plain, ${poolTests.multi_inactive?.returned ?? '-'} with the flag.`,
    `a. last_trade_timestamp (or any last_trade key) seen on ${lts.length} records; inside our last trading 4-hour candle for ${lts.filter(x => x.last_trade_in_our_last_candle === true).length}, outside for ${lts.filter(x => x.last_trade_in_our_last_candle === false).length}.`,
    `b. followed launches that dropped off, still listed by megafilter around their creation time: ${relist.filter(r => r.listed === true).length} of ${relist.length} (not listed ${relist.filter(r => r.listed === false).length}, inconclusive ${relist.filter(r => typeof r.listed === 'string').length}).`,
    ...DEADPOOL.count.map(({ dex }) => `c. ${dex}, one hour ${F0 / 24} days ago, page 1: ${Object.keys(DEADPOOL.filters).map(k => `${k} ${fr(dex, k)}`).join('; ')}.`),
    ...DEADPOOL.count.map(({ dex, hours }) => `d. ${dex}, pools listed in a ${Math.round(hours * 60)}-minute window: ${(counts[dex]?.ages || []).map(w => `${w.hours_ago[0] >= 48 ? `${Math.round(w.hours_ago[0] / 24)} days` : `${w.hours_ago[0]} hours`} ago ${w.ended?.startsWith('HTTP') ? w.ended : `${w.pools}${w.exact ? '' : '+'}`}`).join(', ')}.`),
    `e. OHLCV: ${ohlcv.map(o => `${o.kind} (${o.flag}) HTTP ${o.status}, ${o.candles} candles${o.candles ? `, last trade candle ${o.last_trading_candle}` : ''}`).join('; ') || 'nothing to fetch'}.`,
    `f. Meteora DBC pools trading $${RULES.volume_24h_usd}+ with under $10 liquidity: ${dbcProbe ? `${dbcProbe.rows.length} of ${dbcProbe.asked} returned (HTTP ${dbcProbe.status}); reserve_in_usd ${dbcProbe.rows.map(r => r.reserve_usd).join(', ')}` : 'none in this run'}.`,
  ];
  const out = {
    generated_at: new Date(t0).toISOString(),
    purpose: 'One-off: can launches that already died be found straight from the CoinGecko API for an old window (docs/PLAN.md, "From the hackathon check"; docs/research/hackathon-check-2-dec.md, item 3)? Nothing here changes the snapshot or the scene.',
    method: [
      'Every request is listed in requests with its endpoint, parameters (never the key), HTTP status and any error text (redacted).',
      'Dead means dropped off under rules in this run (rule B), from this run\'s candles. last_trade_timestamp is compared with the 4-hour candle of the token\'s last trade.',
      'd counts the pools megafilter lists in the same short window at each age, paged to a short page; exact is true when it got there. If old windows list far fewer pools than fresh ones, listings drop dead pools.',
      'c records whether each filter changed the rows (same_rows_as_plain): a parameter megafilter ignores returns the plain rows rather than an error.',
    ],
    settings: DEADPOOL,
    rules: RULES,
    api: { calls: used(), minutes: +((Date.now() - t0) / 60e3).toFixed(1), skipped_for_budget: skipped },
    summary,
    a_tokens: { tokens_multi: multiRows, single_tokens: singles, pools: poolTests },
    b_followed_dead_in_megafilter: relist,
    c_megafilter_filters: { hours_ago: DEADPOOL.filter_hours_ago, results: filterRes },
    d_megafilter_counts: counts,
    e_ohlcv: ohlcv,
    f_dbc_reserve: dbcProbe,
    requests,
  };
  mkdirSync(dirname(DEADPOOL_OUT), { recursive: true });
  writeFileSync(DEADPOOL_OUT, JSON.stringify(out, null, 1));
  summary.forEach(s => console.log(`  ${s}`));
  console.log(`Wrote ${DEADPOOL_OUT}: ${requests.length} requests, ${used()} API calls for the test.`);
}

function downsample(a, n) {
  if (a.length <= n) return a;
  const out = Array(n).fill(0);
  a.forEach((v, i) => { out[Math.min(n - 1, Math.floor(i * n / a.length))] += v; });
  return out;
}

// ---------------------------------------------------------------------------------------------
// --rejudge <snapshot>: an existing snapshot judged again under the liquidity rule in this file, offline (4 Dec).
// For checking a rule change before it runs for real: no CoinGecko call, no key, and nothing written into data/.
//   --out <file>            where the re-judged snapshot goes (required; never under data/)
//   --quote-prices <file>   the quote tokens' prices, as a CoinGecko token_price reply (the run asks CoinGecko; this
//                           mode can't, so the file is a test fixture and run.onchain.prices_from says so)
//   --registry <file>       the registry to read launch pools and earlier readings from (default data/registry.json)
//   --registry-out <file>   write the registry with this run's readings there (never under data/)
//   --marks                 also read the launches with a mark due at their marks (step 3c, markStep) and date
//                           drop-offs from the chain (RULES.drop_off_chain)
//   --mark-prices <file>    with --marks: CoinGecko replies for the quote prices, a test fixture ({ path: reply }, the
//                           path as markPrice asks it, e.g. /coins/solana/market_chart/range; any other path: 404)
// The same functions as a run: onchainStep (the read on Solana, judgeLiquidity, the registry record), stillTrading,
// liquidityCause, ruleCheck, warningSignsOf, warningBlock, tokenRecord and the two log checks. What a snapshot can't
// give back is the candles, so one thing differs from a run and is said in snapshot.rejudged: a token that stops
// counting as still trading gets the snapshot time as its drop-off (RULES.drop_off for a token failing only on
// liquidity whose candles hold the bar) and no pale phase, where a run would read both from its candles. A token that
// had dropped off only on liquidity and passes under this rule counts as still trading again (its warning signs not
// checked: that needs CoinGecko).
// ---------------------------------------------------------------------------------------------
async function rejudge() {
  const inData = f => /(^|\/)data\//.test(String(f));
  if (!args.out || args.out === 'true' || inData(OUT)) throw new Error('--rejudge needs --out <file> outside data/');
  if (args['registry-out'] && inData(args['registry-out'])) throw new Error('--registry-out must be outside data/');
  const old = readSnapshot(REJUDGE), registry = loadRegistry();
  const now = Date.parse(old.generated_at), windowStart = Date.parse(old.window_start), W = old.window_days;
  const day = ts => +((ts - windowStart) / DAY).toFixed(4), abs = d => windowStart + d * DAY;
  // Each token back into the run's own shape. Liquidity as step 2 leaves it, from CoinGecko's figure: r where the
  // snapshot says lq pool or unknown, rg where it says chain (a snapshot from before rg has none: CoinGecko reported
  // under the threshold for every token it read then). The reading from Solana itself is dropped and made again.
  const U = RULES.liquidity_unknown_below_usd;
  // a token tokens/multi gave no figure for has r 0; the run listed those of the looser rule's window (looser block)
  const cgNone = new Set(Array.isArray(old.looser?.coingecko_liquidity_missing) ? old.looser.coingecko_liquidity_missing : []);
  const scene = old.tokens.map(x => {
    const r = registry.tokens[x.m] || {};
    let cg = x.lq === 'chain' ? (Number.isFinite(x.rg) ? +x.rg : NaN) : cgNone.has(x.m) ? NaN : +x.r || 0;
    // r is rounded: an unknown token showing the threshold or more, under the bar, had a figure just under the
    // threshold (at the threshold or over, and under the bar, it would be lq pool under every rule so far), unless its
    // read failed on a curve with no quote price (RULES.liquidity_unpriced_curve, lqw "<curve>: no quote price"),
    // which is unknown whatever CoinGecko reports: its figure is kept
    const unpricedCurve = x.lq === 'unknown' && /(^|; )[^;]+: no quote price/.test(x.lqw || '');
    if (x.lq === 'unknown' && cg >= U && cg < RULES.alive_reserve_usd && !unpricedCurve) cg = U - 0.01;
    return {
      mint: x.m, symbol: x.s, name: x.n, lp: x.lp, mainPool: x.p, mainPn: typeof x.pn === 'string' ? x.pn : null, launchPool: r.launchPool || null, pools: Array.isArray(r.pools) ? r.pools : [],
      created: abs(x.L), death: x.D === null ? null : abs(x.D), tdeath: x.D === null ? null : abs(x.Dt ?? x.D), loose: x.S === null ? null : abs(x.S), alive: x.D === null, held: false,
      cause: x.c, peak: +x.pk || 0, series: x.v || [], v24: Number.isFinite(x.v24) ? x.v24 : null, img: x.img, cg: x.cg, f: x.f, rt: x.rt ? 1 : 0,
      liq: cg, liqCg: cg, lq: Number.isFinite(cg) && cg >= U && !unpricedCurve ? 'pool' : 'unknown', lqw: null, lqm: null,
      reserve: Number.isFinite(cg) ? cg : 0, totalReserve: NaN, listed: null, trades24: Number.isFinite(x.w?.t24) ? x.w.t24 : NaN, busiest: null,
      w: x.w && typeof x.w === 'object' ? { ...x.w } : null, ws: Array.isArray(x.ws) ? [...x.ws] : null, wu: Array.isArray(x.wu) ? [...x.wu] : null,
      // for --marks (step 3c) and the counts: the registry's readings at the marks and the dates drop_off_chain reads
      marks: markRecordsOf(r), lastAlive: Number.isFinite(r.alive) && r.alive <= now ? r.alive : null, ac: Number.isFinite(r.ac) && r.ac <= now ? r.ac : null,
      liqUnder: Number.isFinite(r.liq?.under) && r.liq.under <= now ? r.liq.under : null,
    };
  });
  // The reconstruction must count like the snapshot it came from, before anything is judged again.
  const pageKeys = ['still_trading', 'trading_liquidity_unknown', 'judged_week', 'lasted_week', 'judged_day', 'lasted_day', 'judged_day_rt', 'lasted_day_rt'];
  const before = ruleCheck(scene, { day, W }), wasBlock = warningBlock(scene, old.warning_signs?.run);
  const differs = pageKeys.filter(k => JSON.stringify(before[k]) !== JSON.stringify(old.rule_check?.[k]));
  console.log(`Re-judging ${REJUDGE} (${old.generated_at}, ${scene.length} tokens) under the liquidity rule in this file. As published, counted from its tokens: ${before.still_trading.all} still trading, ${before.trading_liquidity_unknown.all} trading with liquidity unknown; reproduces its rule_check: ${differs.length ? `NO (${differs.join(', ')})` : 'yes'}; its warning-sign count: ${wasBlock.with_signs.all === old.warning_signs?.with_signs?.all ? 'yes' : 'NO'}.`);
  // Step 3b, as a run does it. The prices come from a file in CoinGecko's reply shape, through the run's own parser.
  const priceFile = args['quote-prices'] && args['quote-prices'] !== 'true' ? args['quote-prices'] : null;
  const priceReply = priceFile ? JSON.parse(readFileSync(priceFile, 'utf8')) : null;
  const onchainRun = await onchainStep(scene, registry, now, {
    prices: async mints => parseTokenPrices(priceReply, mints),
    pricesFrom: priceFile ? 'a test file given to --rejudge, not CoinGecko' : 'nowhere: --rejudge without --quote-prices',
  });
  // Rule B again. A token that no longer counts as still trading drops off at the snapshot time (see the header).
  // A token that had dropped off while at the volume bar failed only on liquidity (RULES.drop_off): if it passes now it
  // is still trading again; if not, its cause says whose figure fails it now ("Main pool" CoinGecko's, "Pools" SHED's).
  let dropped = 0, back = 0;
  for (const t of scene) {
    const alive = stillTrading(t);
    if (t.alive && !alive) { t.alive = false; t.death = now; t.tdeath = now; t.loose = now; t.cause = liquidityCause(t); t.w = null; t.ws = null; t.wu = null; dropped++; }
    else if (!t.alive && alive) { t.alive = true; t.death = null; t.tdeath = null; t.loose = null; t.cause = null; t.w = null; t.ws = null; t.wu = null; back++; }
    else if (!t.alive && Number.isFinite(t.v24) && t.v24 >= RULES.volume_24h_usd) t.cause = liquidityCause(t);
    else if (t.alive && t.w && Array.isArray(t.ws)) { // the signs again from the facts: vol_liq is measurable once liquidity is known
      const r = Math.round(t.liq), v24 = Math.round(t.v24);
      if (t.lq !== 'unknown' && r > 0 && Number.isFinite(v24)) t.w.vl = Math.round(v24 / r * 10) / 10; else delete t.w.vl;
      ({ ws: t.ws, wu: t.wu } = warningSignsOf(t.w));
    }
  }
  // --marks: step 3c as a run does it (markStep, the same try/catch), with the quote prices from a test file of CoinGecko
  // OHLCV replies keyed by quote mint (--mark-prices; through the run's markPrice and priceFromOhlcv). Then every
  // drop-off through RULES.drop_off_chain; a snapshot keeps no candles, so the peak, series and pale phase stay as they
  // were and only the dates and the cause move.
  let marksRun = null;
  if (args.marks === 'true') {
    const file = args['mark-prices'] && args['mark-prices'] !== 'true' ? args['mark-prices'] : null, replies = file ? JSON.parse(readFileSync(file, 'utf8')) : {};
    const priceFrom = file ? 'a test file given to --rejudge (--mark-prices), not CoinGecko' : 'nowhere: --rejudge --marks without --mark-prices';
    try { marksRun = await markStep(scene, registry, now, { dayOf: day, price: (mint, at) => markPrice(mint, at, async path => (Object.hasOwn(replies, path) ? replies[path] : null)), priceFrom }); }
    catch (e) { marksRun = { ...markBlank(), prices_from: priceFrom, error: redactUrl(e) }; console.log(`\nLiquidity at the marks: the step stopped (${marksRun.error}); no launch was given a new reading.`); }
    try {
      let redated = 0;
      for (const t of scene) {
        if (t.alive || t.death === null) continue;
        const d = adjustDeath(t, t.death);
        if (d < t.death - 60e3) {
          const keep = Math.max(1, Math.ceil(t.series.length * (d - t.created) / Math.max(1, t.death - t.created)));
          t.series = t.series.slice(0, keep); t.peak = Math.max(0, ...t.series); // in proportion: a snapshot keeps no candles
          t.death = d; t.loose = Math.min(t.loose ?? d, d); t.cause = chainCause(t, d); redated++;
        }
      }
      marksRun.redated = redated;
      console.log(`Drop-offs dated again from the chain (rules.drop_off_chain): ${redated}.`);
    } catch (e) { marksRun.redate_error = redactUrl(e); console.log(`\nLiquidity at the marks: dating again stopped (${marksRun.redate_error}).`); }
  }
  const rc = ruleCheck(scene, { day, W });
  // counted from candles or from CoinGecko's token totals, which a snapshot doesn't keep: carried over as they were
  rc.drop_off.at_last_run_trading = old.rule_check?.drop_off?.at_last_run_trading ?? null;
  rc.liquidity.total_under_main_pool = old.rule_check?.liquidity?.total_under_main_pool ?? null;
  const snapshot = {
    ...old,
    rejudged: {
      about: 'A TEST snapshot, never published: an existing snapshot judged again offline under the liquidity rule of scripts/fetch-snapshot.mjs (--rejudge). Every token keeps what the original run read from CoinGecko; only liquidity is read again, on Solana, at the time below. A token that no longer counts as still trading has the snapshot time as its drop-off and no pale phase (a run reads both from its candles). With --marks, the launches with a mark due are read at it (rules.liquidity_at_mark) and drop-offs are dated from the chain (rules.drop_off_chain); their series is cut in proportion to the new drop-off and their peak taken from it (a run reads both from its candles).',
      from_snapshot: old.generated_at, read_at: new Date().toISOString(), dropped_off_by_this_rule: dropped, still_trading_again_by_this_rule: back,
    },
    source: SOURCE, rules: RULES, run: { ...old.run, onchain: onchainRun, ...(marksRun ? { marks: marksRun } : {}) }, rule_check: rc,
    warning_signs: warningBlock(scene, old.warning_signs?.run), tokens: scene.map(t => tokenRecord(t, day)),
  };
  // the looser rule's counts again, on the tokens as re-judged (CoinGecko's figures are the original run's: at stays its time)
  if (old.looser) snapshot.looser = looserBlock(snapshot.tokens, scene, { W, windowStart, at: old.looser.at ?? old.generated_at });
  const size = writeSnapshot(OUT, snapshot);
  console.log(`Wrote ${OUT} (${size}): ${snapshot.tokens.length} tokens; ${dropped} no longer count as still trading, ${back} count as still trading again; ${rc.still_trading.all} still trading and ${rc.trading_liquidity_unknown.all} trading with liquidity unknown; ${onchainRun.rpc_calls} Solana RPC calls, no CoinGecko call.`);
  logRuleCheck(snapshot);
  logWarningSigns(snapshot);
  if (args['registry-out'] && args['registry-out'] !== 'true') {
    mkdirSync(dirname(args['registry-out']), { recursive: true });
    writeFileSync(args['registry-out'], JSON.stringify(registry));
    console.log(`Wrote ${args['registry-out']}: the registry with ${Object.values(registry.tokens).filter(r => r.liq).length} launches carrying a reading (liq); ${REGISTRY} was not touched.`);
  }
}

// --reformat <snapshot> --out <file>: an existing snapshot, in either form, written again by writeSnapshot, offline and
// unchanged (the plain form it reads back from the file written is checked against the one read). For tests, and for
// slimming a snapshot without waiting for a run. Never over its own input.
async function reformat() {
  if (!args.out || args.out === 'true') throw new Error('--reformat needs --out <file>');
  if (resolve(OUT) === resolve(REFORMAT)) throw new Error('--reformat: --out must be another file than the input');
  const s = readSnapshot(REFORMAT), size = writeSnapshot(OUT, s);
  const same = JSON.stringify(readSnapshot(OUT)) === JSON.stringify(s);
  console.log(`Wrote ${OUT} from ${REFORMAT} (${s.tokens.length} tokens): ${size} Read back the same: ${same ? 'yes' : 'NO'}.`);
  if (!same) process.exit(1);
}

(REJUDGE ? rejudge() : REFORMAT ? reformat() : main()).catch(e => { console.error('\nFAILED: ' + redact(e.stack || e.message)); process.exit(1); });
