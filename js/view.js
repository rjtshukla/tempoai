// Drawing shared by the app and the shared report page.
import { DAYS, KIND, WEEKS, addDays, dateOf, esc, fmtTime, money, toMin } from './core.js';
import { SUPPORT } from './config.js';
const $ = id => document.getElementById(id);
export const support = () => { if (SUPPORT) document.querySelectorAll('[data-support]').forEach(x => { x.href = SUPPORT; x.hidden = false; }); };
export const time = m => fmtTime(m).replace(':00', '');
// The clock's face follows the focus score: happy, so-so or worn out.
export function clock(mood) {
  const mouth = { good: 'M72 128 Q100 156 128 128', ok: 'M76 136 H124', bad: 'M74 144 Q100 118 126 144' }[mood], face = { good: '#fff', ok: '#fff', bad: '#FFE3DB' }[mood];
  return `<svg class="clock" viewBox="0 0 200 210" aria-hidden="true"><g stroke="#12363A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M58 184 46 202M142 184l12 18" fill="none"/><circle cx="42" cy="38" r="21" fill="#E8593C"/><circle cx="158" cy="38" r="21" fill="#E8593C"/><circle cx="100" cy="108" r="82" fill="${face}"/>
    <path d="M100 38v9M100 169v9M30 108h9M161 108h9" fill="none"/><path class="hand" d="M100 104V62" fill="none" stroke="#E8593C"/><path d="${mouth}" fill="none"/>${mood === 'bad' ? '<path d="M60 88l18 6M140 88l-18 6" fill="none"/>' : ''}</g>
    <circle cx="72" cy="104" r="8" fill="#12363A"/><circle cx="128" cy="104" r="8" fill="#12363A"/>${mood === 'good' ? '<circle cx="54" cy="124" r="9" fill="#FFB7A6"/><circle cx="146" cy="124" r="9" fill="#FFB7A6"/>' : ''}</svg>`;
}
export function renderStats(A, cur, shared) {
  const mood = A.score >= 70 ? 'good' : A.score >= 45 ? 'ok' : 'bad', $$ = n => esc(money(n, cur));
  const say = { good: ['Looking good!', 'You have plenty of quiet time to think.'], ok: ['Getting busy', 'A few small changes would give you more quiet time.'], bad: ['Too many meetings', 'Meetings are eating your best hours. Try the fixes below.'] }[mood];
  const card = (l, v, s) => `<div class="card"><div class="small soft">${l}</div><div class="big">${v}</div><div class="small soft">${s}</div></div>`;
  $('stats').innerHTML = `<div class="card mood ${mood}">${clock(mood)}<div><h2>${say[0]}</h2><p>${say[1]}</p><p class="small"><b>Focus score: ${A.score} out of 100</b></p></div></div>` +
    card('Time in meetings', `${+A.meetH.toFixed(1)} hour${+A.meetH.toFixed(1) === 1 ? "" : "s"}`, `${A.ms.length} meeting${A.ms.length === 1 ? '' : 's'}`) + card('Cost for everyone', $$(A.weekTeam), `about ${$$(A.weekTeam * WEEKS)} a year`) + card(shared ? "Cost of the sender's time" : 'Cost of your own time', $$(A.weekCost), 'this week');
}
export function renderGrid(A, s, week, editable) {
  const ps = toMin(s.peakStart), pe = toMin(s.peakEnd), H = 0.95, tag = editable ? 'button' : 'div', attr = m => (editable ? `type="button" data-id="${esc(m.id)}"` : '');
  const lo = Math.floor(Math.min(toMin(s.dayStart), ps, ...A.ms.map(m => m.start)) / 60) * 60, hi = Math.ceil(Math.max(toMin(s.dayEnd), pe, ...A.ms.map(m => m.start + m.dur)) / 60) * 60;
  const date = d => dateOf(addDays(week, d)), cost = m => esc(money(m.team, s.currency));
  let g = '<div class="cal"><div></div>', list = '<div class="days">', lines = '', hours = '';
  for (let t = lo; t < hi; t += 60) { lines += `<div class="l" style="top:${(t - lo) * H}px"></div>`; hours += `<div class="h" style="top:${(t - lo) * H - (t === lo ? 0 : 10)}px">${time(t)}</div>`; }
  DAYS.forEach((d, i) => { g += `<div class="d">${d} ${date(i).getDate()}</div>`; });
  g += `<div class="c" style="border:0;height:${(hi - lo) * H}px">${hours}</div>`;
  for (let d = 0; d < 5; d++) {
    const day = A.ms.filter(m => m.day === d).sort((a, b) => a.start - b.start || b.dur - a.dur), placed = []; let cluster = [], end = -1;
    const flush = () => { const lanes = []; cluster.forEach(m => { let l = lanes.findIndex(e => e <= m.start); if (l < 0) l = lanes.push(0) - 1; lanes[l] = m.start + m.dur; m._l = l; }); cluster.forEach(m => { m._n = lanes.length; placed.push(m); }); cluster = []; };
    day.forEach(m => { if (cluster.length && m.start >= end) flush(); cluster.push(m); end = Math.max(end, m.start + m.dur); }); flush();
    g += `<div class="c"><div class="p" style="top:${(ps - lo) * H}px;height:${(pe - ps) * H}px"></div>${lines}` + placed.map(m => { const w = 100 / m._n, label = esc(`${m.title}, ${DAYS[d]} ${fmtTime(m.start)}, ${m.dur} min, ${money(m.team, s.currency)}`);
      return `<${tag} ${attr(m)} class="ev ${m.flags.length ? 'fix' : 'fine'}" title="${label}" aria-label="${label}" style="top:${(m.start - lo) * H}px;height:${Math.max(24, m.dur * H - 2)}px;left:calc(${m._l * w}% + 3px);width:calc(${w}% - 6px)"><span>${esc(m.title)}</span>${m.dur * H >= 38 ? `<span class="m">${cost(m)}</span>` : ''}</${tag}>`; }).join('') + '</div>';
    if (day.length) list += `<h3>${date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>` + day.map(m => `<${tag} ${attr(m)} class="li ${m.flags.length ? 'fix' : 'fine'}"><span><b>${esc(m.title)}</b><span class="small">${time(m.start)} to ${time(m.start + m.dur)}, ${m.attendees} ${m.attendees === 1 ? 'person' : 'people'}</span></span><span class="m">${cost(m)}</span></${tag}>`).join('');
  }
  $('grid').innerHTML = g + '</div>' + list + '</div>';
}
export function renderRecs(A, cur, editable) {
  const max = editable === 'all' || !editable ? 99 : 3;
  $('recs').innerHTML = !A.recs.length ? '<p class="save">Nothing to fix. A good week!</p>' : (A.totalSave > 0 ? `<p class="save">Do all of these and save about ${esc(money(A.totalSave, cur))} a year, if most weeks look like this.</p>` : '') +
    A.recs.slice(0, max).map((r, i) => `<div class="tip"><h3>${KIND[r.kind]}</h3><p>${esc(r.text)}</p>${r.save > 0 ? `<p class="s">Saves ${esc(money(r.save, cur))}${r.once ? '' : ' a year'}</p>` : ''}${editable && r.fix ? `<button type="button" class="btn sm noprint" style="margin-top:8px" data-fix="${i}">Try it</button>` : ''}</div>`).join('') +
    (A.recs.length > max ? `<button type="button" class="btn plain" data-action="more">Show ${A.recs.length - max} more</button>` : '');
}
