// Renders the link preview image, assets/og-image.png (1200 x 630), from the page's own canvas gecko.
//
// Run from the repo root:   node scripts/og-image.mjs
// To try another framing without editing: OG_POSE='{"k":0.95}' OG_OUT=/tmp/og.png node scripts/og-image.mjs
// Needs Node and Playwright with Chromium (npx playwright install chromium), python3 for a static server, and
// network access for the Google Fonts the page loads (Anybody, Figtree).
//
// How it works: it serves the repo with `python3 -m http.server` on a free port, opens index.html in headless
// Chromium and, in memory only (index.html on disk is never touched), adds a small hook inside the page script.
// The hook stops the animation loop, hides every token (no red, no pale: the plain green gecko, so the image
// shows no data and never goes stale), turns off the scene's text labels and band lines, poses the gecko for a
// landscape card and draws it with the page's own draw() on the page's own bark (today's bark, whichever tree the visit drew). Then the wordmark is drawn on top
// with the page's own logoMark() (the header's shapes in the logo's own colours, eye open, as on the card pictures;
// it needs no font), then the tagline in the page's font and the palette object P (design edit 39): the small line on one
// line under the wordmark, the hook large under it, all above the bottom fifth where X puts its title. No figures, dates or counts.
// If index.html changes so that a hook point is missing, the script stops and says which one.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createServer, connect} from 'node:net';
import {writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OG_OUT || path.join(ROOT, 'assets', 'og-image.png');

// Framing, in the scene's own units (GEO is 520 wide): scale, tilt (radians, negative leans the head left,
// toward the words), where the snout lands on the card, and how far the head is turned.
const POSE = {k: 0.9, rot: -0.85, snout: [596, 104], headA: 0.25, ...JSON.parse(process.env.OG_POSE || '{}')};
// the tagline (design edit 39): the small line for people who haven't seen SHED on one line right under the wordmark, then
// the hook in large type. X lays its title chip over the image's bottom left, so no words go in the bottom fifth (y > 504)
// and nothing reaches the gecko (x > 600); the script stops if either happens. Sizes and gaps in px; markBase is the
// wordmark's baseline.
const LINE = {
  markBase: 200,
  small: 'Each scale is one Solana launchpad token.', smallPx: 27, smallDy: 56,
  hook: ['The long tail', 'doesn’t last long.'], hookPx: 58, hookDy: 92, hookGap: 66,
};

const port = await new Promise((res, rej) => {const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => {const p = s.address().port; s.close(() => res(p))})});
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '-d', ROOT], {stdio: 'ignore'});
process.on('exit', () => server.kill());
const base = `http://127.0.0.1:${port}/`;
const listening = () => new Promise(res => {const s = connect(port, '127.0.0.1', () => {s.end(); res(true)}); s.once('error', () => res(false))});
for (let i = 0; !(await listening()); i++) {if (i > 50) throw new Error('static server did not start'); await new Promise(r => setTimeout(r, 100))}

// the hook, added just before the page's animation loop; it runs inside the page script, so it sees the scene's state
const HOOK = `
window.__og=o=>{window.__ogHold=1;window.__ogMark=logoMark;VISIT_TREE='bark';
 p=0;T=0;pX=-Infinity;playing=false;time=0;ptr=null;hover=-1;filter=null;nextBlink=1e9;lidB=.32;headA=o.headA;
 pB.fill(Infinity);pD.fill(Infinity);pArr.fill(Infinity);
 const c=Math.cos(o.rot),s=Math.sin(o.rot),cx=BX[ib],cy=BY[ib];
 for(let i=0;i<M;i++){const dx=BX[i]-cx,dy=BY[i]-cy;BX[i]=cx+dx*c-dy*s;BY[i]=cy+dx*s+dy*c;const nx=BNX[i],ny=BNY[i];BNX[i]=nx*c-ny*s;BNY[i]=nx*s+ny*c}
 tiles();
 W=o.w;H=o.h;dpr=1;k=o.k;tailNow();pose();ox=o.snout[0]-X[0]*k;oy=o.snout[1]-Y[0]*k;
 for(const v of [cv,bg,pile]){v.width=W;v.height=H}pileKey='';
 // the link preview is a 1,200 x 630 picture like the cards, so it takes the cards' soft edge (design edit 48), not the scene's
 EDGE.scene=EDGE.card/W;paintBg();draw();
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=0;i<M;i++){const x=X[i]*k+ox,y=Y[i]*k+oy;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 return {spine:[x0,y0,x1,y1],P}};
`;
const PATCHES = [
  ['function frame(now){', 'function frame(now){if(window.__ogHold)return;'],
  ['function labels(){', 'function labels(){if(window.__ogHold)return;'],
  ['function bands(){', 'function bands(){if(window.__ogHold)return;'],
  ['function endLabel(){', 'function endLabel(){if(window.__ogHold)return;'],
  ['/* ---------- loop ---------- */', HOOK + '/* ---------- loop ---------- */'],
];

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1});
  const errors = [];
  page.on('console', m => {if (m.type() === 'error') errors.push(m.text())});
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(u => u.pathname === '/index.html', async route => {
    const res = await route.fetch();
    let html = await res.text();
    for (const [a, b] of PATCHES) {
      if (html.split(a).length !== 2) throw new Error(`index.html changed: expected exactly one "${a}"`);
      html = html.replace(a, () => b);
    }
    await route.fulfill({response: res, body: html});
  });
  // the link preview keeps the classic giant day gecko (design edit 58: the scene draws a different gecko on every visit)
  await page.goto(base + 'index.html?gecko=classic', {waitUntil: 'networkidle'});
  await page.waitForFunction(() => typeof window.__og === 'function', null, {timeout: 20000});
  await page.evaluate(() => document.fonts.ready);

  const info = await page.evaluate(o => window.__og(o), {...POSE, w: 1200, h: 630});
  const drawn = await page.evaluate(async ({P, LINE}) => {
    const cv = document.querySelector('#cv'), c = cv.getContext('2d');
    await document.fonts.load(`600 ${LINE.hookPx}px Figtree`, LINE.hook.join(' '));
    await document.fonts.load(`500 ${LINE.smallPx}px Figtree`, LINE.small);
    // a soft darkening behind the words so the bark grain never competes with them
    c.setTransform(1, 0, 0, 1, 0, 0);
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
    const g = c.createLinearGradient(0, 0, 640, 0);
    g.addColorStop(0, `rgba(${rgb(P.deep)},.78)`); g.addColorStop(.7, `rgba(${rgb(P.deep)},.5)`); g.addColorStop(1, `rgba(${rgb(P.deep)},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 640, 630);
    const x0 = 72, base = LINE.markBase;
    // the wordmark (docs/research/logo; since 4 Dec the D has its hole and the eye sits in it): its S starts where the old S did, on the same baseline; capitals 76 px
    // tall, so it ends well short of the gecko's front foot
    window.__ogMark(c, x0 + 10, base, 76);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    let y = base + LINE.smallDy, right = 0;
    c.font = `500 ${LINE.smallPx}px Figtree, sans-serif`; c.fillStyle = P.ink; c.globalAlpha = .85;
    c.fillText(LINE.small, x0 + 4, y); right = Math.max(right, x0 + 4 + c.measureText(LINE.small).width); c.globalAlpha = 1;
    y += LINE.hookDy;
    c.font = `600 ${LINE.hookPx}px Figtree, sans-serif`; c.fillStyle = P.ink;
    LINE.hook.forEach((t, i) => {c.fillText(t, x0 + 4, y); right = Math.max(right, x0 + 4 + c.measureText(t).width); if (i < LINE.hook.length - 1) y += LINE.hookGap});
    const bottom = y + c.measureText('g').actualBoundingBoxDescent;
    if (bottom > 504 || right > 600) return {err: `words at x up to ${Math.round(right)}, y down to ${Math.round(bottom)}: past x 600 or into the bottom fifth`};
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    let bin = ''; for (let i = 0; i < d.length; i += 32768) bin += String.fromCharCode(...d.subarray(i, i + 32768));
    return {png: btoa(bin), box: [Math.round(right), Math.round(bottom)]};
  }, {P: info.P, LINE});

  if (drawn.err) throw new Error(drawn.err);
  if (errors.length) throw new Error('console errors on the page:\n' + errors.join('\n'));
  const buf = encodePng(Buffer.from(drawn.png, 'base64'), 1200, 630);
  writeFileSync(OUT, buf);
  console.log(`wrote ${path.relative(ROOT, OUT)}: 1200 x 630, ${buf.length} bytes; gecko spine box ${info.spine.map(Math.round).join(', ')}; words end at x ${drawn.box[0]}, y ${drawn.box[1]}`);
} finally {
  await browser?.close();
  server.kill();
}

// A small PNG encoder (RGB, best filter per row, deflate level 9): Chromium's own PNGs of this bark come out about
// 20% bigger, over the size budget for link previews.
function encodePng(rgba, w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h), cur = Buffer.alloc(w * 3), prev = Buffer.alloc(w * 3), out = Buffer.alloc(w * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) cur[x * 3 + c] = rgba[(y * w + x) * 4 + c];
    let best = 0, bestSum = Infinity, bestRow = null;
    for (let f = 0; f < 5; f++) {
      let sum = 0;
      for (let i = 0; i < w * 3; i++) {
        const a = i >= 3 ? cur[i - 3] : 0, b = prev[i], c = i >= 3 ? prev[i - 3] : 0;
        const pr = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c);
        const v = (cur[i] - pr) & 255; out[i] = v; sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) {bestSum = sum; best = f; bestRow = Buffer.from(out)}
    }
    raw[y * (w * 3 + 1)] = best; bestRow.copy(raw, y * (w * 3 + 1) + 1); cur.copy(prev);
  }
  const chunk = (type, data) => {const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b};
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, {level: 9, memLevel: 9})), chunk('IEND', Buffer.alloc(0))]);
}
function paeth(a, b, c) {const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c}
function crc32(buf) {let c = ~0; for (const x of buf) {c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1} return ~c >>> 0}
