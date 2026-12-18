const express = require('express');
const { body } = require('express-validator');
const {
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
} = require('../controllers/userController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');
const handleValidationErrors = require('../middleware/validateMiddleware');

const router = express.Router();

const updateProfileValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage('Full name must be between 2 and 60 characters.'),
  body('username')
    .optional()
    .trim()
    .isLength({ min: 3, max: 24 })
    .withMessage('Username must be between 3 and 24 characters.')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username may only contain letters, numbers, and underscores.'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Bio cannot exceed 200 characters.'),
  body('location')
    .optional()
    .trim()
    .isLength({ max: 80 })
    .withMessage('Location cannot exceed 80 characters.'),
  body('website')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 150 })
    .withMessage('Website URL cannot exceed 150 characters.')
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Website must start with http:// or https://')
];

const changePasswordValidation = [
  body('currentPassword').notEmpty().withMessage('Current password is required.'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long.')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
    .withMessage('New password must include uppercase, lowercase, and a number.'),
  body('confirmPassword').custom((value, { req }) => {
    if (value !== req.body.newPassword) {
      throw new Error('New passwords do not match.');
    }
    return true;
  })
];

router.get('/search', optionalAuth, searchUsers);
router.get('/suggestions', optionalAuth, getSuggestedUsers);

router.put(
  '/profile',
  protect,
  upload.fields([
    { name: 'profilePicture', maxCount: 1 },
    { name: 'coverImage', maxCount: 1 }
  ]),
  updateProfileValidation,
  handleValidationErrors,
  updateProfile
);

router.put('/password', protect, changePasswordValidation, handleValidationErrors, changePassword);
router.delete('/account', protect, deleteAccount);

router.get('/:username', optionalAuth, getUserProfile);
router.get('/:id/followers', optionalAuth, getFollowers);
router.get('/:id/following', optionalAuth, getFollowing);
router.post('/:id/follow', protect, followUser);
router.delete('/:id/follow', protect, unfollowUser);

module.exports = router;
