// Makes the submission's images from the live site, all into captures/ (gitignored; nothing here is committed):
//   end-1440.png        the end of the playback at 1,440 wide, the whole scene down to its attribution
//   findings-1440.png   "What SHED found" at 1,440 wide
//   token-card.png      a token card, exactly as "Save image" gives it (1,200 x 630)
//   sample-wallet.png   the sample wallet's card (made-up tokens; the README says so)
//   share-1280x640.png  GitHub's social preview: the first screen at the end of the playback, under 1 MB
//   tail-end.gif        a tail end breaking off in the "Last day" playback, about 800 x 900 and 4 s, for the README
//   tail-frames/        its frames as PNG (about 50 MB)
//   x-clip.mp4          the playback for the X post, 1,080 x 1,350, about 12 s at 30 fps
//   clip-frames/        its frames as PNG (about 300 MB)
//
// Run from the repo root once atomiquest calls the look final (the images then match the page that is judged):
//   node scripts/capture.mjs                                   the live site, https://shedgecko.app/?gecko=classic
//   node scripts/capture.mjs --base http://127.0.0.1:8000/     a local server instead (python3 -m http.server 8000)
// ?gecko=classic is added to a base that names no gecko. On a local server the functions in api/ don't run: the token card
// then shows no logo and no CoinGecko checks, as in screenshots.mjs.
// Options: --out <dir> (default captures/), --only readme,share,gif,clip (some of them), --gif-secs 4, --clip-secs 12,
// --clip-period 7d (default: the period the page opens with), --ffmpeg <path>.
// Needs Node and Playwright with Chromium, network access to the site and its Google Fonts, and an ffmpeg that can
// encode GIF and H.264 for the two moving pictures (it looks for --ffmpeg, then $FFMPEG, then ffmpeg on the PATH, then
// Playwright's own ffmpeg; without one it writes the PNG frames and says how to put them together).
//
// The stills are taken as scripts/screenshots.mjs takes them, at twice the pixels: the page opens with reduced motion, so
// it starts on the end of the playback. The token card is the dropped-off launch with the highest peak 4-hour volume among
// those with at least four 4-hour candles, so its chart shows the rise and fall (a token still trading is never featured).
// The only wallet used is the page's own sample wallet.
//
// The moving pictures play with motion on and are stepped frame by frame on the page's own clock, not recorded in real
// time, so every frame is the same step of playback time however slow the machine is. For that the script adds a small
// hook to the page in memory only (index.html is never changed): the animation loop waits, and the script runs the page's
// own frame() with a fixed time step. If index.html changes so that a hook point is missing, the script stops and says which.
// The GIF's 4 seconds are the stretch of the "Last day" playback where the most tail ends break off, framed at 800 wide
// from the scene's top to the credit under it. The clip is the first screen at 1,080 x 1,350 (the running sentence, the
// timeline and the scene): the period's whole playback, sped up to fit, then the end held for a moment.
//
// Visits from this script are kept out of the site's visit counts: the analytics scripts are answered with empty files.
// Prints what it wrote with sizes, and any page errors; exits non-zero on page errors.
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {writeFileSync, mkdirSync, rmSync, statSync, readdirSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {unpackSnapshot} from '../lib/snapshot-format.js';

const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- options ----------
const arg = (name, def) => {const i = process.argv.indexOf('--' + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def};
const BASE = new URL(arg('base', 'https://shedgecko.app/?gecko=classic'));
if (!BASE.searchParams.has('gecko')) BASE.searchParams.set('gecko', 'classic');
const OUT = path.resolve(arg('out', path.join(ROOT, 'captures')));
const ONLY = new Set(arg('only', 'readme,share,gif,clip').split(','));
const GIF = {secs: +arg('gif-secs', 4), fps: 20, w: 800, h: 900};
const CLIP = {secs: +arg('clip-secs', 12), hold: 1.5, fps: 30, w: 1080, h: 1350, period: arg('clip-period', null)};
const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(BASE.hostname);
mkdirSync(OUT, {recursive: true});

// a page URL from the base, with its own query added (the base's ?gecko=classic kept)
const urlWith = q => {const u = new URL(BASE); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); return u.href};

// ---------- the hook ----------
// Added just before the page's animation loop, inside the page script, so it sees the scene's state. While
// window.__capHold is set, frame() returns at once (the loop stops); __cap.step(ms) runs one frame ms after the last.
const HOOK = `
window.__cap={
 step(ms){window.__capGo=1;try{frame(last+ms)}finally{window.__capGo=0}},
 state:()=>({p,P_END,playing,started,DAYS,period:PERD?PERD.k:'all',
  ends:CY.filter(c=>c.drop!==undefined).map(c=>({full:c.full,drop:c.drop,n:cycList[CY.indexOf(c)].length}))})};
`;
const PATCHES = [
  ['function frame(now){', 'function frame(now){if(window.__capHold&&!window.__capGo)return;'],
  ['/* ---------- loop ---------- */', HOOK + '/* ---------- loop ---------- */'],
];

// ---------- the browser ----------
const errors = [];
const browser = await chromium.launch();
async function context({width, height, scale, motion}) {
  const ctx = await browser.newContext({viewport: {width, height}, deviceScaleFactor: scale, reducedMotion: motion ? 'no-preference' : 'reduce'});
  // the site's visit counts (Vercel Web Analytics, GoatCounter) never see these visits
  await ctx.route('**/_vercel/**', r => r.fulfill({status: 200, contentType: 'text/javascript', body: ''}));
  await ctx.route('https://gc.zgo.at/**', r => r.fulfill({status: 200, contentType: 'text/javascript', body: ''}));
  // a static server has no functions: answer them as screenshots.mjs does (cards then show no logo and no CoinGecko checks)
  if (LOCAL) await ctx.route('**/api/**', r => r.fulfill({status: 404, body: '{}'}));
  if (motion) {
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
  }
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {if (m.type() === 'error' && !(LOCAL && /404/.test(m.text()))) errors.push(m.text())});
  return {ctx, page};
}
// a still: the page with reduced motion, on the end of the playback
async function still(width, height, q = {}) {
  const {ctx, page} = await context({width, height, scale: 2, motion: false});
  await page.goto(urlWith(q));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => /dropped off\s*[0-9]/i.test(document.querySelector('#stat')?.textContent || ''), null, {timeout: 30000});
  await page.waitForTimeout(800);
  return {ctx, page};
}
const wrote = [];
// a path as printed: from the current folder where it is inside it
const show = f => {const r = path.relative(process.cwd(), f); return r && !r.startsWith('..') ? r : f};
const note = (file, extra = '') => {wrote.push([show(file), statSync(file).size, extra])};
const saveCanvas = async (page, file) => {
  await page.waitForFunction(() => document.querySelector('#dlg').open, null, {timeout: 30000});
  await page.waitForTimeout(600);
  const url = await page.evaluate(() => document.querySelector('#cc').toDataURL('image/png'));
  const f = path.join(OUT, file);
  writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
  note(f, await page.evaluate(() => `${document.querySelector('#cc').width} x ${document.querySelector('#cc').height}`));
};

// ---------- the README's four stills ----------
if (ONLY.has('readme')) {
  // the whole scene, pile included, from the top bar to the legend and the attribution under it
  {const {ctx, page} = await still(1440, 900);
    const h = await page.evaluate(() => Math.ceil(document.querySelector('figcaption.src').getBoundingClientRect().bottom + scrollY + 16));
    // a clip of the full page, not a taller window: the stage's size follows the window's height
    const f = path.join(OUT, 'end-1440.png');
    await page.screenshot({path: f, fullPage: true, clip: {x: 0, y: 0, width: 1440, height: h}});
    note(f, `1440 x ${h} at 2x`);
    await ctx.close();}

  // "What SHED found": the findings with their notes, the labels line and the attribution
  {const {ctx, page} = await still(1440, 900);
    await page.waitForSelector('#findings:not([hidden])', {timeout: 30000});
    const f = path.join(OUT, 'findings-1440.png');
    await page.locator('#findings').screenshot({path: f});
    note(f, 'at 2x');
    // the token card's pick, from the snapshot this page loaded
    const res = await page.request.get(new URL('data/snapshot.json', BASE).href);
    if (!res.ok()) throw new Error(`data/snapshot.json: HTTP ${res.status()}`);
    const snap = unpackSnapshot(await res.json());
    await ctx.close();
    const tok = snap.tokens.filter(t => t.D != null && t.c !== 'Never really traded' && (t.v || []).length >= 4).sort((a, b) => (b.pk || 0) - (a.pk || 0))[0];
    if (!tok) throw new Error('no dropped-off token in the snapshot');
    // the token card: the dropped-off launch with the highest peak 4-hour volume, opened by its link
    {const {ctx, page} = await context({width: 1440, height: 900, scale: 1, motion: false});
      await page.goto(urlWith({t: tok.m}));
      await saveCanvas(page, 'token-card.png');
      await ctx.close();}}

  // the sample wallet's card: "Try a sample wallet", then "Show the wallet card"
  {const {ctx, page} = await still(1440, 900);
    await page.click('#demo');
    await page.waitForSelector('#wcard', {state: 'visible', timeout: 30000});
    await page.click('#wcard');
    await saveCanvas(page, 'sample-wallet.png');
    await ctx.close();}
}

// ---------- the moving pictures, stepped on the page's own clock ----------
// one frame of the page's time, in steps of at most 25 ms (the page lowers its sharpness after frames slower than 36 ms)
const advance = (page, ms) => page.evaluate(ms => {const k = Math.ceil(ms / 25 - 1e-9); for (let i = 0; i < k; i++) window.__cap.step(ms / k)}, ms);
async function playing(page) {
  await page.waitForFunction(() => window.__cap, null, {timeout: 30000});
  await page.evaluate(() => document.fonts.ready);
  // the playback starts once the scene is on screen (a frame draws the still gecko meanwhile); where the window opens on
  // less of it, the scene is brought into view for that, then the page goes back to its top
  for (let i = 0; i < 100 && !(await page.evaluate(() => window.__cap.state().playing)); i++) {
    if (i === 3) await page.evaluate(() => document.querySelector('#stage').scrollIntoView({block: 'center', behavior: 'instant'}));
    await advance(page, 1000 / 30); await page.waitForTimeout(30);
  }
  await page.evaluate(() => scrollTo({top: 0, behavior: 'instant'}));
  const s = await page.evaluate(() => window.__cap.state());
  if (!s.playing) throw new Error('the playback did not start');
  return s;
}
const framesDir = name => {const d = path.join(OUT, name); rmSync(d, {recursive: true, force: true}); mkdirSync(d, {recursive: true}); return d};
const frameName = (dir, i) => path.join(dir, `frame-${String(i).padStart(4, '0')}.png`);
const dirSize = d => readdirSync(d).reduce((a, f) => a + statSync(path.join(d, f)).size, 0);
const secs = x => `${x.toFixed(2)} s`;

// an ffmpeg that can encode the format: --ffmpeg, $FFMPEG, ffmpeg on the PATH, then Playwright's own
const FFMPEGS = [arg('ffmpeg', null), process.env.FFMPEG, 'ffmpeg',
  ...(existsSync('/opt/pw-browsers') ? readdirSync('/opt/pw-browsers').filter(d => d.startsWith('ffmpeg')).map(d => `/opt/pw-browsers/${d}/ffmpeg-linux`) : [])].filter(Boolean);
const ffmpegFor = enc => FFMPEGS.find(f => {const r = spawnSync(f, ['-hide_banner', '-encoders'], {encoding: 'utf8'}); return r.status === 0 && new RegExp(`^ V\\S* ${enc} `, 'm').test(r.stdout)});
function encode(enc, args, out, howTo) {
  const ff = ffmpegFor(enc);
  if (!ff) {
    const t = path.join(path.dirname(out), path.basename(out) + '.how-to.txt');
    writeFileSync(t, `No ffmpeg here could encode ${enc}. With one that can, from ${OUT}:\n  ${howTo}\n`);
    console.log(`no ffmpeg with ${enc}: wrote the frames and ${show(t)}`);
    return false;
  }
  const r = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', ...args, out], {cwd: OUT, encoding: 'utf8'});
  if (r.status !== 0) throw new Error(`ffmpeg (${enc}) failed: ${r.stderr.slice(0, 400)}`);
  return true;
}

// ---------- GitHub's social preview: share-1280x640.png ----------
// The first screen at the end of the playback (1,440 x 720 at 2x: the tagline, the counts, the gecko and the GeckoTerminal
// credit), scaled to 1,280 x 640 by ffmpeg, which GitHub asks for; under 1 MB.
if (ONLY.has('share')) {
  const {ctx, page} = await still(1440, 720);
  const big = path.join(OUT, 'share-2x.png'), f = path.join(OUT, 'share-1280x640.png');
  await page.screenshot({path: big});
  await ctx.close();
  const ff = ffmpegFor('png');
  if (!ff) throw new Error('no ffmpeg to scale the share image');
  const r = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-i', big, '-vf', 'scale=1280:640:flags=lanczos', '-compression_level', '9', f]);
  if (r.status !== 0) throw new Error('ffmpeg (share image) failed');
  rmSync(big);
  if (statSync(f).size >= 1e6) throw new Error(`share-1280x640.png is ${statSync(f).size} bytes, over 1 MB`);
  note(f, '1280 x 640');
}

// the tail GIF: the 4 s of the "Last day" playback where the most tail ends break off
if (ONLY.has('gif')) {
  // at 800 wide the scene takes the page's whole width and its height follows the window's: the window is sized so the scene,
  // its legend and the credit under it come to about 900 px, and that box is clipped from the page (not the window)
  let vh = GIF.h - 160;
  const {ctx, page} = await context({width: GIF.w, height: vh, scale: 1, motion: true});
  await page.goto(urlWith({p: '1d'}));
  await page.waitForFunction(() => window.__cap, null, {timeout: 30000});
  const sceneBox = () => page.evaluate(() => {const a = document.querySelector('#stage').getBoundingClientRect(), c = document.querySelector('figcaption.src').getBoundingClientRect();
    return {y: Math.round(a.top + scrollY) - 8, h: Math.round(c.bottom - a.top) + 16}});
  let box = await sceneBox();
  for (let i = 0; i < 4 && Math.abs(box.h - GIF.h) > 6; i++) {
    vh = Math.max(400, Math.round(vh + (GIF.h - box.h) * .8));
    await page.setViewportSize({width: GIF.w, height: vh}); await page.waitForTimeout(300); box = await sceneBox();
  }
  const s = await playing(page);
  box = await sceneBox();
  if (s.period !== '1d') console.log(`"Last day" isn't offered; the GIF uses the "${s.period}" playback`);
  if (!s.ends.length) throw new Error('no tail end breaks off in this playback');
  // each window opens a little before an end starts to crack (full) and leaves a second after the last break for the fall
  let best = null;
  for (const e of s.ends) {
    const a = Math.max(0, e.full - .4), b = a + GIF.secs;
    const n = s.ends.filter(x => x.full >= a && x.drop <= b - 1).length;
    if (!best || n > best.n) best = {a, n};
  }
  // to the window's start, as the page would play it
  const pNow = () => page.evaluate(() => window.__cap.state().p);
  for (let i = 0, q = await pNow(); i < 1000 && q < best.a - 1e-3; i++, q = await pNow()) await advance(page, Math.min(1000, (best.a - q) * 1000));
  const dir = framesDir('tail-frames'), n = Math.round(GIF.secs * GIF.fps), dt = 1000 / GIF.fps, clip = {x: 0, y: box.y, width: GIF.w, height: box.h};
  const p0 = await pNow();
  for (let i = 1; i <= n; i++) {await advance(page, dt); await page.screenshot({path: frameName(dir, i), fullPage: true, clip})}
  const p1 = await pNow();
  await ctx.close();
  console.log(`tail GIF: "${s.period}" playback of ${secs(s.P_END)}, ${s.ends.length} ends break off; frames from ${secs(p0)} to ${secs(p1)}, ${best.n} break${best.n === 1 ? '' : 's'} in them; window ${GIF.w} x ${vh}`);
  const gif = path.join(OUT, 'tail-end.gif');
  const vf = 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle';
  if (encode('gif', ['-framerate', String(GIF.fps), '-i', 'tail-frames/frame-%04d.png', '-vf', vf, '-loop', '0'], gif,
    `ffmpeg -framerate ${GIF.fps} -i tail-frames/frame-%04d.png -vf "${vf}" -loop 0 tail-end.gif`)) note(gif, `${GIF.w} x ${box.h}, ${n} frames at ${GIF.fps} fps, ${secs(n / GIF.fps)}`);
  wrote.push([show(dir) + '/', dirSize(dir), `${n} PNG frames`]);
}

// the X clip: the period's whole playback, sped up to fit, then the end held
if (ONLY.has('clip')) {
  const {ctx, page} = await context({width: CLIP.w, height: CLIP.h, scale: 1, motion: true});
  await page.goto(CLIP.period ? urlWith({p: CLIP.period}) : BASE.href);
  const s = await playing(page);
  const n1 = Math.round((CLIP.secs - CLIP.hold) * CLIP.fps), n2 = Math.round(CLIP.hold * CLIP.fps);
  // page time per frame: the playback's length over the frames for it, never slower than the page plays
  const play = Math.max(1000 / CLIP.fps, (s.P_END - s.p) * 1000 / n1);
  const dir = framesDir('clip-frames');
  for (let i = 1; i <= n1 + n2; i++) {await advance(page, i <= n1 ? play : 1000 / CLIP.fps); await page.screenshot({path: frameName(dir, i)})}
  const e = await page.evaluate(() => window.__cap.state());
  await ctx.close();
  console.log(`X clip: "${s.period}" playback of ${secs(s.P_END)} at ${(play / (1000 / CLIP.fps)).toFixed(2)}x, then ${secs(CLIP.hold)} held; ${e.playing ? 'still playing at the end' : 'ends on the end of the playback'}`);
  const mp4 = path.join(OUT, 'x-clip.mp4');
  if (encode('libx264', ['-framerate', String(CLIP.fps), '-i', 'clip-frames/frame-%04d.png', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart'], mp4,
    `ffmpeg -framerate ${CLIP.fps} -i clip-frames/frame-%04d.png -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart x-clip.mp4`)) note(mp4, `${CLIP.w} x ${CLIP.h}, ${n1 + n2} frames at ${CLIP.fps} fps, ${secs((n1 + n2) / CLIP.fps)}`);
  wrote.push([show(dir) + '/', dirSize(dir), `${n1 + n2} PNG frames`]);
}

await browser.close();
const kb = b => b >= 1e6 ? `${(b / 1e6).toFixed(2)} MB` : `${Math.round(b / 1e3)} kB`;
console.log(`from ${BASE.href}\nwrote:`);
for (const [f, b, x] of wrote) console.log(`  ${f}  ${kb(b)}${x ? '  ' + x : ''}`);
if (errors.length) {console.error(`page errors (${errors.length}):\n` + errors.join('\n')); process.exit(1)}
console.log('no page errors');
process.exit(0);
