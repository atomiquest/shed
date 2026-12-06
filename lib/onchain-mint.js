// SHED's reading of a launch token's mint account on Solana, for the warning sign `authority` (atomiquest's pick, 6 Dec;
// docs/PLAN.md, "Ideas from a look at the track, 6 Dec", item 2). Used by scripts/fetch-snapshot.mjs (the scene) and
// scripts/census.mjs, so both read the sign by one rule. Plain ESM, no dependencies: the caller passes its fetch and its
// RPC URL, as for lib/onchain-liquidity.js.
//
// Why: until 6 Dec the sign read CoinGecko's mint_authority and freeze_authority (tokens/{address}/info). Those say
// "no" or nothing (null) and never name the Token-2022 extensions a launchpad can switch on. Read on Solana on 6 Dec,
// 4 of the 5 tokens still trading in the snapshot of 02:37 UTC carried a 1% transfer fee CoinGecko's fields don't show
// (3 of them with a fee authority still set), and CoinGecko said nothing about the authorities of 3 of them.
//
// The read: getMultipleAccounts with encoding jsonParsed, up to 100 mints a call (the RPC's limit), commitment
// confirmed. The RPC decodes the mint (Solana's account decoder: parsed.type "mint", parsed.info.mintAuthority,
// freezeAuthority, and for Token-2022 parsed.info.extensions, each { extension, state }); field names checked on 6 Dec
// against live mints and agave's account-decoder-client-types (UiExtension: tag "extension", content "state", camelCase).
//
// What counts (MINT_RULE.counts; data-analyst, 6 Dec). The sign is met when a mint or freeze authority is still set,
// or when the mint has one of these Token-2022 extensions in a state that lets someone tax, block or take transfers:
//   fee       transferFeeConfig whose fee authority (transferFeeConfigAuthority) is still set, whatever the fee is now,
//             zero included: that authority can raise it or switch one on (atomiquest, 6 Dec). A fee no one can change
//             (no fee authority) is not a sign: it is recorded as a fact (fee, fee_fixed) for the token card. Reason: a
//             fixed fee a launchpad puts on most of its launches is no danger, and flagging it would make the sign say
//             only which launchpad a token came from.
//             fee (basis points), either way: the fee in force now or set to take over (basis points over 0 and a
//             maximum fee over 0): the newer fee, or the older one while the newer one's epoch hasn't come; an older
//             fee the newer one has replaced is history. With a fee authority set it is given even when 0. Token-2022
//             picks the fee by epoch (the newer fee from its epoch on), so the current epoch is asked (getEpochInfo,
//             once a run) only when an older fee over zero sits beside a newer one of zero; if that call fails, fee is
//             left out for those tokens (the sign doesn't depend on it).
//   hook      transferHook with a program set (programId): that program runs on every transfer and can refuse it.
//   delegate  permanentDelegate with a delegate set: it can move or burn any holder's tokens.
//   frozen    defaultAccountState frozen: every new token account starts frozen until the freeze authority thaws it.
//   pause     pausableConfig with an authority set, or paused now: transfers can be stopped.
// Not counted (MINT_RULE.not_counted): nonTransferable (a token that can't be transferred can't trade in a pool, so no
// token still trading has it) and mintCloseAuthority (the mint can be closed only when its supply is zero, so it can't
// touch anyone's tokens while anyone holds some). Nor a transfer fee with no fee authority (a fact, above), a transfer hook with no
// program, or the other extensions (metadata, confidential transfers, interest, scaled amounts, groups).
//
// A read that fails for a mint (the call failed or ran out of time, no such account, not a token mint, an extension
// the RPC couldn't decode, a reply not as expected) is { ok: false, reason } and never a guess: the caller keeps
// CoinGecko's fields for that token and counts it apart.
//
// The RPC URL can hold a key. Nothing here logs it, returns it or puts it in a reason: a reason is the RPC method and
// one of a fixed set of short phrases. Nothing here throws into the caller either.

import { PUBLIC_RPC, KEY_HELPERS } from './onchain-liquidity.js';

const { isKey } = KEY_HELPERS;
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const MINTS_PER_CALL = 100; // getMultipleAccounts' limit

// The rule in words, for the snapshot (warning_signs), the census file and "How we count".
export const MINT_RULE = {
  counts: ['fee', 'hook', 'delegate', 'frozen', 'pause'],
  text: 'read on Solana by SHED from the token\'s mint account (getMultipleAccounts, jsonParsed), not a CoinGecko field: the mint authority and freeze authority, and for a Token-2022 mint the extensions that let someone tax, block or take transfers (tx): fee, a transfer fee whose fee authority (transferFeeConfigAuthority) is still set, whatever the fee is now, zero included; hook, a transfer hook with a program set; delegate, a permanent delegate; frozen, default account state frozen; pause, pausable with an authority set or paused now',
  not_counted: 'a transfer fee with no fee authority (no one can change it): recorded on the token as a fact (w.fee with w.feefix) and shown on its card, never a sign; nonTransferable (a token that can\'t be transferred can\'t trade in a pool, so no token still trading has it); mintCloseAuthority (the mint can be closed only when its supply is zero, so it can\'t touch anyone\'s tokens while anyone holds some); a transfer hook with no program; every other extension',
  fee: 'w.fee: the transfer fee in basis points (100 = 1%) in force now or set to take over (transferFeeConfig: the newer fee, or the older one before the newer one\'s epoch; a fee counts only with basis points and maximum fee both over 0). With the sign (fee in tx) it is given even when 0 and left out when the epoch that decides it couldn\'t be read; with feefix (no fee authority: no one can change it) only when over 0, and then it is a fact, not a sign',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
// A u64 or u16 as the RPC sends it (a number; past 2^53 rounded, which only matters for "over 0"): a whole number >= 0, or NaN.
const whole = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN);
const authorityOf = v => (v === null ? 'no' : isKey(v) ? 'yes' : undefined); // undefined: not as expected

// The facts of one account from a jsonParsed getMultipleAccounts reply. epoch: the current epoch, or null when not
// known (asked only where it decides). Returns { ok: true, program, ma, fa, tx: [...], fee?, fee_fixed?: true,
// needs_epoch?: true, seen: [extension names] } or { ok: false, reason }.
export function mintFacts(account, epoch = null) {
  if (account === null) return { ok: false, reason: 'no such account' };
  if (!account || typeof account !== 'object') return { ok: false, reason: 'reply not as expected' };
  const program = account.owner === TOKEN ? 'token' : account.owner === TOKEN22 ? 'token-2022' : null;
  const parsed = account.data && typeof account.data === 'object' && !Array.isArray(account.data) ? account.data.parsed : null;
  if (!program || !parsed || parsed.type !== 'mint' || !parsed.info || typeof parsed.info !== 'object') return { ok: false, reason: 'not a token mint' };
  const info = parsed.info, ma = authorityOf(info.mintAuthority), fa = authorityOf(info.freezeAuthority);
  if (!ma || !fa) return { ok: false, reason: 'reply not as expected' };
  const ext = info.extensions === undefined ? [] : info.extensions;
  if (!Array.isArray(ext) || ext.some(e => !e || typeof e.extension !== 'string')) return { ok: false, reason: 'reply not as expected' };
  if (ext.some(e => e.extension === 'unparseableExtension')) return { ok: false, reason: 'an extension the RPC could not decode' };
  if (program === 'token' && ext.length) return { ok: false, reason: 'reply not as expected' };
  const out = { ok: true, program, ma, fa, tx: [], seen: ext.map(e => e.extension) };
  const state = name => { const e = ext.find(x => x.extension === name); return e ? (e.state && typeof e.state === 'object' ? e.state : undefined) : null; };
  // fee: the fee in force now or set to take over (Token-2022's get_epoch_fee: the newer fee from its epoch on)
  const tf = state('transferFeeConfig');
  if (tf === undefined) return { ok: false, reason: 'reply not as expected' };
  if (tf) {
    const fee = f => { const bp = whole(f?.transferFeeBasisPoints), max = whole(f?.maximumFee), ep = whole(f?.epoch); return { bp, ep, on: bp > 0 && max > 0, ok: Number.isFinite(bp) && Number.isFinite(max) && Number.isFinite(ep) }; };
    const older = fee(tf.olderTransferFee), newer = fee(tf.newerTransferFee);
    if (!older.ok || !newer.ok) return { ok: false, reason: 'reply not as expected' };
    // fee (basis points): the newer fee's when it is over zero; else the older one's while it is still in force
    const auth = tf.transferFeeConfigAuthority;
    if (auth !== null && !isKey(auth)) return { ok: false, reason: 'reply not as expected' };
    let bp = newer.on ? newer.bp : 0, known = true;
    if (older.on && !newer.on) { // only here does the epoch decide: the older fee is in force until the newer one's epoch
      if (!Number.isFinite(epoch)) { known = false; out.needs_epoch = true; }
      else if (epoch < newer.ep) bp = older.bp;
    }
    if (auth !== null) { out.tx.push('fee'); if (known) out.fee = bp; }   // the sign: someone can raise it or switch one on
    else if (known && bp > 0) { out.fee = bp; out.fee_fixed = true; }    // a fact: a fee no one can change
  }
  const hook = state('transferHook'), del = state('permanentDelegate'), das = state('defaultAccountState'), pause = state('pausableConfig');
  if ([hook, del, das, pause].includes(undefined)) return { ok: false, reason: 'reply not as expected' };
  if (hook && hook.programId !== null && hook.programId !== undefined) { if (!isKey(hook.programId)) return { ok: false, reason: 'reply not as expected' }; out.tx.push('hook'); }
  if (del && del.delegate !== null && del.delegate !== undefined) { if (!isKey(del.delegate)) return { ok: false, reason: 'reply not as expected' }; out.tx.push('delegate'); }
  if (das) { if (typeof das.accountState !== 'string') return { ok: false, reason: 'reply not as expected' }; if (das.accountState === 'frozen') out.tx.push('frozen'); }
  if (pause) { if (pause.paused === true || isKey(pause.authority)) out.tx.push('pause'); }
  return out;
}

// The sign from a token's facts (w): 'met', 'clear' or 'unmeasured'. The same rule for both scripts and the page.
//   met         ma or fa 'yes', or any extension in tx
//   clear       ma and fa 'no' (a fixed fee, w.feefix, is a fact and never meets it)
//   unmeasured  otherwise (neither source said)
// With ao 'coingecko' (the read on Solana failed) only CoinGecko's ma and fa are there: no tx, as before 6 Dec.
export function authoritySign(w) {
  if (!w || typeof w !== 'object') return 'unmeasured';
  if (w.ma === 'yes' || w.fa === 'yes' || (Array.isArray(w.tx) && w.tx.length > 0)) return 'met';
  if (w.ma === 'no' && w.fa === 'no') return 'clear';
  return 'unmeasured';
}

// Reads the mint accounts of the given mints on Solana.
//   fetch      the caller's fetch;  rpcUrl the RPC endpoint (may hold a key; never logged or returned), PUBLIC_RPC when empty
//   mints      [mint, ...]; duplicates and malformed keys are dropped (malformed ones get { ok: false, reason: 'not a key' })
//   maxMints   the most mints read in a run; the rest get { ok: false, reason: 'not asked: over the run limit' }
//   timeoutMs  per call, one retry; deadline (ms timestamp): no call starts or runs past it (the rest: 'not asked: out of time')
//   pauseMs    wait after each call (the public endpoint is rate limited)
// Returns { results: Map(mint -> mintFacts(...)), rpc_calls, rpc_failed, slot, epoch, epoch_from, asked, read, failed,
// failed_by_reason, not_asked, extensions_seen: { name: tokens }, ms }. Never throws.
export async function readMints({ fetch: doFetch, rpcUrl, mints, maxMints = 1000, timeoutMs = 8000, deadline = Infinity, pauseMs = 0 }) {
  const t0 = Date.now(), url = (typeof rpcUrl === 'string' && rpcUrl.trim()) || PUBLIC_RPC;
  const out = { results: new Map(), rpc_calls: 0, rpc_failed: 0, slot: null, epoch: null, epoch_from: null, asked: 0, read: 0, failed: 0, failed_by_reason: {}, not_asked: 0, extensions_seen: {}, ms: 0 };
  const all = [...new Set((Array.isArray(mints) ? mints : []).filter(m => typeof m === 'string'))];
  for (const m of all) if (!isKey(m)) out.results.set(m, { ok: false, reason: 'not a key' });
  const want = all.filter(isKey), ask = want.slice(0, Math.max(0, maxMints));
  for (const m of want.slice(ask.length)) out.results.set(m, { ok: false, reason: 'not asked: over the run limit' });
  const rpc = async (method, params) => {
    let reason = 'no reply';
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(Math.min(reason === 'HTTP 429' ? 1500 : 400, Math.max(0, deadline - Date.now())));
      const left = Math.min(timeoutMs, deadline - Date.now());
      if (!(left >= 200)) { if (!attempt) reason = 'out of time'; break; }
      out.rpc_calls++;
      try {
        const res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: out.rpc_calls, method, params }), signal: AbortSignal.timeout(left) });
        if (!res.ok) { reason = `HTTP ${+res.status || 0}`; if (res.status === 429 || res.status >= 500) continue; break; }
        const j = await res.json();
        if (j && j.error) { reason = `RPC error ${Number.isFinite(+j.error.code) ? +j.error.code : 'without a code'}`; continue; }
        if (!j || j.result === undefined || j.result === null) { reason = 'reply had no result'; continue; }
        if (pauseMs > 0) await sleep(pauseMs);
        return { ok: true, result: j.result };
      } catch (e) { // never e.message: a network error's text can name the host
        reason = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : e instanceof SyntaxError ? 'reply was not JSON' : 'network error';
      }
    }
    out.rpc_failed++;
    return { ok: false, reason: `${method}: ${reason}` };
  };
  try {
    const rows = new Map(); // mint -> account (or null) from a reply
    for (let i = 0; i < ask.length; i += MINTS_PER_CALL) {
      const part = ask.slice(i, i + MINTS_PER_CALL);
      if (!(deadline - Date.now() >= 200)) { for (const m of part) out.results.set(m, { ok: false, reason: 'not asked: out of time' }); continue; }
      out.asked += part.length;
      const r = await rpc('getMultipleAccounts', [part, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
      const vals = r.ok && Array.isArray(r.result?.value) && r.result.value.length === part.length ? r.result.value : null;
      if (!vals) { const why = r.ok ? 'getMultipleAccounts: reply not as expected' : r.reason; for (const m of part) out.results.set(m, { ok: false, reason: why }); continue; }
      const slot = +r.result.context?.slot;
      if (Number.isFinite(slot)) out.slot = Math.max(out.slot || 0, slot);
      part.forEach((m, j) => rows.set(m, vals[j]));
    }
    let facts = [...rows].map(([m, a]) => [m, a, mintFacts(a, null)]);
    // the epoch only where it decides a fee (an older fee over zero beside a newer one of zero), once
    if (facts.some(([, , f]) => f.needs_epoch)) {
      const e = await rpc('getEpochInfo', [{ commitment: 'confirmed' }]);
      const ep = e.ok ? whole(e.result?.epoch) : NaN;
      if (Number.isFinite(ep)) { out.epoch = ep; out.epoch_from = 'getEpochInfo'; facts = facts.map(([m, a, f]) => [m, a, f.needs_epoch ? mintFacts(a, ep) : f]); }
      else out.epoch_from = e.ok ? 'getEpochInfo: reply not as expected' : e.reason;
    }
    for (const [m, , f] of facts) { delete f.needs_epoch; out.results.set(m, f); }
  } catch { /* never thrown to the caller: what wasn't set below fails */ }
  for (const m of ask) if (!out.results.has(m)) out.results.set(m, { ok: false, reason: 'not read' });
  for (const m of want) {
    const f = out.results.get(m);
    if (f.ok) { out.read++; for (const n of new Set(f.seen)) out.extensions_seen[n] = (out.extensions_seen[n] || 0) + 1; }
    else if (f.reason.startsWith('not asked')) out.not_asked++;
    else { out.failed++; out.failed_by_reason[f.reason] = (out.failed_by_reason[f.reason] || 0) + 1; }
  }
  out.ms = Date.now() - t0;
  return out;
}
