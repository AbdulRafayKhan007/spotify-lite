import { Router } from 'express';
import { z } from 'zod';
import type { HistoryResponse } from '../../../shared/types';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { HttpError, parse } from '../utils/http';
import { mapTrack, TRACK_COLUMNS, type TrackRow } from '../utils/mappers';

const trackIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9-]+$/, 'Invalid track id');

const recordSchema = z.object({ trackId: trackIdSchema });
const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const historyRouter = Router();
historyRouter.use(requireAuth);

historyRouter.post('/', async (req, res) => {
  const body = parse(recordSchema, req.body);
  const userId = req.auth!.id;

  const track = await pool.query('SELECT id FROM tracks WHERE id = $1', [body.trackId]);
  if ((track.rowCount ?? 0) === 0) throw new HttpError(404, 'Track not found');

  const result = await pool.query<{ played_at: Date | string }>(
    'INSERT INTO history (user_id, track_id) VALUES ($1, $2) RETURNING played_at',
    [userId, body.trackId],
  );
  const playedAt = result.rows[0].played_at;
  res.status(201).json({
    playedAt: playedAt instanceof Date ? playedAt.toISOString() : new Date(playedAt).toISOString(),
  });
});

historyRouter.get('/', async (req, res) => {
  const query = parse(listQuerySchema, req.query);
  const userId = req.auth!.id;

  // One row per track: the most recent play, plus how many times it was played.
  const result = await pool.query<TrackRow & { played_at: Date | string; play_count: number }>(
    `WITH recent AS (
       SELECT track_id, MAX(played_at) AS played_at, COUNT(*)::int AS play_count
       FROM history
       WHERE user_id = $1
       GROUP BY track_id
     )
     SELECT ${TRACK_COLUMNS}, recent.played_at, recent.play_count,
            COALESCE(f.user_id IS NOT NULL, false) AS is_favorite
     FROM recent
     JOIN tracks t ON t.id = recent.track_id
     LEFT JOIN favorites f ON f.track_id = t.id AND f.user_id = $1::uuid
     ORDER BY recent.played_at DESC, t.title ASC
     LIMIT $2`,
    [userId, query.limit],
  );

  res.json({
    entries: result.rows.map((row) => ({
      track: mapTrack(row),
      playedAt: row.played_at instanceof Date ? row.played_at.toISOString() : new Date(row.played_at).toISOString(),
      playCount: row.play_count,
    })),
  } satisfies HistoryResponse);
});
