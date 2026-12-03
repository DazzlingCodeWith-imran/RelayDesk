import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { apiLimiter } from './middleware/rateLimiter.ts';
import authRoutes from './routes/authRoutes.ts';
import desktopAgentRoutes from './routes/desktopAgentRoutes.ts';
import sessionRoutes from './routes/sessionRoutes.ts';
import webrtcRoutes from './routes/webrtcRoutes.ts';

export function createExpressApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin) || !env.isProduction) {
          return callback(null, true);
        }
        return callback(new Error('Origin not permitted by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'RelayDesk API',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/webrtc', webrtcRoutes);
  app.use('/api/desktop-agent', desktopAgentRoutes);

  app.use('/api/*', notFoundHandler);
  app.use(errorHandler);

  return app;
}
