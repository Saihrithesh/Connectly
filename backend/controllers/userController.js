const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');
const { uploadImage, deleteLocalImageIfNeeded } = require('../config/cloudinary');
const { clearAuthCookie } = require('../middleware/authMiddleware');
const { escapeRegex, getPagination, isValidObjectId, enrichPosts } = require('../utils/helpers');

/**
 * GET /api/users/:username
 */
async function getUserProfile(req, res, next) {
  try {
    const username = String(req.params.username || '').trim().toLowerCase();
    const user = await User.findOne({ username }).select('-email -password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    const { page, limit, skip } = getPagination(req.query, 10, 30);

    const [postsCount, followersCount, followingCount, posts, followRecord] = await Promise.all([
      Post.countDocuments({ user: user._id }),
      Follow.countDocuments({ following: user._id }),
      Follow.countDocuments({ follower: user._id }),
      Post.find({ user: user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('user', 'name username profilePicture'),
      req.user
        ? Follow.findOne({ follower: req.user._id, following: user._id }).lean()
        : Promise.resolve(null)
    ]);

    const enrichedPosts = await enrichPosts(posts, req.user ? req.user._id : null);
    const isOwnProfile = Boolean(req.user && String(req.user._id) === String(user._id));

    return res.status(200).json({
      success: true,
      profile: {
        _id: user._id,
        name: user.name,
        username: user.username,
        profilePicture: user.profilePicture,
        coverImage: user.coverImage,
        bio: user.bio,
        location: user.location,
        website: user.website,
        createdAt: user.createdAt,
        postsCount,
        followersCount,
        followingCount,
        isFollowing: Boolean(followRecord),
        isOwnProfile
      },
      posts: enrichedPosts,
      pagination: {
        page,
        limit,
        total: postsCount,
        hasMore: skip + enrichedPosts.length < postsCount
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/users/profile
 */
async function updateProfile(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const { name, username, bio, location, website } = req.body;

    if (typeof name === 'string' && name.trim()) {
      user.name = name.trim();
    }

    if (typeof username === 'string' && username.trim()) {
      const normalized = username.trim().toLowerCase();
      if (normalized !== user.username) {
        const existing = await User.findOne({ username: normalized, _id: { $ne: user._id } }).lean();
        if (existing) {
          return res.status(409).json({
            success: false,
            message: 'This username is already taken.'
          });
        }
        user.username = normalized;
      }
    }

    if (typeof bio === 'string') user.bio = bio.trim();
    if (typeof location === 'string') user.location = location.trim();
    if (typeof website === 'string') user.website = website.trim();

    if (req.files && req.files.profilePicture && req.files.profilePicture[0]) {
      const oldPic = user.profilePicture;
      const uploaded = await uploadImage(req.files.profilePicture[0], 'connectly/avatars');
      user.profilePicture = uploaded.url;
      deleteLocalImageIfNeeded(oldPic);
    }

    if (req.files && req.files.coverImage && req.files.coverImage[0]) {
      const oldCover = user.coverImage;
      const uploaded = await uploadImage(req.files.coverImage[0], 'connectly/covers');
      user.coverImage = uploaded.url;
      deleteLocalImageIfNeeded(oldCover);
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: user.toPublicJSON()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/users/search?q=...
 */
async function searchUsers(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    const { page, limit, skip } = getPagination(req.query, 12, 30);

    if (!q) {
      return res.status(200).json({
        success: true,
        users: [],
        pagination: { page, limit, total: 0, hasMore: false }
      });
    }

    const regex = new RegExp(escapeRegex(q), 'i');
    const filter = {
      $or: [{ username: regex }, { name: regex }]
    };

    const [users, total, myFollows] = await Promise.all([
      User.find(filter)
        .select('name username profilePicture bio location')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
      req.user ? Follow.find({ follower: req.user._id }).select('following').lean() : Promise.resolve([])
    ]);

    const followingSet = new Set(myFollows.map((f) => String(f.following)));
    const results = users.map((u) => ({
      ...u,
      isFollowing: followingSet.has(String(u._id)),
      isSelf: req.user ? String(u._id) === String(req.user._id) : false
    }));

    return res.status(200).json({
      success: true,
      users: results,
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + results.length < total
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/users/suggestions
 */
async function getSuggestedUsers(req, res, next) {
  try {
    const limit = Math.min(15, Math.max(1, parseInt(req.query.limit, 10) || 5));

    const myFollows = req.user
      ? await Follow.find({ follower: req.user._id }).select('following').lean()
      : [];
    const excludeIds = myFollows.map((f) => f.following);
    if (req.user) {
      excludeIds.push(req.user._id);
    }

    const candidates = await User.find({ _id: { $nin: excludeIds } })
      .select('name username profilePicture bio')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const candidateIds = candidates.map((u) => u._id);
    const followerCounts = await Follow.aggregate([
      { $match: { following: { $in: candidateIds } } },
      { $group: { _id: '$following', count: { $sum: 1 } } }
    ]);
    const followerMap = new Map(followerCounts.map((f) => [String(f._id), f.count]));

    const users = candidates.map((u) => ({
      ...u,
      followersCount: followerMap.get(String(u._id)) || 0,
      isFollowing: false
    }));

    return res.status(200).json({
      success: true,
      users
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/users/:id/followers
 */
async function getFollowers(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }

    const { page, limit, skip } = getPagination(req.query, 20, 50);

    const [follows, total, myFollows] = await Promise.all([
      Follow.find({ following: id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('follower', 'name username profilePicture bio')
        .lean(),
      Follow.countDocuments({ following: id }),
      req.user ? Follow.find({ follower: req.user._id }).select('following').lean() : Promise.resolve([])
    ]);

    const followingSet = new Set(myFollows.map((f) => String(f.following)));
    const users = follows
      .filter((f) => f.follower)
      .map((f) => ({
        ...f.follower,
        isFollowing: followingSet.has(String(f.follower._id)),
        isSelf: req.user ? String(f.follower._id) === String(req.user._id) : false
      }));

    return res.status(200).json({
      success: true,
      users,
      pagination: { page, limit, total, hasMore: skip + users.length < total }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/users/:id/following
 */
async function getFollowing(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }

    const { page, limit, skip } = getPagination(req.query, 20, 50);

    const [follows, total, myFollows] = await Promise.all([
      Follow.find({ follower: id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('following', 'name username profilePicture bio')
        .lean(),
      Follow.countDocuments({ follower: id }),
      req.user ? Follow.find({ follower: req.user._id }).select('following').lean() : Promise.resolve([])
    ]);

    const followingSet = new Set(myFollows.map((f) => String(f.following)));
    const users = follows
      .filter((f) => f.following)
      .map((f) => ({
        ...f.following,
        isFollowing: followingSet.has(String(f.following._id)),
        isSelf: req.user ? String(f.following._id) === String(req.user._id) : false
      }));

    return res.status(200).json({
      success: true,
      users,
      pagination: { page, limit, total, hasMore: skip + users.length < total }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/users/:id/follow
 */
async function followUser(req, res, next) {
  try {
    const targetId = req.params.id;
    if (!isValidObjectId(targetId)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }

    if (String(targetId) === String(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: 'You cannot follow yourself.'
      });
    }

    const targetUser = await User.findById(targetId).select('_id').lean();
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    try {
      await Follow.create({
        follower: req.user._id,
        following: targetId
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'You are already following this user.'
        });
      }
      throw err;
    }

    await Notification.create({
      recipient: targetId,
      sender: req.user._id,
      type: 'follow'
    });

    const followersCount = await Follow.countDocuments({ following: targetId });

    return res.status(201).json({
      success: true,
      message: 'User followed successfully.',
      isFollowing: true,
      followersCount
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/users/:id/follow
 */
async function unfollowUser(req, res, next) {
  try {
    const targetId = req.params.id;
    if (!isValidObjectId(targetId)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }

    const deleted = await Follow.findOneAndDelete({
      follower: req.user._id,
      following: targetId
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Follow relationship not found.'
      });
    }

    const followersCount = await Follow.countDocuments({ following: targetId });

    return res.status(200).json({
      success: true,
      message: 'User unfollowed successfully.',
      isFollowing: false,
      followersCount
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/users/password
 */
async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.'
      });
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/users/account
 * Consistent cascading cleanup of all user content and relationships.
 */
async function deleteAccount(req, res, next) {
  try {
    const userId = req.user._id;
    const { password } = req.body || {};

    const user = await User.findById(userId).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your password to confirm account deletion.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect password. Account deletion cancelled.'
      });
    }

    // 1. Gather user's posts and delete local post images & dependent records
    const userPosts = await Post.find({ user: userId }).select('_id image').lean();
    const userPostIds = userPosts.map((p) => p._id);

    for (const p of userPosts) {
      deleteLocalImageIfNeeded(p.image);
    }

    await Promise.all([
      Like.deleteMany({ $or: [{ user: userId }, { post: { $in: userPostIds } }] }),
      Comment.deleteMany({ $or: [{ user: userId }, { post: { $in: userPostIds } }] }),
      Notification.deleteMany({
        $or: [{ recipient: userId }, { sender: userId }, { post: { $in: userPostIds } }]
      }),
      Follow.deleteMany({ $or: [{ follower: userId }, { following: userId }] }),
      Post.deleteMany({ user: userId })
    ]);

    deleteLocalImageIfNeeded(user.profilePicture);
    deleteLocalImageIfNeeded(user.coverImage);

    await User.deleteOne({ _id: userId });
    clearAuthCookie(res);

    return res.status(200).json({
      success: true,
      message: 'Your account and associated data have been permanently deleted.'
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getUserProfile,
  updateProfile,
  searchUsers,
  getSuggestedUsers,
  getFollowers,
  getFollowing,
  followUser,
  unfollowUser,
  changePassword,
  deleteAccount
};
