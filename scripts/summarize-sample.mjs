// Copies the parts of data/sample-30day.json the page shows into data/sample-30day-summary.json, so the page doesn't
// load the full 2 MB sample (every sampled token). It computes nothing new: every figure is copied as the sample script
// wrote it. Run after scripts/sample-30day.mjs: node scripts/summarize-sample.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../data/sample-30day.json', import.meta.url);
const out = new URL('../data/sample-30day-summary.json', import.meta.url);
const s = JSON.parse(readFileSync(src, 'utf8'));
if (s.status !== 'complete') throw new Error(`sample status is "${s.status}", not complete; nothing written`);

const LPS = ['pump-fun', 'raydium-launchlab', 'meteora-dbc', 'letsbonk-fun', 'stonkfun'];
const launchpads = {};
for (const lp of LPS) {
  const r = s.results?.november?.[lp], l = s.listing?.november?.launchpads?.[lp];
  if (!r || !l) continue;
  const cov = s.calibration?.coverage?.launchpads?.[lp] || null;
  // the dex ids CoinGecko gives the launch pools left out as other_dex (counted from the sampled tokens)
  const other_dex_ids = {};
  for (const t of s.tokens || []) if (t.set === 'nov' && t.lp === lp && t.cg_dex && t.cg_dex !== lp) other_dex_ids[t.cg_dex] = (other_dex_ids[t.cg_dex] || 0) + 1;
  launchpads[lp] = {
    fit_for_page: !!s.results.fit_for_page?.[lp],
    sampled: r.sampled, found: r.found, unfound: r.unfound, other_dex: r.other_dex,
    judged: r.judged, not_judged: r.not_judged, found_share: r.found_share, other_dex_ids,
    lasted: r.lasted,
    // launches that week: Pump.fun is estimated from every creation signature; programs read in 10-minute windows are
    // exact when every window was read and estimated otherwise
    listed: l.listed, estimated_period_total: l.estimated_period_total,
    census: !!(l.windows && l.windows.done === l.windows.total),
    windows: l.windows || null,
    coverage: cov && { checked: cov.checked, in_list: cov.in_list, missing: cov.missing, label_mismatch: cov.label_mismatch },
    source_attribution: s.source_attribution?.[lp] || null,
  };
}

const summary = {
  about: 'Copied from data/sample-30day.json by scripts/summarize-sample.mjs for the page; see that file for the method and every sampled token.',
  generated_at: s.generated_at,
  window: s.window,
  rules: s.rules,
  calibration: { window: s.calibration?.window, pass: s.calibration?.pass, reasons: s.calibration?.reasons || [] },
  judging: { self_check: s.judging?.self_check || null, h24_check: s.judging?.h24_check || null },
  launchpads,
};
writeFileSync(out, JSON.stringify(summary, null, 1) + '\n');
console.log(`Wrote data/sample-30day-summary.json: ${Object.keys(launchpads).length} launchpads.`);
