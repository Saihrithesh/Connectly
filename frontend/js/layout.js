import { apiRequest } from './api.js';
import { icon } from './icons.js';
import { logoutUser } from './auth.js';
import { escapeHtml, renderAvatar, showToast } from './utils.js';

export function openPostModal({ mode = 'create', post = null, onSaved = null } = {}) {
  const isEdit = mode === 'edit' && post;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  let removeExistingImage = false;
  let selectedFile = null;

  backdrop.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="modal-title">${isEdit ? 'Edit Post' : 'Create Post'}</h3>
        <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <form data-modal-post-form>
        <div class="form-group">
          <textarea class="form-textarea" name="content" rows="4" maxlength="1000" placeholder="What's on your mind? Add #hashtags to join topics...">${
            isEdit ? escapeHtml(post.content || '') : ''
          }</textarea>
          <span class="form-hint">Up to 1000 characters. Use #tags to categorize your post.</span>
        </div>

        <div class="composer-preview ${isEdit && post.image ? '' : 'hidden'}" data-modal-preview>
          <img src="${isEdit && post.image ? escapeHtml(post.image) : ''}" alt="Preview" data-modal-preview-img />
          <button type="button" class="composer-preview-remove" data-remove-img aria-label="Remove image">${icon('x', 'icon icon-sm')}</button>
        </div>

        <div class="composer-actions" style="margin-top:16px;">
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            ${icon('image', 'icon icon-sm')}
            <span>${isEdit ? 'Change Image' : 'Add Image'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" data-modal-file />
          </label>
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
            <button type="submit" class="btn btn-primary" data-submit-btn>${isEdit ? 'Save Changes' : 'Publish Post'}</button>
          </div>
        </div>
      </form>
    </div>
  `;

  const close = () => backdrop.remove();
  backdrop.querySelector('[data-close]').addEventListener('click', close);
  backdrop.querySelector('[data-cancel]').addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const fileInput = backdrop.querySelector('[data-modal-file]');
  const previewWrap = backdrop.querySelector('[data-modal-preview]');
  const previewImg = backdrop.querySelector('[data-modal-preview-img]');
  const removeBtn = backdrop.querySelector('[data-remove-img]');

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be smaller than 5 MB.', 'error');
      fileInput.value = '';
      return;
    }
    selectedFile = file;
    removeExistingImage = false;
    previewImg.src = URL.createObjectURL(file);
    previewWrap.classList.remove('hidden');
  });

  removeBtn.addEventListener('click', () => {
    selectedFile = null;
    fileInput.value = '';
    removeExistingImage = true;
    previewImg.src = '';
    previewWrap.classList.add('hidden');
  });

  const form = backdrop.querySelector('[data-modal-post-form]');
  const submitBtn = backdrop.querySelector('[data-submit-btn]');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = form.content.value.trim();
    if (!content && !selectedFile && !(isEdit && post.image && !removeExistingImage)) {
      showToast('Please enter some text or attach an image.', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('content', content);
    if (selectedFile) {
      fd.append('image', selectedFile);
    } else if (isEdit && removeExistingImage) {
      fd.append('removeImage', 'true');
    }

    submitBtn.disabled = true;
    submitBtn.textContent = isEdit ? 'Saving...' : 'Publishing...';

    try {
      const res = isEdit
        ? await apiRequest(`/posts/${post._id}`, { method: 'PUT', body: fd })
        : await apiRequest('/posts', { method: 'POST', body: fd });

      showToast(isEdit ? 'Post updated.' : 'Post published!', 'success');
      close();
      if (onSaved) onSaved(res.post);
    } catch (err) {
      showToast(err.message, 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit ? 'Save Changes' : 'Publish Post';
    }
  });

  document.body.appendChild(backdrop);
}

export function renderAppShell({ currentUser, activeNav = 'feed', onPostCreated = null }) {
  const unreadCount = (currentUser && currentUser.unreadNotifications) || 0;
  const profileHref = currentUser
    ? `/profile.html?username=${encodeURIComponent(currentUser.username)}`
    : '/login.html';

  const navItems = [
    { key: 'feed', label: 'Home', href: '/feed.html', iconName: 'home' },
    { key: 'explore', label: 'Explore', href: '/explore.html', iconName: 'compass' },
    {
      key: 'notifications',
      label: 'Notifications',
      href: '/notifications.html',
      iconName: 'bell',
      badge: unreadCount
    },
    { key: 'profile', label: 'Profile', href: profileHref, iconName: 'user' },
    { key: 'settings', label: 'Settings', href: '/settings.html', iconName: 'settings' }
  ];

  // Mobile Top Bar
  const topbar = document.createElement('header');
  topbar.className = 'mobile-topbar';
  topbar.innerHTML = `
    <a href="/feed.html" class="brand-logo" style="font-size:1.15rem;">
      <span class="brand-mark" style="width:32px;height:32px;">${icon('sparkles', 'icon icon-sm')}</span>
      <span>Connectly</span>
    </a>
    <div style="display:flex;align-items:center;gap:6px;">
      <a href="/explore.html" class="icon-btn" aria-label="Search">${icon('search')}</a>
      <button type="button" class="icon-btn" data-mobile-menu-btn aria-label="Menu">${icon('menu')}</button>
    </div>
  `;

  const drawerBackdrop = document.createElement('div');
  drawerBackdrop.className = 'mobile-drawer-backdrop';

  // Left Sidebar
  const leftSidebar = document.getElementById('left-sidebar');
  if (leftSidebar) {
    leftSidebar.innerHTML = `
      <div class="sidebar-brand">
        <a href="/feed.html" class="brand-logo">
          <span class="brand-mark">${icon('sparkles')}</span>
          <span>Connectly</span>
        </a>
      </div>

      <nav class="nav-menu" aria-label="Primary navigation">
        ${navItems
          .map(
            (item) => `
          <a href="${item.href}" class="nav-link ${activeNav === item.key ? 'active' : ''}">
            ${icon(item.iconName)}
            <span>${item.label}</span>
            ${
              item.badge && item.badge > 0
                ? `<span class="nav-badge" data-unread-badge>${item.badge > 99 ? '99+' : item.badge}</span>`
                : `<span class="nav-badge hidden" data-unread-badge>0</span>`
            }
          </a>
        `
          )
          .join('')}
      </nav>

      <button type="button" class="btn btn-primary btn-block" data-open-create-post>
        ${icon('plus', 'icon icon-sm')}
        <span>Create Post</span>
      </button>

      ${
        currentUser
          ? `<div class="sidebar-footer">
               <a href="${profileHref}" class="sidebar-user-chip">
                 ${renderAvatar(currentUser, 'avatar-sm')}
                 <div class="sidebar-user-meta">
                   <div class="sidebar-user-name">${escapeHtml(currentUser.name)}</div>
                   <div class="sidebar-user-handle">@${escapeHtml(currentUser.username)}</div>
                 </div>
               </a>
               <button type="button" class="nav-link" data-logout-btn style="color:var(--danger);">
                 ${icon('logout')}
                 <span>Logout</span>
               </button>
             </div>`
          : `<div class="sidebar-footer">
               <a href="/login.html" class="btn btn-primary btn-block">Log In</a>
               <a href="/register.html" class="btn btn-secondary btn-block">Sign Up</a>
             </div>`
      }
    `;

    const createBtn = leftSidebar.querySelector('[data-open-create-post]');
    createBtn.addEventListener('click', () => {
      if (!currentUser) {
        window.location.href = '/login.html';
        return;
      }
      leftSidebar.classList.remove('mobile-open');
      drawerBackdrop.classList.remove('open');
      openPostModal({
        mode: 'create',
        onSaved: (newPost) => {
          if (onPostCreated) {
            onPostCreated(newPost);
          } else if (window.location.pathname !== '/feed.html') {
            window.location.href = '/feed.html';
          }
        }
      });
    });

    const logoutBtn = leftSidebar.querySelector('[data-logout-btn]');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', logoutUser);
    }
  }

  // Mobile Bottom Nav
  const bottomNav = document.createElement('nav');
  bottomNav.className = 'mobile-bottom-nav';
  bottomNav.setAttribute('aria-label', 'Mobile navigation');
  bottomNav.innerHTML = `
    <a href="/feed.html" class="mobile-nav-item ${activeNav === 'feed' ? 'active' : ''}">
      ${icon('home')}
      <span>Home</span>
    </a>
    <a href="/explore.html" class="mobile-nav-item ${activeNav === 'explore' ? 'active' : ''}">
      ${icon('compass')}
      <span>Explore</span>
    </a>
    <button type="button" class="mobile-nav-item mobile-nav-create" data-mobile-create aria-label="Create Post">
      ${icon('plus')}
    </button>
    <a href="/notifications.html" class="mobile-nav-item ${activeNav === 'notifications' ? 'active' : ''}">
      ${icon('bell')}
      <span>Alerts</span>
      ${
        unreadCount > 0
          ? `<span class="mobile-badge" data-unread-badge>${unreadCount > 99 ? '99+' : unreadCount}</span>`
          : `<span class="mobile-badge hidden" data-unread-badge>0</span>`
      }
    </a>
    <a href="${profileHref}" class="mobile-nav-item ${activeNav === 'profile' ? 'active' : ''}">
      ${icon('user')}
      <span>Profile</span>
    </a>
  `;

  document.body.prepend(drawerBackdrop);
  document.body.prepend(topbar);
  document.body.appendChild(bottomNav);

  const toggleMenu = () => {
    if (!leftSidebar) return;
    leftSidebar.classList.toggle('mobile-open');
    drawerBackdrop.classList.toggle('open');
  };

  topbar.querySelector('[data-mobile-menu-btn]').addEventListener('click', toggleMenu);
  drawerBackdrop.addEventListener('click', toggleMenu);

  bottomNav.querySelector('[data-mobile-create]').addEventListener('click', () => {
    if (!currentUser) {
      window.location.href = '/login.html';
      return;
    }
    openPostModal({
      mode: 'create',
      onSaved: (newPost) => {
        if (onPostCreated) {
          onPostCreated(newPost);
        } else if (window.location.pathname !== '/feed.html') {
          window.location.href = '/feed.html';
        }
      }
    });
  });

  // Load Right Sidebar widgets
  loadRightSidebar(currentUser);
}

export function updateUnreadBadges(count) {
  const badges = document.querySelectorAll('[data-unread-badge]');
  badges.forEach((el) => {
    if (count > 0) {
      el.textContent = count > 99 ? '99+' : String(count);
      el.classList.remove('hidden');
    } else {
      el.textContent = '0';
      el.classList.add('hidden');
    }
  });
}

export async function loadRightSidebar(currentUser) {
  const rightSidebar = document.getElementById('right-sidebar');
  if (!rightSidebar) return;

  rightSidebar.innerHTML = `
    <div class="widget-card" id="widget-suggestions">
      <h3 class="widget-title">Suggested Users</h3>
      <div class="suggestion-list" id="suggested-users-list">
        <p style="font-size:0.86rem;color:var(--text-muted);margin:0;">Loading suggestions...</p>
      </div>
    </div>
    <div class="widget-card" id="widget-hashtags">
      <h3 class="widget-title">Trending Hashtags</h3>
      <div class="trending-list" id="trending-hashtags-list">
        <p style="font-size:0.86rem;color:var(--text-muted);margin:0;">Loading trends...</p>
      </div>
    </div>
    <div class="widget-card" id="widget-popular">
      <h3 class="widget-title">Popular Content</h3>
      <div class="popular-list" id="popular-posts-list">
        <p style="font-size:0.86rem;color:var(--text-muted);margin:0;">Loading popular posts...</p>
      </div>
    </div>
  `;

  try {
    const [suggestionsRes, trendsRes, popularRes] = await Promise.all([
      apiRequest('/users/suggestions?limit=4'),
      apiRequest('/posts/trending-hashtags?limit=6'),
      apiRequest('/posts/explore?sort=popular&limit=3')
    ]);

    const suggEl = document.getElementById('suggested-users-list');
    if (suggEl) {
      if (!suggestionsRes.users || suggestionsRes.users.length === 0) {
        suggEl.innerHTML = '<p style="font-size:0.86rem;color:var(--text-muted);margin:0;">No new suggestions right now.</p>';
      } else {
        suggEl.innerHTML = '';
        for (const u of suggestionsRes.users) {
          const row = document.createElement('div');
          row.className = 'suggestion-item';
          const pUrl = `/profile.html?username=${encodeURIComponent(u.username)}`;
          row.innerHTML = `
            <a href="${pUrl}" class="suggestion-user">
              ${renderAvatar(u, 'avatar-sm')}
              <div class="suggestion-meta">
                <div class="suggestion-name">${escapeHtml(u.name)}</div>
                <div class="suggestion-handle">@${escapeHtml(u.username)}</div>
              </div>
            </a>
            <button type="button" class="btn btn-outline btn-sm" data-follow-btn="${escapeHtml(u._id)}">Follow</button>
          `;
          const btn = row.querySelector('[data-follow-btn]');
          btn.addEventListener('click', async () => {
            if (!currentUser) {
              window.location.href = '/login.html';
              return;
            }
            const isFollowing = btn.dataset.following === 'true';
            btn.disabled = true;
            try {
              await apiRequest(`/users/${u._id}/follow`, {
                method: isFollowing ? 'DELETE' : 'POST'
              });
              const nextState = !isFollowing;
              btn.dataset.following = String(nextState);
              btn.textContent = nextState ? 'Following' : 'Follow';
              btn.className = nextState ? 'btn btn-secondary btn-sm' : 'btn btn-outline btn-sm';
              showToast(nextState ? `Following @${u.username}` : `Unfollowed @${u.username}`, 'success');
            } catch (err) {
              showToast(err.message, 'error');
            } finally {
              btn.disabled = false;
            }
          });
          suggEl.appendChild(row);
        }
      }
    }

    const trendsEl = document.getElementById('trending-hashtags-list');
    if (trendsEl) {
      if (!trendsRes.hashtags || trendsRes.hashtags.length === 0) {
        trendsEl.innerHTML = '<p style="font-size:0.86rem;color:var(--text-muted);margin:0;">No trending hashtags yet.</p>';
      } else {
        trendsEl.innerHTML = trendsRes.hashtags
          .map(
            (t) => `
          <a href="/explore.html?hashtag=${encodeURIComponent(t.tag)}" class="hashtag-pill">
            <span class="hashtag-name">#${escapeHtml(t.tag)}</span>
            <span class="hashtag-count">${t.count} ${t.count === 1 ? 'post' : 'posts'}</span>
          </a>
        `
          )
          .join('');
      }
    }

    const popEl = document.getElementById('popular-posts-list');
    if (popEl) {
      if (!popularRes.posts || popularRes.posts.length === 0) {
        popEl.innerHTML = '<p style="font-size:0.86rem;color:var(--text-muted);margin:0;">No popular posts yet.</p>';
      } else {
        popEl.innerHTML = popularRes.posts
          .map(
            (p) => `
          <a href="/profile.html?username=${encodeURIComponent((p.user && p.user.username) || '')}" class="popular-item">
            <div class="popular-snippet">${escapeHtml(p.content || 'Photo post')}</div>
            <div class="popular-meta">
              <span>@${escapeHtml((p.user && p.user.username) || 'user')}</span>
              <span>${p.likeCount || 0} likes · ${p.commentCount || 0} comments</span>
            </div>
          </a>
        `
          )
          .join('');
      }
    }
  } catch {
    // Non-critical sidebar error
  }
}
