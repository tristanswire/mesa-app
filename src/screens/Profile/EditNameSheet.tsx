import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { BottomSheet } from '../../components/BottomSheet';
import { NameField } from '../../components/NameField';
import { PillButton } from '../../components/PillButton';
import { setDisplayName } from '../../data/preferences';

export interface EditNameSheetProps {
  open: boolean;
  /** The saved first name, or null. Prefills the field each time it opens. */
  name: string | null;
  onClose: () => void;
  /** After a save, with what was stored (null when cleared). */
  onSaved: (name: string | null) => void;
}

/**
 * Edit name: a BottomSheet titled "Your name" with the shared first-name
 * field and a Save pill. Saves the trimmed name (empty clears it) and closes.
 */
export function EditNameSheet({ open, name, onClose, onSaved }: EditNameSheetProps) {
  const [draft, setDraft] = useState(name ?? '');
  const [saving, setSaving] = useState(false);

  // Start from the saved name every time the sheet opens.
  useEffect(() => {
    if (open) setDraft(name ?? '');
  }, [open, name]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const stored = await setDisplayName(draft);
      onSaved(stored);
      onClose();
    } catch (e) {
      console.error('[profile] name save failed', e instanceof Error ? e.name : typeof e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet open={open} onRequestClose={onClose} title="Your name">
      <NameField
        value={draft}
        onChangeText={setDraft}
        helper="Used for the greeting on Home. Leave it empty to skip it."
        onSubmitEditing={save}
      />
      <PillButton label="Save" onPress={save} disabled={saving} style={styles.save} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  save: {
    marginTop: 24,
  },
});
