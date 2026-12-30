import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { Track } from '../../../shared/types';
import { api, resolveAssetUrl } from '../api/client';
import { useAuth } from './AuthContext';

type PlayerContextValue = {
  queue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  position: number;
  duration: number;
  playbackError: string | null;
  playTrack: (track: Track, queue?: Track[]) => void;
  playIndex: (index: number) => void;
  togglePlayPause: () => void;
  next: () => void;
  previous: () => void;
  seekTo: (seconds: number) => Promise<void>;
  setTrackFavorite: (trackId: string, isFavorite: boolean) => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [startError, setStartError] = useState<string | null>(null);

  const queueRef = useRef<Track[]>([]);
  const indexRef = useRef(-1);
  const tokenRef = useRef<string | null>(token);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Allow playback to continue with the screen off (iOS background audio mode /
  // Android media playback foreground service configured in app.json).
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => undefined);
  }, []);

  const startTrack = useCallback(
    (track: Track, list: Track[], index: number) => {
      queueRef.current = list;
      indexRef.current = index;
      setQueue(list);
      setCurrentIndex(index);
      setStartError(null);

      try {
        player.replace({ uri: resolveAssetUrl(track.streamUrl) });
        player.play();
        try {
          player.setActiveForLockScreen(true, {
            title: track.title,
            artist: track.artist,
            albumTitle: 'Spotify Lite Sessions',
            artworkUrl: resolveAssetUrl(track.coverUrl),
          });
        } catch {
          // Lock screen controls are optional; playback still works without them.
        }
      } catch {
        setStartError('Could not start playback. Please try another track.');
      }

      const authToken = tokenRef.current;
      if (authToken) {
        api.recordPlay(track.id, authToken).catch(() => undefined);
      }
    },
    [player],
  );

  const playTrack = useCallback(
    (track: Track, list?: Track[]) => {
      let nextQueue = list && list.length > 0 ? [...list] : [track];
      let index = nextQueue.findIndex((item) => item.id === track.id);
      if (index === -1) {
        nextQueue = [track];
        index = 0;
      }
      startTrack(nextQueue[index], nextQueue, index);
    },
    [startTrack],
  );

  const playIndex = useCallback(
    (index: number) => {
      const list = queueRef.current;
      if (list.length === 0) return;
      const safeIndex = ((index % list.length) + list.length) % list.length;
      startTrack(list[safeIndex], list, safeIndex);
    },
    [startTrack],
  );

  const next = useCallback(() => {
    const list = queueRef.current;
    if (list.length === 0) return;
    const nextIndex = (indexRef.current + 1 + list.length) % list.length;
    startTrack(list[nextIndex], list, nextIndex);
  }, [startTrack]);

  const previous = useCallback(() => {
    const list = queueRef.current;
    if (list.length === 0) return;
    if (player.currentTime > 3) {
      void player.seekTo(0).catch(() => undefined);
      return;
    }
    const prevIndex = (indexRef.current - 1 + list.length) % list.length;
    startTrack(list[prevIndex], list, prevIndex);
  }, [player, startTrack]);

  const setTrackFavorite = useCallback((trackId: string, isFavorite: boolean) => {
    if (!queueRef.current.some((track) => track.id === trackId)) return;
    const updated = queueRef.current.map((track) =>
      track.id === trackId ? { ...track, isFavorite } : track,
    );
    queueRef.current = updated;
    setQueue(updated);
  }, []);

  const togglePlayPause = useCallback(() => {
    if (indexRef.current < 0) return;
    const track = queueRef.current[indexRef.current];
    if (!track) return;
    if (status.playing) {
      player.pause();
      return;
    }
    const total = status.duration > 0 ? status.duration : track.duration;
    if (total > 0 && status.currentTime >= total - 0.3) {
      void player.seekTo(0).catch(() => undefined);
    }
    player.play();
  }, [player, status.playing, status.duration, status.currentTime]);

  const seekTo = useCallback(
    async (seconds: number) => {
      const track = queueRef.current[indexRef.current];
      const total = status.duration > 0 ? status.duration : (track?.duration ?? 0);
      const clamped = Math.max(0, total > 0 ? Math.min(seconds, total) : seconds);
      await player.seekTo(clamped);
    },
    [player, status.duration],
  );

  // Advance to the next queued track when one finishes.
  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const finishHandledRef = useRef(false);
  useEffect(() => {
    if (!status.didJustFinish) {
      finishHandledRef.current = false;
      return;
    }
    if (finishHandledRef.current) return;
    finishHandledRef.current = true;
    nextRef.current();
  }, [status.didJustFinish]);

  // Clear the player when the user logs out or switches accounts.
  const previousTokenRef = useRef<string | null>(token);
  useEffect(() => {
    if (previousTokenRef.current && previousTokenRef.current !== token) {
      try {
        player.pause();
        player.replace(null);
      } catch {
        // Ignore player reset errors during logout.
      }
      queueRef.current = [];
      indexRef.current = -1;
      setQueue([]);
      setCurrentIndex(-1);
    }
    previousTokenRef.current = token;
  }, [token, player]);

  const currentTrack = currentIndex >= 0 ? (queue[currentIndex] ?? null) : null;
  const duration = status.duration > 0 ? status.duration : (currentTrack?.duration ?? 0);

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      currentIndex,
      currentTrack,
      isPlaying: status.playing,
      isBuffering: status.isBuffering,
      position: status.currentTime,
      duration,
      playbackError: startError ?? status.error ?? null,
      playTrack,
      playIndex,
      togglePlayPause,
      next,
      previous,
      seekTo,
      setTrackFavorite,
    }),
    [
      queue,
      currentIndex,
      currentTrack,
      status.playing,
      status.isBuffering,
      status.currentTime,
      status.error,
      duration,
      startError,
      playTrack,
      playIndex,
      togglePlayPause,
      next,
      previous,
      seekTo,
      setTrackFavorite,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('usePlayer must be used inside PlayerProvider');
  return context;
}
