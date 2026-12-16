import { useState } from 'react';
import { View } from 'react-native';

import { normaliseTagName, type Tag, type TagKind } from '@/data/recipes';

import { Button } from '../Button';
import { Chip } from '../Chip';
import { Input } from '../Input';
import { Text } from '../Text';

const KIND_LABEL: Record<TagKind, string> = {
  meal: 'Meal',
  cuisine: 'Cuisine',
  diet: 'Diet',
  other: 'Other',
};
const KIND_ORDER: readonly TagKind[] = ['meal', 'cuisine', 'diet', 'other'];

export interface TagPickerProps {
  tags: readonly Tag[];
  selected: readonly string[];
  onToggle: (name: string) => void;
  /** Creates a tag; resolves with its stored name. */
  onCreate: (name: string) => Promise<string>;
  creating?: boolean;
}

/** Preset tags grouped by kind, then custom tags, then "+ New tag". */
export function TagPicker({ tags, selected, onToggle, onCreate, creating }: TagPickerProps) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();

  const presets = tags.filter((t) => t.owner_id === null);
  const custom = [...new Set(tags.filter((t) => t.owner_id !== null).map((t) => t.name))];
  // Selected names that aren't listed (e.g. a partner's tag that's no longer shared).
  const known = new Set(tags.map((t) => t.name));
  const orphaned = selected.filter((s) => !known.has(s));

  const groups: { title: string; names: string[] }[] = KIND_ORDER.map((kind) => ({
    title: KIND_LABEL[kind],
    names: presets.filter((t) => t.kind === kind).map((t) => t.name),
  })).filter((g) => g.names.length > 0);
  if (custom.length + orphaned.length > 0) {
    groups.push({ title: 'Custom', names: [...custom, ...orphaned] });
  }

  const submit = async () => {
    const n = normaliseTagName(name);
    if (!n) return;
    setError(undefined);
    if (known.has(n)) {
      if (!selected.includes(n)) onToggle(n);
      setName('');
      setAdding(false);
      return;
    }
    try {
      const stored = await onCreate(n);
      if (!selected.includes(stored)) onToggle(stored);
      setName('');
      setAdding(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the tag.');
    }
  };

  return (
    <View className="gap-3">
      {groups.map((g) => (
        <View key={g.title} className="gap-1.5">
          <Text variant="caption" muted>
            {g.title}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {g.names.map((n) => (
              <Chip
                key={n}
                label={n}
                accessibilityLabel={`Tag ${n}`}
                selected={selected.includes(n)}
                onPress={() => onToggle(n)}
              />
            ))}
          </View>
        </View>
      ))}
      {adding ? null : (
        <View className="flex-row">
          <Chip label="+ New tag" onPress={() => setAdding(true)} />
        </View>
      )}
      {adding ? (
        <View className="flex-row items-start gap-2">
          <View className="flex-1">
            <Input
              accessibilityLabel="New tag name"
              placeholder="e.g. family-favourite"
              value={name}
              onChangeText={setName}
              error={error}
              autoFocus
              autoCapitalize="none"
              onSubmitEditing={() => void submit()}
            />
          </View>
          <Button label="Add" onPress={() => void submit()} loading={creating} />
          <Button
            label="Cancel"
            variant="ghost"
            onPress={() => {
              setAdding(false);
              setName('');
              setError(undefined);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
