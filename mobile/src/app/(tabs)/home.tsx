import React, { useCallback, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import type { HistoryEntry, Recommendation, Track } from '../../../../shared/types';
import { api, getErrorMessage, resolveAssetUrl } from '../../api/client';
import { Cover } from '../../components/Cover';
import { CoverCard } from '../../components/CoverCard';
import { ErrorView, LoadingView } from '../../components/Feedback';
import { Screen } from '../../components/Screen';
import { SectionHeader } from '../../components/SectionHeader';
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { greetingForNow, initialOf, relativeTime } from '../../lib/format';
import { colors, gradients, radius, spacing } from '../../theme';

export default function HomeScreen() {
  const router = useRouter();
  const { user, token } = useAuth();
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = usePlayer();

  const [recent, setRecent] = useState<HistoryEntry[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [featured, setFeatured] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [favoriteBusyId, setFavoriteBusyId] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (!token) return;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const [historyResponse, recommendationsResponse, tracksResponse] = await Promise.all([
          api.getHistory(10, token),
          api.getRecommendations(10, token),
          api.getTracks({ limit: 12 }, token),
        ]);
        setRecent(historyResponse.entries);
        setRecommendations(recommendationsResponse.recommendations);
        setFeatured(tracksResponse.tracks.filter((track) => track.featured));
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

  const setFavoriteEverywhere = useCallback((trackId: string, value: boolean) => {
    setFeatured((previous) =>
      previous.map((track) => (track.id === trackId ? { ...track, isFavorite: value } : track)),
    );
    setRecent((previous) =>
      previous.map((entry) =>
        entry.track.id === trackId ? { ...entry, track: { ...entry.track, isFavorite: value } } : entry,
      ),
    );
    setRecommendations((previous) =>
      previous.map((item) =>
        item.track.id === trackId ? { ...item, track: { ...item.track, isFavorite: value } } : item,
      ),
    );
  }, []);

  const toggleFavorite = useCallback(
    async (track: Track) => {
      if (!token || favoriteBusyId) return;
      const nextValue = !track.isFavorite;
      setFavoriteBusyId(track.id);
      setActionError(null);
      setFavoriteEverywhere(track.id, nextValue);
      try {
        if (nextValue) await api.addFavorite(track.id, token);
        else await api.removeFavorite(track.id, token);
      } catch (favoriteError) {
        setFavoriteEverywhere(track.id, !nextValue);
        setActionError(getErrorMessage(favoriteError));
      } finally {
        setFavoriteBusyId(null);
      }
    },
    [token, favoriteBusyId, setFavoriteEverywhere],
  );

  const handleCardPress = useCallback(
    (track: Track, list: Track[]) => {
      if (currentTrack?.id === track.id) {
        togglePlayPause();
        return;
      }
      playTrack(track, list);
    },
    [currentTrack?.id, playTrack, togglePlayPause],
  );

  const recentTracks = recent.map((entry) => entry.track);
  const recommendationTracks = recommendations.map((item) => item.track);
  const heroTrack = featured[0];

  if (loading && !hasLoaded) {
    return (
      <Screen>
        <LoadingView label="Loading your music…" />
      </Screen>
    );
  }

  if (error && !hasLoaded) {
    return (
      <Screen>
        <ErrorView message={error} onRetry={() => void load('initial')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load('refresh')}
            tintColor={colors.text}
            colors={[colors.primaryBright]}
            progressBackgroundColor={colors.surfaceElevated}
          />
        }
      >
        <LinearGradient
          colors={['rgba(139, 92, 246, 0.28)', 'rgba(34, 224, 107, 0.06)', 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.headerGlow}
          pointerEvents="none"
        />

        <View style={styles.header}>
          <View style={styles.headerText}>
            <View style={styles.greetingRow}>
              <View style={styles.liveDot} />
              <Text style={styles.greeting}>{greetingForNow()}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {user?.name ?? 'Listener'}
            </Text>
          </View>
          <LinearGradient colors={gradients.violet} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
            <Text style={styles.avatarText}>{initialOf(user?.name ?? '?')}</Text>
          </LinearGradient>
        </View>

        {actionError ? (
          <View style={styles.banner}>
            <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
            <Text style={styles.bannerText}>{actionError}</Text>
            <Pressable onPress={() => setActionError(null)} hitSlop={10} accessibilityLabel="Dismiss message">
              <Ionicons name="close" size={17} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        {heroTrack ? (
          <Pressable
            style={({ pressed }) => [styles.hero, pressed && styles.heroPressed]}
            onPress={() => handleCardPress(heroTrack, featured)}
            accessibilityRole="button"
            accessibilityLabel={`Play ${heroTrack.title} by ${heroTrack.artist}`}
          >
            <LinearGradient
              colors={[heroTrack.coverColor, heroTrack.coverAccent, '#10121B']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroSheen} pointerEvents="none" />
            <View style={styles.heroContent}>
              <View style={styles.heroText}>
                <View style={styles.heroBadge}>
                  <Ionicons name="flame" size={12} color={colors.warning} />
                  <Text style={styles.heroBadgeText}>Featured today</Text>
                </View>
                <Text style={styles.heroTitle} numberOfLines={2}>
                  {heroTrack.title}
                </Text>
                <Text style={styles.heroArtist} numberOfLines={1}>
                  {heroTrack.artist} · {heroTrack.genre}
                </Text>
                <View style={styles.heroPlayRow}>
                  <LinearGradient colors={gradients.primary} style={styles.heroPlayButton}>
                    <Ionicons
                      name={currentTrack?.id === heroTrack.id && isPlaying ? 'pause' : 'play'}
                      size={18}
                      color="#03140A"
                    />
                  </LinearGradient>
                  <Text style={styles.heroPlayLabel}>
                    {currentTrack?.id === heroTrack.id && isPlaying ? 'Now playing' : 'Play now'}
                  </Text>
                </View>
              </View>
              <Cover
                uri={resolveAssetUrl(heroTrack.coverUrl)}
                color={heroTrack.coverColor}
                accent={heroTrack.coverAccent}
                size={116}
                radius={20}
                style={styles.heroCover}
              />
            </View>
          </Pressable>
        ) : null}

        {recent.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Recently played" actionLabel="History" onAction={() => router.push('/history')} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rail}
              style={styles.railContainer}
            >
              {recent.map((entry) => (
                <CoverCard
                  key={entry.track.id}
                  track={entry.track}
                  subtitle={relativeTime(entry.playedAt)}
                  active={currentTrack?.id === entry.track.id}
                  playing={isPlaying}
                  onPress={() => handleCardPress(entry.track, recentTracks)}
                />
              ))}
            </ScrollView>
          </View>
        ) : (
          <View style={styles.tip}>
            <LinearGradient colors={['rgba(139, 92, 246, 0.22)', 'rgba(16, 18, 27, 0.9)']} style={styles.tipIcon}>
              <Ionicons name="time-outline" size={20} color={colors.accentCyan} />
            </LinearGradient>
            <View style={styles.tipText}>
              <Text style={styles.tipTitle}>Start listening</Text>
              <Text style={styles.tipBody}>Songs you play show up here so you can jump back in anytime.</Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <SectionHeader title="Made for you" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rail}
            style={styles.railContainer}
          >
            {recommendations.map((item) => (
              <CoverCard
                key={item.track.id}
                track={item.track}
                subtitle={item.reason}
                active={currentTrack?.id === item.track.id}
                playing={isPlaying}
                onPress={() => handleCardPress(item.track, recommendationTracks)}
              />
            ))}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Featured tracks" />
          <View style={styles.list}>
            {featured.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                active={currentTrack?.id === track.id}
                onPress={() => playTrack(track, featured)}
                onToggleFavorite={() => void toggleFavorite(track)}
                favoriteBusy={favoriteBusyId === track.id}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  headerGlow: {
    position: 'absolute',
    top: -140,
    right: -120,
    width: 340,
    height: 340,
    borderRadius: 170,
    opacity: 0.9,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  headerText: {
    flex: 1,
    marginRight: spacing.lg,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primaryBright,
    marginRight: 6,
  },
  greeting: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  name: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginTop: 3,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  avatarText: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '900',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(241, 94, 108, 0.12)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.lg,
  },
  bannerText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    marginHorizontal: spacing.sm,
  },
  hero: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 22,
    elevation: 14,
  },
  heroPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  heroSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  heroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
  },
  heroText: {
    flex: 1,
    marginRight: spacing.md,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    marginBottom: spacing.sm,
  },
  heroBadgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  heroTitle: {
    color: colors.white,
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: -0.5,
    lineHeight: 29,
  },
  heroArtist: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 13,
    marginTop: 4,
  },
  heroPlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  heroPlayButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  heroPlayLabel: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  heroCover: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 10,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 18, 27, 0.85)',
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  tipIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  tipText: {
    flex: 1,
  },
  tipTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  tipBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  section: {
    marginBottom: spacing.xl,
  },
  railContainer: {
    marginHorizontal: -spacing.lg,
  },
  rail: {
    paddingHorizontal: spacing.lg,
  },
  list: {
    backgroundColor: 'rgba(16, 18, 27, 0.72)',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
});
