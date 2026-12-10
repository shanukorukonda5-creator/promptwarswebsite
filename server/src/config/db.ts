import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.js';

let memoryServer: MongoMemoryServer | null = null;
let dbMode: 'mongodb_uri' | 'mongodb_memory_server' = 'mongodb_memory_server';
let activeConnectPromise: Promise<void> | null = null;

export function getDbMode() {
  return dbMode;
}

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (activeConnectPromise) {
    return activeConnectPromise;
  }

  activeConnectPromise = (async () => {
    const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
    if (env.mongodbUri && !isTestEnv) {
      try {
        await mongoose.connect(env.mongodbUri, { dbName: 'resqswarm', serverSelectionTimeoutMS: 6000 });
        dbMode = 'mongodb_uri';
        console.log('[DB] Connected to configured MONGODB_URI');
        return;
      } catch (err) {
        if (process.env.VERCEL === '1') {
          throw new Error(
            `Failed to connect to MONGODB_URI on Vercel: ${err instanceof Error ? err.message : String(err)}`
          );
        }
        console.warn('[DB] Failed to connect to MONGODB_URI, falling back to embedded MongoMemoryServer:', err);
      }
    }

    if (process.env.VERCEL === '1') {
      throw new Error(
        'MONGODB_URI environment variable is required when running on Vercel Serverless. Set a free MongoDB Atlas URI in Vercel Project Settings -> Environment Variables.'
      );
    }

    const { MongoMemoryServer: MemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MemoryServer.create({
      instance: { dbName: 'resqswarm' },
    });
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    dbMode = 'mongodb_memory_server';
    console.log('[DB] Connected to embedded MongoMemoryServer (Resilience Mode)');
  })().finally(() => {
    activeConnectPromise = null;
  });

  return activeConnectPromise;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
