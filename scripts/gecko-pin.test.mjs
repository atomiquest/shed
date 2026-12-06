#!/usr/bin/env node
// Design edit 45 (atomiquest, 6 Dec): an address's gecko never changes. A wallet's gecko is drawn from its address alone
// (morphOf in index.html: kind, markings, rare parts, colours, tree; poseStart: the card's first pose), so the same wallet
// always gets the same gecko. This test pins the gecko of 20 made-up addresses and the sample wallet's. Any change to
// index.html that would alter one of them fails here, and needs atomiquest's OK before it ships; only then is the pinned
// file rewritten, with --update.
//
//   node scripts/gecko-pin.test.mjs            check (no network; serves the repo on 127.0.0.1)
//   node scripts/gecko-pin.test.mjs --update   rewrite scripts/gecko-pin.expected.json (only with atomiquest's OK)
//
// The addresses are made up: 32 bytes from SHA-256 of a fixed label, written in base58 like a Solana address. They are
// nobody's wallet; never put a real wallet address in this file or the pinned one. Needs Playwright with its Chromium
// (npm i -D playwright && npx playwright install chromium, where it isn't installed already).

import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PINNED = join(ROOT, 'scripts', 'gecko-pin.expected.json');
const UPDATE = process.argv.includes('--update');

// Playwright from the project, or a global install (NODE_PATH), which only require() looks up
let chromium;
try { ({ chromium } = await import('playwright')); }
catch {
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
  catch { console.error('gecko-pin: needs Playwright (npm i -D playwright && npx playwright install chromium).'); process.exit(1); }
}

// base58, as Solana writes addresses
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex')), s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b) break; s = '1' + s; }
  return s;
}
const KEYS = Array.from({ length: 20 }, (_, i) => b58(createHash('sha256').update(`shed gecko pin test, made-up address ${i + 1}`).digest()));
const SAMPLE = 'shed sample wallet';

// a static server for the repo, so the page loads as it does on the site
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const INDEX = join(ROOT, 'index.html'), HOOK_AT = '<script>\n(async()=>{\n';
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const f = join(ROOT, p || 'index.html');
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = readFileSync(f);
  // the page's script runs inside one function, so the test reaches morphOf and poseStart through a hook added at its top,
  // in the copy served here only
  if (f === INDEX) {
    const t = body.toString('utf8');
    if (!t.includes(HOOK_AT)) { res.writeHead(500); return res.end('gecko-pin: index.html no longer starts its script with ' + HOOK_AT); }
    body = t.replace(HOOK_AT, HOOK_AT + 'window.__pin=e=>eval(e);');
  }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
let got;
try {
  const page = await browser.newPage();
  // only the repo's own files: the page must not reach out while the test runs
  await page.route(u => !u.href.startsWith(url), r => r.abort());
  await page.goto(url);
  // the hook exists from the script's first line, but its constants (POSES and the rest) only once the script reaches them:
  // until then reading one throws, which here just means "not yet"
  await page.waitForFunction(() => { try { return typeof window.__pin === 'function' && window.__pin("typeof morphOf==='function'&&typeof poseStart==='function'&&Array.isArray(POSES)&&Array.isArray(toks)"); } catch { return false; } });
  got = await page.evaluate(([keys, sample, fn]) => window.__pin(`(${fn})`)(keys, sample), [KEYS, SAMPLE, String((keys, sample) => {
    const h = s => { let x = 2166136261; for (const ch of s) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return (x >>> 0).toString(16).padStart(8, '0'); };
    // the card's first pose depends on the address and on whether a third of the wallet's tokens still trade: pin both
    const firstPose = key => {
      const keep = toks;
      try {
        toks = []; const none = POSES[poseStart(key)].name;
        toks = [{ D: Infinity, ny: false }]; const third = POSES[poseStart(key)].name;
        return { most_dropped: none, a_third_trading: third };
      } finally { toks = keep; }
    };
    const one = (key, isSample) => {
      const m = morphOf(key, isSample);
      return {
        name: m.name, base: m.base, marking: m.main, texture: m.texture, accent: m.accent, rare: m.rare, tree: m.tree,
        density: m.dens, curl: m.curl, pad: m.pad, first_pose: firstPose(key),
        // where the markings fall and every colour, as fingerprints: a change to either changes the gecko
        markings_hash: h(JSON.stringify(m.geo)), colours_hash: h(JSON.stringify([m.cols, m.look])),
      };
    };
    return { sample: one(sample, true), addresses: keys.map(k => ({ address: k, ...one(k, false) })) };
  })]);
} finally { await browser.close(); server.close(); }

if (UPDATE) {
  writeFileSync(PINNED, JSON.stringify({
    about: "Design edit 45: the gecko of 20 made-up addresses and the sample wallet, as index.html draws them. Rewritten only with atomiquest's OK (node scripts/gecko-pin.test.mjs --update). The addresses are made up; nobody's wallet.",
    ...got }, null, 1) + '\n');
  console.log(`gecko-pin: wrote ${KEYS.length} addresses and the sample wallet to scripts/gecko-pin.expected.json`);
  process.exit(0);
}
if (!existsSync(PINNED)) { console.error('gecko-pin: no pinned file; run with --update once.'); process.exit(1); }
const want = JSON.parse(readFileSync(PINNED, 'utf8'));
let failed = 0;
const cmp = (label, a, b) => {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) { failed++; console.error(`FAIL ${label}: ${k} was ${JSON.stringify(b[k])}, now ${JSON.stringify(a[k])}`); }
  }
};
cmp('sample wallet', got.sample, want.sample);
if (got.addresses.length !== want.addresses.length) { failed++; console.error('FAIL: the number of addresses changed'); }
got.addresses.forEach((g, i) => cmp(`address ${i + 1}`, g, want.addresses[i] || {}));
if (failed) {
  console.error(`gecko-pin: ${failed} difference(s). An address's gecko must never change (design edit 45): undo the change, or get atomiquest's OK and run with --update.`);
  process.exit(1);
}
console.log(`gecko-pin: ok, ${got.addresses.length} addresses and the sample wallet draw the same gecko as pinned.`);
