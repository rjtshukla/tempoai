import { addDays, analyze, dateOf, unpackReport } from './core.js';
import { support, renderGrid, renderRecs, renderStats } from './view.js';
const $ = id => document.getElementById(id), f = x => dateOf(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
$('printBtn').addEventListener('click', () => print()); addEventListener('hashchange', show);
async function show() {
  try { const d = await unpackReport(location.hash.slice(1)), A = analyze(d.settings, d.meetings); $('title').textContent = 'A week of meetings'; $('sub').textContent = `${f(d.week)} to ${f(addDays(d.week, 4))}`; renderStats(A, d.settings.currency, true); renderGrid(A, d.settings, d.week, false); renderRecs(A, d.settings.currency, false); $('content').hidden = false; }
  catch (e) { $('content').hidden = true; $('title').textContent = "We can't open this report"; $('sub').textContent = e.message; }
}
show(); support();
