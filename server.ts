import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createExpressApp } from './server/app.ts';
import { connectDatabase, disconnectDatabase } from './server/config/database.ts';
import { env } from './server/config/env.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import { expireStaleSessions } from './server/services/sessionService.ts';
import { initSocketServer } from './server/socket/socketHandler.ts';

async function startServer() {
  await connectDatabase();

  const app = createExpressApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const hasBuild = fs.existsSync(distIndex);
  const serveBuild = hasBuild && (env.isProduction || process.env.RENDER === 'true');

  if (serveBuild) {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );

    app.get('/assets/*', (_req, res) => {
      res.status(404).type('text/plain').send('Asset not found');
    });

    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    if (env.isProduction || process.env.RENDER === 'true') {
      console.error(
        '[RelayDesk] No production build found at dist/index.html. Run "npm run build" before starting the server.'
      );
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use(errorHandler);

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
