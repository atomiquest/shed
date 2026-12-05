# SHED: submission text for Superteam Earn

Long Tail hackathon (CoinGecko API × Superteam), Analytics, Data & Media track. Draft of 4 Dec (design edit 8). The text to paste is under "Submission text". The list of what is still missing is at the end.

Two rules for whoever edits this file. No figure is typed by hand: the few quoted below name their file and field and are marked **[check on submission day]**; read them again from the file, or from the live page, before pasting, and take the marks out. And nothing here says the data refreshes at any set frequency.

## Submission text

**Trending pages show the winners. Here is the rest.**

Solana launchpads make new tokens all day. Trending pages, screenshots and friends show the ones that took off, so nobody sees what usually happens: most launches soon stop trading. SHED can't follow every launch, so it follows a sample of them from their first days, picked without looking at how they did, and shows what became of each one, the dead included. It describes what happened. It never says what to buy, sell or hold.

### What SHED is

Solana's long tail, drawn as a gecko. A gecko clings head-up to a tree, and each scale on it is a Solana launchpad token. A new launch appears at the hips. While the token keeps trading, its scale climbs the back. Shortly before it stops, the scale turns pale. When it stops, the scale falls into the end of the tail. When that end is full of the dead, it breaks off, drops to the foot of the tree and grows back.

Press play and the launches SHED has followed play back. At the end, the few still trading sit on the back, the dropped tail ends lie in a pile, and one sentence gives the count. The count is of the launches SHED followed, not of every launch: up to 6 an hour on each of five launchpads **[check on submission day: `data/snapshot.json`, `fair_set.per_launchpad_per_hour`]**, picked at random times in the hour (since 3 Dec). Every scale opens a card for its token, and every card can be shared.

The finding so far, from a random sample of one past week's Pump.fun launches, listed from Solana itself so the dead are in it too: 7 of 1,000, picked from about 308,000 made that week, were still trading a day after launch **[check on submission day: `data/sample-30day-summary.json`, `launchpads["pump-fun"].lasted["1"].unfound_left_out`, fields `k` and `n`; the 308,000 is `launchpads["pump-fun"].estimated_period_total`; the week is `window.from` to `window.to`; the page shows the same under "A month later"]**.

### Who it's for

- **Someone about to buy a new launch** asks: "What are the real odds this still trades tomorrow?" SHED gives, for each launchpad, the share of the launches it followed that were still trading a day after launch, with its sample size and a 95% range, and replays the last day or the last week. These figures say what happened to launches like it, not what this one will do.
- **Someone looking at a survivor** asks: "Is it really alive?" SHED notes warning signs from CoinGecko's data, such as far more trading in a day than the pool holds, or a great many trades from very few wallets. Each is a fact stated in plain words, not a verdict.
- **Someone with a wallet** asks: "How did my picks do against launches picked at random?" Connect a wallet or paste any address. The gecko becomes that wallet's, and the page sets its tokens beside the launches SHED follows, under the same rule.
- **People who explain crypto** ask: "How do I show this in one picture?" The gecko at the end of the playback is the picture. A token, a wallet and the whole gecko each have a card to share, with the figures, the data's time and the attribution on it.

### How CoinGecko API is used

Every figure on the page is computed in code from the CoinGecko API (Pro API, Analyst plan, mostly the onchain endpoints), apart from what Solana RPC gives. Nothing is typed by hand.

- **Sampling launches:** `/onchain/pools/megafilter`, for each launchpad as CoinGecko lists it (Pump.fun, Bonk.fun, StonkFun, Raydium LaunchLab, Meteora DBC) and each hour, up to 6 launches at random times in the hour **[check on submission day: `data/snapshot.json`, `fair_set.per_launchpad_per_hour`]**. `/onchain/networks/solana/dexes` confirms each launchpad's id first.
- **Where each token trades now:** `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` gives the main pool, its liquidity and the 24-hour volume. For every token that meets the trading bar, whatever liquidity it reports, SHED reads the pools on Solana itself (below) and prices their quote token with `/onchain/simple/networks/solana/token_price/{addresses}` **[check on submission day: `data/snapshot.json`, `rules.liquidity_onchain_scope` and `rules.liquidity_onchain_curves`]**.
- **When trading stopped:** 4-hour candles from `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`, with `/onchain/networks/solana/tokens/{address}/pools` and `/onchain/networks/solana/pools/{address}/ohlcv/hour` for launches with more than one pool.
- **Lasting a day, tested at the mark:** for every launch that traded for a day, the quote token of its pools priced for the hour of its 24-hour mark from `/coins/{id}/market_chart/range` (SOL, USDC, USDT) or `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=1` and its top pools' candles (any other quote token), about 20 calls a run **[check on submission day: `data/snapshot.json`, `rules.liquidity_at_mark` and `rule_check.day_mark`]**.
- **Warning signs:** `/onchain/networks/solana/tokens/{address}/info` for each token trading now (holder count, mint and freeze authority), beside the trades, buyers and sellers of its pools.
- **A wallet:** `/onchain/wallets/{address}/pnl` (token addresses only, never a profit figure), `/onchain/networks/solana/wallets/{address}/trades`, the same token endpoints, and `/simple/price` for SOL.

A token counts as "still trading" when one of its pools holds at least $5,000 (SHED's own reading on Solana) and at least $5,000 of it traded in the last 24 hours **[check on submission day: `data/snapshot.json`, `rules.alive_reserve_usd` and `rules.volume_24h_usd`]**. A launch counts as lasting a day only if it was still trading 24 hours after launch and its pools held that $5,000 at the 24-hour mark, read on Solana as they stood then; the same at 7 days for week one. The page gives how many launches were tested, passed, failed and could not be checked, from the snapshot, and each launchpad row gives its count both with those not checked counted as lasting and as failed.

CoinGecko's launch listings drop dead pools once launches are about a week old (SHED's dead-pool test, `data/deadpool-test.json`), so looking back flatters old launches. SHED therefore counts only launches it has followed from their first days, and says on the page when week-one and 30-day figures can start. A count across launchpads describes the launches SHED followed, not all launches on Solana; each launchpad's row is its own figure, and SHED gives no survival rate for all of them together.

"Still trading", "dropped off", "liquidity unknown" and warning signs are SHED's labels, worked out from CoinGecko data (and, for the liquidity of tokens that meet the trading bar and of launches at their 24-hour mark, from SHED's own reading on Solana). They are not CoinGecko fields, and the page says so beside the scene, on the cards and in each section. Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup, unmodified, linked to the CoinGecko API page, next to the data and on every card. SHED is an independent hackathon entry. It is not made, endorsed or sponsored by CoinGecko.

The full list of endpoints and the method: "How CoinGecko API is used" in the README, and "How we count" on the page.

### How Solana is used

- **Solana onchain data.** Everything SHED shows is about Solana: tokens launched on Solana launchpads, their pools on Solana DEXes and their trading there.
- **An onchain launch list.** A month-old launch that died can't be found in CoinGecko's launch listings. So the "A month later" figures start from Solana itself: one past week's launches, listed from their creation transactions on Solana mainnet through Helius RPC (`getSignaturesForAddress`, `getTransaction`, and Helius's `getTransactionsForAddress`), drawn at random without looking at how they did, then judged with CoinGecko by mint address.
- **Pool reserves.** For every token that meets the trading bar, the data job and the wallet lookup read the token's pools from Solana accounts through Helius RPC (`getMultipleAccounts`: the Pump.fun, Raydium LaunchLab and Meteora DBC curves, and the Meteora DAMM v2, PumpSwap and Raydium CPMM pools launches move to), each account checked against its layout before a number is taken. On a curve the reading is the quote reserve buyers paid in, counted once, never the unsold tokens. That reading is the liquidity the "still trading" rule uses, and the page marks it "read on Solana by SHED".
- **Pools at a launch's 24-hour mark.** Solana RPC can't read an account as it was in the past, so for every launch that traded for a day the data job rebuilds its pools' balances at launch + 24 hours from transactions, read through Helius RPC: the last one at or before the mark (`getSignaturesForAddress`, then `getTransaction`; `getBlockTime` and `getBlock` find a block at the mark for busy pools), and on the Pump.fun, Raydium LaunchLab and Meteora DBC curves the reserve their own trade event carries. A launch under $5,000 at its mark did not last to it, and its drop-off is dated from the chain.
- **Wallet connect.** "Connect wallet" uses the Solana wallet in the browser (Phantom, Solflare, Backpack, or any wallet that provides `window.solana`) and asks only for its public address. Any address can be pasted instead. SHED never asks a wallet to sign anything: the lookup is read-only.
- **Token accounts.** The server reads the wallet's token accounts from Solana through Helius RPC (`getTokenAccountsByOwner`, for the Token and Token-2022 programs): the tokens it holds, the empty accounts of tokens it sold, and the SOL held as rent deposits in the accounts of tokens that stopped trading. SHED only reports it. It closes nothing.

### Links

- Live: https://shedgecko.vercel.app
- Repository: https://github.com/atomiquest/shed
- Demo video (up to 3 minutes): **[to add]**
- Screenshots: **[to add]**

Built from 1 December 2026 onwards, during the hackathon.

## Still to add before submitting (atomiquest)

1. **The demo video link.** Up to 3 minutes; the script is `docs/demo.md`. Put the attribution and the independence line in the video's description too ("Data powered by CoinGecko API; on-chain data powered by GeckoTerminal. SHED is an independent hackathon entry; it is not made, endorsed or sponsored by CoinGecko.").
2. **Screenshots or GIFs, 2 to 4.** The README's four are in `docs/screenshots/`. Take them again from the submission day's data with `node scripts/screenshots.mjs`, so they and the live page agree, and attach them or link them.
3. **The marked figures.** Read each **[check on submission day]** figure again from its file and field, compare it with the live page, and take the marks out. Ask the data-analyst to confirm.
4. **The form's own fields.** Whatever the form asks about you, the track (Analytics, Data & Media) and any link to a post. These are yours to fill in; nothing in this file stands in for them.
5. **A last look as a judge would.** The live link opens, the repository is public, the README's "Run it locally" works from a fresh clone, and no key appears anywhere.
