import { Platform } from 'react-native';
import type {
  ApiErrorBody,
  AuthResponse,
  FavoritesResponse,
  GenresResponse,
  HistoryResponse,
  PlaylistListResponse,
  PlaylistResponse,
  RecommendationsResponse,
  TrackListResponse,
  TrackResponse,
  UserResponse,
  ValidationIssue,
} from '../../../shared/types';

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      const { protocol, hostname, port } = window.location;
      // The bundled web preview is served from the same origin as /api.
      if (port === '3000' || protocol === 'https:') return '/api';
      // `expo start --web` runs on :8081 while the API runs on :4000.
      return `${protocol}//${hostname}:4000/api`;
    }
    return '/api';
  }

  // Android emulators reach the host machine through 10.0.2.2.
  if (Platform.OS === 'android') return 'http://10.0.2.2:4000/api';
  return 'http://localhost:4000/api';
}

export const API_BASE_URL = resolveApiBaseUrl();
const API_ORIGIN = API_BASE_URL.endsWith('/api') ? API_BASE_URL.slice(0, -4) : API_BASE_URL;

/** Turn a relative media path from the API into a URL the app can load. */
export function resolveAssetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export class ApiError extends Error {
  readonly status: number;
  readonly details?: ValidationIssue[];

  constructor(message: string, status: number, details?: ValidationIssue[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.details && error.details.length > 0) {
      return error.details.map((detail) => detail.message).join('\n');
    }
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

type RequestOptions = {
  method?: HttpMethod;
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the server. Check that the backend is running and try again.', 0);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const body = payload as ApiErrorBody | null;
    const message =
      body && typeof body.error === 'string' ? body.error : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, body?.details);
  }

  return payload as T;
}

function queryString(params: Record<string, string | number | undefined | null>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

export type TrackQuery = {
  search?: string;
  genre?: string;
  limit?: number;
  offset?: number;
};

export type PlaylistInput = {
  name: string;
  description?: string | null;
};

export const api = {
  register(input: { name: string; email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/register', { method: 'POST', body: input });
  },

  login(input: { email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/login', { method: 'POST', body: input });
  },

  me(token: string): Promise<UserResponse> {
    return request<UserResponse>('/auth/me', { token });
  },

  logout(token: string): Promise<{ message: string }> {
    return request<{ message: string }>('/auth/logout', { method: 'POST', token });
  },

  getTracks(params: TrackQuery = {}, token?: string | null, signal?: AbortSignal): Promise<TrackListResponse> {
    return request<TrackListResponse>(`/tracks${queryString(params)}`, { token, signal });
  },

  getTrack(id: string, token?: string | null): Promise<TrackResponse> {
    return request<TrackResponse>(`/tracks/${encodeURIComponent(id)}`, { token });
  },

  getGenres(): Promise<GenresResponse> {
    return request<GenresResponse>('/tracks/genres');
  },

  getPlaylists(token: string): Promise<PlaylistListResponse> {
    return request<PlaylistListResponse>('/playlists', { token });
  },

  getPlaylist(id: string, token: string): Promise<PlaylistResponse> {
    return request<PlaylistResponse>(`/playlists/${encodeURIComponent(id)}`, { token });
  },

  createPlaylist(input: PlaylistInput, token: string): Promise<PlaylistResponse> {
    return request<PlaylistResponse>('/playlists', { method: 'POST', body: input, token });
  },

  updatePlaylist(id: string, input: PlaylistInput, token: string): Promise<PlaylistResponse> {
    return request<PlaylistResponse>(`/playlists/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
      token,
    });
  },

  deletePlaylist(id: string, token: string): Promise<void> {
    return request<void>(`/playlists/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  addTrackToPlaylist(playlistId: string, trackId: string, token: string): Promise<PlaylistResponse> {
    return request<PlaylistResponse>(`/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      method: 'POST',
      body: { trackId },
      token,
    });
  },

  removeTrackFromPlaylist(playlistId: string, trackId: string, token: string): Promise<void> {
    return request<void>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`,
      { method: 'DELETE', token },
    );
  },

  getFavorites(token: string): Promise<FavoritesResponse> {
    return request<FavoritesResponse>('/favorites', { token });
  },

  addFavorite(trackId: string, token: string): Promise<TrackResponse> {
    return request<TrackResponse>('/favorites', { method: 'POST', body: { trackId }, token });
  },

  removeFavorite(trackId: string, token: string): Promise<void> {
    return request<void>(`/favorites/${encodeURIComponent(trackId)}`, { method: 'DELETE', token });
  },

  getHistory(limit: number, token: string): Promise<HistoryResponse> {
    return request<HistoryResponse>(`/history${queryString({ limit })}`, { token });
  },

  recordPlay(trackId: string, token: string): Promise<{ playedAt: string }> {
    return request<{ playedAt: string }>('/history', { method: 'POST', body: { trackId }, token });
  },

  getRecommendations(limit: number, token: string): Promise<RecommendationsResponse> {
    return request<RecommendationsResponse>(`/recommendations${queryString({ limit })}`, { token });
  },
};
