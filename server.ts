import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createExpressApp } from './server/app.ts';
import { connectDatabase, disconnectDatabase } from './server/config/database.ts';
import { env } from './server/config/env.ts';
import { expireStaleSessions } from './server/services/sessionService.ts';
import { initSocketServer } from './server/socket/socketHandler.ts';

async function startServer() {
  await connectDatabase();

  const app = createExpressApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  if (env.isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const expirationTimer = setInterval(() => {
    expireStaleSessions().catch((err) => {
      console.error('[ExpirationSweep] Error expiring stale sessions:', err);
    });
  }, 30_000);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`[RelayDesk] Server listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    clearInterval(expirationTimer);
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('[RelayDesk] Fatal startup error:', err);
  process.exit(1);
});
