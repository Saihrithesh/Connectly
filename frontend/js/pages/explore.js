import { apiRequest } from '../api.js';
import { icon } from '../icons.js';
import { getCurrentUser } from '../auth.js';
import { renderAppShell, openPostModal } from '../layout.js';
import { createPostCard } from '../postCard.js';
import {
  escapeHtml,
  renderAvatar,
  debounce,
  renderFeedSkeleton,
  renderEmptyState,
  showToast
} from '../utils.js';

let currentUser = null;
let activeTab = 'all';
let activeHashtag = '';
let currentQuery = '';
let postsPage = 1;
let hasMorePosts = false;

const searchInput = document.getElementById('explore-search-input');
const peopleSection = document.getElementById('explore-people-section');
const postsSection = document.getElementById('explore-posts-section');
const loadMoreWrap = document.getElementById('explore-load-more-wrap');
const loadMoreBtn = document.getElementById('explore-load-more');
const hashtagBanner = document.getElementById('active-hashtag-banner');
const hashtagLabel = document.getElementById('active-hashtag-label');

function renderUserResultCard(user) {
  const card = document.createElement('div');
  card.className = 'card user-result-card';
  const profileUrl = `/profile.html?username=${encodeURIComponent(user.username)}`;

  card.innerHTML = `
    <a href="${profileUrl}" class="user-result-left">
      ${renderAvatar(user)}
      <div style="min-width:0;">
        <div style="font-weight:700;font-size:0.96rem;">${escapeHtml(user.name)}</div>
        <div style="font-size:0.83rem;color:var(--text-muted);">@${escapeHtml(user.username)}${
          user.location ? ` · ${escapeHtml(user.location)}` : ''
        }</div>
        ${user.bio ? `<p class="user-result-bio">${escapeHtml(user.bio)}</p>` : ''}
      </div>
    </a>
    ${
      user.isSelf
        ? '<span class="btn btn-secondary btn-sm">You</span>'
        : `<button type="button" class="btn ${user.isFollowing ? 'btn-secondary' : 'btn-primary'} btn-sm" data-follow-toggle>${
            user.isFollowing ? 'Following' : 'Follow'
          }</button>`
    }
  `;

  const followBtn = card.querySelector('[data-follow-toggle]');
  if (followBtn) {
    let isFollowing = Boolean(user.isFollowing);
    followBtn.addEventListener('click', async () => {
      if (!currentUser) {
        window.location.href = '/login.html';
        return;
      }
      followBtn.disabled = true;
      try {
        await apiRequest(`/users/${user._id}/follow`, {
          method: isFollowing ? 'DELETE' : 'POST'
        });
        isFollowing = !isFollowing;
        followBtn.textContent = isFollowing ? 'Following' : 'Follow';
        followBtn.className = `btn ${isFollowing ? 'btn-secondary' : 'btn-primary'} btn-sm`;
        showToast(isFollowing ? `Following @${user.username}` : `Unfollowed @${user.username}`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        followBtn.disabled = false;
      }
    });
  }

  return card;
}

async function loadPeople() {
  if (activeTab === 'posts') {
    peopleSection.innerHTML = '';
    return;
  }

  try {
    let users = [];
    let heading = 'Suggested People';

    if (currentQuery) {
      heading = `People matching "${currentQuery}"`;
      const res = await apiRequest(`/users/search?q=${encodeURIComponent(currentQuery)}&limit=8`);
      users = res.users || [];
    } else {
      const res = await apiRequest('/users/suggestions?limit=5');
      users = res.users || [];
    }

    peopleSection.innerHTML = '';
    if (users.length === 0) {
      if (activeTab === 'people' || currentQuery) {
        peopleSection.innerHTML = renderEmptyState({
          iconName: 'users',
          title: 'No matching users found',
          description: 'Try searching a different name or @username.'
        });
      }
      return;
    }

    const titleEl = document.createElement('h2');
    titleEl.style.cssText = 'margin:4px 0 2px;font-size:1rem;font-weight:700;color:var(--text-secondary);';
    titleEl.textContent = heading;
    peopleSection.appendChild(titleEl);

    for (const u of users) {
      peopleSection.appendChild(renderUserResultCard(u));
    }
  } catch (err) {
    peopleSection.innerHTML = renderEmptyState({
      iconName: 'x',
      title: 'Search error',
      description: err.message
    });
  }
}

async function loadPosts(page = 1, append = false) {
  if (activeTab === 'people') {
    postsSection.innerHTML = '';
    loadMoreWrap.classList.add('hidden');
    return;
  }

  if (!append) {
    postsSection.innerHTML = renderFeedSkeleton(2);
    loadMoreWrap.classList.add('hidden');
  } else {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'Loading...';
  }

  try {
    const params = new URLSearchParams({ page: String(page), limit: '8' });
    if (activeHashtag) {
      params.set('hashtag', activeHashtag);
    } else if (currentQuery) {
      params.set('q', currentQuery);
    } else {
      params.set('sort', 'recent');
    }

    const res = await apiRequest(`/posts/explore?${params.toString()}`);
    if (!append) {
      postsSection.innerHTML = '';
      if ((res.posts || []).length > 0) {
        const titleEl = document.createElement('h2');
        titleEl.style.cssText = 'margin:4px 0 2px;font-size:1rem;font-weight:700;color:var(--text-secondary);';
        titleEl.textContent = activeHashtag
          ? `#${activeHashtag} Posts`
          : currentQuery
          ? `Posts matching "${currentQuery}"`
          : 'Recent Community Posts';
        postsSection.appendChild(titleEl);
      }
    }

    if (!res.posts || res.posts.length === 0) {
      if (!append) {
        postsSection.innerHTML = renderEmptyState({
          iconName: 'hash',
          title: 'No posts found',
          description: activeHashtag
            ? `No posts have been tagged with #${activeHashtag} yet.`
            : 'Try searching another keyword or hashtag.'
        });
      }
      hasMorePosts = false;
    } else {
      for (const p of res.posts) {
        const card = createPostCard(p, currentUser, {
          onEdit: (targetPost, existingCard) => {
            openPostModal({
              mode: 'edit',
              post: targetPost,
              onSaved: (updated) => {
                existingCard.replaceWith(createPostCard(updated, currentUser));
              }
            });
          }
        });
        postsSection.appendChild(card);
      }
      postsPage = res.pagination.page;
      hasMorePosts = Boolean(res.pagination.hasMore);
    }

    loadMoreWrap.classList.toggle('hidden', !hasMorePosts);
  } catch (err) {
    if (!append) {
      postsSection.innerHTML = renderEmptyState({
        iconName: 'x',
        title: 'Unable to load posts',
        description: err.message
      });
    } else {
      showToast(err.message, 'error');
    }
  } finally {
    loadMoreBtn.disabled = false;
    loadMoreBtn.textContent = 'Load More Posts';
  }
}

function updateHashtagBanner() {
  if (activeHashtag) {
    hashtagLabel.textContent = `#${activeHashtag}`;
    hashtagBanner.classList.remove('hidden');
  } else {
    hashtagBanner.classList.add('hidden');
  }
}

async function refreshExplore() {
  updateHashtagBanner();
  await Promise.all([loadPeople(), loadPosts(1, false)]);
}

async function init() {
  document.getElementById('search-icon').innerHTML = icon('search');
  currentUser = await getCurrentUser(true);

  renderAppShell({
    currentUser,
    activeNav: 'explore',
    onPostCreated: () => refreshExplore()
  });

  const urlParams = new URLSearchParams(window.location.search);
  const initialTag = urlParams.get('hashtag');
  if (initialTag) {
    activeHashtag = initialTag.replace(/^#+/, '').toLowerCase();
    activeTab = 'posts';
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === 'posts');
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTab = btn.dataset.tab;
      refreshExplore();
    });
  });

  document.getElementById('clear-hashtag-btn').addEventListener('click', () => {
    activeHashtag = '';
    const url = new URL(window.location.href);
    url.searchParams.delete('hashtag');
    window.history.replaceState({}, '', url);
    refreshExplore();
  });

  const handleDebouncedSearch = debounce(() => {
    const raw = searchInput.value.trim();
    if (raw.startsWith('#') && raw.length > 1) {
      activeHashtag = raw.slice(1).toLowerCase();
      currentQuery = '';
    } else {
      activeHashtag = '';
      currentQuery = raw.replace(/^@+/, '');
    }
    refreshExplore();
  }, 320);

  searchInput.addEventListener('input', handleDebouncedSearch);
  loadMoreBtn.addEventListener('click', () => loadPosts(postsPage + 1, true));

  await refreshExplore();
}

init();
