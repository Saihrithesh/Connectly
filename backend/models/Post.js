const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    content: {
      type: String,
      default: '',
      trim: true,
      maxlength: [1000, 'Post content cannot exceed 1000 characters']
    },
    image: {
      type: String,
      default: ''
    },
    hashtags: {
      type: [String],
      default: [],
      index: true
    }
  },
  {
    timestamps: true
  }
);

postSchema.index({ user: 1, createdAt: -1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ hashtags: 1, createdAt: -1 });

module.exports = mongoose.model('Post', postSchema);
