import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { env } from './config/env.js';
import {
  generalApiLimiter,
  heavySwarmLimiter,
  sanitizeInputMiddleware,
} from './middleware/security.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';
import { supplyRouter } from './routes/supplyRoutes.js';
import { fleetRouter } from './routes/fleetRoutes.js';
import { swarmRouter } from './routes/swarmRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';

export function resolveAllowedOrigin(): string | string[] | boolean {
  if (env.nodeEnv !== 'production') return true;
  const origins = [process.env.CLIENT_ORIGIN, process.env.RENDER_EXTERNAL_URL].filter(
    (o): o is string => Boolean(o && o.trim())
  );
  return origins.length > 0 ? origins : true;
}

function findClientDistDir(): string | null {
  if (process.env.VERCEL === '1') return null;
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, '../../../client/dist'),
    path.resolve(currentDir, '../../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
  ];
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) || null;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );
  app.use(compression());
  app.use(
    cors({
      origin: resolveAllowedOrigin(),
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '512kb' }));
  app.use(sanitizeInputMiddleware);
  app.use('/api', generalApiLimiter);
  app.use('/api/agents/activate', heavySwarmLimiter);
  app.use('/api/simulations/run', heavySwarmLimiter);

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.use('/api', dashboardRouter);
  app.use('/api/supply', supplyRouter);
  app.use('/api/fleet', fleetRouter);
  app.use('/api', swarmRouter);
  app.use('/api/reports', reportRouter);

  // Serve built React SPA when deployed as a unified Node service (e.g. Render)
  const clientDist = findClientDistDir();
  if (clientDist) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (env.nodeEnv !== 'test') {
      console.error('[Server Error]', err);
    }
    const safeMessage =
      env.nodeEnv === 'production' ? 'An unexpected server error occurred.' : err.message || 'Internal Server Error';
    res.status(500).json({ error: safeMessage });
  });

  return app;
}
