// The calibration verdict of the 30-day sample (scripts/sample-30day.mjs, Step 2) and its statistics, as plain functions
// with no network, so scripts/sample-calibration.test.mjs can recompute a stored verdict from data/sample-30day.json.
// Moved out of sample-30day.mjs unchanged on 8 Dec, with one addition: mergeCalibration(), for a calibration-only run
// (--calibration-only) that checks some launchpads again over another window and keeps the October listing, its
// judgements and the other launchpads' verdicts exactly as they are.
export const DAY = 24 * 3600e3;

// Wilson 95% interval, two-sided Fisher exact test
export function wilson(k, n) {
  if (!n) return null;
  const z = 1.959964, p = k / n, z2 = z * z, den = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / den, half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / den;
  return [+Math.max(0, centre - half).toFixed(4), +Math.min(1, centre + half).toFixed(4)];
}
export const share = (k, n) => ({ k, n, pct: n ? +(100 * k / n).toFixed(2) : null, ci95: wilson(k, n) });
const lf = (() => { const t = [0]; return n => { while (t.length <= n) t.push(t[t.length - 1] + Math.log(t.length)); return t[n]; }; })();
// Two-sided Fisher exact p for [[a, b], [c, d]]: the sum of the probabilities of all tables with the same margins that
// are no more likely than the one observed.
export function fisher(a, b, c, d) {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  if (!r1 || !r2) return null;
  const lp = x => lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x);
  const obs = lp(a); let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const q = lp(x); if (q <= obs + 1e-7) p += Math.exp(q); }
  return +Math.min(1, p).toPrecision(4);
}

// Lasted n days, as the page counts it (fetch-snapshot.mjs ruleCheck): D null, or D - L over n days.
export const lasted = (t, days) => t.D === null || t.D - t.t > days * DAY;
// allIds: our five launchpad labels. A found token whose launch pool CoinGecko lists under a dex id outside them is
// other_dex and left out; one under another of the five stays in (and counts against the label check).
export function summarise(tokens, lpIds, now, daysList, allIds) {
  const one = ts => {
    const ours = ts.filter(t => !(t.found && t.cg_dex && !allIds.includes(t.cg_dex)));
    const other = ts.length - ours.length;
    const found = ours.filter(t => t.found), judged = found.filter(t => t.judged), unfound = ours.filter(t => !t.found);
    const r = { sampled: ts.length, other_dex: other, found: found.length, found_inactive_only: found.filter(t => t.found === 'inactive').length, unfound: unfound.length, judged: judged.length, not_judged: found.length - judged.length, found_share: share(found.length, ours.length), lasted: {} };
    const labelled = found.filter(t => t.cg_dex);
    r.label_check = { with_cg_dex: labelled.length, same_as_ours: labelled.filter(t => t.cg_dex === t.lp).length, other_dex: other };
    for (const d of daysList) {
      const old = judged.filter(t => t.t <= now - d * DAY), un = unfound.filter(t => t.t <= now - d * DAY);
      const k = old.filter(t => lasted(t, d)).length;
      r.lasted[d] = { unfound_left_out: share(k, old.length), unfound_as_dead: share(k, old.length + un.length) };
    }
    return r;
  };
  const out = {};
  for (const id of lpIds) out[id] = one(tokens.filter(t => t.lp === id));
  out.all = one(tokens.filter(t => lpIds.includes(t.lp)));
  out.all.note = 'All launchpads pooled, each sampled up to the same n: not weighted by how many launches each made.';
  return out;
}

// The calibration passes a launchpad only with at least this many followed launches found in the onchain list and
// judged for day one (and as many in the December sample); below that a Fisher test can't see any difference.
export const CAL_MIN = { coverage: 5, day_one: 10 };
export const CAL_RULE = `Pass per launchpad: the D self-check finds no disagreement; no launch followed from birth is missing from the onchain list, at least ${CAL_MIN.coverage} are conclusively in it and none has another label; day-one survival of the December sample (found, unfound left out) against the launches followed from birth, both judged now with the same code, Fisher exact p >= 0.05 with at least ${CAL_MIN.day_one} in each; CoinGecko gives our label to at least 90% of the December launch pools it lists. Overall: every launchpad passes and the pooled day-one test has p >= 0.05.`;
export const selfOkOf = s => !!s && s.checked > 0 && s.disagree === 0 && s.rules_match === true;

// The self-check's view of scripts/fetch-snapshot.mjs (src: its source): its lastQualified, drop-off from candles,
// liqOk and alive test, rebuilt from the source text, so the sample's D can be compared with the main script's for the
// same inputs. ours: the sample script's { RULES, CANDLE, WINDOW, HOUR }. Throws if a piece can't be found.
// Since 4 Dec the main script splits the drop-off: candleDeath (the drop-off from candles, the 2 Dec deathOf, which the
// sample copies), then the last run that counted the launch as still trading (registry) and dates from readings on
// Solana (adjustDeath), neither of which a sampled launch has; and its alive test is stillTrading. RULES now refers to
// other modules' constants, so only its three numeric bars are read, as numbers, without running it. Where the source
// still has the 2 Dec forms (const deathOf = t => ..., const alive = liqOk(t) && ...), those are read as before.
export function readMainFunctions(src, { RULES, CANDLE, WINDOW, HOUR }) {
  const block = /const RULES = (\{[\s\S]*?\n\});/.exec(src)[1];
  const keys = ['alive_reserve_usd', 'volume_24h_usd', 'liquidity_unknown_below_usd'];
  const rules = Object.fromEntries(keys.map(k => [k, +(new RegExp(`\\n\\s*${k}:\\s*([0-9.e_]+)\\s*,`).exec(block)?.[1]?.replace(/_/g, '') ?? NaN)]));
  const fn = /\nfunction lastQualified\(series, now\) \{[\s\S]*?\n\}\n/.exec(src)[0];
  const candle = /const candleDeath = (t => [^\n]+);/.exec(src), oldDeath = /const deathOf = (t => [^\n]+);/.exec(src);
  const death = candle ? candle[1] : oldDeath[1];
  const liq = /const liqOk = (t => [^\n]+);/.exec(src)[1];
  const still = /const stillTrading = t => (liqOk\(t\) && [^\n]+);/.exec(src), oldAlive = /const alive = (liqOk\(t\) && [^\n]+);/.exec(src);
  const alive = still ? still[1] : oldAlive[1];
  const make = now => Function('RULES', 'CANDLE', 'WINDOW', 'HOUR', 'now', `${fn}; const deathOf = ${death}; const liqOk = ${liq}; const V = RULES.volume_24h_usd; return { lastQualified, deathOf, liqOk, aliveOf: t => (${alive}) };`)(rules, CANDLE, WINDOW, HOUR, now);
  make(0); // compiles the pieces now, so a broken read fails here and not on the first token
  return { make, rules, rules_match: keys.every(k => rules[k] === RULES[k]), compared: `lastQualified, ${candle ? 'candleDeath' : 'deathOf'}, liqOk, ${still ? 'stillTrading' : 'alive'} from scripts/fetch-snapshot.mjs` };
}

// The verdict, exactly as sample-30day.mjs wrote it on 2 Dec. decT, f1T, novT: judged tokens (t: creation ms, found,
// judged, D, cg_dex, lp; f1T may carry snapD). listed: the calibration listing ran. calibrate: false only with
// --no-calibration.
export function calibrationVerdict({ window, coverage, listed, decT, f1T, novT, lpIds, allIds, now, selfCheck, calibrate = true }) {
  const cal = { window, rule: CAL_RULE, coverage, pass: false, fit_for_page: {}, reasons: [] };
  if (window && listed) {
    cal.december_sample = summarise(decT, lpIds, now, [1], allIds);
    cal.followed_from_birth = summarise(f1T, lpIds, now, [1], allIds);
    // The page's own figure for the same launches (snapshot D), for reference: agreement with today's judgement.
    const agree = f1T.filter(t => t.judged && t.t <= now - DAY && (t.snapD === null || t.snapD - t.t > DAY) === lasted(t, 1)).length;
    cal.followed_from_birth.day_one_agrees_with_snapshot = { agree, of: f1T.filter(t => t.judged && t.t <= now - DAY).length };
    cal.day_one = {}; cal.found_share = {};
    for (const id of [...lpIds, 'all']) {
      const a = cal.december_sample[id]?.lasted[1]?.unfound_left_out, b = cal.followed_from_birth[id]?.lasted[1]?.unfound_left_out;
      if (!a || !b) continue;
      cal.day_one[id] = { december_sample: { k: a.k, n: a.n, pct: a.pct }, followed_from_birth: { k: b.k, n: b.n, pct: b.pct }, fisher_p: fisher(a.k, a.n - a.k, b.k, b.n - b.k) };
    }
    const novS = summarise(novT, lpIds, now, [1], allIds);
    for (const id of [...lpIds, 'all']) {
      const d = cal.december_sample[id], n = novS[id], f = cal.followed_from_birth[id];
      if (!d) continue;
      cal.found_share[id] = { december_sample: d.found_share, followed_from_birth: f?.found_share ?? null, november_sample: n?.found_share ?? null, fisher_p_november_vs_december: n && d.found_share.n && n.found_share.n ? fisher(n.found, n.found_share.n - n.found, d.found, d.found_share.n - d.found) : null };
    }
    cal.found_share_note = 'Launches followed from birth were found by CoinGecko by construction (megafilter listed them), so their found share is about 100% and is not a test. December against November tells whether CoinGecko still finds old launches by address; if November is lower, read the 30-day figures between the two bounds.';
    const selfOk = selfOkOf(selfCheck);
    if (!selfOk) cal.reasons.push(`D self-check: ${!selfCheck ? 'not run (nothing judged)' : selfCheck.error || `${selfCheck.disagree} of ${selfCheck.checked} disagree, RULES ${selfCheck.rules_match ? 'match' : 'differ'}`}`);
    for (const id of lpIds) {
      const why = [];
      const c = coverage?.launchpads?.[id];
      if (!c || !c.checked) why.push('no launch followed from birth checked for coverage');
      else { if (c.missing) why.push(`${c.missing} of ${c.checked} followed launches missing from the onchain list`); if (c.label_mismatch) why.push(`${c.label_mismatch} with another launchpad label`); if (c.in_list === 0) why.push('none conclusively in the list'); }
      const d1 = cal.day_one[id];
      if (c && c.in_list < CAL_MIN.coverage) why.push(`only ${c.in_list} followed launches conclusively in the list (at least ${CAL_MIN.coverage} needed)`);
      if (!d1 || d1.december_sample.n < CAL_MIN.day_one || d1.followed_from_birth.n < CAL_MIN.day_one) why.push(`too few for a day-one comparison (December sample ${d1?.december_sample.n ?? 0}, followed ${d1?.followed_from_birth.n ?? 0}; at least ${CAL_MIN.day_one} each)`);
      else if (d1.fisher_p < 0.05) why.push(`day-one survival differs (December sample ${d1.december_sample.k}/${d1.december_sample.n}, followed ${d1.followed_from_birth.k}/${d1.followed_from_birth.n}, Fisher p ${d1.fisher_p})`);
      const lc = cal.december_sample[id]?.label_check;
      if (lc && lc.with_cg_dex >= 10 && lc.same_as_ours < 0.9 * lc.with_cg_dex) why.push(`labels: CoinGecko gives our label to ${lc.same_as_ours} of ${lc.with_cg_dex} December launch pools`);
      cal.fit_for_page[id] = selfOk && why.length === 0;
      if (why.length) cal.reasons.push(`${id}: ${why.join('; ')}`);
    }
    if (cal.day_one.all && cal.day_one.all.fisher_p !== null && cal.day_one.all.fisher_p < 0.05) cal.reasons.push(`all launchpads pooled: day-one survival differs (Fisher p ${cal.day_one.all.fisher_p})`);
    cal.pass = selfOk && lpIds.every(id => cal.fit_for_page[id]) && !(cal.day_one.all?.fisher_p < 0.05);
  } else cal.reasons.push(calibrate ? 'no calibration: no December hours followed from birth could be listed or judged' : 'calibration switched off (--no-calibration)');
  return cal;
}

// Tokens as data/sample-30day.json stores them, back in the form the verdict reads (t: creation ms; judged: D present).
export const tokensFromFile = (tokens, set) => (tokens || []).filter(t => t.set === set).map(t => ({ ...t, t: t.L, judged: t.D !== undefined }));

// A later calibration round merged into a complete sample file. round: the calibration-only run's record (launchpads,
// window, the verdict's fields, judging, listing, budget...); tokens: its December sample and followed launches as
// written (set 'dec' and 'f1'). Returns a new document; base is not changed. Kept as they are: the October listing,
// every token already in the file, results.november, round 1's calibration fields, and the verdict of every launchpad
// the round did not check. Changed: calibration.later gains the round; calibration.fit_for_page and results.fit_for_page
// take the round's verdict for its launchpads (calibration.fit_for_page_from says which round decided each);
// calibration.reasons and calibration.pass are recomputed from the latest verdict of each launchpad (round 1's as written
// in calibration.first_round). The round's tokens are appended with set 'r<k>-dec' and 'r<k>-f1' (k = 2, 3, ...).
export function mergeCalibration(base, round, tokens) {
  if (base?.status !== 'complete') throw new Error(`the sample to merge into has status "${base?.status}", not complete`);
  if (!base.calibration || !base.results?.fit_for_page || !base.results?.november) throw new Error('the sample to merge into has no calibration or results');
  const lps = round.launchpads || [];
  if (!lps.length) throw new Error('the round names no launchpads');
  if (!round.window?.from || !round.window?.to) throw new Error('the round has no calibration window');
  const unknown = lps.filter(id => !(id in base.results.november) || id === 'all');
  if (unknown.length) throw new Error(`the round checks launchpads the sample has no results for: ${unknown.join(', ')}`);
  const out = structuredClone(base), cal = out.calibration;
  const fmt = w => `${w.from} to ${w.to}`;
  if (!cal.first_round) cal.first_round = { window: cal.window, fit_for_page: { ...cal.fit_for_page }, reasons: [...(cal.reasons || [])], pass: cal.pass };
  cal.later = [...(cal.later || [])];
  const k = cal.later.length + 2;
  cal.later.push({ round: k, ...round, tokens_sets: [`r${k}-dec`, `r${k}-f1`] });
  cal.later_note = 'calibration.later: later rounds of Step 2 for the launchpads they name, over another window, with the same code and rule (CAL_RULE in scripts/sample-calibration.mjs), run with --calibration-only: the November listing and its judgements are reused as they were, never drawn or judged again. Each launchpad takes the verdict of the latest round that checked it (fit_for_page_from); first_round keeps round 1 as written.';
  cal.fit_for_page_from ||= Object.fromEntries(Object.keys(cal.fit_for_page).map(id => [id, `round 1: ${fmt(cal.first_round.window)}`]));
  for (const id of lps) {
    cal.fit_for_page[id] = !!round.fit_for_page?.[id];
    out.results.fit_for_page[id] = cal.fit_for_page[id];
    cal.fit_for_page_from[id] = `round ${k}: ${fmt(round.window)}`;
  }
  // Reasons: for each launchpad, those of the round that decided it; then each round's pooled and self-check reasons.
  const rounds = [{ round: 1, window: cal.first_round.window, reasons: cal.first_round.reasons, launchpads: Object.keys(cal.first_round.fit_for_page), day_one: base.calibration.day_one, selfOk: selfOkOf(base.judging?.self_check) },...cal.later.map(r => ({ ...r, selfOk: selfOkOf(r.judging?.self_check) }))];
  const decidedBy = id => [...rounds].reverse().find(r => r.launchpads.includes(id));
  cal.reasons = [];
  for (const r of rounds) {
    const label = r.round === 1 ? '' : `round ${r.round} (${fmt(r.window)}): `;
    for (const why of r.reasons || []) {
      const id = Object.keys(out.results.fit_for_page).find(x => why.startsWith(`${x}: `));
      if (id ? decidedBy(id) === r : true) cal.reasons.push(label + why);
    }
  }
  const ids = Object.keys(out.results.november).filter(id => id !== 'all');
  cal.pass = ids.every(id => cal.fit_for_page[id] === true) && rounds.every(r => r.selfOk && !(r.day_one?.all?.fisher_p < 0.05));
  out.tokens = [...(base.tokens || []), ...tokens.filter(t => t.set === 'dec' || t.set === 'f1').map(t => ({ ...t, set: `r${k}-${t.set}` }))];
  out.tokens_about = `${String(base.tokens_about || '').split(' Later calibration rounds:')[0]} Later calibration rounds: r<k>-dec and r<k>-f1 are round k's December sample and launches followed from birth (calibration.later).`;
  return out;
}
