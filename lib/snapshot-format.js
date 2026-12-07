// data/snapshot.json in a slimmer form (4 Dec, atomiquest: "slim the snapshot so the page stays light on phones; no figure
// may change"). Plain ESM with no imports: scripts/fetch-snapshot.mjs writes with it, and the page and every script that
// reads the snapshot read with it, so they all see the same tokens.
//
// The tokens are stored by field (one list per field) instead of one object per token, and two fields only a token card
// needs move to a folder next to the snapshot, data/snapshot-cards/ (tokens.cards), split in tokens.card_parts files
// (0.json, 1.json, ...) by a hash of the mint (cardPart):
//   p    the main pool's address (the card's "View on GeckoTerminal" link)
//   img  the logo's address, without its common start (https://assets.geckoterminal.com/)
//   pn   CoinGecko's name for the main pool, only where CoinGecko names the token as that pool's quote token (its own
//        pair the other way round, design edit 67); a handful of tokens, absent on the rest and in older snapshots
// Pool addresses and logo names are random characters that barely compress, so they were about half of the gzipped
// snapshot; the page loads one part, about 1/16 of them, when a card opens. Each part is keyed by mint, so a part from a
// neighbouring run still gives each token its own pool and logo.
//
// Nothing is rounded or dropped. unpackSnapshot(packSnapshot(s)) gives back s exactly, key order included, so every
// reader sees the same objects as before, and packSnapshot checks that before returning (null and a reason otherwise:
// the script then writes the plain form). A snapshot in the plain form (tokens an array) is read as it is.
//
// The field lists (tokens.cols, and cols in the cards file), each { c: codec, d: values, i?: rows }:
//   i     only on a field some tokens lack: the rows that have it, as gaps (first row, then the step to the next)
//   c     'raw'  d holds the values
//         'enum' d holds indexes into e, the field's distinct values (lp, c, lq)
//         'd4'   L: the values are whole multiples of 0.0001 day; d holds the step from the previous row in 0.0001 day
//         'l4'   D, S, Dt: null, or the distance from the row's L in 0.0001 day
//         'same' n: 0 where the name is the symbol, else the name
//         'pre'  img: x + the value where the value has no ':', else the value as it is
// tokens.keys lists every field in the order the plain form has them, so the objects come back with their keys in order.

export const FORMAT = 'shed-columns-1', CARDS_FORMAT = 'shed-cards-1';
export const CARD_KEYS = ['p', 'img', 'pn'], CARD_PARTS = 16;
const ENUM = ['lp', 'c', 'lq'], OFF_L = ['D', 'S', 'Dt'], IMG_PREFIX = 'https://assets.geckoterminal.com/';
const Q = 1e4; // 0.0001 day, the precision the script writes times with (day() in scripts/fetch-snapshot.mjs)

export const isPacked = s => !!(s && s.tokens && !Array.isArray(s.tokens) && s.tokens.format === FORMAT);
// the cards folder, relative to the snapshot's own folder, and its number of parts; null for a plain snapshot
export const cardsInfo = s => (isPacked(s) && typeof s.tokens.cards === 'string' && /^[A-Za-z0-9_-]+$/.test(s.tokens.cards) && Number.isInteger(s.tokens.card_parts) && s.tokens.card_parts >= 1 && s.tokens.card_parts <= 256 ? { dir: s.tokens.cards, parts: s.tokens.card_parts } : null);
// which part of the cards folder holds a mint (FNV-1a over its characters)
export function cardPart(mint, parts) { let x = 2166136261; const m = String(mint); for (let i = 0; i < m.length; i++) x = Math.imul(x ^ m.charCodeAt(i), 16777619); return (x >>> 0) % parts; }

const q4 = v => typeof v === 'number' && Number.isFinite(v) && Math.round(v * Q) / Q === v;
const short = v => v.startsWith(IMG_PREFIX) && !v.slice(IMG_PREFIX.length).includes(':'); // a logo address 'pre' can shorten

// one field over n rows -> { c, d, i? }; vals[r] is undefined where row r lacks the field
function encodeCol(key, vals, rowsL) {
  const rows = [], d0 = [];
  vals.forEach((v, r) => { if (v !== undefined) { rows.push(r); d0.push(v); } });
  const col = {};
  if (rows.length < vals.length) col.i = rows.map((r, k) => (k ? r - rows[k - 1] : r));
  let c = 'raw', d = d0, e;
  if (ENUM.includes(key) && d0.every(v => v === null || typeof v !== 'object')) {
    e = [...new Set(d0)]; const at = new Map(e.map((v, k) => [v, k])); c = 'enum'; d = d0.map(v => at.get(v));
  } else if (key === 'L' && !col.i && d0.every(q4)) {
    c = 'd4'; let prev = 0; d = d0.map(v => { const k = Math.round(v * Q), s = k - prev; prev = k; return s; });
  } else if (OFF_L.includes(key) && rowsL && d0.every(v => v === null || q4(v)) && rows.every(r => rowsL[r] !== undefined)) {
    c = 'l4'; d = d0.map((v, k) => (v === null ? null : Math.round(v * Q) - rowsL[rows[k]]));
  } else if (key === 'n' && d0.every(v => v !== 0)) {
    c = 'same'; d = d0.map((v, k) => (typeof v === 'string' && v === vals.s[rows[k]] ? 0 : v));
  } else if (key === 'img' && d0.every(v => typeof v !== 'string' || short(v) || v.includes(':'))) {
    c = 'pre'; col.x = IMG_PREFIX; d = d0.map(v => (typeof v === 'string' && short(v) ? v.slice(IMG_PREFIX.length) : v));
  }
  col.c = c; if (e) col.e = e; col.d = d;
  return col;
}

// -> { rows: [row indexes], vals: [values] } for one field
function decodeCol(key, col, n, rowsL, rowsS) {
  if (!col || !Array.isArray(col.d)) throw new Error(`snapshot field ${key}: no values`);
  let rows;
  if (Array.isArray(col.i)) { let r = 0; rows = col.i.map((g, k) => (r = k ? r + g : g)); }
  else rows = null;
  const len = rows ? rows.length : n;
  if (col.d.length !== len) throw new Error(`snapshot field ${key}: ${col.d.length} values for ${len} rows`);
  const rowOf = k => (rows ? rows[k] : k);
  let vals;
  switch (col.c) {
    case 'raw': vals = col.d; break;
    case 'enum': vals = col.d.map(k => col.e[k]); break;
    case 'd4': { let s = 0; vals = col.d.map(g => (s += g) / Q); break; }
    case 'l4': vals = col.d.map((v, k) => (v === null ? null : (rowsL[rowOf(k)] + v) / Q)); break;
    case 'same': vals = col.d.map((v, k) => (v === 0 ? rowsS[rowOf(k)] : v)); break;
    case 'pre': vals = col.d.map(v => (typeof v === 'string' && !v.includes(':') ? col.x + v : v)); break;
    default: throw new Error(`snapshot field ${key}: unknown codec ${col.c}`);
  }
  return { rows, vals };
}

// the fields' order across all tokens: every token's keys must keep this relative order (true of every snapshot so far)
// (each token's keys in turn give "a before b" for neighbours; sorted so that every such pair holds, first seen first;
// null when two tokens disagree)
function keyOrder(tokens) {
  const seen = new Map(), next = new Map(), into = new Map();
  for (const t of tokens) {
    const ks = Object.keys(t);
    ks.forEach((k, j) => {
      if (!seen.has(k)) { seen.set(k, seen.size); next.set(k, new Set()); into.set(k, 0); }
      if (j && !next.get(ks[j - 1]).has(k)) { next.get(ks[j - 1]).add(k); into.set(k, into.get(k) + 1); }
    });
  }
  const order = [], ready = [...seen.keys()].filter(k => !into.get(k));
  while (ready.length) {
    ready.sort((a, b) => seen.get(a) - seen.get(b));
    const k = ready.shift(); order.push(k);
    for (const b of next.get(k)) { into.set(b, into.get(b) - 1); if (!into.get(b)) ready.push(b); }
  }
  return order.length === seen.size ? order : null;
}

function packCols(tokens, keys) {
  const n = tokens.length, cols = {};
  const Lk = keys.includes('L') && tokens.every(t => q4(t.L)) ? tokens.map(t => Math.round(t.L * Q)) : null;
  for (const key of keys) {
    const vals = tokens.map(t => (Object.hasOwn(t, key) ? t[key] : undefined));
    if (key === 'n') vals.s = tokens.map(t => t.s);
    cols[key] = encodeCol(key, vals, Lk);
  }
  return { n, cols };
}

// rows of objects back from { n, keys, cols }, each built once with its keys in the order of keys. extra(r) may give an
// object holding fields that have no list in cols (the cards file's, for unpackSnapshot).
function unpackRows(n, keys, cols, extra = null) {
  const per = {};
  const need = k => { // a field decoded into a list of n (dense) or a list with has[r] marking the rows that have it
    if (per[k] !== undefined) return per[k];
    if (!cols[k]) return (per[k] = null);
    const deps = cols[k].c === 'l4' ? need('L') : null, depS = cols[k].c === 'same' ? need('s') : null; // l4 needs L, same needs s
    const Lrows = deps ? deps.v.map(v => Math.round(v * Q)) : null, Srows = depS ? depS.v : null;
    const c = decodeCol(k, cols[k], n, Lrows, Srows);
    if (!c.rows) return (per[k] = { v: c.vals, has: null });
    const v = new Array(n), has = new Uint8Array(n);
    c.rows.forEach((r, j) => { if (!(r >= 0 && r < n) || has[r]) throw new Error(`snapshot field ${k}: bad row ${r}`); v[r] = c.vals[j]; has[r] = 1; });
    return (per[k] = { v, has });
  };
  const fields = keys.map(k => [k, need(k)]);
  const out = new Array(n);
  for (let r = 0; r < n; r++) {
    const o = {}, x = extra ? extra(r, o) : null;
    for (const [k, c] of fields) {
      if (c) { if (!c.has || c.has[r]) o[k] = c.v[r]; }
      else if (x && Object.hasOwn(x, k)) o[k] = x[k];
    }
    out[r] = o;
  }
  return out;
}

// The plain snapshot -> { main, cards: [part 0, part 1, ...] } (all ready for JSON.stringify), or { error } when it can't be
// packed exactly. cards: the cards folder's name, written into the snapshot so readers can find it (same folder).
export function packSnapshot(snapshot, { cards = 'snapshot-cards', parts = CARD_PARTS } = {}) {
  try {
    const s = JSON.parse(JSON.stringify(snapshot)); // what a reader of the plain form would see (undefined dropped, NaN null)
    if (!Array.isArray(s.tokens)) return { error: 'tokens is not a list' };
    const T = s.tokens;
    if (!T.every(t => t && typeof t === 'object' && !Array.isArray(t))) return { error: 'a token is not an object' };
    const mints = T.map(t => t.m);
    if (!mints.every(m => typeof m === 'string' && m) || new Set(mints).size !== mints.length) return { error: 'mints missing or repeated (the cards file is keyed by mint)' };
    const keys = keyOrder(T);
    if (!keys) return { error: 'tokens disagree on the order of their fields' };
    const mainKeys = keys.filter(k => !CARD_KEYS.includes(k)), cardKeys = keys.filter(k => CARD_KEYS.includes(k));
    const mainPart = packCols(T, mainKeys);
    if (!/^[A-Za-z0-9_-]+$/.test(cards) || !(Number.isInteger(parts) && parts >= 1 && parts <= 256)) return { error: 'bad cards folder name or number of parts' };
    const byPart = Array.from({ length: parts }, () => []);
    for (const t of T) byPart[cardPart(t.m, parts)].push(Object.fromEntries([['m', t.m], ...cardKeys.filter(k => Object.hasOwn(t, k)).map(k => [k, t[k]])]));
    const cardsDocs = byPart.map((rows, part) => {
      const c = packCols(rows, ['m', ...cardKeys]);
      return {
        format: CARDS_FORMAT, generated_at: s.generated_at ?? null, part, parts,
        about: 'Per token, what only its card needs: p the main pool address, img the logo, pn (a few tokens) CoinGecko\'s name for the main pool where it names the token as its quote. Keyed by m (mint); this part holds the mints cardPart() puts here, and the rest of each token is in snapshot.json. Read with lib/snapshot-format.js.',
        n: c.n, keys: ['m', ...cardKeys], cols: c.cols,
      };
    });
    const main = {};
    for (const [k, v] of Object.entries(s)) main[k] = k === 'tokens' ? { format: FORMAT, n: mainPart.n, keys, cards, card_parts: parts, cols: mainPart.cols } : v;
    // the check: the packed form, as a reader gets it from the files, gives back the plain form exactly
    const back = unpackSnapshot(JSON.parse(JSON.stringify(main)), JSON.parse(JSON.stringify(cardsDocs)));
    if (JSON.stringify(back) !== JSON.stringify(s)) return { error: 'the packed form does not give back the same snapshot' };
    return { main, cards: cardsDocs };
  } catch (e) { return { error: String(e && e.message || e).slice(0, 200) }; }
}

// the mint of every row (the cards file is keyed by it)
const need1 = (cols, n) => { const c = decodeCol('m', cols.m, n, null, null); if (c.rows) throw new Error('snapshot tokens: a token without a mint'); return c.vals; };

// A part of the cards folder (or a list of parts) -> Map mint -> { p?, img? } (only the fields the files hold)
export function cardMap(cardsDoc, map = new Map()) {
  if (Array.isArray(cardsDoc)) { for (const d of cardsDoc) cardMap(d, map); return map; }
  if (!cardsDoc || cardsDoc.format !== CARDS_FORMAT || !Number.isInteger(cardsDoc.n) || !Array.isArray(cardsDoc.keys)) throw new Error('not a SHED cards file');
  const rows = unpackRows(cardsDoc.n, cardsDoc.keys, cardsDoc.cols);
  for (const r of rows) { const { m, ...rest } = r; if (typeof m === 'string') map.set(m, rest); }
  return map;
}

// A snapshot in either form -> the plain form (tokens a list of objects, as scripts/fetch-snapshot.mjs builds them).
// cardsDoc: the cards folder's parts (a list, or one part), or null to leave p and img out (the page loads them when a
// card opens).
export function unpackSnapshot(snap, cardsDoc = null) {
  if (!isPacked(snap)) return snap;
  const tk = snap.tokens, n = tk.n, keys = tk.keys;
  if (!Number.isInteger(n) || n < 0 || !Array.isArray(keys) || !tk.cols) throw new Error('snapshot tokens: bad header');
  for (const k of CARD_KEYS) if (tk.cols[k]) throw new Error(`snapshot tokens: ${k} belongs in the cards file`);
  const cm = cardsDoc ? cardMap(cardsDoc) : null, mints = cm && n ? need1(tk.cols, n) : null;
  const tokens = unpackRows(n, keys, tk.cols, cm ? r => cm.get(mints[r]) : null);
  const out = {};
  for (const [k, v] of Object.entries(snap)) out[k] = k === 'tokens' ? tokens : v;
  return out;
}

// For Node: read a snapshot file in either form. readFile(path) -> text (fs.readFileSync(path, 'utf8')).
// cards: 'need' (throw if a part of the cards folder can't be read), 'try' (leave p and img out if one can't), 'skip'.
export function readSnapshotFile(path, readFile, { cards = 'try' } = {}) {
  const snap = JSON.parse(readFile(path));
  if (!isPacked(snap)) return snap;
  const info = cardsInfo(snap);
  let docs = null;
  if (cards !== 'skip') {
    const dir = String(path).replace(/[^/\\]*$/, '') + (info ? info.dir : '');
    try {
      if (!info) throw new Error('no cards folder named');
      docs = Array.from({ length: info.parts }, (_, i) => JSON.parse(readFile(`${dir}/${i}.json`)));
      docs.forEach((d, i) => { if (d.part !== i || d.parts !== info.parts) throw new Error(`part ${i} is not the one named`); });
      cardMap(docs);
    } catch (e) { if (cards === 'need') throw new Error(`${path}: its cards folder ${dir} could not be read (${String(e.message).slice(0, 120)})`); docs = null; }
  }
  return unpackSnapshot(snap, docs);
}

// Where the script writes the cards folder for a snapshot written to `path` (data/snapshot.json -> data/snapshot-cards).
export const cardsPathFor = path => String(path).replace(/(\.json)?$/, '-cards');
