# SHED: submission text for Superteam Earn

Long Tail hackathon (CoinGecko API × Superteam), Analytics, Data & Media track. Draft of 4 Dec (design edit 8), brought up to the page on 5 Dec (judge review #3, pick 10: design edit 21's sections, the five findings, the Holm-corrected launchpad comparison, the running sentence, the wallet comparison "by trading alone", no credit on the sample wallet's made-up cards, pointers to the shorter README and `docs/METHOD.md`). The text to paste is under "Submission text". The list of what is still missing is at the end.

Two rules for whoever edits this file. No figure is typed by hand: the few quoted below name their file and field and are marked **[check on submission day]**; read them again from the file, or from the live page, before pasting, and take the marks out. And nothing here says the data refreshes at any set frequency.

## Submission text

**The long tail doesn't last long.**

Each scale is one Solana launchpad token.

Solana launchpads make new tokens all day. Trending pages, screenshots and friends show the ones that took off, so nobody sees what usually happens: most launches soon stop trading. SHED can't follow every launch, so it follows a sample of them from their first days, picked without looking at how they did, and shows what became of each one, the dead included. It describes what happened. It never says what to buy, sell or hold.

### What SHED is

Solana's long tail, drawn as a gecko. A gecko clings head-up to a tree, and each scale on it is a Solana launchpad token. A new launch appears by the hind legs. While the token keeps trading, its scale climbs the back. Shortly before it stops, the scale turns pale. When it stops, the scale falls into the end of the tail. When that end is full of the dead, it breaks off, drops to the foot of the tree and grows back.

Press play and the launches SHED has followed play back. While they play, a sentence counts along: the red scales as still trading, the pale ones still on the back as about to stop. At the end, the few still trading sit on the back, the dropped tail ends lie in a pile, and one sentence gives the count. The count is of the launches SHED followed, not of every launch: up to 6 an hour on each of five launchpads **[check on submission day: `data/snapshot.json`, `fair_set.per_launchpad_per_hour`; 6 in the 5 Dec, 07:42 UTC snapshot]**, picked at random times in the hour (since 3 Dec). Every scale opens a card for its token, and every card can be shared.

Below the gecko, the page has "What SHED found", "Survival by launchpad" (two tabs: the launches SHED follows, and one October week a month later), "How we count" (every rule and caveat once, in folds) and a "Built with" footer naming the CoinGecko endpoints and the Solana reads.

### What SHED found

Five findings, each one sentence the page computes from the data files, with its sample beside it. Here they are in words; the page has the figures, as of its latest snapshot.

1. **All of Pump.fun.** One dated run counted every Pump.fun launch since 1 Nov **[check on submission day: `data/census.json`, `span.launched_from`]** from Solana's creation transactions, and how many of them still traded on the day of the run. It is a count, not a survival rate: the launches come from Solana, the survivors, of every age, from CoinGecko's lists.
2. **Survival, launchpad by launchpad.** The range, across launchpads, of the share of SHED's launches still trading a day after launch (a week, once every launchpad has 100 launches a week old). Every pair of launchpads is compared with Fisher's exact test, Holm-corrected; the page says a launchpad's launches last longer only when a pair still differs after the correction, and otherwise says that none clearly does **[check on submission day: whether the line under the rows shows]**.
3. **A looser rule.** The same launches counted under a looser rule, $1,000 of liquidity and $100 traded in a day as CoinGecko reports them, beside SHED's count under its own rule **[check on submission day: `data/snapshot.json`, `looser.rule`]**. The gap shows why SHED's figures are low.
4. **Liquidity at the 24-hour mark.** Of SHED's launches that kept trading for a day, how many still held $5,000 in their pools at the 24-hour mark, read on Solana by SHED as the pools stood then. Volume alone can't show this. **[On submission day, add the two counts as the page gives them, with "as of the {date, time} UTC snapshot"; the data-analyst confirms them and any wording beyond the two counts.]**
5. **A month later.** From a random sample of one past week's Pump.fun launches, listed from Solana itself so the dead are in it too: of 1,000, picked from about 308,000 made from 25 to 31 Oct, 7 were still trading a day after launch, 2 a week after and 1 after 30 days **[check on submission day: `data/sample-30day-summary.json`, `launchpads["pump-fun"].lasted["1"]`, `["7"]` and `["30"]`, `.unfound_left_out`, fields `k` and `n`; the 308,000 is `launchpads["pump-fun"].estimated_period_total`; the week is `window.from` to `window.to`; the page shows the same in finding 5 and on the "A month later" tab]**. These were judged by trading alone, without the test at the 24-hour mark, so they don't compare with the rows for the launches SHED follows, and the page says so.

### Who it's for

- **Someone about to buy a new launch** asks: "What are the real odds this still trades tomorrow?" SHED gives, for each launchpad, the share of the launches it followed that were still trading a day after launch (a week, once every launchpad has enough week-old launches), with its sample size and a 95% range, says when no launchpad clearly differs from another, and replays the last day, week or 2 weeks. These figures say what happened to launches like it, not what this one will do.
- **Someone looking at a survivor** asks: "Is it really alive?" SHED notes warning signs from CoinGecko's data, such as far more trading in a day than the pool holds, or a great many trades from very few wallets. Each is a fact stated in plain words, not a verdict.
- **Someone with a wallet** asks: "How did my picks do against launches picked at random?" Connect a wallet or paste any address. The gecko becomes that wallet's, and the page sets its tokens beside the launches SHED follows on the same launchpads, by trading alone on both sides (a wallet's tokens get no test at the 24-hour mark, so SHED's side leaves it out too), and says so in the sentence.
- **People who explain crypto** ask: "How do I show this in one picture?" The gecko at the end of the playback is the picture. A token, a wallet and the whole gecko each have a card to share, with the figures, the data's time and the attribution on it; the gecko card also carries October's finding and the 24-hour line. The sample wallet's card is made up, says "Sample data, not real figures", and carries no data credit.

### How CoinGecko API is used

Every figure on the page is computed in code from the CoinGecko API (Pro API, Analyst plan, mostly the onchain endpoints), apart from what Solana RPC gives. Nothing is typed by hand.

- **Sampling launches:** `/onchain/pools/megafilter`, for each launchpad as CoinGecko lists it (Pump.fun, Bonk.fun, StonkFun, Raydium LaunchLab, Meteora DBC) and each hour, up to 6 launches at random times in the hour **[check on submission day: `data/snapshot.json`, `fair_set.per_launchpad_per_hour`]**. `/onchain/networks/solana/dexes` confirms each launchpad's id first.
- **Where each token trades now:** `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` gives the main pool, its liquidity and the 24-hour volume. For every token that meets the trading bar, whatever liquidity it reports, SHED reads the pools on Solana itself (below) and prices their quote token with `/onchain/simple/networks/solana/token_price/{addresses}` **[check on submission day: `data/snapshot.json`, `rules.liquidity_onchain_scope` and `rules.liquidity_onchain_curves`]**.
- **When trading stopped:** 4-hour candles from `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`, with `/onchain/networks/solana/tokens/{address}/pools` and `/onchain/networks/solana/pools/{address}/ohlcv/hour` for launches with more than one pool.
- **Lasting a day, tested at the mark:** for every launch that traded for a day, the quote token of its pools priced for the hour of its 24-hour mark from `/coins/{id}/market_chart/range` (SOL, USDC, USDT) or `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=1` and its top pools' candles (any other quote token), about 20 calls a run **[check on submission day: `data/snapshot.json`, `rules.liquidity_at_mark` and `rule_check.day_mark`]**.
- **Warning signs:** `/onchain/networks/solana/tokens/{address}/info` for each token trading now (holder count; mint and freeze authority only where SHED's read of the mint account on Solana fails), beside the trades, buyers and sellers of its pools.
- **A wallet:** `/onchain/wallets/{address}/pnl` (token addresses only, never a profit figure), `/onchain/networks/solana/wallets/{address}/trades`, the same token endpoints, and `/simple/price` for SOL.

A token counts as "still trading" when one of its pools holds at least $5,000 (SHED's own reading on Solana) and at least $5,000 of it traded in the last 24 hours **[check on submission day: `data/snapshot.json`, `rules.alive_reserve_usd` and `rules.volume_24h_usd`]**. A launch counts as lasting a day only if it was still trading 24 hours after launch and its pools held that $5,000 at the 24-hour mark, read on Solana as they stood then; the same at 7 days for week one. The page gives how many launches were tested, passed, failed and could not be checked, from the snapshot, and each launchpad row gives its count both with those not checked counted as lasting and as failed.

CoinGecko's launch listings drop dead pools once launches are about a week old (SHED's dead-pool test, `data/deadpool-test.json`), so looking back flatters old launches. SHED therefore counts only launches it has followed from their first days, and says on the page when week-one and 30-day figures can start. A count across launchpads describes the launches SHED followed, not all launches on Solana; each launchpad's row is its own figure, and SHED gives no survival rate for all of them together.

"Still trading", "dropped off", "liquidity unknown" and warning signs are SHED's labels, worked out from CoinGecko data (and, for the liquidity of tokens that meet the trading bar and of launches at their 24-hour mark, from SHED's own reading on Solana). They are not CoinGecko fields, and the page says so beside the scene, on the cards and in each section. Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup, unmodified, linked to the CoinGecko API page, next to the data (under the scene, under "What SHED found", under both survival tabs, next to the wallet facts) and on every card that shows real data; the sample wallet's made-up cards carry no credit. The "Built with" footer links "Data powered by CoinGecko API" to the same page. SHED is an independent hackathon entry. It is not made, endorsed or sponsored by CoinGecko.

The endpoints in a table: "How CoinGecko API is used" in the README. Every call with its parameters and counts: "CoinGecko API calls in full" in `docs/METHOD.md`, which also has the whole method. On the page: "How we count" and the "Built with" footer.

### How Solana is used

The hosted site and the data jobs read Solana through Helius's RPC (free plan). Any Solana RPC works for the page's wallet lookups and pool reads.

- **Solana onchain data.** Everything SHED shows is about Solana: tokens launched on Solana launchpads, their pools on Solana DEXes and their trading there.
- **An onchain launch list.** A month-old launch that died can't be found in CoinGecko's launch listings. So the "A month later" figures start from Solana itself: one past week's launches, listed from their creation transactions on Solana mainnet through Helius RPC (`getSignaturesForAddress`, `getTransaction`, and Helius's `getTransactionsForAddress`), drawn at random without looking at how they did, then judged with CoinGecko by mint address. The first finding counts every Pump.fun launch since 1 Nov from creation transactions the same way (`getSignaturesForAddress`, with a random sample read in full with `getTransaction`).
- **Pool reserves.** For every token that meets the trading bar, the data job and the wallet lookup read the token's pools from Solana accounts through Helius RPC (`getMultipleAccounts`: the Pump.fun, Raydium LaunchLab and Meteora DBC curves, and the Meteora DAMM v2, PumpSwap and Raydium CPMM pools launches move to), each account checked against its layout before a number is taken. On a curve the reading is the quote reserve buyers paid in, counted once, never the unsold tokens. That reading is the liquidity the "still trading" rule uses, and the page marks it "read on Solana by SHED".
- **Pools at a launch's 24-hour mark.** Solana RPC can't read an account as it was in the past, so for every launch that traded for a day the data job rebuilds its pools' balances at launch + 24 hours from transactions, read through Helius RPC: the last one at or before the mark (`getSignaturesForAddress`, then `getTransaction`; `getBlockTime` and `getBlock` find a block at the mark for busy pools), and on the Pump.fun, Raydium LaunchLab and Meteora DBC curves the reserve their own trade event carries. A launch under $5,000 at its mark did not last to it, and its drop-off is dated from the chain.
- **Mint accounts.** For every token still trading, the data job reads its mint account through Helius RPC (`getMultipleAccounts`, parsed) for the authority warning sign: a mint or freeze authority still set, or a Token-2022 setting that lets someone tax, block or take transfers (a transfer fee someone can still change, transfer hook, permanent delegate, frozen by default, pausable). A fee no one can change shows on the token card as a fact, not a sign.
- **Wallet connect.** "Connect wallet" uses the Solana wallet in the browser (Phantom, Solflare, Backpack, or any wallet that provides `window.solana`) and asks only for its public address. Any address can be pasted instead. SHED never asks a wallet to sign anything: the lookup is read-only.
- **Token accounts.** The server reads the wallet's token accounts from Solana through Helius RPC (`getTokenAccountsByOwner`, for the Token and Token-2022 programs): the tokens it holds, the empty accounts of tokens it sold, and the SOL held as rent deposits in the accounts of tokens that stopped trading. SHED only reports it. It closes nothing.

In short: "How Solana is used" in the README; every read: "Solana reads in full" in `docs/METHOD.md`.

### Links

- Live: https://shedgecko.app
- Repository: https://github.com/atomiquest/shed
- Demo video (up to 3 minutes): **[to add]**
- Screenshots: **[to add]**

Built from 1 December 2026 onwards, during the hackathon.

## Still to add before submitting (atomiquest)

1. **The demo video link.** Up to 3 minutes; the script is `docs/demo.md`. Put the attribution and the independence line in the video's description too ("Data powered by CoinGecko API; on-chain data powered by GeckoTerminal. SHED is an independent hackathon entry; it is not made, endorsed or sponsored by CoinGecko.").
2. **Screenshots or GIFs, 2 to 4.** The README's four are in `docs/screenshots/`. Take them again from the submission day's data with `node scripts/screenshots.mjs`, so they and the live page agree (the findings screenshot should then show five findings), and attach them or link them. Add the GIF of a tail end breaking off if it is made (judge review #3, pick 9).
3. **The marked figures.** Read each **[check on submission day]** figure again from its file and field, compare it with the live page, and take the marks out. Ask the data-analyst to confirm.
4. **The form's own fields.** Whatever the form asks about you, the track (Analytics, Data & Media) and any link to a post. These are yours to fill in; nothing in this file stands in for them.
5. **A last look as a judge would.** The live link opens, the repository is public, the README's "Run it locally" works from a fresh clone, and no key appears anywhere.
6. **After design edits 22 and 23.** Read "What SHED is" against the scene once they ship: where a new scale appears (the text says "by the hind legs"), and, if edit 22 adds survivor markings, whether the paragraph should name them in the legend's own words. Nothing in this file describes either edit as done.
7. **Finding 4's counts.** Add them as the page gives them, with the snapshot's time, and take out the bracketed note (item 3 covers the check).
