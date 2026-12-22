import { PRICE } from './config.js';
import { installApp } from './plan.js';
import { support } from './view.js';
document.querySelectorAll('[data-price]').forEach(x => { x.textContent = PRICE; }); support(); installApp();
