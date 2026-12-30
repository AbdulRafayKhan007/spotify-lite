import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Playlist, Track } from '../../../shared/types';
import { ApiError, api, getErrorMessage } from '../api/client';
import { colors, radius, spacing } from '../theme';
import { PrimaryButton } from './Buttons';
import { DialogModal } from './DialogModal';
import { PlaylistFormModal } from './PlaylistFormModal';

type AddToPlaylistModalProps = {
  visible: boolean;
  track: Track | null;
  token: string;
  onClose: () => void;
};

/** Dialog that adds one track to a playlist, or creates a new playlist first. */
export function AddToPlaylistModal(props: AddToPlaylistModalProps) {
  if (!props.visible || !props.track) return null;
  return <AddToPlaylistContent {...props} track={props.track} />;
}

function AddToPlaylistContent({ track, token, onClose }: AddToPlaylistModalProps & { track: Track }) {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      api
        .getPlaylists(token)
        .then((response) => {
          if (active) setPlaylists(response.playlists);
        })
        .catch((loadError) => {
          if (active) setError(getErrorMessage(loadError));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, reloadKey]);

  const addTrack = async (playlist: Playlist) => {
    if (addingId || addedIds.has(playlist.id)) return;
    setAddingId(playlist.id);
    setError(null);
    try {
      await api.addTrackToPlaylist(playlist.id, track.id, token);
      setAddedIds((previous) => new Set(previous).add(playlist.id));
      setPlaylists((previous) =>
        previous.map((item) =>
          item.id === playlist.id ? { ...item, trackCount: item.trackCount + 1 } : item,
        ),
      );
    } catch (addError) {
      if (addError instanceof ApiError && addError.status === 409) {
        setAddedIds((previous) => new Set(previous).add(playlist.id));
      } else {
        setError(getErrorMessage(addError));
      }
    } finally {
      setAddingId(null);
    }
  };

  const createAndAdd = async (name: string, description: string) => {
    const response = await api.createPlaylist(
      { name, description: description || undefined },
      token,
    );
    try {
      await api.addTrackToPlaylist(response.playlist.id, track.id, token);
    } catch (addError) {
      if (!(addError instanceof ApiError && addError.status === 409)) throw addError;
    }
    setCreating(false);
    setAddedIds((previous) => new Set(previous).add(response.playlist.id));
    setReloadKey((key) => key + 1);
  };

  if (creating) {
    return (
      <PlaylistFormModal
        visible
        title="New playlist"
        submitLabel="Create and add"
        onClose={() => setCreating(false)}
        onSubmit={createAndAdd}
      />
    );
  }

  return (
    <DialogModal visible title="Add to playlist" onClose={onClose}>
      <Text style={styles.subtitle} numberOfLines={1}>
        {track.title} · {track.artist}
      </Text>

      {loading ? (
        <View style={styles.stateBox}>
          <ActivityIndicator color={colors.primaryBright} />
        </View>
      ) : (
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {playlists.length === 0 && !error ? (
            <Text style={styles.emptyText}>You have no playlists yet. Create one below.</Text>
          ) : null}
          {playlists.map((playlist) => {
            const added = addedIds.has(playlist.id);
            const busy = addingId === playlist.id;
            return (
              <Pressable
                key={playlist.id}
                onPress={() => void addTrack(playlist)}
                disabled={added || busy}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel={added ? `${playlist.name}, already added` : `Add to ${playlist.name}`}
              >
                <View style={[styles.rowIcon, { backgroundColor: playlist.coverColor ?? 'rgba(255, 255, 255, 0.1)' }]}>
                  <Ionicons name="musical-notes" size={18} color={colors.text} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {playlist.trackCount === 1 ? '1 song' : `${playlist.trackCount} songs`}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator size="small" color={colors.primaryBright} />
                ) : (
                  <Ionicons
                    name={added ? 'checkmark-circle' : 'add-circle-outline'}
                    size={26}
                    color={added ? colors.primaryBright : colors.textMuted}
                  />
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        title="New playlist"
        icon="add"
        variant="secondary"
        compact
        onPress={() => setCreating(true)}
        style={styles.newButton}
      />
    </DialogModal>
  );
}

const styles = StyleSheet.create({
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  stateBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  list: {
    maxHeight: 300,
    marginBottom: spacing.md,
  },
  listContent: {
    gap: spacing.sm,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    paddingVertical: spacing.md,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  rowText: {
    flex: 1,
    marginRight: spacing.sm,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  rowMeta: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    marginBottom: spacing.md,
  },
  newButton: {
    width: '100%',
  },
});
