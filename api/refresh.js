// GET /api/refresh
// Backup trigger for the data refresh (4 Dec 2026). GitHub's own scheduler is asked for four runs a day in
// .github/workflows/refresh-data.yml and started one in three days (3 Dec, 05:02 UTC, itself about 12 hours late), so
// Vercel's cron (the "crons" list in vercel.json) calls this function instead: every hour at :05 since 6 Dec (design
// edit 38.3, Vercel Pro runs crons on the minute; before, four fixed hours a day). It does one thing:
// if the "Refresh SHED data" workflow has not started in the last MIN_HOURS hours, it asks GitHub to run it on main
// (a workflow_dispatch event, the same as pressing "Run workflow"). If a run is recent, queued or under way, it does
// nothing, so GitHub's schedule and this backup never double up and calling this more often changes nothing. With the
// hourly call and MIN_HOURS at 5 h 45 min, a run starts 6 hours after the last one, at the first call past that, and
// a missed or failed run is caught within the hour: still four full runs a day, the Analyst key's budget.
//
// It never touches CoinGecko, the data or the repository's files: the workflow does the work and commits as before.
//
// Needs one environment variable on Vercel:
//   GITHUB_DISPATCH_TOKEN  a fine-grained personal access token limited to this repository, with the repository
//                          permission "Actions: Read and write" and nothing else. Treat it like the CoinGecko key:
//                          never print it, log it or commit it. Without it this function answers "not configured"
//                          and does nothing.
// Optional:
//   CRON_SECRET            when set, Vercel's cron sends "Authorization: Bearer <CRON_SECRET>" and every other caller
//                          is refused. Without it anyone may call this, which is harmless (see above) but spends a
//                          GitHub API call each time.
// Nothing secret is ever put in a reply or a log line: replies carry GitHub's status code and the run's time only.

const REPO = 'atomiquest/shed', WORKFLOW = 'refresh-data.yml', REF = 'main';
const MIN_HOURS = 5.75;         // 5 h 45 min: the hourly call at 6 hours after a run's start is past it, the one at 5 is not
const API = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}`;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// A run counts if it is waiting, running or finished well. A failed or cancelled run refreshed nothing.
const counts = r => r.status !== 'completed' || r.conclusion === 'success';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(res, 405, { ok: false, did: 'nothing', why: 'GET only' }); }
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { ok: false, did: 'nothing', why: 'not allowed' });
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return send(res, 503, { ok: false, did: 'nothing', why: 'not configured: GITHUB_DISPATCH_TOKEN is not set' });

  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'shed-refresh-backup' };
  try {
    const list = await fetch(`${API}/runs?branch=${REF}&per_page=10`, { headers });
    if (!list.ok) return send(res, 502, { ok: false, did: 'nothing', why: `GitHub answered ${list.status} to the run list` });
    const runs = ((await list.json()).workflow_runs || []).filter(counts);
    const last = runs.map(r => ({ event: r.event, status: r.status, started: r.created_at })).sort((a, b) => Date.parse(b.started) - Date.parse(a.started))[0] || null;
    const hours = last ? (Date.now() - Date.parse(last.started)) / 36e5 : Infinity;
    if (hours < MIN_HOURS) return send(res, 200, { ok: true, did: 'nothing', why: `a run started ${hours.toFixed(1)} hours ago`, last_run: last });

    const go = await fetch(`${API}/dispatches`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: REF }) });
    if (go.status !== 204) return send(res, 502, { ok: false, did: 'nothing', why: `GitHub answered ${go.status} to the run request`, last_run: last });
    return send(res, 200, { ok: true, did: 'asked GitHub to run the data refresh on main', why: last ? `the last run started ${hours.toFixed(1)} hours ago` : 'no earlier run found', last_run: last });
  } catch (e) {
    // the error's name only: a message could carry a URL or a header
    return send(res, 502, { ok: false, did: 'nothing', why: `could not reach GitHub (${e && e.name || 'error'})` });
  }
}
