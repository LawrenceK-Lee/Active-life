import { useState } from 'react';
import { View } from 'react-native';

import type { Nutrients, Slot } from '@/domain/nutrition';

import { Button } from '../Button';
import { Input } from '../Input';
import { Text } from '../Text';
import { Sheet } from '../train/Sheet';
import { SLOT_LABEL } from './format';

type FieldKey = 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'iron_mg';

const FIELDS: readonly { key: FieldKey; label: string }[] = [
  { key: 'kcal', label: 'kcal' },
  { key: 'protein_g', label: 'Protein g' },
  { key: 'carbs_g', label: 'Carbs g' },
  { key: 'fat_g', label: 'Fat g' },
  { key: 'iron_mg', label: 'Iron mg' },
];

const EMPTY: Record<FieldKey, string> = {
  kcal: '',
  protein_g: '',
  carbs_g: '',
  fat_g: '',
  iron_mg: '',
};

export interface CustomEntrySheetProps {
  visible: boolean;
  slot: Slot;
  saving?: boolean;
  onSave: (label: string, nutrients: Partial<Nutrients> | null) => void;
  onClose: () => void;
}

/** Parses the optional numbers; returns an error message for an invalid one. */
export function parseCustomNutrients(values: Record<FieldKey, string>): {
  nutrients: Partial<Nutrients> | null;
  error?: string;
} {
  const out: Partial<Nutrients> = {};
  for (const { key, label } of FIELDS) {
    const text = values[key].trim().replace(',', '.');
    if (text === '') continue;
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0)
      return { nutrients: null, error: `${label}: enter a number.` };
    out[key] = n;
  }
  return { nutrients: Object.keys(out).length > 0 ? out : null };
}

/** Label plus optional kcal / protein / carbs / fat / iron. */
function CustomEntryForm({ visible, slot, saving, onSave, onClose }: CustomEntrySheetProps) {
  const [label, setLabel] = useState('');
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string | undefined>();

  const save = () => {
    if (label.trim() === '') {
      setError('Give it a name, e.g. "Toast and eggs".');
      return;
    }
    const parsed = parseCustomNutrients(values);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    onSave(label.trim(), parsed.nutrients);
  };

  return (
    <Sheet
      visible={visible}
      title={`Custom ${SLOT_LABEL[slot].toLowerCase()}`}
      onClose={onClose}
      footer={<Button label="Save" onPress={save} loading={saving} />}
    >
      <Input
        label="What did you have?"
        value={label}
        onChangeText={setLabel}
        placeholder="e.g. Cafe sandwich"
      />
      <Text variant="caption" muted>
        Optional: add what you know, it keeps the rest of your day on target.
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {FIELDS.map(({ key, label: l }) => (
          <View key={key} className="min-w-[96px] flex-1">
            <Input
              label={l}
              value={values[key]}
              onChangeText={(t) => setValues((v) => ({ ...v, [key]: t }))}
              keyboardType="decimal-pad"
              placeholder="–"
            />
          </View>
        ))}
      </View>
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

/** Mounts the form only while open, so every opening starts fresh. */
export function CustomEntrySheet(props: CustomEntrySheetProps) {
  return props.visible ? <CustomEntryForm {...props} /> : null;
}
