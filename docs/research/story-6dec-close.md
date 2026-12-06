# The closing sentence within three lines (storyteller, 6 Dec)

For the coder to place and measure: the 6 Dec work list, item 2 (atomiquest, 6 Dec: the closing sentence within three lines at 1,440 with a launchpad lit, and at 1,920 in Last week). No change to `index.html` has been made. This is the Solana branch of `statText()` only, the part under `if(T>=DAYS&&!HOLD)`. The running sentence and the wallet branch stay as they are.

The figures are from the coder's measurements of the live page on 6 Dec. The only exceptions are the strings marked **made up, for measuring**. Character counts include spaces and the final full stop.

## What makes it long

- **A launchpad lit, Last week.** Today these run 105 to 115 characters. At 1,440 the wrap starts taking a fourth line at about 108, depending on where the breaks fall: StonkFun at 105 fits in three, Bonk.fun at 108 takes four. Two words carry no count and no label: "of", and "launches", which the lit row itself leaves out ("1,108 followed, 897 judged").
- **A launchpad lit, whole window.** The survival clause adds 30 to 33 characters, so these strings run 135 to 136. No wording holds every count, its label and the survival clause in three lines at 34 px. The clause has to move, and the next section says where.
- **All launchpads, Last week, at 1,920.** The string is 103 characters. It takes three lines at 571 px (1,440) and four at 549 px (1,920), so the column is the cause. The glued "SHED followed" (13 characters) falls at the end of line one and forces an early break. If the designer widens the column, that fixes it. Pick A also moves the glued words to the start of the sentence.

## Where the survival clause goes (both options)

The lit row in "Survival" carries the same two figures, but lighting a launchpad scrolls the scene into view and takes the row off screen. So the row doesn't count as equally visible. The clause goes on **its own line directly under the closing sentence**, above "Share this gecko", in the hero. Its words don't change:

- before week one: `{s1|None} of {n1} judged lasted a day.`
- from week one: `{s7|None} of {n7} judged lasted a week.`
- from the month: `{s7|None} of {n7} judged lasted a week, {s30|none} of {n30} a month.`

It shows in the same cases as today: the whole window with a launchpad lit (`filter&&!pl`), on live and on sample data. It is today's `sv` with the leading space removed (`sv.trim()`), computed exactly as now.

For the designer and the coder:
- Set it in the reading face at about the lede's size, so it doesn't add a fourth 34 px line.
- Add it to the canvas's aria-label after the sentence.
- Reserve its height when it can appear (`statMin`), so the controls don't jump when it arrives.

It is less prominent than the 34 px sentence, but it sits directly under it. If atomiquest wants it at the sentence's size, it is the fourth line in this one state. That state is reached only through a `?p=all` link now that Last week exists.

---

## Pick A: the launchpad first, in the row's own words

The shape is the same in every case: **head, then the total, then what became of them.**
`{head}{total}. {dd} dropped off[, {yn} not at the bar yet]; {stl}[{wt}].`

### Head

| Case | Head |
|---|---|
| All launchpads, a period | `{L}: ` ("Last day: ", "Last week: ", "Last 2 weeks: ") |
| All launchpads, whole window | none |
| A launchpad lit, a period | `{P}, {l}: ` ("Raydium LaunchLab, last week: "), where `{l}` is `PERD.lead` in lower case |
| A launchpad lit, whole window | `{P}: ` |
| The gecko card's bare form (`np`) | none; the card adds `{L}: ` itself, as today |

### Total

| Case | Total |
|---|---|
| Live, all launchpads | `SHED followed {n} launches` (1: `SHED followed 1 launch`); keep the no-break space in "SHED followed" |
| Live, a launchpad lit | `{n} followed`, as in its row |
| Thinned scene, all | `{n} launches shown` (1: `1 launch shown`) |
| Thinned scene, lit | `{n} shown`, as in its row |
| Sample data, all | `{n} tokens launched` (1: `1 token launched`) |
| Sample data, lit | `{n} launched`, as in its row |

### What became of them (unchanged words)

- `{dd} dropped off`
- `, {yn} not at the bar yet`, only when there are any. Live data only, as today.
- `; {stl}`:
  - `{tr} still trading`, or `none still trading`
  - `{tr} trading now` when any liquidity is unknown
- `{wt}`, only when trading tokens show warning signs:
  - `, {wa} with warning signs`
  - `, all with warning signs` when every trading token shows them
  - `, with warning signs` when exactly one token is trading

The no-break spaces stay as today: with the warning clause, each count is glued to its label.

### Code sketch (the coder places it)

```js
const hd=pl?(np?'':filter?`${nm}, ${PERD.lead.toLowerCase()}: `:`${PERD.lead}: `):filter?`${nm}: `:'';
const tot=LIVE?(filter?`${fmt(n)} ${thin?'shown':'followed'}`:thin?`${fmt(n)} ${lch} shown`:`SHED followed ${fmt(n)} ${lch}`)
 :(filter?`${fmt(n)} launched`:`${fmt(n)} ${n===1?'token':'tokens'} launched`);
return `${hd}${tot}. ${fmt(dd)}${dro}${LIVE?nyc:''}; ${stl}${wt}.`;   // sv goes to the line under it, as sv.trim()
```

This one return replaces the three returns. `what` is no longer used. The card's `bare.replace(/^of /,'Of ')` becomes a no-op and can stay.

### The measured strings, rewritten

| Case | Today | Pick A | Chars, today → A |
|---|---|---|---|
| Lit, Last week | Last week on Raydium LaunchLab: of 894 launches followed, 789 dropped off, 104 not at the bar yet; 1 still trading. | Raydium LaunchLab, last week: 894 followed. 789 dropped off, 104 not at the bar yet; 1 still trading. | 115 → 101 |
| Lit, Last week | Last week on Bonk.fun: of 364 launches followed, 352 dropped off, 12 not at the bar yet; none still trading. | Bonk.fun, last week: 364 followed. 352 dropped off, 12 not at the bar yet; none still trading. | 108 → 94 |
| Lit, Last week | Last week on Pump.fun: of 1,006 launches followed, 882 dropped off, 124 not at the bar yet; none still trading. | Pump.fun, last week: 1,006 followed. 882 dropped off, 124 not at the bar yet; none still trading. | 111 → 97 |
| Lit, Last week | Last week on Meteora DBC: of 1,005 launches followed, 944 dropped off, 61 not at the bar yet; none still trading. | Meteora DBC, last week: 1,005 followed. 944 dropped off, 61 not at the bar yet; none still trading. | 113 → 99 |
| Lit, Last day | Last day on Raydium LaunchLab: of 121 launches followed, 16 dropped off, 104 not at the bar yet; 1 still trading. | Raydium LaunchLab, last day: 121 followed. 16 dropped off, 104 not at the bar yet; 1 still trading. | 113 → 99 |
| Lit, whole window | Meteora DBC: of 1,240 launches followed, 1,179 dropped off, 61 not at the bar yet; none still trading. None of 968 judged lasted a day. | Meteora DBC: 1,240 followed. 1,179 dropped off, 61 not at the bar yet; none still trading.<br>Line under it: None of 968 judged lasted a day. | 135 → 90 + 32 |
| All, Last week | Last week: of 4,079 launches SHED followed, 3,660 dropped off, 414 not at the bar yet; 5 still trading. | Last week: SHED followed 4,079 launches. 3,660 dropped off, 414 not at the bar yet; 5 still trading. | 103 → 100 |
| All, Last day | Last day: of 548 launches SHED followed, 133 dropped off, 414 not at the bar yet; 1 still trading. | Last day: SHED followed 548 launches. 133 dropped off, 414 not at the bar yet; 1 still trading. | 98 → 95 |
| All, whole window | Of 5,008 launches SHED followed, 4,588 dropped off, 414 not at the bar yet; 6 still trading. | SHED followed 5,008 launches. 4,588 dropped off, 414 not at the bar yet; 6 still trading. | 92 → 89 |

**The longest real string, rewritten.** Today it is 136 characters on four lines:

> Raydium LaunchLab: of 1,108 launches followed, 1,002 dropped off, 104 not at the bar yet; 2 still trading. 3 of 897 judged lasted a day.

Pick A gives a 94-character sentence, plus a 29-character line under it:

> Raydium LaunchLab: 1,108 followed. 1,002 dropped off, 104 not at the bar yet; 2 still trading.
> *(line under it)* 3 of 897 judged lasted a day.

**The longest case, with warning signs.** None of the measured strings has a warning clause today. The counts below are **made up, for measuring**, and chosen so they add up.

- Lit, with a period: 129 characters.
  > Raydium LaunchLab, last week: 2,108 followed. 1,977 dropped off, 104 not at the bar yet; 27 still trading, 10 with warning signs.
- Lit, whole window: 118 characters, plus the survival line.
  > Raydium LaunchLab: 2,108 followed. 1,977 dropped off, 104 not at the bar yet; 27 still trading, 10 with warning signs.

Both will take four lines. With every count and label kept in the sentence, three lines can't hold the warning clause on a long launchpad name. The question for atomiquest at the end covers this case.

**Last 2 weeks** (offered from about 10 Dec): the lit head "Raydium LaunchLab, last 2 weeks: " is 3 characters longer than "last week". Please measure it with a stub before then.

---

## Fallback B: the smallest change

- **All launchpads: no change** from today. The designer widens the 1,920 column to at least 571 px; at that width the Last week string measured three lines at 1,440.
- **A launchpad lit: the head is just the launchpad, in every period.** "of" goes, and "launches" stays:
  `{P}: {n} launches followed, {dd} dropped off[, {yn} not at the bar yet]; {stl}[{wt}].`
  - Thinned scene: `launches shown`.
  - Sample data: `{P}: {n} launched, {dd} dropped off; {stl}[{wt}].`
- **The survival clause** goes to the line under the sentence, as in A.

Code: `lead=filter?`${nm}: `:pl?(np?'':`${PERD.lead}: `):''`. The lit return drops `of`. Put the period into the canvas's aria-label for screen readers, for example "Raydium LaunchLab, in the last week: …" from `PERD.ph`.

| Case | Fallback B | Chars |
|---|---|---|
| Lit, Last week | Raydium LaunchLab: 894 launches followed, 789 dropped off, 104 not at the bar yet; 1 still trading. | 99 |
| Lit, Last week | Meteora DBC: 1,005 launches followed, 944 dropped off, 61 not at the bar yet; none still trading. | 97 |
| Lit, whole window (the longest real string) | Raydium LaunchLab: 1,108 launches followed, 1,002 dropped off, 104 not at the bar yet; 2 still trading.<br>Line under it: 3 of 897 judged lasted a day. | 103 + 29 |
| Made up, for measuring: warning signs | Raydium LaunchLab: 2,108 launches followed, 1,977 dropped off, 104 not at the bar yet; 27 still trading, 10 with warning signs. | 127 |

**What B costs:** the lit sentence no longer names the period, so Last week and the whole window read alike. The pressed period button right under it names the period, the same way the readout now carries the date for the running sentence. This needs the data-analyst's OK, because a period's count was to say which period it is (3 Dec).

---

## Why A over B

- A keeps the period in the sentence, which is the data-analyst's rule.
- A fixes the 1,920 case in the wording as well as through the column.
- A has one shape for every case.

Its cost is "894 followed" without the noun. The lit row uses exactly those words, and the launchpad's name stands just before them. But atomiquest asked on 6 Dec for "launches" back where a count had no noun, so this is the point to check. If it reads as clipped, take B.

## Also changes with A

- **The gecko card** (bare form plus "Last week: "): 3 characters shorter. The designer should re-check its 28/26/24 px step-down.
- **"Share this gecko" post:** live posts get 3 characters shorter. Sample-data posts in a period get up to 4 longer ("tokens launched").
- **`docs/demo.md`**, lines 87 and 202, quote today's form. Once A is placed they become "Last week: SHED followed Y launches. X dropped off, V not at the bar yet; Z still trading." I'll update them then.

## Open questions

1. **For atomiquest: the warning clause.** On 4 Dec the answer was to keep "trading now" and its warning count in the sentence. With a long launchpad name and four-digit counts, that takes four lines in both A and B.
   - Either accept a fourth line only while warning signs show. No trading token shows them in today's measurements.
   - Or move the count to the line under the sentence, as "{wa} of the {tr} with warning signs.", and keep "{tr} trading now" in the sentence. The made-up worst case with a period is then 106 characters.
   - The legend's "Dark edge" line already gives the same count.
2. **For the data-analyst:** A's "{n} followed" for a lit launchpad, and B's dropped period word. Confirm whichever is placed.
3. **For the coder:** the line under the sentence appears only in the whole window with a launchpad lit. Make sure it never shows the survival clause in a period. Today `pl` already keeps `sv` empty there.
