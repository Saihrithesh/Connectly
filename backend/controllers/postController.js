const Post = require('../models/Post');
const Like = require('../models/Like');
const Comment = require('../models/Comment');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');
const { uploadImage, deleteLocalImageIfNeeded } = require('../config/cloudinary');
const {
  extractHashtags,
  getPagination,
  escapeRegex,
  isValidObjectId,
  enrichPosts
} = require('../utils/helpers');

/**
 * POST /api/posts
 */
async function createPost(req, res, next) {
  try {
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    const explicitHashtags = req.body.hashtags || '';

    if (!content && !req.file) {
      return res.status(400).json({
        success: false,
        message: 'Post must include text content or an image.'
      });
    }

    let imageUrl = '';
    if (req.file) {
      const uploaded = await uploadImage(req.file, 'connectly/posts');
      imageUrl = uploaded.url;
    }

    const hashtags = extractHashtags(content, explicitHashtags);

    const post = await Post.create({
      user: req.user._id,
      content,
      image: imageUrl,
      hashtags
    });

    const populated = await Post.findById(post._id).populate('user', 'name username profilePicture');
    const [enriched] = await enrichPosts([populated], req.user._id);

    return res.status(201).json({
      success: true,
      message: 'Post created successfully.',
      post: enriched
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/posts/feed
 * Personalized feed: posts from followed users + current user, sorted newest first.
 */
async function getFeed(req, res, next) {
  try {
    const { page, limit, skip } = getPagination(req.query, 10, 30);

    const follows = await Follow.find({ follower: req.user._id }).select('following').lean();
    const authorIds = [req.user._id, ...follows.map((f) => f.following)];

    const filter = { user: { $in: authorIds } };

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('user', 'name username profilePicture'),
      Post.countDocuments(filter)
    ]);

    const enrichedPosts = await enrichPosts(posts, req.user._id);

    return res.status(200).json({
      success: true,
      posts: enrichedPosts,
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + enrichedPosts.length < total
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/posts/explore
 * Explore public posts, filter by hashtag or query, or sort by popular/recent.
 */
async function getExplorePosts(req, res, next) {
  try {
    const { page, limit, skip } = getPagination(req.query, 10, 30);
    const hashtag = String(req.query.hashtag || '')
      .replace(/^#+/, '')
      .trim()
      .toLowerCase();
    const q = String(req.query.q || '').trim();
    const sortMode = req.query.sort === 'popular' ? 'popular' : 'recent';

    const filter = {};
    if (hashtag) {
      filter.hashtags = hashtag;
    } else if (q) {
      const regex = new RegExp(escapeRegex(q), 'i');
      const tagSearch = q.replace(/^#+/, '').toLowerCase();
      filter.$or = [{ content: regex }, { hashtags: tagSearch }];
    }

    if (sortMode === 'popular') {
      // Aggregate posts ordered by likeCount + commentCount descending, then createdAt
      const pipeline = [
        { $match: filter },
        {
          $lookup: {
            from: 'likes',
            localField: '_id',
            foreignField: 'post',
            as: 'likesArr'
          }
        },
        {
          $lookup: {
            from: 'comments',
            localField: '_id',
            foreignField: 'post',
            as: 'commentsArr'
          }
        },
        {
          $addFields: {
            popularityScore: {
              $add: [{ $size: '$likesArr' }, { $multiply: [{ $size: '$commentsArr' }, 2] }]
            }
          }
        },
        { $sort: { popularityScore: -1, createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        { $project: { likesArr: 0, commentsArr: 0, popularityScore: 0 } }
      ];

      const [rawPosts, total] = await Promise.all([
        Post.aggregate(pipeline),
        Post.countDocuments(filter)
      ]);

      const populated = await Post.populate(rawPosts, {
        path: 'user',
        select: 'name username profilePicture'
      });
      const enriched = await enrichPosts(populated, req.user ? req.user._id : null);

      return res.status(200).json({
        success: true,
        posts: enriched,
        pagination: {
          page,
          limit,
          total,
          hasMore: skip + enriched.length < total
        }
      });
    }

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('user', 'name username profilePicture'),
      Post.countDocuments(filter)
    ]);

    const enrichedPosts = await enrichPosts(posts, req.user ? req.user._id : null);

    return res.status(200).json({
      success: true,
      posts: enrichedPosts,
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + enrichedPosts.length < total
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/posts/trending-hashtags
 */
async function getTrendingHashtags(req, res, next) {
  try {
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 8));

    const hashtags = await Post.aggregate([
      { $unwind: '$hashtags' },
      { $group: { _id: '$hashtags', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: limit },
      { $project: { _id: 0, tag: '$_id', count: 1 } }
    ]);

    return res.status(200).json({
      success: true,
      hashtags
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/posts/:id
 */
async function getPostById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(id).populate('user', 'name username profilePicture');
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const [enriched] = await enrichPosts([post], req.user ? req.user._id : null);
    return res.status(200).json({
      success: true,
      post: enriched
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/posts/:id
 */
async function updatePost(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    if (String(post.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to edit this post.'
      });
    }

    const hasContentField = typeof req.body.content === 'string';
    const nextContent = hasContentField ? req.body.content.trim() : post.content;
    const removeImage = req.body.removeImage === 'true' || req.body.removeImage === true;

    let nextImage = post.image;
    if (removeImage && !req.file) {
      deleteLocalImageIfNeeded(post.image);
      nextImage = '';
    }
    if (req.file) {
      deleteLocalImageIfNeeded(post.image);
      const uploaded = await uploadImage(req.file, 'connectly/posts');
      nextImage = uploaded.url;
    }

    if (!nextContent && !nextImage) {
      return res.status(400).json({
        success: false,
        message: 'Post must have text content or an image.'
      });
    }

    post.content = nextContent;
    post.image = nextImage;
    post.hashtags = extractHashtags(nextContent, req.body.hashtags);
    await post.save();

    const populated = await Post.findById(post._id).populate('user', 'name username profilePicture');
    const [enriched] = await enrichPosts([populated], req.user._id);

    return res.status(200).json({
      success: true,
      message: 'Post updated successfully.',
      post: enriched
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/posts/:id
 */
async function deletePost(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    if (String(post.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this post.'
      });
    }

    deleteLocalImageIfNeeded(post.image);

    await Promise.all([
      Like.deleteMany({ post: post._id }),
      Comment.deleteMany({ post: post._id }),
      Notification.deleteMany({ post: post._id }),
      Post.deleteOne({ _id: post._id })
    ]);

    return res.status(200).json({
      success: true,
      message: 'Post deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/posts/:id/like
 */
async function likePost(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(id).select('_id user').lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    try {
      await Like.create({ post: post._id, user: req.user._id });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'You have already liked this post.'
        });
      }
      throw err;
    }

    if (String(post.user) !== String(req.user._id)) {
      await Notification.create({
        recipient: post.user,
        sender: req.user._id,
        type: 'like',
        post: post._id
      });
    }

    const likeCount = await Like.countDocuments({ post: post._id });

    return res.status(201).json({
      success: true,
      message: 'Post liked.',
      likeCount,
      isLiked: true
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/posts/:id/like
 */
async function unlikePost(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(id).select('_id').lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    await Like.findOneAndDelete({ post: post._id, user: req.user._id });
    const likeCount = await Like.countDocuments({ post: post._id });

    return res.status(200).json({
      success: true,
      message: 'Post unliked.',
      likeCount,
      isLiked: false
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPost,
  getFeed,
  getExplorePosts,
  getTrendingHashtags,
  getPostById,
  updatePost,
  deletePost,
  likePost,
  unlikePost
};
