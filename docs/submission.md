# SHED: the Superteam Earn form

One answer per field of the form (the fields as read on 8 Dec, `docs/PLAN.md`, "The Superteam Earn form, read 8 Dec"). Each answer is pasted as is. No figure is typed here; the links are slots filled on the day. The older long text and its change notes are in this file's git history.

## Link to your submission

https://shedgecko.app

## GitHub repository

https://github.com/atomiquest/shed

## Demo video

https://x.com/atomiquest/status/2130711759648432457

## Project name and one-line pitch

SHED: the long tail doesn't last long, and trading alone isn't proof of life. Every Solana launchpad token is a scale on a gecko: it climbs the back while it trades and falls into the tail when it stops.

## What role does Coingecko API play in your project?

CoinGecko API is where SHED finds the launches it follows, and where all the trading on the page comes from. SHED samples new launches on five Solana launchpads with `/onchain/pools/megafilter`, a few an hour on each, never picked by how they did, and follows each one from its first days. `tokens/multi`, `pools/multi` and a token's own pools say where each token trades now and how much traded in 24 hours. 4-hour OHLCV says when trading stopped. `token_price` and `/coins/{id}/market_chart/range` price the pools SHED reads on Solana, now and at each launch's 24-hour mark. Token info feeds the warning signs. Wallet PnL (the token list only, never a profit figure) and wallet trades find a wallet's launchpad tokens, and `/simple/price` gives the SOL price.

"Still trading", "dropped off" and the other labels are SHED's, worked out from that data, not CoinGecko fields. The page credits it as CoinGecko's attribution guide asks: "On-chain data powered by" with the GeckoTerminal lockup in the scene's corner and on every card of real data, and "Data powered by CoinGecko API" in "Built with". SHED is an independent hackathon entry, not made or endorsed by CoinGecko.

## How does your project use Solana?

Everything SHED shows is about Solana launchpad tokens, and SHED reads the chain itself through Helius RPC:

- Pool reserves for every token at the trading bar (`getMultipleAccounts`, each account checked against its layout), and rebuilt from transactions at each launch's 24-hour mark. On a bonding curve SHED counts only what buyers paid in, never the unsold tokens.
- Mint accounts, for the authority warning sign (mint or freeze authority still set, and Token-2022 settings that let someone tax, block or take transfers).
- Launch lists from creation transactions (`getSignaturesForAddress`, `getTransaction`), for one October week's sample and the Pump.fun census, so dead launches are counted too.
- Any Solana wallet connects read-only, or any address can be pasted. SHED tells a token from a wallet with `getAccountInfo`, reads a wallet's token accounts with `getTokenAccountsByOwner`, and never asks anyone to sign.

## Team members' X handles

@atomiquest

## Tweet link

https://x.com/atomiquest/status/2130711759648432457

## Any feedback on building with Coingecko API?

Thanks for the onchain endpoints: megafilter made a fair sample of new launches possible. What we ran into, each with where we found it:

- **Launch listings drop dead pools after about a week.** Asked for the pools created in a short window weeks or months back, megafilter returned none, where a recent window of the same length held plenty of Pump.fun pools; a whole hour a month back held only a few. So dead launches can't be found by looking back, only by following them from birth. Known dead tokens still come back from `tokens/multi` and token OHLCV by address. Found in the dead-pool test and a look-back check, both 2 Dec (`data/deadpool-test.json`; `docs/PLAN.md` and `docs/METHOD.md`, "Following launches from birth"). A way to list old pools that stopped trading would make fair survival figures possible from the API alone.
- **`include_inactive_source` isn't a megafilter parameter.** The onchain guide points to it for inactive pools on supported endpoints, and it is documented only on a few token endpoints (such as `tokens/multi` and token OHLCV). Megafilter accepts it without an error and without effect: in the same test it returned the same rows as without it, and megafilter's max filters brought no dead pools back for an old window either (`docs/PLAN.md`, the dead-pool test of 2 Dec; `docs/research/coingecko-endpoints.md`). It would help on megafilter, or the docs could say where it applies.
- **A Pump.fun curve that wasn't listed.** A Pump.fun launch without the `pump` suffix, whose curve the onchain endpoints didn't list, only its later PumpSwap pool, got SHED's label "not a launchpad launch SHED covers" on the live page. SHED now works out the curve's address from the mint and reads it on Solana (design edit 121, 8 Dec; `docs/METHOD.md`, "The token check").
- **A curve's liquidity seems to count its unsold tokens.** On a bonding curve, `reserve_in_usd` appears to value the unsold tokens at the curve's price: curves SHED read on Solana holding almost none of what buyers paid in still carried a sizeable figure. Separately, a few pools a launch had moved to carried a high figure in SHED's snapshot while SHED read them as empty on Solana soon after. That is why SHED reads each curve's quote reserve on Solana (liquidity test, 4 Dec; `docs/PLAN.md`, "Item 0b"; `docs/METHOD.md`, "Liquidity read on Solana"). A curve's quote reserve as its own field would help anyone judging launches.

## Anything else?

**What SHED found** (from the snapshot of 12 Dec 2026, 09:32 UTC, unless a line gives its own dates; the live page refreshes about four times a day):

- **Most day-one survivors had under $5,000 in their pools.** Of 146 launches that kept trading for a day, from 7,245 picked at random, 21 still had $5,000 in their pools at the 24-hour mark, read on Solana by SHED; 122 were read under it by then and 3 couldn't be checked.
- **The rule decides who counts as alive.** Of the 3,912 launches SHED followed from 5 to 12 Dec, a loose rule ($1,000 in the pool by CoinGecko's figure, $100 traded in a day) would count 307 still trading at the snapshot. SHED's rule ($5,000 of each, with the pool read on Solana) counts 7. Most of the difference traded under $5,000 a day.
- **SHED's warning signs didn't tell who lasted.** Of the Pump.fun launches still trading on 4 Dec, 8 of 30 with signs and 90 of 246 without still traded on 11 Dec (Fisher's exact test, p = 0.32).
- **One launchpad stood out in October; recent launches are too few to tell.** Judged by trading alone, about 2 in 100 Raydium LaunchLab launches outside Bonk.fun and StonkFun from 25 to 31 Oct lasted a week, against about 2 in 1,000 on Pump.fun (not clearly apart from Bonk.fun); by SHED's stricter rule, 3 of 4,341 launches since 26 Nov lasted a week, too few to tell the launchpads apart.
- **Almost none last a month, in either week checked.** Of 1,000 Pump.fun launches picked at random from 25 to 31 Oct, 1 still traded 30 days later; of 1,000 from 5 to 12 Nov, none did (judged by trading alone; listed from Solana, so the dead are counted).

The whole method, every caveat and every count is in `docs/METHOD.md`, with dated runs behind the figures: the Pump.fun census (4 Dec, "All of Pump.fun"), the October sample listed from Solana and its calibration rounds against the launches SHED follows from birth (2 and 8 Dec, "October, a month later"; all five launchpads passed, a check that at these sizes rules out only a large difference), and the dead-pool test (2 Dec, "Following launches from birth"). The code is public, and a judge can run the page from the README without a key. SHED describes what happened to launches; it never tells anyone to buy, sell or hold.
