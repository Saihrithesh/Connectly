const User = require('../models/User');
const Post = require('../models/Post');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');
const { signToken, setAuthCookie, clearAuthCookie } = require('../middleware/authMiddleware');

/**
 * POST /api/auth/register
 */
async function register(req, res, next) {
  try {
    const { name, username, email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedUsername = String(username).trim().toLowerCase();

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }]
    }).lean();

    if (existingUser) {
      const field = existingUser.email === normalizedEmail ? 'email' : 'username';
      return res.status(409).json({
        success: false,
        message:
          field === 'email'
            ? 'An account with this email already exists.'
            : 'This username is already taken.'
      });
    }

    const user = await User.create({
      name: String(name).trim(),
      username: normalizedUsername,
      email: normalizedEmail,
      password
    });

    const token = signToken(user._id);
    setAuthCookie(res, token);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      user: user.toPublicJSON()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const rawIdentifier = req.body.identifier || req.body.email || req.body.username || '';
    const identifier = String(rawIdentifier).trim().toLowerCase();
    const { password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email/username and password are required.'
      });
    }

    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }]
    }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please check your email/username and password.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please check your email/username and password.'
      });
    }

    const token = signToken(user._id);
    setAuthCookie(res, token);

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      user: user.toPublicJSON()
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/logout
 */
async function logout(_req, res) {
  clearAuthCookie(res);
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res, next) {
  try {
    const userId = req.user._id;
    const [postsCount, followersCount, followingCount, unreadNotifications] = await Promise.all([
      Post.countDocuments({ user: userId }),
      Follow.countDocuments({ following: userId }),
      Follow.countDocuments({ follower: userId }),
      Notification.countDocuments({ recipient: userId, isRead: false })
    ]);

    return res.status(200).json({
      success: true,
      user: {
        ...req.user.toPublicJSON(),
        postsCount,
        followersCount,
        followingCount,
        unreadNotifications
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  logout,
  getMe
};
