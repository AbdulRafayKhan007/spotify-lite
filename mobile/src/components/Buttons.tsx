import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients, radius, spacing } from '../theme';
import type { IoniconName } from './TrackRow';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

type PrimaryButtonProps = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
  icon?: IoniconName;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  testID?: string;
};

const BACKGROUND: Record<ButtonVariant, string> = {
  primary: 'transparent',
  secondary: 'rgba(255, 255, 255, 0.09)',
  outline: 'transparent',
  ghost: 'transparent',
  danger: 'rgba(244, 91, 105, 0.16)',
};

const FOREGROUND: Record<ButtonVariant, string> = {
  primary: '#03140A',
  secondary: colors.text,
  outline: colors.text,
  ghost: colors.primaryBright,
  danger: colors.danger,
};

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  icon,
  style,
  compact = false,
  testID,
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;
  const foreground = FOREGROUND[variant];
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.regular,
        { backgroundColor: BACKGROUND[variant] },
        variant === 'outline' && styles.outline,
        variant === 'secondary' && styles.secondary,
        variant === 'primary' && styles.primaryShadow,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={gradients.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradientFill}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : (
        <View style={styles.content}>
          {icon ? <Ionicons name={icon} size={compact ? 18 : 20} color={foreground} style={styles.icon} /> : null}
          <Text
            style={[styles.label, compact ? styles.labelCompact : styles.labelRegular, { color: foreground }]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  regular: {
    minHeight: 54,
    paddingHorizontal: spacing.xl,
  },
  compact: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
  },
  gradientFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  outline: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  secondary: {
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  primaryShadow: {
    shadowColor: '#1DB954',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 16,
    elevation: 8,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.45,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: spacing.sm,
  },
  label: {
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  labelRegular: {
    fontSize: 16,
  },
  labelCompact: {
    fontSize: 14,
  },
});
