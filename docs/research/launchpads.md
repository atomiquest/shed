# Which Solana launchpads, and why

Research note, OG SHED, 2 Dec 2026. Question from atomiquest: are Pump.fun, LetsBonk and Meteora DBC the right launchpads to cover, and do we stay on Solana only? Answer: Solana only, and yes, these three programs, but two of our labels are wrong.

## Solana only

The hackathon is a Solana hackathon and Solana integration is one of the judging criteria. Other chains would dilute the story.

## Three launch programs make almost every launchpad token

Most branded launchpads on Solana don't run their own contracts; they put their brand on one of three bonding-curve programs:

- **Pump.fun**: its own program.
- **Raydium LaunchLab**: Raydium's program. Bonk.fun (formerly LetsBonk) is a front end on it and never wrote its own launch program. StonkFun moved all its launches onto it on 5 Sept 2026 and made most of LaunchLab's launches that month: LaunchLab recorded 156,294 launches in September 2026, of which StonkFun made 149,085 (reported by Pine Analytics and Blockworks; Datawallet). Bonk.fun made 9,803 launches in the whole of Q3 2026.
- **Meteora DBC** (Dynamic Bonding Curve): an open-source curve that many apps brand, including Bags and Jupiter Studio.

Bitquery followed about 11.5 million new Solana tokens from 1 Nov 2025 to 7 Oct 2026: Pump.fun made 78%, Meteora DBC about 10% and Raydium LaunchLab about 4%. Most of the rest (about 9%) were tokens put straight into a pool with no bonding curve, which are not launchpad launches. So the three programs we sample cover about 92% of all new tokens in that study, and nearly all launchpad tokens. The mix has moved since: LaunchLab grew sharply in September with StonkFun.

## Our labels need fixing

Our snapshot (2 Dec) had 577 tokens from Raydium LaunchLab (614 in the 10:35 UTC snapshot). None has an address ending in "bonk", the vanity ending Bonk.fun gives its tokens (our wallet code relies on it). So calling them "LetsBonk" on the page was wrong.

**Corrected 2 Dec, after our own counts (below).** The reason is not that Bonk.fun launches few tokens. CoinGecko lists Bonk.fun pools under their own DEX id, `letsbonk-fun`, and StonkFun pools under `stonkfun`, so neither app's tokens can appear under `raydium-launchlab`. That id holds only the LaunchLab pools CoinGecko does not attribute to an app: 431 new pools in the day we counted, against 1,032 for Bonk.fun and 988 for StonkFun. Meteora DBC looks the same: Bags, which launches on DBC, has its own id, `bags-fm` (38 new pools that day).

So CoinGecko's DEX ids are not all launch programs. Pump.fun is one program and one id. For Raydium LaunchLab and Meteora DBC, CoinGecko splits out the apps it recognises and keeps the rest under the program's id. Our data has not yet checked which program owns the `letsbonk-fun` and `stonkfun` pools; that Bonk.fun and StonkFun run on LaunchLab comes from the sources below.

The earlier relabel ("Raydium LaunchLab: StonkFun, Bonk.fun and other apps launch here"; "Meteora DBC: Bags, Jupiter Studio and other apps") described the programs, not our sample, and is wrong for what we sample. Pump.fun stays as it is.

## Prior work to know about

Bitquery's study (10 Oct 2026) found that half of Pump.fun launches had their last trade within about 3 minutes, 79% never traded after their launch day, and about 1 in 58 graduated. Judges may know it. Our angle is different: a live picture rather than a report, launches followed from birth, a fair survival rule, a launchpad comparison, and your own wallet. The README can mention the study as context. Our figures come from a different method (CoinGecko pools, 4-hour candles, a $5,000 liquidity and $5,000 24-hour volume rule), so don't compare them number for number.

## Our own counts (2 Dec 2026)

One-off check in the data job (GitHub Actions run 46862708771, `data/coverage.json`, 2,001 API calls). It counted the new pools CoinGecko lists on each launchpad-like Solana DEX id from 1 Dec 09:50 to 2 Dec 09:50 UTC, with `/onchain/pools/megafilter` (`dexes=<id>`, newest first, one-hour windows). On a bonding curve each launch makes one pool, so pools are close to launches. One day only: treat these as a snapshot of the mix, not a trend.

| DEX id (name on CoinGecko) | New pools that day | Counted in full? |
|---|---|---|
| `pump-fun` (Pump.fun) | at least 28,188; about 39,000 | No, see below |
| `meteora-dbc` (Meteora DBC) | 2,208 | Yes |
| `letsbonk-fun` (letsbonk.fun) | 1,032 | Yes |
| `stonkfun` (StonkFun) | 988 | Yes |
| `raydium-launchlab` (Raydium Launchlab) | 431 | Yes |
| `bags-fm` (Bags.fm) | 38 | Yes |
| `moonshot` (Moonshot) | 13 | Yes |
| `moonit` (Moonit) | 4 | Yes |
| `boop-fun`, `daos-fun`, `dexlab`, `heaven`, `memefun`, `printr-v2`, `token-mill`, `virtuals-solana`, `wavebreak`, `zora`, `jup-lend-amm` | 0 each | Yes |
| `pumpswap` (PumpSwap, an AMM, not a launchpad) | 3,221 | Yes |

- **Pump.fun was not counted in full.** 11 of the 24 hours ran out of pools and are exact. Nine hours stopped at our own limit of 80 pages (up to 1,600 pools) and four stopped when the API began returning rows we had already seen, after 5 to 24 full pages. The script's own estimate (51,523) scales four hours from 1 to 10 minutes of pools and overstates; scaling the nine page-limit hours by the 31 to 53 minutes their pages reached and filling the four short hours from the hours either side gives about 39,000. So: at least 28,188, about 39,000.
- **Shares.** Of the launchpad pools that day (PumpSwap left out), Pump.fun made 86 to 89%, Meteora DBC 5 to 7%, Bonk.fun 2.4 to 3.1%, StonkFun 2.3 to 3.0% and the rest of Raydium LaunchLab 1.0 to 1.3% (ranges follow the Pump.fun count). Our three DEX ids covered 94 to 95%; with `letsbonk-fun` and `stonkfun`, 99.8 to 99.9%.
- **The Raydium LaunchLab family.** If both apps run on LaunchLab, as reported, our `raydium-launchlab` sample covered 431 of 2,451 LaunchLab pools that day, about one in six.
- **Bursts.** Bonk.fun made 68% of its day's pools in three hours and had 13 hours with five or fewer; StonkFun made 55% in three hours. Meteora DBC was steady (no hour under 56). A one-day count of a bursty launchpad can be far from its average day.
- **No busy launchpad missed.** The DEX list (`/onchain/networks/solana/dexes`, 40 ids, one page) was matched by id and name. As a check, the newest page of all Solana pools in each hour (480 pools) came from Pump.fun (367), Meteora DAMM v2 (33), PumpSwap (32), Meteora DBC (25), letsbonk.fun (8), StonkFun (6), Raydium LaunchLab (4) and four AMMs (5). Meteora DAMM v2 and the AMMs are where tokens graduate to or are listed straight into a pool; they are not launchpads. This sample sees only the last minutes of each hour, so a launchpad with well under 1% of launches could still be missed.
- **Not settled.** Whether the megafilter's default filters hide pools (the probe needs `checks=no_honeypot` alongside `include_unknown_honeypot_tokens`; it returned a 400), and whether fractional `pool_created_hour` values are honoured (one page of Pump.fun covered one minute, which cannot tell a quarter hour from a whole hour).

Under the rule "add a launchpad if it makes a real share", Bonk.fun and StonkFun each made more than twice as many pools as the `raydium-launchlab` id we already sample. Bags (0.1%), Moonshot and Moonit do not.

## Decision (2 Dec, atomiquest)

SHED samples five DEX ids: `pump-fun`, `letsbonk-fun` (Bonk.fun), `stonkfun` (StonkFun), `raydium-launchlab` (Raydium LaunchLab: the LaunchLab launches CoinGecko does not credit to an app) and `meteora-dbc`. Bags stays out. To pay for two more launchpads, launches followed from birth went from 4 to 2 an hour on each launchpad, and dropped-off tokens that stayed quiet reuse the previous run's result instead of fetching their history again (`scripts/fetch-snapshot.mjs`, step 3, with a check in every run that switches the reuse off if CoinGecko's 24-hour volume disagrees with the candles).

What the sample can and cannot say:

- Launchpads are sampled at the same rate, so they compare fairly with each other. A figure for all launchpads together weights each equally, while Pump.fun made 86 to 89% of the day's launches; it describes our sample, not all Solana launches.
- `raydium-launchlab` is now the LaunchLab launches not credited to Bonk.fun or StonkFun. If both apps run on LaunchLab, as reported, that was about one in six LaunchLab pools that day: not "Raydium LaunchLab" as a whole.

To check in the job log of the first run with five launchpads:

- **Mint endings.** The wallet lookup maps the "bonk" ending to Bonk.fun, because a graduated token's launch pool is not among its `top_pools` (0 of 26 checked in `data/coverage.json`), so the ending is the only clue. The log line "Mint endings" gives the most common ending per launchpad; if it is not "bonk" for nearly all `letsbonk-fun` tokens, the mapping is wrong. StonkFun has no ending we know of, so a StonkFun token that has graduated is not recognised in a wallet (nor is one from Raydium LaunchLab or Meteora DBC).
- **Look-back size.** `launchpads[].sampled` in the snapshot: listings drop dead pools, so the two new ids will return fewer older launches than the 20 a day asked for, as LaunchLab and DBC do.

## Sources

- Bitquery, "Pump.fun: 1 in 58 coins graduate, 79% die after day one" (10 Oct 2026): https://bitquery.io/investigations/solana-launchpad-year
- Datawallet, "Best crypto launchpad platforms for 2026": https://www.datawallet.com/crypto/best-crypto-launchpad-platforms
- Bitrue, "Raydium LaunchLab hits 156K token launches" (26 Oct 2026): https://www.bitrue.com/blog/raydium-launchlab-156k-token-launches
- Axiom, "Bonk.fun trading terminal": https://axiompro.app/bonk-fun/
- Jumpbit, "Best Solana memecoin launchpads (October 2026)": https://jumpbit.io/en/resources/best/launchpads
- Crypto Briefing, Raydium onboards StonkFun (5 Sept 2026): https://cryptobriefing.com/raydium-highest-weekly-revenue-tokenized-equities/
