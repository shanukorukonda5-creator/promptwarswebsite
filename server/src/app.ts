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

export function createApp() {
  const app = express();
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
      origin: env.nodeEnv === 'production' ? env.clientOrigin : true,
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
