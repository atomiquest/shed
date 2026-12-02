# Which Solana launchpads, and why these three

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

Our snapshot (2 Dec) has 577 tokens from Raydium LaunchLab. None has an address ending in "bonk", the vanity ending Bonk.fun gives its tokens (our wallet code relies on it). Their endings point to a mix of other LaunchLab apps. So calling them "LetsBonk" on the page is wrong.

- Raydium LaunchLab → label it **"Raydium LaunchLab"**, with a note: StonkFun, Bonk.fun and other apps launch on it.
- Meteora DBC → keep the name, with a note: Bags, Jupiter Studio and other apps launch on it.
- Pump.fun stays.

The survival comparison is then about launch programs, which is what the data actually measures (CoinGecko lists pools by DEX, and each of these is one DEX id).

## Prior work to know about

Bitquery's study (10 Oct 2026) found that half of Pump.fun launches had their last trade within about 3 minutes, 79% never traded after their launch day, and about 1 in 58 graduated. Judges may know it. Our angle is different: a live picture rather than a report, launches followed from birth, a fair survival rule, a launchpad comparison, and your own wallet. The README can mention the study as context. Our figures come from a different method (CoinGecko pools, 4-hour candles, $1,000 rules), so don't compare them number for number.

## Still to check with our own data (data-analyst)

One-off, inside the scheduled data job, which holds the key: count a day of new pools on each of the three DEX ids, and list every Solana DEX id in CoinGecko's `/onchain/networks/solana/dexes` that looks like a launchpad, with its new pools that day. If a launchpad outside these three makes a real share, add it; otherwise the README says why these three, with the counts.

## Sources

- Bitquery, "Pump.fun: 1 in 58 coins graduate, 79% die after day one" (10 Oct 2026): https://bitquery.io/investigations/solana-launchpad-year
- Datawallet, "Best crypto launchpad platforms for 2026": https://www.datawallet.com/crypto/best-crypto-launchpad-platforms
- Bitrue, "Raydium LaunchLab hits 156K token launches" (26 Oct 2026): https://www.bitrue.com/blog/raydium-launchlab-156k-token-launches
- Axiom, "Bonk.fun trading terminal": https://axiompro.app/bonk-fun/
- Jumpbit, "Best Solana memecoin launchpads (October 2026)": https://jumpbit.io/en/resources/best/launchpads
- Crypto Briefing, Raydium onboards StonkFun (5 Sept 2026): https://cryptobriefing.com/raydium-highest-weekly-revenue-tokenized-equities/
