import type { Pool, PoolClient } from 'pg';
import catalog from '../data/catalog.json';
import realSongs from '../data/real-songs.json';
import { pool } from './pool';

export type CatalogTrack = {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration: number;
  featured: boolean;
  coverColor: string;
  coverAccent: string;
  /** Optional file names. Originals use `<id>.mp3` and `<id>.png`. */
  audioFile?: string;
  coverFile?: string;
  bpm?: number;
  root?: number;
  scale?: string;
  style?: string;
  seed?: number;
};

// Original generated tracks first, then the real songs (official iTunes previews).
export const catalogTracks = [...(catalog as CatalogTrack[]), ...(realSongs as CatalogTrack[])];

/** Insert or refresh the sample catalogue. Playlists and history are untouched. */
export async function seedCatalog(db: Pick<Pool | PoolClient, 'query'> = pool): Promise<number> {
  for (const track of catalogTracks) {
    await db.query(
      `INSERT INTO tracks (id, title, artist, genre, duration, audio_file, cover_file, cover_color, cover_accent, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         artist = EXCLUDED.artist,
         genre = EXCLUDED.genre,
         duration = EXCLUDED.duration,
         audio_file = EXCLUDED.audio_file,
         cover_file = EXCLUDED.cover_file,
         cover_color = EXCLUDED.cover_color,
         cover_accent = EXCLUDED.cover_accent,
         featured = EXCLUDED.featured`,
      [
        track.id,
        track.title,
        track.artist,
        track.genre,
        track.duration,
        track.audioFile ?? `${track.id}.mp3`,
        track.coverFile ?? `${track.id}.png`,
        track.coverColor,
        track.coverAccent,
        track.featured,
      ],
    );
  }
  return catalogTracks.length;
}

if (require.main === module) {
  seedCatalog()
    .then((count) => console.log(`Seeded ${count} catalogue tracks.`))
    .catch((error) => {
      console.error('Seeding failed:', error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
