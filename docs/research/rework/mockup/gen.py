#!/usr/bin/env python3
"""Builds the SHED rework mockup (Design canvas files) from the texts and charts the site itself computed
(shots/live-text.json, shots/extract.json, shots/extract2.json, rendered from the repo's data/snapshot.json).
No figure is typed here: every number is lifted from those texts with a regex or counted from them."""
import json, re, html, os, sys
from datetime import datetime, timezone

M = "/home/claude/mock"
live = json.load(open(f"{M}/shots/live-text.json"))
ex = json.load(open(f"{M}/shots/extract.json"))
ex2 = json.load(open(f"{M}/shots/extract2.json"))
ROOT = f"{M}/canvas"
os.makedirs(f"{ROOT}/project", exist_ok=True)

B = {  # uploaded assets
    "gd": "/_blob/53771549a8e6653760be80be4248fb3c", "gm": "/_blob/7e1ea00b432595e1169a930de61aaab6",
    "now": "/_blob/7b5094021dde44f02a500ac6f6f008de", "word": "/_blob/8086272a4237b44d6377b9d5b496b473",
    "icon": "/_blob/e384dc2f8212f737e31af95b5b159151", "gt": "/_blob/b0b025649c72d866f94b5e53a131b55e",
    "any": "/_blob/5d089846f07552bfe6d8002bbf67017b", "fig": "/_blob/0fe016c74969256c75a328a1eabf4665"}
C = dict(bg="#26170B", ink="#F1EDD8", mute="#C9C3A1", hint="#9A9472", line="#4A3320", skin="#7AA820",
         skin2="#C9DB7A", on="#152006", bark="#341F0F", deep="#1D1108", red="#8E2306", redhi="#C13105", pale="#CDD68F")

def e(s):  # escape text for markup; braces as entities so the template never sees a hole
    return html.escape(s, quote=True).replace("{", "&#123;").replace("}", "&#125;")

def need(rx, s, what):
    s = s.replace("\xa0", " ").replace("\u2011", "-")
    m = re.search(rx, s)
    if not m: sys.exit(f"could not find {what} in: {s[:200]}")
    return m

# ---- figures, all lifted from the site's own text ----
stat = live["stat"][0]
srcnote = live["srcnote"][0]
asof = need(r"as of (\d+ \w+, \d\d:\d\d UTC)", srcnote, "as-of").group(1)
lede = live["lede"][0]
perhour = need(r"up to (\d+) an hour", lede, "per hour").group(1)
prob = live["prob"][0]
cl = live["cline"][0]
m = need(r"Since (\d+ \w+), (about [\d.]+ million) tokens launched on Pump\.fun\. On (\d+ \w+), (\d\d:\d\d UTC), at least ([\d,]+) of them still traded, ([\d,]+) of those more than a week old", cl, "census")
c_since, c_n, c_day, c_time, c_s, c_w = m.groups()

lp = ex2["lp"]
def pct(s): return float(s.replace("%", "").split("–")[-1])
lo = min(lp, key=lambda r: pct(r["vals"][0]["b"])); hi = max(lp, key=lambda r: pct(r["vals"][0]["b"]))
judged = [int(need(r"([\d,]+) judged", r["smalls"][1], "judged").group(1).replace(",", "")) for r in lp]
n_lp = len(lp)

hl = next(p["t"] for p in ex["how"] if p["id"] == "howl")
m = need(r"Of the ([\d,]+) launches SHED followed.*?, ([\d,]+) would count as still trading with a looser rule, (\$[\d,]+) of liquidity and (\$[\d,]+) traded in a day as CoinGecko reports them\. SHED asks for (\$[\d,]+) of each and reads the liquidity on Solana: ([\d,]+)\.", hl, "looser")
l_n, l_loose, l_liq, l_vol, b_each, l_b = m.groups()

fd = live["find"][0]
m = need(r"In an earlier week, ([\d]+ to \d+ \w+), SHED picked ([\d,]+) of (about [\d,]+) Pump\.fun launches at random and judged by trading alone: (\d+) were still trading a day later, (\d+) a week later and (\d+) after 30 days", fd, "october")
o_week, o_k, o_n, o_d1, o_d7, o_d30 = m.groups()
mon = live["month"][0]
o_judged = need(r"judged with CoinGecko data on (\d+ \w+)", mon, "october judged day").group(1)
ov = live["ovl"][0]
m = need(r"after (\d\d:\d\d UTC on \d+ \w+); 30.day figures on (\d+ \w+)", ov, "week-one dates")
w1, d30 = m.groups()
warn = need(r"Dark edge: (.*)", live["legend"][0], "warning legend").group(1)
day, speed = ex2["day"], ex2["speed"]
ends = ex["ends"][0].split("\n")
strip = ex2["strip"].replace(' class="strip" id="strip"', '')
words_now = live["words"]

GT = (f'<a href="https://www.coingecko.com/en/api?utm_source=shed&amp;utm_medium=referral" '
      f'style="display:inline-flex;align-items:center;gap:8px;min-height:44px;color:{C["ink"]};font-size:13px;text-decoration:none">'
      f'On-chain data powered by <img src="{B["gt"]}" alt="GeckoTerminal" style="height:22px;width:auto"></a>')

# ---- How we count: the site's own paragraphs, split into title and body ----
how = []
for p in ex["how"]:
    t = p["t"]
    title, _, body = t.partition(". ")
    how.append((title.strip(), body.strip()))

HELMET = f"""<helmet>
<style>
@font-face{{font-family:Anybody;src:url({B["any"]}) format("woff2");font-weight:100 900;font-stretch:50% 150%}}
@font-face{{font-family:Figtree;src:url({B["fig"]}) format("woff2");font-weight:300 900}}
body{{margin:0;background:{C["bg"]}}}
a{{color:{C["skin2"]}}}a:hover{{color:{C["ink"]}}}
.nav a{{color:{C["mute"]};text-decoration:none}}.nav a:hover{{color:{C["ink"]}}}
.lp:hover{{background:#7AA82014}}
details>summary{{list-style:none;cursor:pointer}}details>summary::-webkit-details-marker{{display:none}}
details>summary::before{{content:'';flex:none;width:7px;height:7px;margin:0 14px 2px 2px;border:solid {C["skin2"]};border-width:0 2px 2px 0;transform:rotate(-45deg);transition:transform .2s}}
details[open]>summary::before{{transform:rotate(45deg)}}
:focus-visible{{outline:3px solid {C["skin2"]};outline-offset:3px}}
html{{scroll-behavior:smooth}}
@media (prefers-reduced-motion:reduce){{html{{scroll-behavior:auto}}details>summary::before{{transition:none}}}}
@media (max-width:860px){{.hero{{display:flex!important;flex-direction:column}}.heroside{{display:contents!important}}.o2{{order:2}}.o3{{order:3}}.o4{{order:4}}}}
</style>
</helmet>"""

BTN = f"display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:999px;font:600 15px Figtree,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap"
PRI = f"{BTN};border:1.5px solid {C['skin']};background:{C['skin']};color:{C['on']}"
GHO = f"{BTN};border:1.5px solid {C['line']};background:transparent;color:{C['skin2']}"
H2 = f"margin:0 0 8px;font:600 clamp(24px,2.4vw,32px)/1.1 Anybody,sans-serif;color:{C['ink']}"
BAND = f"max-width:1400px;margin:0 auto;padding:56px max(5vw,16px);border-top:1px solid {C['line']}"
SMALL = f"font-size:13px;color:{C['mute']}"

def lp_rows(phone=False):
    out = []
    for r in lp:
        v = r["vals"][0]
        n, of = r["smalls"][1], v["smalls"][0]
        ci = v["smalls"][1].replace("\xa0", " ")
        if phone:
            out.append(f'''<button class="lp" style="display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'t t' 's v';row-gap:6px;column-gap:16px;align-items:center;width:100%;padding:12px 0;border:0;border-top:1px solid {C['line']};background:none;color:{C['ink']};font:inherit;text-align:start;cursor:pointer">
<span style="grid-area:t"><b style="display:block;font-weight:600">{e(r['name'])}</b><small style="display:block;{SMALL}">{e(n)}</small></span>
<span style="grid-area:s;display:block;max-width:200px">{r['svg']}</span>
<span style="grid-area:v;display:grid;justify-items:end;line-height:1.15"><b style="font:600 20px Anybody,sans-serif">{e(v['b'])}</b><small style="{SMALL}">{e(of)}</small><small style="font-size:13px;color:{C['hint']}">{e(ci)}</small></span>
</button>''')
        else:
            out.append(f'''<button class="lp" style="display:grid;grid-template-columns:minmax(0,1fr) 240px 120px;align-items:center;column-gap:24px;width:100%;min-height:64px;padding:10px 12px;border:0;border-top:1px solid {C['line']};background:none;color:{C['ink']};font:inherit;text-align:start;cursor:pointer">
<span><b style="display:block;font-weight:600">{e(r['name'])}</b><small style="display:block;{SMALL}">{e(n)}</small></span>
<span style="display:block">{r['svg']}</span>
<span style="display:grid;justify-items:end;line-height:1.15"><b style="font:600 20px Anybody,sans-serif">{e(v['b'])}</b><small style="{SMALL}">{e(of)}</small><small style="font-size:13px;color:{C['hint']}">{e(ci)}</small></span>
</button>''')
    return "\n".join(out)

def oct_rows(phone=False):
    out = []
    for r in ex2["mt"]:
        cells = ""
        for i, c in enumerate(r["cells"]):
            lab = ["1 day", "7 days", "30 days"][i]
            ci = c["smalls"][1].replace("\xa0", " ") if len(c["smalls"]) > 1 else ""
            first = f'<small style="display:block;font-size:12px;color:{C["hint"]}">{lab}</small>' if phone else ""
            cells += (f'<td style="padding:10px 12px 10px 0;vertical-align:top;border-top:{"0" if phone else "1px solid " + C["line"]}">{first}'
                      f'<b style="display:block;font:600 {"18" if phone else "20"}px/1.2 Anybody,sans-serif">{e(c["b"])}</b>'
                      f'<small style="display:block;{SMALL}">{e(c["smalls"][0])}</small>'
                      f'<small style="display:block;font-size:13px;color:{C["hint"]}">{e(ci)}</small></td>')
        note = r["smalls"][0]
        if phone:
            out.append(f'<tr><th colspan="3" style="text-align:start;font-weight:400;padding:12px 0 2px;border-top:1px solid {C["line"]}"><b style="display:block;font-weight:600">{e(r["name"])}</b><small style="display:block;{SMALL}">{e(note)}</small></th></tr><tr>{cells}</tr>')
        else:
            out.append(f'<tr><th scope="row" style="text-align:start;font-weight:400;width:38%;padding:10px 12px 10px 0;vertical-align:top;border-top:1px solid {C["line"]}"><b style="display:block;font-weight:600">{e(r["name"])}</b><small style="display:block;{SMALL}">{e(note)}</small></th>{cells}</tr>')
    return "\n".join(out)

def how_items(phone=False):
    out = []
    for t, b in how:
        out.append(f'''<details style="border-top:1px solid {C['line']}"><summary style="display:flex;align-items:center;min-height:52px;font:600 17px/1.3 Figtree,sans-serif;color:{C['ink']}">{e(t)}</summary>
<p style="margin:0 0 18px 23px;max-width:72ch;color:{C['mute']};font-size:15px;white-space:pre-line">{e(b)}</p></details>''')
    return "\n".join(out)

# ---- the four findings ----
F = [
    (f"Since {c_since}, {c_n} tokens launched on Pump.fun. On {c_day}, at least {c_s} still traded.",
     f"Counted at {c_time}; {c_w} of the {c_s} were more than a week old. Not a survival rate: launches and survivors are counted from different sources."),
    (f"Of the launches SHED followed, {lo['vals'][0]['b']} to {hi['vals'][0]['b']} were still trading a day later, depending on the launchpad.",
     f"Across {n_lp} launchpads, with {min(judged):,} to {max(judged):,} launches judged on each. Survival by launchpad has every row."),
    (f"A looser rule would count {l_loose} of last week's {l_n} launches as still trading. SHED's rule counts {l_b}.",
     f"Looser: {l_liq} of liquidity and {l_vol} traded in a day, as CoinGecko reports them. SHED's: {b_each} of each, with liquidity read on Solana."),
    (f"Of {o_k} Pump.fun launches picked at random from {o_week}, {o_d30} was still trading 30 days later.",
     f"A day later {o_d1} were still trading, a week later {o_d7}. Launches listed from Solana, judged by trading alone with CoinGecko data on {o_judged}."),
]

def findings(phone=False):
    big = "font:500 21px/1.25 Anybody,sans-serif;font-stretch:90%" if phone else "font:500 clamp(21px,2vw,27px)/1.25 Anybody,sans-serif;font-stretch:90%;max-width:30ch"
    items = "".join(f'<div><p style="margin:0;{big};font-variant-numeric:tabular-nums;color:{C["ink"]}">{e(a)}</p>'
                    f'<p style="margin:10px 0 0;color:{C["mute"]};font-size:15px;max-width:56ch;font-variant-numeric:tabular-nums">{e(b)}</p></div>' for a, b in F)
    return items

LABELS = "“Still trading” and “dropped off” are SHED's labels from CoinGecko data and SHED's reads of pools on Solana, not CoinGecko fields."
NOTE = f"SHED follows a sample: up to {perhour} launches an hour on each launchpad, picked by launch time, never by how they did. Live CoinGecko data as of {asof}."
READ = "Each scale is one Solana launch. It climbs the gecko's back while the token keeps trading and falls into the tail when it stops."
FOOT1 = f"Day one only for now: week-one figures start after {w1}, 30-day figures on {d30}. Bonk.fun and StonkFun run on Raydium LaunchLab, but CoinGecko lists them on their own, so each has a row. Meteora DBC leaves out Bags."
OCT_INTRO = f"Launches from {o_week}, picked at random from Solana's own launch records and judged with CoinGecko data on {o_judged}, by trading alone."
OCT_FOOT = "Where CoinGecko couldn't find some launches, a range shows both ways of counting them. Bonk.fun and StonkFun are not yet checked against launches SHED followed from birth, so read them with care."

BUILT = [
    ("CoinGecko API", "Launches from /onchain/pools/megafilter; where each trades from tokens/multi; trading history from 4-hour OHLCV; warning signs from token info; wallets from wallet PnL and trades."),
    ("Solana", "Launch lists from creation transactions, pool reserves read from accounts, a wallet's token accounts, and any Solana wallet to connect, read-only."),
    ("Code", "Open source, with setup in the README."),
]

def legend(phone=False):
    sw = "display:inline-block;width:11px;height:11px;margin:0 6px 0 0;border-radius:3px;vertical-align:-1px"
    return (f'<p style="margin:0;{SMALL};line-height:1.6">'
            f'<span style="white-space:nowrap;margin-right:14px"><i style="{sw};background:{C["red"]};box-shadow:inset 2px 2px 0 {C["redhi"]}"></i>Red: still trading</span>'
            f'<span style="white-space:nowrap;margin-right:14px"><i style="{sw};background:{C["pale"]}"></i>Pale: about to stop, or stopped</span>'
            f'<span style="white-space:nowrap"><i style="{sw};background:{C["red"]};box-shadow:inset 0 0 0 1px {C["skin"]},inset 0 0 0 3px {C["deep"]}"></i>Dark edge: {e(warn)}</span></p>')

def controls():
    return f'''<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px">
<button style="{PRI}">Replay</button>
<p style="margin:0;display:flex;align-items:baseline;gap:10px"><span style="font:600 18px Anybody,sans-serif">{e(day)}</span><span style="font-size:14px;color:{C['mute']}">{e(speed)}</span></p>
<div role="group" aria-label="Period" style="display:flex;margin-left:auto;padding:3px;gap:2px;border:1px solid {C['line']};border-radius:999px;background:{C['deep']}">
<button aria-pressed="false" style="min-height:32px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:{C['mute']};font:500 14px Figtree,sans-serif;cursor:pointer">Last day</button>
<button aria-pressed="true" style="min-height:32px;padding:0 14px;border:0;border-radius:999px;background:{C['line']};color:{C['ink']};box-shadow:inset 0 0 0 1.5px {C['skin2']};font:500 14px Figtree,sans-serif;cursor:pointer">Last week</button>
</div>
<div style="flex:1 1 100%">
<div style="display:block;width:100%;height:16px;margin:0 0 -8px">{strip.replace('<svg ', '<svg style="display:block;width:100%;height:16px" ')}</div>
<input type="range" min="0" max="100" value="100" aria-label="Playback time" style="width:100%;height:44px;margin:0;accent-color:{C['skin']}">
<div style="display:flex;justify-content:space-between;margin-top:-8px;font-size:13px;color:{C['mute']}"><span>{e(ends[0])}</span><span>{e(ends[1])}</span><span>{e(ends[2])}</span></div>
</div>
</div>'''

def wallet(phone=False):
    return f'''<div id="wallet" style="display:flex;flex-direction:column;gap:10px;padding-top:{'4' if phone else '8'}px">
<h2 style="margin:0;font:500 21px/1.25 Anybody,sans-serif;font-stretch:90%;color:{C['ink']}">Check your own wallet</h2>
<div style="display:flex;flex-wrap:wrap;gap:10px 12px">
<button style="{PRI}">Connect wallet</button>
<label style="flex:1 1 180px;display:flex"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Solana wallet address</span><input placeholder="or paste a Solana address" style="flex:1;min-width:0;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid {C['line']};background:{C['deep']};color:{C['ink']};font:16px Figtree,sans-serif"></label>
<button style="{GHO}">Show this wallet</button>
</div>
<p style="margin:0;font-size:15px;color:{C['mute']}">Its launchpad tokens become the gecko's scales. SHED only reads it and never asks you to sign. <a href="#wallet" style="white-space:nowrap">Try a sample wallet</a></p>
</div>'''

def tabs(phone=False):
    def tb(label, key, pick):
        return (f'<button aria-pressed="{{{{{key}On}}}}" onClick="{{{{{pick}}}}}" style="min-height:{"38" if phone else "34"}px;padding:0 {"10" if phone else "16"}px;border:0;border-radius:999px;'
                f'font:500 {"14" if phone else "15"}px Figtree,sans-serif;cursor:pointer;flex:{"1 1 0" if phone else "0 0 auto"};background:{{{{{key}Bg}}}};color:{{{{{key}Fg}}}};box-shadow:{{{{{key}Ring}}}}">{label}</button>')
    return (f'<div role="group" aria-label="Which launches" style="display:flex;width:{"100%" if phone else "fit-content"};margin:18px 0 6px;padding:3px;gap:2px;border:1px solid {C["line"]};border-radius:999px;background:{C["deep"]}">'
            + tb("Followed since 1 Dec", "f", "pickF") + tb("October, a month later", "o", "pickO") + '</div>')

SCRIPT = lambda w, h: f'''<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{
    const tab = (this.state && this.state.tab) || 'f';
    const on = {{bg:'{C["line"]}', fg:'{C["ink"]}', ring:'inset 0 0 0 1.5px {C["skin2"]}'}};
    const off = {{bg:'transparent', fg:'{C["mute"]}', ring:'none'}};
    const a = tab === 'f' ? on : off, b = tab === 'o' ? on : off;
    return {{
      isF: tab === 'f', isO: tab === 'o',
      fOn: tab === 'f', oOn: tab === 'o',
      fBg: a.bg, fFg: a.fg, fRing: a.ring, oBg: b.bg, oFg: b.fg, oRing: b.ring,
      pickF: () => this.setState({{tab: 'f'}}), pickO: () => this.setState({{tab: 'o'}})
    }};
  }}
}}
</script>'''

def page(title, body, w, h):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
{HELMET}
{body}
</x-dc>
{SCRIPT(w, h)}
</body>
</html>
'''

def survival(phone=False):
    intro = f"Share of the launches SHED followed that were still trading one day after launch. Pick a launchpad to light up its scales on the gecko."
    head = "" if phone else f'''<div aria-hidden="true" style="display:grid;grid-template-columns:minmax(0,1fr) 240px 120px;column-gap:24px;padding:0 12px 4px;font-size:13px;font-weight:600;color:{C['mute']}"><span>Launchpad</span><span style="display:flex;justify-content:space-between"><span>Launch</span><span>7 days</span></span><span style="text-align:end">1 day</span></div>'''
    table_box = "overflow-x:auto" if not phone else ""
    oct_head = "" if phone else f'<thead><tr><th style="text-align:start;font-size:13px;font-weight:600;color:{C["mute"]};padding:0 12px 4px 0">Launchpad</th><th style="text-align:start;font-size:13px;font-weight:600;color:{C["mute"]};padding:0 12px 4px 0">1 day</th><th style="text-align:start;font-size:13px;font-weight:600;color:{C["mute"]};padding:0 12px 4px 0">7 days</th><th style="text-align:start;font-size:13px;font-weight:600;color:{C["mute"]};padding:0 12px 4px 0">30 days</th></tr></thead>'
    return f'''<h2 style="{H2}">Survival by launchpad</h2>
<p style="margin:0;max-width:62ch;color:{C['mute']}">{e(intro)}</p>
{tabs(phone)}
<sc-if value="{{{{isF}}}}" hint-placeholder-val="{{{{true}}}}">
<div style="max-width:1004px;margin:12px {'0' if phone else '-12px'} 0;border-bottom:1px solid {C['line']}">
{head}
{lp_rows(phone)}
</div>
<p style="margin:14px 0 0;max-width:80ch;{SMALL}">{e(FOOT1)}</p>
</sc-if>
<sc-if value="{{{{isO}}}}" hint-placeholder-val="{{{{false}}}}">
<p style="margin:12px 0 0;max-width:72ch;color:{C['mute']}">{e(OCT_INTRO)}</p>
<div style="{table_box}">
<table style="width:100%;max-width:980px;margin-top:14px;border-collapse:collapse;font-variant-numeric:tabular-nums">{oct_head}<tbody>
{oct_rows(phone)}
</tbody></table>
</div>
<p style="margin:14px 0 0;max-width:80ch;{SMALL}">{e(OCT_FOOT)}</p>
</sc-if>
<div style="display:flex;flex-wrap:wrap;align-items:center;gap:0 16px;margin-top:6px;{SMALL}"><a href="#how" style="display:inline-flex;align-items:center;min-height:44px">How we count</a>{GT}</div>'''

def built(phone=False):
    cols = "minmax(0,1fr)" if phone else "repeat(auto-fit,minmax(min(100%,300px),1fr))"
    items = ""
    for t, b in BUILT:
        link = ""
        if t == "Code":
            link = f'<a href="https://github.com/atomiquest/shed" style="display:inline-flex;align-items:center;min-height:44px">github.com/atomiquest/shed</a>'
        if t == "CoinGecko API":
            link = f'<a href="https://www.coingecko.com/en/api?utm_source=shed&amp;utm_medium=referral" style="display:inline-flex;align-items:center;min-height:44px">Data powered by CoinGecko API</a>'
        items += f'<div><h3 style="margin:0 0 4px;font:600 15px Figtree,sans-serif;color:{C["ink"]}">{t}</h3><p style="margin:0;font-size:14px;color:{C["mute"]};max-width:46ch">{e(b)}</p>{link}</div>'
    return f'''<footer style="{BAND.replace('56px', '40px')}">
<h2 style="margin:0 0 16px;font:600 20px/1.2 Anybody,sans-serif;color:{C['ink']}">Built with</h2>
<div style="display:grid;grid-template-columns:{cols};gap:20px 48px">{items}</div>
<p style="margin:24px 0 0;font-size:14px;color:{C['mute']}">Built for the Long Tail hackathon on Solana.</p>
</footer>'''

NAV = [("The gecko", "#gecko"), ("What SHED found", "#findings"), ("Survival", "#survival"), ("How we count", "#how")]

# ================= desktop page =================
def desktop(H):
    nav = "".join(f'<a href="{h}" style="display:inline-flex;align-items:center;min-height:44px">{t}</a>' for t, h in NAV)
    body = f'''<div style="background:{C['bg']};color:{C['ink']};font:16px/1.55 Figtree,system-ui,sans-serif">
<header style="position:sticky;top:0;z-index:5;background:#26170BF5;border-bottom:1px solid {C['line']}">
<div style="max-width:1400px;margin:0 auto;padding:6px max(5vw,16px);display:flex;flex-wrap:wrap;align-items:center;gap:6px 28px">
<a href="#gecko" aria-label="SHED, back to the gecko" style="display:inline-flex;align-items:center;min-height:44px"><img src="{B['icon']}" alt="" style="width:30px;height:30px"></a>
<nav class="nav" aria-label="Sections" style="display:flex;flex-wrap:wrap;gap:0 26px;flex:1 1 auto;font:500 15px Figtree,sans-serif">{nav}</nav>
<a href="https://github.com/atomiquest/shed" style="{GHO};min-height:40px;padding:0 16px;font-size:14px">Code on GitHub</a>
<a href="#wallet" style="{PRI};min-height:40px;padding:0 18px;font-size:14px">Check your wallet</a>
</div>
</header>
<section id="gecko" class="hero" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:0 clamp(24px,4vw,56px);max-width:1400px;margin:0 auto;padding:0 max(5vw,16px) 40px">
<div class="heroside" style="display:flex;flex-direction:column;gap:18px;padding:36px 0 0">
<div class="o1">
<h1 style="margin:0 0 16px"><img src="{B['word']}" alt="SHED" style="display:block;width:min(100%,486px);height:auto;margin-left:-11px"></h1>
<p style="margin:0 0 8px;font:500 21px/1.25 Anybody,sans-serif;font-stretch:90%;color:{C['ink']}">{e(prob)}</p>
<p style="margin:0;max-width:48ch;font-size:17px;color:{C['mute']}">{e(READ)}</p>
</div>
<div class="o1" style="display:flex;flex-direction:column;align-items:flex-start;gap:14px">
<p style="margin:0;font:500 clamp(22px,2.5vw,34px)/1.18 Anybody,sans-serif;font-stretch:90%;max-width:36ch;text-wrap:balance;font-variant-numeric:tabular-nums">{e(stat)}</p>
<button style="{GHO}">Share this gecko</button>
</div>
<div class="o3" style="display:flex;flex-direction:column;gap:8px">
{controls()}
<p style="margin:0;max-width:62ch;{SMALL}">{e(NOTE)} <a href="#how" style="white-space:nowrap">How we count</a></p>
</div>
<div class="o4">{wallet()}</div>
</div>
<figure class="o2" style="margin:0;padding-top:16px">
<img src="{B['gd']}" alt="The gecko on its tree: five red scales on its back still trading, its pale tail holding dead tokens, and dropped tail ends at the foot of the tree" style="display:block;width:100%;height:auto;border-radius:16px">
<figcaption style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0 12px;padding-top:8px">{legend()}{GT}</figcaption>
</figure>
</section>
<section id="findings" style="{BAND}">
<h2 style="{H2}">What SHED found</h2>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:40px 56px;margin-top:24px">{findings()}</div>
<div style="display:flex;flex-wrap:wrap;align-items:center;gap:0 16px;margin-top:24px;{SMALL}"><span>{e(LABELS)}</span><a href="#how" style="display:inline-flex;align-items:center;min-height:44px">How we count</a>{GT}</div>
</section>
<section id="survival" style="{BAND}">
{survival()}
</section>
<section id="how" style="{BAND}">
<h2 style="{H2}">How we count</h2>
<p style="margin:0 0 18px;max-width:62ch;color:{C['mute']}">Every rule behind the figures, in one place. Open any of them.</p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:0 56px;align-items:start">{how_items()}</div>
</section>
{built()}
</div>'''
    return page("SHED, proposed page", body, 1440, H)

# ================= phone =================
def phone(H):
    nav = "".join(f'<a href="{h}" style="display:inline-flex;align-items:center;min-height:44px;flex:none">{t}</a>' for t, h in NAV)
    body = f'''<div style="width:390px;min-height:{H}px;background:{C['bg']};color:{C['ink']};font:16px/1.55 Figtree,system-ui,sans-serif;overflow:hidden">
<header style="border-bottom:1px solid {C['line']};background:{C['bg']}">
<div style="display:flex;align-items:center;gap:10px;padding:6px 16px 0">
<a href="#gecko" aria-label="SHED, back to the gecko" style="display:inline-flex;align-items:center;min-height:44px"><img src="{B['icon']}" alt="" style="width:28px;height:28px"></a>
<a href="https://github.com/atomiquest/shed" style="{GHO};min-height:40px;padding:0 14px;font-size:14px;margin-left:auto">GitHub</a>
<a href="#wallet" style="{PRI};min-height:40px;padding:0 16px;font-size:14px">Check your wallet</a>
</div>
<nav class="nav" aria-label="Sections" style="display:flex;gap:0 20px;overflow-x:auto;padding:0 16px;font:500 15px Figtree,sans-serif;white-space:nowrap">{nav}</nav>
</header>
<section id="gecko" style="padding:16px 16px 0">
<h1 style="margin:0 0 12px"><img src="{B['word']}" alt="SHED" style="display:block;width:252px;height:auto;margin-left:-5px"></h1>
<p style="margin:0 0 4px;font:500 17px/1.25 Anybody,sans-serif;font-stretch:90%">{e(prob)}</p>
<p style="margin:0;font-size:15px;color:{C['mute']}">{e(READ)}</p>
<p style="margin:12px 0 10px;font:500 20px/1.2 Anybody,sans-serif;font-stretch:86%;font-variant-numeric:tabular-nums">{e(stat)}</p>
<button style="{GHO}">Share this gecko</button>
</section>
<figure style="margin:14px 0 0">
<img src="{B['gm']}" alt="The gecko on its tree, as on a phone" style="display:block;width:390px;height:auto">
<figcaption style="padding:8px 16px 0;display:flex;flex-direction:column;align-items:flex-start">{legend(True)}{GT}</figcaption>
</figure>
<section style="padding:4px 16px 0;display:flex;flex-direction:column;gap:8px">
{controls()}
<p style="margin:0;{SMALL}">{e(NOTE)} <a href="#how">How we count</a></p>
</section>
<section style="padding:20px 16px 32px">{wallet(True)}</section>
<section id="findings" style="padding:32px 16px;border-top:1px solid {C['line']}">
<h2 style="margin:0 0 18px;font:600 24px/1.1 Anybody,sans-serif">What SHED found</h2>
<div style="display:flex;flex-direction:column;gap:28px">{findings(True)}</div>
<p style="margin:22px 0 0;{SMALL}">{e(LABELS)} <a href="#how">How we count</a></p>
{GT}
</section>
<section id="survival" style="padding:32px 16px;border-top:1px solid {C['line']}">
{survival(True)}
</section>
<section id="how" style="padding:32px 16px;border-top:1px solid {C['line']}">
<h2 style="margin:0 0 6px;font:600 24px/1.1 Anybody,sans-serif">How we count</h2>
<p style="margin:0 0 12px;color:{C['mute']};font-size:15px">Every rule behind the figures, in one place. Open any of them.</p>
{how_items(True)}
</section>
{built(True).replace('max(5vw,16px)', '16px')}
</div>'''
    return page("SHED, proposed page on a phone", body, 390, H)

def now(H):
    body = f'''<div style="width:1440px;height:{H}px;background:{C['bg']}"><img src="{B['now']}" alt="The live page on 4 Dec: hero, census band, survival by launchpad, A month later, and How we count, about {words_now:,} words" style="display:block;width:1440px;height:{H}px"></div>'''
    return page("SHED, the page now", body, 1440, H)

# ---- word count of the proposed page as first seen (closed folds and the second tab left out) ----
def visible_words(src):
    s = re.sub(r"<script.*?</script>|<helmet>.*?</helmet>", " ", src, flags=re.S)
    s = re.sub(r"(<details[^>]*>\s*<summary[^>]*>.*?</summary>).*?</details>", r"\1", s, flags=re.S)
    s = re.sub(r'<sc-if value="\{\{isO\}\}".*?</sc-if>', " ", s, flags=re.S)
    s = re.sub(r"<svg.*?</svg>", " ", s, flags=re.S)
    s = re.sub(r'<input[^>]*placeholder="([^"]*)"[^>]*>', r" \1 ", s)
    s = re.sub(r'alt="[^"]*"', "", s)
    s = re.sub(r'<span style="position:absolute[^>]*>[^<]*</span>', " ", s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return len(s.split())

if __name__ == "__main__":
    DH, PH = int(sys.argv[1]), int(sys.argv[2])
    NH = 3365
    d = desktop(DH); p = phone(PH); n = now(NH)
    open(f"{ROOT}/project/Main.dc.html", "w").write(d)
    open(f"{ROOT}/project/Phone.dc.html", "w").write(p)
    open(f"{ROOT}/project/Now.dc.html", "w").write(n)
    wd = visible_words(d)
    print("words proposed (desktop, as first seen):", wd, " now:", words_now)
    print("chars", len(d), len(p), len(n))
    X2 = 1440 + 80; XN = X2 + 1440 + 60; XP = XN + 360 + 60
    notes_y = [0, 140, None, None, None]
    canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")},
              "title": "SHED site rework mockup", "launch": {"view": "canvas"}, "pages": [],
              "boards": {
                  "Main.dc.html": {"x": X2, "y": 0, "w": 1440, "h": DH, "title": f"Proposed: about {round(wd, -1):,} words on first look", "expand": "fill", "is_interactive": True},
                  "Now.dc.html": {"x": 0, "y": 0, "w": 1440, "h": NH, "title": f"Now (live, 4 Dec): about {round(words_now, -1):,} words"},
                  "Phone.dc.html": {"x": XP, "y": 0, "w": 390, "h": PH, "title": "Proposed, on a phone", "is_interactive": True}},
              "order": ["Now.dc.html", "Main.dc.html", "Phone.dc.html"],
              "notes": {
                  "t": {"x": 0, "y": -300, "text": "SHED page: now and proposed", "kind": "title1", "maxW": XP + 390},
                  "n1": {"x": XN, "y": 0, "w": 340, "fill": "green", "text": "Top bar: the four parts of the page, GitHub for judges, and a wallet button that jumps to the check."},
                  "n2": {"x": XN, "y": 230, "w": 340, "fill": "green", "text": "First screen: the problem line, one sentence on reading the gecko, the live sentence, playback and the wallet. The October paragraph moves to What SHED found; the sample rules shrink to one small line."},
                  "n3": {"x": XN, "y": 1090, "w": 340, "fill": "green", "text": "New band: the four facts a judge should leave with, one note each. The census band and the October line live here now. The labels note appears once."},
                  "n4": {"x": XN, "y": 1790, "w": 340, "fill": "green", "text": "Row notes become one footnote; the 130-word note moves to How we count. A month later becomes the second tab: click it."},
                  "n5": {"x": XN, "y": 2540, "w": 340, "fill": "green", "text": "Every rule and caveat, once, in folds: the same text as today's How we count."},
                  "n6": {"x": XN, "y": 3050, "w": 340, "fill": "green", "text": "Built with: what a judge looks for in the README, on the page too."}},
              "designSystems": []}
    json.dump(canvas, open(f"{ROOT}/project/canvas.json", "w"), indent=1, ensure_ascii=False)
    print("ok")
