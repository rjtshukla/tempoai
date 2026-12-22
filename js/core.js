// Pure logic shared by the app, the shared report page and the tests.
export const CUR = {
  INR: { sym: '₹', loc: 'en-IN', rate: 3000, team: 1500 },
  USD: { sym: '$', loc: 'en-US', rate: 150, team: 75 },
  EUR: { sym: '€', loc: 'en-IE', rate: 130, team: 65 },
  GBP: { sym: '£', loc: 'en-GB', rate: 110, team: 55 },
  AED: { sym: 'AED ', loc: 'en-AE', rate: 500, team: 250 },
  SGD: { sym: 'S$', loc: 'en-SG', rate: 180, team: 90 },
};
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const WEEKS = 50;

const pad = n => String(n).padStart(2, '0');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export function addDays(iso, n) { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoDate(d); }
export const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
export const toHHMM = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const fmtTime = m => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${pad(m % 60)} ${h >= 12 ? 'PM' : 'AM'}`; };
export const newId = () => 'm' + Math.random().toString(36).slice(2, 12);
export const money = (n, cur) => { const c = CUR[cur] || CUR.INR; return c.sym + Math.round(n).toLocaleString(c.loc); };

export const defaults = () => ({ currency: 'INR', rate: 3000, teamRate: 1500, peakStart: '08:30', peakEnd: '12:00', dayStart: '09:00', dayEnd: '18:00' });

// ---------- checks on saved, imported and shared data ----------
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const isMonday = s => typeof s === 'string' && ISO.test(s) && dateOf(s).getDay() === 1 && isoDate(dateOf(s)) === s;
export function cleanSettings(s) {
  const d = defaults(); s = s && typeof s === 'object' ? s : {};
  const time = k => (HHMM.test(s[k]) ? s[k] : d[k]);
  const o = { currency: Object.hasOwn(CUR, s.currency) ? s.currency : d.currency, rate: num(s.rate, 0, 1e7, d.rate), teamRate: num(s.teamRate, 0, 1e7, d.teamRate),
    peakStart: time('peakStart'), peakEnd: time('peakEnd'), dayStart: time('dayStart'), dayEnd: time('dayEnd') };
  if (o.peakEnd <= o.peakStart) { o.peakStart = d.peakStart; o.peakEnd = d.peakEnd; }
  if (o.dayEnd <= o.dayStart) { o.dayStart = d.dayStart; o.dayEnd = d.dayEnd; }
  return o;
}
export function cleanMeeting(m) {
  if (!m || typeof m !== 'object') return null;
  const o = { id: /^m[a-z0-9]{1,20}$/.test(m.id) ? m.id : newId(), title: String(m.title ?? '').trim().slice(0, 200) || 'Untitled',
    day: Math.round(num(m.day, 0, 4, 0)), start: Math.round(num(m.start, 0, 1439, 600)), dur: Math.round(num(m.dur, 1, 600, 30)),
    attendees: Math.round(num(m.attendees, 1, 5000, 2)), recurring: !!m.recurring };
  if (o.recurring) o.perYear = num(m.perYear, 1, 250, WEEKS);
  if (typeof m.key === 'string') o.key = m.key.slice(0, 300);
  if (m.worth === 1 || m.worth === -1) o.worth = m.worth;
  for (const f of ['imp', 'g', 'edited', 'sample']) if (m[f]) o[f] = true;
  return o;
}
export const cleanMeetings = a => (Array.isArray(a) ? a : []).slice(0, 300).map(cleanMeeting).filter(Boolean);
export function cleanWeeks(w) {
  const out = {};
  for (const k of Object.keys(w && typeof w === 'object' ? w : {}).filter(isMonday).sort().slice(-160)) out[k] = cleanMeetings(w[k]);
  return out;
}

// ---------- analysis ----------
export function analyze(settings, meetings) {
  const s = settings, ps = toMin(s.peakStart), pe = toMin(s.peakEnd), ds = toMin(s.dayStart), de = toMin(s.dayEnd);
  const teamCost = (dur, att) => (s.rate + (att - 1) * s.teamRate) * dur / 60;
  const ms = meetings.map(m => {
    const flags = [];
    if (m.start < pe && m.start + m.dur > ps) flags.push('peak');
    if (m.recurring && m.dur >= 60) flags.push('recurring');
    if (m.attendees >= 6 && m.dur >= 60) flags.push('large');
    return { ...m, cost: s.rate * m.dur / 60, team: teamCost(m.dur, m.attendees), flags };
  });
  let chains = 0, peakFree = 0, deepMin = 0; const gapsByDay = [];
  for (let d = 0; d < 5; d++) {
    const day = ms.filter(m => m.day === d).sort((a, b) => a.start - b.start);
    let chain = [], end = -1;
    const flush = () => { if (chain.length > 1 && end - chain[0].start >= 180) { chains++; chain.forEach(c => c.flags.push('marathon')); } };
    day.forEach(m => { if (chain.length && m.start <= end + 10) { chain.push(m); end = Math.max(end, m.start + m.dur); } else { flush(); chain = [m]; end = m.start + m.dur; } });
    flush();
    const busy = new Array(1440).fill(false);
    day.forEach(m => { for (let t = m.start; t < Math.min(1440, m.start + m.dur); t++) busy[t] = true; });
    for (let t = ps; t < pe; t++) if (!busy[t]) peakFree++;
    const gaps = []; let g = null;
    for (let t = ds; t <= de; t++) {
      if (t < de && !busy[t]) { if (g === null) g = t; }
      else if (g !== null) { if (t - g >= 30) gaps.push([g, t]); if (t - g >= 90) deepMin += t - g; g = null; }
    }
    gapsByDay.push(gaps);
  }
  const sum = f => ms.reduce((a, m) => a + f(m), 0);
  const meetH = sum(m => m.dur) / 60, weekCost = sum(m => m.cost), weekTeam = sum(m => m.team);
  let score = 50 * (peakFree / Math.max(1, (pe - ps) * 5)) + 30 * Math.min(1, deepMin / 600) + 20 * Math.min(1, Math.max(0, (30 - meetH) / 20)) - 3 * chains;
  score = ms.length ? Math.max(0, Math.min(100, Math.round(score))) : 0;

  const recs = [];
  ms.forEach(m => {
    const when = `${DAYS[m.day]} ${fmtTime(m.start)}`;
    const shorten = m.flags.includes('recurring'), trim = m.flags.includes('large') && m.attendees < 20;
    if (shorten || trim) {
      const dur = shorten ? 30 : m.dur, attendees = trim ? 4 : m.attendees, parts = [];
      if (shorten) parts.push(`make it 30 minutes instead of ${m.dur}`);
      if (trim) parts.push(`invite 4 people instead of ${m.attendees} and send notes to the rest`);
      recs.push({ id: m.id, kind: shorten && trim ? 'Shorten + trim' : shorten ? 'Shorten' : 'Trim people', fix: { dur, attendees }, once: !m.recurring,
        save: (m.team - teamCost(dur, attendees)) * (m.recurring ? m.perYear || WEEKS : 1), text: `"${m.title}" (${when}): ${parts.join(', and ')}.` });
    }
    if (m.flags.includes('peak')) {
      const slot = (gapsByDay[m.day].map(([a, b]) => [Math.max(a, pe), b]).find(([a, b]) => b - a >= m.dur) || [])[0];
      recs.push({ id: m.id, kind: 'Move', save: 0, fix: slot === undefined ? null : { start: slot },
        text: `"${m.title}" (${when}): move it ${slot === undefined ? `after ${fmtTime(pe)}` : `to ${fmtTime(slot)}`} and get back ${Math.min(m.start + m.dur, pe) - Math.max(m.start, ps)} minutes of your best thinking time.` });
    }
  });
  for (let d = 0; d < 5; d++) {
    const mm = ms.filter(m => m.day === d && m.flags.includes('marathon'));
    if (mm.length) recs.push({ id: mm[0].id, kind: 'Add buffers', save: 0, fix: null, text: `${DAYS[d]} has over 3 hours of meetings with no real break (${mm.length} in a row). Add a 10-minute break or move one.` });
  }
  recs.sort((a, b) => b.save - a.save);
  return { ms, meetH, weekCost, weekTeam, score, recs, gapsByDay, chains, totalSave: recs.reduce((a, r) => a + r.save, 0) };
}

const tzName = tz => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'long' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName').value; } catch { return tz; } };
export function slotsText(A, settings, week, protect) {
  const ps = toMin(settings.peakStart), pe = toMin(settings.peakEnd), tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time', lines = [];
  A.gapsByDay.forEach((gaps, d) => {
    const parts = [];
    gaps.forEach(([a, b]) => (protect ? [[a, Math.min(b, ps)], [Math.max(a, pe), b]] : [[a, b]])
      .forEach(([x, y]) => { if (y - x >= 30) parts.push(`${fmtTime(x)} – ${fmtTime(y)}`); }));
    const dt = dateOf(addDays(week, d));
    if (parts.length) lines.push(`• ${DAYS[d]} ${dt.getDate()} ${dt.toLocaleString('en', { month: 'short' })}: ${parts.join(', ')}`);
  });
  return lines.length ? `Hi! I'm free at these times (${tzName(tz)}):\n${lines.join('\n')}\n\nPick one that suits you and I'll send an invite.` : 'You have no free gaps of 30 minutes or more this week.';
}
export const KIND = { Shorten: 'Make it shorter', 'Trim people': 'Invite fewer people', 'Shorten + trim': 'Shorter, with fewer people', Move: 'Move it later', 'Add buffers': 'Take a break' };
export function reportText(A, cur, week) {
  const $ = n => money(n, cur);
  return `My meetings, week of ${week}\nTime in meetings: ${A.meetH.toFixed(1)} hours (${A.ms.length} meetings)\nCost of my time: ${$(A.weekCost)}\n` +
    `Cost for everyone: ${$(A.weekTeam)} (about ${$(A.weekTeam * WEEKS)} a year)\nFocus score: ${A.score} out of 100\n\nEasy fixes:\n` +
    (A.recs.length ? A.recs.slice(0, 10).map((r, i) => `${i + 1}. ${KIND[r.kind]}: ${r.text}${r.save > 0 ? ` Saves ${$(r.save)}${r.once ? '' : ' a year'}.` : ''}`).join('\n') : 'Nothing to fix. A good week!') +
    (A.totalSave > 0 ? `\n\nYou could save about ${$(A.totalSave)} over a year.` : '') + '\n\nMade with TempoAI: https://rjtshukla.github.io/tempoai/';
}
// ---------- share links: the report is packed into the link itself, so nothing is stored online ----------
const b64 = { enc: u => btoa(Array.from(u, c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) };
const pipe = async (bytes, stream, max = Infinity) => {
  const out = []; let n = 0; const rd = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  for (let x; !(x = await rd.read()).done;) { n += x.value.length; if (n > max) { rd.cancel().catch(() => {}); throw new Error('too big'); } out.push(...x.value); }
  return new Uint8Array(out);
};
export async function packReport({ week, settings: s, meetings }, hideTitles = true) {
  const d = [1, week, [s.currency, s.rate, s.teamRate, s.peakStart, s.peakEnd, s.dayStart, s.dayEnd], cleanMeetings(meetings).map(m => [hideTitles ? 0 : m.title, m.day, m.start, m.dur, m.attendees, m.recurring ? m.perYear || WEEKS : 0])];
  return b64.enc(await pipe(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream('deflate-raw')));
}
export async function unpackReport(text) {
  try {
    const [v, week, s, ms] = JSON.parse(new TextDecoder().decode(await pipe(b64.dec(text), new DecompressionStream('deflate-raw'), 300000)));
    if (v !== 1 || !isMonday(week)) throw 0;
    const meetings = cleanMeetings(ms.map((m, i) => ({ id: 'm' + i, title: m[0] || `Meeting ${i + 1}`, day: m[1], start: m[2], dur: m[3], attendees: m[4], recurring: !!m[5], perYear: m[5] })));
    return { week, settings: cleanSettings({ currency: s[0], rate: s[1], teamRate: s[2], peakStart: s[3], peakEnd: s[4], dayStart: s[5], dayEnd: s[6] }), meetings };
  } catch { throw new Error('This link is broken or incomplete. Ask for it to be sent again.'); }
}
// Free peak-focus time in the week, as a calendar file to import into Google/Outlook/Apple.
export function focusICS(settings, meetings, week, now = new Date()) {
  const ps = toMin(settings.peakStart), pe = toMin(settings.peakEnd), utc = d => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), ev = [];
  for (let d = 0; d < 5; d++) {
    const busy = meetings.filter(m => m.day === d).map(m => [m.start, m.start + m.dur]).sort((a, b) => a[0] - b[0]);
    let t = ps; const add = (a, b) => { if (b - a < 30) return; const at = x => { const q = dateOf(addDays(week, d)); q.setHours(0, x, 0, 0); return q; };
      ev.push(['BEGIN:VEVENT', `UID:focus-${addDays(week, d)}-${a}@tempoai`, `DTSTAMP:${utc(now)}`, `DTSTART:${utc(at(a))}`, `DTEND:${utc(at(b))}`, 'SUMMARY:Quiet time', 'TRANSP:OPAQUE', 'END:VEVENT']); };
    busy.forEach(([a, b]) => { if (b <= t || a >= pe) return; add(t, Math.min(a, pe)); t = Math.max(t, b); });
    add(t, pe);
  }
  return { count: ev.length, text: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TempoAI//Focus//EN', ...ev.flat(), 'END:VCALENDAR', ''].join('\r\n') };
}
