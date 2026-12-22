// Reads .ics files: time zones, repeating series, skipped days, moved and cancelled occurrences.
import ICAL from './ical.js';
import { addDays, dateOf } from './core.js';

const WIN = { 'India Standard Time': 'Asia/Kolkata', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles', 'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris',
  'Central European Standard Time': 'Europe/Warsaw', 'Arabian Standard Time': 'Asia/Dubai', 'Singapore Standard Time': 'Asia/Singapore', 'China Standard Time': 'Asia/Shanghai',
  'Tokyo Standard Time': 'Asia/Tokyo', 'AUS Eastern Standard Time': 'Australia/Sydney', UTC: 'UTC' };
const fmts = new Map();
function fmt(tz) {
  if (!tz) return null;
  tz = WIN[tz] || tz;
  if (!fmts.has(tz)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch {} fmts.set(tz, f); }
  return fmts.get(tz);
}
function offset(f, ms) { const p = {}; f.formatToParts(ms).forEach(x => { p[x.type] = +x.value; }); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000; }
function toMs(t, tzid) {
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  if (t.zone && t.zone.tzid === 'UTC') return wall;
  const f = fmt(tzid);
  if (f) { let ms = wall - offset(f, wall); return wall - offset(f, ms); }
  if (t.zone && t.zone !== ICAL.Timezone.localTimezone && t.zone.component) return t.toJSDate().getTime();
  return new Date(t.year, t.month - 1, t.day, t.hour, t.minute, t.second).getTime();
}
const propMs = p => { const t = p.getFirstValue(); return toMs(t, p.getParameter('tzid')); };
const ymd = t => `${t.year}-${t.month}-${t.day}`;

export function parseICS(text) {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('This is not a calendar (.ics) file.');
  let roots = ICAL.parse(text); if (typeof roots[0] === 'string') roots = [roots];
  const events = [], moved = new Map();
  for (const root of roots) {
    const cal = new ICAL.Component(root);
    for (const c of cal.getAllSubcomponents('vevent')) {
      try {
        const ds = c.getFirstProperty('dtstart'); if (!ds) continue;
        const val = n => String(c.getFirstPropertyValue(n) ?? '');
        const uid = val('uid') || 'x' + events.length, rid = c.getFirstProperty('recurrence-id');
        if (rid) { if (!moved.has(uid)) moved.set(uid, { ms: new Set(), days: new Set() }); const t = rid.getFirstValue(), e = moved.get(uid); if (t.isDate) e.days.add(ymd(t)); else e.ms.add(propMs(rid)); }
        const t = ds.getFirstValue();
        if (t.isDate) continue;
        const off = val('status').toUpperCase() === 'CANCELLED' || val('transp').toUpperCase() === 'TRANSPARENT' || val('x-microsoft-cdo-busystatus').toUpperCase() === 'FREE';
        if (off) continue;
        const start = propMs(ds), de = c.getFirstProperty('dtend'), du = c.getFirstPropertyValue('duration');
        const dur = de ? Math.round((propMs(de) - start) / 60000) : du ? Math.round(du.toSeconds() / 60) : 30;
        if (!(dur > 0 && dur <= 600)) continue;
        const people = c.getAllProperties('attendee').filter(a => !/^(ROOM|RESOURCE)$/i.test(a.getParameter('cutype') || '') && !/^DECLINED$/i.test(a.getParameter('partstat') || '')).length;
        const rule = c.getFirstPropertyValue('rrule'), ex = new Set(), exDays = new Set();
        c.getAllProperties('exdate').forEach(p => p.getValues().forEach(v => (v.isDate ? exDays.add(ymd(v)) : ex.add(toMs(v, p.getParameter('tzid'))))));
        events.push({ uid, comp: c, title: val('summary') || 'Untitled', start, dur, people: Math.max(2, people), tzid: ds.getParameter('tzid'),
          repeats: !rid && !!(rule || c.hasProperty('rdate')), rule, series: !!(rid || rule), ex, exDays });
      } catch { /* one unreadable event must not lose the rest */ }
    }
  }
  return { events, moved };
}
function perYear(rule) {
  if (!rule) return 50; const n = rule.interval || 1;
  return { DAILY: 50 / n, WEEKLY: 50 / n, MONTHLY: 12 / n, YEARLY: 1 }[rule.freq] || 50;
}
// Long daily and weekly series jump close to the week in whole intervals, so the pattern keeps its phase.
function series(e, from) {
  const dt = e.comp.getFirstPropertyValue('dtstart'), r = e.rule, step = r && { DAILY: 1, WEEKLY: 7 }[r.freq] * (r.interval || 1);
  if (step && !r.count && !e.comp.hasProperty('rdate') && e.comp.getAllProperties('rrule').length === 1) {
    const jump = Math.floor((from - e.start - 9 * 864e5) / 864e5 / step) * step;
    const d = dt.clone(); if (jump > 0) d.adjust(jump, 0, 0, 0);
    return r.iterator(d);
  }
  return new ICAL.RecurExpansion({ component: e.comp, dtstart: dt });
}
export function expandWeek({ events, moved }, week) {
  const from = dateOf(week).getTime(), to = dateOf(addDays(week, 5)).getTime(), out = [], seen = new Set(); let weekend = 0;
  const end = dateOf(addDays(week, 7)).getTime();
  const add = (e, ms) => {
    if (ms < from || ms >= end) return;
    if (ms >= to) { weekend++; return; }
    const d = new Date(ms), start = d.getHours() * 60 + d.getMinutes(), day = (d.getDay() + 6) % 7, k = `${e.title}|${day}|${start}`;
    if (seen.has(k)) return; seen.add(k);
    out.push({ title: e.title, day, start, dur: e.dur, attendees: e.people, recurring: e.series, ...(e.series ? { perYear: Math.max(1, perYear(e.rule)) } : {}), key: `${e.uid}|${ms}`, imp: true });
  };
  for (const e of events) {
    if (!e.repeats) { add(e, e.start); continue; }
    if (e.start >= end) continue;
    const mv = moved.get(e.uid);
    try {
      const it = series(e, from);
      for (let i = 0, t; i < 20000 && (t = it.next()); i++) {
        const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);
        if (wall < from - 2 * 864e5) continue; // far from this week: skip the slow time zone lookup
        const ms = toMs(t, e.tzid);
        if (ms >= end + 864e5) break;
        if (ms < from || e.ex.has(ms) || e.exDays.has(ymd(t)) || mv?.ms.has(ms) || mv?.days.has(ymd(t))) continue;
        add(e, ms);
      }
    } catch { add(e, e.start); }
  }
  return { meetings: out, weekend };
}

// Times a year for a Google event's repeat rules, e.g. ['RRULE:FREQ=MONTHLY'].
export function perYearOf(rules) { const r = (rules || []).find(x => x.startsWith('RRULE:')); return r ? Math.max(1, perYear(ICAL.Recur.fromString(r.slice(6)))) : 50; }
