# SHED plan

Deadline: **15 Dec 2026, 23:59 UTC** (00:59 on 16 Dec in Paris). Target: submit on **14 Dec**, keeping a day spare.

## Who does what

| Who | Role |
|---|---|
| You (atomiquest) | Product lead: decisions, accounts (Vercel, X, Superteam Earn), recording the demo, submitting |
| Claude Code (cloud session) | The coder: builds in this repo, calls the specialist agents in `.claude/agents/` |
| designer agent | Gecko, motion, layout, share card |
| data-analyst agent | Data script, method, verifying every figure |
| qa-tester agent | Browser checks before visual changes ship |
| judge agent | Independent review at the end of each phase |
| storyteller agent | README, demo script, X thread, submission text |
| Illustrator (ChatGPT project) | Concept art, colour studies and promo stills; never the gecko on the site, logos or figures. Brief: `docs/illustrator.md` |
| OG SHED (claude.ai chat) | Coordinator and research designer: gecko research and references, browser checks in your Chrome, reviews, keeping this plan current |

How to set each one up, and the rules for working together: `docs/TEAM.md`.

## Coder queue (set 3 Dec by OG SHED, atomiquest: "give the coder a lot of work")

Work top to bottom. One small commit per item, pushed to `main` (Vercel redeploys); tick the item where it lives in this plan and record any decision with its reason. Data-analyst before any change to the script or a figure, qa-tester before any visual push, designer and storyteller where named. Check each change on https://shedgecko.vercel.app at 1,440 and 390 px with zero console errors. Anything that needs atomiquest goes under "Open questions for you" and work carries on with the next item.

**1. Accuracy first**
1. ~~Snapshot 24-hour volume too high (Phase 2 below): 16 of 47 "still trading" inflated. Fix in the script with the data-analyst, re-run, and re-check every figure on the page.~~ (fixed 3 Dec; figures re-checked after the refresh, see Phase 2)
2. ~~Strip invisible direction-control characters from names and tickers where shown~~ (done 3 Dec) (Phase 2, "Token names"). Display fix only, no masking.
3. ~~Data-analyst: check the registry grows as expected, and say whether hourly sampling of fresh launches is worth its calls (Phase 2). Don't switch it on without atomiquest.~~ (done 3 Dec: grows as expected; hourly not recommended; two questions for atomiquest below)

**2. Sharing**
4. ~~Link preview for the site: `og:title`, `og:description`, `og:image` and `twitter:card` = `summary_large_image`, with a 1,200 × 630 image of the coded gecko and the SHED wordmark. No figures in it, so it never goes stale.~~ (done 3 Dec: designer drew `assets/og-image.png` from the page's own gecko and wordmark with `scripts/og-image.mjs`; plain green gecko, no token scales, so no figures, no stale data and no attribution needed; tags checked live)
5. ~~A link to one token: `?t=<mint>` opens that token's card on load, and Share on X shares that link instead of the bare site, so whoever clicks lands on the same card. (OG SHED's proposal; atomiquest can veto.)~~ (done 3 Dec: works for every token in the Solana scene; a wallet token that isn't in it, and sample data, share the bare page; closing the card drops `?t` so a reload doesn't reopen it)

**3. Wallet**
6. ~~The three wallet fixes in Phase 2: say "checked 120 of N token accounts" when capped and check mints ending in `pump` or `bonk` first; date labels that don't overlap; "this wallet's" for a pasted address.~~ (done 3 Dec)
7. Wallet gecko (spec "Wallet gecko" points 1 to 7): common parts from the calm morph sheet, rare ones (about 1 in 50 wallets) from the bold sheet, a plain name for each, seeded by the address. The three rules in point 7: one marking that reads at the scene's size, nothing lighter than the base green on the tail, the red must win.
8. The wallet card (spec point 5): the wallet's gecko with its name and counts, with Share on X, Copy image and Save image like the token card ("Share card v2": a card for a whole wallet).
9. Wallet, what it's for (Phase 1): the whole history through CoinGecko's Solana wallet trades endpoint (check it in the CoinGecko docs MCP first; keep the RPC read as the fallback), then "you against everyone", then what's still trading with the SOL held in stopped tokens' accounts, read-only.
10. Edge cases (Phase 3): an empty wallet, an invalid address, the API failing, a slow network. Each gets a plain message saying what happened and what to do.

**4. The page**
11. Review #3 (Phase 1): storyteller cuts each section's intro to one or two plain sentences; method details and endpoint names move into one "How we count" note; designer replaces the identical launchpad cards with a plain list or a small chart; data-analyst confirms the all-launchpads figure is weighted or left out.
12. Phones (Phase 1, "First screen"): at 390 px the gecko starts above the fold during playback; a shorter lede and stat for phones.
13. qa-tester at 390 px: survivors spread out and each clickable; tail scales still readable and clickable.
14. Mobile performance with about 4,000 scales (Phase 2): measure with Chrome's 4× CPU slowdown and keep playback smooth.
15. Storyteller: README opening rewritten for the gecko as it is now; "How CoinGecko API is used" and "How Solana is used" brought up to date (Helius RPC, the 30-day onchain sample, the wallet lookup, the logo proxy).
16. Optional, if time: CoinGecko's own quality signals on the token card (GT Score, mint and freeze authority), labelled as CoinGecko's, never used to drop launches (Phase 2, hackathon check). Data-analyst checks which endpoint has them and the call cost first. (endpoint and cost checked 3 Dec: one `/info` call per token; on demand from the card if time allows, see Phase 2)

**5. Then**
17. Judge review #1 (due 5 Dec): run the judge agent on the live site and the repo, write its scores and top fixes into this plan, and fix the top three.

Not now: closing stopped tokens' accounts (after review) and minting the gecko as an NFT (stretch, only if everything else is done by 12 Dec).

## Phase 0: foundation (1 Dec) — done

- [x] Track chosen: Analytics, Data & Media
- [x] Repo, README, `.env.example`, key only in GitHub secret
- [x] Data pipeline: megafilter sampling across Pump.fun, LetsBonk (Raydium LaunchLab), Meteora DBC; token-level 4-hour history; launchpad id check
- [x] Survivorship-bias check and the fix: launches followed from birth (`data/registry.json`), fair survival figures
- [x] Wallet view and `api/wallet.js`
- [x] Official GeckoTerminal attribution
- [x] First version of the page

## Phase 1: design (2 to 5 Dec)

- [x] Pick the gecko species and palette: the giant day gecko, covered in small tiled scales (atomiquest, 2 Dec, from the illustrator's colour studies). Palette in the spec's "Skin" section
- [x] Move every colour in index.html into one palette object, with no visual change, so the species decision is a one-line swap (`SPECIES` / `const P` in the head script)
- [x] Gecko anatomy: broad blunt head with ear holes, big lidded eyes with slit pupils, tapered legs in a diagonal stride with toe pads, chunkier trunk, fleshy tail base that fades into the scale band. Tail scales untouched (same positions, pixel-identical past the base)
- [x] Richer skin and more life at rest: lids hood the eyes at rest, blink fully and widen when the pointer comes near; tiled hexagonal skin in the giant day gecko greens (the dorsal stripe and spots are gone). Optional later: an occasional eye-lick
- [ ] First screen for the tall scene: text and headline on the left, the gecko on the right on desktop; stacked on phones. Done (2 Dec): the layout, the source note under the controls, the attribution under the scene. Still to do: on phones the lede and headline push the scene below the fold; the lede and the stat need the storyteller (shorter on phones). Earlier notes for the horizontal layout: Designer notes (2 Dec): at 1440 about 150px of empty dark between the lede and the gecko, and the source note pushes Play and the scrubber to the bottom edge (move `#src1` below the controls, keep the attribution next to the stage); at 390 the 290px header pushes the pile and its label below the fold during playback, and the wordmark's D reads as a small box
- [ ] The hourglass gecko (decided 2 Dec, spec: docs/specs/hourglass.md):
  - [x] data-analyst: set the loosening rule, the height scale and the tail size against the real data; record them in the spec (new `S` field in the script; the page uses the spec's fallback until the snapshot has it)
  - [x] Build the scene in index.html: head-up gecko on bark, launches at the hips, climbing on a log scale with labelled bands, loosening, falling into the tail, the drop, the pile, survivors at the shoulders; keep the anatomy work
  - [x] Scrubber as the launch timeline (month dates, launches per day, days that left survivors); every scale opens the token card
  - [x] Wallet view in the hourglass
  - [x] Skin: tiled scales; red scales for tokens still trading, pale for the dead; the dead fall into the exact scales of the tail; the giant day gecko palette (spec: "Skin"). data-analyst first: most tokens alive at once and per band (2 Dec: 171 at once; densest band 1 week to 1 month with up to 100; the back has 43 rows and every band has room for its peak; a scale leaves the back when its token stops, and the pale beat after that is a lifted flake)
  - [x] Proportions: tapered tail with a curl (spec: docs/specs/hourglass.md, "Proportions"): new tail shape and curl (1.08× the body), a dropped tail unrolls straight as it falls. Framing: the pile needs room under the curl, so at 1440 the gecko is drawn at about its previous size (1.01×), not 1.28× (phones are width-limited and unchanged)
- [x] OG SHED review of the overnight build (2 Dec, real snapshot, 1440 and 390, zero console errors; it works end to end). Fixed with the proportions change (2 Dec): survivors are one red scale each in tiled rows; the pile is a neat fan of relaxed tails, each with its own shadow, clear of the curl; scales are about 4.5 CSS px on a 390px phone and open on a tap at their centre (a tap 3.6px off centre opens a neighbour about a third of the time, a limit of the scale size):
  - Survivors between the 6-hour and 1-day bands overlap into a knot; spread them across the back so each stays visible and clickable
  - The pile of dropped tails reads as a heap of grey rags; lay the relaxed tails in a neat, slightly overlapping stack
  - Tail scales are much smaller than body scales, and the thinner tail shrinks them a little more; check they still read and click at 390
- [ ] OG SHED review #2 (2 Dec, giant day gecko build, real snapshot, 1440 and 390, zero console errors). Works: tiled skin, curl fills first, red bars form, legend, LaunchLab labels.
  - **Accuracy, needs a decision (atomiquest + data-analyst):** the scene plays all 60 days, but listings drop dead pools, so older launches survive far too well in the picture. Week-one survival by launch week in the 2 Dec snapshot: 18 to 23% for launches 5 to 8 weeks old, 14 to 16% at 3 to 5 weeks, 9% at 2 to 3 weeks, 3% at 1 to 2 weeks (computed from data/snapshot.json). The fair rule fixes the headline, but the playback shows a big red block in October (24 Oct: "108 of 561 still trading") and a false collapse in survival over the last two weeks. Also, launches followed from birth are sampled about 6× denser than earlier days (274 of the last day's 328), so the newest launches look like the biggest group. Options: the scene shows only launches we can judge fairly (OG SHED's pick), or it keeps 60 days but marks the look-back period on the timeline and shows no survival numbers for it; either way, sample the scene at one daily rate
  - [x] Survivors are drawn as red dots on the scales; fill the whole scale in red, as in the picture (done 2 Dec: whole deep red scale with a thin bright rim)
  - The pile reads as a stack of planks with spikes (superseded: tails now fall with physics, see atomiquest's changes)
- [x] atomiquest's changes after review #2 (spec: docs/specs/hourglass.md, "Skin" 5 to 7, "Proportions" 1 and 6, "Token card"). Done 2 Dec. Limits: a relaxed tail is 502 units long in a 520-wide scene, so in the heap tails can only lie within about 15° of flat; they cross with bends and alternating ends but read partly as a bundle. The card's logo and "traded in the last 24 hours" appear once the snapshot carries `img` and `v24` (data-analyst, in progress):
  - Dead scales settle in random free scales of the tail (seeded), not tip first
  - Dropped tails fall with physics and land in random spots and angles, across each other; seeded and precomputed
  - Front legs as sturdy as the hind legs
  - Token card: the token's logo inside the hexagon (red rim alive, pale dead), a "Share on X" button, the contract address with a copy button, and the last day stated plainly
- [x] Apply the stricter "still trading" rule B, picked by atomiquest on 2 Dec: the main pool holds at least $5,000 and at least $5,000 traded in the last 24 hours (done 2 Dec, first rule-B run 14:01: 20 of 3,372 still trading on the page, 5 of 430 fair launches lasted a week; every page figure checked by the data-analyst). data-analyst review; update RULES, the page note, the README and every figure. Remove fake life, never launches: junk stays in the scene as dead
- [x] Copycats stay in the data (done 2 Dec: the card says "one of N launches called X in our sample") (they're launches too) but are named as such: 412 launches (17%) reuse a ticker an earlier launch in the sample already had (one ticker 18 times). The token card says "One of 3 launches called CLAUDIA in our sample", and the contract address tells them apart. Maybe a line for the story later
- [ ] Wallet gecko: every wallet gets its own pattern, seeded by its address (atomiquest's idea; spec: "Wallet gecko"). The pattern never uses red or pale; a plain-words name for each gecko goes on the wallet card and in the share text. Concept sketches: illustrator brief 5, done 3 Dec (calm sheet for common parts, bold sheet for rare ones; rules learned in spec point 7: one marking that reads at the scene's size, nothing lighter than the base green on the tail, the red must win)
- [ ] Wallet, what it's for (spec: "Wallet: what it's for"), in order: the whole history via CoinGecko wallet trades; "you against everyone" (median trading time and week survival, yours against the scene's); what's still trading, read-only, with the SOL held in the stopped tokens' accounts. Needs the Vercel deploy to test with real wallets
- [ ] Later, after review: closing stopped tokens' accounts, picked and signed by the visitor, irreversible and said so
- [ ] Stretch, only if all else is done by 12 Dec: mint your gecko as a compressed NFT
- [ ] Share card v2: readable as an X thumbnail; a card for a whole wallet as well as one token
- [ ] OG SHED review #3 (2 Dec evening, 1440, zero console errors): the page is getting wordy. The survival section opens with a 7-line paragraph and the notes under it run longer; the wallet section prints endpoint names to visitors. Storyteller: cut each section's intro to one or two plain sentences and move method details into a "How we count" note or the README. Designer: the launchpad rows are identical bordered cards (on our avoid list); try a plain list or a small chart. The all-launchpads figure counts each launchpad equally with a disclosure; the plan said weighted by launches or left out, so data-analyst decides which
- [ ] Judge review #1 (5 Dec)

## Phase 2: live (5 to 9 Dec)

- [x] Deploy on Vercel with `COINGECKO_API_KEY` (you) (done 2 Dec: live at https://shedgecko.vercel.app, Hobby plan, project `shed` on atomiquest's account, preset Other, no build step; env vars `COINGECKO_API_KEY` and `SOLANA_RPC_URL` (Helius) for Production and Preview, marked sensitive. Every push to `main` redeploys, including the data refresh. First address shed-zeta.vercel.app, because shed.vercel.app belongs to someone else; atomiquest renamed it to shedgecko.vercel.app the same evening, so the old address no longer works)
- [ ] Test wallet lookups against the real API with a few real wallets (first check 2 Dec, OG SHED: one busy public wallet, `/api/wallet` answered 200 in 3.6 s with rule B, 3 launchpad tokens found, cards drawn, zero console errors. Still to try: atomiquest's own wallet, a fresh wallet with no tokens, an invalid address)
- [x] Token logos sometimes missing on cards (found 2 Dec on the live site): `loadLogo` gives up after 2 s and caches the miss, so the logo never comes back until a reload. The first logo from `coin-images.coingecko.com` took 3.9 s (GeckoTerminal's assets took under 0.7 s); $TOUCHGRASS's card showed an empty hexagon though its image loads. Fix: draw the card at once, redraw it when the logo arrives if it's still open, don't cache failures, and allow about 8 s (done 2 Dec: logos come through `api/logo.js`, the card draws at once and again when the logo arrives, misses aren't cached, 8 s limit)
- [x] Wallet lookups check only the first 120 token accounts (`MAX_MINTS`), in RPC order, but the page says "3 launchpad tokens found" with no hint of that. Return the wallet's total and say "checked 120 of N token accounts" when capped; check mints ending in `pump` or `bonk` first so the cap keeps the likely launchpad tokens
- [x] Wallet timeline: the first two date labels overlap ("5 Jun 25" runs into "1 Sept 25") when a wallet spans more than a year. Drop a label that would collide
- [x] Wallet copy says "your launchpad tokens" for any pasted address. Say "this wallet's" unless the visitor connected the wallet
  - Done 3 Dec. The lookup puts mints ending in `pump` or `bonk` first before the 120 cap and returns `total`; the status says "(checked 120 of its N token accounts, those ending in pump or bonk first)" when capped, also when none were found. Date labels: months at an even calendar step (1, 2, 3, 6 or 12), the smallest that fits as measured, dropping a month that would touch the first or last date; qa-tester swept 10 spans at 1,440, 390 and 360 px with and without reduced motion, and after resizing: at least 12 px between labels everywhere. "Your" only when the visitor connected the wallet; "this wallet's" for a pasted address, "this sample wallet's" for the sample. Reason for the step rule: dropping labels one by one left uneven month gaps (QA).
- [x] Token card: a × in the top-right corner instead of the "Close" button (spec: "Token card", point 8; atomiquest, 2 Dec) (done 2 Dec)
- [x] Token card: "Copy image" and "Save image" (on phones "Share image") for the 1,200 × 630 card, logo and attribution included (spec point 9; atomiquest, 2 Dec). Needs `api/logo.js`, a same-origin logo proxy limited to CoinGecko's and GeckoTerminal's image hosts, because both refuse cross-origin loading and a logo drawn straight from them blocks the export (done 2 Dec, with `api/logo.js`)
- [x] Token card: remove "Copy post text" and "Open another token" (spec point 10; atomiquest, 2 Dec: the text is already in the X post, and another random token from inside a card makes no sense). Keep "Open a random token" on the page, and the "Copied" message area for Copy image and Copy address (done 2 Dec)
- [ ] README (storyteller): the opening still describes the old scene (scales on the tail, a pile of shed skin). Rewrite it for the gecko as it is now, and keep the live link line at the top
- [x] Share flow: link preview image for the site (the saved and copied card image is now its own task above; "Share on X" is done)
- [ ] Mobile performance with 4,000 scales
- [x] Relabel launchpads by launch program (done 2 Dec; after the coverage check, five launchpads as CoinGecko lists them) (docs/research/launchpads.md): "LetsBonk" → "Raydium LaunchLab" (StonkFun, Bonk.fun and others launch on it; none of our 577 LaunchLab tokens is a Bonk.fun token); "Meteora DBC" gets a note (Bags, Jupiter Studio and others). Page, token cards, README, the snapshot's launchpad names
- [x] data-analyst: one-off coverage check in the data job (done 2 Dec: data/coverage.json; Bonk.fun and StonkFun added with a call budget, atomiquest's pick): a day of new pools on each of our three DEX ids, plus any other Solana DEX id in CoinGecko that looks like a launchpad. Add a launchpad if it makes a real share; otherwise the README says why these three, with the counts
- [ ] From the hackathon check (docs/research/hackathon-check-2-dec.md):
  - One line by the scene and on the card: "still trading", "dropped off" and the other labels are SHED's, computed from CoinGecko data, not CoinGecko fields (a rule in the kit) (done 2 Dec: under the legend and in the card footer)
  - data-analyst: test `include_inactive_source=true` and `last_trade_timestamp`, and whether megafilter returns dead pools for an old window (with `reserve_in_usd_max` or `tx_count_max`). If dead launches can be found, the 60-day scene can be fair at the source and 30-day survival becomes possible before judging. Do this before atomiquest decides on the scene's window
    - Done 2 Dec (data/deadpool-test.json, 42 calls). Dead launches can't be found for an old window, only followed: megafilter lists nothing from 15, 30, 59 or 90 days ago in windows that hold 34 Pump.fun pools 2 hours ago, and `include_inactive_source` (not a megafilter parameter) and the max filters bring none back. Known dead tokens still come back from tokens/multi and token OHLCV by address
    - Listings start thinning at about 7 days, not 14 (Pump.fun page-1 windows span 1 minute up to day 6, 7 to 30 minutes on days 7 to 14). So the fair week-one figure is still flattered until followed launches are a week old (from about 8 Dec)
    - Decisions for atomiquest: (1) fair set "under 7 days plus followed" instead of 14 (changes the CLAUDE.md fair-survival rule); (2) backfill look-back launches under 6 days old into the registry as followed, for fair week-one figures from about 4 Dec; (3) near-zero liquidity: 134 Meteora DBC tokens fail rule B only because their main pool (mostly Meteora DAMM v2) reports under $10 while trading (median $34K a day); options A keep and say so, B judge under $10 by volume only (155 still trading), C a third "liquidity unknown" state, D token-level total_reserve_in_usd (the next run logs it); (4) 30-day survival needs followed launches 30 days old, about 31 Dec, so not before judging
    - The scene's window stays as it is until atomiquest decides
  - Wallet view: try CoinGecko's Solana wallet trades endpoint, so a wallet's gecko includes launchpad tokens it bought and sold, not only those it still holds; keep the RPC read
  - Card labels from CoinGecko's own quality signals (GT Score, mint and freeze authority, community reports), never to drop launches
    - Endpoint check (data-analyst, 3 Dec, docs only, no calls): all of them come from `/onchain/networks/solana/tokens/{address}/info`, one token per call, no batch, 60 s cache: `gt_score` (with `gt_score_details`), `mint_authority`, `freeze_authority`, `holders` (count, top-10 share, Beta). `tokens/multi` has none of them, but it does return `launchpad_details` (graduation percentage, completed, completed_at) at no extra cost. Megafilter's honeypot check is not supported for Solana, so `is_honeypot` is left out.
    - Cost: every token every run is about 288,000 calls a month, so no. Once per token in the registry is about 7,200 a month, fine for mint and freeze authority but stale for GT Score and holders. On demand from the card through a serverless function cached about an hour is about 1 call per card opened (about 30,000 a month at 1,000 opens a day).
    - Decision: if done, on demand from the card (option c), after the required queue items; low priority. Reason: current values at the lowest cost; stored scores would need their own timestamp anyway. Wording as CoinGecko facts with the check time, e.g. "GeckoTerminal score 72.7 of 100 · mint authority: none · freeze authority: none · 19,901 holders. CoinGecko data, checked 3 Dec, 14:05 UTC." Never "safe", "risky" or "buy"; never used to drop a launch or colour a scale. Before building: log one raw `/info` reply for a dead token (whether it still answers is undocumented), and expect "none" for mint and freeze authority on most pump-style launches. GT Score partly measures trading activity, so it overlaps our "still trading" label and isn't shown as a separate verdict
- [x] atomiquest's decisions after the dead-pool test (2 Dec, "all your picks") (done 2 Dec, 16:30 run: 1,188 launches, 243 followed from birth and 945 backfilled; 9 still trading, 38 trading with liquidity unknown, 24 of 985 lasted a day; week-one figures from 3 Dec, 30-day from 31 Dec. Decision 3: the token total isn't liquidity (CoinGecko: the token's own side of its pools only; below the main pool for 604 of 1,188), so the main pool is used with "liquidity unknown" under $10, 261 tokens, 244 of them Meteora DBC):
  1. Fair set = launches under 7 days old when first sampled, plus everything followed from birth (was 14 days). Update the script, the page note, the README and CLAUDE.md (done in CLAUDE.md)
  2. Backfill: add look-back launches under 6 days old to the registry as followed, so fair week-one figures start about 4 Dec
  3. Meteora DBC near-zero liquidity: use the token's total liquidity across its pools (`total_reserve_in_usd`, option D) for every token if the next run shows it's real; where that's missing too, a third state, "liquidity unknown", judged by trading only and labelled as such (option C). Never quietly relax the rule, never let the glitch kill a token
  4. 30-day survival: not before 31 Dec; the page says "30-day figures from 31 Dec" and keeps the month mark
  5. The scene shows the fair set only: every launch followed from birth since 1 Dec plus the backfill (about two weeks by judging). Copy changes from "60 days" to following launches from birth, everywhere (page, README, spec, demo)
- [x] Time-boxed check (data-analyst, about 2 hours, then atomiquest decides; done 2 Dec: docs/research/mid-november-sample.md): 30-day survival by 15 Dec from an older, unbiased sample. CoinGecko's listing has already lost old dead launches, but every token creation is onchain. Find whether a Solana indexer (Dune, Bitquery or similar; raw RPC can't page back two weeks of a busy program) can give a random sample of token creations on our launchpads from about 8 to 15 Nov, by mint address. Then judge each with CoinGecko by address (works for dead tokens, per the dead-pool test) under rule B. Fairness check before use: the sample's first-day survival must match the followed-from-birth launches. Report: which service, free tier limits, whether atomiquest needs an account (its key would live only in .env, the GitHub secret and the Vercel env var, like the CoinGecko key), calls and hours needed. Attribute the launch list to its source, never to CoinGecko
- [ ] 30-day sample, decided 2 Dec (atomiquest): run docs/research/mid-november-sample.md
  - Pump.fun: public RPC, no account: a seeded random sample of creations from 25 Oct to 1 Nov, judged by CoinGecko by address under rule B, with the calibration check against December followed launches first; a second run on 12 Dec can add 5 to 12 Nov
  - The other four launchpads: Helius free plan (1M credits a month, no card; the pricing page only shows upgrades). atomiquest created the account and added the GitHub secret `SOLANA_RPC_URL` on 2 Dec. Never print it: the URL holds the key. First call checks whether the free plan reads late-October history; if not, 30-day figures are Pump.fun only, labelled so
  - Wallet lookups: the same URL as the Vercel env var `SOLANA_RPC_URL` when atomiquest deploys (10 requests a second instead of the public RPC's 10 per 10 seconds)
  - Page: 30-day figures with their n and interval, "Pump.fun only" if that's all we have; attribution: launch list from Solana mainnet creation transactions, trading and liquidity from CoinGecko API
- [x] 30-day sample results (data/sample-30day.json, run finished 2 Dec 20:27 UTC; OG SHED's reading, confirmed and corrected by the data-analyst 2 Dec). Launches 25 to 31 Oct (UTC), judged 2 Dec under rule B, unfound left out (unfound counted as dead in brackets where it differs):
  - Pump.fun (about 308,000 launches that week; 1,000 sampled, all found): lasted a day 7 (0.7%), a week 2 (0.2%), 30 days 1 (0.1%)
  - Raydium LaunchLab other apps (4,835; 1,000 sampled, 863 found, 862 judged, 137 unfound): 46 (5.3%; 4.6% counting unfound as dead), 17 (2.0%; 1.7%), 2 (0.2%; 0.2%)
  - Meteora DBC (about 19,000 creations on the program, an estimate from 56 ten-minute windows; 1,000 sampled; 57 that CoinGecko lists under Bags.fm (52) or Moonshot (5) left out; 908 of the other 943 found): 10 (1.1%), 1 (0.1%), 0 (0%, up to 0.4%)
  - StonkFun (8,392; 1,000 sampled, 805 found, 195 unfound): 19 (2.4%), 3 (0.4%), 1 (0.1%)
  - Bonk.fun (all 444 that week, 439 found): 1, 1, 1 (the same token; 0.2%, 1 of 439)
  - Calibration: all 37 launches followed from birth in 1 Dec 09:00–16:00 are in the onchain list with the same label (12 to 13 per launchpad). The day-one comparison has little power at that n (pooled p = 0.46), so it shows coverage, not equal survival. Fit for the page: Pump.fun, Raydium LaunchLab, Meteora DBC. Not yet: Bonk.fun and StonkFun (no launches followed from birth in the calibration hours)
  - Helius free plan: about 205,000 credits by the script's own estimate (check the Helius dashboard; earlier test runs are not included) of 1,000,000 a month; CoinGecko 10,250 calls
  - Unfound tokens are mostly not old dead tokens CoinGecko dropped (all 1,000 Pump.fun were found): most of StonkFun's are one bot-like burst on 25 Oct 18:20–19:00, and LaunchLab's peak on 27–28 Oct. A token above $5,000 a day for 30 days traded at least $150,000, so it would be known; the 30-day bounds differ by about 0.03 points at most (LaunchLab 0.232% against 0.200%). Meteora DBC's remaining gap (3.7% unfound in November against 0.4% in December) is unexplained; it changes no DBC figure once rounded
- [ ] Next for the 30-day figures:
  - [x] Page: 30-day (and 1- and 7-day) survival by launchpad from this sample, each with its n and 95% interval, for the three launchpads fit for the page; Bonk.fun and StonkFun with a note until their calibration passes; unfound shown as bounds (unfound left out and counted as dead) wherever they differ at one decimal: StonkFun and Raydium LaunchLab. "A month later" on the survival panel, from data/sample-30day-summary.json (scripts/summarize-sample.mjs copies the figures, so the page doesn't load the 2 MB sample)
  - [x] Never show the pooled "all" row as all launches: the sample takes up to 1,000 per launchpad, while Pump.fun made about 90% of launches on these five launchpads that week. A total must be weighted by each launchpad's launches that week, or left out (left out)
  - [x] Credit: "Launch list: creation transactions on Solana mainnet (via Helius RPC). Trading and liquidity: CoinGecko API." README "How Solana is used" gets the onchain listing
  - Calibrate Bonk.fun and StonkFun with their launches followed from birth once there are 10 or more of each, then re-run the check
  - Optional re-run on 12 Dec for 5 to 12 Nov
- [x] Token names: show every name and ticker exactly as the data has it, no masking (atomiquest, 2 Dec: "nothing mask, we display as it is"). Still do:
  - Strip invisible direction-control characters (U+200B to U+200F, U+202A to U+202E, U+2066 to U+2069, U+FEFF) from names and tickers where they're shown: they change nothing visible, but U+202E reverses the text and scrambles the card (a display fix, not masking; atomiquest can veto) (done 3 Dec, in the page's name cleaner, so cards, tooltips, file names and the share text all get it; 4 tokens in the 3 Dec snapshot had them: GDNEW no longer shows as WENDG, and one whose name and ticker were only such characters shows as "Unnamed" and "?")
  - Share text keeps the name as it is too (atomiquest, 2 Dec: visitors decide what they post)
  - The artifact preview published on 2 Dec masks those 7 names in a copy of the snapshot; the next preview shows them as they are
- [x] Token card: a link to the token on CoinGecko (its coin page if it has one, otherwise its main pool on GeckoTerminal), with our UTM (spec: "Token card", point 6; atomiquest, 2 Dec) (done 2 Dec: `cg` from tokens/multi in the snapshot and the wallet reply; "View on GeckoTerminal" to the main pool otherwise; hidden on sample data)
- [x] Snapshot 24-hour volume too high (data-analyst, 2 Dec): 16 of the 47 tokens the snapshot marks still trading (15 Meteora DBC, 1 Pump.fun, all liquidity unknown) have CoinGecko 24-hour volume of $5,000 or more but under $5,000 in all their 4-hour candles; the script's check only catches a 24-hour figure that's too low. Inflates DBC "still trading" and DBC day-one on the page; fix in the script with a data-analyst review
  - Fixed 3 Dec (data-analyst). Found on the way: CoinGecko's token chart (`tokens/{address}/ohlcv`) reads only the token's most liquid pool, not all its pools, so a gap between `h24` and the candles can mean the candles miss a pool rather than `h24` being wrong. Rule B is unchanged. New check (`h24_max_over_candles: 1.5`, `h24_backed` in `RULES`): an `h24` of $5,000 or more that is over 1.5 times the last 28 hours of 4-hour candles is suspect; the script adds the candles of the launch pool, the main pool and up to 3 top pools where they differ from the token chart, and if `h24` is still over 1.5 times, the token is judged on its candle sum. About 20 to 60 extra calls a run; `run.h24_high` records flagged, added, backed and not backed by launchpad. The wallet lookup gets the same check on daily candles (main pool added; else today's candle). Offline on the 2 Dec 23:01 snapshot: 18 suspect (17 Meteora DBC, 1 StonkFun), at most 14 stop trading (all Meteora DBC, liquidity unknown, followed from birth). Reason: a figure the candles don't back shouldn't keep a token red. Before quoting DBC day-one again, re-run the by-launch-day check: the older DBC cohorts look healthier (6 of 64 for 26–27 Nov against 1 of 190 since), the bias pattern, on small counts.
  - After the refresh (2 Dec 23:36 UTC run, `run.h24_high`): 18 flagged, 35 pools read, 15 added; 3 backed by another pool, 15 not backed (all Meteora DBC); 13 no longer trading (all Meteora DBC). Page now: 8 still trading, 20 more with liquidity unknown (was 9 and 34), 1,230 dropped off; 21 of 1,026 at least a day old lasted a day. Note shows the new clause; no console errors at 1,440 or 390.
  - Bias check re-run on that snapshot: lasted a day, followed from birth 1/81 against backfilled 20/945 (no sign the backfill flatters). Meteora DBC by launch day, newest to oldest: 0/48, 0/48, 0/48, 2/48, 2/47, 3/15. The older DBC days still look a little healthier, on small counts; don't quote DBC day-one on its own until week-one figures arrive and the check is run again
- [x] Data: check the registry grows as expected; decide whether to sample fresh launches hourly
  - Data-analyst, 2 Dec 23:30 UTC, read-only (registry, snapshot, 9 registry commits, 14 refresh runs and their logs; no key-like strings in the logs).
  - Growth is right: runs under the hourly ledger add exactly 2 launches per launchpad per new UTC hour (16:27 run: 1 hour, 10 added; 23:01 run: 7 hours, 70). The ledger is unbroken from 26 Nov 16:00 to 2 Dec 23:00 (151 hours), 1,723 distinct mints, no launch pool twice, every snapshot token in the registry; the 465 not in the snapshot are extras from the older overlapping runs, held back by the 2-per-hour cap.
  - Fill in the fair set (of 2 per hour): Pump.fun 302/302, Meteora DBC 302/302, Raydium LaunchLab 294/302, StonkFun 237/302, Bonk.fun 123/302, Boop.fun 0/302 (it listed no pools in 151 hours but costs 1 call an hour).
  - Hole: Bonk.fun and StonkFun have 0 launches from 1 Dec 10:00 to 23:00, because they were added on 2 Dec 11:49 and the ledger already marked those hours sampled for every launchpad. They can still be backfilled (as `f: 2`) until 7 Dec 10:00 with a per-launchpad ledger or a one-off reopening. Until then their followed-from-birth sets start 2 Dec 00:00. Question for atomiquest below.
  - Thin 26 Nov to 1 Dec backfill for Bonk.fun (77/228) and StonkFun (192/228): mostly quiet hours (coverage found 0 to 4 Bonk.fun pools in 12 of 24 hours and 0 to 8 StonkFun pools in 13 of 24); hours sampled fresh filled 46/46 and 45/46.
  - The schedule has never fired: 0 scheduled runs, the 05:17 and 17:17 slots on 2 Dec missed; all 12 good runs came from pushes or by hand. Longest gap so far 8.6 hours, so no hour lost, but the registry stops growing if pushes stop. Question for atomiquest below.
  - Hourly sampling: no measurable gain. Share of launches (at least 6 hours old) that ever reached the $5,000-in-24-hours bar, by how late they were sampled: under 4 hours 20% (21/103), 4 to 8 hours 29% (24/82), 8 to 13 hours 25% (17/68), no trend; no data past 13 hours. Fresh hours fill every slot already. Within an hour, Pump.fun samples come from the last 36 seconds and DBC from the last 15 minutes whatever the cadence (a page holds 20 of about 1,000 pools).
  - Bias by age (share that ever reached the bar): Pump.fun 3% to 18% by day, no trend; Bonk.fun backfilled 11.7% (9/77), fresh 11.8% (4/34); StonkFun falls with age (fresh 15%, 1 to 4 days 7%, 4 to 6 days 1%); LaunchLab fresh 9.7% (6/62), backfilled 15% (33/220), about one standard error. Meteora DBC 2 Dec launches reached the bar 85% of the time (29/34) against 10% to 38% before, rising within the fresh hours from 1 Dec 12:00, so a change in DBC trading, not sampling; 37 of 74 followed DBC launches counted still trading and 63 of 74 liquidity unknown (before the 3 Dec 24-hour volume fix, which targets exactly these).
  - Calls: the 23:01 run made 309 (2 dex list, 42 megafilter, 42 tokens/multi, 223 histories). Twice a day: about 800 a day now, about 1,300 by 15 Dec (about 5% of the plan). Hourly full runs: 5,000 to 11,000 a day, up to two thirds of the 500,000-a-month plan, plus 24 redeploys a day.
  - Decision: hourly stays off (atomiquest's call to switch on; the analyst recommends against it). Reason: 6 to 9 times the calls for no measurable gain under 13 hours of delay. If a margin is wanted, 4 runs a day (`17 */6 * * *`, about 1,200 calls a day) keeps one missed run within the 13 hours tested.
  - Note for analysis: bucket launches by hour with the registry's `created`, not the snapshot's `L` (rounded to about 8.6 seconds).
- [ ] Judge review #2

## Phase 3: polish and proof (9 to 12 Dec)

- [ ] Accessibility and edge cases (empty wallet, API errors, slow networks)
- [ ] README: 2 to 4 screenshots or GIFs, final numbers checked by the data-analyst
- [ ] Post on X tagging @coingecko_api and @superteam (you, drafted by the storyteller), once the product is ready to show (atomiquest, 3 Dec). It's on the kit's "Before you submit" checklist, so before 14 Dec; aim for about 12 Dec, after the link preview image and the final checks, with a card picture or a short clip of the gecko

## Phase 4: ship (12 to 14 Dec)

- [ ] Demo script, up to 3 minutes (storyteller); thumbnail from the illustrator, title added by us
- [ ] Record the demo (you, 13 Dec); upload to YouTube or Loom, viewable with the link
- [ ] Final judge review and fixes
- [ ] Submit on Superteam Earn, Analytics track (you, 14 Dec)

After submitting: keep the site and the data job running. Winners are announced on 22 Dec, and the free API key works until 31 Dec.

## Decisions so far

| Decision | Why |
|---|---|
| Analytics, Data & Media track | People mainly watch and share what SHED shows; it's the track's first suggested idea (launchpad survival study) |
| An original gecko, not CoinGecko's mascot | Their mascot is their trademark; ours makes the entry clearly our own |
| "Still trading" = main pool ≥ $5,000 and ≥ $5,000 traded in the last 24 hours (rule B, 2 Dec) | The $1,000 rule let zombies count as alive: CLAUDIA AI passed with $2,106 in its pool and one $1,836 window; 84 of 114 survivors held under $5,000. Liquidity is only known now, so the pool bar changes who is alive today, and the $5,000-a-day activity bar also applies to the past. Earlier, $100 had let bot dust keep dead tokens alive |
| Fair set: launches under 7 days old plus followed from birth; the scene shows only these (2 Dec) | The dead-pool test: listings thin from about 7 days, and old dead launches can't be found afterwards. Following from birth is the only honest method, and it's the story |
| 30-day survival from an onchain sample (2 Dec) | Following from birth only gives 30-day figures on 31 Dec. Solana's own creation records list every launch, dead or alive, so a random sample from 25 Oct to 1 Nov, judged by CoinGecko by address, gives a fair 30-day figure before judging. A free Helius key lists the launchpads without a creation-only account, if its free plan reads October history |
| Survival only from the last 14 days plus launches followed from birth (superseded 2 Dec) | Listings drop dead pools, so older launches look healthier than they were (week-one survival read 2% for 1–2 week old launches vs 14–21% for 5–8 week old ones) |
| No 30-day survival before judging | It needs followed launches that are 30 days old (about 31 Dec); the page says so |
| Solana only; five launchpads as CoinGecko lists them (Pump.fun, Bonk.fun, StonkFun, Raydium LaunchLab, Meteora DBC; decided 2 Dec after the coverage check, docs/research/launchpads.md) | A Solana hackathon. Branded launchpads (Bonk.fun, StonkFun, Bags, Jupiter Studio) run on these three programs, which made about 92% of 11.5 million new Solana tokens in Bitquery's study (Nov 2025 to Oct 2026). docs/research/launchpads.md |
| Boop.fun left out | The API returned no pools for it |
| The thick tail base is drawn over the tail, not made by moving scales | Scale positions are the data; the flesh fades into the band and empty slots there show as imprints, so every token keeps its place |
| The hourglass gecko (motion study C) | atomiquest's pick of three studies: one picture shows how long tokens last (height) and how many died (the tail and the pile); falling reads as dying; tall, so it suits phones and a vertical demo clip |
| Proportions: tapered tail with a curl | atomiquest found the long thin tail too much for the head and ruled out a swollen turnip tail (not every gecko has one). An ordinary tapered tail about as long as the body reads as a real gecko; the curl keeps a flourish, saves height so the gecko is drawn bigger, and a dropped tail relaxing straight is a new moment. Study: docs/research/proportion-study/ |
| Giant day gecko, tiled scales | atomiquest's pick from the illustrator's colour studies: small detailed scales read as a real gecko. Its olive leaf green is clearly not CoinGecko's brand green |
| Red scales = tokens still trading; the dead take the tail's exact scales | atomiquest's ideas: the gecko's red pattern is drawn by the data, and the tail turns pale scale by scale like an hourglass. No decorative red on the body; survivors use a deep red so red-green colour-blind visitors can see them |
| Token names shown exactly as the data has them, no masking (2 Dec) | atomiquest: it's the real long tail. Names are written by whoever launches a token |
| Height on a log scale | 76% of dropped-off tokens die within 6 hours and 91% within a week, so a linear scale would pile everything at the hips |
| Vercel for hosting | Static page plus a small server function, so the key stays hidden for wallet lookups |
| Token card keeps three actions (2 Dec) | atomiquest: Share on X already carries the post text, and "Open another token" inside a card makes no sense. Share on X, Copy image (Share image on phones), Save image, plus the × and the contract address |
| One X post when the product is ready (3 Dec) | atomiquest: post once there's a working product worth showing, not during the build. It still goes up before submitting, as the kit asks |
| Address: shedgecko.vercel.app (2 Dec) | atomiquest's pick over buying a domain: free and clean enough for a hackathon. shed.vercel.app is someone else's. The share link uses the page's own address, so nothing in the code changes |

## Open questions for you

- **The refresh schedule has never fired (data-analyst, 3 Dec).** `refresh-data.yml` has `cron: '17 5,17 * * *'`, but GitHub has run it 0 times; every refresh so far came from a push or by hand. Please check it in the repo's Actions tab (for example turn the workflow off and on again). Optional: 4 runs a day (`17 */6 * * *`, about 1,200 calls a day) so one missed run still samples within 13 hours. Hourly is not recommended (Phase 2).
- **Bonk.fun and StonkFun 1 Dec hole (data-analyst, 3 Dec).** 1 Dec 10:00 to 23:00 has 0 launches for both, because they were added after the ledger marked those hours sampled. Should the data-analyst change the script to backfill them (as `f: 2`)? It has to run before 7 Dec 10:00, when those hours pass the 6-day limit. Until then their followed-from-birth sets start 2 Dec 00:00.


## Bias check (data-analyst)

On the fair-set snapshot (2 Dec on): day-one and week-one survival by launch day, all launchpads and each launchpad (day-one), and for launches followed from birth (`f: 1`) against backfilled ones (`f: 2`). Pass a snapshot path to check another file.

```bash
node -e '
const s=JSON.parse(require("fs").readFileSync(process.argv[1]||"data/snapshot.json","utf8")),T=s.tokens,W=s.window_days;
const lps=[...new Set(T.map(t=>t.lp))],kept=(t,n)=>t.D===null||t.D-t.L>n;
const cell=(a,n)=>{const e=a.filter(t=>t.L<=W-n),k=e.filter(t=>kept(t,n)).length;return e.length?`${k}/${e.length}`:"-"};
for(let d=0;d<Math.ceil(W);d++){const a=T.filter(t=>W-t.L>=d&&W-t.L<d+1);if(!a.length)continue;
console.log(`launched ${d}-${d+1}d ago (f1 ${a.filter(t=>t.f===1).length}, f2 ${a.filter(t=>t.f===2).length}): lasted a day ${cell(a,1)}, a week ${cell(a,7)} | `+lps.map(lp=>`${lp.slice(0,8)} ${cell(a.filter(t=>t.lp===lp),1)}`).join(" "))}
for(const f of [1,2]){const a=T.filter(t=>t.f===f);console.log(`f${f}: lasted a day ${cell(a,1)}, a week ${cell(a,7)}`)}' "$@"
```

If older launch days show clearly higher survival than recent ones, or backfilled launches (`f: 2`) clearly beat those followed from birth (`f: 1`) at the same age, the sample is biased toward survivors. Last run 2 Dec on the 14:36 UTC look-back snapshot (the backfill's range checked before the backfill ran): launches still trading a day after launch, look-back 1 to 6 days old 1 of 477, 6 to 7 days 0 of 94, 7 to 14 days 44 of 434 (10%), 14 to 60 days 419 of 1,682 (25%); followed from birth 1 of 50. The jump starts at 7 days, so the backfill stops at 6.
