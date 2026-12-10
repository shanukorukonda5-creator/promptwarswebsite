import type { IncomingMessage, ServerResponse } from 'node:http';
import { connectDatabase } from '../server/src/config/db.js';
import { seedVijayawadaDataset } from '../server/src/seed/vijayawadaSeed.js';
import { createApp } from '../server/src/app.js';

const app = createApp();
let initializedPromise: Promise<void> | null = null;

async function ensureReady(): Promise<void> {
  if (!initializedPromise) {
    initializedPromise = (async () => {
      await connectDatabase();
      await seedVijayawadaDataset(false);
    })().catch((err) => {
      initializedPromise = null;
      throw err;
    });
  }
  await initializedPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ensureReady();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
