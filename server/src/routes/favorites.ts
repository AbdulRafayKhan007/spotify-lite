import { Router } from 'express';
import { z } from 'zod';
import type { FavoritesResponse, TrackResponse } from '../../../shared/types';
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

const addFavoriteSchema = z.object({ trackId: trackIdSchema });
const trackParamsSchema = z.object({ trackId: trackIdSchema });

export const favoritesRouter = Router();
favoritesRouter.use(requireAuth);

favoritesRouter.get('/', async (req, res) => {
  const result = await pool.query<TrackRow>(
    `SELECT ${TRACK_COLUMNS}, true AS is_favorite
     FROM favorites f
     JOIN tracks t ON t.id = f.track_id
     WHERE f.user_id = $1
     ORDER BY f.created_at DESC, t.title ASC`,
    [req.auth!.id],
  );
  res.json({ tracks: result.rows.map(mapTrack) } satisfies FavoritesResponse);
});

favoritesRouter.post('/', async (req, res) => {
  const body = parse(addFavoriteSchema, req.body);
  const userId = req.auth!.id;

  const trackResult = await pool.query<TrackRow>(`SELECT ${TRACK_COLUMNS} FROM tracks t WHERE t.id = $1`, [
    body.trackId,
  ]);
  const trackRow = trackResult.rows[0];
  if (!trackRow) throw new HttpError(404, 'Track not found');

  const inserted = await pool.query(
    'INSERT INTO favorites (user_id, track_id) VALUES ($1, $2) ON CONFLICT (user_id, track_id) DO NOTHING RETURNING track_id',
    [userId, body.trackId],
  );

  res
    .status((inserted.rowCount ?? 0) > 0 ? 201 : 200)
    .json({ track: mapTrack({ ...trackRow, is_favorite: true }) } satisfies TrackResponse);
});

favoritesRouter.delete('/:trackId', async (req, res) => {
  const { trackId } = parse(trackParamsSchema, req.params);
  await pool.query('DELETE FROM favorites WHERE user_id = $1 AND track_id = $2', [req.auth!.id, trackId]);
  res.status(204).send();
});
