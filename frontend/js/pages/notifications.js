import { apiRequest } from '../api.js';
import { icon } from '../icons.js';
import { requireAuth } from '../auth.js';
import { renderAppShell, updateUnreadBadges } from '../layout.js';
import {
  escapeHtml,
  renderAvatar,
  timeAgo,
  renderEmptyState,
  showToast
} from '../utils.js';

let currentUser = null;
let currentFilter = 'all';
let currentPage = 1;
let hasMore = false;

const listEl = document.getElementById('notifications-list');
const loadMoreWrap = document.getElementById('notifications-load-more-wrap');
const loadMoreBtn = document.getElementById('notifications-load-more');
const subtitleEl = document.getElementById('notifications-subtitle');

function describeNotification(n) {
  const senderName = escapeHtml((n.sender && n.sender.name) || 'Someone');
  if (n.type === 'follow') {
    return `<strong>${senderName}</strong> started following you.`;
  }
  if (n.type === 'like') {
    return `<strong>${senderName}</strong> liked your post.`;
  }
  if (n.type === 'comment') {
    return `<strong>${senderName}</strong> commented on your post.`;
  }
  return `<strong>${senderName}</strong> interacted with you.`;
}

function renderNotificationItem(n) {
  const sender = n.sender || {};
  const profileUrl = `/profile.html?username=${encodeURIComponent(sender.username || '')}`;
  const item = document.createElement('div');
  item.className = `card notification-item ${n.isRead ? '' : 'unread'}`;
  item.dataset.id = n._id;

  const typeIcon = n.type === 'like' ? 'heart' : n.type === 'comment' ? 'messageCircle' : 'users';

  item.innerHTML = `
    <a href="${profileUrl}">${renderAvatar(sender)}</a>
    <div class="notification-body">
      <div class="notification-text">
        <span style="color:var(--accent);margin-right:4px;">${icon(typeIcon, 'icon icon-sm')}</span>
        ${describeNotification(n)}
      </div>
      ${
        n.post && n.post.content
          ? `<div class="notification-snippet">${escapeHtml(n.post.content)}</div>`
          : ''
      }
      <div class="notification-time">${escapeHtml(timeAgo(n.createdAt))}</div>
    </div>
    ${
      n.isRead
        ? '<span style="font-size:0.78rem;color:var(--text-muted);">Read</span>'
        : `<button type="button" class="btn btn-outline btn-sm" data-mark-read>Mark read</button>`
    }
  `;

  const markBtn = item.querySelector('[data-mark-read]');
  if (markBtn) {
    markBtn.addEventListener('click', async () => {
      markBtn.disabled = true;
      try {
        const res = await apiRequest(`/notifications/${n._id}/read`, { method: 'PATCH' });
        item.classList.remove('unread');
        markBtn.replaceWith(
          Object.assign(document.createElement('span'), {
            textContent: 'Read',
            style: 'font-size:0.78rem;color:var(--text-muted);'
          })
        );
        updateUnreadBadges(res.unreadCount);
        subtitleEl.textContent =
          res.unreadCount > 0
            ? `${res.unreadCount} unread notification${res.unreadCount === 1 ? '' : 's'}`
            : 'All caught up!';
      } catch (err) {
        showToast(err.message, 'error');
        markBtn.disabled = false;
      }
    });
  }

  return item;
}

async function loadNotifications(page = 1, append = false) {
  if (!append) {
    listEl.innerHTML = '<div class="card" style="padding:20px;color:var(--text-muted);">Loading notifications...</div>';
    loadMoreWrap.classList.add('hidden');
  } else {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'Loading...';
  }

  try {
    const unreadParam = currentFilter === 'unread' ? '&unreadOnly=true' : '';
    const res = await apiRequest(`/notifications?page=${page}&limit=20${unreadParam}`);

    updateUnreadBadges(res.unreadCount);
    subtitleEl.textContent =
      res.unreadCount > 0
        ? `${res.unreadCount} unread notification${res.unreadCount === 1 ? '' : 's'}`
        : 'All caught up!';

    if (!append) {
      listEl.innerHTML = '';
    }

    const items = res.notifications || [];
    if (items.length === 0 && !append) {
      listEl.innerHTML = renderEmptyState({
        iconName: 'bell',
        title: currentFilter === 'unread' ? 'No unread notifications' : 'No notifications yet',
        description:
          'When people follow you, like your posts, or leave comments, you will see updates here.'
      });
      hasMore = false;
    } else {
      for (const n of items) {
        listEl.appendChild(renderNotificationItem(n));
      }
      currentPage = res.pagination.page;
      hasMore = Boolean(res.pagination.hasMore);
    }

    loadMoreWrap.classList.toggle('hidden', !hasMore);
  } catch (err) {
    listEl.innerHTML = renderEmptyState({
      iconName: 'x',
      title: 'Failed to load notifications',
      description: err.message
    });
  } finally {
    loadMoreBtn.disabled = false;
    loadMoreBtn.textContent = 'Load More';
  }
}

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  renderAppShell({ currentUser, activeNav: 'notifications' });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      loadNotifications(1, false);
    });
  });

  document.getElementById('mark-all-read-btn').addEventListener('click', async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      updateUnreadBadges(0);
      showToast('All notifications marked as read.', 'success');
      await loadNotifications(1, false);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  loadMoreBtn.addEventListener('click', () => loadNotifications(currentPage + 1, true));
  await loadNotifications(1, false);
}

init();
