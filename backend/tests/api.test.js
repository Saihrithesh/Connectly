process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'connectly_test_secret_key_for_ci_2026';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const path = require('path');

const connectDB = require('../config/db');
const { deleteLocalImageIfNeeded } = require('../config/cloudinary');
const { app } = require('../server');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');

let server;
let baseUrl;
const uploadedTestFiles = [];

// Simple per-user cookie jar helper for fetch
function createClient() {
  let cookie = '';
  return async function request(urlPath, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookie) {
      headers.Cookie = cookie;
    }
    let body = options.body;
    if (body && !(body instanceof FormData) && typeof body === 'object') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${urlPath}`, {
      method: options.method || 'GET',
      headers,
      body
    });

    const setCookieHeader = res.headers.get('set-cookie');
    if (setCookieHeader) {
      const tokenPart = setCookieHeader.split(';')[0];
      if (tokenPart.startsWith('connectly_token=')) {
        const val = tokenPart.slice('connectly_token='.length);
        cookie = val ? tokenPart : '';
      }
    }

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
}

test.before(async () => {
  const testUri = process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/connectly_test';
  await connectDB(testUri);
  await Promise.all([
    User.deleteMany({}),
    Post.deleteMany({}),
    Comment.deleteMany({}),
    Like.deleteMany({}),
    Follow.deleteMany({}),
    Notification.deleteMany({})
  ]);

  await User.syncIndexes();
  await Post.syncIndexes();
  await Like.syncIndexes();
  await Follow.syncIndexes();

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  for (const imgUrl of uploadedTestFiles) {
    deleteLocalImageIfNeeded(imgUrl);
  }
  await Promise.all([
    User.deleteMany({}),
    Post.deleteMany({}),
    Comment.deleteMany({}),
    Like.deleteMany({}),
    Follow.deleteMany({}),
    Notification.deleteMany({})
  ]);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test('Connectly end-to-end API and security suite', async (t) => {
  const aliceClient = createClient();
  const bobClient = createClient();
  const carolClient = createClient();
  const anonClient = createClient();

  let aliceId;
  let bobId;
  let carolId;
  let alicePostId;
  let bobPostId;
  let commentId;

  await t.test('16. Protected route access rejects unauthenticated users', async () => {
    const meRes = await anonClient('/api/auth/me');
    assert.equal(meRes.status, 401);

    const feedRes = await anonClient('/api/posts/feed');
    assert.equal(feedRes.status, 401);

    const createRes = await anonClient('/api/posts', {
      method: 'POST',
      body: { content: 'Unauthorized post' }
    });
    assert.equal(createRes.status, 401);
  });

  await t.test('1. User registration and login (with HTTP-only cookie)', async () => {
    const regAlice = await aliceClient('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Johnson',
        username: 'alice_j',
        email: 'alice@example.com',
        password: 'Password123',
        confirmPassword: 'Password123'
      }
    });
    assert.equal(regAlice.status, 201);
    assert.equal(regAlice.data.success, true);
    assert.equal(regAlice.data.user.password, undefined);
    aliceId = regAlice.data.user._id;

    const regBob = await bobClient('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Bob Smith',
        username: 'bobsmith',
        email: 'bob@example.com',
        password: 'Password123',
        confirmPassword: 'Password123'
      }
    });
    assert.equal(regBob.status, 201);
    bobId = regBob.data.user._id;

    const regCarol = await carolClient('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Carol Vance',
        username: 'carolv',
        email: 'carol@example.com',
        password: 'Password123',
        confirmPassword: 'Password123'
      }
    });
    assert.equal(regCarol.status, 201);
    carolId = regCarol.data.user._id;

    // Logout & re-login via username
    const logoutRes = await aliceClient('/api/auth/logout', { method: 'POST' });
    assert.equal(logoutRes.status, 200);

    const loginRes = await aliceClient('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'alice_j', password: 'Password123' }
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.username, 'alice_j');

    const meRes = await aliceClient('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.email, 'alice@example.com');
  });

  await t.test('2. Invalid credentials are rejected with 401', async () => {
    const badLogin = await anonClient('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'alice@example.com', password: 'WrongPassword1' }
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.data.success, false);
  });

  await t.test('3. Duplicate registration is rejected with 409', async () => {
    const dupEmail = await anonClient('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Two',
        username: 'alice_two',
        email: 'alice@example.com',
        password: 'Password123',
        confirmPassword: 'Password123'
      }
    });
    assert.equal(dupEmail.status, 409);

    const dupUsername = await anonClient('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Two',
        username: 'alice_j',
        email: 'alice2@example.com',
        password: 'Password123',
        confirmPassword: 'Password123'
      }
    });
    assert.equal(dupUsername.status, 409);
  });

  await t.test('4. Profile editing updates bio, location, and website', async () => {
    const updateRes = await aliceClient('/api/users/profile', {
      method: 'PUT',
      body: {
        name: 'Alice M. Johnson',
        bio: 'Building full-stack apps with Connectly',
        location: 'Seattle, WA',
        website: 'https://alice.dev'
      }
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.user.bio, 'Building full-stack apps with Connectly');

    const profileRes = await bobClient('/api/users/alice_j');
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.data.profile.name, 'Alice M. Johnson');
    assert.equal(profileRes.data.profile.location, 'Seattle, WA');
  });

  await t.test('5 & 7. Post creation with hashtags and image upload', async () => {
    // 1x1 transparent PNG bytes
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const pngBuffer = Buffer.from(pngBase64, 'base64');
    const fd = new FormData();
    fd.append('content', 'Hello Connectly! Testing #NodeJS and #MongoDB uploads.');
    fd.append('image', new Blob([pngBuffer], { type: 'image/png' }), 'test.png');

    const createAlice = await aliceClient('/api/posts', {
      method: 'POST',
      body: fd
    });
    assert.equal(createAlice.status, 201);
    assert.ok(createAlice.data.post.image.startsWith('/uploads/'));
    uploadedTestFiles.push(createAlice.data.post.image);
    assert.deepEqual(createAlice.data.post.hashtags.sort(), ['mongodb', 'nodejs']);
    alicePostId = createAlice.data.post._id;

    // Verify uploaded file is statically accessible
    const imgFetch = await fetch(`${baseUrl}${createAlice.data.post.image}`);
    assert.equal(imgFetch.status, 200);

    // Invalid file type rejected
    const badFd = new FormData();
    badFd.append('content', 'Bad upload');
    badFd.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'evil.txt');
    const badUpload = await aliceClient('/api/posts', { method: 'POST', body: badFd });
    assert.equal(badUpload.status, 400);

    // Bob and Carol create posts too
    const bobPost = await bobClient('/api/posts', {
      method: 'POST',
      body: { content: 'Bob sharing #webdev thoughts!' }
    });
    assert.equal(bobPost.status, 201);
    bobPostId = bobPost.data.post._id;

    const carolPost = await carolClient('/api/posts', {
      method: 'POST',
      body: { content: 'Carol post not in Alice feed #design' }
    });
    assert.equal(carolPost.status, 201);
  });

  await t.test('6 & 17. Post editing, deletion, and unauthorized modification prevention', async () => {
    // Bob cannot edit or delete Alice's post
    const unauthEdit = await bobClient(`/api/posts/${alicePostId}`, {
      method: 'PUT',
      body: { content: 'Hacked!' }
    });
    assert.equal(unauthEdit.status, 403);

    const unauthDelete = await bobClient(`/api/posts/${alicePostId}`, {
      method: 'DELETE'
    });
    assert.equal(unauthDelete.status, 403);

    // Alice can edit her own post
    const editRes = await aliceClient(`/api/posts/${alicePostId}`, {
      method: 'PUT',
      body: { content: 'Updated Connectly post! #NodeJS #MongoDB #Testing' }
    });
    assert.equal(editRes.status, 200);
    assert.ok(editRes.data.post.hashtags.includes('testing'));

    // Create temp post and delete it
    const temp = await aliceClient('/api/posts', {
      method: 'POST',
      body: { content: 'Temporary post to delete' }
    });
    const delRes = await aliceClient(`/api/posts/${temp.data.post._id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    const fetchDeleted = await aliceClient(`/api/posts/${temp.data.post._id}`);
    assert.equal(fetchDeleted.status, 404);
  });

  await t.test('8 & 9. Like, unlike, and duplicate like prevention', async () => {
    const likeRes = await bobClient(`/api/posts/${alicePostId}/like`, { method: 'POST' });
    assert.equal(likeRes.status, 201);
    assert.equal(likeRes.data.likeCount, 1);
    assert.equal(likeRes.data.isLiked, true);

    // Duplicate like prevented
    const dupLike = await bobClient(`/api/posts/${alicePostId}/like`, { method: 'POST' });
    assert.equal(dupLike.status, 409);

    // Self-like works without creating self-notification
    const selfLike = await aliceClient(`/api/posts/${alicePostId}/like`, { method: 'POST' });
    assert.equal(selfLike.status, 201);
    assert.equal(selfLike.data.likeCount, 2);

    // Unlike
    const unlikeRes = await aliceClient(`/api/posts/${alicePostId}/like`, { method: 'DELETE' });
    assert.equal(unlikeRes.status, 200);
    assert.equal(unlikeRes.data.likeCount, 1);
    assert.equal(unlikeRes.data.isLiked, false);
  });

  await t.test('10. Adding, editing, and deleting comments (with ownership checks)', async () => {
    const addRes = await bobClient(`/api/posts/${alicePostId}/comments`, {
      method: 'POST',
      body: { content: 'Great update, Alice!' }
    });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.data.commentCount, 1);
    commentId = addRes.data.comment._id;

    // Alice cannot edit or delete Bob's comment
    const unauthCommentEdit = await aliceClient(`/api/comments/${commentId}`, {
      method: 'PUT',
      body: { content: 'Edited by Alice' }
    });
    assert.equal(unauthCommentEdit.status, 403);

    const unauthCommentDel = await aliceClient(`/api/comments/${commentId}`, {
      method: 'DELETE'
    });
    assert.equal(unauthCommentDel.status, 403);

    // Bob edits his comment
    const editRes = await bobClient(`/api/comments/${commentId}`, {
      method: 'PUT',
      body: { content: 'Edited comment from Bob!' }
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.comment.content, 'Edited comment from Bob!');

    // Get comments
    const listRes = await aliceClient(`/api/posts/${alicePostId}/comments`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.comments.length, 1);

    // Bob deletes his comment
    const delRes = await bobClient(`/api/comments/${commentId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.commentCount, 0);
  });

  await t.test('11 & 12. Follow, unfollow, self-follow & duplicate follow prevention', async () => {
    // Self-follow prevented
    const selfFollow = await aliceClient(`/api/users/${aliceId}/follow`, { method: 'POST' });
    assert.equal(selfFollow.status, 400);

    // Alice follows Bob
    const followRes = await aliceClient(`/api/users/${bobId}/follow`, { method: 'POST' });
    assert.equal(followRes.status, 201);
    assert.equal(followRes.data.isFollowing, true);
    assert.equal(followRes.data.followersCount, 1);

    // Duplicate follow prevented
    const dupFollow = await aliceClient(`/api/users/${bobId}/follow`, { method: 'POST' });
    assert.equal(dupFollow.status, 409);

    // Followers & following lists
    const followersRes = await aliceClient(`/api/users/${bobId}/followers`);
    assert.equal(followersRes.status, 200);
    assert.equal(followersRes.data.users.length, 1);
    assert.equal(followersRes.data.users[0].username, 'alice_j');

    const followingRes = await aliceClient(`/api/users/${aliceId}/following`);
    assert.equal(followingRes.status, 200);
    assert.equal(followingRes.data.users.length, 1);
    assert.equal(followingRes.data.users[0].username, 'bobsmith');
  });

  await t.test('13. Personalized feed shows own + followed posts, newest first', async () => {
    const feedRes = await aliceClient('/api/posts/feed');
    assert.equal(feedRes.status, 200);
    const authors = feedRes.data.posts.map((p) => p.user.username);
    assert.ok(authors.includes('alice_j'));
    assert.ok(authors.includes('bobsmith'));
    assert.ok(!authors.includes('carolv'));
  });

  await t.test('14. User search and hashtag explore', async () => {
    const searchRes = await aliceClient('/api/users/search?q=bob');
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.users.some((u) => u.username === 'bobsmith'));

    const exploreRes = await aliceClient('/api/posts/explore?hashtag=nodejs');
    assert.equal(exploreRes.status, 200);
    assert.ok(exploreRes.data.posts.some((p) => p._id === alicePostId));

    const trendRes = await aliceClient('/api/posts/trending-hashtags');
    assert.equal(trendRes.status, 200);
    assert.ok(trendRes.data.hashtags.length > 0);
  });

  await t.test('15. Notifications generated accurately and exclude self-interactions', async () => {
    const aliceNotifRes = await aliceClient('/api/notifications');
    assert.equal(aliceNotifRes.status, 200);
    // Bob liked and commented on Alice's post; Alice's self-like must NOT generate a notification
    const selfNotifs = aliceNotifRes.data.notifications.filter(
      (n) => String(n.sender._id) === String(aliceId)
    );
    assert.equal(selfNotifs.length, 0);
    assert.ok(aliceNotifRes.data.unreadCount >= 2);

    const firstId = aliceNotifRes.data.notifications[0]._id;
    const readOne = await aliceClient(`/api/notifications/${firstId}/read`, { method: 'PATCH' });
    assert.equal(readOne.status, 200);
    assert.equal(readOne.data.notification.isRead, true);

    const readAll = await aliceClient('/api/notifications/read-all', { method: 'PATCH' });
    assert.equal(readAll.status, 200);
    assert.equal(readAll.data.unreadCount, 0);
  });

  await t.test('18. Account settings: password change, unfollow, and cascading account deletion', async () => {
    // Unfollow Bob
    const unfollowRes = await aliceClient(`/api/users/${bobId}/follow`, { method: 'DELETE' });
    assert.equal(unfollowRes.status, 200);
    assert.equal(unfollowRes.data.followersCount, 0);

    // Change Carol's password
    const pwdRes = await carolClient('/api/users/password', {
      method: 'PUT',
      body: {
        currentPassword: 'Password123',
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456'
      }
    });
    assert.equal(pwdRes.status, 200);

    // Delete Carol's account & verify cascade cleanup
    const delAcc = await carolClient('/api/users/account', {
      method: 'DELETE',
      body: { password: 'NewPassword456' }
    });
    assert.equal(delAcc.status, 200);

    const carolProfile = await aliceClient('/api/users/carolv');
    assert.equal(carolProfile.status, 404);
    const carolPostsRemaining = await Post.countDocuments({ user: carolId });
    assert.equal(carolPostsRemaining, 0);

    // Verify frontend static pages load cleanly
    const pages = [
      '/index.html',
      '/login.html',
      '/register.html',
      '/feed.html',
      '/explore.html',
      '/profile.html',
      '/notifications.html',
      '/settings.html',
      '/css/styles.css'
    ];
    for (const p of pages) {
      const pageRes = await fetch(`${baseUrl}${p}`);
      assert.equal(pageRes.status, 200, `Expected 200 for ${p}`);
    }
  });
});
