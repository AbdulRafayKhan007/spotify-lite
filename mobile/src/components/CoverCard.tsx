import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { Track } from '../../../shared/types';
import { resolveAssetUrl } from '../api/client';
import { colors, gradients, radius, spacing } from '../theme';
import { Cover } from './Cover';

type CoverCardProps = {
  track: Track;
  subtitle?: string;
  active?: boolean;
  playing?: boolean;
  onPress: () => void;
  size?: number;
};

/** A tappable square card used in horizontal rails on the Home screen. */
export function CoverCard({ track, subtitle, active = false, playing = false, onPress, size = 152 }: CoverCardProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, { width: size }, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Play ${track.title} by ${track.artist}`}
    >
      <View style={styles.artWrap}>
        <Cover
          uri={resolveAssetUrl(track.coverUrl)}
          color={track.coverColor}
          accent={track.coverAccent}
          size={size}
          radius={radius.lg}
          style={styles.art}
        />
        <LinearGradient
          colors={['transparent', 'rgba(0, 0, 0, 0.55)']}
          style={[styles.artShade, { borderRadius: radius.lg }]}
          pointerEvents="none"
        />
        <LinearGradient
          colors={active && playing ? gradients.violet : gradients.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.playBadge}
        >
          <Ionicons name={active && playing ? 'pause' : 'play'} size={17} color={colors.black} style={styles.playIcon} />
        </LinearGradient>
      </View>
      <Text style={[styles.title, active && styles.titleActive]} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={styles.subtitle} numberOfLines={1}>
        {subtitle ?? track.artist}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginRight: spacing.md,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  artWrap: {
    borderRadius: radius.lg,
  },
  art: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  artShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  playBadge: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  playIcon: {
    marginLeft: 2,
  },
  title: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: spacing.sm,
  },
  titleActive: {
    color: colors.primaryBright,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
});
