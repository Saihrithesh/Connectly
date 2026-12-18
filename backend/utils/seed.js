const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const connectDB = require('../config/db');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Like = require('../models/Like');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');
const { extractHashtags } = require('./helpers');

async function seedDatabase() {
  await connectDB();

  console.log('Clearing existing collections...');
  await Promise.all([
    Notification.deleteMany({}),
    Follow.deleteMany({}),
    Like.deleteMany({}),
    Comment.deleteMany({}),
    Post.deleteMany({}),
    User.deleteMany({})
  ]);

  console.log('Creating demo users...');
  const demoUsersData = [
    {
      name: 'Maya Lin',
      username: 'mayalin',
      email: 'maya@connectly.dev',
      password: 'Password123',
      bio: 'Product Designer crafting calm interfaces & design systems. Coffee enthusiast.',
      location: 'San Francisco, CA',
      website: 'https://mayalin.design',
      coverImage: '/assets/demo/cover-gradient.svg'
    },
    {
      name: 'Alex Rivera',
      username: 'alexrivera',
      email: 'alex@connectly.dev',
      password: 'Password123',
      bio: 'Full-stack engineer building open-source web tools with Node.js & MongoDB.',
      location: 'Austin, TX',
      website: 'https://alexrivera.dev',
      coverImage: '/assets/demo/cover-gradient.svg'
    },
    {
      name: 'Priya Nair',
      username: 'priyanair',
      email: 'priya@connectly.dev',
      password: 'Password123',
      bio: 'Trail runner, landscape photographer, and weekend baker.',
      location: 'Seattle, WA',
      website: 'https://priyanair.photo'
    },
    {
      name: 'Liam Carter',
      username: 'liamcarter',
      email: 'liam@connectly.dev',
      password: 'Password123',
      bio: 'Indie maker shipping small software products & writing about UX.',
      location: 'New York, NY',
      website: 'https://liamcarter.co'
    },
    {
      name: 'Sofia Chen',
      username: 'sofiachen',
      email: 'sofia@connectly.dev',
      password: 'Password123',
      bio: 'Frontend architect exploring vanilla JS, CSS Grid, and web performance.',
      location: 'Toronto, Canada',
      website: 'https://sofiachen.io'
    }
  ];

  const users = [];
  for (const data of demoUsersData) {
    const user = await User.create(data);
    users.push(user);
  }

  const [maya, alex, priya, liam, sofia] = users;

  console.log('Creating follow relationships...');
  const followPairs = [
    [maya, alex],
    [maya, priya],
    [maya, sofia],
    [alex, maya],
    [alex, liam],
    [priya, maya],
    [priya, sofia],
    [liam, alex],
    [liam, maya],
    [sofia, maya],
    [sofia, alex]
  ];

  await Follow.insertMany(
    followPairs.map(([follower, following]) => ({
      follower: follower._id,
      following: following._id
    }))
  );

  console.log('Creating demo posts...');
  const now = Date.now();
  const minutesAgo = (m) => new Date(now - m * 60 * 1000);

  const rawPosts = [
    {
      user: maya._id,
      content:
        'Just wrapped up our new typography & spacing tokens for Connectly! Keeping surfaces light and accents focused makes every interaction feel effortless. #design #uiux #designsystems',
      image: '/assets/demo/post-design.svg',
      createdAt: minutesAgo(35),
      updatedAt: minutesAgo(35)
    },
    {
      user: alex._id,
      content:
        'Shipped end-to-end integration tests for the REST API today — JWT cookies, compound indexes on Likes & Follows, and clean MongoDB aggregations. #webdev #nodejs #mongodb',
      image: '/assets/demo/post-code.svg',
      createdAt: minutesAgo(95),
      updatedAt: minutesAgo(95)
    },
    {
      user: priya._id,
      content:
        'Caught the last light over the ridge after a 10km trail run. Nothing beats crisp mountain air after a week of screen time. #photography #nature #outdoors',
      image: '/assets/demo/post-nature.svg',
      createdAt: minutesAgo(180),
      updatedAt: minutesAgo(180)
    },
    {
      user: sofia._id,
      content:
        'Reminder that vanilla JavaScript + modern CSS Grid can take you remarkably far with zero bundle bloat. Keep your architecture modular and your state predictable. #javascript #webdev #frontend',
      image: '',
      createdAt: minutesAgo(260),
      updatedAt: minutesAgo(260)
    },
    {
      user: liam._id,
      content:
        'Launched a tiny side project this morning after 3 weekends of focused building. Small, useful tools beat over-engineered roadmaps every single time. #indiehacker #product #startup',
      image: '',
      createdAt: minutesAgo(420),
      updatedAt: minutesAgo(420)
    },
    {
      user: maya._id,
      content:
        'Quick tip for UI designers: test your empty states and loading skeletons as early as your happy paths. That is where trust is won. #uiux #product #design',
      image: '',
      createdAt: minutesAgo(720),
      updatedAt: minutesAgo(720)
    }
  ];

  const posts = await Post.insertMany(
    rawPosts.map((p) => ({
      ...p,
      hashtags: extractHashtags(p.content)
    }))
  );

  console.log('Creating demo likes & comments...');
  const likePairs = [
    [posts[0], alex],
    [posts[0], priya],
    [posts[0], sofia],
    [posts[1], maya],
    [posts[1], liam],
    [posts[1], sofia],
    [posts[2], maya],
    [posts[2], alex],
    [posts[3], maya],
    [posts[4], alex]
  ];

  await Like.insertMany(
    likePairs.map(([post, user]) => ({
      post: post._id,
      user: user._id
    }))
  );

  await Comment.insertMany([
    {
      post: posts[0]._id,
      user: alex._id,
      content: 'The purple-blue accent palette looks super crisp! Love the card spacing.'
    },
    {
      post: posts[0]._id,
      user: sofia._id,
      content: 'Totally agree — subtle grey surfaces make content stand out without harsh borders.'
    },
    {
      post: posts[1]._id,
      user: maya._id,
      content: 'Compound unique indexes on Likes and Follows is such a clean way to guard integrity.'
    },
    {
      post: posts[2]._id,
      user: maya._id,
      content: 'Those colors are unreal! Which trail was this?'
    },
    {
      post: posts[3]._id,
      user: alex._id,
      content: 'ES6 modules + Fetch API keep the frontend super snappy.'
    }
  ]);

  console.log('Creating demo notifications...');
  await Notification.insertMany([
    {
      recipient: maya._id,
      sender: alex._id,
      type: 'like',
      post: posts[0]._id,
      isRead: false
    },
    {
      recipient: maya._id,
      sender: sofia._id,
      type: 'comment',
      post: posts[0]._id,
      isRead: false
    },
    {
      recipient: maya._id,
      sender: liam._id,
      type: 'follow',
      isRead: true
    },
    {
      recipient: alex._id,
      sender: maya._id,
      type: 'comment',
      post: posts[1]._id,
      isRead: false
    }
  ]);

  console.log('Seed completed successfully!');
  console.log('Demo login credentials (all users share password: Password123):');
  console.log('  - maya@connectly.dev (username: mayalin)');
  console.log('  - alex@connectly.dev (username: alexrivera)');
  console.log('  - priya@connectly.dev (username: priyanair)');
  console.log('  - liam@connectly.dev (username: liamcarter)');
  console.log('  - sofia@connectly.dev (username: sofiachen)');
  process.exit(0);
}

seedDatabase().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
