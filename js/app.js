import { addDays, analyze, cleanMeeting, cleanMeetings, cleanSettings, cleanWeeks, CUR, dateOf, esc, focusICS, isoDate, mondayOf, money, newId, packReport, reportText, slotsText, toHHMM, toMin } from './core.js';
import { expandWeek, parseICS } from './ics.js';
import { clock, renderGrid, renderRecs, renderStats } from './view.js';

const $ = id => document.getElementById(id), KEY = 'tempoai_app_v2', FILES = 'tempoai_ics', mem = {};
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch {} },
};
const thisWeek = () => isoDate(mondayOf(new Date()));
let week = thisWeek(), state = { settings: cleanSettings(), weeks: {} }, A, undo = null, all = false;
(() => {
  const s = store.get(KEY), old = store.get('tempoai_app_v1');
  if (s) state = { settings: cleanSettings(s.settings), weeks: cleanWeeks(s.weeks) };
  else if (old?.settings) { // carry over data from the first version
    state.settings = cleanSettings(old.settings);
    const w = /^\d{4}-\d\d-\d\d$/.test(old.settings.weekStart) ? isoDate(mondayOf(dateOf(old.settings.weekStart))) : week;
    if (old.meetings?.length) { state.weeks[w] = cleanMeetings(old.meetings); week = w; }
  } else if (!/Asia\/(Calcutta|Kolkata)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) Object.assign(state.settings, { currency: 'USD', rate: 150, teamRate: 75 });
})();
let files = store.get(FILES) || {}, parsed = {};
const meetings = () => state.weeks[week] || [], $$ = n => money(n, state.settings.currency);
function save() { state.weeks = Object.fromEntries(Object.entries(state.weeks).sort(([a], [b]) => (a < b ? -1 : 1))); if (!store.set(KEY, state)) toast('Not saved', "Your browser's storage is full or blocked, so changes will be lost when you close this page."); }
function setWeek(list, w = week) { state.weeks[w] = cleanMeetings(list); save(); }
function change(list) { undo = { week, list: meetings() }; setWeek(list); render(); }

// ---------- calendar files ----------
function refresh(w) { // rebuild a week from the calendar files, keeping meetings added or changed by hand
  for (const [n, t] of Object.entries(files)) if (!parsed[n]) { try { parsed[n] = parseICS(t); } catch { delete files[n]; } }
  const cals = Object.values(parsed); if (!cals.length) return { added: 0, weekend: 0 };
  const list = (state.weeks[w] || []).filter(m => !m.sample && (!m.imp || m.edited)), id = m => `${m.title}|${m.day}|${m.start}`, keys = new Set(list.map(m => m.key).filter(Boolean)), same = new Set(list.map(id));
  let added = 0, weekend = 0;
  for (const c of cals) { const r = expandWeek(c, w); weekend += r.weekend; for (const m of r.meetings) { if (keys.has(m.key) || same.has(id(m))) continue; same.add(id(m)); keys.add(m.key); list.push({ ...m, id: newId() }); added++; } }
  if (list.length || state.weeks[w]) setWeek(list, w);
  return { added, weekend };
}
async function importFiles(input) {
  const list = [...input.files]; if (!list.length) return; const bad = [];
  for (const f of list) { try { if (f.size > 15e6) throw 0; const t = await f.text(); parsed[f.name] = parseICS(t); files[f.name] = t; } catch { bad.push(f.name); } }
  input.value = '';
  if (bad.length === list.length) return toast("That file didn't work", /\.zip$/i.test(bad[0]) ? 'This is a zip file. Open it first, then choose the calendar file inside (it ends in .ics).' : 'Choose a calendar file. Its name ends in .ics.');
  const kept = store.set(FILES, files);
  if (!kept) store.del(FILES);
  for (const w of Object.keys(state.weeks)) if (w !== week) refresh(w);
  const r = refresh(week); undo = null; render();
  toast(r.added ? `Added ${r.added} meeting${r.added > 1 ? 's' : ''}` : 'No meetings this week', [r.added ? 'Use the arrows to see other weeks.' : 'Use the arrows to find a week with meetings.', r.weekend ? 'Weekend meetings are not shown.' : '', bad.length ? `Couldn't read ${bad.join(', ')}.` : '', kept ? '' : 'This calendar is too big to remember, so add it again next time.'].filter(Boolean).join(' '));
}
function go(w) { week = w; all = false; if (!state.weeks[w]) refresh(w); render(); }

// ---------- screen ----------
const SET = { sCur: 'currency', sRate: 'rate', sTeam: 'teamRate', sPeakS: 'peakStart', sPeakE: 'peakEnd', sDayS: 'dayStart', sDayE: 'dayEnd' };
function render() {
  const s = state.settings; for (const [id, k] of Object.entries(SET)) if (document.activeElement !== $(id)) $(id).value = s[k];
  $('sWeek').value = week; const f = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); $('weekName').textContent = `${f(dateOf(week))} to ${f(dateOf(addDays(week, 4)))}`;
  A = analyze(s, meetings()); const has = meetings().length > 0, any = Object.values(state.weeks).some(w => w.length);
  $('empty').hidden = has; $('stats').hidden = !has; $('mainArea').hidden = !has; $('undoBtn').hidden = !undo; $('clearBtn').hidden = !has;
  $('emptyTitle').textContent = any ? 'No meetings this week' : "Let's look at your week";
  if (has) { renderStats(A, s.currency); renderGrid(A, s, week, true); renderRecs(A, s.currency, all ? 'all' : true); $('slots').textContent = slotsText(A, s, week, $('protectPeak').checked); }
  const rows = Object.entries(state.weeks).filter(([, m]) => m.length && !m.some(x => x.sample)).slice(-6).map(([w, m]) => ({ w, a: analyze(s, m) })), max = Math.max(1, ...rows.map(r => r.a.weekTeam));
  $('trendPanel').hidden = rows.length < 2;
  $('trend').innerHTML = rows.map(({ w, a }) => `<li><div class="between"><b>${f(dateOf(w))}</b><span>${esc($$(a.weekTeam))}, score ${a.score}</span></div><div class="bar" style="width:${Math.round(a.weekTeam / max * 100)}%"></div></li>`).join('');
}
let tt; function toast(t, m) { $('toastTitle').textContent = t; $('toastMsg').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 7000); }
async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch {} try { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; } }
const copied = async (text, hint) => toast(await copy(text) ? 'Copied!' : "Couldn't copy", hint);
function download(name, type, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

let editId = null, lastFocus = null;
function openDialog(id) { lastFocus = document.activeElement; $(id).hidden = false; setTimeout(() => $(id).querySelector('input, button').focus(), 30); }
function closeDialogs() { const open = ['modal', 'shareModal'].filter(i => !$(i).hidden); open.forEach(i => { $(i).hidden = true; }); if (open.length && lastFocus?.isConnected) lastFocus.focus(); }
function openMeeting(m) {
  editId = m ? m.id : null; $('mTitleHead').textContent = m ? 'Change this meeting' : 'Add a meeting';
  $('mTitle').value = m ? m.title : ''; $('mDay').value = m ? m.day : 0; $('mStart').value = m ? toHHMM(m.start) : '10:00'; $('mDur').value = m ? m.dur : 60; $('mAtt').value = m ? m.attendees : 4; $('mRec').checked = !!m?.recurring; $('mDelete').hidden = !m; openDialog('modal');
}
async function makeShare() { $('shareLink').value = new URL('report.html', location.href).href.split(/[?#]/)[0] + '#' + await packReport({ week, settings: state.settings, meetings: meetings() }, $('hideTitles').checked); }
function sample() {
  const S = (title, day, start, dur, attendees, recurring) => ({ id: newId(), title, day, start: toMin(start), dur, attendees, recurring, sample: true });
  change([S('Monday team meeting', 0, '09:30', 90, 8, true), S('Sales catch-up', 0, '14:00', 60, 5, true), ...[0, 1, 2, 3, 4].map(d => S('Quick daily check-in', d, '09:00', 15, 7, true)), S('Customer call', 1, '11:00', 45, 3, false), S('Product demo', 1, '15:00', 60, 6, false),
    S('Budget review', 2, '10:00', 90, 6, true), S('Chat with manager', 2, '16:00', 30, 2, true), S('Everyone meeting', 3, '10:00', 60, 40, true), S('Interview', 3, '14:30', 45, 3, false), S('Weekly update', 4, '15:00', 60, 10, true)]);
  toast("Here's an example week", 'Tap any meeting to change it.');
}
const actions = {
  add: () => openMeeting(null), close: closeDialogs, prev: () => go(addDays(week, -7)), next: () => go(addDays(week, 7)), today: () => go(thisWeek()), more: () => { all = true; render(); },
  sample: () => { if (!meetings().some(m => !m.sample) || confirm('Replace the meetings in this week with the example?')) sample(); },
  delete: () => { change(meetings().filter(m => m.id !== editId)); closeDialogs(); toast('Meeting removed', 'Changed your mind? Press Undo.'); },
  clear: () => { if (confirm('Remove all meetings from this week?')) { change([]); toast('Week cleared', 'Changed your mind? Press Undo.'); } },
  undo: () => { week = undo.week; const l = undo.list; undo = null; setWeek(l); render(); toast('Undone', 'Your last change was reversed.'); },
  'copy-report': () => copied(reportText(A, state.settings.currency, week), 'Now paste it into WhatsApp or an email.'), 'copy-slots': () => copied($('slots').textContent, 'Now paste it into WhatsApp or an email.'), print: () => print(),
  focus: () => { const f = focusICS(state.settings, meetings(), week); if (!f.count) return toast('No quiet time left', 'Your best thinking hours are full this week. Try moving a meeting first.'); download(`quiet-time-${week}.ics`, 'text/calendar', f.text); toast('Quiet time saved to a file', 'Open the file to add it to your calendar.'); },
  share: async () => { $('hideTitles').checked = true; await makeShare(); openDialog('shareModal'); }, 'copy-share': () => copied($('shareLink').value, 'Anyone who has this link can see the report.'),
  backup: () => { download(`tempoai-backup-${isoDate(new Date())}.json`, 'application/json', JSON.stringify({ app: 'tempoai', ...state })); toast('Copy saved', 'Send the file to your other device, then open it there with "Open a saved copy".'); },
  pay: () => { const pay = +$('monthPay').value; if (!(pay > 0)) return toast('Enter your monthly pay', 'Then we can work out your hourly amount.'); state.settings = cleanSettings({ ...state.settings, rate: Math.round(pay / 176) }); save(); render(); $('sRate').value = state.settings.rate; toast(`About ${$$(state.settings.rate)} an hour`, 'Based on 22 working days of 8 hours.'); },
};
document.addEventListener('click', e => {
  const m = e.target.closest('[data-id]'); if (m) return openMeeting(meetings().find(x => x.id === m.dataset.id));
  const fx = e.target.closest('[data-fix]');
  if (fx) { const r = A.recs[+fx.dataset.fix], b = A; change(meetings().map(x => (x.id === r.id ? { ...x, ...r.fix, edited: true } : x))); return toast(r.save > 0 ? `This week: ${$$(b.weekTeam)} → ${$$(A.weekTeam)}` : `Focus score: ${b.score} → ${A.score}`, 'This is only a try-out. Your real calendar has not changed.'); }
  const a = e.target.closest('[data-action]'); if (a) actions[a.dataset.action]?.(); else if (e.target.classList.contains('dialog')) closeDialogs();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeDialogs();
  const d = e.key === 'Tab' && document.querySelector('.dialog:not([hidden])'); if (!d) return;
  const f = [...d.querySelectorAll('button, input, select')].filter(x => x.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
});
document.querySelectorAll('.ics').forEach(i => i.addEventListener('change', e => importFiles(e.target)));
$('hideTitles').addEventListener('change', makeShare); $('protectPeak').addEventListener('change', render);
$('restore').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (d.app !== 'tempoai') throw 0; if (Object.values(state.weeks).some(w => w.some(x => !x.sample)) && !confirm('Open this copy? It replaces the meetings saved on this device.')) return;
    state = { settings: cleanSettings(d.settings), weeks: cleanWeeks(d.weeks) }; files = {}; parsed = {}; undo = null; store.del(FILES); save(); if (!meetings().length) week = Object.keys(state.weeks).filter(w => state.weeks[w].length).pop() || week; render(); toast('Copy opened', 'Your meetings are here now.'); } catch { toast("That file didn't work", 'Choose a TempoAI copy. Its name starts with "tempoai-backup".'); }
});
$('mForm').addEventListener('submit', e => {
  e.preventDefault(); const m = cleanMeeting({ ...meetings().find(x => x.id === editId), id: editId || newId(), title: $('mTitle').value, day: +$('mDay').value, start: toMin($('mStart').value), dur: +$('mDur').value, attendees: +$('mAtt').value, recurring: $('mRec').checked, edited: true, sample: undefined });
  change(editId ? meetings().map(x => (x.id === editId ? m : x)) : [...meetings(), m]); closeDialogs();
});
$('sWeek').addEventListener('change', e => { if (/^\d{4}-\d\d-\d\d$/.test(e.target.value)) go(isoDate(mondayOf(dateOf(e.target.value)))); });
Object.entries(SET).filter(([id]) => id !== 'sCur').forEach(([id, k]) => $(id).addEventListener('change', e => {
  const v = e.target.value, next = { ...state.settings, [k]: e.target.type === 'number' ? Number(v) : v };
  if (!v || next.peakEnd <= next.peakStart || next.dayEnd <= next.dayStart) { e.target.value = state.settings[k]; return toast('Not changed', v ? 'The finish time must be later than the start time.' : 'Please fill this in.'); }
  state.settings = cleanSettings(next); e.target.value = state.settings[k]; save(); render();
}));
$('sCur').addEventListener('change', e => { const c = CUR[e.target.value]; state.settings = cleanSettings({ ...state.settings, currency: e.target.value, rate: c.rate, teamRate: c.team }); save(); render(); toast('Currency changed', 'Please check the hourly amounts. We filled in example amounts, not converted ones.'); });
document.querySelectorAll('[data-clock]').forEach(x => { x.innerHTML = clock(x.dataset.clock); });
render();
