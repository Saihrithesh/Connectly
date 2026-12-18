import { apiRequest } from '../api.js';
import { icon } from '../icons.js';
import { getCurrentUser, setCachedUser } from '../auth.js';
import { renderAppShell, openPostModal } from '../layout.js';
import { createPostCard } from '../postCard.js';
import {
  escapeHtml,
  renderAvatar,
  renderFeedSkeleton,
  renderEmptyState,
  showToast
} from '../utils.js';

let currentUser = null;
let targetUsername = '';
let profileData = null;
let currentPage = 1;
let hasMore = false;

const headerContainer = document.getElementById('profile-header-container');
const postsContainer = document.getElementById('profile-posts-container');
const loadMoreWrap = document.getElementById('profile-load-more-wrap');
const loadMoreBtn = document.getElementById('profile-load-more');

function openEditProfileModal(profile) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="modal-title">Edit Profile</h3>
        <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <form id="edit-profile-modal-form">
        <div class="form-group">
          <label class="form-label" for="ep-name">Full Name</label>
          <input class="form-input" id="ep-name" name="name" type="text" value="${escapeHtml(profile.name)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="ep-username">Username</label>
          <input class="form-input" id="ep-username" name="username" type="text" value="${escapeHtml(profile.username)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="ep-bio">Bio</label>
          <textarea class="form-textarea" id="ep-bio" name="bio" maxlength="200">${escapeHtml(profile.bio || '')}</textarea>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="form-group">
            <label class="form-label" for="ep-location">Location</label>
            <input class="form-input" id="ep-location" name="location" type="text" value="${escapeHtml(profile.location || '')}" maxlength="80" />
          </div>
          <div class="form-group">
            <label class="form-label" for="ep-website">Website</label>
            <input class="form-input" id="ep-website" name="website" type="url" value="${escapeHtml(profile.website || '')}" placeholder="https://..." />
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="form-group">
            <label class="form-label" for="ep-avatar">Profile Picture</label>
            <input class="form-input" id="ep-avatar" name="profilePicture" type="file" accept="image/*" />
          </div>
          <div class="form-group">
            <label class="form-label" for="ep-cover">Cover Image</label>
            <input class="form-input" id="ep-cover" name="coverImage" type="file" accept="image/*" />
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-cancel>Cancel</button>
          <button type="submit" class="btn btn-primary" data-save-btn>Save Changes</button>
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

  const form = backdrop.querySelector('#edit-profile-modal-form');
  const saveBtn = backdrop.querySelector('[data-save-btn]');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('name', form.name.value.trim());
    fd.append('username', form.username.value.trim());
    fd.append('bio', form.bio.value.trim());
    fd.append('location', form.location.value.trim());
    fd.append('website', form.website.value.trim());

    const avatarFile = form.profilePicture.files[0];
    const coverFile = form.coverImage.files[0];
    if (avatarFile) fd.append('profilePicture', avatarFile);
    if (coverFile) fd.append('coverImage', coverFile);

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const res = await apiRequest('/users/profile', { method: 'PUT', body: fd });
      setCachedUser(res.user);
      currentUser = res.user;
      targetUsername = res.user.username;
      const url = new URL(window.location.href);
      url.searchParams.set('username', targetUsername);
      window.history.replaceState({}, '', url);
      showToast('Profile updated!', 'success');
      close();
      await loadProfile(1, false);
    } catch (err) {
      showToast(err.message, 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Changes';
    }
  });

  document.body.appendChild(backdrop);
}

async function openFollowListModal(userId, type) {
  const title = type === 'followers' ? 'Followers' : 'Following';
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="modal-title">${title}</h3>
        <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <div data-list-body style="display:flex;flex-direction:column;gap:12px;">
        <p style="margin:0;color:var(--text-muted);font-size:0.9rem;">Loading ${title.toLowerCase()}...</p>
      </div>
    </div>
  `;

  const close = () => backdrop.remove();
  backdrop.querySelector('[data-close]').addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  document.body.appendChild(backdrop);

  const bodyEl = backdrop.querySelector('[data-list-body]');
  try {
    const res = await apiRequest(`/users/${userId}/${type}?limit=50`);
    const users = res.users || [];
    if (users.length === 0) {
      bodyEl.innerHTML = `<p style="margin:0;color:var(--text-muted);font-size:0.92rem;">No ${title.toLowerCase()} yet.</p>`;
      return;
    }

    bodyEl.innerHTML = '';
    for (const u of users) {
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
        ${
          u.isSelf
            ? '<span class="btn btn-secondary btn-sm">You</span>'
            : `<button type="button" class="btn ${u.isFollowing ? 'btn-secondary' : 'btn-outline'} btn-sm" data-follow-btn>${
                u.isFollowing ? 'Following' : 'Follow'
              }</button>`
        }
      `;

      const fBtn = row.querySelector('[data-follow-btn]');
      if (fBtn) {
        let following = Boolean(u.isFollowing);
        fBtn.addEventListener('click', async () => {
          if (!currentUser) {
            window.location.href = '/login.html';
            return;
          }
          fBtn.disabled = true;
          try {
            await apiRequest(`/users/${u._id}/follow`, {
              method: following ? 'DELETE' : 'POST'
            });
            following = !following;
            fBtn.textContent = following ? 'Following' : 'Follow';
            fBtn.className = `btn ${following ? 'btn-secondary' : 'btn-outline'} btn-sm`;
          } catch (err) {
            showToast(err.message, 'error');
          } finally {
            fBtn.disabled = false;
          }
        });
      }
      bodyEl.appendChild(row);
    }
  } catch (err) {
    bodyEl.innerHTML = `<p style="margin:0;color:var(--danger);">${escapeHtml(err.message)}</p>`;
  }
}

function renderProfileHeader(profile) {
  const joinedDate = new Date(profile.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric'
  });

  headerContainer.innerHTML = `
    <article class="card profile-card">
      <div class="profile-cover">
        ${profile.coverImage ? `<img src="${escapeHtml(profile.coverImage)}" alt="Cover image" />` : ''}
      </div>
      <div class="profile-body">
        <div class="profile-top-row">
          ${renderAvatar(profile, 'avatar-xl')}
          <div>
            ${
              profile.isOwnProfile
                ? `<button type="button" class="btn btn-secondary" id="edit-profile-btn">${icon('edit', 'icon icon-sm')} Edit Profile</button>`
                : `<button type="button" class="btn ${profile.isFollowing ? 'btn-secondary' : 'btn-primary'}" id="profile-follow-btn">${
                    profile.isFollowing ? 'Following' : 'Follow'
                  }</button>`
            }
          </div>
        </div>

        <h1 class="profile-name">${escapeHtml(profile.name)}</h1>
        <div class="profile-username">@${escapeHtml(profile.username)}</div>
        ${profile.bio ? `<p class="profile-bio">${escapeHtml(profile.bio)}</p>` : ''}

        <div class="profile-details">
          ${
            profile.location
              ? `<span class="profile-detail-item">${icon('mapPin', 'icon icon-sm')} ${escapeHtml(profile.location)}</span>`
              : ''
          }
          ${
            profile.website
              ? `<span class="profile-detail-item">${icon('link', 'icon icon-sm')} <a href="${escapeHtml(
                  profile.website
                )}" target="_blank" rel="noopener noreferrer">${escapeHtml(profile.website)}</a></span>`
              : ''
          }
          <span class="profile-detail-item">${icon('calendar', 'icon icon-sm')} Joined ${escapeHtml(joinedDate)}</span>
        </div>

        <div class="profile-stats">
          <span class="stat-btn" style="cursor:default;"><strong id="stat-posts">${profile.postsCount}</strong> Posts</span>
          <button type="button" class="stat-btn" id="open-followers-btn">
            <strong id="stat-followers">${profile.followersCount}</strong> Followers
          </button>
          <button type="button" class="stat-btn" id="open-following-btn">
            <strong id="stat-following">${profile.followingCount}</strong> Following
          </button>
        </div>
      </div>
    </article>
  `;

  document.getElementById('open-followers-btn').addEventListener('click', () => {
    openFollowListModal(profile._id, 'followers');
  });

  document.getElementById('open-following-btn').addEventListener('click', () => {
    openFollowListModal(profile._id, 'following');
  });

  const editBtn = document.getElementById('edit-profile-btn');
  if (editBtn) {
    editBtn.addEventListener('click', () => openEditProfileModal(profile));
  }

  const followBtn = document.getElementById('profile-follow-btn');
  if (followBtn) {
    followBtn.addEventListener('click', async () => {
      if (!currentUser) {
        window.location.href = '/login.html';
        return;
      }
      followBtn.disabled = true;
      try {
        const res = await apiRequest(`/users/${profile._id}/follow`, {
          method: profile.isFollowing ? 'DELETE' : 'POST'
        });
        profile.isFollowing = res.isFollowing;
        profile.followersCount = res.followersCount;
        followBtn.textContent = res.isFollowing ? 'Following' : 'Follow';
        followBtn.className = `btn ${res.isFollowing ? 'btn-secondary' : 'btn-primary'}`;
        document.getElementById('stat-followers').textContent = String(res.followersCount);
        showToast(
          res.isFollowing ? `Following @${profile.username}` : `Unfollowed @${profile.username}`,
          'success'
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        followBtn.disabled = false;
      }
    });
  }
}

function attachPostCard(post, prepend = false) {
  const emptyState = postsContainer.querySelector('.empty-state');
  if (emptyState) emptyState.remove();

  const card = createPostCard(post, currentUser, {
    onEdit: (targetPost, existingCard) => {
      openPostModal({
        mode: 'edit',
        post: targetPost,
        onSaved: (updated) => {
          existingCard.replaceWith(attachPostCard(updated, false));
        }
      });
    },
    onDeleted: () => {
      const countEl = document.getElementById('stat-posts');
      if (countEl) {
        const nextVal = Math.max(0, (parseInt(countEl.textContent, 10) || 1) - 1);
        countEl.textContent = String(nextVal);
      }
      if (postsContainer.children.length === 0) {
        postsContainer.innerHTML = renderEmptyState({
          iconName: 'sparkles',
          title: 'No posts yet',
          description: profileData && profileData.isOwnProfile
            ? 'Share your first update with the Connectly community!'
            : 'This user has not published any posts yet.'
        });
      }
    }
  });

  if (prepend) {
    postsContainer.prepend(card);
  } else {
    postsContainer.appendChild(card);
  }
  return card;
}

async function loadProfile(page = 1, append = false) {
  if (!append) {
    postsContainer.innerHTML = renderFeedSkeleton(2);
    loadMoreWrap.classList.add('hidden');
  } else {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'Loading...';
  }

  try {
    const res = await apiRequest(`/users/${encodeURIComponent(targetUsername)}?page=${page}&limit=8`);
    profileData = res.profile;
    document.title = `${profileData.name} (@${profileData.username}) — Connectly`;

    if (!append) {
      renderProfileHeader(profileData);
      postsContainer.innerHTML = '';
    }

    if (!res.posts || res.posts.length === 0) {
      if (!append) {
        postsContainer.innerHTML = renderEmptyState({
          iconName: 'sparkles',
          title: 'No posts yet',
          description: profileData.isOwnProfile
            ? 'You have not shared any posts yet.'
            : `@${profileData.username} has not posted anything yet.`
        });
      }
      hasMore = false;
    } else {
      for (const post of res.posts) {
        attachPostCard(post, false);
      }
      currentPage = res.pagination.page;
      hasMore = Boolean(res.pagination.hasMore);
    }

    loadMoreWrap.classList.toggle('hidden', !hasMore);
  } catch (err) {
    headerContainer.innerHTML = renderEmptyState({
      iconName: 'user',
      title: 'Profile not found',
      description: err.message,
      actionHtml: '<a href="/explore.html" class="btn btn-primary btn-sm">Explore Users</a>'
    });
    postsContainer.innerHTML = '';
  } finally {
    loadMoreBtn.disabled = false;
    loadMoreBtn.textContent = 'Load More Posts';
  }
}

async function init() {
  currentUser = await getCurrentUser(true);
  const urlParams = new URLSearchParams(window.location.search);
  targetUsername = (urlParams.get('username') || '').trim().toLowerCase();

  if (!targetUsername) {
    if (currentUser) {
      targetUsername = currentUser.username;
    } else {
      window.location.href = '/login.html';
      return;
    }
  }

  renderAppShell({
    currentUser,
    activeNav: currentUser && targetUsername === currentUser.username ? 'profile' : '',
    onPostCreated: (newPost) => {
      if (profileData && profileData.isOwnProfile) {
        attachPostCard(newPost, true);
        const countEl = document.getElementById('stat-posts');
        if (countEl) {
          countEl.textContent = String((parseInt(countEl.textContent, 10) || 0) + 1);
        }
      }
    }
  });

  loadMoreBtn.addEventListener('click', () => loadProfile(currentPage + 1, true));
  await loadProfile(1, false);
}

init();
