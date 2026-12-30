import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Track } from '../../../shared/types';
import { api, getErrorMessage } from '../api/client';
import { PrimaryButton } from '../components/Buttons';
import { EmptyView, ErrorView, LoadingView } from '../components/Feedback';
import { MiniPlayer } from '../components/MiniPlayer';
import { Screen } from '../components/Screen';
import { TrackRow } from '../components/TrackRow';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { songCount } from '../lib/format';
import { colors, radius, spacing } from '../theme';

export default function FavoritesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { currentTrack, playTrack } = usePlayer();

  const [tracks, setTracks] = useState<Track[]>([]);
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
        const response = await api.getFavorites(token);
        setTracks(response.tracks);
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

  const removeFavorite = async (track: Track) => {
    if (!token || busyId) return;
    setBusyId(track.id);
    setActionError(null);
    const previous = tracks;
    setTracks((current) => current.filter((item) => item.id !== track.id));
    try {
      await api.removeFavorite(track.id, token);
    } catch (removeError) {
      setTracks(previous);
      setActionError(getErrorMessage(removeError));
    } finally {
      setBusyId(null);
    }
  };

  const header = (
    <View style={styles.topBar}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/library'))}
        style={styles.iconButton}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Ionicons name="chevron-back" size={24} color={colors.text} />
      </Pressable>
      <Text style={styles.topTitle}>Favorites</Text>
      <View style={styles.iconButton} />
    </View>
  );

  if (loading && !hasLoaded) {
    return (
      <Screen>
        {header}
        <LoadingView label="Loading favorites…" />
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
          data={tracks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, tracks.length === 0 && styles.emptyList]}
          refreshing={refreshing}
          onRefresh={() => void load('refresh')}
          ListHeaderComponent={
            <View>
              <LinearGradient
                colors={['#7C3AED', '#9D174D', colors.background]}
                locations={[0, 0.55, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.hero}
              >
                <View style={styles.heroIcon}>
                  <Ionicons name="heart" size={30} color={colors.white} />
                </View>
                <Text style={styles.heroTitle}>Songs you love</Text>
                <Text style={styles.heroSubtitle}>
                  {tracks.length > 0
                    ? `${songCount(tracks.length)} saved to your account.`
                    : 'Tap the heart on any song to save it here.'}
                </Text>
                {tracks.length > 0 ? (
                  <PrimaryButton
                    title="Play all"
                    icon="play"
                    compact
                    onPress={() => playTrack(tracks[0], tracks)}
                    style={styles.playButton}
                  />
                ) : null}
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
              icon="heart-outline"
              title="No favorites yet"
              message="Tap the heart next to a song and it will show up here."
              actionLabel="Find songs"
              onAction={() => router.replace('/(tabs)/search')}
            />
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              active={currentTrack?.id === item.id}
              onPress={() => playTrack(item, tracks)}
              onToggleFavorite={() => void removeFavorite(item)}
              favoriteBusy={busyId === item.id}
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
  hero: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
  },
  heroIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  heroTitle: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  playButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.xl,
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
