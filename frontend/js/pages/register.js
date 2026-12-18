import { apiRequest } from '../api.js';
import { icon } from '../icons.js';
import { redirectIfAuthenticated } from '../auth.js';

document.getElementById('brand-icon').innerHTML = icon('sparkles');

const passwordInput = document.getElementById('password');
const toggleBtn = document.getElementById('toggle-password');
const strengthFill = document.getElementById('strength-fill');
const strengthText = document.getElementById('strength-text');

toggleBtn.innerHTML = icon('eye', 'icon icon-sm');
toggleBtn.addEventListener('click', () => {
  const isPwd = passwordInput.type === 'password';
  passwordInput.type = isPwd ? 'text' : 'password';
  toggleBtn.innerHTML = icon(isPwd ? 'eyeOff' : 'eye', 'icon icon-sm');
});

function evaluateStrength(pwd) {
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[a-z]/.test(pwd)) score += 1;
  if (/[A-Z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd)) score += 1;
  if (/[^a-zA-Z0-9]/.test(pwd)) score += 1;
  return score;
}

passwordInput.addEventListener('input', () => {
  const val = passwordInput.value;
  if (!val) {
    strengthFill.style.width = '0%';
    strengthText.textContent = 'Include uppercase, lowercase, and a number (min 8 chars).';
    return;
  }
  const score = evaluateStrength(val);
  const widths = ['20%', '40%', '60%', '85%', '100%'];
  const colors = ['#ef4444', '#f97316', '#f59e0b', '#10b981', '#059669'];
  const labels = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const idx = Math.max(0, score - 1);
  strengthFill.style.width = widths[idx];
  strengthFill.style.backgroundColor = colors[idx];
  strengthText.textContent = `Password strength: ${labels[idx]}`;
});

const alertBox = document.getElementById('register-alert');
const form = document.getElementById('register-form');
const submitBtn = document.getElementById('register-submit');

function showError(msg) {
  alertBox.textContent = msg;
  alertBox.classList.remove('hidden');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  alertBox.classList.add('hidden');

  const name = form.name.value.trim();
  const username = form.username.value.trim();
  const email = form.email.value.trim();
  const password = form.password.value;
  const confirmPassword = form.confirmPassword.value;

  if (!name || !username || !email || !password || !confirmPassword) {
    showError('Please fill in all fields.');
    return;
  }

  if (password !== confirmPassword) {
    showError('Passwords do not match.');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating account...';

  try {
    await apiRequest('/auth/register', {
      method: 'POST',
      body: { name, username, email, password, confirmPassword }
    });
    window.location.href = '/feed.html';
  } catch (err) {
    showError(err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = 'Create Account';
  }
});

redirectIfAuthenticated();
