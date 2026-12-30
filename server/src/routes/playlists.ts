import { Router } from 'express';
import { z } from 'zod';
import type { PlaylistListResponse, PlaylistResponse } from '../../../shared/types';
import { pool, withTransaction } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { HttpError, parse, pgErrorCode } from '../utils/http';
import { mapPlaylist, mapTrack, TRACK_COLUMNS, type PlaylistRow, type TrackRow } from '../utils/mappers';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TRACK_ID_REGEX = /^[a-z0-9-]+$/;

const idParamsSchema = z.object({ id: z.string().regex(UUID_REGEX, 'Invalid playlist id') });
const playlistParamsSchema = z.object({
  id: z.string().regex(UUID_REGEX, 'Invalid playlist id'),
  trackId: z.string().trim().regex(TRACK_ID_REGEX, 'Invalid track id').max(80),
});

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Playlist name is required')
    .max(80, 'Playlist name must be at most 80 characters'),
  description: z.string().trim().max(300, 'Description must be at most 300 characters').optional(),
});

const updateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Playlist name is required')
      .max(80, 'Playlist name must be at most 80 characters')
      .optional(),
    description: z.string().trim().max(300, 'Description must be at most 300 characters').nullable().optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: 'Provide a name or a description to update',
  });

const addTrackSchema = z.object({
  trackId: z
    .string()
    .trim()
    .min(1, 'Track id is required')
    .max(80, 'Track id is too long')
    .regex(TRACK_ID_REGEX, 'Invalid track id'),
});

const SUMMARY_SELECT = `
  SELECT p.id, p.name, p.description, p.created_at, p.updated_at,
    (SELECT COUNT(*)::int FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count,
    (SELECT pt.track_id FROM playlist_tracks pt
       WHERE pt.playlist_id = p.id
       ORDER BY pt.position ASC, pt.added_at ASC LIMIT 1) AS cover_track_id,
    (SELECT t.cover_color FROM playlist_tracks pt
       JOIN tracks t ON t.id = pt.track_id
       WHERE pt.playlist_id = p.id
       ORDER BY pt.position ASC, pt.added_at ASC LIMIT 1) AS cover_color
  FROM playlists p
`;

async function getPlaylistDetail(userId: string, playlistId: string): Promise<PlaylistResponse['playlist']> {
  const summaryResult = await pool.query<PlaylistRow>(`${SUMMARY_SELECT} WHERE p.id = $1 AND p.user_id = $2`, [
    playlistId,
    userId,
  ]);
  const summary = summaryResult.rows[0];
  if (!summary) throw new HttpError(404, 'Playlist not found');

  const tracksResult = await pool.query<TrackRow>(
    `SELECT ${TRACK_COLUMNS}, COALESCE(f.user_id IS NOT NULL, false) AS is_favorite
     FROM playlist_tracks pt
     JOIN tracks t ON t.id = pt.track_id
     LEFT JOIN favorites f ON f.track_id = t.id AND f.user_id = $2::uuid
     WHERE pt.playlist_id = $1
     ORDER BY pt.position ASC, pt.added_at ASC`,
    [playlistId, userId],
  );

  return mapPlaylist(summary, tracksResult.rows.map(mapTrack));
}

export const playlistsRouter = Router();
playlistsRouter.use(requireAuth);

playlistsRouter.get('/', async (req, res) => {
  const result = await pool.query<PlaylistRow>(
    `${SUMMARY_SELECT} WHERE p.user_id = $1 ORDER BY p.updated_at DESC, p.created_at DESC`,
    [req.auth!.id],
  );
  res.json({ playlists: result.rows.map((row) => mapPlaylist(row)) } satisfies PlaylistListResponse);
});

playlistsRouter.post('/', async (req, res) => {
  const body = parse(createSchema, req.body);
  const description = body.description ? body.description : null;
  const inserted = await pool.query<{ id: string }>(
    'INSERT INTO playlists (user_id, name, description) VALUES ($1, $2, $3) RETURNING id',
    [req.auth!.id, body.name, description],
  );
  const playlist = await getPlaylistDetail(req.auth!.id, inserted.rows[0].id);
  res.status(201).json({ playlist } satisfies PlaylistResponse);
});

playlistsRouter.get('/:id', async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const playlist = await getPlaylistDetail(req.auth!.id, id);
  res.json({ playlist } satisfies PlaylistResponse);
});

playlistsRouter.patch('/:id', async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(updateSchema, req.body);

  const updates: string[] = [];
  const values: unknown[] = [];
  if (body.name !== undefined) {
    values.push(body.name);
    updates.push(`name = $${values.length}`);
  }
  if (body.description !== undefined) {
    values.push(body.description ? body.description : null);
    updates.push(`description = $${values.length}`);
  }

  values.push(id, req.auth!.id);
  const idParam = values.length - 1;
  const userParam = values.length;

  const result = await pool.query(
    `UPDATE playlists
     SET ${updates.join(', ')}, updated_at = now()
     WHERE id = $${idParam} AND user_id = $${userParam}
     RETURNING id`,
    values,
  );
  if ((result.rowCount ?? 0) === 0) throw new HttpError(404, 'Playlist not found');

  const playlist = await getPlaylistDetail(req.auth!.id, id);
  res.json({ playlist } satisfies PlaylistResponse);
});

playlistsRouter.delete('/:id', async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const result = await pool.query('DELETE FROM playlists WHERE id = $1 AND user_id = $2', [id, req.auth!.id]);
  if ((result.rowCount ?? 0) === 0) throw new HttpError(404, 'Playlist not found');
  res.status(204).send();
});

playlistsRouter.post('/:id/tracks', async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(addTrackSchema, req.body);
  const userId = req.auth!.id;

  await withTransaction(async (client) => {
    // Lock the playlist row so two simultaneous adds get different positions.
    const playlistResult = await client.query('SELECT id FROM playlists WHERE id = $1 AND user_id = $2 FOR UPDATE', [
      id,
      userId,
    ]);
    if ((playlistResult.rowCount ?? 0) === 0) throw new HttpError(404, 'Playlist not found');

    const trackResult = await client.query('SELECT id FROM tracks WHERE id = $1', [body.trackId]);
    if ((trackResult.rowCount ?? 0) === 0) throw new HttpError(404, 'Track not found');

    const positionResult = await client.query<{ next_position: number }>(
      'SELECT COALESCE(MAX(position) + 1, 0)::int AS next_position FROM playlist_tracks WHERE playlist_id = $1',
      [id],
    );

    try {
      await client.query('INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES ($1, $2, $3)', [
        id,
        body.trackId,
        positionResult.rows[0].next_position,
      ]);
    } catch (error) {
      if (pgErrorCode(error) === '23505') throw new HttpError(409, 'Track is already in this playlist');
      throw error;
    }

    await client.query('UPDATE playlists SET updated_at = now() WHERE id = $1', [id]);
  });

  const playlist = await getPlaylistDetail(userId, id);
  res.status(201).json({ playlist } satisfies PlaylistResponse);
});

playlistsRouter.delete('/:id/tracks/:trackId', async (req, res) => {
  const { id, trackId } = parse(playlistParamsSchema, req.params);
  const userId = req.auth!.id;

  const playlistResult = await pool.query('SELECT id FROM playlists WHERE id = $1 AND user_id = $2', [id, userId]);
  if ((playlistResult.rowCount ?? 0) === 0) throw new HttpError(404, 'Playlist not found');

  const result = await pool.query('DELETE FROM playlist_tracks WHERE playlist_id = $1 AND track_id = $2', [
    id,
    trackId,
  ]);
  if ((result.rowCount ?? 0) === 0) throw new HttpError(404, 'Track is not in this playlist');

  await pool.query('UPDATE playlists SET updated_at = now() WHERE id = $1', [id]);
  res.status(204).send();
});
