import { vars } from 'nativewind';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDayMonth } from '@/domain/calendar';
import type { Flow } from '@/domain/cycle';

import { paletteVars, useTheme } from '../../theme/ThemeProvider';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { Input } from '../Input';
import { Text } from '../Text';
import { FLOW_OPTIONS, MOOD_OPTIONS, SYMPTOM_OPTIONS, type Option } from './options';

export interface LogEntry {
  date: string;
  flow: Flow;
  symptoms: string[];
  moods: string[];
  notes: string | null;
}

export interface LogSheetProps {
  visible: boolean;
  date: string;
  today: string;
  /** The saved row for `date`, if any: pre-fills the sheet and enables Delete. */
  existing?: LogEntry;
  saving?: boolean;
  deleting?: boolean;
  error?: string;
  onSave: (entry: LogEntry) => void;
  onDelete: () => void;
  onClose: () => void;
}

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function ChipGroup({
  label,
  options,
  isSelected,
  onPress,
}: {
  label: string;
  options: readonly Option[];
  isSelected: (id: string) => boolean;
  onPress: (id: string) => void;
}) {
  return (
    <View className="gap-1.5">
      <Text variant="caption" muted>
        {label}
      </Text>
      <View className="flex-row flex-wrap gap-1.5">
        {options.map((o) => (
          <Chip
            key={o.id}
            label={o.label}
            selected={isSelected(o.id)}
            onPress={() => onPress(o.id)}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * Bottom sheet to log flow, symptoms, moods and notes for one date. Mount it with `key={date}` so
 * it re-reads `existing` for each date.
 */
export function LogSheet({
  visible,
  date,
  today,
  existing,
  saving,
  deleting,
  error,
  onSave,
  onDelete,
  onClose,
}: LogSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // A web Modal renders in a portal outside ThemeProvider's view, so the theme vars are re-applied.
  const themeVars = useMemo(() => vars(paletteVars(colors)), [colors]);

  const [flow, setFlow] = useState<Flow>(existing?.flow ?? 'none');
  const [symptoms, setSymptoms] = useState<string[]>(existing?.symptoms ?? []);
  const [moods, setMoods] = useState<string[]>(existing?.moods ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const title = date === today ? 'Log · Today' : 'Log';
  const busy = !!saving || !!deleting;

  const save = () =>
    onSave({
      date,
      flow,
      // Keep the canonical option order so saved arrays are stable.
      symptoms: SYMPTOM_OPTIONS.map((o) => o.id).filter((id) => symptoms.includes(id)),
      moods: MOOD_OPTIONS.map((o) => o.id).filter((id) => moods.includes(id)),
      notes: notes.trim() === '' ? null : notes.trim(),
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[{ flex: 1 }, themeVars]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          className="flex-1 bg-black/40"
        />
        <View
          className="max-h-[85%] rounded-t-[20px] border border-border bg-surface"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
          testID="log-sheet"
        >
          <ScrollView
            contentContainerClassName="gap-3 px-4 pt-4"
            keyboardShouldPersistTaps="handled"
          >
            <View className="flex-row items-center justify-between">
              <Text variant="heading">{title}</Text>
              <Text variant="caption" muted>
                {formatDayMonth(date)}
              </Text>
            </View>
            <ChipGroup
              label="Flow"
              options={FLOW_OPTIONS}
              isSelected={(id) => id === flow}
              onPress={(id) => setFlow(id as Flow)}
            />
            <ChipGroup
              label="Symptoms"
              options={SYMPTOM_OPTIONS}
              isSelected={(id) => symptoms.includes(id)}
              onPress={(id) => setSymptoms((s) => toggle(s, id))}
            />
            <ChipGroup
              label="Mood"
              options={MOOD_OPTIONS}
              isSelected={(id) => moods.includes(id)}
              onPress={(id) => setMoods((m) => toggle(m, id))}
            />
            <Input
              label="Notes"
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything else?"
              multiline
              maxLength={500}
            />
            {error ? (
              <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            <Button label="Save" onPress={save} loading={saving} disabled={busy} />
            {existing ? (
              <Button
                label="Delete entry"
                variant="ghost"
                onPress={onDelete}
                loading={deleting}
                disabled={busy}
              />
            ) : null}
            <Button label="Cancel" variant="ghost" onPress={onClose} disabled={busy} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
