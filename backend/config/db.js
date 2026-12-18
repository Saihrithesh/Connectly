const mongoose = require('mongoose');

/**
 * Connect to MongoDB using the configured MONGODB_URI.
 * @param {string} [uri] - Optional connection string override (useful for tests).
 * @returns {Promise<typeof mongoose>}
 */
async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/connectly';

  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  }

  return conn;
}

module.exports = connectDB;
