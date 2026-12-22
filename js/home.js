import { CUR, money } from './core.js';
import { clock, support } from './view.js';
import { GOOGLE_CLIENT_ID, PAY_LINK, PRICE } from './config.js';
import { installApp } from './plan.js';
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

document.querySelectorAll('[data-price]').forEach(x => { x.textContent = PRICE; });
if (PAY_LINK) document.querySelectorAll('[data-buy]').forEach(x => { x.href = PAY_LINK; x.hidden = false; });
if (GOOGLE_CLIENT_ID) { document.querySelectorAll('[data-google]').forEach(x => { x.hidden = false; }); document.querySelectorAll('[data-nogoogle]').forEach(x => { x.hidden = true; }); }
support(); installApp();
