# Connectly — Modern Social Media Platform

Connectly is a full-stack social media web application built with **HTML5, CSS3, Vanilla JavaScript (ES6+)** on the frontend and **Node.js, Express.js, MongoDB, and Mongoose** on the backend.

## Features

- **Authentication & Security**: User registration and login (email or username), bcrypt password hashing, HTTP-only JWT cookies, rate-limiting, Helmet security headers, and `express-validator` request validation.
- **User Profiles**: Customizable bio, location, website, profile picture, and cover image; follower/following modals; follow/unfollow controls.
- **Posts & Media**: Full CRUD for posts with hashtag extraction (`#topic`) and image uploads (Cloudinary in production with local `backend/uploads/` fallback).
- **Likes & Comments**: Dedicated `Likes` and `Comments` MongoDB collections with unique compound indexes to prevent duplicates, plus inline comment editing and deletion.
- **Personalized Home Feed**: Chronological feed of posts from followed users and yourself, with pagination (`Load More`), loading skeletons, and empty states.
- **Explore & Debounced Search**: Search users by username or full name, browse trending hashtags, and discover popular community posts.
- **Notifications**: Real-time unread notification counter and dedicated notifications feed for likes, comments, and new followers (excluding self-interactions).
- **Settings & Account Lifecycle**: Edit profile, change password, logout, and permanent account deletion with cascading cleanup.
- **Responsive UI**: Three-column desktop layout and mobile-friendly top bar, collapsible drawer, and bottom navigation bar.

---

## Project Structure

```text
Connectly/
├── frontend/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── feed.html
│   ├── explore.html
│   ├── profile.html
│   ├── notifications.html
│   ├── settings.html
│   ├── css/styles.css
│   ├── js/
│   │   ├── api.js
│   │   ├── auth.js
│   │   ├── icons.js
│   │   ├── layout.js
│   │   ├── postCard.js
│   │   ├── utils.js
│   │   └── pages/
│   └── assets/demo/
├── backend/
│   ├── config/
│   │   ├── db.js
│   │   └── cloudinary.js
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── tests/
│   │   └── api.test.js
│   ├── uploads/
│   ├── utils/
│   └── server.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Setup & Installation

### Prerequisites
- **Node.js** v18+ (tested on v22.17.1)
- **MongoDB** (local MongoDB Server or MongoDB Atlas URI)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and update values as needed:
```bash
cp .env.example .env
```

Environment variables:
- `PORT`: Server port (default `5000`)
- `NODE_ENV`: `development` or `production`
- `CLIENT_URL`: Allowed CORS origin (default `http://localhost:5000`)
- `MONGODB_URI`: MongoDB connection string (e.g. `mongodb://127.0.0.1:27017/connectly`)
- `JWT_SECRET`: Strong random secret for signing JWTs
- `JWT_EXPIRES_IN`: Token lifetime (default `7d`)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Optional; leave blank to use local storage in `backend/uploads/`.

### 3. Seed Demo Data (Optional)
```bash
npm run seed
```
Demo accounts created (all use password `Password123`):
- `maya@connectly.dev` (`@mayalin`)
- `alex@connectly.dev` (`@alexrivera`)
- `priya@connectly.dev` (`@priyanair`)
- `liam@connectly.dev` (`@liamcarter`)
- `sofia@connectly.dev` (`@sofiachen`)

### 4. Start the Application
```bash
npm start
```
Then open `http://localhost:5000` in your browser.

### 5. Run Automated Tests
```bash
npm test
```

---

## REST API Documentation

### Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register user and set HTTP-only JWT cookie |
| `POST` | `/api/auth/login` | Public | Log in via email or username |
| `POST` | `/api/auth/logout` | Public | Clear authentication cookie |
| `GET` | `/api/auth/me` | Protected | Get current user profile and summary counts |

### Users & Follows
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users/search?q=...` | Optional | Search users by username or full name |
| `GET` | `/api/users/suggestions` | Optional | Get suggested users to follow |
| `PUT` | `/api/users/profile` | Protected | Update profile info & avatar/cover images |
| `PUT` | `/api/users/password` | Protected | Change account password |
| `DELETE` | `/api/users/account` | Protected | Delete account and cascade-clean data |
| `GET` | `/api/users/:username` | Optional | View user profile, stats, and posts |
| `GET` | `/api/users/:id/followers` | Optional | List user's followers |
| `GET` | `/api/users/:id/following` | Optional | List accounts user follows |
| `POST` | `/api/users/:id/follow` | Protected | Follow a user |
| `DELETE` | `/api/users/:id/follow` | Protected | Unfollow a user |

### Posts & Likes
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/posts` | Protected | Create post (text + optional image upload) |
| `GET` | `/api/posts/feed` | Protected | Paginated personalized feed |
| `GET` | `/api/posts/explore` | Optional | Explore posts by hashtag, query, or popularity |
| `GET` | `/api/posts/trending-hashtags` | Optional | Top hashtags by usage |
| `GET` | `/api/posts/:id` | Optional | Get single post details |
| `PUT` | `/api/posts/:id` | Protected (Owner) | Edit post content/image |
| `DELETE` | `/api/posts/:id` | Protected (Owner) | Delete post and associated likes/comments |
| `POST` | `/api/posts/:id/like` | Protected | Like a post (prevents duplicates) |
| `DELETE` | `/api/posts/:id/like` | Protected | Unlike a post |

### Comments
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/posts/:id/comments` | Optional | Get comments for a post |
| `POST` | `/api/posts/:id/comments` | Protected | Add a comment to a post |
| `PUT` | `/api/comments/:id` | Protected (Owner) | Edit own comment |
| `DELETE` | `/api/comments/:id` | Protected (Owner) | Delete own comment |

### Notifications
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Protected | List notifications and unread count |
| `PATCH` | `/api/notifications/:id/read` | Protected | Mark one notification as read |
| `PATCH` | `/api/notifications/read-all` | Protected | Mark all notifications as read |

---

## Testing Checklist

- [x] User registration and login (email & username)
- [x] Invalid credentials rejection (`401`)
- [x] Duplicate email/username registration rejection (`409`)
- [x] Profile editing & avatar/cover uploads
- [x] Post creation, editing, deletion, and image uploading
- [x] Like / unlike & duplicate like prevention
- [x] Adding, editing, and deleting comments with ownership enforcement
- [x] Follow / unfollow, self-follow & duplicate follow prevention
- [x] Personalized home feed & pagination
- [x] Debounced user & hashtag search
- [x] Notifications generation & read status (excluding self-interactions)
- [x] Protected route enforcement (`401`) & unauthorized modification blocking (`403`)
- [x] Account password change & cascading account deletion
- [x] Responsive desktop (3-column) and mobile (bottom nav + drawer) layout
# Connectly
