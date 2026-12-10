// An earlier render, not posted: the demo on X is a 1:07 cut rendered outside the repo (docs/demo.md).
// Renders the demo video from the live site, frame by frame on the page's own clock: no screen recording, no audio.
//   captures/demo/shed-demo.mp4    1,920 x 1,080, 30 fps, H.264, exactly 176.0 s, no audio track
//   captures/demo/slots.json       every figure the captions carry, read from the page in the same run
//   captures/demo/shots.txt        the shot list with each shot's start time (from the video's first frame)
//   captures/demo/page.mp4         the page alone (1,920 x 960), before captions and the end card
//
// Run from the repo root:  node scripts/demo-video.mjs
// Options: --base <url> (default https://shedgecko.app/?gecko=classic), --out <dir> (default captures/demo),
//   --token BCAT (the symbol of the launch checked in shot 10: a launch SHED follows, looked up in the page's own
//   snapshot, so its address is never written anywhere), --to <secs> (render the page only up to then, for a test),
//   --encode-only (re-make shed-demo.mp4 from page.mp4 and slots.json, e.g. after a caption changes).
//
// How. The page is opened at 1,440 x 720 CSS px with a device scale of 4/3, so each screenshot is 1,920 x 960; a band
// of the page's own background colour under it holds the captions, so a caption never covers the data. As in
// scripts/capture.mjs, a small hook is added to the page in memory only (index.html is never changed): the animation loop
// waits, and the script runs the page's own frame() once per video frame. Clicks are real Playwright input; a pointer is
// drawn into the page so it shows in the frames. Captions come from scripts/demo-captions.json (the storyteller's words);
// their slots in square brackets are filled with figures read from the page during the run, never typed. The end card is
// drawn in the page's fonts and colours. The music (atomiquest's track, added afterwards by OG SHED) starts at 0:00, so
// every time here is from the video's first frame; clicks and cuts land on the track's downbeats (DOWNBEATS below), and
// the tail ends breaking off and the ants are moved onto downbeats by stretching the playback's time between them.
import {createRequire} from 'node:module';
import {spawn, spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {unpackSnapshot} from '../lib/snapshot-format.js';

const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => {const i = process.argv.indexOf('--' + name); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def};
const flag = name => process.argv.includes('--' + name);
const BASE = new URL(arg('base', 'https://shedgecko.app/?gecko=classic'));
if (!BASE.searchParams.has('gecko')) BASE.searchParams.set('gecko', 'classic');
const OUT = path.resolve(arg('out', path.join(ROOT, 'captures', 'demo')));
const SYMBOL = arg('token', 'BCAT');
mkdirSync(OUT, {recursive: true});

const FPS = 30, W = 1440, H = 720, SCALE = 4 / 3, VW = 1920, VH = 1080, PH = 960;
const LENGTH = 176.0, ENDCARD = 169.48, FRAMES = Math.round(LENGTH * FPS), PAGE_FRAMES = Math.round(ENDCARD * FPS);
const TO = Math.min(ENDCARD, +arg('to', ENDCARD));
const fr = t => Math.round(t * FPS);
// the track's downbeats (seconds from the first frame)
const DOWNBEATS = [7.59, 10.22, 12.84, 15.44, 18.07, 20.67, 23.29, 25.94, 28.54, 31.16, 33.78, 36.41, 39.01, 41.63, 44.28, 46.88, 49.48,
  52.11, 54.71, 57.33, 59.95, 62.58, 65.11, 67.62, 70.24, 72.86, 75.47, 78.11, 80.74, 83.34, 85.96, 88.58, 91.21, 93.83, 96.46, 99.08,
  101.70, 104.33, 106.95, 109.55, 112.18, 114.82, 117.45, 120.05, 122.69, 125.30, 127.92, 130.54, 133.10, 135.67, 138.60, 141.15,
  143.73, 146.29, 148.84, 151.42, 154.04, 156.66, 158.96, 161.59, 164.21, 166.84, 169.48, 172.11, 174.73];
const SHOTS = [
  [0.00, 'The first screen, paused: the tagline'], [7.59, 'Play: the playback starts, scales appear and climb'],
  [23.29, 'Scales climb, marks turn red, some go pale and fall into the tail'], [46.88, 'A tail end breaks off; the ants carry an end away'],
  [62.58, 'The end of the playback and its counts; 70.24 zoom on the marks; 75.47 "Share this gecko" and its card'],
  [85.96, '"What SHED found": liquidity at the 24-hour mark'], [96.46, 'Survival by launchpad; 104.33 tap Pump.fun\'s gecko, the big scene plays it'],
  [114.82, 'Cut to the wallet block'], [117.45, '"a sample wallet": its gecko and its playback'],
  [133.10, 'A token address pasted; 135.67 Check; its card'], [151.42, '"Built with": the endpoints'],
  [164.21, 'Back to the gecko and its credit'], [169.48, 'End card'],
];
const CAPTIONS = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'demo-captions.json'), 'utf8'));
const ffmpeg = ['ffmpeg'].find(f => spawnSync(f, ['-version']).status === 0);
if (!ffmpeg) throw new Error('needs ffmpeg with libx264 on the PATH');

// ---------- the hook (as scripts/capture.mjs, plus a way to read and set the page's own variables) ----------
// performance.now() follows the stepped clock too: the page times its zoom glide with it, and the stepped clock runs
// behind real time (each frame takes longer than 1/30 s to render)
const HOOK = `window.__cap={step(ms){window.__vt=last+ms;window.__capGo=1;try{frame(window.__vt)}finally{window.__capGo=0}},ev(s){return eval(s)}};
{const r=performance.now.bind(performance);performance.now=()=>window.__vt!==undefined?window.__vt:r()}\n`;
const PATCHES = [
  ['function frame(now){', 'function frame(now){if(window.__capHold&&!window.__capGo)return;'],
  ['/* ---------- loop ---------- */', HOOK + '/* ---------- loop ---------- */'],
];
// the pointer, drawn into the page (inside an open dialog when there is one, which sits above everything else)
const POINTER = `(()=>{const d=document.createElement('div');d.id='__ptr';d.style.cssText='position:fixed;left:0;top:0;width:28px;height:36px;z-index:2147483647;pointer-events:none;transform-origin:2px 2px;transition:none';
 d.innerHTML='<svg width="28" height="36" viewBox="0 0 28 36"><path d="M2 2 L2 28 L9 22 L14 33 L19 31 L14 20 L23 20 Z" fill="#fff8e6" stroke="#1b130c" stroke-width="2.2" stroke-linejoin="round"/></svg>';
 document.body.appendChild(d);window.__ptr=(x,y,s)=>{const h=document.querySelector('dialog[open]')||document.body;if(d.parentNode!==h)h.appendChild(d);d.style.left=x+'px';d.style.top=y+'px';d.style.transform='scale('+s+')'}})()`;

const errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function renderPage() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({viewport: {width: W, height: H}, deviceScaleFactor: SCALE, reducedMotion: 'no-preference'});
  await ctx.route('**/_vercel/**', r => r.fulfill({status: 200, contentType: 'text/javascript', body: ''}));
  await ctx.route('https://gc.zgo.at/**', r => r.fulfill({status: 200, contentType: 'text/javascript', body: ''}));
  await ctx.addInitScript(() => {window.__capHold = 1});
  await ctx.route(u => u.origin === BASE.origin && (u.pathname === BASE.pathname || u.pathname.endsWith('/index.html')), async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    let html = await res.text();
    for (const [a, b] of PATCHES) {
      if (html.split(a).length !== 2) throw new Error(`index.html changed: expected exactly one "${a}"`);
      html = html.replace(a, () => b);
    }
    await route.fulfill({response: res, body: html});
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {if (m.type() === 'error') errors.push(m.text())});
  await page.goto(BASE.href);
  await page.waitForFunction(() => window.__cap && window.__cap.ev('typeof P_END==="number"&&P_END>0'), null, {timeout: 60000});
  await page.evaluate(() => document.fonts.ready);
  const ev = s => page.evaluate(s => window.__cap.ev(s), s);
  const step = ms => page.evaluate(ms => {const k = Math.max(1, Math.ceil(ms / 25 - 1e-9)); for (let i = 0; i < k; i++) window.__cap.step(ms / k)}, ms);
  for (let i = 0; i < 10; i++) await step(1000 / FPS);
  // paused at the start: the back bare, the tail empty, the button reads Play
  await ev(`started=true;playing=false;pX=-Infinity;p=0;T=0;slider.value=0;label()`);
  for (let i = 0; i < 10; i++) await step(1000 / FPS);
  if (!/^play$/i.test((await page.textContent('#play')).trim())) throw new Error('the play button does not read Play');
  await page.evaluate(POINTER);

  // the snapshot this page loaded: the token for shot 10, found by its symbol (never written anywhere)
  const res = await page.request.get(new URL('data/snapshot.json', BASE).href);
  const snap = unpackSnapshot(await res.json());
  const tok = snap.tokens.find(t => t.s === SYMBOL);
  if (!tok) throw new Error(`no token with symbol ${SYMBOL} in the snapshot`);

  // the playback's time, stretched so each tail end that breaks off, and each start of the ants, lands on a downbeat
  const P_END = await ev('P_END');
  const drops = await ev('DROPS.map(c=>[c.drop,c.e0])');
  const A = 7.59, Z = 62.58, k = (Z - A) / P_END;
  const events = [...drops.map(d => d[0]), ...drops.map(d => d[1]).filter(e => e > 0 && e < P_END - .5)].sort((a, b) => a - b);
  const anchors = [[0, A]];
  for (const e of events) {
    const u = A + e * k, beat = DOWNBEATS.filter(b => b > A + 1 && b < Z - 1).reduce((a, b) => Math.abs(b - u) < Math.abs(a - u) ? b : a, Infinity);
    const [pe, te] = anchors[anchors.length - 1];
    if (Math.abs(beat - u) < 2 && beat > te + .5 && e > pe + .2) anchors.push([e, beat]);
  }
  anchors.push([P_END, Z]);
  const pAt = t => {
    if (t <= A) return 0; if (t >= Z) return P_END;
    for (let i = 1; i < anchors.length; i++) if (t <= anchors[i][1]) {const [p0, t0] = anchors[i - 1], [p1, t1] = anchors[i]; return p0 + (p1 - p0) * (t - t0) / (t1 - t0)}
    return P_END;
  };

  // where things are, in CSS px
  const box = async sel => page.evaluate(sel => {const e = typeof sel === 'string' ? document.querySelector(sel) : null; if (!e) return null; const r = e.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top, left: r.left}}, sel);
  const lpBox = name => page.evaluate(name => {const b = [...document.querySelectorAll('#lpgs .lpgb')].find(e => e.textContent.includes(name)); if (!b) return null; const r = b.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height * .38}}, name);
  const scrollToY = y => page.evaluate(y => scrollTo({top: y, behavior: 'instant'}), y);
  const scrollToEl = (sel, off = 70) => page.evaluate(([sel, off]) => {const e = document.querySelector(sel); scrollTo({top: e.getBoundingClientRect().top + scrollY - off, behavior: 'instant'})}, [sel, off]);

  // the pointer: where it is, and a glide to a target between two times
  let ptr = {x: 980, y: 560}, glide = null, press = 0;
  const glideTo = (target, t0, t1) => {glide = {from: {...ptr}, to: target, t0, t1}};
  const ease = u => u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
  const click = async target => {ptr = {...target}; glide = null; await page.mouse.move(ptr.x, ptr.y); await page.mouse.click(ptr.x, ptr.y); press = 5; await page.mouse.move(2, H - 2)};

  const slots = {};
  const readSlots = {
    perHour: async () => {const m = (await page.textContent('#src1')).match(/up to ([\d,]+) launch/); if (!m) throw new Error('no "up to N launches an hour" line'); slots.PER_HOUR = m[1]},
    counts: async () => {
      slots.PERIOD = await ev('PERD?PERD.lead:""');
      slots.FOLLOWED = (await page.textContent('#nn')).trim();
      slots.STILL = (await page.textContent('#nr-r b')).trim();
      slots.DROPPED = (await page.textContent('#nr-d b').catch(() => '')).trim();
    },
    day: async () => {const m = (await page.textContent('#f5f')).match(/([\d,]+)\s+of\s+([\d,]+)/); if (!m) throw new Error('the 24-hour finding has no "k of n"'); slots.DAY_HELD = m[1]; slots.DAY_KEPT = m[2]},
  };

  // ffmpeg takes the frames as they come (no frames on disk)
  const pageMp4 = path.join(OUT, 'page.mp4');
  const enc = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', pageMp4], {stdio: ['pipe', 'inherit', 'inherit']});
  const done = new Promise((ok, no) => enc.on('close', c => c === 0 ? ok() : no(new Error('ffmpeg (page) failed'))));
  const write = buf => new Promise(ok => enc.stdin.write(buf) ? ok() : enc.stdin.once('drain', ok));

  let mode = 'idle', fit = null;
  const last = Math.min(PAGE_FRAMES, fr(TO));
  const t0real = Date.now();
  for (let f = 0; f < last; f++) {
    const t = f / FPS, is = x => f === fr(x);
    // ---- what happens at this frame ----
    if (f === 0) {await readSlots.perHour(); ptr = {x: 640, y: 560}}
    if (is(5.2)) glideTo(await box('#play'), 5.2, 7.3);
    if (is(7.59)) {await click(await box('#play')); mode = 'main'}
    if (is(8.6)) glideTo({x: 610, y: 622}, 8.6, 10.0);
    if (is(62.58)) {mode = 'idle'}
    if (is(63.2)) await readSlots.counts();
    if (is(67.62)) {const s = await box('#stage'); glideTo({x: s.left + s.w * .5, y: s.top + s.h * .33}, 67.62, 70.0)}
    if (is(70.24)) {await page.mouse.move(ptr.x, ptr.y); await page.mouse.dblclick(ptr.x, ptr.y); press = 5; await page.mouse.move(2, H - 2)}
    if (is(72.86)) glideTo(await box('#gcard'), 72.86, 75.3);
    if (is(75.47)) await click(await box('#gcard'));
    if (is(77.0)) glideTo({x: 1380, y: 660}, 77.0, 78.4);
    if (is(85.96)) {
      await page.keyboard.press('Escape');
      for (let i = 0; i < 3; i++) await page.evaluate(() => {const z = document.querySelector('#zout'); if (z.getAttribute('aria-disabled') !== 'true') z.click()});
      await scrollToEl('#findings', 64); await readSlots.day(); ptr = {x: 1330, y: 640};
    }
    if (is(96.46)) {await page.evaluate(() => document.querySelector('#lpg').scrollIntoView({block: 'center', behavior: 'instant'})); ptr = {x: 1330, y: 660}}
    if (is(99.08)) glideTo(await lpBox('Pump.fun'), 99.08, 104.0);
    if (is(104.33)) {await click(await lpBox('Pump.fun')); mode = 'fit'; fit = 113.6}
    if (is(106.0)) glideTo({x: 610, y: 622}, 106.0, 107.5);
    if (is(114.82)) {mode = 'idle'; await page.evaluate(() => document.querySelector('#wcheck').scrollIntoView({block: 'center', behavior: 'instant'})); ptr = {x: 900, y: 600}}
    if (is(115.2)) glideTo(await box('#demo'), 115.2, 117.2);
    if (is(117.45)) {await click(await box('#demo')); mode = 'fit'; fit = 131.5}
    if (is(119.0)) glideTo({x: 610, y: 622}, 119.0, 120.5);
    if (is(133.10)) {
      mode = 'idle'; await page.keyboard.press('Escape');
      await page.evaluate(() => document.querySelector('#wcheck').scrollIntoView({block: 'center', behavior: 'instant'}));
      await page.fill('#addr', tok.m); ptr = await box('#addr'); ptr.x += 120;
    }
    if (is(133.6)) glideTo(await box('#wform .wgo'), 133.6, 135.5);
    if (is(135.67)) await click(await box('#wform .wgo'));
    if (is(137.5)) glideTo({x: 1390, y: 680}, 137.5, 139.0);
    if (is(151.42)) {await page.keyboard.press('Escape'); await scrollToEl('#built', 64); ptr = {x: 1330, y: 640}}
    if (is(164.21)) {
      for (const sel of ['#back', '#vgb']) await page.evaluate(sel => {const b = document.querySelector(sel); if (b && b.offsetParent && !b.closest('[hidden]')) b.click()}, sel);
      for (let i = 0; i < 5; i++) await step(1000 / FPS);
      await ev(`playing=false;started=true;pX=Infinity;T=DAYS;p=P_END;slider.value=T;label()`);
      await scrollToY(0); ptr = {x: 1100, y: 600};
    }
    if (is(165.2)) glideTo(await box('#srcattr'), 165.2, 167.4);

    // ---- the page's clock ----
    if (mode === 'main') {
      const target = pAt(t), now = await ev('p');
      await step(Math.max(0, (target - now) * 1000));
    } else if (mode === 'fit') {
      const [p, pe, pl] = await ev('[p,P_END,playing]');
      const left = Math.max(1, fr(fit) - f);
      await step(pl && p < pe ? Math.max(1000 / FPS, (pe - p) * 1000 / left) : 1000 / FPS);
    } else await step(1000 / FPS);

    // ---- the pointer ----
    if (glide) {const u = Math.min(1, Math.max(0, (t - glide.t0) / (glide.t1 - glide.t0))), e = ease(u); ptr = {x: glide.from.x + (glide.to.x - glide.from.x) * e, y: glide.from.y + (glide.to.y - glide.from.y) * e}; if (u >= 1) glide = null}
    await page.evaluate(([x, y, s]) => window.__ptr(x, y, s), [ptr.x, ptr.y, press ? .86 : 1]);
    if (press) press--;
    await write(await page.screenshot({type: 'png'}));
    if (f % 300 === 0) console.log(`${(t).toFixed(1)} s (frame ${f}), ${Math.round((Date.now() - t0real) / 1000)} s so far`);
  }
  enc.stdin.end();
  await done;
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector('h1')).color);
  await browser.close();
  console.log(`page: ${last} frames; playback ${P_END.toFixed(2)} s stretched over ${A}–${Z} s, anchors ${anchors.map(([p, t]) => `${p.toFixed(2)}→${t}`).join(', ')}`);
  writeFileSync(path.join(OUT, 'slots.json'), JSON.stringify({...slots, BG: bg, INK: ink}, null, 1));
}

// ---------- captions and the end card, drawn in the page's fonts and colours ----------
async function renderCards(slots) {
  const fill = s => s.replace(/\[([A-Z_]+)\]/g, (m, k) => {if (!(k in slots) || !slots[k]) throw new Error(`no figure for ${m}`); return slots[k]});
  const css = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,400..900&family=Figtree:wght@400..700&display=block" rel="stylesheet">
<style>html,body{margin:0;background:${slots.BG};color:${slots.INK};font-family:Figtree,sans-serif;font-variant-numeric:tabular-nums}
.cap{width:${VW}px;height:${VH - PH}px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:34px;font-weight:500;line-height:1.3;letter-spacing:.005em;white-space:pre-line}
.end{width:${VW}px;height:${VH}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;text-align:center}
.end img{width:620px}.end .u{font:600 60px/1.1 Anybody,sans-serif;font-stretch:90%}.end .g{font-size:40px;opacity:.92}.end .c{font-size:30px;margin-top:40px;display:flex;align-items:center;gap:14px}.end .c .gt{width:auto;height:40px}.end .i{font-size:26px;opacity:.7}</style>`;
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: VW, height: VH}, deviceScaleFactor: 1});
  const files = [];
  for (const c of CAPTIONS) {
    if (c.id === 'endcard') continue;
    const text = fill(c.text || '');
    if (!text.trim()) continue;
    await page.setContent(`<!doctype html><html><head>${css}</head><body><div class="cap">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    const f = path.join(OUT, `cap-${c.id}.png`);
    await page.locator('.cap').screenshot({path: f});
    files.push({...c, text, file: f});
  }
  const end = CAPTIONS.find(c => c.id === 'endcard');
  const [u, g, cr, ind] = end.text.split('\n');
  // the credit: "On-chain data powered by" with the official GeckoTerminal lockup (assets/GT-Lockup-1.svg, unmodified) in
  // place of the word, as everywhere SHED credits onchain data
  const gt = Buffer.from(readFileSync(path.join(ROOT, 'assets', 'GT-Lockup-1.svg'))).toString('base64');
  const credit = cr.replace(/GeckoTerminal\s*$/, `<img class="gt" src="data:image/svg+xml;base64,${gt}" alt="GeckoTerminal">`);
  const logo = readFileSync(path.join(ROOT, 'assets', 'shed-wordmark-on-bark.svg'), 'utf8');
  await page.setContent(`<!doctype html><html><head>${css}</head><body><div class="end"><img src="data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}" alt=""><div class="u">${u}</div><div class="g">${g}</div><div class="c">${credit}</div><div class="i">${ind}</div></div></body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const endFile = path.join(OUT, 'endcard.png');
  await page.screenshot({path: endFile});
  await browser.close();
  return {caps: files, endFile};
}

function encodeFinal({caps, endFile}, bg) {
  const out = path.join(OUT, 'shed-demo.mp4');
  const hex = bg.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
  const inputs = ['-i', path.join(OUT, 'page.mp4')];
  for (const c of caps) inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(LENGTH), '-i', c.file);
  inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(LENGTH), '-i', endFile);
  const endIdx = caps.length + 1;
  // the page, padded with the caption band; each caption from its start to its end; the end card from 169.48 s
  let g = `[0:v]fps=${FPS},tpad=stop_mode=clone:stop_duration=${LENGTH},trim=end_frame=${FRAMES},setpts=N/${FPS}/TB,pad=${VW}:${VH}:0:0:color=0x${hex}[b0]`, last = 'b0';
  caps.forEach((c, i) => {const a = fr(c.start), b = fr(c.end) - 1; g += `;[${last}][${i + 1}:v]overlay=0:${PH}:enable='between(n,${a},${b})'[b${i + 1}]`; last = `b${i + 1}`});
  g += `;[${last}][${endIdx}:v]overlay=0:0:enable='gte(n,${PAGE_FRAMES})',format=yuv420p[v]`;
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', g, '-map', '[v]', '-an',
    '-frames:v', String(FRAMES), '-r', String(FPS), '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', out], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error('ffmpeg (final) failed: ' + r.stderr.slice(0, 600));
  return out;
}

if (!flag('encode-only')) await renderPage();
const slots = JSON.parse(readFileSync(path.join(OUT, 'slots.json'), 'utf8'));
if (TO >= ENDCARD || flag('encode-only')) {
  const cards = await renderCards(slots);
  const out = encodeFinal(cards, slots.BG);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames:format=duration', '-of', 'compact', out], {encoding: 'utf8'}).stdout.trim();
  writeFileSync(path.join(OUT, 'shots.txt'), SHOTS.map(([t, s], i) => `${String(i + 1).padStart(2)}  ${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}  ${s}`).join('\n') + '\n');
  console.log(`wrote ${path.relative(process.cwd(), out)}\n${probe}`);
}
console.log('slots: ' + JSON.stringify(slots));
if (errors.length) {console.error(`page errors (${errors.length}):\n` + errors.slice(0, 10).join('\n')); process.exit(1)}
console.log('no page errors');
