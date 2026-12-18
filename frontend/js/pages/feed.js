import { apiRequest } from '../api.js';
import { icon } from '../icons.js';
import { requireAuth } from '../auth.js';
import { renderAppShell, openPostModal } from '../layout.js';
import { createPostCard } from '../postCard.js';
import {
  renderAvatar,
  renderFeedSkeleton,
  renderEmptyState,
  showToast
} from '../utils.js';

let currentUser = null;
let currentPage = 1;
let hasMore = false;
let isLoading = false;

const feedContainer = document.getElementById('feed-posts-container');
const loadMoreWrap = document.getElementById('feed-load-more-wrap');
const loadMoreBtn = document.getElementById('feed-load-more');

function renderEmptyFeed() {
  feedContainer.innerHTML = renderEmptyState({
    iconName: 'sparkles',
    title: 'Your feed is quiet right now',
    description:
      'Create your first post above or explore the community to follow creators and see their updates here.',
    actionHtml: '<a href="/explore.html" class="btn btn-primary btn-sm">Explore Community</a>'
  });
}

function attachPostCard(post, prepend = false) {
  const emptyState = feedContainer.querySelector('.empty-state');
  if (emptyState) emptyState.remove();

  const card = createPostCard(post, currentUser, {
    onEdit: (targetPost, existingCard) => {
      openPostModal({
        mode: 'edit',
        post: targetPost,
        onSaved: (updated) => {
          const freshCard = attachPostCard(updated, false);
          existingCard.replaceWith(freshCard);
        }
      });
    },
    onDeleted: () => {
      if (feedContainer.children.length === 0) {
        renderEmptyFeed();
      }
    }
  });

  if (prepend) {
    feedContainer.prepend(card);
  } else {
    feedContainer.appendChild(card);
  }
  return card;
}

async function loadFeed(page = 1, append = false) {
  if (isLoading) return;
  isLoading = true;

  if (!append) {
    feedContainer.innerHTML = renderFeedSkeleton(3);
    loadMoreWrap.classList.add('hidden');
  } else {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'Loading...';
  }

  try {
    const res = await apiRequest(`/posts/feed?page=${page}&limit=8`);
    if (!append) {
      feedContainer.innerHTML = '';
    }

    if (!res.posts || res.posts.length === 0) {
      if (!append) renderEmptyFeed();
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
    if (!append) {
      feedContainer.innerHTML = renderEmptyState({
        iconName: 'x',
        title: 'Unable to load feed',
        description: err.message
      });
    } else {
      showToast(err.message, 'error');
    }
  } finally {
    isLoading = false;
    loadMoreBtn.disabled = false;
    loadMoreBtn.textContent = 'Load More Posts';
  }
}

function setupInlineComposer() {
  document.getElementById('composer-avatar').innerHTML = renderAvatar(currentUser);
  document.getElementById('composer-image-icon').innerHTML = icon('image', 'icon icon-sm');
  document.getElementById('composer-remove-img').innerHTML = icon('x', 'icon icon-sm');

  const form = document.getElementById('feed-post-form');
  const textarea = document.getElementById('composer-content');
  const charCount = document.getElementById('composer-char-count');
  const fileInput = document.getElementById('composer-image-input');
  const previewWrap = document.getElementById('composer-preview');
  const previewImg = document.getElementById('composer-preview-img');
  const removeBtn = document.getElementById('composer-remove-img');
  const submitBtn = document.getElementById('composer-submit');

  let selectedFile = null;

  textarea.addEventListener('input', () => {
    charCount.textContent = `${textarea.value.length} / 1000`;
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be smaller than 5 MB.', 'error');
      fileInput.value = '';
      return;
    }
    selectedFile = file;
    previewImg.src = URL.createObjectURL(file);
    previewWrap.classList.remove('hidden');
  });

  removeBtn.addEventListener('click', () => {
    selectedFile = null;
    fileInput.value = '';
    previewImg.src = '';
    previewWrap.classList.add('hidden');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = textarea.value.trim();
    if (!content && !selectedFile) {
      showToast('Write something or attach a photo to post.', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('content', content);
    if (selectedFile) {
      fd.append('image', selectedFile);
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Posting...';

    try {
      const res = await apiRequest('/posts', { method: 'POST', body: fd });
      attachPostCard(res.post, true);
      textarea.value = '';
      charCount.textContent = '0 / 1000';
      selectedFile = null;
      fileInput.value = '';
      previewImg.src = '';
      previewWrap.classList.add('hidden');
      showToast('Post published!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Post';
    }
  });
}

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  renderAppShell({
    currentUser,
    activeNav: 'feed',
    onPostCreated: (newPost) => attachPostCard(newPost, true)
  });

  setupInlineComposer();
  loadMoreBtn.addEventListener('click', () => loadFeed(currentPage + 1, true));
  await loadFeed(1, false);
}

init();
