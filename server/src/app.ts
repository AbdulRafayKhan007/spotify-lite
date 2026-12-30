import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { config } from './config';
import { pool } from './db/pool';
import { authRouter } from './routes/auth';
import { favoritesRouter } from './routes/favorites';
import { historyRouter } from './routes/history';
import { playlistsRouter } from './routes/playlists';
import { recommendationsRouter } from './routes/recommendations';
import { tracksRouter } from './routes/tracks';
import { HttpError, pgErrorCode } from './utils/http';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    cors({
      origin: config.corsOrigins.includes('*') ? '*' : config.corsOrigins,
      methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Range'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'up' });
    } catch {
      res.status(503).json({ status: 'error', database: 'down' });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/tracks', tracksRouter);
  app.use('/api/playlists', playlistsRouter);
  app.use('/api/favorites', favoritesRouter);
  app.use('/api/history', historyRouter);
  app.use('/api/recommendations', recommendationsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({
        error: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
      return;
    }

    const type = err && typeof err === 'object' && 'type' in err ? (err as { type?: unknown }).type : undefined;
    if (type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
    if (type === 'entity.too.large') {
      res.status(413).json({ error: 'Request body is too large' });
      return;
    }
    if (pgErrorCode(err) === '22P02') {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    console.error('[unhandled error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
