import type { Playlist, Track, User } from '../../../shared/types';

export type UserRow = {
  id: string;
  name: string;
  email: string;
  created_at: Date | string;
};

export type TrackRow = {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration: number;
  audio_file: string;
  cover_file: string;
  cover_color: string;
  cover_accent: string;
  featured: boolean;
  is_favorite?: boolean | null;
};

export type PlaylistRow = {
  id: string;
  name: string;
  description: string | null;
  track_count: number;
  cover_track_id: string | null;
  cover_color: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

/** Column list for track queries that alias the tracks table as `t`. */
export const TRACK_COLUMNS =
  't.id, t.title, t.artist, t.genre, t.duration, t.audio_file, t.cover_file, t.cover_color, t.cover_accent, t.featured';

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function mapUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: toIso(row.created_at),
  };
}

export function mapTrack(row: TrackRow): Track {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    genre: row.genre,
    duration: row.duration,
    coverColor: row.cover_color,
    coverAccent: row.cover_accent,
    coverUrl: `/api/tracks/${row.id}/cover.png`,
    streamUrl: `/api/tracks/${row.id}/stream`,
    featured: row.featured,
    isFavorite: Boolean(row.is_favorite),
  };
}

export function mapPlaylist(row: PlaylistRow, tracks?: Track[]): Playlist {
  const playlist: Playlist = {
    id: row.id,
    name: row.name,
    description: row.description,
    trackCount: row.track_count,
    coverUrl: row.cover_track_id ? `/api/tracks/${row.cover_track_id}/cover.png` : null,
    coverColor: row.cover_color,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
  if (tracks) playlist.tracks = tracks;
  return playlist;
}
