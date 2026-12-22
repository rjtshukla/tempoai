// The free month and paid plan. An unlock code holds an end date signed with the owner's private key.
import { FREE_DAYS, PAY_LINK, PUBLIC_KEY } from './config.js';
const KEY = 'tempoai_plan', DAY = 864e5, EPOCH = Date.UTC(2026, 0, 1);
const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
// Returns the last paid day (UTC midnight), or 0 if the code is not genuine.
export async function checkCode(text, key = PUBLIC_KEY) {
  try {
    const b = bytes(String(text).trim().replace(/^.*unlock=/s, '')); if (b.length !== 71 || b[0] !== 1) return 0;
    const k = await crypto.subtle.importKey('jwk', key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, b.slice(7), b.slice(0, 7)) ? EPOCH + (b[1] * 256 + b[2]) * DAY : 0;
  } catch { return 0; }
}
export async function getPlan() {
  const p = read(), now = today(); if (!Number.isFinite(p.start) || p.start > now) { p.start = now; write(p); }
  const until = p.code ? await checkCode(p.code) : 0, paid = until >= now, left = Math.max(0, Math.round((p.start - now) / DAY) + FREE_DAYS);
  return { paid, until, left, locked: !paid && !left && !!PAY_LINK };
}
export async function unlock(text) {
  const until = await checkCode(text); if (!until) return 'bad'; if (until < today()) return 'old';
  const p = read(); if (p.code && await checkCode(p.code) > until) return 'ok'; // never swap a longer plan for a shorter one
  write({ ...p, code: String(text).trim().replace(/^.*unlock=/s, '') }); return 'ok';
}
export const installApp = () => { navigator.serviceWorker?.register('sw.js').catch(() => {}); };
