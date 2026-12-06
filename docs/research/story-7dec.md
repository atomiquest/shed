# Story edits for 7 Dec: items 4 and 5 (storyteller)

For the designer and coder to place. No change to `index.html` has been made. Every figure below is a named slot from the code. Variable names are as they are in `index.html` on this branch (origin/main plus the "not at the bar yet" commit). Already done in other files: `docs/demo.md` (the hook, shot 4.5, the figures table) and `docs/x-post.md` (new, a draft thread).

---

## Item 4 (judge fix 2): lead with SHED's two original facts

The two facts, in the words used across the page, demo and post:

- **(a) The lists forget the dead.** CoinGecko's lists of new launches drop dead pools after about a week, and a launch that died can't be found in them afterwards, so survival counted from them later looks better than it is. SHED follows launches from their first days.
  - Sources: the dead-pool test (`data/deadpool-test.json`, 2 Dec); `docs/METHOD.md`, "Following launches from birth"; the "Fair survival" rule in CLAUDE.md.
  - On the page today: the "Which launches" fold (`#how1`, built in `howNote()`).
- **(b) Volume alone counts more launches as lasting a day than their pools do.** Of [J] launches picked at random, [N] lasted a day by trading alone; read on Solana at the 24-hour mark, [M] still held $5,000 in their pools.
  - On the page today: the 24-hour finding `#f5` (`markSay(m)`, from `dayMark()`).
  - The slots:
    - **[N]** is `dayMark().N`.
    - **[M]** is `dayMark().b.passed`, that is `rule_check.day_mark.rt.all.passed`.
    - **[J]** is `dayMark().b.judged`.
    - **$5,000** is `snap.rules.alive_reserve_usd` (`dayMark().bar`).

**On [M]: "passed", not "lasted".** `b.lasted` also counts the launches that couldn't be checked, or are waiting to be read, as lasting. On today's snapshot it is 12 against `b.passed` 10: 2 are "unknown". So words of the form "with the liquidity test, [M] lasted a day" need `b.lasted`, with the low end `b.lasted_if_unknown_failed` beside it. Words of the form "[M] still held $5,000 in their pools at the 24-hour mark" need `b.passed`. Everything I wrote uses the second form and `b.passed`, as the finding's own sentence does. The judge's "77 against 12" last night was probably `N` against `b.lasted`. Worth a look by the data-analyst before anyone quotes "12" again.

### 3. The one line on the first screen

**Place: the problem line, `#prob`, set in `setLede()` from `PROB` and `PROB_PH`.** It already holds two sentences in two inline-block spans, on one line at desktop and two on phones. It is hidden in a wallet's view. Its code comment says "No figures in it", and that stays true. Replacing its words changes no block and no layout, if the new line stays about as wide as the old one.

**Exact words:**

```js
const PROB='Listings forget the dead after about a week. Not here.',
      PROB_PH='Listings forget the dead. Not here.';
```

- **Width.** Desktop is 54 characters against today's 50. The side column at 1,440 holds about 56 at 21 px Anybody (90% width), so it should still be one line. **Designer: check at 1,440 and 1,280.** If it wraps, the spans break between the two sentences, as they're built to; or use the shorter `'Lists forget the dead after about a week. Not here.'` (51). On phones, the two spans are 25 and 9 characters, against today's 18 and 18 (two lines either way).
- **"About a week".** It is the wording the "Which launches" fold already prints ("CoinGecko's listings start dropping dead pools after about a week"), not a data figure. No snapshot field holds the dead-pool cutoff. `FS.backfill_days` is SHED's own backfill limit, not the measurement, so don't use it here.
- **"Not here."** It is true of the scene in every period: dead launches stay in the tail and the pile. The line is hidden in a wallet's view, where it would read oddly.
- **"Listings", not "CoinGecko's listings".** The full name doesn't fit one line, and the first fold the visitor opens names CoinGecko. If the designer can give it two lines at desktop: `"CoinGecko's lists forget the dead after about a week. Not here."` is the most precise form.
- **Not picked: keeping the old first sentence,** "Trending pages show the winners. Listings forget the dead." It drops the week and doesn't say what SHED does about it.

**Fact (b) needs no new line: the gecko card already carries it.** `drawGeckoCard()` draws `Since ${dayOf(snap.window_start)}: ${fmt(dm.N)} kept trading a day, ${fmt(dm.b.passed)} held ${dm.bar} at 24 hours.`, and the card's screen-reader text adds `markSay(dm)`.

- **When it hides.** The card shows the line only when it fits (`dmOn`: `y+30+octH<=530`). A "liquidity unknown" line, or a two-line subtitle, hides it. The designer may want to know how often that happens on the day. I propose no layout change.
- **Not in the card's post either.** Adding it there would push the post past 280 at today's widths. Measured roughly: the post today is about 245 with link and credit, and the shortest form of (b) adds about 60. It would also mix the period's count ("Last week") with a count since 1 Dec in one post.

### 4. The wallet's practical takeaway

**Already on the page, as a fact:** `#wacc` in `wFacts()` reads:

> `${WOWN?'Your':'Its'} stopped launchpad tokens occupy ${fmt(a.stopped_count)} token accounts[, ${fmt(a.stopped_empty)} of them empty,] holding ${sol} SOL (about $… at CoinGecko's SOL price) as rent deposits, which closing the accounts would return.`

So the wallet facts need no new line.

**Added to the demo only** (shot 4.5 and the clean voice-over), with [n] and [X] read off that line:

> Your stopped tokens' [n] token accounts hold [X] SOL in rent deposits; closing an empty account returns its deposit.

**One accuracy point for the data-analyst, not changed: "which closing the accounts would return".** A token account can only be closed once it holds no tokens. For an account that still holds the dead token, the tokens must be burned or sent first. On Token-2022, withheld transfer fees must also be cleared first. The page counts the empty ones (`a.stopped_empty`). A possible wording, if the data-analyst agrees: `…as rent deposits; closing an account once it is empty returns its deposit.` Still a fact, not advice.

---

## Item 5 (judge fix 4): each finding's note in one plain line

Each note below is the new template, then what the cut removes and where in How we count it goes. "Already there" means the fold prints the same count today, under the same conditions or wider ones, so nothing is lost.

### `#f1n`, all of Pump.fun (`censusLine(c)`)

**Today:**

> `Counted at ${hm(at)} UTC; ${h.k} of the ${h.m} were more than a week old. Not a survival rate: launches counted on Solana, survivors of every age in CoinGecko's lists.`

When `h.m` is 0 it is just `Counted at … UTC.` plus that last sentence.

**New, one line, the same in both cases:**

```js
['Not a survival rate: launches counted on Solana, survivors of every age in CoinGecko\'s lists.']
```

**Removed, and where it goes:**

- **`Counted at ${hm(at)} UTC`.** Already there: `#howct` says "judged by the time the run ended, `${when(at)}`". The finding's sentence also keeps `On ${day(at)}`.
- **`${h.k} of the ${h.m} were more than a week old`.** Not in the fold yet: `#howct` defines "more than a week old" but never gives the count. Add this to `#howct` just before ` "More than a week old" means …`:

  ```js
  ${h.m?` Of the ${fmt(h.m)}, ${h.k?fmt(h.k):'none'} ${h.k===1?'was':'were'} more than a week old.`:''}
  ```

### `#f2n`, day one launchpad by launchpad (`findings()`, block 2)

**Today:**

> `tabLink("Across ${wd(R2.length)} launchpads, with ${min j} to ${max j} launches judged on each.[ At these sample sizes, no launchpad's launches clearly last longer than another's.]")`

**New, one line, until item 6 replaces it:**

```js
tabLink(`Across ${wd(R2.length)} launchpads${ROWSPLIT[0]===false&&ROWSPLIT.some(v=>v!==false)?"; at these sample sizes, none clearly lasts longer than another":''}.`,false)
```

**Removed, and where it goes:**

- **"with `${fmt(Math.min(...j))}` to `${fmt(Math.max(...j))}` launches judged on each".** Each row shows its own "N followed, M judged", but the fold doesn't say which rows the finding takes or that it uses a row's low end. Add this to `#how4`, the "Survival by launchpad" fold:

  ```js
  ${R2.length>=2?` The second finding in "What SHED found" takes its range from the ${wd(R2.length)} launchpads with at least ${fmt(WEEK_MIN)} launches judged, ${fmt(Math.min(...j))} to ${fmt(Math.max(...j))} on each, using a row's low end where it gives a range.`:''}
  ```

  `R2`, `j` and `wd` live inside `findings()`, which runs after `howNote()`. Either lift `R2` and `j` to where both can read them, or set this sentence from `findings()`.
- **The "no clearly longer" sentence.** Kept in the new line, shortened, under the same condition. Under the rows, `#povl` says it in full.

**Item 6's line for `#f2`.** The proposed line:

> "On four launchpads, X% to Y% of them never had a day with $5,000 traded (A to B judged on each); on Meteora DBC, Z% of C."

It reads well under the headline: the headline says how few were still trading a day later, and this says why. I'd change four things:

1. **"of them".** Its antecedent is unclear after "On four launchpads". Say "of the launches judged".
2. **The parentheses "(A to B judged on each)" and "of C".** They bring back the nested counts item 5 removes. They go to `#how4`, in the sentence above, or in one like it for this line's own set.
3. **"four" and "Meteora DBC" must be computed, not typed.** Today they describe the data. If the data changes, a typed name becomes a false claim. The code needs a rule for when one launchpad is named apart, for example when its share lies outside every other row's 95% range, with the data-analyst's say on the rule. When none stands apart, the line gives one range over all.
4. **The denominator.** It should be the same launches the headline counts: each row's judged launches, a day old and picked at random times, as in `R2`. "Never" is then as of the snapshot, for launches at least a day old, and none under a day old is called "never" (judge fix 3).

**Suggested template:**

```js
tabLink(`On ${wd(R.length)} launchpads, ${pc1(lo)}% to ${pc1(hi)}% of the launches judged ${neverTxt()}${apart?`; on ${apart.l.name}, ${pc1(apart.v)}%`:''}.`,false)
```

- `R`: the rows not named apart.
- `lo` and `hi`: their lowest and highest shares of launches whose `cause===NYC`, among the launches judged.
- `apart`: the row named apart, or null.
- `neverTxt()`: gives "never had a day with $5,000 traded", the dollar figure from `snap.rules.volume_24h_usd`.

### `#f3n`, the looser rule (`findings()`, block 3)

**Today:**

> `Looser: $${r.liquidity_usd} of liquidity and $${r.volume_24h_usd} traded in a day, as CoinGecko reports them. SHED's: $${b.liquidity_usd} of each, with liquidity read on Solana.[ ${k} more couldn't be judged both ways and are in neither count.]`

**New, one line:**

```js
[`Looser: $${fmt(r.liquidity_usd)} of liquidity and $${fmt(r.volume_24h_usd)} traded, as CoinGecko reports them; SHED's: ${same?`$${fmt(b.liquidity_usd)} of each`:`$${fmt(b.liquidity_usd)} of liquidity and $${fmt(b.volume_24h_usd)} traded`}, liquidity read on Solana.`]
```

**Removed, and where it goes:**

- **"in a day".** Already there: `#howlt` says "$… traded in a day".
- **`${k} more couldn't be judged both ways and are in neither count`.** Already there: `#howlt` gives the same `k`, with its reasons ("… could not be judged both ways (…) and are in neither count"), under the same condition.

Nothing to add.

### `#f5n`, liquidity at the 24-hour mark (`findings()`, block 5)

**Today, about 60 words:**

> `${b.failed} held less at the mark[, and ${early} were read under ${bar} earlier in their first day][; ${b.unknown} couldn't be checked][; ${b.pending} wait to be read]. By trading alone ${N} of the ${b.judged} would count as lasting a day; with the test, ${b.lasted}[ (${lf} if those not checked failed)]. Launches picked at a random time in their hour; pools read on Solana by SHED. <a href="#howk">Liquidity at the 24-hour mark</a> in How we count.`

**New, one line:**

```js
[`${fmt(b.judged)} launches judged, picked at a random time in their hour; pools read on Solana by SHED. `,a,' in How we count.']
```

`a` is the existing link, "Liquidity at the 24-hour mark". [J] stays on the page here, which the hook and the X post read.

**Removed, and where it goes:** all of it is already in `#howkt`, built by `markLine(1)` and `howMark()`. Nothing to add.

- **`${b.failed} held less at the mark`.** `markLine`: "… have been tested: `${passed}` passed, `${failed}` failed …".
- **`${early} were read under ${bar} earlier in their first day`.** `markLine`'s early branch: "Of the `${dm.N}` day-one launches that kept trading for a day by trading alone, `${early}` were read under `${bar}` earlier in their first day".
- **`${b.unknown} couldn't be checked`.** `markLine`: "`${unknown}` could not be checked".
- **`${b.pending} wait to be read`.** `markLine`: "`${pending}` wait for a later refresh".
- **"By trading alone `${N}` of the `${b.judged}`".** `${N}` is in `markLine`: in its lead when `early` > 0, and as `b.trading` (the same number) when it is 0. `${b.judged}` stays in the new note.
- **"with the test, `${b.lasted}` (`${lf}` if those not checked failed)".** `howMark()` says "Counting those … as failed instead, `${lf}` of the `${judged}` day-one launches judged lasted a day, not `${lasted}`" whenever any are unknown or waiting. When none are, `b.lasted` equals `b.passed`, the headline's count.

### `#f4n`, October's week (`findings()`, block 4)

**Today:**

> `tabLink("[CoinGecko couldn't find ${r.unfound} of them; they count as dropped off here. ]A day later ${k1} were still trading, a week later ${k7}. Launches listed from Solana, judged [by trading alone ]with CoinGecko data on ${dayOf(SS30.generated_at)}.")`

**New, one line:**

```js
tabLink(`A day later ${fmt(k('1'))} ${vb(k('1'))} still trading, a week later ${fmt(k('7'))}${MKR?', judged by trading alone':''}.`,true)
```

"By trading alone" stays: it is what keeps October from being read against the 24-hour finding next to it.

**Removed, and where it goes:**

- **"Launches listed from Solana".** Already there: `#howmt` says "The launches were listed from Solana's own creation transactions …".
- **"with CoinGecko data on `${dayOf(SS30.generated_at)}`".** Not in the fold yet; the date is only on the October tab, in `#mtext`. In `#howmt`, change ``` ` (or its pool's candles). A launch lasted` ``` to:

  ```js
  ` (or its pool's candles) on ${dayOf(SS30.generated_at)}. A launch lasted`
  ```

- **"CoinGecko couldn't find `${r.unfound}` of them; they count as dropped off here".** On the October tab's `#mnote` today, but not in How we count. Add to `#howmt`, after "… so times are good to about 4 hours). ", where `const pf=L['pump-fun']`:

  ```js
  ${pf&&pf.unfound?`CoinGecko couldn't find ${fmt(pf.unfound)} of the Pump.fun launches; "What SHED found" counts them as dropped off, and the same launches lasted either way. `:''}
  ```

  "The same launches lasted either way" is what the finding's guard checks (`A(a).k===g(a).k`), so it is always true when the finding shows. In today's file `unfound` is 0, so the sentence doesn't show.

### The labels line, `#flab`, and "Whose labels"

When item 6's line is on the page, `#flab` names its label:

```js
$('#flab').textContent=`${f2never?`"Still trading", "dropped off" and "${neverTxt()}"`:'"Still trading" and "dropped off"'} are SHED's labels from CoinGecko data${LIVE&&snap.rules&&snap.rules.liquidity_onchain_scope==='volume_24h_usd'?" and SHED's reads of pools on Solana":''}, not CoinGecko fields.`;
```

`f2never` is true when `#f2n` shows item 6's line.

**Found on the way: "Whose labels" (`#hw-labels`) doesn't list "never had a day with $5,000 traded".** The token cards, the tooltip and the posts have used that label since 3 Dec. Proposed: in its list, after `"dropped off", `, add `"<span id="nvlab">never really traded</span>", `, and at load:

```js
$('#nvlab').textContent=neverTxt();
```

The fallback text is `neverTxt()`'s own fallback, so no figure is typed into the HTML.

---

## For the data-analyst to confirm before anything ships

1. **[M] means `b.passed` in every sentence written here,** never `b.lasted` (see item 4). Does "77 against 12" in the judge's note mean `N` against `b.lasted`?
2. **"SHED follows launches from their first days".** Backfilled launches were picked up when under 7 days old, so "from birth" is true only of `f: 1`. I used "from their first days", as the demo's shot 3.4 already does.
3. **"which closing the accounts would return" on `#wacc`** holds only for empty accounts (see item 4.4).
4. **The optional post in `docs/x-post.md`** uses the dated figures in `docs/METHOD.md` (2 Dec 14:36 UTC snapshot: 1 of 477 at 1 to 6 days old, 419 of 1,682 at 14 to 60 days). They are not on the page or in the snapshot. Confirm them or leave the post out.
5. **Item 6's grouping rule:** which launchpad, if any, is named apart, computed.
