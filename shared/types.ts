/**
 * API data shapes shared by the Node.js server and the Expo client.
 * These imports are type-only, so both apps stay in sync without extra runtime code.
 */

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  genre: string;
  /** Length in whole seconds. */
  duration: number;
  coverColor: string;
  coverAccent: string;
  /** Relative URL that returns generated PNG cover art. */
  coverUrl: string;
  /** Relative URL that streams the MP3 and supports HTTP Range requests. */
  streamUrl: string;
  featured: boolean;
  isFavorite: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string | null;
  trackCount: number;
  coverUrl: string | null;
  coverColor: string | null;
  createdAt: string;
  updatedAt: string;
  tracks?: Track[];
}

export interface HistoryEntry {
  track: Track;
  playedAt: string;
  playCount: number;
}

export interface Recommendation {
  track: Track;
  reason: string;
}

export interface GenreInfo {
  name: string;
  trackCount: number;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ApiErrorBody {
  error: string;
  details?: ValidationIssue[];
}

export interface TrackListResponse {
  tracks: Track[];
  total: number;
}

export interface PlaylistListResponse {
  playlists: Playlist[];
}

export interface PlaylistResponse {
  playlist: Playlist;
}

export interface TrackResponse {
  track: Track;
}

export interface FavoritesResponse {
  tracks: Track[];
}

export interface HistoryResponse {
  entries: HistoryEntry[];
}

export interface RecommendationsResponse {
  recommendations: Recommendation[];
}

export interface GenresResponse {
  genres: GenreInfo[];
}

export interface UserResponse {
  user: User;
}
