// Reads Google Calendar straight from the browser. Read-only. Meetings go from Google to this device and nowhere else.
import { GOOGLE_CLIENT_ID } from './config.js';
import { addDays, dateOf, isoDate, mondayOf } from './core.js';
import { perYearOf } from './ics.js';
const KEY = 'tempoai_google', SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned.readonly', API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const get = (s, k) => { try { return JSON.parse(s.getItem(k)) || {}; } catch { return {}; } }, put = (s, k, v) => { try { s.setItem(k, JSON.stringify(v)); } catch {} };
export const available = !!GOOGLE_CLIENT_ID;
export const info = () => get(localStorage, KEY), setInfo = o => put(localStorage, KEY, { ...info(), ...o });
export const hasAccess = () => get(sessionStorage, KEY).exp > Date.now() + 60000; // the pass lasts about an hour and is kept for this tab only
const dropAccess = () => { try { sessionStorage.removeItem(KEY); } catch {} };

// Sends the page to Google and back. Quiet mode shows nothing if the person has already agreed.
export function signIn(quiet) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''), hint = info().hint;
  put(sessionStorage, KEY + '_try', { state, quiet, at: Date.now() });
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: location.origin + location.pathname, response_type: 'token', scope: SCOPE, state, ...(quiet ? { prompt: 'none' } : {}), ...(hint ? { login_hint: hint } : {}) }));
}
export const canRenew = () => { const i = info(); return available && i.on && !i.stuck && navigator.onLine && Date.now() - (get(sessionStorage, KEY + '_try').at || 0) > 60000; };
// Reads Google's answer from the address bar: null (nothing there), 'ok', 'no' (said no) or 'again' (needs a tap).
export function answer() {
  const h = new URLSearchParams(location.hash.slice(1)); if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return null;
  history.replaceState(null, '', location.pathname); const t = get(sessionStorage, KEY + '_try');
  if (!t.state || h.get('state') !== t.state) return 'again';
  put(sessionStorage, KEY + '_try', { at: t.at });
  if (h.has('access_token') && (h.get('scope') || '').split(' ').includes(SCOPE)) { put(sessionStorage, KEY, { token: h.get('access_token'), exp: Date.now() + (+h.get('expires_in') || 3600) * 1000 }); setInfo({ on: true, stuck: false }); return 'ok'; }
  if (t.quiet) { setInfo({ stuck: true }); return 'again'; }
  return 'no';
}
export function disconnect() {
  const { token } = get(sessionStorage, KEY); if (token) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token }) }).catch(() => {});
  dropAccess(); try { localStorage.removeItem(KEY); } catch {}
}
async function call(path, params) {
  const r = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { headers: { Authorization: 'Bearer ' + get(sessionStorage, KEY).token } });
  if (r.status === 401) { dropAccess(); throw new Error('signin'); } if (!r.ok) throw new Error('google ' + r.status); return r.json();
}
// Turns Google events into meetings, grouped by week. Skips the same things as calendar files: all-day, free, cancelled, declined.
export function toMeetings(events, often = {}) {
  const out = {};
  for (const e of events) {
    if (e.status === 'cancelled' || e.transparency === 'transparent' || !e.start?.dateTime || !e.end?.dateTime || !['default', 'fromGmail', undefined].includes(e.eventType)) continue;
    const who = e.attendees || []; if (who.some(a => a.self && a.responseStatus === 'declined')) continue;
    const s = new Date(e.start.dateTime), dur = Math.round((new Date(e.end.dateTime) - s) / 60000), day = (s.getDay() + 6) % 7; if (!(dur > 0 && dur <= 600) || day > 4) continue;
    const people = who.filter(a => !a.resource && a.responseStatus !== 'declined').reduce((n, a) => n + 1 + (a.additionalGuests || 0), 0), rep = e.recurringEventId;
    (out[isoDate(mondayOf(s))] ||= []).push({ title: e.summary || 'Untitled', day, start: s.getHours() * 60 + s.getMinutes(), dur, attendees: Math.max(2, people), recurring: !!rep, ...(rep ? { perYear: often[rep] || 50 } : {}), key: 'g:' + e.id, uid: e.iCalUID, g: true });
  }
  return out;
}
// Meetings for every week from first to last (both Mondays).
export async function load(first, last) {
  const events = []; let pageToken = '', mail = '';
  do {
    const r = await call('', { singleEvents: 'true', maxResults: '2500', timeMin: dateOf(first).toISOString(), timeMax: addDaysDate(last, 7).toISOString(), fields: 'nextPageToken,items(id,iCalUID,status,summary,start,end,transparency,eventType,recurringEventId,organizer(self,email),attendees(self,email,resource,responseStatus,additionalGuests))', ...(pageToken ? { pageToken } : {}) });
    events.push(...(r.items || [])); pageToken = r.nextPageToken;
  } while (pageToken);
  for (const e of events) mail ||= e.attendees?.find(a => a.self)?.email || (e.organizer?.self && e.organizer.email) || '';
  const old = info().often || {}, often = {}, ids = [...new Set(events.map(e => e.recurringEventId).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(async id => { // how often each repeating meeting happens
    try { often[id] = old[id] || perYearOf((await call('/' + encodeURIComponent(id), { fields: 'recurrence' })).recurrence); } catch (x) { if (x.message === 'signin') throw x; }
  }));
  setInfo({ often, ...(mail ? { hint: mail } : {}), last: Date.now() });
  return toMeetings(events, often);
}
const addDaysDate = (w, n) => dateOf(addDays(w, n));
