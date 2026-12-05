import mongoose from 'mongoose';
import { MongoClient } from 'mongodb';

/**
 * Native MongoDB client used by Better Auth (via the mongodb adapter).
 * Created eagerly so the adapter can be configured at import time;
 * `connectDB()` opens the connection alongside Mongoose's.
 * Both point at the same MONGO_URI / database as the Mongoose models.
 */
export const mongoClient = new MongoClient(process.env.MONGO_URI);
export const authDb = mongoClient.db();

const connectDB = async () => {
  try {
    const [conn] = await Promise.all([
      mongoose.connect(process.env.MONGO_URI),
      mongoClient.connect(),
    ]);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
};

export default connectDB;
