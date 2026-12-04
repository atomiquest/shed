# Hackathon pages, checked link by link (2 Dec 2026)

OG SHED read the hackathon page, all four track listings, the FAQ, the Analytics listing's comments, the attribution guide, the Builder Kit (home, Start here, Resources, KIT.md, the Analytics recipe), the access form, the builders Telegram group, the excluded countries list, and the docs pages for megafilter and querying onchain data. Skipped: Superteam Earn's general navigation and footer, and docs pages the team already uses (MCP setup, SDKs).

## What we already meet

- Track, judging criteria, submission list, disqualifiers and dates match CLAUDE.md.
- Attribution matches the guide: "On-chain data powered by" next to the official GeckoTerminal logo, linked to the CoinGecko API page with our UTM, placed by the data, no partnership claims.
- The key stays server-side: the kit says browser apps must call the API from a server or proxy; we build the snapshot in GitHub Actions and do wallet lookups in `api/wallet.js`.
- Not a reskin: the four reference builds are a wallet app, a market agent, a trading screener and a tokenized-stocks dashboard. None is a launchpad study.
- Our idea is the Analytics listing's first suggestion: "Launchpad survival study. Follow every token from launch and show how many still have real liquidity after 7 and 30 days, by launchpad, as a live dashboard."

## New to act on

1. **Our labels must say they're ours.** KIT.md, rules that affect your code: any scores, labels or trading decisions you compute are yours, not CoinGecko fields, and the UI must say so. "Still trading", "dropped off", "loosening" and copycat notes are SHED's labels computed from CoinGecko data. Add one line by the scene and on the card.
2. **"Real liquidity".** The track's own idea says "real liquidity", which supports the stricter "still trading" rule already in the plan.
3. **Dead pools may be findable.** The Trading listing says CoinGecko keeps the history of tokens and pools that have since died. The onchain guide says: for inactive tokens, set `include_inactive_source=true` on supported endpoints and read `last_trade_timestamp` for the last swap. The megafilter docs don't list that parameter. For the data-analyst to test: (a) does megafilter accept `include_inactive_source=true`, or return dead pools for an old window with `reserve_in_usd_max` or `tx_count_max` filters? If old dead launches can be found, the 60-day scene can be fair at the source and 30-day survival becomes possible before judging; (b) use `last_trade_timestamp` for an exact time of the last trade, instead of 4-hour candles; (c) whether `tokens/multi` drops tokens whose pools went inactive unless that parameter is set.
4. **Trash signals CoinGecko provides:** GT Score (megafilter `checks=good_gt_score` means a score of at least 75), mint and freeze authority and holder distribution from token info, and megafilter's `community_sus_report` and sentiment votes. Useful as labels on the card; never to drop launches.
5. **Wallet data from CoinGecko.** Analyst plans get Solana wallet endpoints: `/onchain/networks/solana/wallets/{address}/trades` (full trade history), `/onchain/wallets/{address}/balances?networks=solana` (top 50 holdings, priced; a null value marks look-alike tokens), `/onchain/wallets/{address}/pnl?networks=solana`. Trades would let a wallet's gecko include launchpad tokens it bought and sold, not only those it still holds, and puts more CoinGecko data to work. Keep the Solana RPC read too.
6. **Solana tools for the coder.** The kit recommends the Solana MCP server (`https://mcp.solana.com/mcp`) and the Solana dev skill (`npx skills add https://github.com/solana-foundation/solana-dev-skill`). Added to `.mcp.json`.
7. **Build in public is on the submit checklist.** "Before you submit" includes: posted about it on X and tagged @coingecko_api and @superteam. atomiquest posts; the storyteller drafts.
8. **Join the builders Telegram group** ("Coingecko Builders Hub"): announcements and rule questions go there. atomiquest's call.
9. **Eligibility is by residence.** CoinGecko doesn't transact with anyone residing in its excluded countries (Afghanistan, Belarus, Burma/Myanmar, Central African Republic, Cuba, Congo, Ethiopia, Iran, Iraq, Lebanon, Libya, Mali, Nicaragua, North Korea, Russia, Somalia, South Sudan, Sudan, Syria, Venezuela, Yemen, Zimbabwe, and Crimea, Donetsk and Luhansk). The access form asked for country of residence. A real person must own the entry and receive the prize.
10. **Competition:** on 2 Dec the listings showed 17 submissions in Analytics, 15 in AI Agents, 14 in Consumer Apps and 13 in Trading. Five winners per track; places can go unawarded.
11. **Prizes, for the record:** Analytics 1st $3,000 USDC + 1-year Lite plan, 2nd $2,000 + Lite, 3rd $1,250 + Lite, 4th and 5th a 1-year Analyst plan only. Plans are applied to a CoinGecko account by 15 Jan 2027 after a private form within 14 days of 22 Dec.
12. **Webhooks** aren't part of hackathon access (we don't need them).

## Links

- Hackathon: https://superteam.fun/earn/hackathon/long-tail
- Our track: https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data
- Builder Kit: https://faint-thicket-5vqq.here.now/ and KIT.md: https://faint-thicket-5vqq.here.now/KIT.md
- Attribution guide: https://brand.coingecko.com/resources/attribution-guide
- Megafilter: https://docs.coingecko.com/reference/pools-megafilter
- Querying onchain data: https://docs.coingecko.com/docs/querying-onchain-data
- Excluded countries: https://support.coingecko.com/hc/en-us/articles/51759637961881-Excluded-Countries-List
- Builders Telegram: https://t.me/+uEoXo_kXpe84NjM9

## Update, 4 Dec 2026 (OG SHED, read in the browser at about 17:20 UTC)

- **A fifth track: Seeker Mobile Apps** (sponsored by Solana Mobile): https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data. Native Android only (Expo, React Native or Kotlin, started from an official Solana Mobile template); wrapped web apps and PWAs are rejected; the wallet flow must work through Mobile Wallet Adapter or Seeker Connect when judges install the APK. Prizes: 1st $3,000 USDC + 3 Seekers + a 1-year Analyst plan, down to 4th and 5th a Seeker + a 6-month plan; USDC and devices from Solana Mobile after KYC. Total pool now $125,000+, five tracks, 25 winners.
- **SHED can't enter it**, and shouldn't: it's a web app, and the rule is still "One project, one track. A team may enter several tracks with different projects and win once per track." A phone version of SHED would count as the same project entered twice ("one project entered in several tracks" is not considered for prizes).
- **Our track is crowded now:** the Analytics listing showed **98 submissions** (17 on 2 Dec). Prizes and rules unchanged.
- **The free Analyst key ends on 31 Dec** ("free until 31 Dec"; 500k calls, 500 RPM). Judging ends 22 Dec, so it covers the hackathon, but after 31 Dec the scheduled refresh will fail unless a plan is kept. The page must keep showing the last good snapshot with its "as of" time, and a failed run must not commit broken data.
- **Access form deadline:** 12 Dec, 23:59 UTC (we already have access).
