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
//             (no fee authority) is not a sign: it is recorded as a fact (fee, fee_fixed), counted in How we count. Reason: a
//             fixed fee a launchpad puts on most of its launches is no danger, and flagging it would make the sign say
//             only which launchpad a token came from.
//             Not a sign either (atomiquest, 6 Dec): a fee whose fee authority is the launchpad's own account
//             (lib/launchpad-accounts.js). After the token leaves its curve, an account of the launchpad's platform:
//             fee_lp, a fact told in How we count under that launchpad. On the curve, Raydium LaunchLab's own program address holds it (no
//             instruction of that program changes a fee) until the token leaves the curve, when the program hands it
//             to the account named in the launch's platform config (transfer_fee_extension_auth); readMints reads
//             that config (given the token's launch pool) and the fee is the launchpad's (fee_lp, fee_curve) only
//             when the account it names is one of the launchpad's own. Otherwise, or when that read fails, the fee
//             stays a sign: someone other than the launchpad gets the setting, or SHED can't tell who.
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
import { launchpadFeeHolder, LAUNCHLAB_PROGRAM } from './launchpad-accounts.js';

const { isKey, b58 } = KEY_HELPERS;
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const MINTS_PER_CALL = 100; // getMultipleAccounts' limit

// The rule in words, for the snapshot (warning_signs), the census file and "How we count".
export const MINT_RULE = {
  counts: ['fee', 'hook', 'delegate', 'frozen', 'pause'],
  text: 'read on Solana by SHED from the token\'s mint account (getMultipleAccounts, jsonParsed), not a CoinGecko field: the mint authority and freeze authority, and for a Token-2022 mint the extensions that let someone tax, block or take transfers (tx): fee, a transfer fee whose fee authority (transferFeeConfigAuthority) is still set and is not the launchpad\'s own account (launchpad_fee), whatever the fee is now, zero included; hook, a transfer hook with a program set; delegate, a permanent delegate; frozen, default account state frozen; pause, pausable with an authority set or paused now',
  not_counted: 'a transfer fee with no fee authority (no one can change it): recorded on the token as a fact (w.fee with w.feefix) and counted in How we count, not shown on its card, never a sign; a transfer fee whose fee authority is the launchpad\'s own account (launchpad_fee): a fact about the launchpad (w.fee with w.feelp), given in How we count under that launchpad, not on the token\'s card, never a sign; nonTransferable (a token that can\'t be transferred can\'t trade in a pool, so no token still trading has it); mintCloseAuthority (the mint can be closed only when its supply is zero, so it can\'t touch anyone\'s tokens while anyone holds some); a transfer hook with no program; every other extension',
  fee: 'w.fee: the transfer fee in basis points (100 = 1%) in force now or set to take over (transferFeeConfig: the newer fee, or the older one before the newer one\'s epoch; a fee counts only with basis points and maximum fee both over 0). With the sign (fee in tx) or with feelp it is given even when 0 and left out when the epoch that decides it couldn\'t be read; with feefix (no fee authority: no one can change it) only when over 0, and then it is a fact, not a sign',
  launchpad_fee: 'a transfer fee whose fee authority is the launchpad\'s own (atomiquest, 6 Dec), from the list in lib/launchpad-accounts.js, each account proved on Solana (a PDA of the launchpad\'s program, the launchpad\'s platform config naming it, or a hand-off signed by an account so named), never by frequency: w.feelp, the CoinGecko launchpad id (launchpads[].id) whose account it is. After the token leaves its curve: that launchpad\'s own account holds it and can change the fee. On the curve (w.feecv 1): Raydium LaunchLab\'s program address holds it (seed vault_auth_seed; no instruction of the program changes a fee) and hands it, when the token leaves the curve, to the account its launch\'s platform config names (transfer_fee_extension_auth); read on Solana from the token\'s launch pool and that config, and a launchpad fee only when that account is the launchpad\'s own. Otherwise, or when that read fails, the fee stays a sign. A fact about the launchpad, given in How we count under that launchpad, not on the token\'s card, never counted in ws, with_signs or met',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
// A u64 or u16 as the RPC sends it (a number; past 2^53 rounded, which only matters for "over 0"): a whole number >= 0, or NaN.
const whole = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN);
const authorityOf = v => (v === null ? 'no' : isKey(v) ? 'yes' : undefined); // undefined: not as expected

// The facts of one account from a jsonParsed getMultipleAccounts reply. epoch: the current epoch, or null when not
// known (asked only where it decides). Returns { ok: true, program, ma, fa, tx: [...], fee?, fee_fixed?: true,
// fee_lp?: launchpad id, fee_curve?: 'ask', needs_epoch?: true, seen: [extension names] } or { ok: false, reason }.
// fee_curve 'ask': the fee authority is Raydium LaunchLab's program on the curve, so tx has fee until readMints finds
// whose the setting becomes after the curve (it then sets fee_lp and fee_curve true, or drops fee_curve).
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
    const holder = auth === null ? null : launchpadFeeHolder(auth);
    if (holder && !holder.curve) { out.fee_lp = holder.lp; if (known) out.fee = bp; } // a fact: the launchpad's own account holds it
    else if (auth !== null) {                                                // the sign: someone can raise it or switch one on
      out.tx.push('fee'); if (known) out.fee = bp;
      if (holder) out.fee_curve = 'ask'; // the launchpad's program on the curve: readMints asks whose it becomes after
    }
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

// Raydium LaunchLab's accounts, as its on-chain IDL (raydium_launchpad 0.2.0, read 6 Dec) lays them out: the pool
// (PoolState: status, 0 while funding on the curve and 1 while migrating; platform_config; base_mint) and the platform
// config (PlatformConfig: transfer_fee_extension_auth, which the program makes the fee authority when the token leaves
// its curve). Anchor discriminators, checked against live accounts on 6 Dec.
const LL_POOL = { disc: 'f7ede3f5d7c3de46', status: 17, config: 173, base: 205, min: 269 };
const LL_CONFIG = { disc: 'a04e8000f853e6a0', fee_auth: 728, min: 760 };

// Reads the mint accounts of the given mints on Solana.
//   fetch      the caller's fetch;  rpcUrl the RPC endpoint (may hold a key; never logged or returned), PUBLIC_RPC when empty
//   mints      [mint, ...]; duplicates and malformed keys are dropped (malformed ones get { ok: false, reason: 'not a key' })
//   pools      optional Map(mint -> its launch pool's address) (the registry's launchPool). Read only for a fee that
//              Raydium LaunchLab's program holds on the curve (fee_curve 'ask'): the pool, then its platform config,
//              to find whose the setting becomes when the token leaves the curve (lib/launchpad-accounts.js)
//   maxMints   the most mints read in a run; the rest get { ok: false, reason: 'not asked: over the run limit' }
//   timeoutMs  per call, one retry; deadline (ms timestamp): no call starts or runs past it (the rest: 'not asked: out of time')
//   pauseMs    wait after each call (the public endpoint is rate limited)
// Returns { results: Map(mint -> mintFacts(...)), rpc_calls, rpc_failed, slot, epoch, epoch_from, asked, read, failed,
// failed_by_reason, not_asked, extensions_seen: { name: tokens }, curve_fee, ms }. curve_fee, over the fees LaunchLab's
// program holds on the curve: { asked, launchpad (the setting goes to a launchpad's own account: a fact), other (to
// another account: the sign stays), failed, failed_by_reason (the sign stays) }. Never throws.
export async function readMints({ fetch: doFetch, rpcUrl, mints, pools = null, maxMints = 1000, timeoutMs = 8000, deadline = Infinity, pauseMs = 0 }) {
  const t0 = Date.now(), url = (typeof rpcUrl === 'string' && rpcUrl.trim()) || PUBLIC_RPC;
  const out = { results: new Map(), rpc_calls: 0, rpc_failed: 0, slot: null, epoch: null, epoch_from: null, asked: 0, read: 0, failed: 0, failed_by_reason: {}, not_asked: 0, extensions_seen: {}, curve_fee: { asked: 0, launchpad: 0, other: 0, failed: 0, failed_by_reason: {} }, ms: 0 };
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
    // a fee LaunchLab's program holds on the curve: whose it becomes after, from the launch pool and its platform config
    const curve = facts.filter(([, , f]) => f.ok && f.fee_curve === 'ask').map(([m, , f]) => ({ m, f, pool: pools instanceof Map ? pools.get(m) : undefined }));
    if (curve.length) await curveHolders(curve, rpc, out.curve_fee);
    for (const [m, , f] of facts) { delete f.needs_epoch; if (f.fee_curve !== true) delete f.fee_curve; out.results.set(m, f); }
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

// For fees Raydium LaunchLab's program holds on the curve (items { m, f, pool }): reads each launch pool, then the
// platform configs they name (getMultipleAccounts, base64, up to 100 a call), and marks a fee the launchpad's (f.fee_lp,
// f.fee_curve true, fee out of f.tx) when the config's transfer_fee_extension_auth is a launchpad's own account
// (lib/launchpad-accounts.js, not itself a curve address). Anything not as expected leaves the sign. Never throws.
async function curveHolders(items, rpc, st) {
  const fail = (it, why) => { it.done = true; st.failed++; st.failed_by_reason[why] = (st.failed_by_reason[why] || 0) + 1; };
  const data = a => (a && Array.isArray(a.data) && a.data[1] === 'base64' && typeof a.data[0] === 'string' ? Buffer.from(a.data[0], 'base64') : null);
  const many = async (keys, onEach, label) => {
    for (let i = 0; i < keys.length; i += MINTS_PER_CALL) {
      const part = keys.slice(i, i + MINTS_PER_CALL);
      const r = await rpc('getMultipleAccounts', [part, { encoding: 'base64', commitment: 'confirmed' }]);
      const vals = r.ok && Array.isArray(r.result?.value) && r.result.value.length === part.length ? r.result.value : null;
      part.forEach((k, j) => onEach(k, vals ? vals[j] : undefined, vals ? null : `${label}: ${r.ok ? 'reply not as expected' : r.reason}`));
    }
  };
  st.asked += items.length;
  for (const it of items) if (!isKey(it.pool)) fail(it, 'no launch pool known');
  const byPool = new Map();
  for (const it of items) if (!it.done) byPool.set(it.pool, [...(byPool.get(it.pool) || []), it]);
  await many([...byPool.keys()], (pool, a, err) => {
    for (const it of byPool.get(pool)) {
      if (err) { fail(it, err); continue; }
      const d = data(a);
      if (!a || a.owner !== LAUNCHLAB_PROGRAM || !d || d.length < LL_POOL.min || d.subarray(0, 8).toString('hex') !== LL_POOL.disc) { fail(it, 'launch pool: not a LaunchLab pool'); continue; }
      if (b58(d.subarray(LL_POOL.base, LL_POOL.base + 32)) !== it.m) { fail(it, 'launch pool: another token\'s'); continue; }
      if (d[LL_POOL.status] > 1) { fail(it, 'launch pool: has left its curve'); continue; }
      it.config = b58(d.subarray(LL_POOL.config, LL_POOL.config + 32));
    }
  }, 'launch pool');
  const byConfig = new Map();
  for (const it of items) if (!it.done && it.config) byConfig.set(it.config, [...(byConfig.get(it.config) || []), it]);
  await many([...byConfig.keys()], (config, a, err) => {
    for (const it of byConfig.get(config)) {
      if (err) { fail(it, err); continue; }
      const d = data(a);
      if (!a || a.owner !== LAUNCHLAB_PROGRAM || !d || d.length < LL_CONFIG.min || d.subarray(0, 8).toString('hex') !== LL_CONFIG.disc) { fail(it, 'platform config: not as expected'); continue; }
      const holder = launchpadFeeHolder(b58(d.subarray(LL_CONFIG.fee_auth, LL_CONFIG.fee_auth + 32)));
      it.done = true;
      if (holder && !holder.curve) { it.f.fee_lp = holder.lp; it.f.fee_curve = true; it.f.tx = it.f.tx.filter(x => x !== 'fee'); st.launchpad++; }
      else st.other++;
    }
  }, 'platform config');
  for (const it of items) if (!it.done) fail(it, 'not read');
}
