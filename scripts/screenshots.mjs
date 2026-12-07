// Takes the README's screenshots from the page as it is, all from the snapshot in data/snapshot.json:
//   docs/screenshots/end-1440.png      the end of the playback at 1,440 wide, the whole scene down to its attribution
//   docs/screenshots/findings-1440.png "What SHED found" at 1,440 wide (design edit 21)
//   docs/screenshots/token-card.png    a token card, exactly as "Save image" gives it (1,200 x 630)
//   docs/screenshots/sample-wallet.png the sample wallet's card (made-up tokens; the README says so)
//
// Run from the repo root:   node scripts/screenshots.mjs
// Needs Node and Playwright with Chromium, python3 for a static server, and network access for the page's Google
// Fonts. The page opens with reduced motion, so it starts on the end of the playback. No API runs (a static server):
// cards show no token logo and no CoinGecko checks. The token card is the dropped-off launch with the highest peak
// 4-hour volume among those with at least four 4-hour candles, so its chart shows the rise and fall (the story is the
// drop-off; a token still trading is never featured).
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createServer, connect} from 'node:net';
import {writeFileSync, mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {readSnapshotFile} from '../lib/snapshot-format.js';

const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots');
mkdirSync(OUT, {recursive: true});

const port = await new Promise((res, rej) => {const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => {const p = s.address().port; s.close(() => res(p))})});
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '-d', ROOT], {stdio: 'ignore'});
process.on('exit', () => server.kill());
const base = `http://127.0.0.1:${port}/`;
const listening = () => new Promise(res => {const s = connect(port, '127.0.0.1', () => {s.end(); res(true)}); s.once('error', () => res(false))});
for (let i = 0; !(await listening()); i++) {if (i > 50) throw new Error('static server did not start'); await new Promise(r => setTimeout(r, 100))}

const browser = await chromium.launch();
const errors = [];
async function open(width, height) {
  const ctx = await browser.newContext({viewport: {width, height}, deviceScaleFactor: 2, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text())});
  await page.route('**/api/**', r => r.fulfill({status: 404, body: '{}'}));
  // the classic giant day gecko (design edit 58: without ?gecko=classic the scene draws a different gecko on every visit)
  await page.goto(base + '?gecko=classic');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => /dropped off/.test(document.querySelector('#stat')?.textContent || ''), null, {timeout: 20000});
  await page.waitForTimeout(800);
  return {ctx, page};
}
const saveCanvas = async (page, file) => {
  await page.waitForFunction(() => document.querySelector('#dlg').open);
  await page.waitForTimeout(600);
  const url = await page.evaluate(() => document.querySelector('#cc').toDataURL('image/png'));
  writeFileSync(path.join(OUT, file), Buffer.from(url.split(',')[1], 'base64'));
};

// the whole scene, pile included, from the top bar to the legend and the attribution under it
{const {ctx, page} = await open(1440, 900);
  const h = await page.evaluate(() => Math.ceil(document.querySelector('figcaption.src').getBoundingClientRect().bottom + scrollY + 16));
  // a clip of the full page, not a taller window: the stage's size follows the window's height
  await page.screenshot({path: path.join(OUT, 'end-1440.png'), fullPage: true, clip: {x: 0, y: 0, width: 1440, height: h}});
  await ctx.close();}

// "What SHED found": the four findings with their notes, the labels line and the attribution
{const {ctx, page} = await open(1440, 900);
  await page.waitForSelector('#findings:not([hidden])', {timeout: 20000});
  await page.locator('#findings').screenshot({path: path.join(OUT, 'findings-1440.png')});
  await ctx.close();}

// the token card: the dropped-off launch with the highest peak 4-hour volume and at least four candles, opened by its link
{const snap = readSnapshotFile(path.join(ROOT, 'data', 'snapshot.json'), f => readFileSync(f, 'utf8'), {cards: 'skip'});
  const tok = snap.tokens.filter(t => t.D != null && t.c !== 'Never really traded' && (t.v || []).length >= 4).sort((a, b) => (b.pk || 0) - (a.pk || 0))[0];
  if (!tok) throw new Error('no dropped-off token in the snapshot');
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/api/**', r => r.fulfill({status: 404, body: '{}'}));
  await page.goto(`${base}?gecko=classic&t=${tok.m}`);
  await saveCanvas(page, 'token-card.png');
  await ctx.close();}

// the sample wallet's card: "Try a sample wallet", then "Show the wallet card"
{const {ctx, page} = await open(1440, 900);
  await page.click('#demo');
  await page.waitForSelector('#wcard', {state: 'visible', timeout: 20000});
  await page.click('#wcard');
  await saveCanvas(page, 'sample-wallet.png');
  await ctx.close();}

await browser.close();
server.kill();
if (errors.length) {console.error(errors.join('\n')); process.exit(1)}
console.log('wrote', OUT);
process.exit(0);
