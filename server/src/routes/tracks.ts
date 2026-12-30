import fs from 'node:fs';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type { GenresResponse, TrackListResponse, TrackResponse } from '../../../shared/types';
import { config } from '../config';
import { pool } from '../db/pool';
import { optionalAuth } from '../middleware/auth';
import { HttpError, parse } from '../utils/http';
import { mapTrack, TRACK_COLUMNS, type TrackRow } from '../utils/mappers';

const listQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search term is too long').optional(),
  genre: z.string().trim().max(50, 'Genre name is too long').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const paramsSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, 'Invalid track id')
    .max(80),
});

export const tracksRouter = Router();

tracksRouter.get('/', optionalAuth, async (req, res) => {
  const query = parse(listQuerySchema, req.query);
  const userId = req.auth?.id ?? null;

  // Count uses $1..$n for filters; the list query uses $1 for the user id,
  // so its filter placeholders start at $2.
  const countConditions: string[] = [];
  const listConditions: string[] = [];
  const filterValues: unknown[] = [];

  if (query.search) {
    filterValues.push(`%${query.search}%`);
    const countPlaceholder = `$${filterValues.length}`;
    const listPlaceholder = `$${filterValues.length + 1}`;
    const searchMatch = (p: string) => `(t.title ILIKE ${p} OR t.artist ILIKE ${p} OR t.genre ILIKE ${p})`;
    countConditions.push(searchMatch(countPlaceholder));
    listConditions.push(searchMatch(listPlaceholder));
  }
  if (query.genre) {
    filterValues.push(query.genre);
    countConditions.push(`LOWER(t.genre) = LOWER($${filterValues.length})`);
    listConditions.push(`LOWER(t.genre) = LOWER($${filterValues.length + 1})`);
  }
  const countWhere = countConditions.length > 0 ? `WHERE ${countConditions.join(' AND ')}` : '';
  const listWhere = listConditions.length > 0 ? `WHERE ${listConditions.join(' AND ')}` : '';

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM tracks t ${countWhere}`,
    filterValues,
  );

  const limitParam = filterValues.length + 2;
  const offsetParam = filterValues.length + 3;
  const rows = await pool.query<TrackRow>(
    `SELECT ${TRACK_COLUMNS}, COALESCE(f.user_id IS NOT NULL, false) AS is_favorite
     FROM tracks t
     LEFT JOIN favorites f ON f.track_id = t.id AND f.user_id = $1::uuid
     ${listWhere}
     ORDER BY t.featured DESC, t.title ASC
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    [userId, ...filterValues, query.limit, query.offset],
  );

  res.json({
    tracks: rows.rows.map(mapTrack),
    total: countResult.rows[0]?.total ?? 0,
  } satisfies TrackListResponse);
});

tracksRouter.get('/genres', async (_req, res) => {
  const result = await pool.query<{ name: string; track_count: number }>(
    `SELECT genre AS name, COUNT(*)::int AS track_count
     FROM tracks
     GROUP BY genre
     ORDER BY genre ASC`,
  );
  res.json({
    genres: result.rows.map((row) => ({ name: row.name, trackCount: row.track_count })),
  } satisfies GenresResponse);
});

tracksRouter.get('/:id', optionalAuth, async (req, res) => {
  const { id } = parse(paramsSchema, req.params);
  const result = await pool.query<TrackRow>(
    `SELECT ${TRACK_COLUMNS}, COALESCE(f.user_id IS NOT NULL, false) AS is_favorite
     FROM tracks t
     LEFT JOIN favorites f ON f.track_id = t.id AND f.user_id = $1::uuid
     WHERE t.id = $2`,
    [req.auth?.id ?? null, id],
  );
  const row = result.rows[0];
  if (!row) throw new HttpError(404, 'Track not found');
  res.json({ track: mapTrack(row) } satisfies TrackResponse);
});

tracksRouter.get('/:id/cover.png', async (req, res) => {
  const { id } = parse(paramsSchema, req.params);
  const result = await pool.query<{ cover_file: string }>('SELECT cover_file FROM tracks WHERE id = $1', [id]);
  const row = result.rows[0];
  if (!row) throw new HttpError(404, 'Track not found');

  const filePath = path.join(config.mediaDir, 'covers', path.basename(row.cover_file));
  if (!fs.existsSync(filePath)) throw new HttpError(404, 'Cover art not found');

  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.type(path.extname(row.cover_file).toLowerCase() === '.jpg' ? 'jpeg' : 'png');
  res.sendFile(filePath);
});

function sendRangeNotSatisfiable(res: Response, size: number): void {
  res.setHeader('Content-Range', `bytes */${size}`);
  res.status(416).json({ error: 'Requested range is not satisfiable' });
}

tracksRouter.get(
  '/:id/stream',
  async (req: Request, res: Response, next: NextFunction) => {
    const { id } = parse(paramsSchema, req.params);
    const result = await pool.query<{ audio_file: string }>('SELECT audio_file FROM tracks WHERE id = $1', [id]);
    const row = result.rows[0];
    if (!row) throw new HttpError(404, 'Track not found');

    const filePath = path.join(config.mediaDir, 'audio', path.basename(row.audio_file));
    let size: number;
    try {
      size = (await fs.promises.stat(filePath)).size;
    } catch {
      throw new HttpError(404, 'Audio file not found');
    }

    const extension = path.extname(row.audio_file).toLowerCase();
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', extension === '.m4a' ? 'audio/mp4' : 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const rangeHeader = req.headers.range;
    if (!rangeHeader) {
      res.setHeader('Content-Length', String(size));
      if (req.method === 'HEAD') {
        res.status(200).end();
        return;
      }
      const stream = fs.createReadStream(filePath);
      stream.on('error', (error) => {
        if (!res.headersSent) next(error);
        else res.destroy(error);
      });
      stream.pipe(res);
      return;
    }

    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === '' && match[2] === '')) {
      sendRangeNotSatisfiable(res, size);
      return;
    }

    let start: number;
    let end: number;
    if (match[1] === '') {
      const suffixLength = Number(match[2]);
      if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
        sendRangeNotSatisfiable(res, size);
        return;
      }
      start = Math.max(size - suffixLength, 0);
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        sendRangeNotSatisfiable(res, size);
        return;
      }
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    res.setHeader('Content-Length', String(chunkSize));

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', (error) => {
      if (!res.headersSent) next(error);
      else res.destroy(error);
    });
    stream.pipe(res);
  },
);
