import { apiRequest } from '../api.js';
import { icon } from '../icons.js';
import { redirectIfAuthenticated } from '../auth.js';

document.getElementById('brand-icon').innerHTML = icon('sparkles');

const passwordInput = document.getElementById('password');
const toggleBtn = document.getElementById('toggle-password');
toggleBtn.innerHTML = icon('eye', 'icon icon-sm');

toggleBtn.addEventListener('click', () => {
  const isPwd = passwordInput.type === 'password';
  passwordInput.type = isPwd ? 'text' : 'password';
  toggleBtn.innerHTML = icon(isPwd ? 'eyeOff' : 'eye', 'icon icon-sm');
});

document.getElementById('fill-demo-btn').addEventListener('click', () => {
  document.getElementById('identifier').value = 'maya@connectly.dev';
  passwordInput.value = 'Password123';
});

const alertBox = document.getElementById('login-alert');
const form = document.getElementById('login-form');
const submitBtn = document.getElementById('login-submit');

function showError(msg) {
  alertBox.textContent = msg;
  alertBox.classList.remove('hidden');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  alertBox.classList.add('hidden');

  const identifier = form.identifier.value.trim();
  const password = form.password.value;

  if (!identifier || !password) {
    showError('Please enter your email or username and your password.');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Signing in...';

  try {
    await apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier, password }
    });
    window.location.href = '/feed.html';
  } catch (err) {
    showError(err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = 'Log In';
  }
});

redirectIfAuthenticated();
