import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { resolveAssetUrl } from '../api/client';
import { usePlayer } from '../context/PlayerContext';
import { colors, gradients, radius, spacing } from '../theme';
import { Cover } from './Cover';

/** Compact player docked above the tab bar or at the bottom of stack screens. */
export function MiniPlayer() {
  const router = useRouter();
  const { currentTrack, isPlaying, isBuffering, position, duration, togglePlayPause, next } = usePlayer();

  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
  const progressWidth = `${Math.round(progress * 100)}%` as `${number}%`;

  return (
    <View style={styles.wrapper}>
      <LinearGradient
        colors={[currentTrack.coverAccent, '#121421']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: progressWidth }]} />
      </View>
      <View style={styles.row}>
        <Pressable
          style={styles.info}
          onPress={() => router.push('/player')}
          accessibilityRole="button"
          accessibilityLabel={`Open full player for ${currentTrack.title}`}
        >
          <Cover
            uri={resolveAssetUrl(currentTrack.coverUrl)}
            color={currentTrack.coverColor}
            accent={currentTrack.coverAccent}
            size={46}
            radius={12}
          />
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1}>
              {currentTrack.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {currentTrack.artist}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={togglePlayPause}
          style={styles.control}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          {isBuffering ? (
            <ActivityIndicator size="small" color={colors.black} />
          ) : (
            <LinearGradient colors={gradients.primary} style={styles.playCircle}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={20} color={colors.black} />
            </LinearGradient>
          )}
        </Pressable>
        <Pressable
          onPress={next}
          style={styles.control}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Next track"
        >
          <Ionicons name="play-skip-forward" size={21} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: colors.surface,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 10,
  },
  progressTrack: {
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  progressFill: {
    height: 3,
    backgroundColor: colors.primaryBright,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  info: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    flex: 1,
    marginLeft: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  artist: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    marginTop: 2,
  },
  control: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
