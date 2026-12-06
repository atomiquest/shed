# Token cards: the line set (storyteller, 6 Dec)

For the designer to fit and the coder to build: design edit 47 (atomiquest, 6 Dec: a token card carried too many words, said "Solana" four times, explained a launchpad's fee, and printed a failed liquidity test beside "Still trading"). It also applies to the cards edit 49 redraws. `index.html` is unchanged. The data-analyst checks the flags at the end before anything is built.

Every slot below is a value the code already computes. The template names the variable or function, and no figure is typed. The words are in sentence case, with no full stop at the end of a line on the picture. The only figures in this note come from today's live card (the 6 Dec 14:36 UTC snapshot) or from `data/snapshot.json`. Each one says where it comes from.

## The picture, top to bottom

| # | Line | Shows when | Template |
|---|---|---|---|
| 1 | Ticker | always | `cash(t.tick)` (unchanged) |
| 2 | Name, copycat note | always; the note only when `nk>1` | `${name}` + `` ` · one of ${fmt(nk)} ${scope}` `` (see "Copycat note") |
| 3 | Launch | always | `` `Launched on ${t.lp.name}, ${dstr(t.L)}` `` (unchanged words) |
| 4 | Status | always | see "Status line" |
| 5 | Last 24 hours, or liquidity | see each state | see "Trading and liquidity line" |
| 6 | Warning signs | only when a sign is met (`sl.length`) | `Warning signs: ` + today's short forms, 1 or 2 rows |
| 7 | Chart label | always, under the chart, left | see "Chart label"; the date at the right is unchanged |
| 8 | Footer | always | GeckoTerminal lockup at the left (not on sample cards), the label line at the right |

**Off the picture:** the "Peak … volume" line (now in the chart label), the launchpad fee row ("On Solana: …"), the "failed its … liquidity test" clause, the "Not measured: holder count…" row, and the separate liquidity line (now in line 5).

**The launch date and launchpad stay on line 3, the first fact under the name.** It's where the field note starts: where and when the token hatched. The status line's "after 5 hours" counts from it. `dstr` adds the hour when the window is a day or less (Last day), as it does now.

**"Solana" appears once on the picture,** in the footer. The only exception is a snapshot or wallet reply without on-chain scope (`!lqAll()`). That footer has no "Solana", so a chain-read liquidity figure says "on Solana" itself. Either way the word appears once.

Today's live $MINT card, before and after (every figure as on the page at 14:36 UTC):

```
before                                                         after
$MINT                                                          $MINT
Mint Desk · one of 2 launches called MINT that SHED follows    Mint Desk · one of 2 launches SHED follows with this ticker
Launched on Raydium LaunchLab, 6 Dec, 09:09 UTC                Launched on Raydium LaunchLab, 6 Dec, 09:09 UTC
Peak 4-hour volume $100.4K                                     Still trading after 5 hours
Still trading after 5 hours.                                   Last 24 hours: $160.2K traded, $18.0K liquidity (SHED's read)
Last 24 hours: $160.2K traded in its pools on Solana           [chart]
$18.0K liquidity, read on Solana by SHED                       4-hour volume, peak $100.4K            6 Dec, 14:36 UTC
[chart]                                                        SHED's labels, from CoinGecko data and reads on Solana, as of 6 Dec, 14:36 UTC
4-hour trading volume, launch to now     6 Dec, 14:36 UTC
Labels are SHED's, from CoinGecko data and SHED's reads on Solana, as of 6 Dec, 14:36 UTC
```

There are five text lines above the chart instead of seven, and "Solana" appears once instead of three times. The StonkFun card atomiquest flagged also loses its fee row and its "failed" clause, so it drops from four "Solana"s to one.

## Shared pieces

### Liquidity source mark (`src`)

The card always says whose liquidity figure it shows, in a short mark and without a second "Solana":

```
src = t.lq==='chain' ? (lqAll() ? "(SHED's read)" : "(SHED's read on Solana)")
    : t.lq==='pool'  ? "(CoinGecko, main pool)"
    : ''                                   // sample data (lq is null): no mark
```

"SHED's read" pairs with the footer's "reads on Solana". "CoinGecko, main pool" is the rule's other source. Under `lqAll()`, every token at the trading bar is read on Solana, so a card still trading nearly always shows "(SHED's read)". "(CoinGecko, main pool)" shows on a card not at the bar yet, or on a snapshot without the on-chain scope. If line 5 shrinks below about 22 px at 640 px wide, the designer can use "(SHED)" and "(CoinGecko)" instead.

### Copycat note (`scope`)

The count is `tickCount(t.tick)`: launches in the data shown that **share the ticker**, ignoring case. That's why the note says "ticker", not "name" (flag 1).

| Where | `scope` |
|---|---|
| all of Solana, live (`LIVE`, not thinned) | `launches SHED follows with this ticker` |
| a thinned scene (`SAMPLED>N0`) | `launches shown with this ticker` |
| a wallet (`MODE==='wallet'`, not sample) | `tokens in this wallet with this ticker` |
| the sample wallet (`WSAMPLE`) | `tokens in this sample wallet with this ticker` |
| design preview (`!LIVE`) | `tokens in this sample with this ticker` |

It stays on the name line after " · ", in lower case, and today's ellipsis on long names still applies. If the designer gives it its own line, it starts with a capital: "One of 2 launches SHED follows with this ticker".

### Footer

```
isSample() ? "Sample data, not real figures. SHED's labels"
           : `SHED's labels, ${lqAll() ? 'from CoinGecko data and reads on Solana' : 'from CoinGecko data'}, as of ${MODE==='wallet' ? wAsOf() : asOf}`
```

This replaces `` `Labels are SHED's, ${lblFrom()} …` `` on the token card only. `lblFrom()` also feeds the wallet card and the gecko card, so the card needs its own phrase, or all three change together (question for atomiquest, below).

## Status line (line 4)

In this order, with `a`, `dd` and `ny` as `drawCard` sets them. `lc(s)` lower-cases the first letter.

| Case | Template | Reads |
|---|---|---|
| not at the bar yet (`ny`) | `` `Not at the bar yet, ${nyAge(a)} old` `` | Not at the bar yet, 5 hours old |
| dropped off, never traded (`dd&&NEVER(t)`) | `` `Dropped off: ${neverTxt()}` `` | Dropped off: never had a day with $5,000 traded |
| wallet, liquidity only (`dd&&t.ck!=null`) | `` ckTxt(t.cause,t.ck,dms) `` (form 0, item 2's words, unchanged) | Under $5,000 of liquidity when SHED checked, 6 Dec |
| dropped off at a mark, on liquidity (today's test: `/^by /` on `offAfter(t)` and a cause `Pools under $… at …`) | `` `Dropped off ${offAfter(t)}: ${lc(t.cause.replace(/ at .*$/,''))}` `` | Dropped off by its 24-hour mark: pools under $5,000 |
| dropped off, other | `` `Dropped off ${t.age<1/24?'within its first hour':offAfter(t)}: ${lc(t.cause)}` `` | Dropped off after 3 hours: trading dried up |
| trading, liquidity unknown (`t.unk`) | `` `Trading after ${ageStr(a)}, liquidity unknown` `` | Trading after 2 days, liquidity unknown |
| still trading | `` `Still trading after ${ageStr(a)}` `` | Still trading after 5 hours |

- The drop-off and its cause share one line now ("after 3 hours: trading dried up"), where today they are two sentences. The cause is the snapshot's `c`, for example "Trading dried up", "Stalled on the bonding curve", "Price fell over 95%", "Pools under $5,000 of liquidity" or "Main pool under $5,000 of liquidity". For a main pool it reads "…: main pool under $5,000 of liquidity".
- `t.age<1/24` uses the post's "within its first hour" (today `tokenLine` does this but the card doesn't). `ageStr` never shows less than "1 hour", so a token gone in 20 minutes reads "after 1 hour" today.
- A token still trading that failed a mark (`failN(t)`) gets the plain line, "Still trading after 6 days", with nothing after it. So does a token whose liquidity is unknown: "Trading after 6 days, liquidity unknown".
- "Not at the bar yet" is the card's wording. The post keeps "SHED's bar" and the bar's two figures, because the post travels without the footer.

## Trading and liquidity line (line 5)

```
liq = t.unk ? '' : `, ${money(t.reserve)} liquidity${src ? ' ' + src : ''}`

!dd && t.v24!=null            → `Last 24 hours: ${money(t.v24)} traded${liq}`
!dd && t.v24==null && !t.unk  → `Liquidity now: ${money(t.reserve)}${src ? ' ' + src : ''}`
!dd && t.v24==null && t.unk   → no line (the status says liquidity unknown)
dd && t.lq==='chain' && !NEVER(t)
                              → `${money(t.reserve)} liquidity ${lqAll() ? "(SHED's read" : "(SHED's read on Solana"}${t.lqm ? `, ${dayOf(t.lqm)}` : ''})`
dd, otherwise                 → no line
```

This replaces `vs`, `now`, `l4` and `l5`. "In its pools on Solana" goes from the picture and the card's text keeps it (flag 2). When liquidity is unknown, line 5 carries no liquidity, so "liquidity unknown" isn't said twice. When a dropped-off token's liquidity was read earlier (`t.lqm`), its date goes in the mark: "$3.1K liquidity (SHED's read, 5 Dec)". Without one, the read is the footer's time.

## Chart label (line 7)

```
res  = MODE==='wallet' ? 'Daily' : '4-hour'
miss = (today's test) t.unk && t.v24>0 && pts.slice(-6).reduce((a,v)=>a+v,0) < t.v24/2
peak = t.peak || pk

t.series, miss              → `${res} candles miss most of its trading`
t.series, peak > 0          → `${res} volume${MODE==='wallet' && t.series.length>=48 ? ', last 48 days' : ''}, peak ${money(peak)}`
t.series, peak 0            → `${res} volume`
design preview (no series)  → `Liquidity, peak ${money(pk)} on day ${Math.floor(pa)+1}`
```

The right-hand date stays as it is: `ck ? dms(t.ck) : dstr(end)`. "Launch to now", "to drop-off" and "to when SHED checked" leave the label, because the status line already says which. The wallet's last-48-days peak and the 4-hour bucket both need a data-analyst check first (flags 3 and 4).

## Every state

`[ ]` marks optional parts. Line 6 (warning signs) shows only on a token trading now on all of Solana. Wallet cards never show signs, as today.

### Still trading
```
$TICK
Name[ · one of N launches SHED follows with this ticker]
Launched on {t.lp.name}, {dstr(t.L)}
Still trading after {ageStr(a)}
Last 24 hours: {money(t.v24)} traded, {money(t.reserve)} liquidity (SHED's read)
[Warning signs: …]
4-hour volume, peak {money(t.peak||pk)}                     {dstr(end)}
[lockup]                    SHED's labels, from CoinGecko data and reads on Solana, as of {asOf}
```
A token still trading that failed its 24-hour or 7-day mark gets exactly this card.

### Dropped off
```
$TICK
Name[ · copycat note]
Launched on {t.lp.name}, {dstr(t.L)}
Dropped off after {ageStr(t.age)}: {lc(t.cause)}            (or the mark, never-traded or first-hour forms above)
[{money(t.reserve)} liquidity (SHED's read[, {dayOf(t.lqm)}])]   (only lq chain, not never-traded)
4-hour volume, peak {money(t.peak||pk)}                     {dstr(t.D)}
[lockup]                    SHED's labels, …, as of {asOf}
```
No 24-hour line and no warning signs. The pale scale, the ants and the pose tell the rest (edit 49).

### Not at the bar yet
```
$TICK
Name[ · copycat note]
Launched on {t.lp.name}, {dstr(t.L)}
Not at the bar yet, {nyAge(a)} old
Last 24 hours: {money(t.v24)} traded[, {money(t.reserve)} liquidity (CoinGecko, main pool)]
4-hour volume, peak {money(t.peak||pk)}                     {dstr(end)}
[lockup]                    SHED's labels, …, as of {asOf}
```
Below the volume bar, SHED doesn't read the token on Solana, so the mark is CoinGecko's, or nothing when its liquidity is unknown.

### Liquidity unknown (the read on Solana failed, or the curve is quoted in a token CoinGecko can't price)
```
$TICK
Name[ · copycat note]
Launched on {t.lp.name}, {dstr(t.L)}
Trading after {ageStr(a)}, liquidity unknown
Last 24 hours: {money(t.v24)} traded
[Warning signs: …]
4-hour volume, peak {money(t.peak||pk)}                     {dstr(end)}
     (or: 4-hour candles miss most of its trading)
[lockup]                    SHED's labels, …, as of {asOf}
```
The picture says only "liquidity unknown", and the card's text says why (below). The scale keeps its red ring.

### Warning signs present
Line 6 works as it does today with two changes. Both rows now go to signs, since the fee row is gone. A holder count that couldn't be measured leaves the picture: it isn't a sign met, so it's neither "Warning signs" nor a row of its own. The short forms are unchanged (`signLines(t,true,room)`):

- `traded {timesTxt(w.vl)} times its pool's liquidity in 24 hours`
- `{fmt(pt)} trades in 24 hours[ in its busiest pool,] from {fmt(w.b24)} buyers and {fmt(w.s24)} sellers`
- `{fmt(w.hold)} holders[; {fmt(w.t24)} trades in 24 hours]`
- authority: `mint authority still set`, `freeze authority still set`, `mint and freeze authority still set`, `fee authority still set (1% fee now)` (rate from `pctBp(w.fee)`), `a transfer hook`, `a permanent delegate`, `frozen by default`, `pausable`, joined with "and"; an overflow reads `and N more settings`
- signs beyond two rows: `and N more`

Example (made up, for measuring): `Warning signs: traded 12 times its pool's liquidity in 24 hours · mint authority still set`. The status line never adds "Shows warning signs". The scale's dark edge shows it (edit 49).

### Liquidity read on Solana, or CoinGecko's main-pool figure
The `src` mark on line 5, and on the dropped-off liquidity line:

- Read on Solana: `$18.0K liquidity (SHED's read)` (the footer says "reads on Solana")
- CoinGecko's figure: `$18.0K liquidity (CoinGecko, main pool)`
- Read on Solana, footer without Solana (`!lqAll()`): `$18.0K liquidity (SHED's read on Solana)`

### A wallet's token card
The same lines with daily candles, the wallet's reply time and no signs:
```
$TICK
Name[ · one of N tokens in this wallet with this ticker]
Launched on {t.lp.name}, {dstr(t.L)}
{status line, as above}
Last 24 hours: {money(t.v24)} traded, {money(t.reserve)} liquidity (SHED's read)    (trading)
Daily volume[, last 48 days], peak {money(t.peak||pk)}      {dstr(end) | dms(t.ck)}
[lockup]                    SHED's labels, from CoinGecko data and reads on Solana, as of {wAsOf()}
```
**Item 2's liquidity-only drop-off** (`t.ck!=null`):
```
$TICK
Name[ · copycat note]
Launched on {t.lp.name}, {dstr(t.L)}
Under $5,000 of liquidity when SHED checked, {dms(t.ck)}     ← ckTxt(t.cause,t.ck,dms); "Main pool under …" when the cause says so
[{money(t.reserve)} liquidity (SHED's read)]                 ← lq chain only, as today
Daily volume, peak {money(t.peak||pk)}                       {dms(t.ck)}
[lockup]                    SHED's labels, …, as of {wAsOf()}
```
The $5,000 comes from `lqRules().alive_reserve_usd` inside `ckTxt`, as now. Item 2's words are as atomiquest picked them. Today's caption, "…launch to when SHED checked", leaves the chart label, and the status line now carries it.

### The sample wallet's made-up token
```
$TICK
Name[ · one of N tokens in this sample wallet with this ticker]
Launched on {t.lp.name}, {dstr(t.L)}
{status: "Still trading after …" or "Dropped off after …: {lc(t.cause)}" (made-up causes)}
Liquidity now: {money(t.reserve)}                           (trading; v24 is null and lq null, so no mark)
Daily volume, peak {money(peak)}                            {dstr(end)}
                                   Sample data, not real figures. SHED's labels
```
There's no lockup and no "as of", and Copy address stays hidden, as today. The footer is what labels it as sample, so it must never be cut: `fitFont` shrinks it rather than drops it. The design preview (`!LIVE`) reads the same, with "tokens in this sample with this ticker", "Liquidity now: {money(liq(t,a))}" and the chart label "Liquidity, peak … on day …".

### A token without a 24-hour volume (`t.v24==null`)
Line 5 becomes `Liquidity now: {money(t.reserve)} {src}`. With liquidity unknown as well, there's no line 5 and the status says it. Every other line is unchanged.

## The card's text (`#cardtxt`, for screen readers)

This is one paragraph in plain sentences, and it may say "Solana" as often as it needs. It opens with the post's sentence in the card's own names, as now, and carries everything the picture shortened:

```
cardTxt = tokenLine(t,dd,a,false)
 + (nk>1 ? ` It is one of ${fmt(nk)} ${scope.replace(' with this ticker','')} with the ticker ${t.tick}; the address tells them apart.` : '')
 + (!dd && t.v24!=null ? ` In the last 24 hours, ${money(t.v24)} of it traded across its pools.` : '')
 + (!dd && !t.unk ? (t.lq==='chain' ? ` SHED read its liquidity on Solana: ${money(t.reserve)}.`
                  :  t.lq==='pool'  ? ` CoinGecko's figure for its main pool's liquidity is ${money(t.reserve)}.`
                  :  ` Its liquidity is ${money(t.reserve)}.`) : '')
 + lqx                                   // today's reasons, plus the unpriced curve (below)
 + (miss ? ` CoinGecko's ${res.toLowerCase()} candles miss most of its trading.` : peak>0 ? ` Its ${res.toLowerCase()} volume peaked at ${money(peak)}.` : '')
 + (dd && t.lq==='chain' && !NEVER(t) ? ` When SHED last read its pools on Solana${t.lqm?`, on ${dayOf(t.lqm)}`:''}, they held ${money(t.reserve)} of liquidity.` : '')
 + (sl.length ? ` Warning signs, SHED's reading of ${signSrc(t)}: ${signLines(t,false).join('; ')}.` : '')
 + (ho ? ` Not measured, SHED's reading of CoinGecko data: ${ho}.` : '')
 + ` ${footer}.`
```
- Today's two warning-sign sentences ("SHED notes 2 warning signs in…" and "Warning signs, SHED's reading of…") become one.
- The fee sentence ("On Solana, a fact and not a warning sign: …") goes, as on the picture.
- The unpriced curve, added to `lqx` when `t.unk` and the reason names a curve without a price (flag 9): `` ` Its bonding curve is priced in a token CoinGecko has no price for, so SHED can't put a dollar figure on it.` ``. Today's other reasons stay word for word.
- Sample data: `tokenLine(t,dd,a,false)` + `` ` This token and its figures are made up, from SHED's sample data.` ``

Today's $MINT reads: "$MINT launched on Raydium LaunchLab on 6 Dec 2026 and still trades 5 hours later: a red scale on SHED's gecko. It is one of 2 launches SHED follows with the ticker MINT; the address tells them apart. In the last 24 hours, $160.2K of it traded across its pools. SHED read its liquidity on Solana: $18.0K. Its 4-hour volume peaked at $100.4K. SHED's labels, from CoinGecko data and reads on Solana, as of 6 Dec, 14:36 UTC."

**On phones** the words are the picture's own (`#ctext`, from `cwShow`), so they follow the picture automatically. The caption under it (`#dcap`) now shows only when the picture shortened the signs: `` `Warning signs, SHED's reading: ${wlAll.join(' · ')}` ``. That drops the fee part (`fl`) and the holder count no one could measure (`ho` leaves `wlAll`).

## The X post for a token

The post keeps one fact, the card's status, and the picture carries the figures. It is `tokenLine(t,dd,a,true)` with one form removed: "…and still trades, but it failed SHED's 24-hour liquidity test." Six forms remain, all unchanged words. `{on}` = `` `${postTick(t)} launched on ${postPad(t.lp)} on ${postDate(t.L)}` ``.

1. **Still trading** (now also for a token that failed a mark): `{on} and still trades {ageStr(a)} later: a red scale on SHED's gecko.`
2. **Liquidity unknown:** `{on} and is trading {ageStr(a)} later. With its liquidity unknown, SHED doesn't count it as still trading.`
3. **Dropped off:** `{on} and dropped off {t.age<1/24 ? 'within its first hour' : offAfter(t)}: one more pale scale in the gecko's tail.`
   Never traded: `{on} and {neverTxt()}: one more pale scale in the gecko's tail.`
4. **Wallet, liquidity only:** `{on} and {ckTxt(t.cause,t.ck,PDATE-format,2)}: one more pale scale in the gecko's tail.` ("…and had under $5,000 of liquidity when SHED checked, 6 Dec 2026: …")
5. **Not at the bar yet:** `{on}; {nyAge(a)} later it isn't at SHED's bar yet ({barTxt()}). SHED judges it once it is a day old.`
6. **Sample:** `A made-up token from SHED's sample data. The real launches are at the link.` (no cashtag, no credit)

Each post is followed by the link and "Data: @coingecko_api", except the sample, as now. Removing a form can only shorten a post, so the 280-character guard still holds.

## The fee in How we count

The fee leaves the card and becomes a fact about the launchpad in the **Warning signs** fold (`howWarn`, where `LFT` and `AUTH` say it today), one sentence per launchpad. Today's `LFT` says "…and shows it on the token's card", which won't be true. It becomes:

```
LFT = !lf ? '' :
 ` Nor is a transfer fee whose setting the launchpad itself holds: that is a fact about the launchpad, not about one token, so SHED gives it here and not on the token's card. On Raydium LaunchLab and the launchpads that run on it, the program holds the setting while the token is on its curve, then hands it to an account the launchpad names; SHED counts it as the launchpad's only where it has traced that account to the launchpad on Solana${lfK.length?` (${lfK.map(lpNm).join(' and ')})`:''}.`
 + (lf.all ? lfBy.map(k => ` ${lpNm(k)}: ${fmt(lf[k])} of the tokens trading now ${lf[k]===1?'carries':'carry'} ${rate(k)} that ${lpNm(k)} can change${cv(k)?`, ${cv(k)===1?'one':fmt(cv(k))} of them once it leaves its curve`:''}${elsewhere(k)?` (${fmt(elsewhere(k))} filed by CoinGecko under ${…})`:''}.`).join('')
           : ' No token trading now has one.')
```
- `rate(k)`: from the tokens trading now whose `w.feelp===k`, their `w.fee` values. One rate gives `` `a ${pctBp(f)} fee on every transfer` ``, several give `` `a fee of ${pctBp(min)} to ${pctBp(max)} on every transfer` ``, none known gives `a transfer fee`, and all 0 gives `a fee setting, at no fee now,`.
- `cv(k)`: those with `w.feecv` (still on the curve).
- `elsewhere(k)`: those whose `t.lp.id!==k` (StonkFun launches that CoinGecko files under Raydium LaunchLab).

On the 14:36 snapshot this reads: "StonkFun: 3 of the tokens trading now carry a 1% fee on every transfer that StonkFun can change." (`launchpad_fee` is `{all: 3, on_curve: 0, stonkfun: 3}`, and the three tokens' `w.fee` is 100 basis points each.)

**The fixed fee** (`w.feefix`, a fee no one can change) is the "On Solana:" row's other case. I recommend it leaves the card too (question a). In `AUTH`, today's "…it shows on the token's card as a fact (N tokens now)" then becomes, per launchpad by `t.lp`: `` ` A transfer fee no one can change isn't a sign either, and isn't on the card.` `` + `` ` ${name}: ${fmt(n)} of the tokens trading now ${n===1?'carries':'carry'} ${rate} that no one can change.` ``. The snapshot has `fixed_fee: 1` now.

## What replaces "failed its 24-hour liquidity test"

**Nothing, on the card or in the post.** The status line reads "Still trading after 6 days" and line 5 gives the trading and liquidity now. Three places keep the test:

- the finding, "Of the N launches SHED followed that kept trading for a day, M still held $5,000 in their pools at the 24-hour mark." (`markSay`)
- How we count, "Liquidity at the 24-hour mark", which already says such launches "did not last to that mark, even if they trade again later"
- each launchpad row, which doesn't count them as lasting a day

A dropped-off card whose cause is the mark keeps it as its reason: "Dropped off by its 24-hour mark: pools under $5,000". That's why it dropped off, so no contradiction arises.

## Flags for the data-analyst

1. **Copycat count is by ticker.** `tickCount` counts launches sharing the ticker, ignoring case. The picked words, "with this name", would be false where names differ, and they sit right after the token's name. The lines say "with this ticker", which also matches How we count ("share its ticker"). Please confirm.
2. **Volume and liquidity side by side.** `t.v24` is CoinGecko's figure across all the token's pools (`RULES.volume_24h_from`). `t.reserve` is one figure: SHED's read (the curve's quote reserve, or twice the quote vault of the largest readable pool) or CoinGecko's main pool. Line 5 drops "in its pools" and the card's text keeps it. This pair is the vol_liq sign's own input. Is "Last 24 hours: $X traded, $Y liquidity" fair, or does it read as one pool?
3. **"4-hour volume, peak $X" when the chart isn't 4-hour.** `downsample(…, 48)` in the script **adds** candles together once a launch has more than 48 (8 days). Launches followed since 1 Dec pass that around 9 Dec. From then on, those charts' points are sums of 1 or 2 candles, so "4-hour volume" is wrong, and `t.peak` (the true 4-hour peak) can sit below the chart's top. The label now puts the peak on the chart, so readers will look for it there. Suggestion: past 48 candles, label it "Trading volume, 4-hour peak $X". That's true at any bucket size, and could be used for every card.
4. **Wallet peak outside the chart.** `api/wallet.js` sets `pk` to the maximum over **all** daily candles but sends only the last 48 (`v: daily.slice(-48)`). "Daily volume, last 48 days, peak $X" can name a peak that isn't on the chart. Either take the peak from the chart's own points (`pk` from `pts`) in that case, or say "peak since launch".
5. **The sample wallet's peak is unrelated to its chart.** `sampleWallet()` draws `pk` at random apart from `v`. It's made up and labelled as such, but taking the made-up chart's own top (`pk` from `pts`) would keep it consistent.
6. **Failed a mark, still trading.** The card no longer explains why a token still trading isn't counted as lasting a day in its row. The "Liquidity at the 24-hour mark" fold says it. Please confirm no card figure depends on the clause and that the fold is enough.
7. **The words "read on Solana by SHED" are quoted elsewhere.** How we count's "Whose labels" fold ("A liquidity figure marked 'read on Solana by SHED'…") and `docs/METHOD.md` ("Whose figure"; the warning-signs and fee paragraphs quote the card's fee lines) need to follow the new mark and the fee's new place.
8. **Fee counts for How we count.** The new sentences use `warning_signs.authority_read.launchpad_fee` per launchpad, plus rates and curve counts computed in the page from tokens' `w.fee`, `w.feelp` and `w.feecv`. Please confirm `launchpad_fee` counts tokens trading now, keyed by the fee's launchpad (`feelp`), not the launchpad the token is filed under. The page's own count must equal it. On the 14:36 snapshot, 3 from the file should match 3 tokens.
9. **Unpriced curve, per token.** The page can only tell it from the reason text (`t.lqw` containing ": no quote price", set in `lib/onchain-liquidity.js` for a curve). That's fragile: a token whose pools failed for several reasons gets them joined together. A small flag in the snapshot and the wallet reply (for example `lqu: 1` from `unpriced_curve`) would be safer. Until then, the card's text keeps today's general reason.
10. **"Within its first hour" on the card.** It's the post's existing rule (`t.age<1/24`). The card says "after 1 hour" today because `ageStr` never shows under an hour. No figure moves.

## Questions for atomiquest

a. **The fixed fee** ("a 1% fee on every transfer that no one can change"): should it leave the card too? I recommend yes. It raises the same "why the fee" question, its row would be a second "Solana", and the 6 Dec registry read in `docs/METHOD.md` names fixed fees only on Meteora DBC's launches (18), so it looks like a launchpad setting too (the data-analyst to confirm). If so, How we count gives it per launchpad, as above.
b. **"With this ticker", not "with this name":** the count is by ticker (flag 1).
c. **The same footer on the wallet card and the gecko card** ("SHED's labels, from CoinGecko data and reads on Solana, as of …"): one phrase everywhere, or the token card only?
d. **The scene's hover and the wallet list** still say the old words. The hover reads "Still attached, 6 days old. It failed its 24-hour liquidity test." (`status()`), and the list reads "(read on Solana by SHED)" and "traded in its pools on Solana in 24 hours". They're page text, not cards, so they're outside this edit, but the hover has the same contradiction. Follow the card?
e. **"Not at the bar yet"** on the card, as picked; the post keeps "SHED's bar" with the bar's figures. OK?

## Data-analyst check (6 Dec)

Checked against main at `6b68d56` (`index.html`, `api/wallet.js`, `scripts/fetch-snapshot.mjs`, `lib/onchain-liquidity.js`) and `data/snapshot.json` of 6 Dec 14:36 UTC, recomputed in Node: 5,008 launches (2,285 followed from birth, 2,723 backfilled), 6 trading now (all six read on Solana), 414 not at the bar yet, 4,588 dropped off. No figure in the line set is typed: every example matches the file ($MINT: $160.2K, $18.0K, $100.4K, 5 hours; the StonkFun card: $46.1K, $32.8K, $1.4M, 6 days). Four corrections are needed before the build: the liquidity line's time scope (point 4), the chart label past 48 candles (point 2), the wallet's and the sample's peak (point 3) and the unpriced-curve sentence (point 6). The rest holds.

### 1. Copycat note: "with this ticker" is exact; "with this name" is not

- `tickCount` counts, case-blind, the tokens whose ticker matches (leading `$` removed, first 12 characters; no two tickers in the file differ only after 12 characters). In the 14:36 file, 2,799 of 5,008 launches share a ticker with another launch (752 tickers). In 337 of those tickers (1,587 launches) the names differ even ignoring case. "With this name" would be false on those cards ($MINT: "MINT" and "Mint Desk"). "With this ticker" is right. The fold should add "ignoring case", since 226 of the 752 tickers mix cases ("Kuro", "KURO").
- What N counts: on all of Solana, `ALL`, every launch in the snapshot. That is the fair set (followed from birth plus backfilled), the page's own "launches SHED follows" (the tab's name). It counts the whole window whatever period is picked, and it counts launches that dropped off or aren't at the bar yet. It leaves out the 885 registry entries outside the fair set (`fair_set.left_out`), which the page never shows or counts. So "launches SHED follows" means what it means everywhere else on the page.
- On a wallet's card N counts `toks`, the wallet's launchpad tokens. Those include tokens it traded and no longer holds (the list marks them "no longer held"), so "tokens in this wallet" isn't exact. Use "of this wallet's tokens", which matches the list's heading.

Corrected `scope` (whole phrase after the name and " · "):

| Where | Note |
|---|---|
| all of Solana, live | `one of ${fmt(nk)} launches SHED follows with this ticker` |
| thinned scene (`SAMPLED>N0`) | `one of ${fmt(nk)} launches shown with this ticker` |
| a wallet | `one of ${fmt(nk)} of this wallet's tokens with this ticker` |
| the sample wallet | `one of ${fmt(nk)} of the sample wallet's tokens with this ticker` |
| design preview (`!LIVE`) | `one of ${fmt(nk)} tokens in this sample with this ticker` |

In `cardTxt`, build the sentence from the same parts and don't use `scope.replace(...)`: "It is one of 2 launches SHED follows with the ticker MINT; the address tells them apart." / "It is one of 3 of this wallet's tokens with the ticker …".

### 2. The chart past 48 candles, and the label

- Yes. `downsample(a, 48)` (script, `finalize`) returns the candles unchanged up to 48. Past 48 it **adds** them into 48 uneven buckets of 1 or 2 candles (49 to 96 candles), then 2 or 3, and so on. So past 8 days a point is no longer a 4-hour figure, and a bucket of two shows as a spike beside buckets of one.
- `t.peak` (`pk` in the file) is the true 4-hour peak: the largest single candle (pools added per candle) up to the drop-off, taken before downsampling. The chart's top (`pk` inside `drawCard`) equals it on all 5,008 launches today, because no series has 48 points yet. Past 48 the chart's top can be up to about twice `t.peak`.
- The flag's date is too late. Backfilled launches go back to 26 Nov, so it isn't "around 9 Dec". The oldest launch trading now (POD, 176 hours, 45 candles) passes 48 candles at about 06:30 UTC on 7 Dec if it is still trading, and SLOP about 8 Dec. From then on **today's live caption, "4-hour trading volume, launch to now", is wrong too**, whatever edit 47 does.
- The x axis is candles in order, not time. CoinGecko returns no candle for an empty 4-hour window, so gaps close up (3 of the 12 drop-offs that lasted over a day have fewer candles than hours / 4). The new label claims no span, which is right. Don't put "launch to now" back.

**Label, snapshot cards (smallest true change):**
```
t.series.length < 48 → `4-hour volume, peak ${money(t.peak||pk)}`            (atomiquest's words; true: every point is one 4-hour candle)
t.series.length >= 48 → t.peak>0 ? `Trading volume, 4-hour peak ${money(t.peak)}` : 'Trading volume'
peak 0 (under 48)     → '4-hour volume'
miss                  → unchanged ("CoinGecko's 4-hour candles miss most of its trading": when it shows it is true; merged points can only hide it, never make it false)
```
At exactly 48 points the page can't tell a merged series from 48 raw candles, so the second form starts at 48. It is still true there. Use `t.peak`, never the chart's top, in the second form.

**Recommended for accuracy (a script change, so it needs atomiquest's OK; the coder makes it, the data-analyst checks the run):** raise the cap from 48 to 180 (`downsample(..., 180)`, 30 days of 4-hour candles). Then every chart stays one point per 4-hour candle until 31 Dec, the shape loses the 2-candle spikes, and the first form of the label is the only one that shows. Cost: only launches with over 48 candles grow (none today); the 640 px chart takes 180 points at about 3.6 px each. No reused series is affected (no dropped launch lasted over 8 days). Keep the label's second form as the guard either way.

### 3. The wallet's peak and the sample wallet's peak

- Real wallet: `api/wallet.js` sets `pk` to the largest **daily** total over the token's whole life (4-hour candles summed by UTC day, or daily candles for tokens older than about 166 days), but sends only `v: daily.slice(-48)`. Once there are 48 or more points, the peak named can be off the chart. Days with no candle are left out, not zeroed, so the 48 points are the last 48 days **it traded**, not the last 48 days. Below 48 points the chart's top equals `pk` (both rounded from the same values).
- Sample wallet: `pk` is drawn at random (5K to 205K) apart from `v` (24 points, top at most about 35K). "Peak $X" would name a figure up to about six times the chart's top. It is made up and labelled so, but it still contradicts its own chart.
- What to show: on every wallet card (real and sample), the chart's own top, taken in `drawCard` before `pk=pk||1`:
```
`Daily volume${t.series.length>=48 ? ', last 48 days it traded' : ''}${top>0 ? `, peak ${money(top)}` : ''}`
```
Don't say "since launch" anywhere: for an old token the 4-hour candles reach back only about 166 days, so even `pk` isn't the peak since launch. The card's text says the same: "Its daily volume peaked at $X[ in the last 48 days it traded]." No page figure reads the wallet's or the sample's `pk` from the card. The scene's ranks use `t.peak` and don't change, so don't touch `sampleWallet()`, which keeps the gecko pin test as it is.

### 4. The 24-hour line: needs the time scope, keeps the source mark

- As written, "Last 24 hours: $46.1K traded, $32.8K liquidity" puts a reading taken at one moment (the snapshot, or the wallet reply) under "Last 24 hours", which reads as a 24-hour figure. Say "now".
- Volume across all pools beside one pool's figure is fair. It is the rule's own pair (rule B: $5,000 traded across the token, $5,000 in its main pool) and the `vol_liq` sign's input, and the picture's sign already says "its pool's liquidity". The six tokens trading now list 2 to 11 pools each. SHED reads every known pool and keeps the largest (the curve's quote reserve once, or twice a pool's quote vault). The card's text says which pool.
- The source mark is needed. On the StonkFun card SHED's read is $32.8K and CoinGecko's main-pool figure is $52.8K (`rg`). Beside the GeckoTerminal lockup, an unmarked figure would read as CoinGecko's. On cards not at the bar yet, the figure is CoinGecko's (355 of the 414 today; 11 of them at $5,000 or more), and it needs its name too. Today's card prints it without any mark.

Shortest true form:
```
src = t.lq==='chain' ? (lqAll() ? " (SHED's read)" : " (SHED's read on Solana)") : t.lq==='pool' ? ' (CoinGecko)' : ''   // sample: lq null, no mark

!dd && t.v24!=null && !t.unk  → `${money(t.v24)} traded in 24 hours, ${money(t.reserve)} liquidity now${src}`
!dd && t.v24!=null && t.unk   → `${money(t.v24)} traded in 24 hours`
!dd && t.v24==null && !t.unk  → `Liquidity now: ${money(t.reserve)}${src}`
!dd && t.v24==null && t.unk   → no line
dd && t.lq==='chain' && !NEVER(t)
                              → `${money(t.reserve)} liquidity ${t.lqm ? `(SHED's read${lqAll()?'':' on Solana'}, ${dayOf(t.lqm)})` : `now (SHED's read${lqAll()?'':' on Solana'})`}`
```
"$46.1K traded in 24 hours, $32.8K liquidity now (SHED's read)" is 61 characters, one more than the storyteller's line. "(CoinGecko)" is enough because the card's text names the main pool. If the line still shrinks below about 22 px, the designer's "(SHED)" is the fallback. In the file, all 137 dropped-off cards with a reading on Solana were read at this snapshot (all at the volume bar, none with `lqm`), so "now" is true there too. Card text, for the pool: "SHED read its largest pool on Solana: $X." / "CoinGecko's figure for its main pool is $X."

### 5. The fee counts in How we count

- `warning_signs.authority_read.launchpad_fee` counts the tokens **trading now** (still trading plus liquidity unknown, `checked`) whose mint account was read on Solana (`ao chain`) and whose fee authority is a launchpad's own account. It is keyed by **`w.feelp`, the launchpad whose account holds the setting**, not `t.lp`. 14:36: `{all: 3, on_curve: 0, stonkfun: 3}`. Counted from the tokens: 3 of the 6 trading now have `w.feelp` "stonkfun" and `w.fee` 100, none has `w.feecv`, and all three are filed under StonkFun (so `elsewhere` is 0). The page's count equals the file's, by construction, because `feelp` is only set by a read on Solana.
- The sentence "StonkFun: 3 of the tokens trading now carry a 1% fee on every transfer that StonkFun can change." is true. Better: "3 of the 6 tokens trading now" (`st` in `howWarn`). Where some mint reads failed (`ar.coingecko + ar.neither > 0`), it is a count of those read, so say "of the N read on Solana".
- `w.fee` is the fee in force now **or one set to take over** at a later epoch (`docs/METHOD.md`). "Carry a 1% fee" stays true either way.
- Fixed fee (question a): `fixed_fee` is 1, POD, filed under **Raydium LaunchLab** (`w.feefix` 1, 100 basis points). `docs/METHOD.md`'s registry read of 6 Dec named 18 on Meteora DBC. So fixed fees turn up on at least two launchpads, and the data doesn't show who set them. Counted per launchpad by `t.lp`, the sentence may say how many tokens filed under a launchpad carry one ("Raydium LaunchLab: 1 of the 6 tokens trading now carries a 1% fee on every transfer that no one can change."). It must not say the launchpad set it. Taking it off the card loses no page figure: How we count keeps the count.

### 6. Unpriced curve from `lqw`

Fine for now, with two fixes on the page and no script change:
- Use the script's own test (`--rejudge`, `fetch-snapshot.mjs`): `t.unk && /(^|; )[^;]+: no quote price/.test(t.lqw||'')`. A curve's reason is "<curve name>: no quote price". A migrated pool's is a bare "no quote price", which this test doesn't match, so nothing false is matched. Given `judgeLiquidity`'s order (a kept reading, then the unpriced curve, then CoinGecko's figure), an unknown token whose reasons name an unpriced curve is unknown for that reason. It can miss: `lqw` is cut at 90 characters (`judgeLiquidity`), so a curve listed after long reasons is lost. The card then shows today's general reason, which is still true. Today: 0 such tokens (`unknown_unpriced_curve` 0; the only `lqw` is "program not decoded (another program)").
- The sentence: a missing price is most often one failed CoinGecko price call (`lib/onchain-liquidity.js`), not a token CoinGecko never prices. Say: `` ` SHED got no price from CoinGecko for the token its bonding curve is quoted in, so it can't put a dollar figure on the curve.` `` For these tokens, use it in place of "SHED could not read its liquidity on Solana", and keep the CoinGecko part of today's reason.
- A per-token flag (`lqu: 1`) would be cleaner. Add it with the next script change, not for this edit.

### 7. Places that quote the old card, to change with the build

Page (`index.html`):
- "Whose labels" fold (`#hw-labels`): 'A liquidity figure marked "read on Solana by SHED"…' becomes 'A liquidity figure marked "SHED's read" is SHED's own reading of a pool's accounts on Solana, not a CoinGecko figure; one marked "CoinGecko" is CoinGecko's figure for the token's main pool.' While the wallet list keeps "(read on Solana by SHED)" (question d), name both marks. Also "share its ticker" becomes "share its ticker, ignoring case".
- `LFT` in `howWarn`: "…and shows it on the token's card." (as the storyteller rewrote it).
- `AUTH` in `howWarn`: "A transfer fee no one can change isn't a sign: it shows on the token's card as a fact (N tokens now)." Change it if the fixed fee leaves the card (question a).
- Same build or a follow-up (question d): `status()` (the scene's hover, "It failed its 24-hour liquidity test."), and the wallet list in `wFacts` ("(read on Solana by SHED)", "traded in its pools on Solana in 24 hours").
- `#dcap` drops the fee part (`fl`), as the note says.

Docs:
- `docs/METHOD.md`: "Look at one token" (the card's contents: "its peak 4-hour volume", "Not at SHED's bar yet, … old", "how many launches in the data share its ticker"), "Whose figure" ('marks it "read on Solana by SHED" on the card'), the authority paragraph (the fee on the picture and in the card's text, "On Solana: a 1% fee on every transfer, fixed"), "The launchpad's own fee setting" ("shown on the card"), the paragraph on how the page shows signs (the "Not measured" line on the picture), and "Whose labels" (the old mark).
- `README.md`, "Warning signs" ("is shown on the card as a plain fact"). `docs/submission.md`, "Mint accounts" ("shows on the token card as a plain fact"). `docs/demo.md`, the token card beat ("its busiest 4-hour volume … 'Labels are SHED's'"). `docs/screenshots/token-card.png` with the README stills batch.

Published data notes (text only, no figure moves; **needed for accuracy**, because they are in `data/snapshot.json`, which How we count links to): `scripts/fetch-snapshot.mjs`, `SIGNS` authority `rule`, `fact_fixed_fee` and `fact_launchpad_fee` ("shown on the token card"), the `w` field note ("a fact for the card") and `authorityRead`'s `about` ("a fact shown on the card"), plus `lib/onchain-mint.js` `MINT_RULE.not_counted` ("shown on its card"). Comments to change at the same time: `fetch-snapshot.mjs` near the top ("a fact on the card"), `lib/onchain-mint.js` (the fee comment) and `lib/launchpad-accounts.js` ("shown on the token's card"). This is a script push, so a data run follows. Review it like any script change.

### 8. "Failed a mark, still trading"

- One token today (the StonkFun card: `m1` 0, still trading by rule B, 163 hours old).
- No card figure depends on the clause. The rows, the "lasted a day" counts and `markSay` read `m1` and `m7` straight from the data, and the card never fed them. "Still trading after 6 days" is true of now, and the scene draws it as a red scale. The post's "still trades 6 days later: a red scale on SHED's gecko" is true too.
- The fold is enough for the picture. But the card's text (screen readers) shouldn't drop the fact. Keep one sentence after the trading line, from `failN(t)` on a token trading now:
  `` ` At its ${n===1?'24-hour':`${n}-day`} mark its pools held under $${fmt(lqRules().alive_reserve_usd)} (read on Solana by SHED), so SHED's survival figures don't count it as lasting ${n===1?'a day':`${n} days`}.` ``
  It is true (the mark reads the largest pool, the same figure as the liquidity rule, against `alive_reserve_usd`, $5,000), it isn't on the picture, and it ties the card to the launchpad rows.

### Every state, against the code

- **Still trading / liquidity unknown / not at the bar yet:** every slot is computed (`ageStr`, `nyAge`, `money(t.v24)`, `money(t.reserve)`, `t.peak`). A token not at the bar yet always has a 24-hour volume in the file (414 of 414; the largest $4,993, under the bar as it must be). Its liquidity is CoinGecko's (355) or unknown (59), never a read on Solana.
- **Dropped off forms (4,588 off the back today):** never traded 3,335; at a mark, "by its 24-hour mark: pools under $5,000" 15; every other form, from the cause, 1,238. That includes 56 "within its first hour" (13 "pools under $5,000 at 24 hours", 43 "pools under $5,000 of liquidity"), all true (drop-off under an hour after launch). They read "after 1 hour" today. Optional: 41 cards read "Dropped off after 19 hours: pools under $5,000 at 24 hours". That is true (dated at the last transaction before the mark that left the pools under), but "at its 24-hour mark" in place of "at 24 hours" would read better. That is wording only.
- **Wallet, liquidity only:** unchanged words (`ckTxt`), and "(SHED's read)" on its liquidity, as in point 4.
- **Sample:** made up and labelled. Line 5 is "Liquidity now: $X" with no mark. The chart label uses the chart's top (point 3). The footer must never be cut.
- **No 24-hour volume:** 0 cards in the file. Only the sample wallet's tokens and a wallet token whose volume couldn't be computed reach it.
- **Warning signs:** 0 of the 6 trading now meet one, so line 6 doesn't show on any card today. The rows are unchanged.
- **Nothing the page depends on is lost.** The peak moves to the chart label, the 24-hour volume and liquidity to line 5, the copycat count stays, and the launch date, age and chart date stay. The fee counts live in How we count. The failed mark lives in the fold and the card's text (point 8). The holder count no one could measure stays in the card's text.
