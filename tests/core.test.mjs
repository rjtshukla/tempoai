import test from 'node:test'; import assert from 'node:assert/strict';
import { analyze, cleanMeeting, cleanSettings, cleanWeeks, focusICS, isMonday, packReport, slotsText, unpackReport } from '../js/core.js';
import { toMeetings } from '../js/google.js';
import { perYearOf, expandWeek, parseICS } from '../js/ics.js';
const ev = (...l) => ['BEGIN:VEVENT', ...l, 'END:VEVENT'].join('\r\n');
const cal = (...e) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...e, 'END:VCALENDAR'].join('\r\n');
const at = (week, ...e) => expandWeek(parseICS(cal(...e)), week).meetings.map(m => `${m.title}@${m.day}/${m.start}/${m.dur}`).sort();
const W = '2026-12-21', K = ';TZID=Asia/Kolkata:';
const std = (...x) => ev('UID:s', 'SUMMARY:S', `DTSTART${K}20261207T100000`, `DTEND${K}20261207T103000`, ...x);

test('weekly series, and a skipped day', () => {
  assert.equal(at(W, std('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR')).length, 5);
  assert.deepEqual(at(W, std('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE', `EXDATE${K}20261222T100000`)), ['S@0/600/30', 'S@2/600/30']);
  assert.deepEqual(at(W, std('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE', 'EXDATE:20261222T043000Z')), ['S@0/600/30', 'S@2/600/30']);
  assert.deepEqual(at(W, std('RRULE:FREQ=WEEKLY;BYDAY=MO,TU', 'EXDATE;VALUE=DATE:20261222')), ['S@0/600/30']);
});
test('COUNT, UNTIL and INTERVAL', () => {
  assert.deepEqual(at(W, std('RRULE:FREQ=WEEKLY;COUNT=2')), []);
  assert.deepEqual(at(W, std('RRULE:FREQ=WEEKLY;COUNT=3')), ['S@0/600/30']);
  assert.deepEqual(at(W, std('RRULE:FREQ=DAILY;UNTIL=20261222T182959Z')), ['S@0/600/30', 'S@1/600/30']);
  assert.deepEqual(at(W, std('RRULE:FREQ=WEEKLY;INTERVAL=2')), ['S@0/600/30']);
  assert.deepEqual(at('2026-12-14', std('RRULE:FREQ=WEEKLY;INTERVAL=2')), []);
});
test('monthly series', () => {
  assert.deepEqual(at(W, ev('UID:m', 'SUMMARY:M', `DTSTART${K}20260922T150000`, 'DURATION:PT1H', 'RRULE:FREQ=MONTHLY')), ['M@1/900/60']);
  assert.deepEqual(at(W, ev('UID:m', 'SUMMARY:M', `DTSTART${K}20260924T150000`, 'DURATION:PT1H', 'RRULE:FREQ=MONTHLY;BYDAY=4TH')), ['M@3/900/60']);
});
test('moved and cancelled occurrences', () => {
  const r = 'RRULE:FREQ=WEEKLY;BYDAY=MO';
  assert.deepEqual(at(W, std(r), std(`RECURRENCE-ID${K}20261221T100000`).replace('20261207T100000', '20261223T160000').replace('20261207T103000', '20261223T163000')), ['S@2/960/30']);
  assert.deepEqual(at(W, std(r), std(`RECURRENCE-ID${K}20261221T100000`, 'STATUS:CANCELLED')), []);
  // moved in from another week
  assert.deepEqual(at(W, std(r), std(`RECURRENCE-ID${K}20261228T100000`).replace('20261207T100000', '20261224T160000').replace('20261207T103000', '20261224T163000')), ['S@0/600/30', 'S@3/960/30']);
});
test('time zones, including daylight saving and Outlook names', () => {
  const one = tz => ev('UID:z' + tz, 'SUMMARY:Z', `DTSTART;TZID=${tz}:20261222T083000`, `DTEND;TZID=${tz}:20261222T093000`);
  assert.deepEqual(at(W, one('America/New_York')), ['Z@1/1140/60']);
  assert.deepEqual(at(W, one('Eastern Standard Time')), ['Z@1/1140/60']);
  const ny = ev('UID:ny', 'SUMMARY:N', 'DTSTART;TZID=America/New_York:20260105T093000', 'DURATION:PT30M', 'RRULE:FREQ=WEEKLY');
  assert.deepEqual(at(W, ny), ['N@0/1200/30']); assert.deepEqual(at('2026-07-06', ny), ['N@0/1140/30']);
  // 9 PM Sunday in New York is Monday morning in India
  assert.deepEqual(at(W, ev('UID:q', 'SUMMARY:Q', 'DTSTART;TZID=America/New_York:20261220T210000', 'DURATION:PT30M')), ['Q@0/450/30']);
  const vtz = ['BEGIN:VTIMEZONE', 'TZID:Custom', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0300', 'END:STANDARD', 'END:VTIMEZONE'].join('\r\n');
  assert.deepEqual(at(W, vtz, one('Custom')), ['Z@1/660/60']);
});
test('ignores all-day, free, cancelled, rooms and declined people; survives a broken event', () => {
  const x = (...l) => ev('UID:' + l.join(), 'SUMMARY:X', 'DTSTART:20261222T043000Z', 'DTEND:20261222T053000Z', ...l);
  assert.deepEqual(at(W, ev('UID:d', 'DTSTART;VALUE=DATE:20261222'), x('STATUS:CANCELLED'), x('TRANSP:TRANSPARENT')), []);
  const m = expandWeek(parseICS(cal(ev('UID:bad', 'DTSTART:garbage'), x('ATTENDEE:mailto:a@x.y', 'ATTENDEE:mailto:b@x.y', 'ATTENDEE:mailto:c@x.y', 'ATTENDEE;CUTYPE=ROOM:mailto:r@x.y', 'ATTENDEE;PARTSTAT=DECLINED:mailto:d@x.y'))), W).meetings;
  assert.equal(m.length, 1); assert.equal(m[0].attendees, 3);
  assert.throws(() => parseICS('hello'));
});
test('weekend meetings are counted, not silently lost', () => assert.equal(expandWeek(parseICS(cal(ev('UID:w', `DTSTART${K}20261226T100000`, 'DURATION:PT1H'))), W).weekend, 1));
test('jumping ahead gives the same dates as counting from the start', () => {
  for (const rule of ['FREQ=DAILY;INTERVAL=3', 'FREQ=WEEKLY;INTERVAL=3;BYDAY=MO,TH', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR;WKST=SU', 'FREQ=DAILY;BYDAY=TU,WE', 'FREQ=WEEKLY'])
    for (const w of ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']) {
      const e = x => ev('UID:j', 'SUMMARY:J', `DTSTART${K}20240306T100000`, 'DURATION:PT30M', 'RRULE:' + rule + x);
      assert.deepEqual(at(w, e('')), at(w, e(';COUNT=5000')), rule + ' ' + w); // COUNT forces the slow, full path
    }
});
test('large calendar stays fast', () => {
  const p = parseICS(cal(...Array.from({ length: 400 }, (_, i) => ev('UID:' + i, 'SUMMARY:B' + i, `DTSTART${K}20180101T${String(9 + i % 9).padStart(2, '0')}0000`, 'DURATION:PT30M', 'RRULE:FREQ=DAILY'))));
  const t = Date.now(); assert.equal(expandWeek(p, W).meetings.length, 2000); const ms = Date.now() - t; console.log('400 daily series since 2018:', ms, 'ms'); assert.ok(ms < 3000);
});
const S = cleanSettings({}), M = o => cleanMeeting({ title: 'T', day: 0, start: 600, dur: 60, attendees: 4, ...o });
test('cost arithmetic', () => {
  const a = analyze(S, [M({ recurring: true })]);
  assert.equal(a.weekCost, 3000); assert.equal(a.weekTeam, 3000 + 3 * 1500);
  assert.equal(a.totalSave, 3750 * 50); // half of 7,500, 50 weeks
  assert.equal(analyze(S, [M({ recurring: true, perYear: 12 })]).totalSave, 3750 * 12);
  assert.equal(analyze(S, []).score, 0);
});
test('Move goes to a slot that is really free', () => {
  const a = analyze(S, [M({ id: 'ma' }), M({ id: 'mb', start: 720, dur: 90 })]), r = a.recs.find(x => x.kind === 'Move' && x.id === 'ma');
  assert.equal(r.fix.start, 810);
  assert.equal(analyze(S, [M({ id: 'ma' }), M({ id: 'mb', start: 720, dur: 360 })]).recs.find(x => x.id === 'ma' && x.kind === 'Move').fix, null);
});
test('focus blocks avoid meetings and read back correctly', () => {
  const f = focusICS(S, [M({ day: 1, start: 540, dur: 60 })], W), back = expandWeek(parseICS(f.text), W).meetings.map(m => `${m.day}/${m.start}/${m.dur}`).sort();
  assert.deepEqual(back, ['0/510/210', '1/510/30', '1/600/120', '2/510/210', '3/510/210', '4/510/210']);
});
test('free slots hide peak hours', () => assert.match(slotsText(analyze(S, [M({ start: 840 })]), S, W, true), /Mon 21 Dec: 12:00 PM – 2:00 PM, 3:00 PM – 6:00 PM/));
test('untrusted data is cleaned', () => {
  assert.equal(cleanSettings({ currency: '__proto__', rate: 'x', peakStart: '99:99' }).currency, 'INR');
  assert.deepEqual(Object.keys(cleanWeeks({ '2026-12-21': [{}], '2026-12-22': [{}], bad: 1, __proto__: 1 })), ['2026-12-21']);
  assert.equal(cleanMeeting({ id: '"><img>', dur: 1e9 }).dur, 600); assert.match(cleanMeeting({ id: '"><img>' }).id, /^m[a-z0-9]+$/); assert.equal(isMonday('2026-02-30'), false);
});
test('share link: names hidden unless chosen, same figures, bad links rejected', async () => {
  const d = { week: W, settings: S, meetings: [M({ title: 'Secret ✨ योजना', recurring: true, perYear: 12, key: 'uid' }), M({ day: 2 })] };
  const hid = await packReport(d), a = await unpackReport(hid), b = await unpackReport(await packReport(d, false));
  assert.equal(a.meetings[0].title, 'Meeting 1'); assert.equal(b.meetings[0].title, 'Secret ✨ योजना'); assert.match(hid, /^[\w-]+$/);
  assert.equal(analyze(a.settings, a.meetings).totalSave, analyze(S, d.meetings).totalSave);
  for (const x of ['', 'abc', hid.slice(0, -8), '<script>']) await assert.rejects(unpackReport(x));
  const many = await packReport({ ...d, meetings: Array.from({ length: 60 }, (_, i) => M({ title: 'Meeting about ' + i, day: i % 5, start: 540 + i * 7 })) }, false); console.log('60-meeting link length:', many.length); assert.ok(many.length < 4000);
});
test('worth-it answers are kept but never shared', async () => {
  const m = M({ worth: -1 }); assert.equal(m.worth, -1); assert.equal(M({ worth: 5 }).worth, undefined);
  assert.equal((await unpackReport(await packReport({ week: W, settings: S, meetings: [m] }))).meetings[0].worth, undefined);
});
test('Google events become meetings with the same rules as files', () => {
  const g = (id, o = {}) => ({ id, status: 'confirmed', summary: id, start: { dateTime: '2026-12-22T10:00:00+05:30' }, end: { dateTime: '2026-12-22T11:00:00+05:30' }, ...o });
  const r = toMeetings([g('a', { attendees: [{ self: true, responseStatus: 'accepted' }, { responseStatus: 'needsAction' }, { responseStatus: 'declined' }, { resource: true }, { additionalGuests: 2 }] }), g('ny', { start: { dateTime: '2026-12-20T21:00:00-05:00' }, end: { dateTime: '2026-12-20T21:30:00-05:00' }, recurringEventId: 'R' }),
    g('x1', { status: 'cancelled' }), g('x2', { transparency: 'transparent' }), g('x3', { start: { date: '2026-12-22' }, end: { date: '2026-12-23' } }), g('x4', { eventType: 'focusTime' }), g('x5', { attendees: [{ self: true, responseStatus: 'declined' }] }), g('x6', { start: { dateTime: '2026-12-26T10:00:00+05:30' }, end: { dateTime: '2026-12-26T11:00:00+05:30' } })], { R: 12 });
  assert.deepEqual(Object.keys(r), [W]); assert.deepEqual(r[W].map(m => [m.title, m.day, m.start, m.dur, m.attendees, m.recurring, m.perYear]), [['a', 1, 600, 60, 5, false, undefined], ['ny', 0, 450, 30, 2, true, 12]]);
  assert.equal(perYearOf(['EXDATE:x', 'RRULE:FREQ=MONTHLY']), 12); assert.equal(perYearOf(undefined), 50);
});
