import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.ts';

let memoryServer: MongoMemoryServer | null = null;

export async function connectDatabase(): Promise<{ mode: 'external' | 'embedded' }> {
  mongoose.set('strictQuery', true);

  if (env.mongoUri) {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log('[Database] Connected to external MongoDB cluster');
    return { mode: 'external' };
  }

  memoryServer = await MongoMemoryServer.create({
    instance: {
      dbName: 'relaydesk',
    },
  });
  const uri = memoryServer.getUri();
  await mongoose.connect(uri);
  console.log('[Database] Connected to embedded MongoDB instance (set MONGODB_URI for external persistence)');
  return { mode: 'embedded' };
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
