import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { HistoryEntry } from '../../../shared/types';
import { api, getErrorMessage } from '../api/client';
import { EmptyView, ErrorView, LoadingView } from '../components/Feedback';
import { MiniPlayer } from '../components/MiniPlayer';
import { Screen } from '../components/Screen';
import { TrackRow } from '../components/TrackRow';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { relativeTime } from '../lib/format';
import { colors, radius, spacing } from '../theme';

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { currentTrack, playTrack } = usePlayer();

  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (!token) return;
      if (mode === 'initial' && !hasLoadedRef.current) setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const response = await api.getHistory(50, token);
        setEntries(response.entries);
        setError(null);
        hasLoadedRef.current = true;
        setHasLoaded(true);
      } catch (loadError) {
        if (mode !== 'silent') setError(getErrorMessage(loadError));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? 'silent' : 'initial');
    }, [load]),
  );

  const toggleFavorite = async (entry: HistoryEntry) => {
    if (!token || busyId) return;
    const nextValue = !entry.track.isFavorite;
    setBusyId(entry.track.id);
    setActionError(null);
    const update = (value: boolean) =>
      setEntries((current) =>
        current.map((item) =>
          item.track.id === entry.track.id ? { ...item, track: { ...item.track, isFavorite: value } } : item,
        ),
      );
    update(nextValue);
    try {
      if (nextValue) await api.addFavorite(entry.track.id, token);
      else await api.removeFavorite(entry.track.id, token);
    } catch (favoriteError) {
      update(!nextValue);
      setActionError(getErrorMessage(favoriteError));
    } finally {
      setBusyId(null);
    }
  };

  const queueTracks = entries.map((entry) => entry.track);

  const header = (
    <View style={styles.topBar}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
        style={styles.iconButton}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Ionicons name="chevron-back" size={24} color={colors.text} />
      </Pressable>
      <Text style={styles.topTitle}>Recently played</Text>
      <View style={styles.iconButton} />
    </View>
  );

  if (loading && !hasLoaded) {
    return (
      <Screen>
        {header}
        <LoadingView label="Loading your history…" />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      {error && !hasLoaded ? (
        <ErrorView message={error} onRetry={() => void load('initial')} />
      ) : (
      <FlatList
        data={entries}
        keyExtractor={(item) => item.track.id}
        contentContainerStyle={[styles.listContent, entries.length === 0 && styles.emptyList]}
        refreshing={refreshing}
        onRefresh={() => void load('refresh')}
        ListHeaderComponent={
          <View>
            <LinearGradient
              colors={['rgba(34, 224, 107, 0.24)', 'rgba(16, 18, 27, 0.85)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroStrip}
            >
              <View style={styles.heroIcon}>
                <Ionicons name="pulse" size={20} color={colors.primaryBright} />
              </View>
              <Text style={styles.introText}>Your latest listens, newest first.</Text>
            </LinearGradient>
            {actionError ? (
              <View style={styles.banner}>
                <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
                <Text style={styles.bannerText}>{actionError}</Text>
                <Pressable onPress={() => setActionError(null)} hitSlop={10} accessibilityLabel="Dismiss message">
                  <Ionicons name="close" size={17} color={colors.textMuted} />
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyView
            icon="time-outline"
            title="Nothing played yet"
            message="Play a song and it will be saved here so you can come back to it."
            actionLabel="Browse music"
            onAction={() => router.replace('/(tabs)/search')}
          />
        }
        renderItem={({ item }) => (
          <TrackRow
            track={item.track}
            active={currentTrack?.id === item.track.id}
            subtitle={`${item.track.artist} · ${relativeTime(item.playedAt)} · ${item.playCount} ${
              item.playCount === 1 ? 'play' : 'plays'
            }`}
            onPress={() => playTrack(item.track, queueTracks)}
            onToggleFavorite={() => void toggleFavorite(item)}
            favoriteBusy={busyId === item.track.id}
          />
        )}
      />
      )}
      <View style={[styles.dock, { paddingBottom: insets.bottom }]}>
        <MiniPlayer />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  emptyList: {
    flexGrow: 1,
  },
  intro: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  heroStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(34, 224, 107, 0.14)',
    marginRight: spacing.md,
  },
  introText: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(241, 94, 108, 0.12)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  bannerText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    marginHorizontal: spacing.sm,
  },
  dock: {
    backgroundColor: colors.background,
  },
});
