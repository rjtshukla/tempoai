import { CUR, cleanSettings, money } from './core.js';
import { installApp } from './plan.js';
import { support } from './view.js';
const $ = id => document.getElementById(id); let s = cleanSettings(), had = false;
try { const x = JSON.parse(localStorage.getItem('tempoai_app_v2')); if (x) { s = cleanSettings(x.settings); had = true; } } catch {}
if (!had && !/Asia\/(Calcutta|Kolkata)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) s = cleanSettings({ currency: 'USD', rate: CUR.USD.rate, teamRate: CUR.USD.team });
const from = /people=(\d{1,4})/.exec(location.hash); if (from) $('people').value = from[1];
$('pay').value = s.teamRate; $('payLabel').textContent = `Average pay for an hour (${CUR[s.currency].sym || s.currency})`;
let cost = 0, ms = 0, last = 0, timer = 0, lock = null; // cost adds up bit by bit, so changing people midway is fair
const perHour = () => Math.max(0, +$('people').value || 0) * Math.max(0, +$('pay').value || 0);
function draw() {
  const now = Date.now(); if (last) { ms += now - last; cost += perHour() * (now - last) / 36e5; last = now; }
  const t = Math.floor(ms / 1000), p = n => String(n).padStart(2, '0'); $('cost').textContent = money(Math.floor(cost), s.currency); $('time').textContent = `${Math.floor(t / 3600)}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`; $('perMin').textContent = `${money(perHour() / 60, s.currency)} every minute`;
}
async function awake(on) { try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch {} }
$('go').addEventListener('click', () => { draw(); if (last) { last = 0; clearInterval(timer); awake(false); } else { last = Date.now(); timer = setInterval(draw, 250); awake(true); } $('go').textContent = last ? 'Pause' : ms ? 'Carry on' : 'Start'; $('reset').hidden = !ms && !last; });
$('reset').addEventListener('click', () => { last = 0; ms = 0; cost = 0; clearInterval(timer); awake(false); $('go').textContent = 'Start'; $('reset').hidden = true; draw(); });
['people', 'pay'].forEach(i => { let old = perHour(); $(i).addEventListener('input', () => { if (last) { const n = Date.now(); ms += n - last; cost += old * (n - last) / 36e5; last = n; } old = perHour(); draw(); }); });
document.addEventListener('visibilitychange', () => { if (last && !document.hidden) { draw(); awake(true); } });
draw(); support(); installApp();
