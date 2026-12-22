import { CUR, money } from './core.js';
import { clock } from './view.js';
const $ = id => document.getElementById(id), R = { INR: [100, 5000, 50, 500], USD: [10, 300, 5, 50] };
let cur = /Asia\/(Calcutta|Kolkata)/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'INR' : 'USD';
function update() {
  const people = +$('people').value, hours = +$('hours').value, rate = +$('rate').value;
  $('peopleOut').textContent = people; $('hoursOut').textContent = hours; $('rateOut').textContent = money(rate, cur);
  $('total').textContent = money(people * hours * rate * 50, cur); $('saved').textContent = money(people * hours * rate * 50 / 3, cur);
}
function setCur(c) { cur = c; const [a, b, s, v] = R[c]; Object.assign($('rate'), { min: a, max: b, step: s, value: v }); document.querySelectorAll('[data-cur]').forEach(x => x.setAttribute('aria-pressed', x.dataset.cur === c)); update(); }
['people', 'hours', 'rate'].forEach(i => $(i).addEventListener('input', update)); document.querySelectorAll('[data-cur]').forEach(x => x.addEventListener('click', () => setCur(x.dataset.cur)));
document.querySelectorAll('[data-clock]').forEach(x => { x.innerHTML = clock(x.dataset.clock); }); setCur(cur);

// Sign-ups go to the "TempoAI Waitlist" Google Form. See them in Google Forms, under Responses.
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSci-C-fSbxIN6CRpeDjjjwSKgDo5EW6Py_mNp24ZrtnRzDJ8w/formResponse', FIELDS = { name: 'entry.1104327554', contact: 'entry.1618643815', poll: 'entry.1802935355' };
$('waitlistForm').addEventListener('submit', async e => {
  e.preventDefault(); const fd = new FormData(e.target), btn = $('wlSubmit'), err = $('wlError'), c = String(fd.get('contact')).trim(), digits = c.replace(/\D/g, ''); err.textContent = '';
  if (fd.get('_honey')) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) && !(/^\+?[\d\s().-]+$/.test(c) && digits.length >= 10 && digits.length <= 15)) { err.textContent = 'Please check your email or phone number.'; return $('wlContact').focus(); }
  btn.disabled = true; btn.textContent = 'Sending…';
  try { // Google doesn't let other sites read its reply, so all we know is that the request went out.
    await fetch(FORM, { method: 'POST', mode: 'no-cors', body: new URLSearchParams(Object.entries(FIELDS).map(([k, id]) => [id, String(fd.get(k)).trim()])) }); e.target.hidden = true; $('waitlistSuccess').hidden = false;
  } catch { err.textContent = "That didn't send. Check your internet and try again."; } finally { btn.disabled = false; btn.textContent = 'Keep me posted'; }
});
