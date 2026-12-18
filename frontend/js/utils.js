import { icon } from './icons.js';

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function renderAvatar(user, sizeClass = '') {
  const name = (user && user.name) || 'User';
  const pic = user && user.profilePicture;
  if (pic) {
    return `<span class="avatar ${sizeClass}"><img src="${escapeHtml(pic)}" alt="${escapeHtml(name)}" loading="lazy" /></span>`;
  }
  return `<span class="avatar ${sizeClass}" aria-label="${escapeHtml(name)}">${escapeHtml(getInitials(name))}</span>`;
}

export function timeAgo(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 45) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatPostContent(text = '') {
  const escaped = escapeHtml(text);
  return escaped.replace(/#([a-zA-Z0-9_]{1,40})/g, (_match, tag) => {
    const clean = tag.toLowerCase();
    return `<a class="hashtag-link" href="/explore.html?hashtag=${encodeURIComponent(clean)}">#${escapeHtml(tag)}</a>`;
  });
}

export function debounce(fn, delay = 320) {
  let timerId = null;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delay);
  };
}

let toastContainerEl = null;
function ensureToastContainer() {
  if (!toastContainerEl) {
    toastContainerEl = document.createElement('div');
    toastContainerEl.className = 'toast-container';
    toastContainerEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastContainerEl);
  }
  return toastContainerEl;
}

export function showToast(message, type = 'info') {
  const container = ensureToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  const iconName = type === 'error' ? 'x' : type === 'success' ? 'check' : 'sparkles';
  toast.innerHTML = `${icon(iconName, 'icon icon-sm')}<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 200ms ease';
    setTimeout(() => toast.remove(), 200);
  }, 3400);
}

export function confirmAction({
  title = 'Confirm action',
  message = 'Are you sure you want to continue?',
  confirmText = 'Confirm',
  danger = true
} = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">${escapeHtml(title)}</h3>
          <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
        </div>
        <p style="margin:0;color:var(--text-secondary);font-size:0.95rem;">${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-cancel>Cancel</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      backdrop.remove();
      resolve(result);
    };

    backdrop.querySelector('[data-close]').addEventListener('click', () => cleanup(false));
    backdrop.querySelector('[data-cancel]').addEventListener('click', () => cleanup(false));
    backdrop.querySelector('[data-confirm]').addEventListener('click', () => cleanup(true));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) cleanup(false);
    });

    document.body.appendChild(backdrop);
  });
}

export function renderFeedSkeleton(count = 3) {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="card skeleton-card">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
        <div class="skeleton" style="width:44px;height:44px;border-radius:999px;"></div>
        <div style="flex:1;">
          <div class="skeleton" style="width:140px;height:14px;margin-bottom:6px;"></div>
          <div class="skeleton" style="width:90px;height:11px;"></div>
        </div>
      </div>
      <div class="skeleton" style="width:100%;height:14px;margin-bottom:8px;"></div>
      <div class="skeleton" style="width:82%;height:14px;margin-bottom:14px;"></div>
      <div class="skeleton" style="width:100%;height:180px;border-radius:12px;"></div>
    </div>
  `
    )
    .join('');
}

export function renderEmptyState({ iconName = 'sparkles', title, description, actionHtml = '' }) {
  return `
    <div class="card empty-state">
      <div class="empty-icon">${icon(iconName, 'icon icon-lg')}</div>
      <h3 class="empty-title">${escapeHtml(title)}</h3>
      <p class="empty-desc">${escapeHtml(description)}</p>
      ${actionHtml}
    </div>
  `;
}
