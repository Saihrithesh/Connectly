const express = require('express');
const { body } = require('express-validator');
const {
  createPost,
  getFeed,
  getExplorePosts,
  getTrendingHashtags,
  getPostById,
  updatePost,
  deletePost,
  likePost,
  unlikePost
} = require('../controllers/postController');
const { getComments, addComment } = require('../controllers/commentController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');
const handleValidationErrors = require('../middleware/validateMiddleware');

const router = express.Router();

const postContentValidation = [
  body('content')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Post content cannot exceed 1000 characters.')
];

const commentValidation = [
  body('content')
    .trim()
    .notEmpty()
    .withMessage('Comment cannot be empty.')
    .isLength({ max: 500 })
    .withMessage('Comment cannot exceed 500 characters.')
];

router.get('/feed', protect, getFeed);
router.get('/explore', optionalAuth, getExplorePosts);
router.get('/trending-hashtags', optionalAuth, getTrendingHashtags);

router.post('/', protect, upload.single('image'), postContentValidation, handleValidationErrors, createPost);
router.get('/:id', optionalAuth, getPostById);
router.put('/:id', protect, upload.single('image'), postContentValidation, handleValidationErrors, updatePost);
router.delete('/:id', protect, deletePost);

router.post('/:id/like', protect, likePost);
router.delete('/:id/like', protect, unlikePost);

router.get('/:id/comments', optionalAuth, getComments);
router.post('/:id/comments', protect, commentValidation, handleValidationErrors, addComment);

module.exports = router;
