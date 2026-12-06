# Story edits for 7 Dec, part b: items 6 and 8 (storyteller)

These are for the coder to place. Nothing in `index.html` has been changed. Line numbers are from `index.html` in `.claude/worktrees/docs` (detached at origin/main `b4f101c`). Every count is a slot the code already computes. The counts in the examples are made up to show length and are **not data**. Item 1 (the README and submission openers) was edited directly.

Some names used below:

- `N` is `toks.length`, the whole wallet. A one-token form depends on `N===1`, never on the filtered `n`. The launchpad rows can still be clicked in a wallet's view (`lps` click handler, ~3325), so a bigger wallet filtered to one launchpad must keep today's wording and never say "its one token".
- "S1 to S4" are the four states of a one-token wallet:
  - **S1** still trading;
  - **S2** trading with liquidity unknown (`t.unk`, trading, not at the bar yet false);
  - **S3** dropped off;
  - **S4** not at the bar yet (`t.ny`).
- **Wallet names stay as today:**
  - the scene sentence uses `wl` ("This wallet" / "Your wallet" / "Sample wallet");
  - the card text says "This wallet's" / "My wallet's" / "A sample wallet's";
  - the posts are first person.
- **The sample wallet always has 24 to 37 tokens** (`sampleWallet()`, `n=24+(r()*14|0)`), so its one-token forms never show. They are given anyway, so every branch has words.

---

## Item 6: plain singular forms for one-token wallets

Rule used throughout: "one", not "1", wherever a sentence talks about the single token or a single tail end. Fixed phrases stay where they are used today: "Solana's long tail", "not at SHED's bar yet", "under a day old", "liquidity unknown", "has held on for". Counts keep their meaning. Only the grammar changes.

### 6.1 The scene sentence, wallet branch: closing sentence (`statText`, index.html:2763)

**Today:**

```js
`${wl}: ${yn&&n-al-yn===0?`${fmt(yn)}${yn<n?` of ${fmt(n)}`:''} not at the bar yet, none dropped off`:`${fmt(n-al-yn)} of ${fmt(n)} dropped off${nyc}`}.${best?` ${cash(best.tick)} has held on for ${ageStr(T-best.L)}.`:al?` ${fmt(al)} still trading.`:''}`
```

One token today: "This wallet: 0 of 1 dropped off. $TICK has held on for 3 days." / "This wallet: 1 of 1 dropped off." / "This wallet: 1 not at the bar yet, none dropped off."

**One-token strings (closing, `T>=DAYS&&!HOLD`):**

| State | This wallet | Your wallet | Sample wallet |
|---|---|---|---|
| S1 | `This wallet: its one token is still trading. $TICK has held on for 3 days.` | `Your wallet: its one token is still trading. $TICK has held on for 3 days.` | `Sample wallet: its one token is still trading. $TICK has held on for 3 days.` |
| S2 | `This wallet: its one token is trading, liquidity unknown. $TICK has held on for 3 days.` | `Your wallet: its one token is trading, liquidity unknown. $TICK has held on for 3 days.` | `Sample wallet: its one token is trading, liquidity unknown. $TICK has held on for 3 days.` |
| S3 | `This wallet: its one token dropped off.` | `Your wallet: its one token dropped off.` | `Sample wallet: its one token dropped off.` |
| S4 | `This wallet: its one token is not at the bar yet.` | `Your wallet: its one token is not at the bar yet.` | `Sample wallet: its one token is not at the bar yet.` |

(`$TICK` is `cash(t.tick)`; "3 days" is `ageStr(T-t.L)`.)

### 6.2 The scene sentence, wallet branch: running sentence (index.html:2764–2765)

**Today:**

```js
if(!n)return `${dstr(T)}. Waiting for the first launch.`;
return `${dstr(T)}. ${wl}: ${fmt(n)} ${tk} launched so far, ${al-lo?fmt(al-lo):'none'} still trading${lo?`, ${fmt(lo)} about to stop`:''}${nyc}.`
```

One token today: "5 Dec. This wallet: 1 token launched so far, 1 still trading." / "…, none still trading, 1 about to stop." / "…, none still trading." (after it dropped off) / "…, none still trading, 1 not at the bar yet."

**One-token strings (running, while playing or before the closing sentence).** These have no date, as in item 8's pick. With item 8's alternative B, put `${dstr(T)}. ` in front.

| State | This wallet | Your wallet | Sample wallet |
|---|---|---|---|
| Not launched yet at T | `Waiting for this wallet's one token to launch.` | `Waiting for your one token to launch.` | `Waiting for the sample wallet's one token to launch.` |
| S1, red scale | `This wallet: its one token is still trading.` | `Your wallet: its one token is still trading.` | `Sample wallet: its one token is still trading.` |
| S1, pale on the back (`loosening(0)`) | `This wallet: its one token is about to stop.` | `Your wallet: its one token is about to stop.` | `Sample wallet: its one token is about to stop.` |
| S2 | `This wallet: its one token is trading, liquidity unknown.` | `Your wallet: its one token is trading, liquidity unknown.` | `Sample wallet: its one token is trading, liquidity unknown.` |
| S3, after its drop-off | `This wallet: its one token dropped off.` | `Your wallet: its one token dropped off.` | `Sample wallet: its one token dropped off.` |
| S4 | `This wallet: its one token is not at the bar yet.` | `Your wallet: its one token is not at the bar yet.` | `Sample wallet: its one token is not at the bar yet.` |

**A sketch for 6.1 and 6.2 together.** Place it after `const wl=…` (2761) and before the existing returns. It assumes item 8's pick A (no date in the running form):

```js
if(N===1&&n===1){const t=toks[0],end=T>=DAYS&&!HOLD,on=!t.ny&&t.D>T,
  st=t.ny?'is not at the bar yet':!on?'dropped off':t.unk?'is trading, liquidity unknown':!end&&loosening(0)?'is about to stop':'is still trading';
 return `${wl}: its one token ${st}.${end&&on?` ${cash(t.tick)} has held on for ${ageStr(T-t.L)}.`:''}`}
if(N===1&&!(toks[0].L<=T))return `Waiting for ${WSAMPLE?"the sample wallet's":WOWN?'your':"this wallet's"} one token to launch.`;
```

**For the coder and the data-analyst (S2).** In the wallet branch, a token with liquidity unknown is counted in `al`, so the multi-token running sentence calls it "still trading" (2760: `if(t.D>T){al++;…}`). The Solana branch counts it apart (`au`, "liquidity unknown"), and so do the wallet card ("trading") and the legend ("Red ring: trading, liquidity unknown"). The one-token forms above say "is trading, liquidity unknown", which is the rule's meaning.

To match, the multi-token wallet sentence would count `au` apart as the Solana branch does. Its running form would then add `${au?`, ${fmt(au)} liquidity unknown`:''}` before `nyc`. That changes the label on a count, so per CLAUDE.md it needs a data-analyst look before it ships. If you'd rather not touch it now, S2 in the one-token forms can read "is still trading" like today. I don't recommend that.

### 6.3 The wallet card text, `cardTxt` (index.html:3196)

This is also the card window's screen-reader text, `#cardtxt` (3197, plus " In the picture it is <pose>.").

**Today:**

```js
`${sample?"A sample wallet's":WOWN?"My wallet's":"This wallet's"} gecko on SHED is ${art} ${name}${rare}. ${yn&&yn===n?`Its ${fmt(n)} launchpad ${n===1?'token is':'tokens are'} under a day old and not at SHED's bar yet`:`Of its ${fmt(n)} launchpad ${n===1?'token':'tokens'}, ${(n===1||yn)&&!alive.length?'none is':`${fmt(alive.length)} ${alive.length===1?'is':'are'}`} ${unk?'trading':'still trading'} and ${yn&&!dead?'none':fmt(dead)} dropped off Solana's long tail${yn?`; …`:''}`}. ${endsTxt()}`
```

One token today: "This wallet's gecko on SHED is a giant day gecko. Of its 1 launchpad token, 1 is still trading and 0 dropped off Solana's long tail. It hasn't shed a tail end yet."

**One-token strings** (`n===1` here is `toks.length`, the whole wallet). The lead stays as today: "This wallet's" / "My wallet's" / "A sample wallet's". The second sentence uses "Its" in all three, as today's "Of its …" does. The third sentence says "The gecko" because "It" would now point at the token.

- **S1, This wallet:** `This wallet's gecko on SHED is a giant day gecko. Its one launchpad token is still trading on Solana's long tail. The gecko hasn't shed a tail end yet.`
- **S1, My wallet:** `My wallet's gecko on SHED is a giant day gecko. Its one launchpad token is still trading on Solana's long tail. The gecko hasn't shed a tail end yet.`
- **S1, sample:** `A sample wallet's gecko on SHED is a giant day gecko. Its one launchpad token is still trading on Solana's long tail. The gecko hasn't shed a tail end yet.`
- **S2 (any lead):** `… Its one launchpad token is trading on Solana's long tail; its liquidity is unknown. The gecko hasn't shed a tail end yet.`
- **S3 (any lead):** `… Its one launchpad token dropped off Solana's long tail. The gecko has shed one tail end.` (or `The gecko hasn't shed a tail end yet.` if `DROPS.length` is 0)
- **S4 (any lead):** `… Its one launchpad token is under a day old and not at SHED's bar yet. The gecko hasn't shed a tail end yet.`

Sketch:

```js
const oneS=yn?"is under a day old and not at SHED's bar yet":dead?"dropped off Solana's long tail":unk?"is trading on Solana's long tail; its liquidity is unknown":"is still trading on Solana's long tail",
 e=DROPS.length,endsOne=e?`The gecko has shed ${e===1?'one tail end':`${fmt(e)} tail ends`}.`:"The gecko hasn't shed a tail end yet.";
// n===1: `${lead} gecko on SHED is ${art} ${name}${rare}. Its one launchpad token ${oneS}. ${endsOne}`
```

### 6.4 The wallet card picture, `drawWalletCard` (index.html:3185–3191)

- **Count columns (3185–3186):** "1 / launchpad token", "1 / still trading" (or "trading now"), "0 / dropped off". **Pick: keep the numerals.** They are a tally in 72 px figures, laid out the same at every count, and the column labels are already singular where they need to be. Spelling "one" in a numeral slot would look like a mistake. If atomiquest wants it gone, it's a layout question for the designer (for example, one line in place of three columns), not a wording one.
- **The line under the columns (3187).** Today: `${fmt(unk)} of those trading with liquidity unknown` / `${fmt(yn)} under a day old, not at SHED's bar yet`. One token:
  - S2: `Its one token is trading, liquidity unknown`
  - S4: `Its one token is under a day old, not at SHED's bar yet`
  - (S1 and S3 have no such line, as today.)
- **"Launched …" (3188):** already singular for one token ("Launched 3 Dec"). No change.
- **Tail ends (3191, `endsTxt()`):** today "It has shed 1 tail end." In the picture "It" is clearly the gecko named above it, so only the numeral changes: `It has shed one tail end.` (and `It hasn't shed a tail end yet.` as today). Simplest place: `endsTxt()` itself (3026), `e===1?'one tail end':`${fmt(e)} tail ends``. That also changes multi-token wallets with exactly one tail end, which reads better too.

### 6.5 The wallet posts, `walletPost()` (index.html:2962–2977)

The one-token forms already exist ("my only launchpad token"). Version 3 falls back to version 0 for one token (2968). The posts are first person, and "my only" is the plain first-person singular, so it stays. The only leftover is the numeral in `endsW` (2966, `'1 tail end'`), which starts a sentence in versions 1 and 2. Change `endsW` to `ends===1?'one tail end':`${fmt(ends)} tail ends``, and capitalise it where it starts a sentence (versions 1 and 2).

Exact one-token posts after that change (the gecko is "a giant day gecko" for the example; link and credit follow as today):

| Version | S1 still trading | S2 liquidity unknown | S3 dropped off | S4 not at the bar yet |
|---|---|---|---|---|
| 0 | `My wallet grew a giant day gecko, and it hasn't shed a tail end yet. My only launchpad token is still trading. What did yours grow?` | `… My only launchpad token is trading. What did yours grow?` | `My wallet grew a giant day gecko, and it has shed one tail end. My only launchpad token dropped off. What did yours grow?` | `… My only launchpad token is under a day old, not at SHED's bar yet. What did yours grow?` |
| 1 | falls back to 0 (none dropped off) | falls back to 0 | `My only launchpad token dropped off. It fell into the tail of a giant day gecko, grown from my wallet. One tail end has come off so far.` (or `No tail end has come off yet.`) | falls back to 0 |
| 2 | `Field note: a giant day gecko, grown from my only launchpad token. It is still trading. No tail end shed yet.` | `… It is trading. No tail end shed yet.` | `Field note: a giant day gecko, grown from my only launchpad token. It dropped off and fell into the tail. One tail end shed so far.` | `… It is under a day old, not at SHED's bar yet. No tail end shed yet.` |
| 3 | falls back to 0 | falls back to 0 | falls back to 0 | falls back to 0 |
| 4 | `My only launchpad token became a scale on a giant day gecko. It is still trading. What does yours look like?` | `… It is trading. What does yours look like?` | `My only launchpad token became a scale on a giant day gecko. It dropped off. What does yours look like?` | `… It is under a day old, not at SHED's bar yet. What does yours look like?` |

The sample wallet's post doesn't count tokens ("SHED's sample wallet is made up, and it grew …"), so it has no one-token form. "one" for "1" adds two characters. The longest post (223 of 280 in the 6 Dec QA) stays well under the limit.

### 6.6 Screen-reader text for the scene (canvas `aria-label`, index.html:2807)

**Today:**

```js
`${WSAMPLE?"This sample wallet's":WOWN?"Your wallet's":"This wallet's"} gecko, ${a} ${kind}, clinging head-up to a tree; each scale is one of ${WOWN?'your':'its'} launchpad tokens. `+s
```

**One token** (`N===1`), with the scene sentence `s` after it as today:

- This wallet: `This wallet's gecko, a giant day gecko, clinging head-up to a tree; its one scale is the wallet's one launchpad token. `
- Your wallet: `Your wallet's gecko, a giant day gecko, clinging head-up to a tree; its one scale is your one launchpad token. `
- Sample: `This sample wallet's gecko, a giant day gecko, clinging head-up to a tree; its one scale is the wallet's one launchpad token. `

### 6.7 Other one-token sites in the wallet view

- **The lede (`setLede()`, 3561).**
  - Today: "Each scale is one of this wallet's launchpad tokens. It climbs the gecko's back while the token keeps trading and falls into the tail when it stops."
  - One token: `The gecko has one scale: this wallet's one launchpad token. It climbs the gecko's back while the token keeps trading and falls into the tail when it stops.`
  - Sample, never shown: `The gecko has one scale: this sample wallet's one made-up launchpad token. It climbs …`
  - The lede says "this wallet's" for a connected wallet too, as today.
- **The status line (`wst`, 3675).**
  - Today: "Showing wallet Abcd…wxyz: 1 launchpad token found. Its gecko: …"
  - One token: `Showing wallet Abcd…wxyz: one launchpad token found. Its gecko: …` (`Your gecko: …` when connected). The rest is unchanged.
- **The list heading (`#wrh`, 3677).**
  - Today: "Your launchpad tokens" / "This wallet's launchpad tokens".
  - One token: `Your launchpad token` / `This wallet's launchpad token` / `The sample wallet's launchpad token`.
- **The "on the back" heading (`#wlh`, 3600), S4 only.**
  - Today: "On the gecko's back (1): none still trading, 1 not at SHED's bar yet".
  - One token: `On the gecko's back (1): not at SHED's bar yet`.
  - The other headings ("Still trading (1)", "Trading, liquidity unknown (1)", "Stopped trading (0)") are list counts in brackets and stay as they are.
- **Rent deposits (`#wacc`, 3608), when there is one stopped account (`one1`).**
  - Today: "Its stopped launchpad tokens occupy 1 token account, which is empty, holding [sol] SOL ([usd]) as rent deposits, which closing it would return."
  - One account, empty: `Its stopped launchpad token occupies one token account, which is empty, holding [sol] SOL (about [usd] at CoinGecko's SOL price) as a rent deposit, which closing it would return.`
  - One account, not empty: `Its stopped launchpad token occupies one token account, holding [sol] SOL (about [usd] at CoinGecko's SOL price) as a rent deposit, which closing it, once empty, would return.`
  - Connected wallet: `Your stopped launchpad token occupies …`.
  - The slots are as today (`sol`, `usd`).
- **The comparison note (`#wvs`, 3615), when `mine.length===1`.**
  - Today: "…; this wallet has 1." / "…; you have 1."
  - One token: `…; this wallet has one.` / `…; you have one.`
  - This applies to any wallet with one comparable token, which is still true wording.

---

## Item 8: the running sentence within three lines at 1,440

### What the box holds

- `.stat` is Anybody 500, `font-stretch:90%`, `clamp(22px,2.5vw,34px)`, `max-width:36ch`, `text-wrap:balance`.
- At 1,440 the type is 34 px. The side column (1fr of `.hero`'s 1fr / 1.1fr grid, after 72 px padding each side and a 56 px gap) is about 590 px wide, narrower than 36ch. So the column sets the measure: roughly 34 to 38 characters a line.
- On 5 Dec the sentence ran to four lines. With its counts, today's form is 96 characters in Last week and 107 in Last day, depending on the date and the size of N. Working budget: **about 95 characters stays within three lines.** `balance` never adds a line, it only evens them.
- **Phones have no stat form of their own.** `PHQ` (≤640 px) changes only the problem line and the pile. At 390 the box is about 350 px at 22 px, which is about the same number of characters a line as at 1,440. The same strings and budget hold there.

### Also found

The running sentence today says "launches followed so far", not "launches SHED followed so far" (2792: `${lch} ${thin?'shown':'followed'}`). "SHED followed" is only in the closing sentence (`what`, 2778), which keeps it.

### Pick A: drop the date and "launches followed"; "N so far"

The date leaves the running sentence because the readout sits right under it: `#day`, beside Play in the side column at 1,440, showing the date, and the hour in Last day. On phones it is under the scene. That saves 7 characters (Last week) to 19 (Last day, "14 Dec, 23:00 UTC. "). "N so far" keeps N and "so far". The scope stays where it is today, a launchpad's name or the wallet's, in front with a colon. Every label is unchanged.

**Templates:**

```js
// all of Solana and a launchpad filter (replaces 2791–2792)
if(!n)return 'The tail is about to grow.';
return `${filter?`${nm}: `:''}${fmt(n)} so far, ${al-lo?fmt(al-lo):'none'} still trading${lo?`, ${fmt(lo)} about to stop`:''}${au?`, ${fmt(au)} liquidity unknown`:''}${yn?`, ${fmt(yn)} not at the bar yet`:''}.`

// a wallet with more than one token (replaces 2764–2765; nyc as today)
if(!n)return 'Waiting for the first launch.';
return `${wl}: ${fmt(n)} so far, ${al-lo?fmt(al-lo):'none'} still trading${lo?`, ${fmt(lo)} about to stop`:''}${nyc}.`
```

`tk` (2761) becomes unused. `lch` and `thin` stay because `what` uses them. Sample data (not `LIVE`) takes the same form. The page labels it as sample elsewhere.

**The closing sentence (2780–2790) is unchanged:** "Last week: of N launches SHED followed, D dropped off, Y not at the bar yet; A still trading, W with warning signs."

**Example forms (made-up counts, not data):**

- All of Solana: `1,234 so far, 24 still trading, 6 about to stop, 40 not at the bar yet.` (71 characters. Today's form with these counts is 96 in Last week and 107 in Last day.)
- Launchpad filter: `Pump.fun: 345 so far, 5 still trading, 2 about to stop, 85 not at the bar yet.` (78)
- Wallet: `Your wallet: 12 so far, 3 still trading, 1 about to stop, 2 not at the bar yet.` (79)
- With liquidity unknown: `1,234 so far, 24 still trading, 16 about to stop, 1 liquidity unknown, 429 not at the bar yet.` (94)

**Worst cases with four-digit counts (made up):**

- **Four-digit total, others the size the scene shows:** `9,876 so far, 24 still trading, 16 about to stop, 12 liquidity unknown, 429 not at the bar yet.` (95 characters: three lines, at the edge.)
- **Four-digit total on the longest launchpad name, no liquidity unknown:** `Raydium LaunchLab: 1,234 so far, 9 still trading, 4 about to stop, 86 not at the bar yet.` (89: three lines.)
- **The same with a liquidity-unknown clause:** `Raydium LaunchLab: 1,234 so far, 9 still trading, 4 about to stop, 1 liquidity unknown, 86 not at the bar yet.` (110: probably four lines.)
- **Every count at four digits:** `9,876 so far, 1,234 still trading, 1,234 about to stop, 1,234 liquidity unknown, 1,234 not at the bar yet.` (106: four lines.)

No wording that keeps the four labels and every count fits the last two in three lines. Both need a liquidity-unknown clause. Since the on-chain read (4 Dec), the runs in `docs/PLAN.md` show none or one such token, so these cases are rare. They are not impossible.

**To check before shipping (light QA):** stub the two 95-ish lines above at 1,440 and at 390 and count the lines. If the first one wraps to four, atomiquest picks between a shorter launchpad name in this sentence only and accepting four lines when a liquidity-unknown token is on screen.

### Alternative B: keep the date, drop "launches followed"

Put `${dstr(T)}. ` in front of every form in pick A, and in front of the two "waiting" lines. Same examples:

- `5 Dec. 1,234 so far, 24 still trading, 6 about to stop, 40 not at the bar yet.` (78)
- `5 Dec, 14:00 UTC. 1,234 so far, 24 still trading, 6 about to stop, 40 not at the bar yet.` (89)
- `5 Dec, 14:00 UTC. 1,234 so far, 24 still trading, 16 about to stop, 1 liquidity unknown, 429 not at the bar yet.` (112: four lines.)

B fits whenever no token's liquidity is unknown. In Last day, any liquidity-unknown clause makes it four lines. **Pick: A.** Its date is one line away, in the readout.

### Docs that quote the running sentence

`docs/demo.md` shot 2.2 (line 69) quotes "[date]. [n] launches followed so far, [a] still trading, [b] about to stop." Once the coder has placed a form, it needs one line changed to match. For pick A that's "[n] so far, [a] still trading, [b] about to stop."; the date is then read from the readout under it. I didn't edit it, since I was asked to touch only the README and submission. The storyteller can do it with the next docs pass.
