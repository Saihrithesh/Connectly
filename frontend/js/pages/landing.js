import { icon } from '../icons.js';
import { redirectIfAuthenticated } from '../auth.js';

document.getElementById('brand-icon').innerHTML = icon('sparkles');
const badge = document.getElementById('hero-badge');
badge.innerHTML = `${icon('sparkles', 'icon icon-sm')} <span>Modern Social Networking</span>`;

document.querySelector('[data-feature-icon="feed"]').innerHTML = icon('home');
document.querySelector('[data-feature-icon="explore"]').innerHTML = icon('compass');
document.querySelector('[data-feature-icon="security"]').innerHTML = icon('shield');

redirectIfAuthenticated();
