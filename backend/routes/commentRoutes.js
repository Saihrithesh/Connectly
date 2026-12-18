const express = require('express');
const { body } = require('express-validator');
const { updateComment, deleteComment } = require('../controllers/commentController');
const { protect } = require('../middleware/authMiddleware');
const handleValidationErrors = require('../middleware/validateMiddleware');

const router = express.Router();

const commentValidation = [
  body('content')
    .trim()
    .notEmpty()
    .withMessage('Comment cannot be empty.')
    .isLength({ max: 500 })
    .withMessage('Comment cannot exceed 500 characters.')
];

router.put('/:id', protect, commentValidation, handleValidationErrors, updateComment);
router.delete('/:id', protect, deleteComment);

module.exports = router;
