# Other launchpad survival entries in our track (4 Dec 2026, OG SHED)

The Analytics listing shows 98 submissions. A web search found at least nine public repos building a launchpad survival study, the track's first suggested idea, as SHED does. Read from their public GitHub pages on 4 Dec (GitHub's API is closed to this session; one page, Divine572/halflife, was rate-limited and is summarised from its search snippet only). Their numbers are theirs; nothing here goes on SHED's page.

| Entry | Alive means | Fake volume, real liquidity | Method and extras |
|---|---|---|---|
| [Half-Life](https://github.com/Anekenonso/Half-Life) (halflife-protocol.vercel.app) | three presets (strict, default, loose), numbers on its methodology page | lists as a limit that wash trading can make a dead token look alive | Kaplan-Meier with 95% intervals, 15 launches per launchpad per hour, read-only wallet check |
| [halflife](https://github.com/Divine572/halflife) | not read | not read | Kaplan-Meier curves, daily hazard, a Cox model, a page per launchpad, token lookup |
| [PoolScope](https://github.com/JoaoPedro0305/poolscope) (poolscope-eosin.vercel.app) | pool states (active, dormant, drained, migrated), pools over $12.5k only | **reads liquidity on-chain** (quote side); volume taken as reported, wash trading included | who pulled the liquidity (the developer in 755 of 758 known cases), Wilson intervals, wallet check, a Blink, readings every 10 minutes |
| [solana-launchpad-survival](https://github.com/Harist6/solana-launchpad-survival) (GitHub Pages) | liquidity $1,000 or more and 24 h volume $100 or more | not checked | cohorts from megafilter windows, survival curve, token explorer |
| Others found, not read: [longtail-pulse](https://github.com/mevlanayalcin/longtail-pulse), [SolPulse Research](https://github.com/oppo2357/solpulse-research), [launchpad-survival (mxn-11)](https://github.com/mxn-11/launchpad-survival), [Solana Launchpad Survival Index (cidoint, demo video out 3 Dec)](https://github.com/cidoint/launchpad-survival), [GeckoLens Observatory](https://github.com/zjmwqx/geckolens-observatory) | | | dashboards, chart embeds, survival indexes |

## What it means for SHED

- **Nobody else we found draws it.** The others are dashboards: curves, tables, explorers. The gecko is the only illustrated, shareable take we saw. Design and demo carry more weight in a crowd of look-alike dashboards.
- **SHED's bar is the strictest we saw.** Others count a token alive on reported volume (one at $1,000 liquidity and $100 a day), and one says plainly that wash trading can make a dead token look alive. SHED reads the reserves on Solana for every token at the volume bar and, with item 0b answer 1, checks the 24-hour mark on-chain. That is the track's lens, "accurate", and the story can say it without naming anyone: volume can be faked; an empty pool can't hide on-chain.
- **Where others are stronger:** statistical presentation (Kaplan-Meier with intervals) and bigger samples (15 an hour). SHED shows n on every row and, with answer 1, a range; keep that visible. PoolScope's "who pulled the liquidity" is a sharp finding; SHED has a near one (most day-one "survivors" had already lost their liquidity a median 14 hours before the mark), which the storyteller can use once answer 1 ships.
- **Never compare by name** on the page, in the README or on X. Show what SHED does.
