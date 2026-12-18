const Comment = require('../models/Comment');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const { getPagination, isValidObjectId } = require('../utils/helpers');

/**
 * GET /api/posts/:id/comments
 */
async function getComments(req, res, next) {
  try {
    const postId = req.params.id;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(postId).select('_id').lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const { page, limit, skip } = getPagination(req.query, 20, 50);

    const [comments, total] = await Promise.all([
      Comment.find({ post: postId })
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .populate('user', 'name username profilePicture')
        .lean(),
      Comment.countDocuments({ post: postId })
    ]);

    return res.status(200).json({
      success: true,
      comments,
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + comments.length < total
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/posts/:id/comments
 */
async function addComment(req, res, next) {
  try {
    const postId = req.params.id;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await Post.findById(postId).select('_id user').lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const content = String(req.body.content || '').trim();
    const comment = await Comment.create({
      post: postId,
      user: req.user._id,
      content
    });

    if (String(post.user) !== String(req.user._id)) {
      await Notification.create({
        recipient: post.user,
        sender: req.user._id,
        type: 'comment',
        post: post._id
      });
    }

    const populated = await Comment.findById(comment._id)
      .populate('user', 'name username profilePicture')
      .lean();
    const commentCount = await Comment.countDocuments({ post: postId });

    return res.status(201).json({
      success: true,
      message: 'Comment added.',
      comment: populated,
      commentCount
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/comments/:id
 */
async function updateComment(req, res, next) {
  try {
    const commentId = req.params.id;
    if (!isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, message: 'Invalid comment ID.' });
    }

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }

    if (String(comment.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to edit this comment.'
      });
    }

    comment.content = String(req.body.content || '').trim();
    await comment.save();

    const populated = await Comment.findById(comment._id)
      .populate('user', 'name username profilePicture')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Comment updated.',
      comment: populated
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/comments/:id
 */
async function deleteComment(req, res, next) {
  try {
    const commentId = req.params.id;
    if (!isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, message: 'Invalid comment ID.' });
    }

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }

    if (String(comment.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this comment.'
      });
    }

    const postId = comment.post;
    await Comment.deleteOne({ _id: comment._id });
    const commentCount = await Comment.countDocuments({ post: postId });

    return res.status(200).json({
      success: true,
      message: 'Comment deleted.',
      postId,
      commentCount
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getComments,
  addComment,
  updateComment,
  deleteComment
};
