import { Router } from 'express';
import { z } from 'zod';
import type { Recommendation, RecommendationsResponse } from '../../../shared/types';
import { pool } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { parse } from '../utils/http';
import { mapTrack, TRACK_COLUMNS, type TrackRow } from '../utils/mappers';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const recommendationsRouter = Router();
recommendationsRouter.use(requireAuth);

recommendationsRouter.get('/', async (req, res) => {
  const query = parse(querySchema, req.query);
  const userId = req.auth!.id;

  const [tracksResult, historyGenresResult, favoriteGenresResult, heardResult] = await Promise.all([
    pool.query<TrackRow>(
      `SELECT ${TRACK_COLUMNS}, COALESCE(f.user_id IS NOT NULL, false) AS is_favorite
       FROM tracks t
       LEFT JOIN favorites f ON f.track_id = t.id AND f.user_id = $1::uuid`,
      [userId],
    ),
    pool.query<{ genre: string; plays: number }>(
      `SELECT t.genre, COUNT(*)::int AS plays
       FROM history h
       JOIN tracks t ON t.id = h.track_id
       WHERE h.user_id = $1
       GROUP BY t.genre
       ORDER BY plays DESC, t.genre ASC`,
      [userId],
    ),
    pool.query<{ genre: string; saves: number }>(
      `SELECT t.genre, COUNT(*)::int AS saves
       FROM favorites f
       JOIN tracks t ON t.id = f.track_id
       WHERE f.user_id = $1
       GROUP BY t.genre
       ORDER BY saves DESC, t.genre ASC`,
      [userId],
    ),
    pool.query<{ track_id: string }>('SELECT DISTINCT track_id FROM history WHERE user_id = $1', [userId]),
  ]);

  const tracks = tracksResult.rows.map(mapTrack);
  const heard = new Set(heardResult.rows.map((row) => row.track_id));
  const historyGenres = historyGenresResult.rows.map((row) => row.genre);
  const usingHistory = historyGenres.length > 0;
  const favoriteGenres = favoriteGenresResult.rows.map((row) => row.genre);
  const preferredGenres = usingHistory ? historyGenres : favoriteGenres;
  const genreRank = new Map(preferredGenres.map((genre, index) => [genre, index]));

  const scored = tracks.map((track) => {
    const rank = genreRank.get(track.genre);
    const heardBefore = heard.has(track.id);
    return {
      track,
      heardBefore,
      // Saved or played tracks are already known, so they go after new finds.
      knownBefore: heardBefore || track.isFavorite,
      rank: rank ?? Number.MAX_SAFE_INTEGER,
    };
  });

  // New tracks from preferred genres come first, then other new tracks,
  // then tracks the user already knows (useful when the catalogue is small).
  scored.sort((a, b) => {
    if (a.knownBefore !== b.knownBefore) return a.knownBefore ? 1 : -1;
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.track.featured !== b.track.featured) return a.track.featured ? -1 : 1;
    return a.track.title.localeCompare(b.track.title);
  });

  const recommendations: Recommendation[] = scored
    .slice(0, query.limit)
    .map(({ track, heardBefore, rank }) => {
      let reason = 'New for you';
      if (heardBefore) {
        reason = 'Play it again';
      } else if (track.isFavorite) {
        reason = 'From your favorites';
      } else if (rank !== Number.MAX_SAFE_INTEGER) {
        reason = usingHistory ? `Because you listen to ${track.genre}` : `Because you saved ${track.genre} tracks`;
      }
      return { track, reason };
    });

  res.json({ recommendations } satisfies RecommendationsResponse);
});
