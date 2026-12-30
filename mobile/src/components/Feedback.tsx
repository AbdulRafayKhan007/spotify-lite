import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients, spacing } from '../theme';
import { PrimaryButton } from './Buttons';
import type { IoniconName } from './TrackRow';

export function LoadingView({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primaryBright} />
      <Text style={styles.message}>{label}</Text>
    </View>
  );
}

export function ErrorView({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.center}>
      <LinearGradient colors={[colors.surfaceHigh, colors.surface]} style={styles.iconCircle}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.textMuted} />
      </LinearGradient>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? (
        <View style={styles.action}>
          <PrimaryButton title="Try again" onPress={onRetry} variant="outline" compact icon="refresh" />
        </View>
      ) : null}
    </View>
  );
}

export function EmptyView({
  icon = 'musical-notes-outline',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: IoniconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.center}>
      <LinearGradient colors={[colors.surfaceHigh, colors.surface]} style={styles.iconCircle}>
        <Ionicons name={icon} size={30} color={colors.primaryBright} />
      </LinearGradient>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <PrimaryButton title={actionLabel} onPress={onAction} compact />
        </View>
      ) : null}
    </View>
  );
}

export function AccentBar() {
  return <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.accentBar} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  message: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  action: {
    marginTop: spacing.xl,
  },
  accentBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    marginBottom: spacing.md,
  },
});
