import React, { type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Track } from '../../../shared/types';
import { resolveAssetUrl } from '../api/client';
import { formatTime } from '../lib/format';
import { colors, radius, spacing } from '../theme';
import { Cover } from './Cover';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

type TrackRowProps = {
  track: Track;
  onPress: () => void;
  active?: boolean;
  showIndex?: number;
  onToggleFavorite?: () => void;
  favoriteBusy?: boolean;
  trailingIcon?: IoniconName;
  trailingLabel?: string;
  trailingColor?: string;
  trailingLoading?: boolean;
  onTrailingPress?: () => void;
  trailingDisabled?: boolean;
  subtitle?: string;
  rightText?: string;
};

export function TrackRow({
  track,
  onPress,
  active = false,
  showIndex,
  onToggleFavorite,
  favoriteBusy = false,
  trailingIcon,
  trailingLabel,
  trailingColor = colors.textMuted,
  trailingLoading = false,
  onTrailingPress,
  trailingDisabled = false,
  subtitle,
  rightText,
}: TrackRowProps) {
  const iconColor = active ? colors.primaryBright : trailingColor;
  return (
    <View style={[styles.row, active && styles.rowActive]}>
      <Pressable
        style={styles.main}
        onPress={onPress}
        android_ripple={{ color: 'rgba(255, 255, 255, 0.08)' }}
        accessibilityRole="button"
        accessibilityLabel={`Play ${track.title} by ${track.artist}`}
      >
        {showIndex !== undefined ? <Text style={styles.index}>{showIndex}</Text> : null}
        <Cover
          uri={resolveAssetUrl(track.coverUrl)}
          color={track.coverColor}
          accent={track.coverAccent}
          size={52}
          radius={14}
        />
        <View style={styles.info}>
          <Text style={[styles.title, active && styles.titleActive]} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle ?? `${track.artist} · ${track.genre}`}
          </Text>
        </View>
      </Pressable>

      {onToggleFavorite ? (
        <Pressable
          style={[styles.action, track.isFavorite && styles.actionActive]}
          onPress={onToggleFavorite}
          disabled={favoriteBusy}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={track.isFavorite ? `Remove ${track.title} from favorites` : `Add ${track.title} to favorites`}
        >
          {favoriteBusy ? (
            <ActivityIndicator size="small" color={colors.textMuted} />
          ) : (
            <Ionicons
              name={track.isFavorite ? 'heart' : 'heart-outline'}
              size={20}
              color={track.isFavorite ? colors.accentPink : colors.textMuted}
            />
          )}
        </Pressable>
      ) : null}

      {trailingIcon && onTrailingPress ? (
        <Pressable
          style={styles.action}
          onPress={onTrailingPress}
          disabled={trailingDisabled || trailingLoading}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={trailingLabel}
        >
          {trailingLoading ? (
            <ActivityIndicator size="small" color={colors.textMuted} />
          ) : (
            <Ionicons name={trailingIcon} size={23} color={trailingDisabled ? colors.textDim : iconColor} />
          )}
        </Pressable>
      ) : null}

      {onToggleFavorite || trailingIcon ? null : (
        <Text style={styles.duration}>{rightText ?? formatTime(track.duration)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    paddingRight: spacing.xs,
  },
  rowActive: {
    backgroundColor: 'rgba(34, 224, 107, 0.10)',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  index: {
    width: 24,
    textAlign: 'center',
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '700',
    marginRight: spacing.xs,
  },
  info: {
    flex: 1,
    marginLeft: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  titleActive: {
    color: colors.primaryBright,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 12.5,
    marginTop: 3,
  },
  action: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionActive: {
    backgroundColor: 'rgba(244, 114, 182, 0.12)',
  },
  duration: {
    color: colors.textDim,
    fontSize: 12,
    marginLeft: spacing.xs,
    minWidth: 36,
    textAlign: 'right',
  },
});
