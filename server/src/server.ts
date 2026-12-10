import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { seedVijayawadaDataset } from './seed/vijayawadaSeed.js';
import { startLiveExecutionTicker } from './services/executionEngine.js';
import { socketBus } from './socket/socketBus.js';
import { createApp, resolveAllowedOrigin } from './app.js';

async function bootstrap() {
  await connectDatabase();
  await seedVijayawadaDataset(false);

  const app = createApp();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: resolveAllowedOrigin(),
      methods: ['GET', 'POST', 'PATCH'],
    },
  });

  socketBus.attach(io);

  io.on('connection', (socket) => {
    socket.emit('system:connected', {
      message: 'Connected to ResQSwarm AI Real-Time Telemetry Bus',
      timestamp: new Date().toISOString(),
    });
  });

  startLiveExecutionTicker();

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[ResQSwarm Server] Running on http://0.0.0.0:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Failed]', err);
  process.exit(1);
});
