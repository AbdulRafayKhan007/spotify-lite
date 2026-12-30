import React, { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Playlist } from '../../../../shared/types';
import { api, getErrorMessage, resolveAssetUrl } from '../../api/client';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Cover } from '../../components/Cover';
import { EmptyView, ErrorView, LoadingView } from '../../components/Feedback';
import { PlaylistFormModal } from '../../components/PlaylistFormModal';
import { Screen } from '../../components/Screen';
import { useAuth } from '../../context/AuthContext';
import { initialOf, songCount } from '../../lib/format';
import { colors, gradients, radius, spacing } from '../../theme';

export default function LibraryScreen() {
  const router = useRouter();
  const { user, token, signOut } = useAuth();

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [historyCount, setHistoryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (!token) return;
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const [playlistsResponse, favoritesResponse, historyResponse] = await Promise.all([
          api.getPlaylists(token),
          api.getFavorites(token),
          api.getHistory(50, token),
        ]);
        setPlaylists(playlistsResponse.playlists);
        setFavoriteCount(favoritesResponse.tracks.length);
        setHistoryCount(historyResponse.entries.length);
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

  const handleCreate = async (name: string, description: string) => {
    if (!token) return;
    const response = await api.createPlaylist({ name, description: description || undefined }, token);
    setCreateOpen(false);
    setPlaylists((previous) => [response.playlist, ...previous]);
    router.push(`/playlist/${response.playlist.id}`);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      setLogoutOpen(false);
      router.replace('/(auth)/login');
    } catch (logoutError) {
      setActionError(getErrorMessage(logoutError));
      setLogoutOpen(false);
    } finally {
      setLoggingOut(false);
    }
  };

  if (loading && !hasLoaded) {
    return (
      <Screen>
        <LoadingView label="Loading your library…" />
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
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Your Library</Text>
          <Text style={styles.email} numberOfLines={1}>
            {user?.email ?? ''}
          </Text>
        </View>
        <LinearGradient colors={gradients.violet} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
          <Text style={styles.avatarText}>{initialOf(user?.name ?? '?')}</Text>
        </LinearGradient>
        <Pressable
          onPress={() => setLogoutOpen(true)}
          style={styles.logoutButton}
          accessibilityRole="button"
          accessibilityLabel="Log out"
          hitSlop={6}
        >
          <Ionicons name="log-out-outline" size={21} color={colors.textMuted} />
        </Pressable>
      </View>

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
        <View style={styles.quickRow}>
          <Pressable
            style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}
            onPress={() => router.push('/favorites')}
            accessibilityRole="button"
            accessibilityLabel={`Favorites, ${songCount(favoriteCount)}`}
          >
            <LinearGradient colors={['#7C3AED', '#DB2777']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={styles.quickIcon}>
              <Ionicons name="heart" size={21} color={colors.white} />
            </View>
            <View style={styles.quickText}>
              <Text style={styles.quickTitle}>Favorites</Text>
              <Text style={styles.quickMeta} numberOfLines={1}>
                {songCount(favoriteCount)}
              </Text>
            </View>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}
            onPress={() => router.push('/history')}
            accessibilityRole="button"
            accessibilityLabel={`Recently played, ${historyCount} tracks`}
          >
            <LinearGradient colors={['#0EA5E9', '#0F766E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={styles.quickIcon}>
              <Ionicons name="time" size={21} color={colors.white} />
            </View>
            <View style={styles.quickText}>
              <Text style={styles.quickTitle}>Recent</Text>
              <Text style={styles.quickMeta} numberOfLines={1}>
                {historyCount} {historyCount === 1 ? 'track' : 'tracks'}
              </Text>
            </View>
          </Pressable>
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

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Playlists</Text>
          <Pressable
            style={({ pressed }) => [styles.newButton, pressed && styles.pressed]}
            onPress={() => setCreateOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Create a new playlist"
          >
            <Ionicons name="add" size={18} color={colors.black} />
            <Text style={styles.newButtonText}>New playlist</Text>
          </Pressable>
        </View>

        {playlists.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyView
              icon="albums-outline"
              title="No playlists yet"
              message="Create a playlist, add songs you love, and they stay saved to your account."
              actionLabel="Create playlist"
              onAction={() => setCreateOpen(true)}
            />
          </View>
        ) : (
          <View style={styles.playlistList}>
            {playlists.map((playlist) => (
              <Pressable
                key={playlist.id}
                style={({ pressed }) => [styles.playlistRow, pressed && styles.pressed]}
                onPress={() => router.push(`/playlist/${playlist.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`Open playlist ${playlist.name}`}
              >
                <Cover
                  uri={playlist.coverUrl ? resolveAssetUrl(playlist.coverUrl) : null}
                  color={playlist.coverColor ?? colors.primary}
                  accent={playlist.coverColor ? '#121212' : '#0B3D20'}
                  size={58}
                  radius={8}
                />
                <View style={styles.playlistInfo}>
                  <Text style={styles.playlistName} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <Text style={styles.playlistMeta} numberOfLines={1}>
                    Playlist · {songCount(playlist.trackCount)}
                    {playlist.description ? ` · ${playlist.description}` : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textDim} />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <PlaylistFormModal
        visible={createOpen}
        title="New playlist"
        submitLabel="Create"
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />

      <ConfirmDialog
        visible={logoutOpen}
        title="Log out?"
        message="Your playlists, favorites, and history stay safe on your account. You can log back in anytime."
        confirmLabel="Log out"
        destructive
        loading={loggingOut}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => void handleLogout()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerText: {
    flex: 1,
    marginRight: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  email: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 3,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  avatarText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '900',
  },
  logoutButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  quickTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    padding: spacing.md,
    minHeight: 76,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  quickText: {
    flex: 1,
  },
  quickTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  quickMeta: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.75,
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryBright,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    shadowColor: '#22E06B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  newButtonText: {
    color: colors.black,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 2,
  },
  emptyWrap: {
    minHeight: 280,
  },
  playlistList: {
    gap: spacing.sm,
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(16, 18, 27, 0.78)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  playlistInfo: {
    flex: 1,
    marginHorizontal: spacing.md,
  },
  playlistName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  playlistMeta: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 3,
  },
});
