# SHED demo script (first draft, 3 Dec; new opening, 4 Dec)

Freeze queue item 9. This script uses the page as it is on https://shedgecko.vercel.app, with the storyteller's edits 1 to 11 (item 7), the sample wallet (item 8) and the launchpad rows with 95% ranges. It needs nothing new in the build. Anything it would like but the page can't show is under "Open questions for you" at the end.

**Changed on 4 Dec (design edit 8, "Say the problem, plainly").** The demo now opens with the buyer's question on a plain card, before the gecko appears, and the close names the four people SHED is for. To make room, three things were cut: the hook's "about 308,000 tokens" sentence and its optional caption (the figure is still on screen in shot 3.3); the hook's sentence about launch listings dropping the dead (shot 3.3 still says why the dead are in the sample); and the close's "Its 30-day figures start on 31 December" (shot 3.3 already says it). Also brought up to date with the page: the launchpad sections now come before the wallet, and the token card no longer has "CoinGecko's checks" under it. The rest of the shots are as drafted on 3 Dec and need one walk through the live page before recording.

**Changed on 4 Dec (item 0c.2, "Say it's a sample").** The page now says SHED follows a sample, so the script does too: shot 2.1 and 2.2 say how the launches are picked, the headline is read in its new form ("of Y launches SHED followed"), shot 3.1 asks whether the sample is fair, the rows read "[N] followed", and the close clicks **Back to SHED's launches**. The spoken length is about the same.

Length: about 2:52 with the end card, so there are about 8 seconds to spare. The playback sets the pace: it runs about 35 seconds, so time it on the day and adjust beat 2.

Figures: the only numbers typed here are fixed ones: the October sample (25 to 31 Oct, Pump.fun: 1,000 picked, 7 / 2 / 1; "about 308,000" only as it shows on screen, in the finding under the lede and in shot 3.3), the rule ($5,000 and $5,000), the 95% range, and the dates 1 Dec and 31 Dec. Everything else is marked **[read from the page]** and is read off the screen in that take. That includes "up to [N] an hour" in shot 2.2: read N from the lede on screen (`fair_set.per_launchpad_per_hour` in `data/snapshot.json`), never from this script. Before recording, ask the data-analyst to confirm the fixed figures against `data/sample-30day-summary.json` and the page.

## The beats at a glance

| Time | Beat | On screen | Judges' criteria it serves |
|---|---|---|---|
| 0:00–0:15 | 1. The hook | The buyer's question on a plain card, then the first screen, gecko not yet played | Usefulness (the problem, and who has it), track lens (the insight) |
| 0:15–1:02 | 2. The gecko | Play: scales climb, pale, fall; tails drop; headline lands; one token card | Design and demo, CoinGecko data at work, track lens (shareable) |
| 1:02–1:43 | 3. The proof | Survival by launchpad, A month later, How we count | CoinGecko data at work, accuracy, Solana (onchain launch list) |
| 1:43–2:25 | 4. You | Connect wallet, your gecko, wallet facts, wallet card, Share on X | Solana integration, usefulness, track lens (sharing) |
| 2:25–2:45 | 5. Close | Back to SHED's launches, the footer | Usefulness (the four people it's for), execution, attribution |
| 2:45–2:52 | End card | Address, repo, attribution | Execution, attribution |

## Before you record

1. **Browser.** Chrome in a clean profile, with only the Solana wallet extension you'll connect (Phantom, Solflare or Backpack). Viewport 1,440 × 810 CSS px (16:9) at 100% zoom; on a Retina screen this records at 2,880 × 1,620. Bookmarks bar off. No dev tools, terminal, `.env`, Vercel or GitHub settings on screen at any point (keys).
2. **Motion on.** Turn reduced motion off in the system for the main take (macOS: System Settings, Accessibility, Display, Reduce motion). See "Reduced motion and fallback takes" for the other case.
3. **Same data for every take.** Check the line under the timeline ("Live CoinGecko data as of [date, time] UTC"). The data refreshes on a schedule, so record all takes within one snapshot: start about an hour after a refresh has landed and finish before the next. If the "as of" time changes between takes, don't splice those takes together.
4. **Warm the wallet.** Look up the wallet you'll use once, a few minutes before the take. The server keeps the answer for 15 minutes, so the recorded lookup answers quickly. It is still the real lookup.
5. **Set the opening frame.** Load https://shedgecko.vercel.app. The playback starts by itself once the gecko is on screen, so click **Pause**, then drag the timeline thumb all the way to the left. The button now reads **Play**, the gecko is plain green and its tail is empty. Scroll to the very top.
6. **Pick the card in advance.** Names and tickers are shown exactly as their creators wrote them. Hover a few red scales on the back before recording and pick one whose name is fine to broadcast (see shot 2.5).
7. **Record picture first, voice second.** Read the figures from the recorded frames, so the words match the screen exactly.

## Shot by shot

### Beat 1. The hook (0:00–0:15)

**Shot 1.1, 0:00–0:06 (the buyer's question, before the gecko appears)**
- Screen: a plain card made in the edit, not the page. Bark-brown ground, one line of type in the page's display face, sentence case: "A token launched a minute ago. Will it still trade tomorrow?" No gecko, no wordmark, no figures, no logo of any trending page or launchpad.
- Clicks: none.
- Say:
  > A token launched on Solana a minute ago. What are the odds it still trades tomorrow?

**Shot 1.2, 0:06–0:15**
- Screen: cut to the first screen. Left: the SHED wordmark, the problem line ("Trending pages show the winners. Here is the rest."), the lede ("SHED follows a sample of Solana launches: up to [N] an hour per launchpad, picked at random times. Each scale is one of them. ..."), the finding ("In an earlier week, 25 to 31 Oct, SHED picked 1,000 of about 308,000 Pump.fun launches at random: 7 were still trading a day later, 2 a week later and 1 after 30 days. How we know"; once 1,000 of SHED's own Pump.fun launches are judged it opens instead with "On Pump.fun, about [r] in 1,000 launches SHED followed were still trading a day later ([k] of [n])", shown on screen and not spoken), the stat line and the timeline at its left end. Right: the plain green gecko on the bark, tail empty.
- Clicks: none. Hold still.
- Say:
  > Trending pages show the winners. Of 1,000 Pump.fun launches picked at random in one October week, 7 were still trading a day later.

### Beat 2. The gecko (0:15–1:02)

**Shot 2.1, 0:15–0:17**
- Screen: same frame.
- Say: "This gecko follows a sample."
- Click: **Play** (at 0:16). The button turns to **Pause**; the date under it starts moving; the speed label reads [read from the page: "N hours a second"].

**Shot 2.2, 0:17–0:31**
- Screen: the first day plays slowly. Scales appear at the hips and climb the back past the faint "1 hour" and "6 hours" bands. Some turn pale, lift off and arc into the tail, landing as pale scales in random places.
- Clicks: none.
- Say:
  > Up to [N, read from the lede] new launches an hour on each launchpad, picked at random times. Each is a scale. It appears at the hips, climbs the back while it keeps trading, turns pale shortly before it stops, then falls into the tail.
- If the lede reads "picked by launch time, never by how they did" on recording day (while launches picked before 3 Dec are in view), say that in place of "picked at random times".

**Shot 2.3, about 0:31–0:50**
- Screen: the speed label says "speeding up", then [read from the page: "N days a second"]. The end of the tail fills. The label beside the tail reads "This end holds" / "[n] of [N] dead tokens" (read from the page; the first number counts up as scales land). When the end is full, it cracks off between two rows of scales, falls to the foot of the tree, twitches for a moment and lies still; the gecko turns its head to watch; a plainer end grows back, and the label moves one segment up the tail with a bigger number: the next end breaks a segment higher. This repeats, each piece a little longer, and the pile of shed tail ends grows.
- Clicks: none.
- Say, when the first tail cracks (time it on the day):
  > When the end of the tail is full, it breaks off, drops to the foot of the tree and grows back. Real geckos break their tails along built-in lines to escape. This one sheds because the end is full.
- Then let the scene play in silence until the end.

**Shot 2.4, about 0:50–0:56 (the playback ends)**
- Screen: the last scales settle. The closing sentence and the two labels arrive together: next to the shoulders, [read from the page] "still trading"; next to the pile, [read from the page] "dropped off". The headline on the left reads [read from the page], in the form "Last week: of Y launches SHED followed, X dropped off; Z still trading, W with warning signs." The button reads **Replay**.
- Clicks: none.
- Say:
  > [Read the headline: "Last week: of Y launches SHED followed, X dropped off; Z still trading."] The red scales are the few still trading. The pile is the rest.
- If the headline shows a liquidity-unknown count (only when SHED's own read of a token's pools on Solana failed, since 4 Dec), add: "[W] more are trading where SHED couldn't read the liquidity, so they're counted apart."

**Shot 2.5, about 0:56–1:02**
- Screen: point at a red scale on the back (the one picked before recording). The tooltip shows its ticker, launchpad and status. Click it. The token card opens: the token's logo in a hexagon, its launchpad and launch date, its busiest 4-hour volume, how long it has lasted, its liquidity and trading in the last 24 hours, the 4-hour volume chart, and "On-chain data powered by" with the GeckoTerminal lockup.
- Clicks: the red scale; then, after the line, the **×** in the card's top-right corner.
- Fallback if hitting a small scale is fiddly: click the **still trading** count beside the gecko's shoulders (its "See which" line); it lists the tokens still trading, and a click on the picked one opens the same card. Its scale gets a ring while the pointer is on its name.
- Say:
  > Every scale is a real token with its own card and its own link, straight from CoinGecko's data.
- Option, for the person asking "is it really alive?": if a red scale with a dark edge is fit to broadcast, pick that one, so its card shows the "Warning signs" line, and say instead (about 2 seconds longer, inside the spare time): "Every scale is a real token with its own card. A dark edge marks warning signs: SHED's label, read from CoinGecko's data, and a fact, not a verdict."

### Beat 3. The proof (1:02–1:43)

**Shot 3.1, 1:02–1:10**
- Screen: scroll down to "Survival by launchpad", the first section under the gecko. Stop with the heading, intro and all rows in frame.
- Clicks: scroll only.
- Say:
  > Is the sample fair? SHED never looks back: it samples every launchpad every hour and follows each launch from its first days.

**Shot 3.2, 1:10–1:24**
- Screen: the rows. Each shows a launchpad name and its note, "[N] followed, [M] judged", a small survival curve, and the figure in the column the header names (one week after launch by mid-December; one day if week-one figures haven't started), with "k of n" and "95%: lo–hi" under it. Then the note under the rows and its "On-chain data powered by" line.
- Clicks: none. Don't click a row (see open question 1).
- Say:
  > Each row is a launchpad as CoinGecko lists it: the share still trading a week after launch, with its sample and a 95% range. "Still trading" is SHED's label: $5,000 in one of its pools and $5,000 traded in 24 hours.
- If the header still says "1 day": say "a day after launch" instead of "a week after launch".

**Shot 3.3, 1:24–1:36**
- Screen: scroll to "A month later". Frame its intro, the Pump.fun row ("1,000 sampled of about 308,000 launched that week": 0.7% (7 of 1,000), 0.2% (2 of 1,000), 0.1% (1 of 1,000)), and the source line "Launch list: creation transactions on Solana mainnet (via Helius RPC). Trading and liquidity: CoinGecko API." with its attribution.
- Clicks: scroll only.
- Say:
  > Thirty-day figures start on 31 December. Until then, a week in October, listed from Solana's own creation transactions so the dead are in it too. Of 1,000 Pump.fun launches, 1 was still trading after 30 days.

**Shot 3.4, 1:36–1:43**
- Screen: scroll down to "How we count" and click it open. Frame "Which launches", "Still trading" and "Dropped off and loosening", where the endpoints show in code type: `/onchain/pools/megafilter`, `/onchain/networks/solana/tokens/multi`, `/onchain/networks/solana/tokens/{address}/ohlcv`.
- Clicks: **How we count** (the heading opens the section).
- Say:
  > The data is CoinGecko's onchain API: megafilter for the launches, tokens multi for pools and liquidity, and four-hour candles for when trading stopped.

### Beat 4. You (1:43–2:25)

**Shot 4.1, 1:43–1:50**
- Screen: scroll back to the top. "Check your own wallet" sits in the left column under the timeline, on the first screen; beside its heading, SHED says it only reads the wallet and never asks you to sign.
- Clicks: **Connect wallet**. The wallet's pop-up asks to connect; click its **Connect** button. There is no signing step.
- Say:
  > Now you. Connect a Solana wallet, or paste any address. SHED only reads it; it never asks you to sign.

**Shot 4.2, 1:50–1:58**
- Screen: the status line reads "Reading the wallet and checking each token with CoinGecko. This usually takes under 30 seconds." Hold it for a second, then the answer arrives and the page scrolls itself to the gecko. If the lookup takes long, use a plain jump cut from the status line to the answer (the warm-up in "Before you record" should make this unnecessary).
- Clicks: none.
- Say:
  > SHED reads the wallet's token accounts from Solana RPC and its trades from CoinGecko, then judges each launchpad token by the same rule.

**Shot 4.3, 1:58–2:05**
- Screen: the gecko is now the wallet's: its own pattern, its own tokens as scales, a tail sized to the wallet. The playback runs; scales fall and the end of the tail drops. The status line under the wallet form names the gecko: "Your gecko: [read from the page]".
- Clicks: none.
- Say:
  > Now the scales are yours. Your gecko gets its own pattern, drawn from your address, and a name: [read the name from the page].

**Shot 4.4, 2:05–2:10**
- Screen: the wallet's playback is long, so skip to its end.
- Clicks: drag the timeline thumb all the way to the right. The headline becomes the wallet's end sentence.
- Say:
  > [Read the end sentence, in the form "Your wallet: X of Y dropped off. $TICKER has held on for Z."]

**Shot 4.5, 2:10–2:19**
- Screen: scroll down to the wallet facts, right under the gecko: the comparison paragraph (the wallet against the launches SHED follows), the lists "Still trading (n)" and "Stopped trading (n)", the line about token accounts and the SOL in them, and the source line with "On-chain data powered by".
- Clicks: scroll only.
- Say:
  > Below: what still trades, what stopped, the SOL still held in the stopped tokens' accounts, and SHED's comparison of these tokens with every launch it follows, under the same rule.
- If the comparison paragraph isn't shown (it needs at least 5 of the wallet's tokens launched since SHED's data begins), drop the last clause: "... and the SOL still held in the stopped tokens' accounts."

**Shot 4.6, 2:19–2:25**
- Screen: the wallet card opens: the wallet's gecko, its name, the wallet's short address, the counts (launchpad tokens, still trading, dropped off) and "On-chain data powered by" with the lockup. Then X's post composer in a new tab, with the card's sentence, the link and "Data: @coingecko_api"; the line under the card's buttons says "Picture copied. Paste it into your post on X."
- Clicks: **Show the wallet card** (under the wallet form, in the left column), then **Share on X** (it copies the card picture and opens the post). Paste the picture into the composer (Ctrl+V or Cmd+V) and hold it for two seconds; close its tab without posting (or post, if you mean to). Close the card with **×**.
- Say:
  > And a card to share.

### Beat 5. Close (2:25–2:45)

**Shot 5.1, 2:25–2:45**
- Screen: the main gecko replaying behind the words, then a slow scroll to the footer ("Data powered by CoinGecko API", "Built for the Long Tail hackathon on Solana").
- Clicks: **Back to SHED's launches** (it returns to the launches SHED follows and replays by itself); scroll to the top, let it play, then scroll to the footer for the last line.
- Say:
  > SHED is for anyone about to buy a new launch, checking a survivor, looking back at their own wallet, or explaining all this in one picture. Data from the CoinGecko API, on-chain data powered by GeckoTerminal, launches listed from Solana. Built, independently, for the Long Tail hackathon.

### End card (2:45–2:52)

- Bark-brown ground, the SHED wordmark (the scale eye), and:
  - shedgecko.vercel.app
  - github.com/atomiquest/shed
  - "On-chain data powered by" with `assets/GT-Lockup-1.svg`, unmodified
  - "Data powered by CoinGecko API"
  - "SHED is an independent hackathon entry. It is not made, endorsed or sponsored by CoinGecko."
- No voice. No figures on the end card.

## Voice-over, clean (for reading)

Square brackets: read from the screen in that take.

> A token launched on Solana a minute ago. What are the odds it still trades tomorrow?
>
> Trending pages show the winners. Of 1,000 Pump.fun launches picked at random in one October week, 7 were still trading a day later.
>
> This gecko follows a sample.
>
> Up to [N] new launches an hour on each launchpad, picked at random times. Each is a scale. It appears at the hips, climbs the back while it keeps trading, turns pale shortly before it stops, then falls into the tail.
>
> When the end of the tail is full, it breaks off, drops to the foot of the tree and grows back. Real geckos break their tails along built-in lines to escape. This one sheds because the end is full.
>
> [Last week: of Y launches SHED followed, X dropped off; Z still trading.] The red scales are the few still trading. The pile is the rest. ([W] more are trading where SHED can't measure the liquidity, so they're counted apart.)
>
> Every scale is a real token with its own card and its own link, straight from CoinGecko's data.
>
> Is the sample fair? SHED never looks back: it samples every launchpad every hour and follows each launch from its first days.
>
> Each row is a launchpad as CoinGecko lists it: the share still trading a week after launch, with its sample and a 95% range. "Still trading" is SHED's label: $5,000 in one of its pools and $5,000 traded in 24 hours.
>
> Thirty-day figures start on 31 December. Until then, a week in October, listed from Solana's own creation transactions so the dead are in it too. Of 1,000 Pump.fun launches, 1 was still trading after 30 days.
>
> The data is CoinGecko's onchain API: megafilter for the launches, tokens multi for pools and liquidity, and four-hour candles for when trading stopped.
>
> Now you. Connect a Solana wallet, or paste any address. SHED only reads it; it never asks you to sign.
>
> SHED reads the wallet's token accounts from Solana RPC and its trades from CoinGecko, then judges each launchpad token by the same rule.
>
> Now the scales are yours. Your gecko gets its own pattern, drawn from your address, and a name: [name].
>
> [Your wallet: X of Y dropped off. $TICKER has held on for Z.]
>
> Below: what still trades, what stopped, the SOL still held in the stopped tokens' accounts, and SHED's comparison of these tokens with every launch it follows, under the same rule.
>
> And a card to share.
>
> SHED is for anyone about to buy a new launch, checking a survivor, looking back at their own wallet, or explaining all this in one picture. Data from the CoinGecko API, on-chain data powered by GeckoTerminal, launches listed from Solana. Built, independently, for the Long Tail hackathon.

About 460 words as written (446 without the optional liquidity clause in shot 2.4), read calmly with the pauses the playback needs.

## What each criterion gets

- **Usefulness, for a specific user:** the hook (the buyer's question, then what trending pages leave out), the token card (a survivor, and its warning signs if the option in shot 2.5 is taken), the wallet beat (your own tokens, judged the same way), the close (the four people it's for: someone about to buy a new launch, someone checking a survivor, someone with a wallet, and people who explain crypto).
- **CoinGecko data at work:** the gecko and headline (every scale is a token judged from CoinGecko data), the token card (figures from CoinGecko's data), the launchpad rows, the endpoints named in How we count (megafilter, tokens/multi, OHLCV), the wallet lookup (CoinGecko trades). The page names the rest (wallet PnL token list, `/info`, `/simple/price`); the README's "How CoinGecko API is used" has the full list.
- **Execution:** one unbroken path through the live site: play, card, rows, month table, a real wallet, a card shared to X. The end card gives the repo, whose README runs it.
- **Solana integration:** Connect wallet (public address only, no signing), the wallet's token accounts and the SOL in them from Solana RPC, and the October launch list from Solana's own creation transactions.
- **Design and demo:** the playback is the one orchestrated moment; the script stays quiet while it runs and speaks over what the visitor does.
- **Track lens, original, accurate, shareable:** the finding is about the dead, which the listings drop; the method says why the sample is fair; the labels are said to be SHED's; the token card and the wallet's own gecko are made to share.
- **No financial advice:** every line describes what happened. No line says what to buy, sell or hold, and none calls a launchpad or token better.

## Reduced motion and fallback takes

- **With reduced motion on,** the page opens on the end state: survivors at their heights, the pile at the foot of the tree, the headline and the two labels, and the button reads **Replay**. Replay then runs the timeline in data time, without the pale beat, the arcs or the falling tails (the tails appear where they end up). For the demo, record with reduced motion off.
- **If the playback stutters on the recording machine** (the page lowers its drawing sharpness on slow frames): close other tabs and apps and record again. If it still stutters, record beat 2 by dragging the timeline thumb slowly from the left end to the right over about 30 seconds. Scales climb and fall and the pile builds in data time, with full tail ends appearing in the pile instead of falling. The words stay the same.
- **If the wallet won't connect on camera,** paste the same address into the field and click **Show this wallet**; say "or paste any address" over it.
- **If no real wallet fits** (too few launchpad tokens, or you'd rather not show one), click **Try a sample wallet** under the wallet form. It is labelled "Showing a sample wallet with N made-up launchpad tokens" and reaches the comparison. Then change the words in 4.1 to 4.5: "This one is a made-up sample wallet; a real one is read from Solana RPC and CoinGecko." Its facts don't include the SOL line (the page says a real wallet shows it), so drop that clause too.

## Figures in this script, and where they come from

| Figure | Where it is on the page | Source file |
|---|---|---|
| About 308,000 Pump.fun launches, 25 to 31 Oct (on screen in the finding under the lede and in shot 3.3; not spoken) | "A month later", Pump.fun row | `data/sample-30day-summary.json` (308,289, shown rounded by the page) |
| 1,000 picked; 7 a day later, 2 a week later, 1 after 30 days | The finding under the lede; "A month later", Pump.fun row | same |
| About a week before listings drop dead pools | How we count, "Which launches" | the dead-pool test, `data/deadpool-test.json` |
| $5,000 in one of its pools, $5,000 traded in 24 hours | The note under the launchpad rows; How we count | `RULES` in the script, `snapshot.rules` |
| 95% range | Under each figure in the rows and the month table | computed on the page |
| 1 Dec (following from birth), 31 Dec (30-day figures) | Launchpad intro; How we count | `snapshot.followed_since`, `month_from` |
| Up to [N] launches an hour on each launchpad (spoken in shot 2.2, read from the screen) | The lede | `fair_set.per_launchpad_per_hour` in `data/snapshot.json` |

Every other number is read from the screen in the take.

## Open questions for you

1. **A picked launchpad lights up a gecko that is out of view.** At 1,440, clicking a launchpad row lights its scales on the gecko, which is scrolled off the screen, so the proof beat can't show a row and its scales together. The script doesn't click a row. Scrolling the scene into view on a row click would be new behaviour (also in the item 7 review).
2. ~~**Section order.**~~ Settled on 3 Dec: the page now goes gecko, launchpads, wallet, How we count. Beat 3 scrolls past the wallet once, to reach "How we count", and beat 4 scrolls back up to it.
3. **Which wallet, and how much of it to show.** A real wallet shows its address in the field and the status line, its short address on the wallet card, and its token names. Is yours fine to show, or should beat 4 use the sample wallet? The comparison (the wallet against the launches SHED follows) also needs at least 5 of the wallet's launchpad tokens launched since SHED's data begins; please check your wallet reaches it.
4. **Is the attribution in the first screen?** At a 1,440 × 810 viewport the gecko's stage is nearly the full height, so the "On-chain data powered by" line under it may sit just below the fold while the headline and end labels are shown. The qa-tester can check. If it's below, either scroll a little in beat 2 (keeping the headline in view), or add the credit as a small caption in the edit for beat 2.
5. **The hook's numbers.** The brief's hook said "thousands of tokens launch every day" and "almost all die within hours". The page has no per-day launch count (the one-day coverage count is in the README and `data/coverage.json`, not on the page), and the spec forbids quoting the one-hour stripe as a finding. So the hook answers the buyer's question with the October week's "7 of 1,000 a day later", which is on the first screen. Showing a per-day count on screen would be a page change.
6. **The opening card is made in the edit.** Shot 1.1 is one line of type on a plain ground, the only frame besides the end card that isn't the live page. If you'd rather stay on the page throughout, open on shot 1.2 and speak the question over it; the gecko is then on screen from the first frame.
7. **Rows read week one from mid-December.** By 13 Dec the rows show week-one figures, partly from launches picked at the end of their hour before 3 Dec (the note under the rows says so). The existing open question on a minimum sample for week-one figures affects what beat 3 shows.
8. **Video description and thumbnail.** The video itself should carry the attribution in its description too ("Data powered by CoinGecko API; on-chain data powered by GeckoTerminal") with the independence line. The thumbnail comes from the illustrator; it must not show CoinGecko's mascot.
