import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import { PrimaryButton } from './Buttons';
import { DialogModal } from './DialogModal';

type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <DialogModal visible={visible} title={title} onClose={loading ? () => undefined : onCancel}>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.actions}>
        <PrimaryButton
          title={cancelLabel}
          variant="secondary"
          onPress={onCancel}
          disabled={loading}
          compact
          style={styles.action}
        />
        <PrimaryButton
          title={confirmLabel}
          variant={destructive ? 'danger' : 'primary'}
          onPress={onConfirm}
          loading={loading}
          compact
          style={styles.action}
        />
      </View>
    </DialogModal>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: spacing.xl,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  action: {
    flex: 1,
  },
});
