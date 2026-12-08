#!/usr/bin/env node
// Tests for scripts/sample-calibration.mjs (8 Dec): the 30-day sample's calibration verdict, the merge of a later round
// (--calibration-only) and the self-check's reading of scripts/fetch-snapshot.mjs. No network; reads
// data/sample-30day.json and never writes into data/.
//   node scripts/sample-calibration.test.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { summarise, calibrationVerdict, mergeCalibration, tokensFromFile, readMainFunctions, fisher, selfOkOf } from './sample-calibration.mjs';

let pass = 0, fail = 0;
const check = (name, ok, more = '') => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${more ? `: ${more}` : ''}`); } };
const same = (name, a, b) => check(name, isDeepStrictEqual(a, b), `\n  got      ${JSON.stringify(a)?.slice(0, 300)}\n  expected ${JSON.stringify(b)?.slice(0, 300)}`);
const root = new URL('..', import.meta.url).pathname;
const file = JSON.parse(readFileSync(join(root, 'data/sample-30day.json'), 'utf8'));
// The tests below start from round 1 as written on 2 Dec. Once later rounds are merged into the committed file (8 Dec: round 2,
// StonkFun and Bonk.fun), round 1 is rebuilt from it: first_round's verdict, and the tokens without the later rounds' r<k>- sets.
const roundOne = f => {
  const c = structuredClone(f), cal = c.calibration, fr = cal.first_round;
  if (!fr) return c;
  Object.assign(cal, { fit_for_page: { ...fr.fit_for_page }, reasons: [...fr.reasons], pass: fr.pass });
  Object.assign(c.results.fit_for_page, fr.fit_for_page);
  for (const k of ['first_round', 'later', 'later_note', 'fit_for_page_from']) delete cal[k];
  c.tokens = c.tokens.filter(t => !/^r\d+-/.test(t.set));
  c.tokens_about = String(c.tokens_about).split(' Later calibration rounds:')[0];
  return c;
};
const s = roundOne(file);
const ALL = ['pump-fun', 'letsbonk-fun', 'stonkfun', 'raydium-launchlab', 'meteora-dbc'];
const DAY = 864e5, H = 36e5;

// 1. Round 1 recomputed from the file: the verdict moved out of sample-30day.mjs gives what it wrote on 2 Dec.
{
  const now = Date.parse(s.judging.now), lpIds = s.rpc_test.decision.covers;
  const decT = tokensFromFile(s.tokens, 'dec'), f1T = tokensFromFile(s.tokens, 'f1'), novT = tokensFromFile(s.tokens, 'nov');
  const cal = calibrationVerdict({ window: s.calibration.window, coverage: s.calibration.coverage, listed: true, decT, f1T, novT, lpIds, allIds: ALL, now, selfCheck: s.judging.self_check });
  for (const k of ['window', 'rule', 'coverage', 'pass', 'fit_for_page', 'reasons', 'day_one', 'found_share', 'found_share_note', 'december_sample']) same(`round 1 recomputed: ${k}`, cal[k], s.calibration[k]);
  // the snapshot's D of the followed launches is not stored, so that one reference figure can't be recomputed
  const strip = o => { const c = structuredClone(o); delete c.day_one_agrees_with_snapshot; return c; };
  same('round 1 recomputed: followed_from_birth', strip(cal.followed_from_birth), strip(s.calibration.followed_from_birth));
  // and the November results' survival shares
  const nov = summarise(novT, lpIds, now, [1, 7, 30], ALL);
  for (const id of [...lpIds, 'all']) {
    const { listed, estimated_period_total, lasted_30_weighted_by_launches, ...stored } = s.results.november[id];
    same(`November results recomputed: ${id}`, nov[id], stored);
  }
  // the rule is unchanged: a launchpad named alone still counts a pool under another of our labels as a mismatch
  const one = summarise([{ lp: 'stonkfun', found: 'plain', judged: true, D: null, t: 0, cg_dex: 'raydium-launchlab' }], ['stonkfun'], DAY * 3, [1], ALL);
  check('label mismatch stays in, not other_dex', one.stonkfun.other_dex === 0 && one.stonkfun.label_check.same_as_ours === 0 && one.stonkfun.label_check.with_cg_dex === 1);
}

// 2. Fisher: a few known values (two-sided)
{
  check('fisher symmetric table', fisher(3, 3, 3, 3) === 1);
  check('fisher 8/1000 vs 1/12 as in round 1', fisher(8, 992, 1, 11) === 0.1022);
  check('fisher empty row', fisher(0, 0, 1, 2) === null);
}

// 3. Merge of a later round (stand-in tokens: letters only, never real addresses)
const fakeRound = (fit, extra = {}) => ({
  generated_at: '2026-12-09T00:00:00.000Z', launchpads: ['stonkfun', 'letsbonk-fun'], dry: false, window: { from: '2026-12-04T14:00:00.000Z', to: '2026-12-06T14:00:00.000Z' },
  rule: s.calibration.rule, coverage: { launchpads: { stonkfun: { checked: 120, in_list: 120, missing: 0, inconclusive: 0, label_mismatch: 0, examples: [] }, 'letsbonk-fun': { checked: 89, in_list: 89, missing: 0, inconclusive: 0, label_mismatch: 0, examples: [] } } },
  pass: fit.stonkfun && fit['letsbonk-fun'], fit_for_page: fit,
  reasons: Object.entries(fit).filter(([, ok]) => !ok).map(([id]) => `${id}: day-one survival differs (December sample 1/100, followed 9/80, Fisher p 0.003)`),
  day_one: { stonkfun: { december_sample: { k: 30, n: 1000, pct: 3 }, followed_from_birth: { k: 9, n: 250, pct: 3.6 }, fisher_p: 0.68 }, all: { december_sample: { k: 31, n: 1100, pct: 2.82 }, followed_from_birth: { k: 18, n: 330, pct: 5.45 }, fisher_p: 0.2 } },
  judging: { self_check: { checked: 1500, disagree: 0, rules_match: true, error: null } }, ...extra,
});
const fakeTokens = [{ set: 'dec', m: 'StandInMintA', lp: 'stonkfun', t: '2026-12-05T00:00:00.000Z', found: 'plain', L: 1, D: null, lq: 'pool' }, { set: 'f1', m: 'StandInMintB', lp: 'letsbonk-fun', t: '2026-12-05T01:00:00.000Z', found: 'plain', L: 2, D: 3, lq: 'pool' }];
{
  const before = structuredClone(s);
  const m = mergeCalibration(s, fakeRound({ stonkfun: true, 'letsbonk-fun': false }), fakeTokens);
  same('merge leaves the base object unchanged', s, before);
  for (const k of ['listing', 'window', 'seed', 'rpc_test', 'judging', 'generated_at', 'status', 'source_attribution', 'method', 'rules', 'budget']) same(`merge keeps ${k}`, m[k], s[k]);
  same('merge keeps results.november', m.results.november, s.results.november);
  same('merge keeps every earlier token, in order', m.tokens.slice(0, s.tokens.length), s.tokens);
  same('merge appends the round\'s tokens as r2-*', m.tokens.slice(s.tokens.length).map(t => [t.set, t.m]), [['r2-dec', 'StandInMintA'], ['r2-f1', 'StandInMintB']]);
  for (const k of ['window', 'rule', 'coverage', 'december_sample', 'followed_from_birth', 'day_one', 'found_share']) same(`merge keeps round 1's calibration.${k}`, m.calibration[k], s.calibration[k]);
  same('first_round keeps round 1 as written', m.calibration.first_round, { window: s.calibration.window, fit_for_page: s.calibration.fit_for_page, reasons: s.calibration.reasons, pass: s.calibration.pass });
  for (const id of ['pump-fun', 'raydium-launchlab', 'meteora-dbc']) check(`merge keeps ${id}'s verdict`, m.calibration.fit_for_page[id] === s.calibration.fit_for_page[id] && m.results.fit_for_page[id] === s.results.fit_for_page[id] && m.calibration.fit_for_page_from[id].startsWith('round 1: '));
  check('stonkfun takes round 2\'s pass', m.calibration.fit_for_page.stonkfun === true && m.results.fit_for_page.stonkfun === true && m.calibration.fit_for_page_from.stonkfun === 'round 2: 2026-12-04T14:00:00.000Z to 2026-12-06T14:00:00.000Z');
  check('letsbonk-fun takes round 2\'s fail', m.calibration.fit_for_page['letsbonk-fun'] === false && m.results.fit_for_page['letsbonk-fun'] === false);
  check('round 1\'s reasons for the launchpads checked again are dropped', !m.calibration.reasons.some(r => r.startsWith('stonkfun:') || r.startsWith('letsbonk-fun:')));
  same('reasons: round 2\'s, labelled', m.calibration.reasons, ['round 2 (2026-12-04T14:00:00.000Z to 2026-12-06T14:00:00.000Z): letsbonk-fun: day-one survival differs (December sample 1/100, followed 9/80, Fisher p 0.003)']);
  check('overall pass false while one launchpad fails', m.calibration.pass === false);
  check('later holds the round', m.calibration.later.length === 1 && m.calibration.later[0].round === 2 && isDeepStrictEqual(m.calibration.later[0].tokens_sets, ['r2-dec', 'r2-f1']));
  check('tokens_about names the new sets', /r<k>-dec/.test(m.tokens_about) && m.tokens_about.startsWith(s.tokens_about));

  const both = mergeCalibration(s, fakeRound({ stonkfun: true, 'letsbonk-fun': true }), fakeTokens);
  check('overall pass once all five are fit and every pooled p >= 0.05', both.calibration.pass === true && both.calibration.reasons.length === 0);
  const pooled = mergeCalibration(s, fakeRound({ stonkfun: true, 'letsbonk-fun': true }, { reasons: ['all launchpads pooled: day-one survival differs (Fisher p 0.01)'], day_one: { all: { fisher_p: 0.01 } } }), fakeTokens);
  check('a round\'s pooled p < 0.05 fails the overall pass', pooled.calibration.pass === false && pooled.calibration.reasons.length === 1);
  const badSelf = mergeCalibration(s, fakeRound({ stonkfun: true, 'letsbonk-fun': true }, { judging: { self_check: { checked: 0, disagree: 0, rules_match: null, error: 'x' } } }), fakeTokens);
  check('a round whose self-check failed fails the overall pass', badSelf.calibration.pass === false);

  // a third round on top: round 2's verdict for letsbonk-fun is replaced, stonkfun keeps round 2's
  const r3 = mergeCalibration(m, { ...fakeRound({ 'letsbonk-fun': true }), launchpads: ['letsbonk-fun'], window: { from: '2026-12-07T00:00:00.000Z', to: '2026-12-08T00:00:00.000Z' } }, fakeTokens);
  check('round 3 decides letsbonk-fun, round 2 still stonkfun', r3.calibration.fit_for_page_from['letsbonk-fun'].startsWith('round 3: ') && r3.calibration.fit_for_page_from.stonkfun.startsWith('round 2: ') && r3.results.fit_for_page['letsbonk-fun'] === true);
  check('round 3: reasons of round 2 for letsbonk-fun dropped', r3.calibration.reasons.length === 0 && r3.calibration.pass === true);
  check('round 3 tokens as r3-*', r3.tokens.slice(-2).every(t => t.set.startsWith('r3-')) && r3.calibration.later.length === 2);
  same('round 3 keeps first_round', r3.calibration.first_round, m.calibration.first_round);

  let threw = 0;
  try { mergeCalibration({ ...s, status: 'listed' }, fakeRound({ stonkfun: true }), []); } catch { threw++; }
  try { mergeCalibration(s, { ...fakeRound({ stonkfun: true }), launchpads: ['boop-fun'] }, []); } catch { threw++; }
  try { mergeCalibration(s, { ...fakeRound({}), launchpads: [] }, []); } catch { threw++; }
  check('merge refuses an incomplete base, an unknown launchpad and an empty round', threw === 3);

  // the page summary from the merged file: verdicts, coverage and window of the round that decided each launchpad
  const dir = mkdtempSync(join(tmpdir(), 'shed-cal-test-'));
  try {
    writeFileSync(join(dir, 'in.json'), JSON.stringify(m));
    execFileSync(process.execPath, [join(root, 'scripts/summarize-sample.mjs'), '--in', join(dir, 'in.json'), '--out', join(dir, 'out.json')], { stdio: 'pipe' });
    const sum = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8'));
    const committed = JSON.parse(readFileSync(join(root, 'data/sample-30day-summary.json'), 'utf8'));
    check('summary: stonkfun fit, letsbonk-fun not', sum.launchpads.stonkfun.fit_for_page === true && sum.launchpads['letsbonk-fun'].fit_for_page === false);
    same('summary: stonkfun coverage from round 2', sum.launchpads.stonkfun.coverage, { checked: 120, in_list: 120, missing: 0, label_mismatch: 0 });
    same('summary: stonkfun calibration from round 2', sum.launchpads.stonkfun.calibration, { round: 2, window: { from: '2026-12-04T14:00:00.000Z', to: '2026-12-06T14:00:00.000Z' }, day_one: fakeRound({}).day_one.stonkfun });
    same('summary: pump-fun calibration from round 1', sum.launchpads['pump-fun'].calibration, { round: 1, window: s.calibration.window, day_one: s.calibration.day_one['pump-fun'] });
    for (const id of ['pump-fun', 'raydium-launchlab', 'meteora-dbc']) {
      const { calibration, ...rest } = sum.launchpads[id];
      const { calibration: c0, ...rest0 } = committed.launchpads[id];
      same(`summary: ${id} otherwise as committed`, rest, rest0);
    }
    for (const id of ['stonkfun', 'letsbonk-fun']) {
      const { calibration, coverage, fit_for_page, ...rest } = sum.launchpads[id];
      const { calibration: k0, coverage: c0, fit_for_page: f0, ...rest0 } = committed.launchpads[id];
      same(`summary: ${id}'s October figures unchanged`, rest, rest0);
    }
    same('summary: later rounds listed', sum.calibration.later.map(r => [r.round, r.launchpads]), [[2, ['stonkfun', 'letsbonk-fun']]]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// 3b. The committed file is round 1 with its later rounds merged by mergeCalibration, nothing else changed
if (file.calibration.later?.length) {
  let m = s;
  for (const r of file.calibration.later) {
    const { round, tokens_sets, ...rest } = r;
    const toks = file.tokens.filter(t => tokens_sets.includes(t.set)).map(t => ({ ...t, set: t.set.replace(/^r\d+-/, '') }));
    m = mergeCalibration(m, rest, toks);
  }
  same('committed file = round 1 + its later rounds, merged', m, file);
}

// 4. The self-check reads the main script as it is now, and agrees with the sample script's own copy of the rule
{
  const RULES = { alive_reserve_usd: 5000, volume_24h_usd: 5000, liquidity_unknown_below_usd: 10 }, CANDLE = 4 * H, WINDOW = 24 * H;
  const main = readMainFunctions(readFileSync(join(root, 'scripts/fetch-snapshot.mjs'), 'utf8'), { RULES, CANDLE, WINDOW, HOUR: H });
  check('self-check reads fetch-snapshot.mjs', !!main.make && main.rules_match === true, JSON.stringify(main.rules));
  check('self-check names what it compares', /candleDeath/.test(main.compared) && /stillTrading/.test(main.compared), main.compared);
  // the sample script's own lastQualified and drop-off, from its source, on random candle series
  const src = readFileSync(join(root, 'scripts/sample-30day.mjs'), 'utf8');
  const fn = /\nfunction lastQualified\(series, now\) \{[\s\S]*?\n\}\n/.exec(src)[0];
  const death = /const deathOf = (t => [^\n]+);/.exec(src)[1], liq = /const liqOk = (t => [^\n]+);/.exec(src)[1];
  const mine = now => Function('RULES', 'CANDLE', 'WINDOW', 'HOUR', 'now', `${fn}; return { lastQualified, deathOf: ${death}, liqOk: ${liq} };`)(RULES, CANDLE, WINDOW, H, now);
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let agree = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    const created = Date.parse('2026-12-01T00:00:00Z') + Math.floor(rnd() * 40) * H, now = created + (1 + rnd() * 6) * DAY;
    const series = []; for (let ts = Math.floor(created / CANDLE) * CANDLE; ts <= now; ts += CANDLE) if (rnd() < 0.6) series.push([ts, { v: rnd() < 0.3 ? rnd() * 8000 : rnd() * 400, h: 1, c: 1 }]);
    const A = mine(now), B = main.make(now);
    const qa = A.lastQualified(series, now), qb = B.lastQualified(series, now);
    const t = { created, qualified: qa, liq: rnd() * 10000, lq: rnd() < 0.3 ? 'unknown' : 'pool', v24: rnd() * 9000 };
    const aliveA = A.liqOk(t) && Number.isFinite(t.v24) && t.v24 >= RULES.volume_24h_usd;
    const dA = aliveA ? null : A.deathOf(t), dB = B.aliveOf({ ...t, qualified: qb }) ? null : B.deathOf({ ...t, qualified: qb });
    n++; if (qa === qb && dA === dB) agree++;
  }
  check('self-check: sample and main script agree on 400 random launches', agree === n, `${agree} of ${n}`);
  check('selfOkOf', selfOkOf({ checked: 1, disagree: 0, rules_match: true }) && !selfOkOf({ checked: 0, disagree: 0, rules_match: true }) && !selfOkOf(null));
}

console.log(`sample-calibration: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
