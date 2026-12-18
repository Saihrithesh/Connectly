import { apiRequest } from './api.js';
import { icon } from './icons.js';
import {
  escapeHtml,
  renderAvatar,
  timeAgo,
  formatPostContent,
  showToast,
  confirmAction
} from './utils.js';

function renderCommentItem(comment, currentUser) {
  const author = comment.user || {};
  const isOwner = currentUser && String(author._id) === String(currentUser._id);
  const profileUrl = `/profile.html?username=${encodeURIComponent(author.username || '')}`;

  const item = document.createElement('div');
  item.className = 'comment-item';
  item.dataset.commentId = comment._id;
  item.innerHTML = `
    <a href="${profileUrl}">${renderAvatar(author, 'avatar-sm')}</a>
    <div class="comment-bubble">
      <div class="comment-top">
        <a href="${profileUrl}" class="comment-author">${escapeHtml(author.name || 'User')} <span style="font-weight:500;color:var(--text-muted);">@${escapeHtml(author.username || '')}</span></a>
        <span class="comment-time">${escapeHtml(timeAgo(comment.createdAt))}</span>
      </div>
      <p class="comment-text" data-comment-text>${escapeHtml(comment.content)}</p>
      ${
        isOwner
          ? `<div class="comment-actions">
               <button type="button" class="comment-mini-btn" data-edit-comment>Edit</button>
               <button type="button" class="comment-mini-btn danger" data-delete-comment>Delete</button>
             </div>`
          : ''
      }
    </div>
  `;
  return item;
}

export function createPostCard(post, currentUser, callbacks = {}) {
  const { onEdit, onDeleted } = callbacks;
  const author = post.user || {};
  const isOwner = currentUser && String(author._id) === String(currentUser._id);
  const profileUrl = `/profile.html?username=${encodeURIComponent(author.username || '')}`;

  const card = document.createElement('article');
  card.className = 'card post-card';
  card.dataset.postId = post._id;

  card.innerHTML = `
    <div class="post-header">
      <div class="post-author">
        <a href="${profileUrl}">${renderAvatar(author)}</a>
        <div class="post-author-info">
          <a href="${profileUrl}" class="post-author-name">${escapeHtml(author.name || 'Unknown')}</a>
          <div class="post-meta">
            <a href="${profileUrl}">@${escapeHtml(author.username || 'user')}</a>
            <span>·</span>
            <time datetime="${escapeHtml(post.createdAt)}">${escapeHtml(timeAgo(post.createdAt))}</time>
          </div>
        </div>
      </div>
      ${
        isOwner
          ? `<div class="post-menu-wrap">
               <button type="button" class="icon-btn" data-menu-btn aria-label="Post options">${icon('moreHorizontal')}</button>
               <div class="dropdown-menu hidden" data-menu-dropdown>
                 <button type="button" class="dropdown-item" data-edit-post>${icon('edit', 'icon icon-sm')} Edit post</button>
                 <button type="button" class="dropdown-item danger" data-delete-post>${icon('trash', 'icon icon-sm')} Delete post</button>
               </div>
             </div>`
          : ''
      }
    </div>

    ${post.content ? `<div class="post-content">${formatPostContent(post.content)}</div>` : ''}

    ${
      post.image
        ? `<div class="post-image-wrap"><img src="${escapeHtml(post.image)}" alt="Post attachment" loading="lazy" /></div>`
        : ''
    }

    <div class="post-footer">
      <button type="button" class="post-action-btn ${post.isLiked ? 'liked' : ''}" data-like-btn>
        ${icon('heart', 'icon icon-sm')}
        <span data-like-count>${post.likeCount || 0}</span>
      </button>
      <button type="button" class="post-action-btn" data-comment-toggle>
        ${icon('messageCircle', 'icon icon-sm')}
        <span data-comment-count>${post.commentCount || 0}</span>
      </button>
    </div>

    <div class="comments-section hidden" data-comments-section>
      <form class="comment-form" data-comment-form>
        <input type="text" class="comment-input" placeholder="Write a comment..." maxlength="500" required />
        <button type="submit" class="btn btn-primary btn-sm">Reply</button>
      </form>
      <div class="comment-list" data-comment-list></div>
    </div>
  `;

  // Dropdown menu handlers for owner
  if (isOwner) {
    const menuBtn = card.querySelector('[data-menu-btn]');
    const dropdown = card.querySelector('[data-menu-dropdown]');

    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', () => {
      dropdown.classList.add('hidden');
    });

    card.querySelector('[data-edit-post]').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      if (onEdit) onEdit(post, card);
    });

    card.querySelector('[data-delete-post]').addEventListener('click', async () => {
      dropdown.classList.add('hidden');
      const confirmed = await confirmAction({
        title: 'Delete post',
        message: 'Are you sure you want to permanently delete this post? This action cannot be undone.',
        confirmText: 'Delete post'
      });
      if (!confirmed) return;

      try {
        await apiRequest(`/posts/${post._id}`, { method: 'DELETE' });
        showToast('Post deleted.', 'success');
        card.remove();
        if (onDeleted) onDeleted(post._id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // Like / Unlike handler
  const likeBtn = card.querySelector('[data-like-btn]');
  const likeCountEl = card.querySelector('[data-like-count]');
  let likePending = false;

  likeBtn.addEventListener('click', async () => {
    if (!currentUser) {
      window.location.href = '/login.html';
      return;
    }
    if (likePending) return;
    likePending = true;
    likeBtn.disabled = true;

    const currentlyLiked = likeBtn.classList.contains('liked');
    try {
      const res = await apiRequest(`/posts/${post._id}/like`, {
        method: currentlyLiked ? 'DELETE' : 'POST'
      });
      likeBtn.classList.toggle('liked', Boolean(res.isLiked));
      likeCountEl.textContent = String(res.likeCount);
      post.isLiked = res.isLiked;
      post.likeCount = res.likeCount;
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      likePending = false;
      likeBtn.disabled = false;
    }
  });

  // Comments toggle & dynamic CRUD
  const commentToggleBtn = card.querySelector('[data-comment-toggle]');
  const commentsSection = card.querySelector('[data-comments-section]');
  const commentList = card.querySelector('[data-comment-list]');
  const commentForm = card.querySelector('[data-comment-form]');
  const commentCountEl = card.querySelector('[data-comment-count]');
  let commentsLoaded = false;

  async function loadComments() {
    commentList.innerHTML = '<p style="font-size:0.85rem;color:var(--text-muted);margin:6px 0;">Loading comments...</p>';
    try {
      const res = await apiRequest(`/posts/${post._id}/comments`);
      commentList.innerHTML = '';
      if (!res.comments || res.comments.length === 0) {
        commentList.innerHTML =
          '<p data-no-comments style="font-size:0.85rem;color:var(--text-muted);margin:6px 0;">No comments yet. Be the first to reply.</p>';
      } else {
        for (const c of res.comments) {
          commentList.appendChild(renderCommentItem(c, currentUser));
        }
      }
      commentsLoaded = true;
    } catch (err) {
      commentList.innerHTML = `<p style="font-size:0.85rem;color:var(--danger);">${escapeHtml(err.message)}</p>`;
    }
  }

  commentToggleBtn.addEventListener('click', () => {
    const willOpen = commentsSection.classList.contains('hidden');
    commentsSection.classList.toggle('hidden');
    if (willOpen && !commentsLoaded) {
      loadComments();
    }
  });

  if (!currentUser) {
    commentForm.classList.add('hidden');
  }

  commentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = commentForm.querySelector('.comment-input');
    const content = input.value.trim();
    if (!content) return;

    const submitBtn = commentForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      const res = await apiRequest(`/posts/${post._id}/comments`, {
        method: 'POST',
        body: { content }
      });
      const emptyPlaceholder = commentList.querySelector('[data-no-comments]');
      if (emptyPlaceholder) emptyPlaceholder.remove();

      commentList.appendChild(renderCommentItem(res.comment, currentUser));
      input.value = '';
      commentCountEl.textContent = String(res.commentCount);
      post.commentCount = res.commentCount;
      showToast('Comment added.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Event delegation for edit / delete comments
  commentList.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-comment]');
    const deleteBtn = e.target.closest('[data-delete-comment]');
    const commentEl = e.target.closest('.comment-item');
    if (!commentEl) return;
    const commentId = commentEl.dataset.commentId;

    if (deleteBtn) {
      const confirmed = await confirmAction({
        title: 'Delete comment',
        message: 'Remove this comment permanently?',
        confirmText: 'Delete'
      });
      if (!confirmed) return;

      try {
        const res = await apiRequest(`/comments/${commentId}`, { method: 'DELETE' });
        commentEl.remove();
        commentCountEl.textContent = String(res.commentCount);
        post.commentCount = res.commentCount;
        if (commentList.children.length === 0) {
          commentList.innerHTML =
            '<p data-no-comments style="font-size:0.85rem;color:var(--text-muted);margin:6px 0;">No comments yet. Be the first to reply.</p>';
        }
        showToast('Comment deleted.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (editBtn) {
      const textEl = commentEl.querySelector('[data-comment-text]');
      const currentText = textEl.textContent;
      if (commentEl.querySelector('[data-inline-edit-form]')) return;

      const form = document.createElement('form');
      form.dataset.inlineEditForm = 'true';
      form.style.cssText = 'display:flex;gap:8px;margin-top:6px;';
      form.innerHTML = `
        <input type="text" class="comment-input" value="${escapeHtml(currentText)}" maxlength="500" required />
        <button type="submit" class="btn btn-primary btn-sm">Save</button>
        <button type="button" class="btn btn-secondary btn-sm" data-cancel-edit>Cancel</button>
      `;
      textEl.classList.add('hidden');
      textEl.after(form);

      form.querySelector('[data-cancel-edit]').addEventListener('click', () => {
        form.remove();
        textEl.classList.remove('hidden');
      });

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const nextVal = form.querySelector('input').value.trim();
        if (!nextVal) return;
        try {
          const res = await apiRequest(`/comments/${commentId}`, {
            method: 'PUT',
            body: { content: nextVal }
          });
          textEl.textContent = res.comment.content;
          form.remove();
          textEl.classList.remove('hidden');
          showToast('Comment updated.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });

  return card;
}
