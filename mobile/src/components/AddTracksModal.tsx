import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Playlist, Track } from '../../../shared/types';
import { api, getErrorMessage } from '../api/client';
import { colors, radius, spacing } from '../theme';
import { EmptyView } from './Feedback';
import { TextField } from './TextField';
import { TrackRow } from './TrackRow';

type AddTracksModalProps = {
  visible: boolean;
  playlist: Playlist | null;
  token: string;
  onClose: () => void;
  onUpdated: (playlist: Playlist) => void;
};

/** Bottom sheet that searches the catalogue and adds tracks to one playlist. */
export function AddTracksModal({ visible, playlist, token, onClose, onUpdated }: AddTracksModalProps) {
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  const addedIds = useMemo(
    () => new Set((playlist?.tracks ?? []).map((track) => track.id)),
    [playlist],
  );

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        setLoading(true);
        setError(null);
        api
          .getTracks({ search: query.trim() || undefined, limit: 50 }, token, controller.signal)
          .then((response) => {
            if (active) setTracks(response.tracks);
          })
          .catch((loadError) => {
            if (!active) return;
            if (loadError instanceof Error && loadError.name === 'AbortError') return;
            setError(getErrorMessage(loadError));
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      },
      query.trim() ? 250 : 0,
    );

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [visible, query, token]);

  const handleClose = () => {
    setQuery('');
    setError(null);
    setAddError(null);
    setAddingId(null);
    onClose();
  };

  const handleAdd = async (track: Track) => {
    if (!playlist || addingId || addedIds.has(track.id)) return;
    setAddingId(track.id);
    setAddError(null);
    try {
      const response = await api.addTrackToPlaylist(playlist.id, track.id, token);
      onUpdated(response.playlist);
    } catch (addTrackError) {
      setAddError(getErrorMessage(addTrackError));
    } finally {
      setAddingId(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} accessibilityLabel="Close add tracks" />
        <View style={styles.sheet}>
          <SafeAreaView edges={['bottom']} style={styles.sheetInner}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.title}>Add to playlist</Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  {playlist?.name ?? ''}
                </Text>
              </View>
              <Pressable onPress={handleClose} style={styles.closeButton} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>

            <TextField
              icon="search-outline"
              value={query}
              onChangeText={setQuery}
              placeholder="Search songs, artists, genres"
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              containerStyle={styles.searchField}
              right={
                query.length > 0 ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                    <Ionicons name="close-circle" size={19} color={colors.textMuted} />
                  </Pressable>
                ) : null
              }
            />

            {addError ? <Text style={styles.error}>{addError}</Text> : null}

            {loading && tracks.length === 0 ? (
              <View style={styles.stateBox}>
                <ActivityIndicator color={colors.primaryBright} />
              </View>
            ) : error ? (
              <View style={styles.stateBox}>
                <Text style={styles.error}>{error}</Text>
              </View>
            ) : (
              <FlatList
                data={tracks}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                  <EmptyView
                    icon="search-outline"
                    title="No tracks found"
                    message={query.trim() ? 'Try a different song, artist, or genre.' : 'The catalogue is empty right now.'}
                  />
                }
                renderItem={({ item }) => {
                  const added = addedIds.has(item.id);
                  return (
                    <TrackRow
                      track={item}
                      onPress={() => void handleAdd(item)}
                      trailingIcon={added ? 'checkmark-circle' : 'add-circle-outline'}
                      trailingLabel={added ? `${item.title} is already in this playlist` : `Add ${item.title}`}
                      trailingColor={colors.primaryBright}
                      trailingDisabled={added}
                      trailingLoading={addingId === item.id}
                      onTrailingPress={() => void handleAdd(item)}
                    />
                  );
                }}
              />
            )}
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    height: '86%',
    backgroundColor: '#151515',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#2A2A2A',
    overflow: 'hidden',
  },
  sheetInner: {
    flex: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#444444',
    marginTop: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  headerText: {
    flex: 1,
    marginRight: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchField: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  stateBox: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
});
