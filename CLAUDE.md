# SHED

Solana's long tail, drawn as a gecko clinging head-up to a tree. Every scale is a Solana launchpad token: it appears at the hips, climbs the back while the token keeps trading, and falls into the tail when the token stops. When the tail is full of the dead, the gecko drops it at the foot of the tree and grows a new one. Visitors watch every launch we've followed since it was born (since 1 Dec) play back, compare launchpads, check their own wallet, and share token cards. The scene's spec is `docs/specs/hourglass.md`.

Entry for the **Long Tail hackathon** (CoinGecko API × Superteam), **Analytics, Data & Media** track. Submissions close **15 Dec 2026, 23:59 UTC**. Winners announced 22 Dec.

## What the judges score

1. Usefulness: a real problem for a specific user. Would someone use it next week?
2. CoinGecko data at work: the data drives the product, and it's used well.
3. Execution: works end to end; a judge can run it from the README.
4. Solana integration: onchain data, wallets, payments, programs, Actions or Blinks.
5. Design and demo: clear UX and a clear 3-minute story.
6. Track lens: **is the insight original and accurate, and would people share it?**

Disqualifiers: leaked API keys, fabricated results, a reskinned Builder Kit recipe, slides or mock-ups without a working build.

Submission needs: live link, public repo, demo video up to 3 minutes, README with setup, `.env.example`, "How CoinGecko API is used", "How Solana is used", 2 to 4 screenshots or GIFs, and CoinGecko attribution wherever data is shown.

## Architecture

```
index.html                  the whole front end: canvas gecko, timeline, wallet view, launchpad survival, token cards
api/wallet.js               Vercel serverless function: Solana RPC token accounts + CoinGecko lookups for one wallet
scripts/fetch-snapshot.mjs  builds data/snapshot.json from the CoinGecko API (Analyst plan)
data/snapshot.json          latest data, rewritten by the scheduled GitHub Action
data/registry.json          launches followed from birth; grows every run, never edit by hand
assets/GT-Lockup-1.svg      official GeckoTerminal lockup (Brand Kit), used for attribution; never modify
.github/workflows/          refresh-data.yml runs the script every 6 hours (started by api/refresh.js on Vercel's hourly cron) and on script changes
```

Hosting: Vercel Pro (static page + `api/`), live at https://shedgecko.app (shedgecko.vercel.app serves the same deployment), with `COINGECKO_API_KEY` and `SOLANA_RPC_URL` (Helius; it holds a key, never print it) as environment variables. Every push to `main` redeploys, and only the site's files go to Vercel (`.vercelignore`): a new file the page or a function loads must not be listed there (Deployment Storage, 5 Dec). The skip rule for docs-only pushes was removed on 6 Dec: after pushes refused by Hobby's limit it skipped a push that carried a refused code change, and Pro has room for every push. Data refresh: GitHub Actions with the repository secret `COINGECKO_API_KEY`.

## Commands

```bash
cp .env.example .env                                  # put the key in .env, never anywhere else
node scripts/fetch-snapshot.mjs --limit 40            # quick data test, about 100 calls
node scripts/fetch-snapshot.mjs                       # full run, about 3,500 calls
python3 -m http.server 8000                           # view the page; wallet lookups need `npx vercel dev`
```

## Rules that must never break

- **Keys.** The CoinGecko key lives only in `.env` (gitignored), the GitHub secret and the Vercel env var. Never print it, log it, commit it, put it in the front end, or paste it into chat. Before every commit, check the diff for anything key-like.
- **Accuracy.** Every number on the page must come from `data/snapshot.json` or a live API call, computed in code. Never type a figure by hand. Sample data must always be labelled as sample.
- **Fair survival.** CoinGecko's launch listings start dropping dead pools after about 7 days, and old dead launches can't be found afterwards (dead-pool test, 2 Dec). So the scene and every survival figure use only launches followed from birth (`f: 1`, since 1 Dec) plus launches under 7 days old when first sampled (backfilled into the registry). 30-day survival needs 30 days of following: not before 31 Dec, and the page says so. Don't widen this without re-running the bias check in `docs/PLAN.md`.
- **"Still trading"** means the main pool holds at least $5,000 and at least $5,000 traded in the last 24 hours (rule B, picked 2 Dec, applied in `RULES` in the script and `api/wallet.js`). Liquidity (atomiquest, 4 Dec): for every token at the volume bar, SHED reads the reserves on Solana (`lib/onchain-liquidity.js`: on a bonding curve its quote reserve, what buyers paid in, counted once; after migration twice the quote-side vault balance, the largest readable pool) and uses that; otherwise CoinGecko's figure for the main pool. A failed read, or a curve quoted in a token CoinGecko can't price, is "liquidity unknown", never a pass, and a token that has left its curve with about $0 of liquidity fails. A drop-off for liquidity keeps the date it was first seen. Change it only with a data-analyst review, and update the page note and README.
- **Attribution.** Onchain data shows "On-chain data powered by" + `assets/GT-Lockup-1.svg`, linked to `https://www.coingecko.com/en/api?utm_source=shed&utm_medium=referral`: the lockup once on the page, under the gecko scene, and on every card (cards travel alone). "What SHED found", Survival (both tabs) and the wallet facts carry the one-line text credit "Source: GeckoTerminal" with the same link. How we count credits it inside "The data" ("On-chain data powered by GeckoTerminal", same link), and "Built with" keeps "Data powered by CoinGecko API" (atomiquest, 5 and 7 Dec; CoinGecko's attribution guide: close to the data, never excessive). Never modify CoinGecko or GeckoTerminal logos. Never imply partnership or endorsement.
- **Our gecko is original.** Never draw, trace or animate CoinGecko's mascot.
- **No financial advice.** Describe what happened; never tell anyone to buy, sell or hold.
- **Our labels are ours.** "Still trading", "dropped off", loosening, copycat notes and any score we compute are SHED's labels from CoinGecko data, not CoinGecko fields, and the UI says so (hackathon rule, KIT.md).

## Design system

- Voice: a naturalist's field note about one strange creature, told with real numbers. Plain words, sentence case, no hype.
- Palette: the giant day gecko, covered in small tiled scales: olive leaf green skin, deep red scales for tokens still trading (never decorative red on the body), pale for the dead, bark-brown ground. Values in `docs/specs/hourglass.md` ("Skin"); they live in one palette object in `index.html`. Never CoinGecko's brand green: wallet morph colours stay at least CIEDE2000 15 from `#8DC63F`; the main gecko's olive `#7AA820`, its pale and the page's greens stay as picked (atomiquest, 5 Dec).
- Proportions: wide head and stout body with an ordinary tapered tail, about as long as the body, whose thin end curls. Never a swollen tail. Details in the spec's "Proportions" section.
- Type: Anybody (display; the wordmark tapers by width and weight like a tail) and Figtree (reading). Tabular numbers for figures.
- Motion: one orchestrated moment (the month playing back). Everything else answers a visitor's action. Respect `prefers-reduced-motion`.
- Avoid: neon-on-black crypto look, purple gradients, card grids with identical shadows, all-caps eyebrow labels, emoji icons.

## Working style

- **Feature freeze lifted on 6 Dec (atomiquest; it ran from 3 Dec).** New features are fine once atomiquest picks them in `docs/PLAN.md`; ideas still go under "Open questions for you" first. The look is final on 9 Dec, so anything that changes what the page looks like lands by then; after that, fixes, data and the story.
- Small, reviewable commits on `main` with clear messages. Run the qa-tester before pushing visual changes and the data-analyst before changing the script or any figure.
- **Pushes and Vercel** (atomiquest moved the team to Vercel Pro, 6 Dec): up to 6,000 deployments a day, so pushing often is fine again; still push an edit when it's done and checked rather than every small commit, and check its Vercel status on GitHub ("Deployment has completed"). On Hobby, about 150 pushes a day had hit the 100-a-day limit.
- **The repo is public: write it that way** (atomiquest, 6 Dec). In the plan, the spec, notes and commit messages, record a decision as a short plain note in your own words ("atomiquest, 5 Dec: …"), never atomiquest's exact words, the time of a message or anything personal; never a wallet address, not even shortened; never name another hackathon entry.
- **Commit as atomiquest** (atomiquest, 3 Dec). Before the first commit in a session, run `git config user.name "atomiquest"` and `git config user.email "217944903+atomiquest@users.noreply.github.com"`, and keep the `Co-Authored-By: Claude` line in each message, so commits count on atomiquest's GitHub profile. The history was rewritten on 3 Dec 2026 to move Claude's earlier commits to this author: a clone from before then must run `git fetch origin` and `git reset --hard origin/<branch>` once (save any unpushed work first), not a plain `git pull`.
- Test in a real browser at 1440px and 390px wide, with and without reduced motion, and with zero console errors.
- **Laptop first** (atomiquest, 8 Dec): judges will mostly use a laptop, so design and polish for 1,440; on phones only check that the page works and reads well (one quick look at 390 per change, no phone-only polish or features). Phones still matter for visitors from X and phone wallets, so nothing may break there.
- **Speed** (atomiquest, 8 Dec): push each commit as soon as its own check passes; QA by the size of the change (text or layout: one look at 1,440 and 390; visual or motion: add reduced motion; frame strips, WebKit runs and GPU tests only when the change is about motion or a bug that needs them); helpers only where they're needed (the data-analyst when a figure or a claim about the data changes, the storyteller for new sentences); stills only where atomiquest must choose or a prompt asks; one full QA pass per batch. OG SHED checks the look on atomiquest's laptop after pushes.
- Judge agent: no reviews until atomiquest calls the look final, then one before the video (atomiquest, 5 Dec). Until then build first, show the result, and run a light QA per push (counts and text unchanged, zero console errors, 1,440 and 390); the full QA matrix once per batch.

## Team

The main Claude Code session is the coder. Specialists live in `.claude/agents/`:

| Agent | Use it for |
|---|---|
| `designer` | gecko illustration, motion, layout, type, the share card |
| `data-analyst` | the fetch script, survival method, bias checks, verifying every figure |
| `qa-tester` | screenshots across sizes and motion settings, console errors, accessibility |
| `judge` | independent scoring against the hackathon rules and criteria |
| `storyteller` | README copy, demo script, X thread, submission text |

Outside the repo, an illustrator in a ChatGPT project makes concept art and promo stills (brief: `docs/illustrator.md`). Its images live in `docs/research/art/` with their prompts and never replace the coded gecko.

Setup steps, kickoff prompt and the rules for working together: `docs/TEAM.md`.

## Setup for CoinGecko tools in Claude Code

`.mcp.json` adds the CoinGecko Docs MCP for this project. Optionally also run:

```bash
npx skills add coingecko/skills -g -y
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
npx skills add https://github.com/solana-foundation/solana-dev-skill   # Solana APIs and conventions (the kit recommends it)
```

`.mcp.json` also adds the Solana MCP server (Solana and Anchor docs).
