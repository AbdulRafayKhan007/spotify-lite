import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getErrorMessage } from '../api/client';
import { colors, spacing } from '../theme';
import { PrimaryButton } from './Buttons';
import { DialogModal } from './DialogModal';
import { TextField } from './TextField';

type PlaylistFormModalProps = {
  visible: boolean;
  title: string;
  submitLabel: string;
  initialName?: string;
  initialDescription?: string | null;
  onClose: () => void;
  onSubmit: (name: string, description: string) => Promise<void>;
};

/**
 * Shared dialog for creating a playlist and renaming/editing it.
 * The form mounts fresh each time the dialog opens, so fields start from the
 * current playlist values without a reset effect.
 */
export function PlaylistFormModal(props: PlaylistFormModalProps) {
  if (!props.visible) return null;
  return <PlaylistForm {...props} />;
}

function PlaylistForm({
  visible,
  title,
  submitLabel,
  initialName = '',
  initialDescription = '',
  onClose,
  onSubmit,
}: PlaylistFormModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const close = () => {
    if (!saving) onClose();
  };

  const handleSubmit = async () => {
    if (saving) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Playlist name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(trimmedName, description.trim());
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogModal visible={visible} title={title} onClose={close}>
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Late night drive"
        maxLength={80}
        autoFocus
        containerStyle={styles.field}
      />
      <TextField
        label="Description (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="What is this playlist about?"
        maxLength={300}
        multiline
        containerStyle={styles.field}
        inputStyle={styles.multiline}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <PrimaryButton
          title="Cancel"
          variant="secondary"
          onPress={close}
          disabled={saving}
          compact
          style={styles.action}
        />
        <PrimaryButton
          title={submitLabel}
          onPress={() => void handleSubmit()}
          loading={saving}
          compact
          style={styles.action}
        />
      </View>
    </DialogModal>
  );
}

const styles = StyleSheet.create({
  field: {
    marginBottom: spacing.md,
  },
  multiline: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
