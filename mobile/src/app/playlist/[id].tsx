import React, { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Playlist, Track } from '../../../../shared/types';
import { ApiError, api, getErrorMessage, resolveAssetUrl } from '../../api/client';
import { AddTracksModal } from '../../components/AddTracksModal';
import { PrimaryButton } from '../../components/Buttons';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Cover } from '../../components/Cover';
import { EmptyView, ErrorView, LoadingView } from '../../components/Feedback';
import { MiniPlayer } from '../../components/MiniPlayer';
import { PlaylistFormModal } from '../../components/PlaylistFormModal';
import { Screen } from '../../components/Screen';
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { formatTotalDuration, songCount } from '../../lib/format';
import { colors, radius, spacing } from '../../theme';

export default function PlaylistScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const playlistId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { token } = useAuth();
  const { currentTrack, playTrack } = usePlayer();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (!token || !playlistId) {
        setError('Playlist not found.');
        setLoading(false);
        return;
      }
      if (mode === 'initial' && !hasLoadedRef.current) setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const response = await api.getPlaylist(playlistId, token);
        setPlaylist(response.playlist);
        setError(null);
        hasLoadedRef.current = true;
      } catch (loadError) {
        if (mode !== 'silent') {
          if (loadError instanceof ApiError && loadError.status === 404) {
            setError('This playlist no longer exists.');
          } else {
            setError(getErrorMessage(loadError));
          }
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, playlistId],
  );

  useFocusEffect(
    useCallback(() => {
      if (!hasLoadedRef.current) void load('initial');
    }, [load]),
  );

  const handleRename = async (name: string, description: string) => {
    if (!token || !playlist) return;
    const response = await api.updatePlaylist(playlist.id, { name, description: description || null }, token);
    setPlaylist(response.playlist);
    setRenameOpen(false);
  };

  const handleDelete = async () => {
    if (!token || !playlist || deleting) return;
    setDeleting(true);
    setActionError(null);
    try {
      await api.deletePlaylist(playlist.id, token);
      setDeleteOpen(false);
      router.replace('/(tabs)/library');
    } catch (deleteError) {
      setDeleteOpen(false);
      setActionError(getErrorMessage(deleteError));
    } finally {
      setDeleting(false);
    }
  };

  const handleRemoveTrack = async (track: Track) => {
    if (!token || !playlist || removingId) return;
    setRemovingId(track.id);
    setActionError(null);
    try {
      await api.removeTrackFromPlaylist(playlist.id, track.id, token);
      const response = await api.getPlaylist(playlist.id, token);
      setPlaylist(response.playlist);
    } catch (removeError) {
      setActionError(getErrorMessage(removeError));
    } finally {
      setRemovingId(null);
    }
  };

  const tracks = playlist?.tracks ?? [];
  const totalDuration = tracks.reduce((sum, track) => sum + track.duration, 0);
  const coverColor = playlist?.coverColor ?? colors.primary;
  const coverAccent = playlist?.coverColor ? '#121212' : '#0B3D20';

  const topBar = (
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
      <Text style={styles.topLabel}>PLAYLIST</Text>
      <View style={styles.iconButton} />
    </View>
  );

  if (loading && !playlist) {
    return (
      <Screen>
        {topBar}
        <LoadingView label="Loading playlist…" />
      </Screen>
    );
  }

  if ((error || !playlist) && !playlist) {
    return (
      <Screen>
        {topBar}
        <ErrorView
          title="Playlist unavailable"
          message={error ?? 'Playlist not found.'}
          onRetry={playlistId ? () => void load('initial') : undefined}
        />
      </Screen>
    );
  }

  if (!playlist) return null;

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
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
          colors={[coverColor, coverAccent, '#0A0C16', colors.background]}
          locations={[0, 0.34, 0.72, 1]}
          style={styles.hero}
        >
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
            <Text style={styles.topLabel}>PLAYLIST</Text>
            <Pressable
              onPress={() => setRenameOpen(true)}
              style={styles.iconButton}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Edit playlist details"
            >
              <Ionicons name="create-outline" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.heroBody}>
            <Cover uri={playlist.coverUrl ? resolveAssetUrl(playlist.coverUrl) : null} color={coverColor} accent={coverAccent} size={190} radius={radius.lg} style={styles.heroCover} />
            <Text style={styles.heroTitle}>{playlist.name}</Text>
            {playlist.description ? <Text style={styles.heroDescription}>{playlist.description}</Text> : null}
            <Text style={styles.heroMeta}>
              {songCount(playlist.trackCount)}
              {tracks.length > 0 ? ` · ${formatTotalDuration(totalDuration)}` : ''}
            </Text>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.actionsRow}>
            <PrimaryButton
              title="Play"
              icon="play"
              compact
              onPress={() => {
                if (tracks[0]) playTrack(tracks[0], tracks);
              }}
              disabled={tracks.length === 0 || !token}
              style={styles.playButton}
            />
            <PrimaryButton
              title="Add tracks"
              icon="add"
              variant="secondary"
              compact
              onPress={() => setAddOpen(true)}
              disabled={!token}
              style={styles.addButton}
            />
            <Pressable
              onPress={() => setDeleteOpen(true)}
              style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Delete playlist"
              hitSlop={6}
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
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

          {tracks.length === 0 ? (
            <View style={styles.emptyWrap}>
              <EmptyView
                icon="musical-notes-outline"
                title="This playlist is empty"
                message="Search the catalogue and add songs to start listening."
                actionLabel="Add tracks"
                onAction={() => setAddOpen(true)}
              />
            </View>
          ) : (
            <View style={styles.trackList}>
              {tracks.map((track, index) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  showIndex={index + 1}
                  active={currentTrack?.id === track.id}
                  onPress={() => playTrack(track, tracks)}
                  trailingIcon="remove-circle-outline"
                  trailingLabel={`Remove ${track.title} from playlist`}
                  trailingLoading={removingId === track.id}
                  trailingDisabled={removingId !== null}
                  onTrailingPress={() => void handleRemoveTrack(track)}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.dock, { paddingBottom: insets.bottom }]}>
        <MiniPlayer />
      </View>

      <PlaylistFormModal
        visible={renameOpen}
        title="Edit playlist"
        submitLabel="Save"
        initialName={playlist.name}
        initialDescription={playlist.description}
        onClose={() => setRenameOpen(false)}
        onSubmit={handleRename}
      />

      <ConfirmDialog
        visible={deleteOpen}
        title="Delete playlist?"
        message={`"${playlist.name}" and its track list will be removed permanently. Your favorite songs stay saved.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />

      <AddTracksModal
        visible={addOpen}
        playlist={playlist}
        token={token ?? ''}
        onClose={() => setAddOpen(false)}
        onUpdated={(updated) => setPlaylist(updated)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  hero: {
    paddingBottom: spacing.xl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLabel: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  heroBody: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  heroCover: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    marginBottom: spacing.lg,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 16,
  },
  heroTitle: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  heroDescription: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  heroMeta: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: spacing.sm,
  },
  body: {
    paddingHorizontal: spacing.lg,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  playButton: {
    flex: 1,
  },
  addButton: {
    flex: 1.2,
  },
  deleteButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(241, 94, 108, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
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
    marginBottom: spacing.md,
  },
  bannerText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    marginHorizontal: spacing.sm,
  },
  emptyWrap: {
    minHeight: 260,
  },
  trackList: {
    marginHorizontal: -spacing.xs,
  },
  dock: {
    backgroundColor: colors.background,
  },
});
