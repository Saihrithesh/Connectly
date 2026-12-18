const mongoose = require('mongoose');
const Like = require('../models/Like');
const Comment = require('../models/Comment');

/**
 * Extract unique lowercase hashtags from post text and optional explicit hashtag input.
 * @param {string} content
 * @param {string|string[]} [explicitHashtags]
 * @returns {string[]}
 */
function extractHashtags(content = '', explicitHashtags = []) {
  const tagSet = new Set();

  const textMatches = String(content).match(/#([a-zA-Z0-9_]{1,40})/g) || [];
  for (const tag of textMatches) {
    tagSet.add(tag.slice(1).toLowerCase());
  }

  let extra = [];
  if (Array.isArray(explicitHashtags)) {
    extra = explicitHashtags;
  } else if (typeof explicitHashtags === 'string' && explicitHashtags.trim()) {
    extra = explicitHashtags.split(/[\s,]+/);
  }

  for (const raw of extra) {
    const cleaned = String(raw).replace(/^#+/, '').trim().toLowerCase();
    if (/^[a-z0-9_]{1,40}$/.test(cleaned)) {
      tagSet.add(cleaned);
    }
  }

  return Array.from(tagSet).slice(0, 20);
}

/**
 * Parse page and limit query params safely.
 */
function getPagination(query, defaultLimit = 10, maxLimit = 30) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * Escape special regex characters in user search strings.
 */
function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Validate MongoDB ObjectId safely.
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

/**
 * Enrich an array of populated Post documents with authoritative likeCount,
 * commentCount, and isLiked status for currentUserId.
 * @param {Array} posts
 * @param {string|import('mongoose').Types.ObjectId|null} currentUserId
 * @returns {Promise<Array>}
 */
async function enrichPosts(posts, currentUserId = null) {
  if (!posts || posts.length === 0) return [];

  const postIds = posts.map((p) => p._id);

  const [likeCounts, commentCounts, userLikes] = await Promise.all([
    Like.aggregate([
      { $match: { post: { $in: postIds } } },
      { $group: { _id: '$post', count: { $sum: 1 } } }
    ]),
    Comment.aggregate([
      { $match: { post: { $in: postIds } } },
      { $group: { _id: '$post', count: { $sum: 1 } } }
    ]),
    currentUserId
      ? Like.find({ post: { $in: postIds }, user: currentUserId }).select('post').lean()
      : Promise.resolve([])
  ]);

  const likeMap = new Map(likeCounts.map((item) => [String(item._id), item.count]));
  const commentMap = new Map(commentCounts.map((item) => [String(item._id), item.count]));
  const likedSet = new Set(userLikes.map((item) => String(item.post)));

  return posts.map((postDoc) => {
    const obj = typeof postDoc.toObject === 'function' ? postDoc.toObject() : { ...postDoc };
    const idStr = String(obj._id);
    return {
      ...obj,
      likeCount: likeMap.get(idStr) || 0,
      commentCount: commentMap.get(idStr) || 0,
      isLiked: likedSet.has(idStr)
    };
  });
}

module.exports = {
  extractHashtags,
  getPagination,
  escapeRegex,
  isValidObjectId,
  enrichPosts
};
