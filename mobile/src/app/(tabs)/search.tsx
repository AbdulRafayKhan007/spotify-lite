import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GenreInfo, Track } from '../../../../shared/types';
import { api, getErrorMessage } from '../../api/client';
import { EmptyView, ErrorView, LoadingView } from '../../components/Feedback';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { colors, radius, spacing } from '../../theme';

export default function SearchScreen() {
  const { token } = useAuth();
  const { currentTrack, playTrack } = usePlayer();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genre, setGenre] = useState<string | null>(null);
  const [genres, setGenres] = useState<GenreInfo[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [favoriteBusyId, setFavoriteBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .getGenres()
      .then((response) => {
        if (active) setGenres(response.genres);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const controller = new AbortController();
    const startTimer = setTimeout(() => {
      setLoading(true);
      setError(null);
      api
        .getTracks(
          {
            search: debouncedQuery || undefined,
            genre: genre || undefined,
            limit: 50,
          },
          token,
          controller.signal,
        )
        .then((response) => {
          if (!active) return;
          setTracks(response.tracks);
          setTotal(response.total);
        })
        .catch((loadError) => {
          if (!active) return;
          if (loadError instanceof Error && loadError.name === 'AbortError') return;
          setError(getErrorMessage(loadError));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(startTimer);
      controller.abort();
    };
  }, [token, debouncedQuery, genre, reloadKey]);

  const toggleFavorite = useCallback(
    async (track: Track) => {
      if (!token || favoriteBusyId) return;
      const nextValue = !track.isFavorite;
      setFavoriteBusyId(track.id);
      setActionError(null);
      setTracks((previous) =>
        previous.map((item) => (item.id === track.id ? { ...item, isFavorite: nextValue } : item)),
      );
      try {
        if (nextValue) await api.addFavorite(track.id, token);
        else await api.removeFavorite(track.id, token);
      } catch (favoriteError) {
        setTracks((previous) =>
          previous.map((item) => (item.id === track.id ? { ...item, isFavorite: !nextValue } : item)),
        );
        setActionError(getErrorMessage(favoriteError));
      } finally {
        setFavoriteBusyId(null);
      }
    },
    [token, favoriteBusyId],
  );

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setGenre(null);
  };

  const trimmedQuery = debouncedQuery;
  const heading = trimmedQuery
    ? `Results for “${trimmedQuery}”`
    : genre
      ? genre
      : 'Browse all tracks';
  const filtersActive = Boolean(trimmedQuery || genre);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>Search</Text>
        <Text style={styles.subtitle}>Find songs, artists, and genres.</Text>
        <TextField
          icon="search-outline"
          value={query}
          onChangeText={setQuery}
          placeholder="Songs, artists, or genres"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          containerStyle={styles.searchField}
          right={
            query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={19} color={colors.textMuted} />
              </Pressable>
            ) : null
          }
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            onPress={() => setGenre(null)}
            style={[styles.chip, genre === null && styles.chipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: genre === null }}
          >
            <Text style={[styles.chipText, genre === null && styles.chipTextActive]}>All</Text>
          </Pressable>
          {genres.map((item) => {
            const selected = genre === item.name;
            return (
              <Pressable
                key={item.name}
                onPress={() => setGenre(selected ? null : item.name)}
                style={[styles.chip, selected && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && tracks.length === 0 ? (
        <LoadingView label="Searching the catalogue…" />
      ) : error && tracks.length === 0 ? (
        <ErrorView message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.listContent, tracks.length === 0 && styles.listEmpty]}
          ListHeaderComponent={
            <View>
              <View style={styles.resultsHeader}>
                <Text style={styles.resultsHeading} numberOfLines={1}>
                  {heading}
                </Text>
                <View style={styles.resultsMeta}>
                  {loading ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
                  <Text style={styles.resultsCount}>
                    {total} {total === 1 ? 'track' : 'tracks'}
                  </Text>
                </View>
              </View>
              {error ? (
                <View style={styles.banner}>
                  <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
                  <Text style={styles.bannerText}>{error}</Text>
                </View>
              ) : null}
              {actionError ? (
                <View style={styles.banner}>
                  <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
                  <Text style={styles.bannerText}>{actionError}</Text>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            loading ? undefined : (
              <EmptyView
                icon="search-outline"
                title="No tracks found"
                message={
                  filtersActive
                    ? 'Try a different spelling or clear the filters.'
                    : 'The catalogue is empty right now.'
                }
                actionLabel={filtersActive ? 'Clear filters' : undefined}
                onAction={filtersActive ? clearFilters : undefined}
              />
            )
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              active={currentTrack?.id === item.id}
              onPress={() => playTrack(item, tracks)}
              onToggleFavorite={() => void toggleFavorite(item)}
              favoriteBusy={favoriteBusyId === item.id}
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    marginTop: 3,
    marginBottom: spacing.lg,
  },
  searchField: {
    marginBottom: spacing.md,
  },
  chips: {
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    marginRight: spacing.sm,
  },
  chipActive: {
    backgroundColor: colors.primaryBright,
    borderColor: colors.primaryBright,
    shadowColor: '#22E06B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  chipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#03140A',
    fontWeight: '800',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    flexGrow: 1,
  },
  listEmpty: {
    flexGrow: 1,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  resultsHeading: {
    flex: 1,
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    marginRight: spacing.md,
  },
  resultsMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  resultsCount: {
    color: colors.textMuted,
    fontSize: 13,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(241, 94, 108, 0.12)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  bannerText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    marginLeft: spacing.sm,
  },
});
