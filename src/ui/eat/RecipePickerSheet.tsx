import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { recipeAllowedInSlot, type RecipeLite, type Slot } from '@/domain/nutrition';

import { Input } from '../Input';
import { Text } from '../Text';
import { Sheet } from '../train/Sheet';
import { formatInt, SLOT_LABEL } from './format';

export interface RecipePickerSheetProps {
  visible: boolean;
  slot: Slot;
  recipes: readonly RecipeLite[];
  onPick: (recipe: RecipeLite) => void;
  onClose: () => void;
}

/** Any recipe for a slot: the slot's meal type first, then the rest, with a search box. */
export function RecipePickerSheet({
  visible,
  slot,
  recipes,
  onPick,
  onClose,
}: RecipePickerSheetProps) {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const list = recipes
    .filter((r) => q === '' || r.title.toLowerCase().includes(q))
    .sort((a, b) => {
      const fa = recipeAllowedInSlot(a, slot) ? 0 : 1;
      const fb = recipeAllowedInSlot(b, slot) ? 0 : 1;
      return fa - fb || a.title.localeCompare(b.title);
    });
  return (
    <Sheet visible={visible} title={`Choose a ${SLOT_LABEL[slot].toLowerCase()}`} onClose={onClose}>
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Search recipes"
        accessibilityLabel="Search recipes"
        autoCorrect={false}
      />
      <View className="gap-2">
        {list.length === 0 ? (
          <Text variant="caption" muted>
            No recipes found.
          </Text>
        ) : null}
        {list.map((r) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityLabel={r.title}
            onPress={() => onPick(r)}
            className="min-h-[48px] flex-row items-center justify-between gap-3 rounded-input bg-surface-2 px-4 py-2.5 active:opacity-80"
          >
            <Text className="flex-1 font-semibold">{r.title}</Text>
            <Text variant="caption" muted>
              {r.perServing.kcal != null ? `${formatInt(r.perServing.kcal)} kcal` : '–'}
            </Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
