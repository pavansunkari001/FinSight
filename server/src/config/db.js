import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;

export const getDbStatus = () => {
  const readyState = mongoose.connection.readyState;
  return {
    state: READY_STATE_LABELS[readyState] || 'unknown',
    isConnected: readyState === 1,
    name: readyState === 1 ? mongoose.connection.name : null,
    host: readyState === 1 ? mongoose.connection.host : null,
  };
};

const attachListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    console.log(`✅ MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('⚠️  MongoDB disconnected');
  });

  mongoose.connection.on('error', (error) => {
    console.error('❌ MongoDB connection error:', error.message);
  });
};

export const connectDB = async () => {
  const uri = env.mongodbUri?.trim();

  if (!uri || uri.includes('<username>') || uri.includes('<cluster-url>')) {
    console.warn(
      '⚠️  MONGODB_URI is not configured yet. Set a valid MongoDB Atlas URI in server/.env to enable database features.'
    );
    return false;
  }

  attachListeners();

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    return true;
  } catch (error) {
    console.error('❌ Failed to connect to MongoDB Atlas:', error.message);
    console.error(
      '💡 Check: (1) MONGODB_URI credentials & database name, (2) Atlas Network Access IP allowlist, (3) URL-encoded special characters in password.'
    );
    return false;
  }
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
