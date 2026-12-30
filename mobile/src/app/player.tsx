import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { api, getErrorMessage, resolveAssetUrl } from '../api/client';
import { AddToPlaylistModal } from '../components/AddToPlaylistModal';
import { Cover } from '../components/Cover';
import { EmptyView } from '../components/Feedback';
import { Screen } from '../components/Screen';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { formatTime } from '../lib/format';
import { colors, gradients, radius, spacing } from '../theme';

export default function PlayerScreen() {
  const { currentTrack } = usePlayer();
  // Remount the player UI for each track so slider and favorite state start clean.
  return <PlayerContent key={currentTrack?.id ?? 'nothing-playing'} />;
}

function PlayerContent() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const { token } = useAuth();
  const {
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    isBuffering,
    position,
    duration,
    playbackError,
    togglePlayPause,
    next,
    previous,
    seekTo,
    setTrackFavorite,
  } = usePlayer();

  const [sliding, setSliding] = useState(false);
  const [sliderValue, setSliderValue] = useState(0);
  const [favorite, setFavorite] = useState(Boolean(currentTrack?.isFavorite));
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [playlistPickerVisible, setPlaylistPickerVisible] = useState(false);

  const trackId = currentTrack?.id;

  useEffect(() => {
    if (!trackId || !token) return;
    let active = true;
    api
      .getTrack(trackId, token)
      .then((response) => {
        if (active) setFavorite(response.track.isFavorite);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [trackId, token]);

  if (!currentTrack) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
            style={styles.roundButton}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close player"
          >
            <Ionicons name="chevron-down" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.topLabel}>NOW PLAYING</Text>
          <View style={styles.roundButton} />
        </View>
        <EmptyView
          icon="headset-outline"
          title="Nothing playing"
          message="Pick a song from Home, Search, or a playlist to start listening."
          actionLabel="Go back"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
        />
      </Screen>
    );
  }

  const coverSize = Math.max(180, Math.min(Math.min(width, 560) - 72, height * 0.36, 340));
  const total = duration > 0 ? duration : currentTrack.duration;
  const shownPosition = sliding ? sliderValue : Math.min(position, total || position);
  const safeMax = total > 0 ? total : 1;
  const closePlayer = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/home');
  };

  const toggleFavorite = async () => {
    if (!token || favoriteBusy) return;
    const nextValue = !favorite;
    setFavoriteBusy(true);
    setFavoriteError(null);
    setFavorite(nextValue);
    try {
      if (nextValue) await api.addFavorite(currentTrack.id, token);
      else await api.removeFavorite(currentTrack.id, token);
      // Keep the queue's copy in sync without mutating the track object.
      setTrackFavorite(currentTrack.id, nextValue);
    } catch (toggleError) {
      setFavorite(!nextValue);
      setFavoriteError(getErrorMessage(toggleError));
    } finally {
      setFavoriteBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']} style={styles.screen}>
      <LinearGradient
        colors={[currentTrack.coverColor, currentTrack.coverAccent, '#07080D']}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.coverGlow, { backgroundColor: currentTrack.coverColor }]} pointerEvents="none" />

      <View style={styles.topBar}>
        <Pressable
          onPress={closePlayer}
          style={styles.roundButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Close player"
        >
          <Ionicons name="chevron-down" size={26} color={colors.text} />
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={styles.topLabel}>NOW PLAYING</Text>
          {queue.length > 0 ? (
            <Text style={styles.queueText}>
              {currentIndex + 1} of {queue.length}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => setPlaylistPickerVisible(true)}
          disabled={!token}
          style={styles.roundButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Add to playlist"
        >
          <Ionicons name="add" size={28} color={colors.text} />
        </Pressable>
      </View>

      <AddToPlaylistModal
        visible={playlistPickerVisible}
        track={currentTrack}
        token={token ?? ''}
        onClose={() => setPlaylistPickerVisible(false)}
      />

      <View style={styles.content}>
        <View style={styles.coverShadow}>
          <Cover
            uri={resolveAssetUrl(currentTrack.coverUrl)}
            color={currentTrack.coverColor}
            accent={currentTrack.coverAccent}
            size={coverSize}
            radius={28}
          />
        </View>

        <View style={styles.metaBlock}>
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <Text style={styles.title} numberOfLines={1}>
                {currentTrack.title}
              </Text>
              <Text style={styles.artist} numberOfLines={1}>
                {currentTrack.artist} · {currentTrack.genre}
              </Text>
            </View>
            <Pressable
              onPress={() => void toggleFavorite()}
              disabled={favoriteBusy || !token}
              style={[styles.heartButton, favorite && styles.heartButtonActive]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              {favoriteBusy ? (
                <ActivityIndicator size="small" color={colors.text} />
              ) : (
                <Ionicons
                  name={favorite ? 'heart' : 'heart-outline'}
                  size={24}
                  color={favorite ? colors.accentPink : colors.text}
                />
              )}
            </Pressable>
          </View>
          {favoriteError ? <Text style={styles.errorText}>{favoriteError}</Text> : null}
        </View>

        <View style={styles.sliderBlock}>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={safeMax}
            value={Math.min(Math.max(shownPosition, 0), safeMax)}
            onSlidingStart={() => {
              setSliderValue(Math.min(position, total || position));
              setSliding(true);
            }}
            onValueChange={(value) => {
              if (sliding) setSliderValue(value);
            }}
            onSlidingComplete={(value) => {
              setSliding(false);
              setSliderValue(value);
              void seekTo(value).catch(() => undefined);
            }}
            minimumTrackTintColor={colors.primaryBright}
            maximumTrackTintColor="rgba(255, 255, 255, 0.24)"
            thumbTintColor={colors.text}
            disabled={total <= 0}
            accessibilityLabel="Seek"
          />
          <View style={styles.timeRow}>
            <Text style={styles.time}>{formatTime(shownPosition)}</Text>
            <Text style={styles.time}>-{formatTime(Math.max(0, total - shownPosition))}</Text>
          </View>
        </View>

        {playbackError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
            <Text style={styles.errorBoxText}>{playbackError}</Text>
          </View>
        ) : null}

        <View style={styles.controls}>
          <Pressable
            onPress={previous}
            style={({ pressed }) => [styles.sideControl, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Previous track"
          >
            <Ionicons name="play-skip-back" size={26} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={togglePlayPause}
            style={({ pressed }) => [styles.playButtonWrap, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            <LinearGradient
              colors={gradients.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.playButton}
            >
              {isBuffering ? (
                <ActivityIndicator size="small" color="#03140A" />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={36}
                  color="#03140A"
                  style={isPlaying ? undefined : styles.playIconOffset}
                />
              )}
            </LinearGradient>
          </Pressable>
          <Pressable
            onPress={next}
            style={({ pressed }) => [styles.sideControl, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-skip-forward" size={26} color={colors.text} />
          </Pressable>
        </View>

      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingBottom: 0,
    backgroundColor: '#07080D',
  },
  coverGlow: {
    position: 'absolute',
    top: '14%',
    alignSelf: 'center',
    width: 260,
    height: 260,
    borderRadius: 130,
    opacity: 0.35,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenter: {
    alignItems: 'center',
  },
  topLabel: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
  },
  queueText: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 11,
    marginTop: 3,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
  },
  coverShadow: {
    borderRadius: 28,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.55,
    shadowRadius: 28,
    elevation: 18,
    marginBottom: spacing.xl,
  },
  metaBlock: {
    width: '100%',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleText: {
    flex: 1,
    marginRight: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  artist: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 15,
    marginTop: 4,
  },
  heartButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  heartButtonActive: {
    backgroundColor: 'rgba(244, 114, 182, 0.2)',
    borderColor: 'rgba(244, 114, 182, 0.5)',
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    marginTop: spacing.sm,
  },
  sliderBlock: {
    width: '100%',
    marginTop: spacing.lg,
  },
  slider: {
    width: '100%',
    height: 36,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -2,
  },
  time: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(244, 91, 105, 0.14)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
    width: '100%',
  },
  errorBoxText: {
    flex: 1,
    color: colors.danger,
    fontSize: 12,
    marginLeft: spacing.sm,
  },
  controls: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
    gap: spacing.xl,
  },
  sideControl: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  playButtonWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    shadowColor: '#22E06B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 20,
    elevation: 16,
  },
  playButton: {
    flex: 1,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIconOffset: {
    marginLeft: 5,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.96 }],
  },
});
